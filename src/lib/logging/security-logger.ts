import { db } from "@/lib/db";

export type NivelLog = "INFO" | "WARN" | "ERROR" | "CRITICAL";

const SENSITIVE_KEY_PATTERN =
  /password|contrasena|pass|token|secret|authorization|cookie|jwt|apikey|api_key|smtp_pass|\brut\b|rut_|telefono|fono|email|correo|direccion|domicilio|fibe|informante_nombre|informanteNombre/i;

/**
 * Redacta recursivamente claves sensibles para evitar exposición de credenciales o PII en logs.
 */
export function sanitizarObjetoLog(valor: unknown, profundidad = 0): unknown {
  if (profundidad > 5 || valor === null || valor === undefined) {
    return valor;
  }
  if (Array.isArray(valor)) {
    return valor.slice(0, 25).map((item) => sanitizarObjetoLog(item, profundidad + 1));
  }
  if (typeof valor === "object") {
    const resultado: Record<string, unknown> = {};
    for (const [clave, val] of Object.entries(valor as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(clave)) {
        resultado[clave] = "[REDACTED]";
      } else {
        resultado[clave] = sanitizarObjetoLog(val, profundidad + 1);
      }
    }
    return resultado;
  }
  return valor;
}

/**
 * Emite un registro estructurado JSON para monitoreo y correlación de eventos.
 */
export function logSeguridad(
  nivel: NivelLog,
  evento: string,
  contexto: Record<string, unknown> = {}
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    nivel,
    evento,
    ...(sanitizarObjetoLog(contexto) as Record<string, unknown>),
  };

  const line = JSON.stringify(payload);
  if (nivel === "ERROR" || nivel === "CRITICAL") {
    console.error(line);
  } else if (nivel === "WARN") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export interface AuditoriaSeguridadParams {
  evento: string;
  severidad?: "INFO" | "WARN" | "HIGH" | "CRITICAL";
  usuarioId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  ruta?: string | null;
  metodo?: string | null;
  codigoHttp?: number | null;
  detalle?: Record<string, unknown> | null;
}

function enviarAlertaWebhookBestEffort(payload: Record<string, unknown>): void {
  const webhookUrl = process.env.SECURITY_ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl || process.env.VITEST === "true") {
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  void fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: controller.signal,
  })
    .catch(() => undefined)
    .finally(() => clearTimeout(timer));
}

/**
 * Registra un evento relevante de seguridad en la tabla `auditoria_seguridad` y emite
 * alerta estructurada (y webhook opcional) ante señales de abuso (severidad HIGH o CRITICAL).
 */
export async function registrarAuditoriaSeguridad(
  params: AuditoriaSeguridadParams
): Promise<void> {
  const severidad = params.severidad ?? "INFO";
  const detalleSanitizado = params.detalle
    ? (sanitizarObjetoLog(params.detalle) as Record<string, unknown>)
    : null;

  if (severidad === "HIGH" || severidad === "CRITICAL") {
    const alertaPayload = {
      evento: `SECURITY_ALERT:${params.evento}`,
      severidad,
      usuarioId: params.usuarioId ?? null,
      ip: params.ip ?? null,
      ruta: params.ruta ?? null,
      metodo: params.metodo ?? null,
      codigoHttp: params.codigoHttp ?? null,
      detalle: detalleSanitizado,
      timestamp: new Date().toISOString(),
    };
    logSeguridad("CRITICAL", `SECURITY_ALERT:${params.evento}`, alertaPayload);
    enviarAlertaWebhookBestEffort(alertaPayload);
  } else {
    logSeguridad(severidad === "WARN" ? "WARN" : "INFO", params.evento, {
      usuarioId: params.usuarioId ?? null,
      ip: params.ip ?? null,
      ruta: params.ruta ?? null,
      codigoHttp: params.codigoHttp ?? null,
    });
  }

  try {
    await db
      .insertInto("auditoria_seguridad")
      .values({
        evento: params.evento,
        severidad,
        usuario_id: params.usuarioId ?? null,
        ip: params.ip ?? null,
        user_agent: params.userAgent ?? null,
        ruta: params.ruta ?? null,
        metodo: params.metodo ?? null,
        codigo_http: params.codigoHttp ?? null,
        detalle_json: detalleSanitizado ? JSON.stringify(detalleSanitizado) : null,
      })
      .execute();
  } catch (error) {
    if (process.env.VITEST !== "true") {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          nivel: "ERROR",
          evento: "AUDIT_DB_WRITE_ERROR",
          eventoOriginal: params.evento,
          error: error instanceof Error ? error.message : String(error),
        })
      );
    }
  }
}
