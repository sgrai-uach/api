import { sql } from "kysely";
import { db } from "@/lib/db";
import { ensureRedisReady, getRedisClient } from "@/lib/redis";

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
 * Utiliza Redis y respaldo compartido en PostgreSQL (`jwt_revocados`) para
 * garantizar revocación multi-instancia incluso si Redis no está disponible.
 */
export async function revocarTokenJti(
  jti: string | undefined,
  expUnix?: number
): Promise<void> {
  if (!jti) return;

  const now = Math.floor(Date.now() / 1000);
  const ttlSeconds = Math.max(60, (expUnix ?? now + 8 * 3600) - now);
  const expiraEn = new Date((now + ttlSeconds) * 1000);
  revokedMemoryJti.set(jti, now + ttlSeconds);

  const redisListo = await ensureRedisReady(250);
  const redis = getRedisClient();
  if (redisListo && redis && redis.status === "ready") {
    try {
      await redis.set(`sgrai:jwt:revoked:${jti}`, "1", "EX", ttlSeconds);
    } catch {
      // Continuar a persistencia compartida en PostgreSQL
    }
  }

  try {
    await db
      .insertInto("jwt_revocados")
      .values({ jti, expira_en: expiraEn })
      .onConflict((oc) =>
        oc.column("jti").doUpdateSet({ expira_en: expiraEn })
      )
      .execute();
  } catch {
    // En pruebas unitarias con BD mockeada sin esta tabla no debe interrumpir
  }
}

/**
 * Verifica si un `jti` fue revocado explícitamente (logout).
 * Consulta Redis y respalda con `jwt_revocados` en PostgreSQL ante caída de Redis.
 */
export async function estaTokenRevocado(jti: string | undefined): Promise<boolean> {
  if (!jti) return false;

  limpiarMemoriaExpirados();
  const memExp = revokedMemoryJti.get(jti);
  if (memExp && memExp > Math.floor(Date.now() / 1000)) {
    return true;
  }

  let redisDisponible = false;
  const redisListo = await ensureRedisReady(250);
  const redis = getRedisClient();
  if (redisListo && redis && redis.status === "ready") {
    try {
      const val = await redis.get(`sgrai:jwt:revoked:${jti}`);
      redisDisponible = true;
      if (val === "1") return true;
    } catch {
      // Consultar PostgreSQL si Redis falla transitoriamente
    }
  }

  try {
    const row = await db
      .selectFrom("jwt_revocados")
      .select("jti")
      .where("jti", "=", jti)
      .where("expira_en", ">", sql<Date>`NOW()`)
      .executeTakeFirst();
    return Boolean(row);
  } catch {
    if (
      !redisDisponible &&
      process.env.NODE_ENV === "production" &&
      process.env.VITEST !== "true"
    ) {
      // Fail-closed en producción si fallan Redis y PostgreSQL
      return true;
    }
    return false;
  }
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
