import { ensureRedisReady, getRedisClient } from "@/lib/redis";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";

export type TipoAnomalia = "auth_denied" | "server_5xx";

const memoryAnomalyCounters = new Map<string, { count: number; resetAt: number }>();
const memoryAlertCooldown = new Map<string, number>();

const WINDOW_SECONDS = 300;
const THRESHOLD_AUTH_DENIED = 10;
const THRESHOLD_SERVER_5XX = 20;

async function incrementarContadorVentana(
  key: string,
  windowSeconds: number
): Promise<number> {
  const redisListo = await ensureRedisReady(150);
  const redis = getRedisClient();
  if (redisListo && redis && redis.status === "ready") {
    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }
      return count;
    } catch {
      // Fallback en memoria
    }
  }

  const now = Date.now();
  const entry = memoryAnomalyCounters.get(key);
  if (!entry || entry.resetAt <= now) {
    memoryAnomalyCounters.set(key, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return 1;
  }
  entry.count += 1;
  return entry.count;
}

async function enCooldownAlerta(cooldownKey: string): Promise<boolean> {
  const now = Date.now();
  const memUntil = memoryAlertCooldown.get(cooldownKey);
  if (memUntil && memUntil > now) {
    return true;
  }

  const redisListo = await ensureRedisReady(150);
  const redis = getRedisClient();
  if (redisListo && redis && redis.status === "ready") {
    try {
      const set = await redis.set(cooldownKey, "1", "EX", WINDOW_SECONDS, "NX");
      if (set !== "OK") {
        memoryAlertCooldown.set(cooldownKey, now + WINDOW_SECONDS * 1000);
        return true;
      }
      memoryAlertCooldown.set(cooldownKey, now + WINDOW_SECONDS * 1000);
      return false;
    } catch {
      // Fallback en memoria
    }
  }

  memoryAlertCooldown.set(cooldownKey, now + WINDOW_SECONDS * 1000);
  return false;
}

/**
 * Registra eventos de error/denegación para detectar anomalías operativas (PCG-09):
 * - Ráfagas de 401/403/IDOR/CSRF (>= 10 en 5 min por actor/IP)
 * - Picos de errores 5xx (>= 20 en 5 min)
 */
export async function registrarEventoAnomalia(params: {
  tipo: TipoAnomalia;
  clave?: string;
}): Promise<void> {
  if (process.env.VITEST === "true" && process.env.ANOMALY_TEST_ENABLED !== "true") {
    return;
  }

  const { tipo, clave = "global" } = params;
  const threshold = tipo === "auth_denied" ? THRESHOLD_AUTH_DENIED : THRESHOLD_SERVER_5XX;
  const counterKey = `sgrai:anomaly:${tipo}:${clave}`;
  const count = await incrementarContadorVentana(counterKey, WINDOW_SECONDS);

  if (count >= threshold) {
    const cooldownKey = `sgrai:anomaly:cooldown:${tipo}:${clave}`;
    const alreadyAlerted = await enCooldownAlerta(cooldownKey);
    if (!alreadyAlerted) {
      await registrarAuditoriaSeguridad({
        evento:
          tipo === "auth_denied"
            ? "ANOMALIA_ACCESOS_DENEGADOS"
            : "ANOMALIA_ERRORES_5XX",
        severidad: "CRITICAL",
        modulo: "SEGURIDAD",
        accion: "ALERTA",
        resumen:
          tipo === "auth_denied"
            ? `Anomalía detectada: ${count} denegaciones de acceso/autenticación en 5 min`
            : `Anomalía detectada: ${count} errores internos 5xx en 5 min`,
        detalle: {
          tipoAnomalia: tipo,
          clave,
          eventosEnVentana: count,
          ventanaSegundos: WINDOW_SECONDS,
        },
      });
    }
  }
}

export function resetAnomalyDetectorForTesting(): void {
  memoryAnomalyCounters.clear();
  memoryAlertCooldown.clear();
}
