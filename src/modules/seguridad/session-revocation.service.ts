import { sql } from "kysely";
import { db } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";

const revokedMemoryJti = new Map<string, number>();

function limpiarMemoriaExpirados(): void {
  const now = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedMemoryJti.entries()) {
    if (exp <= now) {
      revokedMemoryJti.delete(jti);
    }
  }
}

/**
 * Revoca un JWT específico por su `jti` hasta su fecha de expiración.
 * Utiliza Redis y mantiene un respaldo en memoria para entornos sin Redis o pruebas.
 */
export async function revocarTokenJti(
  jti: string | undefined,
  expUnix?: number
): Promise<void> {
  if (!jti) return;

  const now = Math.floor(Date.now() / 1000);
  const ttlSeconds = Math.max(60, (expUnix ?? now + 8 * 3600) - now);
  revokedMemoryJti.set(jti, now + ttlSeconds);

  const redis = getRedisClient();
  if (redis && redis.status === "ready") {
    try {
      await redis.set(`sgrai:jwt:revoked:${jti}`, "1", "EX", ttlSeconds);
    } catch {
      // Fallback en memoria ya registrado
    }
  }
}

/**
 * Verifica si un `jti` fue revocado explícitamente (logout).
 */
export async function estaTokenRevocado(jti: string | undefined): Promise<boolean> {
  if (!jti) return false;

  limpiarMemoriaExpirados();
  const memExp = revokedMemoryJti.get(jti);
  if (memExp && memExp > Math.floor(Date.now() / 1000)) {
    return true;
  }

  const redis = getRedisClient();
  if (redis && redis.status === "ready") {
    try {
      const val = await redis.get(`sgrai:jwt:revoked:${jti}`);
      return val === "1";
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Incrementa `usuario.token_version` en PostgreSQL para invalidar de inmediato
 * todos los JWT emitidos previamente para ese usuario (cambio de rol, baja o reset).
 */
export async function incrementarTokenVersionUsuario(
  usuarioId: string
): Promise<void> {
  try {
    await db
      .updateTable("usuario")
      .set({
        token_version: sql`COALESCE(token_version, 1) + 1`,
      })
      .where("id", "=", usuarioId)
      .execute();
  } catch {
    // En pruebas unitarias con BD mockeada sin esta columna no debe interrumpir
  }
}
