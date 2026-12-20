import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { sql } from "kysely";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ensureRedisReady, getRedisClient } from "@/lib/redis";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();
const MAX_MEMORY_BUCKETS = 10_000;

const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local pttl = redis.call("PTTL", KEYS[1])
if pttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
`;

export interface RateLimitResult {
  permitido: boolean;
  restantes: number;
  reintentarEnSegundos: number;
  fuente?: "redis" | "postgres" | "memory" | "fail-closed" | "test-bypass";
}

export type RateLimitDbIncrementFn = (
  clave: string,
  ventanaSegundos: number
) => Promise<{ count: number; reintentarEnSegundos: number }>;

let customDbIncrement: RateLimitDbIncrementFn | null = null;

export function setRateLimitDbExecutorForTesting(
  fn: RateLimitDbIncrementFn | null
): void {
  customDbIncrement = fn;
}

export function resetRateLimitMemoryForTesting(): void {
  memoryBuckets.clear();
}

function normalizarIp(raw: string | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  // Eliminar puerto IPv4 si viene como 1.2.3.4:12345
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.split(":")[0]!;
  }
  return isIP(candidate) > 0 ? candidate : null;
}

/**
 * Extrae la IP del cliente de forma resistente a spoofing de `X-Forwarded-For`:
 * prioriza `x-real-ip` (inyectado por el proxy inverso confiable) o toma el salto
 * confiable desde la derecha de `x-forwarded-for` según `TRUSTED_PROXY_HOPS`.
 */
export function obtenerIpCliente(request: NextRequest): string {
  const realIp = normalizarIp(request.headers.get("x-real-ip") ?? undefined);
  if (realIp) {
    return realIp;
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hopsRaw = Number(process.env.TRUSTED_PROXY_HOPS ?? "1");
    const hops = Number.isFinite(hopsRaw) && hopsRaw >= 1 ? Math.floor(hopsRaw) : 1;
    const lista = forwarded
      .split(",")
      .map((item) => normalizarIp(item))
      .filter((item): item is string => item !== null);
    if (lista.length > 0) {
      const idx = Math.max(0, lista.length - hops);
      return lista[idx]!;
    }
  }

  return "unknown";
}

/**
 * Genera un identificador seudonimizado (SHA-256 truncado) para claves de rate-limit
 * por cuenta, evitando almacenar PII en Redis o PostgreSQL.
 * Normaliza correos (trim + lowercase) y RUTs (elimina puntos y espacios + lowercase)
 * para evitar evasión de buckets mediante variaciones de formato.
 */
export function hashearIdentificadorRateLimit(valor: string): string {
  const limpio = valor.trim();
  const canonico = limpio.includes("@")
    ? limpio.toLowerCase()
    : limpio.replace(/\./g, "").replace(/\s+/g, "").toLowerCase();

  return createHash("sha256")
    .update(canonico)
    .digest("hex")
    .slice(0, 24);
}

async function incrementarRateLimitEnPostgres(
  clave: string,
  ventanaSegundos: number
): Promise<{ count: number; reintentarEnSegundos: number }> {
  if (customDbIncrement) {
    return customDbIncrement(clave, ventanaSegundos);
  }

  const ventanaMs = Math.max(1000, ventanaSegundos * 1000);
  const resultado = await sql<{ contador: number; expira_en: Date | string }>`
    INSERT INTO rate_limit_buckets (clave, contador, expira_en)
    VALUES (${clave}, 1, NOW() + (${ventanaMs} * INTERVAL '1 millisecond'))
    ON CONFLICT (clave) DO UPDATE
    SET
      contador = CASE
        WHEN rate_limit_buckets.expira_en <= NOW() THEN 1
        ELSE rate_limit_buckets.contador + 1
      END,
      expira_en = CASE
        WHEN rate_limit_buckets.expira_en <= NOW()
          THEN NOW() + (${ventanaMs} * INTERVAL '1 millisecond')
        ELSE rate_limit_buckets.expira_en
      END
    RETURNING contador, expira_en
  `.execute(db);

  const fila = resultado.rows[0];
  const count = Number(fila?.contador ?? 1);
  const expiraMs = fila?.expira_en ? new Date(fila.expira_en).getTime() : Date.now() + ventanaMs;
  const reintentar = Math.max(1, Math.ceil((expiraMs - Date.now()) / 1000));

  return { count, reintentarEnSegundos: reintentar };
}

function limpiarMemoryBucketsExpirados(now: number): void {
  for (const [key, bucket] of memoryBuckets.entries()) {
    if (bucket.resetAt <= now) {
      memoryBuckets.delete(key);
    }
  }
  if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
    const excess = memoryBuckets.size - MAX_MEMORY_BUCKETS;
    let deleted = 0;
    for (const key of memoryBuckets.keys()) {
      memoryBuckets.delete(key);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
}

/**
 * Limita solicitudes abusivas por clave usando Redis atómico (Lua), con respaldo
 * compartido en PostgreSQL (`rate_limit_buckets`) ante caída de Redis y modo
 * fail-closed en producción si ambos almacenes compartidos fallan.
 */
export async function verificarRateLimit(params: {
  clave: string;
  limite: number;
  ventanaSegundos: number;
}): Promise<RateLimitResult> {
  if (
    process.env.VITEST === "true" &&
    process.env.RATE_LIMIT_TEST_ENABLED !== "true"
  ) {
    return {
      permitido: true,
      restantes: params.limite,
      reintentarEnSegundos: 0,
      fuente: "test-bypass",
    };
  }

  const { clave, limite, ventanaSegundos } = params;
  const redisKey = `sgrai:ratelimit:${clave}`;
  const windowMs = Math.max(1000, ventanaSegundos * 1000);

  // Nivel 1: Redis atómico vía Lua
  const redisListo = await ensureRedisReady(250);
  const redis = getRedisClient();
  if (redisListo && redis && redis.status === "ready") {
    try {
      const raw = (await redis.eval(
        RATE_LIMIT_LUA,
        1,
        redisKey,
        String(windowMs)
      )) as [number | string, number | string];
      const actual = Number(raw?.[0] ?? 1);
      const pttlMs = Number(raw?.[1] ?? windowMs);
      const reintentar = Math.max(1, Math.ceil(pttlMs / 1000));
      return {
        permitido: actual <= limite,
        restantes: Math.max(0, limite - actual),
        reintentarEnSegundos: actual <= limite ? 0 : reintentar,
        fuente: "redis",
      };
    } catch {
      // Continuar a fallback compartido en PostgreSQL
    }
  }

  // Nivel 2: Fallback compartido en PostgreSQL (multi-instancia)
  try {
    const { count, reintentarEnSegundos } = await incrementarRateLimitEnPostgres(
      redisKey,
      ventanaSegundos
    );
    return {
      permitido: count <= limite,
      restantes: Math.max(0, limite - count),
      reintentarEnSegundos: count <= limite ? 0 : reintentarEnSegundos,
      fuente: "postgres",
    };
  } catch (err) {
    // Nivel 3: Fail-closed en producción si ni Redis ni PostgreSQL responden
    if (
      process.env.NODE_ENV === "production" &&
      process.env.VITEST !== "true"
    ) {
      console.error(
        JSON.stringify({
          tipo: "SECURITY_RATE_LIMIT_FAIL_CLOSED",
          severidad: "CRITICAL",
          clave: redisKey,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return {
        permitido: false,
        restantes: 0,
        reintentarEnSegundos: Math.max(1, ventanaSegundos),
        fuente: "fail-closed",
      };
    }
  }

  // Solo desarrollo / pruebas cuando Postgres no está disponible
  const now = Date.now();
  limpiarMemoryBucketsExpirados(now);
  const existing = memoryBuckets.get(redisKey);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(redisKey, {
      count: 1,
      resetAt: now + windowMs,
    });
    return {
      permitido: true,
      restantes: Math.max(0, limite - 1),
      reintentarEnSegundos: 0,
      fuente: "memory",
    };
  }

  existing.count += 1;
  const reintentar = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    permitido: existing.count <= limite,
    restantes: Math.max(0, limite - existing.count),
    reintentarEnSegundos: existing.count <= limite ? 0 : reintentar,
    fuente: "memory",
  };
}
