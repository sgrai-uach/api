const LEGACY_INSECURE_JWT_SECRET =
  "super-secreto-seguridad-sgrai-valdivia-2026-min-32-chars";

const MIN_JWT_SECRET_LENGTH = 32;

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
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `[SGRAI Config Error] JWT_SECRET debe tener al menos ${MIN_JWT_SECRET_LENGTH} caracteres.`
    );
  }
  if (secret === LEGACY_INSECURE_JWT_SECRET) {
    throw new Error(
      "[SGRAI Config Error] JWT_SECRET no puede utilizar el secreto predeterminado de desarrollo anterior."
    );
  }
  return secret;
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
  obtenerJwtSecret();
  obtenerDatabaseUrl();

  if (process.env.NODE_ENV === "production") {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.trim();
    if (!allowedOrigins || allowedOrigins === "*") {
      throw new Error(
        "[SGRAI Config Error] En producción ALLOWED_ORIGINS debe definir una lista explícita de orígenes permitidos (sin '*')."
      );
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
