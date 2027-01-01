import { createHmac } from "node:crypto";
import { db } from "@/lib/db";
import { validarUrlWebhookSegura } from "@/lib/config/env";

export type NivelLog = "INFO" | "WARN" | "ERROR" | "CRITICAL";

export const MODULOS_AUDITORIA = [
  "AUTENTICACION",
  "ROLES_PERMISOS",
  "CONFIGURACION",
  "PERSONAL",
  "RECURSOS",
  "UNIDADES",
  "OPERACIONES",
  "REPORTES",
  "SEGURIDAD",
] as const;

export type ModuloAuditoria = (typeof MODULOS_AUDITORIA)[number];

export const ACCIONES_AUDITORIA = [
  "LOGIN",
  "LOGOUT",
  "CREAR",
  "ACTUALIZAR",
  "ELIMINAR",
  "DESACTIVAR",
  "CAMBIAR_PERMISOS",
  "BLOQUEO",
  "DENEGADO",
  "RESTABLECER_PASSWORD",
  "EXPORTAR",
  "ALERTA",
  "EVENTO",
] as const;

export type AccionAuditoria = (typeof ACCIONES_AUDITORIA)[number];

export const SEVERIDADES_AUDITORIA = ["INFO", "WARN", "HIGH", "CRITICAL"] as const;

export type SeveridadAuditoria = (typeof SEVERIDADES_AUDITORIA)[number];

const SENSITIVE_KEY_PATTERN =
  /password|contrasena|pass|token|secret|authorization|cookie|jwt|apikey|api_key|smtp_pass|(?<![a-z])rut(?![a-z])|_rut|rut_|contactoRut|informanteRut|usuarioRut|telefono|celular|fono|email|correo|direccion|domicilio|fibe|informante_nombre|informanteNombre|contacto_nombre|contactoNombre|caller_phone|callerPhone|datos_grupo_familiar|integrantes|familias/i;

/**
 * Redacta tokens JWT, Bearer, RUTs chilenos y correos electrónicos en cadenas de texto libre.
 */
export function redactarValoresSensiblesTexto(texto: string): string {
  return texto
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_JWT]")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")
    .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g, "[REDACTED_RUT]");
}

/**
 * Redacta recursivamente claves y valores sensibles para evitar exposición de credenciales o PII en logs.
 */
export function sanitizarObjetoLog(valor: unknown, profundidad = 0): unknown {
  if (profundidad > 5 || valor === null || valor === undefined) {
    return valor;
  }
  if (typeof valor === "string") {
    return redactarValoresSensiblesTexto(valor);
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
 * Registra un error de forma segura sin exponer detalles SQL ni PII en consola.
 */
export function logErrorSeguro(contexto: string, error: unknown): void {
  const errObj = error instanceof Error ? error : null;
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : undefined;
  logSeguridad("ERROR", "API_ERROR", {
    contexto,
    errorName: errObj?.name ?? typeof error,
    ...(code ? { code } : {}),
    message: errObj ? redactarValoresSensiblesTexto(errObj.message) : "Error desconocido",
  });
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

export interface MetadatosInferidosAuditoria {
  modulo: ModuloAuditoria;
  accion: AccionAuditoria;
  entidadTipo: string | null;
  resumen: string;
}

const CATALOGO_METADATOS_EVENTOS: Record<string, MetadatosInferidosAuditoria> = {
  LOGIN_EXITOSO: {
    modulo: "AUTENTICACION",
    accion: "LOGIN",
    entidadTipo: "usuario",
    resumen: "Inicio de sesión exitoso",
  },
  LOGIN_FALLIDO: {
    modulo: "AUTENTICACION",
    accion: "LOGIN",
    entidadTipo: "usuario",
    resumen: "Intento de inicio de sesión fallido",
  },
  LOGIN_BLOQUEADO: {
    modulo: "AUTENTICACION",
    accion: "BLOQUEO",
    entidadTipo: "usuario",
    resumen: "Intento de ingreso bloqueado por intentos fallidos previos",
  },
  CUENTA_BLOQUEADA_FUERZA_BRUTA: {
    modulo: "AUTENTICACION",
    accion: "BLOQUEO",
    entidadTipo: "usuario",
    resumen: "Cuenta bloqueada temporalmente por exceso de intentos fallidos",
  },
  LOGIN_CUENTA_INACTIVA: {
    modulo: "AUTENTICACION",
    accion: "DENEGADO",
    entidadTipo: "usuario",
    resumen: "Intento de inicio de sesión con cuenta deshabilitada",
  },
  LOGIN_RATE_LIMIT_EXCEDIDO: {
    modulo: "AUTENTICACION",
    accion: "DENEGADO",
    entidadTipo: "usuario",
    resumen: "Límite de intentos de inicio de sesión excedido",
  },
  LOGOUT: {
    modulo: "AUTENTICACION",
    accion: "LOGOUT",
    entidadTipo: "usuario",
    resumen: "Cierre de sesión",
  },
  RECUPERACION_PASSWORD_SOLICITADA: {
    modulo: "AUTENTICACION",
    accion: "RESTABLECER_PASSWORD",
    entidadTipo: "usuario",
    resumen: "Solicitud de recuperación de contraseña generada",
  },
  PASSWORD_RESTABLECIDA: {
    modulo: "AUTENTICACION",
    accion: "RESTABLECER_PASSWORD",
    entidadTipo: "usuario",
    resumen: "Contraseña restablecida mediante token de recuperación",
  },
  ROL_CREADO: {
    modulo: "ROLES_PERMISOS",
    accion: "CREAR",
    entidadTipo: "rol",
    resumen: "Creación de rol de usuario",
  },
  ROL_ELIMINADO: {
    modulo: "ROLES_PERMISOS",
    accion: "ELIMINAR",
    entidadTipo: "rol",
    resumen: "Eliminación de rol de usuario",
  },
  PERMISOS_ROL_ACTUALIZADOS: {
    modulo: "ROLES_PERMISOS",
    accion: "CAMBIAR_PERMISOS",
    entidadTipo: "rol",
    resumen: "Actualización de permisos asignados a rol",
  },
  ACCESO_DENEGADO_RBAC: {
    modulo: "ROLES_PERMISOS",
    accion: "DENEGADO",
    entidadTipo: "rol",
    resumen: "Acceso denegado por validación de permisos RBAC",
  },
  TIPO_AFECTACION_CREADO: {
    modulo: "CONFIGURACION",
    accion: "CREAR",
    entidadTipo: "tipo_afectacion",
    resumen: "Creación de tipo de afectación",
  },
  TIPO_AFECTACION_ACTUALIZADO: {
    modulo: "CONFIGURACION",
    accion: "ACTUALIZAR",
    entidadTipo: "tipo_afectacion",
    resumen: "Actualización de tipo de afectación",
  },
  TIPO_AFECTACION_ELIMINADO: {
    modulo: "CONFIGURACION",
    accion: "ELIMINAR",
    entidadTipo: "tipo_afectacion",
    resumen: "Eliminación de tipo de afectación",
  },
  CUADRANTE_CREADO: {
    modulo: "CONFIGURACION",
    accion: "CREAR",
    entidadTipo: "cuadrante",
    resumen: "Creación de cuadrante territorial",
  },
  CUADRANTE_ACTUALIZADO: {
    modulo: "CONFIGURACION",
    accion: "ACTUALIZAR",
    entidadTipo: "cuadrante",
    resumen: "Actualización de cuadrante territorial",
  },
  CUADRANTE_ELIMINADO: {
    modulo: "CONFIGURACION",
    accion: "ELIMINAR",
    entidadTipo: "cuadrante",
    resumen: "Eliminación de cuadrante territorial",
  },
  EMPLEADO_CREADO: {
    modulo: "PERSONAL",
    accion: "CREAR",
    entidadTipo: "usuario",
    resumen: "Registro de nuevo funcionario en el sistema",
  },
  EMPLEADO_ACTUALIZADO: {
    modulo: "PERSONAL",
    accion: "ACTUALIZAR",
    entidadTipo: "usuario",
    resumen: "Actualización de ficha de funcionario",
  },
  USUARIO_ROL_CAMBIADO: {
    modulo: "PERSONAL",
    accion: "ACTUALIZAR",
    entidadTipo: "usuario",
    resumen: "Cambio de rol asignado a funcionario",
  },
  EMPLEADO_DESACTIVADO: {
    modulo: "PERSONAL",
    accion: "DESACTIVAR",
    entidadTipo: "usuario",
    resumen: "Desactivación lógica de funcionario",
  },
  RECURSO_CREADO: {
    modulo: "RECURSOS",
    accion: "CREAR",
    entidadTipo: "recurso",
    resumen: "Registro de recurso logístico",
  },
  RECURSO_ACTUALIZADO: {
    modulo: "RECURSOS",
    accion: "ACTUALIZAR",
    entidadTipo: "recurso",
    resumen: "Actualización de recurso logístico",
  },
  RECURSO_ELIMINADO: {
    modulo: "RECURSOS",
    accion: "ELIMINAR",
    entidadTipo: "recurso",
    resumen: "Eliminación de recurso logístico",
  },
  CUADRILLA_CREADA: {
    modulo: "UNIDADES",
    accion: "CREAR",
    entidadTipo: "cuadrilla",
    resumen: "Creación de cuadrilla operativa",
  },
  CUADRILLA_ACTUALIZADA: {
    modulo: "UNIDADES",
    accion: "ACTUALIZAR",
    entidadTipo: "cuadrilla",
    resumen: "Actualización de cuadrilla operativa",
  },
  CUADRILLA_DESACTIVADA: {
    modulo: "UNIDADES",
    accion: "DESACTIVAR",
    entidadTipo: "cuadrilla",
    resumen: "Desactivación de cuadrilla operativa",
  },
  PATRULLA_CREADA: {
    modulo: "UNIDADES",
    accion: "CREAR",
    entidadTipo: "patrulla",
    resumen: "Creación de patrulla verificadora",
  },
  PATRULLA_ACTUALIZADA: {
    modulo: "UNIDADES",
    accion: "ACTUALIZAR",
    entidadTipo: "patrulla",
    resumen: "Actualización de patrulla verificadora",
  },
  PATRULLA_ESTADO_ACTUALIZADO: {
    modulo: "UNIDADES",
    accion: "ACTUALIZAR",
    entidadTipo: "patrulla",
    resumen: "Cambio de estado operativo de patrulla",
  },
  PATRULLA_DESACTIVADA: {
    modulo: "UNIDADES",
    accion: "DESACTIVAR",
    entidadTipo: "patrulla",
    resumen: "Desactivación de patrulla verificadora",
  },
  PUNTO_CRITICO_CREADO: {
    modulo: "OPERACIONES",
    accion: "CREAR",
    entidadTipo: "punto_critico",
    resumen: "Registro de punto crítico preventivo",
  },
  PUNTO_CRITICO_ACTUALIZADO: {
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "punto_critico",
    resumen: "Actualización de punto crítico preventivo",
  },
  PUNTO_CRITICO_ELIMINADO: {
    modulo: "OPERACIONES",
    accion: "ELIMINAR",
    entidadTipo: "punto_critico",
    resumen: "Eliminación de punto crítico preventivo",
  },
  EVENTO_ATP_CREADO: {
    modulo: "OPERACIONES",
    accion: "CREAR",
    entidadTipo: "evento_atp",
    resumen: "Creación de evento de Alerta Temprana Preventiva",
  },
  EVENTO_ATP_ACTUALIZADO: {
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "evento_atp",
    resumen: "Actualización de evento de Alerta Temprana Preventiva",
  },
  EVENTO_ATP_ELIMINADO: {
    modulo: "OPERACIONES",
    accion: "ELIMINAR",
    entidadTipo: "evento_atp",
    resumen: "Eliminación lógica de evento de Alerta Temprana Preventiva",
  },
  INFORME_SENAPRED_EXPORTADO: {
    modulo: "REPORTES",
    accion: "EXPORTAR",
    entidadTipo: "reporte_senapred",
    resumen: "Emisión y exportación de Informe Alfa 37-G SENAPRED",
  },
  AUDITORIA_EXPORTADA: {
    modulo: "REPORTES",
    accion: "EXPORTAR",
    entidadTipo: "auditoria_seguridad",
    resumen: "Exportación CSV del registro de auditoría del sistema",
  },
  MALWARE_DETECTADO: {
    modulo: "SEGURIDAD",
    accion: "ALERTA",
    entidadTipo: "adjunto",
    resumen: "Archivo malicioso detectado por escaneo antivirus",
  },
  ANTIVIRUS_NO_DISPONIBLE: {
    modulo: "SEGURIDAD",
    accion: "ALERTA",
    entidadTipo: "servicio",
    resumen: "Servicio antivirus ClamAV no disponible durante carga",
  },
  SOCKET_SALA_DENEGADA: {
    modulo: "SEGURIDAD",
    accion: "DENEGADO",
    entidadTipo: "socket",
    resumen: "Suscripción denegada a sala de telemetría Socket.IO",
  },
  AUTH_DB_CHECK_ERROR: {
    modulo: "SEGURIDAD",
    accion: "ALERTA",
    entidadTipo: "sesion",
    resumen: "Error al verificar vigencia de sesión en base de datos",
  },
  ADJUNTO_LISTADO: {
    modulo: "OPERACIONES",
    accion: "EVENTO",
    entidadTipo: "adjunto",
    resumen: "Consulta de evidencias multimedia",
  },
  ADJUNTO_DESCARGADO: {
    modulo: "OPERACIONES",
    accion: "EVENTO",
    entidadTipo: "adjunto",
    resumen: "Visualización o descarga de archivo de evidencia",
  },
  FIBE_PDF_EXPORTADA: {
    modulo: "REPORTES",
    accion: "EXPORTAR",
    entidadTipo: "evento_asistencia_social",
    resumen: "Descarga PDF de Ficha FIBE",
  },
  FIBE_CONSULTADA: {
    modulo: "OPERACIONES",
    accion: "EVENTO",
    entidadTipo: "evento_asistencia_social",
    resumen: "Consulta de casos de asistencia social / FIBE",
  },
  FIBE_ACTUALIZADA: {
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "evento_asistencia_social",
    resumen: "Registro o actualización de Ficha FIBE",
  },
  CASO_SOCIAL_FINALIZADO: {
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "evento_asistencia_social",
    resumen: "Cierre de caso de asistencia social",
  },
  ACCESO_DENEGADO_EXPEDIENTE: {
    modulo: "SEGURIDAD",
    accion: "DENEGADO",
    entidadTipo: "expediente",
    resumen: "Acceso denegado por titularidad o alcance territorial de expediente",
  },
  ACCESO_DENEGADO_TERRENO: {
    modulo: "AUTENTICACION",
    accion: "DENEGADO",
    entidadTipo: "usuario",
    resumen: "Acceso denegado al canal de terreno",
  },
  TOKEN_INVALIDO_O_REVOCADO: {
    modulo: "AUTENTICACION",
    accion: "DENEGADO",
    entidadTipo: "sesion",
    resumen: "Intento de uso de token inválido, expirado o revocado",
  },
  CSRF_RECHAZADO: {
    modulo: "SEGURIDAD",
    accion: "DENEGADO",
    entidadTipo: "csrf",
    resumen: "Solicitud bloqueada por política CSRF",
  },
  ANOMALIA_ACCESOS_DENEGADOS: {
    modulo: "SEGURIDAD",
    accion: "ALERTA",
    entidadTipo: "anomalia",
    resumen: "Ráfaga anómala de accesos denegados detectada",
  },
  ANOMALIA_ERRORES_5XX: {
    modulo: "SEGURIDAD",
    accion: "ALERTA",
    entidadTipo: "anomalia",
    resumen: "Tasa elevada de errores 5xx detectada",
  },
  ARCO_EXPORTACION: {
    modulo: "SEGURIDAD",
    accion: "EXPORTAR",
    entidadTipo: "titular",
    resumen: "Exportación de datos personales por solicitud ARCO",
  },
  ARCO_ANONIMIZACION: {
    modulo: "SEGURIDAD",
    accion: "DESACTIVAR",
    entidadTipo: "titular",
    resumen: "Anonimización de datos personales por solicitud ARCO",
  },
};

/**
 * Infiere módulo, acción, tipo de entidad y resumen por defecto a partir del nombre del evento.
 */
export function inferirMetadatosAuditoria(evento: string): MetadatosInferidosAuditoria {
  const existente = CATALOGO_METADATOS_EVENTOS[evento];
  if (existente) {
    return existente;
  }

  return {
    modulo: "SEGURIDAD",
    accion: "EVENTO",
    entidadTipo: null,
    resumen: evento.replace(/_/g, " ").toLowerCase(),
  };
}

export interface AuditoriaSeguridadParams {
  evento: string;
  severidad?: SeveridadAuditoria;
  modulo?: ModuloAuditoria;
  accion?: AccionAuditoria;
  entidadTipo?: string | null;
  entidadId?: string | null;
  entidadNombre?: string | null;
  resumen?: string | null;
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

  let validatedUrl: URL;
  try {
    validatedUrl = validarUrlWebhookSegura(webhookUrl);
  } catch (err) {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        nivel: "ERROR",
        evento: "SECURITY_ALERT_WEBHOOK_INVALID_URL",
        error: err instanceof Error ? err.message : "URL inválida",
      })
    );
    return;
  }

  const bodyStr = JSON.stringify(payload);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const webhookSecret = process.env.SECURITY_ALERT_WEBHOOK_SECRET?.trim();
  if (webhookSecret) {
    const firma = createHmac("sha256", webhookSecret).update(bodyStr).digest("hex");
    headers["X-SGRAI-Signature-256"] = `sha256=${firma}`;
  }

  const intentarEnvio = async (intento: number): Promise<void> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const resp = await fetch(validatedUrl.toString(), {
        method: "POST",
        headers,
        body: bodyStr,
        signal: controller.signal,
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
    } catch (err) {
      if (intento === 1) {
        await new Promise((r) => setTimeout(r, 300));
        return intentarEnvio(2);
      }
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          nivel: "ERROR",
          evento: "SECURITY_ALERT_WEBHOOK_FAILED",
          eventoOriginal: payload.evento ?? "UNKNOWN",
          error: err instanceof Error ? err.message : String(err),
        })
      );
    } finally {
      clearTimeout(timer);
    }
  };

  void intentarEnvio(1);
}

function truncarTexto(valor: string | null | undefined, maxLen: number): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  return limpio.length > maxLen ? `${limpio.slice(0, maxLen - 1)}…` : limpio;
}

/**
 * Registra un evento relevante de seguridad o cambio de configuración en la tabla
 * `auditoria_seguridad` y emite alerta estructurada ante severidad HIGH o CRITICAL.
 */
export async function registrarAuditoriaSeguridad(
  params: AuditoriaSeguridadParams
): Promise<void> {
  const severidad = params.severidad ?? "INFO";
  const inferidos = inferirMetadatosAuditoria(params.evento);
  const modulo = params.modulo ?? inferidos.modulo;
  const accion = params.accion ?? inferidos.accion;
  const entidadTipo = truncarTexto(params.entidadTipo ?? inferidos.entidadTipo, 60);
  const entidadId = truncarTexto(params.entidadId, 80);
  const entidadNombre = truncarTexto(
    params.entidadNombre ? redactarValoresSensiblesTexto(params.entidadNombre) : null,
    180
  );
  const resumen = truncarTexto(
    redactarValoresSensiblesTexto(params.resumen ?? inferidos.resumen),
    500
  );

  const detalleSanitizado = params.detalle
    ? (sanitizarObjetoLog(params.detalle) as Record<string, unknown>)
    : null;

  if (severidad === "HIGH" || severidad === "CRITICAL") {
    const alertaPayload = {
      evento: `SECURITY_ALERT:${params.evento}`,
      modulo,
      accion,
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
      modulo,
      accion,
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
        modulo,
        accion,
        entidad_tipo: entidadTipo,
        entidad_id: entidadId,
        entidad_nombre: entidadNombre,
        resumen,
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
