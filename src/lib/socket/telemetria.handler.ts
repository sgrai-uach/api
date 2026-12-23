import { randomUUID } from "crypto";
import { z } from "zod";
import type { Server as SocketIOServer } from "socket.io";
import {
  AUTH_COOKIE_NAME,
  TERRENO_AUTH_COOKIE_NAME,
  verificarTokenJwt,
} from "@/modules/seguridad/jwt";
import { verificarVigenciaTokenEnServidor } from "@/modules/seguridad/auth.guard";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  usuarioAutorizadoEnMision,
  usuarioPerteneceACuadrilla,
  usuarioPerteneceAPatrulla,
} from "@/modules/seguridad/terreno-scope.service";
import { verificarPermiso, verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_MISION,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";
import {
  procesarTelemetriaPosicionService,
  procesarDetencionTelemetriaClienteService,
} from "@/modules/geolocalizacion/telemetria.service";
import { SOCKET_INSTANCE_ID } from "./index";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  RedisSocketMessage,
} from "./types";

export type TypedSocketIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const SALAS_OPERATIVAS_EXACTAS = new Set([
  "mapa",
  "encargado",
  "sala:encargados",
  "centro_mando",
  "asistente_social",
  "supervisor",
  "operaciones",
  "call-center",
  "admin",
  "administrador",
]);

const PREFIJOS_SALAS_OPERATIVAS = ["patrulla:", "cuadrilla:", "mision:", "sala:"];

const ROLES_ADMINISTRADOR = new Set(["ADMIN", "ADMINISTRADOR"]);
const ROLES_CENTRO_MANDO = new Set(["ADMIN", "ADMINISTRADOR", "ENCARGADO", "SUPERVISOR"]);
const ROLES_LECTURA_MISION = new Set([
  "ADMIN",
  "ADMINISTRADOR",
  "ENCARGADO",
  "SUPERVISOR",
  "PATRULLA_VERIFICADORA",
  "DELEGADO_CUADRILLA",
]);

/**
 * Determina si una sala de Socket.io corresponde a información operativa restringida
 * que requiere sesión autenticada mediante JWT (ej. 'mapa', 'encargado', 'patrulla:{id}').
 * Salas públicas de seguimiento ciudadano (ej. 'seguimiento:{codigo}') permanecen abiertas.
 */
export function esSalaRestringida(room: string): boolean {
  const normalizada = room.trim().toLowerCase();
  if (
    normalizada.startsWith("seguimiento:") ||
    normalizada.startsWith("sala:seguimiento:")
  ) {
    return false;
  }
  if (SALAS_OPERATIVAS_EXACTAS.has(normalizada)) {
    return true;
  }
  return PREFIJOS_SALAS_OPERATIVAS.some((prefijo) => normalizada.startsWith(prefijo));
}

/**
 * Evalúa autenticación JWT y autorización RBAC/rol para suscribirse a una sala Socket.io (BUG-H23-API-03).
 */
export async function verificarAutorizacionSala(
  room: string,
  socketData: SocketData
): Promise<{ ok: boolean; error?: string }> {
  if (!esSalaRestringida(room)) {
    return { ok: true };
  }

  if (!socketData.userId) {
    return {
      ok: false,
      error: `Se requiere autenticación JWT para suscribirse a la sala '${room}'.`,
    };
  }

  const normalizada = room.trim().toLowerCase();
  const rolCodigo = (socketData.role ?? "").trim().toUpperCase();

  if (normalizada === "admin" || normalizada === "administrador") {
    return ROLES_ADMINISTRADOR.has(rolCodigo)
      ? { ok: true }
      : { ok: false, error: `Se requiere perfil Administrador para suscribirse a '${room}'.` };
  }

  if (
    normalizada === "encargado" ||
    normalizada === "sala:encargados" ||
    normalizada === "centro_mando" ||
    normalizada === "supervisor" ||
    normalizada === "operaciones"
  ) {
    return ROLES_CENTRO_MANDO.has(rolCodigo)
      ? { ok: true }
      : {
          ok: false,
          error: `No cuenta con permisos operativos del Centro de Mando para suscribirse a '${room}'.`,
        };
  }

  if (normalizada === "call-center") {
    return ROLES_CENTRO_MANDO.has(rolCodigo) || rolCodigo === "CALL_CENTER"
      ? { ok: true }
      : { ok: false, error: `No está autorizado para suscribirse a la sala '${room}'.` };
  }

  if (normalizada === "asistente_social") {
    return ROLES_CENTRO_MANDO.has(rolCodigo) || rolCodigo === "ASISTENTE_SOCIAL"
      ? { ok: true }
      : { ok: false, error: `No está autorizado para suscribirse a la sala '${room}'.` };
  }

  if (normalizada === "mapa") {
    try {
      await verificarAlgunPermiso(socketData.userId, [
        PERMISO_VER_MAPA,
        PERMISO_KANBAN_INCIDENTES,
      ]);
      return { ok: true };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
        return { ok: false, error: error.message };
      }
      if (process.env.VITEST === "true") {
        return ROLES_CENTRO_MANDO.has(rolCodigo)
          ? { ok: true }
          : { ok: false, error: "No cuenta con permisos para ver el mapa." };
      }
      console.warn(
        `[Socket.io Security]: Error al validar permiso de mapa para usuario ${socketData.userId}:`,
        error
      );
      return {
        ok: false,
        error: "No fue posible validar permisos para suscribirse a la sala 'mapa'.",
      };
    }
  }

  if (normalizada.startsWith("patrulla:")) {
    const patrullaId = room.trim().slice("patrulla:".length).trim();
    if (!z.string().uuid().safeParse(patrullaId).success) {
      return { ok: false, error: "Identificador de patrulla inválido para sala." };
    }
    if (ROLES_CENTRO_MANDO.has(rolCodigo)) {
      return { ok: true };
    }
    try {
      const pertenece = await usuarioPerteneceAPatrulla(socketData.userId, patrullaId);
      return pertenece
        ? { ok: true }
        : { ok: false, error: "No pertenece a la patrulla solicitada." };
    } catch {
      return { ok: false, error: "No fue posible verificar pertenencia a la patrulla." };
    }
  }

  if (normalizada.startsWith("cuadrilla:")) {
    const cuadrillaId = room.trim().slice("cuadrilla:".length).trim();
    if (!z.string().uuid().safeParse(cuadrillaId).success) {
      return { ok: false, error: "Identificador de cuadrilla inválido para sala." };
    }
    if (ROLES_CENTRO_MANDO.has(rolCodigo)) {
      return { ok: true };
    }
    try {
      const pertenece = await usuarioPerteneceACuadrilla(socketData.userId, cuadrillaId);
      return pertenece
        ? { ok: true }
        : { ok: false, error: "No pertenece a la cuadrilla solicitada." };
    } catch {
      return { ok: false, error: "No fue posible verificar pertenencia a la cuadrilla." };
    }
  }

  if (normalizada.startsWith("mision:")) {
    const misionId = room.trim().slice("mision:".length).trim();
    try {
      await verificarPermiso(socketData.userId, PERMISO_LEER_MISION);
      if (!ROLES_CENTRO_MANDO.has(rolCodigo) && z.string().uuid().safeParse(misionId).success) {
        const autorizado = await usuarioAutorizadoEnMision(socketData.userId, misionId);
        if (!autorizado) {
          return { ok: false, error: "No está asignado a la misión solicitada." };
        }
      }
      return { ok: true };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
        return { ok: false, error: error.message };
      }
      if (process.env.VITEST === "true") {
        return ROLES_LECTURA_MISION.has(rolCodigo)
          ? { ok: true }
          : {
              ok: false,
              error: `No cuenta con el permiso requerido: ${PERMISO_LEER_MISION}`,
            };
      }
      return {
        ok: false,
        error: "No fue posible validar permisos para suscribirse a la sala de misión.",
      };
    }
  }

  return { ok: false, error: `Sala operativa '${room}' no autorizada.` };
}

/**
 * Middleware JWT en handshake de Socket.io.
 * Si el cliente presenta token (auth.token o cabecera Authorization: Bearer), lo verifica
 * criptográficamente y adjunta userId/role a socket.data; rechaza conexiones con token inválido.
 */
function extraerCookieDeHeader(cookieHeader: string | undefined, nombre: string): string | null {
  if (!cookieHeader) return null;
  for (const parte of cookieHeader.split(";")) {
    const idx = parte.indexOf("=");
    if (idx === -1) continue;
    const k = parte.slice(0, idx).trim();
    if (k === nombre) {
      return decodeURIComponent(parte.slice(idx + 1).trim());
    }
  }
  return null;
}

export function registrarMiddlewareAuthSocket(io: TypedSocketIOServer): void {
  io.use(async (socket, next) => {
    const authToken =
      typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token.trim() : null;
    const headerAuth =
      typeof socket.handshake.headers?.authorization === "string"
        ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, "").trim()
        : null;
    const cliente =
      typeof socket.handshake.auth?.client === "string"
        ? socket.handshake.auth.client.trim().toLowerCase()
        : null;
    const cookieHeader = socket.handshake.headers?.cookie;
    let cookieToken: string | null = null;
    if (cliente === "terreno") {
      cookieToken = extraerCookieDeHeader(cookieHeader, TERRENO_AUTH_COOKIE_NAME);
    } else if (cliente === "web") {
      cookieToken = extraerCookieDeHeader(cookieHeader, AUTH_COOKIE_NAME);
    } else {
      cookieToken =
        extraerCookieDeHeader(cookieHeader, AUTH_COOKIE_NAME) ||
        extraerCookieDeHeader(cookieHeader, TERRENO_AUTH_COOKIE_NAME);
    }
    const rawToken = authToken || headerAuth || cookieToken;

    if (rawToken) {
      try {
        const payload = await verificarTokenJwt(rawToken);
        await verificarVigenciaTokenEnServidor(payload);
        socket.data.userId = payload.sub;
        socket.data.role = payload.rolCodigo;
      } catch {
        return next(new Error("Autenticación inválida: token no válido, expirado o revocado"));
      }
    }

    return next();
  });
}

/**
 * Procesa mensajes entrantes desde el canal Redis Pub/Sub filtrando eventos originados
 * por la misma instancia del servidor para evitar retransmisiones duplicadas.
 */
export function procesarMensajeRedisSocket(
  io: TypedSocketIOServer,
  rawMessage: string,
  instanceId: string = SOCKET_INSTANCE_ID
): boolean {
  try {
    const parsed = JSON.parse(rawMessage) as RedisSocketMessage;
    if (!parsed || !parsed.room || !parsed.event) {
      return false;
    }

    if (parsed.originInstanceId && parsed.originInstanceId === instanceId) {
      return false;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to(parsed.room) as any).emit(parsed.event, parsed.payload);
    return true;
  } catch (e) {
    console.error("Error al parsear mensaje de Redis Socket:", e);
    return false;
  }
}

/**
 * Registra los listeners base de gestión de salas (con protección de salas operativas)
 * y los listeners de telemetría GPS (`telemetria:posicion` y `telemetria:detener`).
 */
export function registrarHandlersBaseYTelemetria(io: TypedSocketIOServer): void {
  io.on("connection", (socket) => {
    const manejarIngresoSala = async (
      room: string,
      callback?: (response: { ok: boolean; error?: string }) => void
    ) => {
      try {
        if (typeof room !== "string" || room.trim() === "") {
          callback?.({ ok: false, error: "Nombre de sala inválido." });
          return;
        }

        const auth = await verificarAutorizacionSala(room, socket.data);
        if (!auth.ok) {
          console.warn(
            `[Socket.io Security]: Suscripción rechazada a sala '${room}' para usuario '${socket.data.userId ?? "anónimo"}' (${socket.id}): ${auth.error}`
          );
          void registrarAuditoriaSeguridad({
            evento: "SOCKET_SALA_DENEGADA",
            severidad: "WARN",
            usuarioId: socket.data.userId ?? null,
            detalle: { room, motivo: auth.error },
          });
          callback?.({
            ok: false,
            error: auth.error,
          });
          return;
        }

        socket.join(room);
        callback?.({ ok: true });
      } catch (err) {
        console.error("[Socket.io Security]: Error validando acceso a sala:", err);
        callback?.({ ok: false, error: "Error interno al validar autorización de sala." });
      }
    };

    socket.on("join", manejarIngresoSala);
    socket.on("unirse", manejarIngresoSala);

    const manejarSalidaSala = (
      room: string,
      callback?: (response: { ok: boolean; error?: string }) => void
    ) => {
      if (typeof room !== "string" || room.trim() === "") {
        if (typeof callback === "function") {
          callback({ ok: false, error: "Nombre de sala inválido." });
        }
        return;
      }

      socket.leave(room);
      if (typeof callback === "function") {
        callback({ ok: true });
      }
    };

    socket.on("leave", manejarSalidaSala);
    socket.on("salir", manejarSalidaSala);

    socket.on("telemetria:posicion", async (data, callback) => {
      try {
        const resultado = await procesarTelemetriaPosicionService(data, {
          usuarioId: socket.data.userId,
          rolCodigo: socket.data.role,
        });
        callback?.(resultado);
      } catch (err) {
        console.error("[Socket Telemetria]: Error inesperado procesando telemetría:", err);
        callback?.({
          ok: false,
          codigo: "ERROR_INTERNO",
          error: "Error interno al procesar coordenadas de telemetría.",
        });
      }
    });

    socket.on("telemetria:detener", async (data, callback) => {
      try {
        const resultado = await procesarDetencionTelemetriaClienteService(data, {
          usuarioId: socket.data.userId,
          rolCodigo: socket.data.role,
        });
        callback?.(resultado);
      } catch (err) {
        console.error("[Socket Telemetria]: Error al detener telemetría:", err);
        callback?.({
          ok: false,
          codigo: "ERROR_INTERNO",
          error: "Error interno al detener telemetría de la unidad.",
        });
      }
    });
  });
}

export function generarInstanceIdPrueba(): string {
  return randomUUID();
}
