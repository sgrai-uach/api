import type { NextRequest } from "next/server";
import { getRedisClient } from "@/lib/redis";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();

export interface RateLimitResult {
  permitido: boolean;
  restantes: number;
  reintentarEnSegundos: number;
}

/**
 * Extrae la IP del cliente considerando cabeceras de proxy inverso (Caddy).
 */
export function obtenerIpCliente(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primera = forwarded.split(",")[0]?.trim();
    if (primera) return primera;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

/**
 * Limita solicitudes abusivas por clave usando Redis atómico con fallback en memoria.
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
    };
  }

  const { clave, limite, ventanaSegundos } = params;
  const redisKey = `sgrai:ratelimit:${clave}`;

  const redis = getRedisClient();
  if (redis && redis.status === "ready") {
    try {
      const actual = await redis.incr(redisKey);
      if (actual === 1) {
        await redis.expire(redisKey, ventanaSegundos);
      }
      const ttl = await redis.ttl(redisKey);
      const reintentar = ttl > 0 ? ttl : ventanaSegundos;
      return {
        permitido: actual <= limite,
        restantes: Math.max(0, limite - actual),
        reintentarEnSegundos: actual <= limite ? 0 : reintentar,
      };
    } catch {
      // Fallback en memoria si Redis falla transitoriamente
    }
  }

  const now = Date.now();
  const existing = memoryBuckets.get(redisKey);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(redisKey, {
      count: 1,
      resetAt: now + ventanaSegundos * 1000,
    });
    return {
      permitido: true,
      restantes: Math.max(0, limite - 1),
      reintentarEnSegundos: 0,
    };
  }

  existing.count += 1;
  const reintentar = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    permitido: existing.count <= limite,
    restantes: Math.max(0, limite - existing.count),
    reintentarEnSegundos: existing.count <= limite ? 0 : reintentar,
  };
}
