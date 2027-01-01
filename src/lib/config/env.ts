import { createHash } from "node:crypto";
import { isIP } from "node:net";

const LEGACY_INSECURE_JWT_SECRET =
  "super-secreto-seguridad-sgrai-valdivia-2026-min-32-chars";

const MIN_JWT_SECRET_LENGTH = 32;

function validarSecretoJwtIndividual(secret: string, nombreVar: string): string {
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `[SGRAI Config Error] ${nombreVar} debe tener al menos ${MIN_JWT_SECRET_LENGTH} caracteres.`
    );
  }
  if (secret === LEGACY_INSECURE_JWT_SECRET) {
    throw new Error(
      `[SGRAI Config Error] ${nombreVar} no puede utilizar el secreto predeterminado de desarrollo anterior.`
    );
  }
  return secret;
}

/**
 * Obtiene y valida el secreto criptográfico para firma y verificación de JWT.
 * Falla explícitamente si falta, es menor a 32 caracteres o coincide con el antiguo secreto hardcodeado.
 */
export function obtenerJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "[SGRAI Config Error] La variable de entorno JWT_SECRET es obligatoria y no tiene valor predeterminado."
    );
  }
  return validarSecretoJwtIndividual(secret, "JWT_SECRET");
}

/**
 * Retorna la lista de secretos válidos para verificar JWT (actual y opcionalmente anterior para rotación sin corte).
 */
export function obtenerJwtSecretsVerificacion(): string[] {
  const actual = obtenerJwtSecret();
  const previo = process.env.JWT_SECRET_PREVIOUS?.trim();
  if (!previo) {
    return [actual];
  }
  validarSecretoJwtIndividual(previo, "JWT_SECRET_PREVIOUS");
  if (previo === actual) {
    return [actual];
  }
  return [actual, previo];
}

function parsearClaveAes256(raw: string, nombreVar: string): Buffer {
  const limpio = raw.trim();
  let buf: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(limpio)) {
    buf = Buffer.from(limpio, "hex");
  } else {
    buf = Buffer.from(limpio, "base64");
  }
  if (buf.length !== 32) {
    throw new Error(
      `[SGRAI Config Error] ${nombreVar} debe representar exactamente 32 bytes (64 hex o 44 base64).`
    );
  }
  return buf;
}

function hashKidCorto(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex").slice(0, 12);
}

/**
 * Obtiene la clave AES-256-GCM para cifrado de datos sensibles en BD (ej. `datos_fibe`).
 * En producción es obligatoria; en desarrollo/tests puede omitirse.
 */
export function obtenerClaveCifradoDatos(): {
  actual: Buffer;
  anterior: Buffer | null;
  kidActual: string;
  kidAnterior: string | null;
} | null {
  const rawActual = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (!rawActual) {
    return null;
  }
  const actual = parsearClaveAes256(rawActual, "DATA_ENCRYPTION_KEY");
  const rawAnterior = process.env.DATA_ENCRYPTION_KEY_PREVIOUS?.trim();
  const anterior = rawAnterior
    ? parsearClaveAes256(rawAnterior, "DATA_ENCRYPTION_KEY_PREVIOUS")
    : null;

  return {
    actual,
    anterior,
    kidActual: hashKidCorto(actual),
    kidAnterior: anterior ? hashKidCorto(anterior) : null,
  };
}

function esIpPrivadaOLocal(hostname: string): boolean {
  const limpio = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (limpio === "localhost" || limpio.endsWith(".local") || limpio === "::1") {
    return true;
  }
  if (isIP(limpio) === 4) {
    const [a, b] = limpio.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (isIP(limpio) === 6) {
    if (limpio.startsWith("fe80:") || limpio.startsWith("fc") || limpio.startsWith("fd")) {
      return true;
    }
  }
  return false;
}

/**
 * Valida que una URL de webhook saliente use HTTPS y no apunte a direcciones internas/loopback/metadata.
 */
export function validarUrlWebhookSegura(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(
      "[SGRAI Config Error] SECURITY_ALERT_WEBHOOK_URL tiene un formato de URL inválido."
    );
  }
  if (parsed.protocol !== "https:") {
    throw new Error(
      "[SGRAI Config Error] SECURITY_ALERT_WEBHOOK_URL debe utilizar el protocolo HTTPS."
    );
  }
  if (esIpPrivadaOLocal(parsed.hostname)) {
    throw new Error(
      "[SGRAI Config Error] SECURITY_ALERT_WEBHOOK_URL no puede apuntar a hosts locales o redes privadas."
    );
  }
  return parsed;
}

/**
 * Obtiene y valida la cadena de conexión a PostgreSQL.
 * Falla explícitamente si DATABASE_URL no está configurada (sin credenciales por defecto).
 */
export function obtenerDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "[SGRAI Config Error] La variable de entorno DATABASE_URL es obligatoria y no tiene credenciales predeterminadas."
    );
  }
  return url;
}

/**
 * Valida la configuración crítica de seguridad antes de iniciar el servidor HTTP/Socket.IO.
 * En producción (NODE_ENV === "production") aplica controles fail-closed estrictos.
 */
export function validarConfiguracionSeguridad(): void {
  obtenerJwtSecretsVerificacion();
  const dbUrl = obtenerDatabaseUrl();

  if (process.env.NODE_ENV === "production") {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.trim();
    if (!allowedOrigins || allowedOrigins === "*") {
      throw new Error(
        "[SGRAI Config Error] En producción ALLOWED_ORIGINS debe definir una lista explícita de orígenes permitidos (sin '*')."
      );
    }

    if (process.env.COOKIE_SECURE?.trim().toLowerCase() === "false") {
      throw new Error(
        "[SGRAI Config Error] En producción COOKIE_SECURE no puede ser 'false' (las cookies de sesión deben ser Secure)."
      );
    }

    if (process.env.ANTIVIRUS_FAIL_OPEN?.trim().toLowerCase() === "true") {
      throw new Error(
        "[SGRAI Config Error] En producción ANTIVIRUS_FAIL_OPEN no puede ser 'true'."
      );
    }

    if (
      process.env.VITEST !== "true" &&
      process.env.ALLOW_SUPERUSER_DB_IN_PROD !== "true"
    ) {
      try {
        const parsedDb = new URL(dbUrl);
        if (decodeURIComponent(parsedDb.username || "").toLowerCase() === "postgres") {
          throw new Error(
            "[SGRAI Config Error] En producción DATABASE_URL no debe conectarse como superusuario 'postgres' (use el rol de mínimo privilegio sgrai_app)."
          );
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("[SGRAI Config Error]")) {
          throw err;
        }
      }
    }

    if (process.env.VITEST !== "true") {
      const claveCifrado = obtenerClaveCifradoDatos();
      if (!claveCifrado) {
        throw new Error(
          "[SGRAI Config Error] En producción DATA_ENCRYPTION_KEY es obligatoria para cifrar datos sensibles (FIBE)."
        );
      }
    }

    const webhookUrl = process.env.SECURITY_ALERT_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      validarUrlWebhookSegura(webhookUrl);
    }

    const redisUrl = process.env.REDIS_URL?.trim();
    if (!redisUrl) {
      throw new Error(
        "[SGRAI Config Error] En producción REDIS_URL es obligatoria."
      );
    }
    try {
      const parsedRedis = new URL(redisUrl);
      if (!parsedRedis.password) {
        throw new Error(
          "[SGRAI Config Error] En producción REDIS_URL debe incluir contraseña de autenticación."
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("[SGRAI Config Error]")) {
        throw err;
      }
      throw new Error("[SGRAI Config Error] REDIS_URL tiene un formato inválido.");
    }

    if (process.env.MAIL_TRANSPORT?.trim().toLowerCase() !== "smtp") {
      throw new Error(
        "[SGRAI Config Error] En producción MAIL_TRANSPORT debe ser 'smtp' (ConsoleEmailSender está prohibido)."
      );
    }

    if (process.env.VITEST !== "true" && process.env.ANTIVIRUS_ENABLED?.trim().toLowerCase() === "false") {
      throw new Error(
        "[SGRAI Config Error] En producción ANTIVIRUS_ENABLED no puede estar deshabilitado ('false')."
      );
    }
  }
}
