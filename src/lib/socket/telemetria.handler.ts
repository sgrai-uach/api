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
import { db } from "@/lib/db";
import {
  PERMISO_ASIGNAR_MISION,
  PERMISO_CREAR_ASISTENCIA_SOCIAL,
  PERMISO_CREAR_INCIDENTE_MANUAL,
  PERMISO_DASHBOARD_ESTADISTICAS_LEER,
  PERMISO_EDITAR_CONFIGURACION_SISTEMA,
  PERMISO_GESTIONAR_FIBE,
  PERMISO_GESTIONAR_ROLES,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_ASISTENCIA_SOCIAL,
  PERMISO_LEER_AUDITORIA_SISTEMA,
  PERMISO_LEER_CONFIGURACION_SISTEMA,
  PERMISO_LEER_INCIDENTES,
  PERMISO_LEER_MISION,
  PERMISO_LEER_ROLES,
  PERMISO_LISTAR_AVISOS,
  PERMISO_SOLICITUDES_APOYO_GESTIONAR,
  PERMISO_VER_MAPA,
  evaluarCapacidadesTerreno,
} from "@/modules/seguridad/permisos.constants";
import { esActorRestringidoACuadrante } from "@/modules/seguridad/alcance-territorial.service";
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

const PREFIJOS_SALAS_OPERATIVAS = [
  "patrulla:",
  "cuadrilla:",
  "mision:",
  "cuadrante:",
  "usuario:",
  "solicitudes_apoyo:",
  "sala:",
];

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
 * Evalúa autenticación JWT y autorización RBAC por permisos para suscribirse a una sala Socket.io.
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

  const validarPermisosSala = async (permisos: string[], errorDenegado: string) => {
    try {
      const actor = await verificarAlgunPermiso(socketData.userId, permisos);
      return { ok: true as const, actor };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
        return { ok: false as const, error: error.message || errorDenegado };
      }
      console.warn(
        `[Socket.io Security]: Error al validar permisos de sala '${room}' para usuario ${socketData.userId}:`,
        error
      );
      return { ok: false as const, error: errorDenegado };
    }
  };

  if (normalizada.startsWith("usuario:")) {
    const targetUserId = room.trim().slice("usuario:".length).trim();
    if (!z.string().uuid().safeParse(targetUserId).success) {
      return { ok: false, error: "Identificador de usuario inválido para sala." };
    }
    return socketData.userId === targetUserId
      ? { ok: true }
      : { ok: false, error: "No está autorizado para suscribirse a la sala de otro usuario." };
  }

  if (normalizada === "solicitudes_apoyo:bandeja") {
    const res = await validarPermisosSala(
      [PERMISO_SOLICITUDES_APOYO_GESTIONAR],
      "No cuenta con permiso para recibir la bandeja de solicitudes de apoyo."
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  }

  if (normalizada.startsWith("cuadrante:")) {
    const targetCuadranteId = room.trim().slice("cuadrante:".length).trim();
    if (!z.string().uuid().safeParse(targetCuadranteId).success) {
      return { ok: false, error: "Identificador de cuadrante inválido para sala." };
    }
    const res = await validarPermisosSala(
      [
        PERMISO_KANBAN_INCIDENTES,
        PERMISO_ASIGNAR_MISION,
        PERMISO_LEER_INCIDENTES,
        PERMISO_LEER_MISION,
        PERMISO_VER_MAPA,
        PERMISO_SOLICITUDES_APOYO_GESTIONAR,
        "solicitudes_apoyo:leer",
      ],
      "No cuenta con permisos para suscribirse a la sala territorial."
    );
    if (!res.ok) return { ok: false, error: res.error };

    if (esActorRestringidoACuadrante(res.actor)) {
      if (!res.actor.cuadranteId || res.actor.cuadranteId !== targetCuadranteId) {
        return {
          ok: false,
          error: "No está autorizado para suscribirse a eventos de otro cuadrante.",
        };
      }
    }
    return { ok: true };
  }

  if (normalizada === "admin" || normalizada === "administrador") {
    const res = await validarPermisosSala(
      [
        PERMISO_LEER_ROLES,
        PERMISO_GESTIONAR_ROLES,
        PERMISO_LEER_CONFIGURACION_SISTEMA,
        PERMISO_EDITAR_CONFIGURACION_SISTEMA,
        PERMISO_LEER_AUDITORIA_SISTEMA,
      ],
      `No cuenta con permisos administrativos para suscribirse a '${room}'.`
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  }

  if (
    normalizada === "encargado" ||
    normalizada === "sala:encargados" ||
    normalizada === "centro_mando" ||
    normalizada === "supervisor" ||
    normalizada === "operaciones"
  ) {
    const res = await validarPermisosSala(
      [
        PERMISO_KANBAN_INCIDENTES,
        PERMISO_ASIGNAR_MISION,
        PERMISO_LEER_INCIDENTES,
        PERMISO_LEER_MISION,
        PERMISO_DASHBOARD_ESTADISTICAS_LEER,
      ],
      `No cuenta con permisos operativos del Centro de Mando para suscribirse a '${room}'.`
    );
    if (!res.ok) return { ok: false, error: res.error };
    const { soloTerreno } = evaluarCapacidadesTerreno(
      res.actor.permisos,
      Boolean(res.actor.esAdmin)
    );
    if (soloTerreno || esActorRestringidoACuadrante(res.actor)) {
      return {
        ok: false,
        error: `Suscripción denegada: los roles de alcance por cuadrante deben usar la sala de su cuadrante asignado.`,
      };
    }
    return { ok: true };
  }

  if (normalizada === "call-center") {
    const res = await validarPermisosSala(
      [
        PERMISO_LISTAR_AVISOS,
        PERMISO_CREAR_INCIDENTE_MANUAL,
        PERMISO_KANBAN_INCIDENTES,
        PERMISO_LEER_INCIDENTES,
      ],
      `No está autorizado para suscribirse a la sala '${room}'.`
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  }

  if (normalizada === "asistente_social") {
    const res = await validarPermisosSala(
      [
        PERMISO_LEER_ASISTENCIA_SOCIAL,
        PERMISO_CREAR_ASISTENCIA_SOCIAL,
        PERMISO_GESTIONAR_FIBE,
      ],
      `No está autorizado para suscribirse a la sala '${room}'.`
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  }

  if (normalizada === "mapa") {
    const res = await validarPermisosSala(
      [PERMISO_VER_MAPA, PERMISO_KANBAN_INCIDENTES],
      "No cuenta con permisos para ver el mapa."
    );
    if (!res.ok) return { ok: false, error: res.error };
    if (esActorRestringidoACuadrante(res.actor)) {
      return {
        ok: false,
        error: "Los roles por cuadrante deben suscribirse a la sala de su cuadrante asignado.",
      };
    }
    return { ok: true };
  }

  const esActorMandoGlobal = (actor: {
    id?: string;
    esAdmin?: boolean;
    esGlobal?: boolean;
    cuadranteId?: string | null;
    permisos: string[];
  }) => {
    if (actor.esAdmin) return true;
    const { soloTerreno } = evaluarCapacidadesTerreno(actor.permisos, false);
    if (
      soloTerreno ||
      esActorRestringidoACuadrante({ ...actor, id: actor.id ?? socketData.userId ?? "" })
    ) {
      return false;
    }
    return (
      actor.permisos.includes(PERMISO_KANBAN_INCIDENTES) ||
      actor.permisos.includes(PERMISO_ASIGNAR_MISION) ||
      actor.permisos.includes(PERMISO_LEER_MISION)
    );
  };

  if (normalizada.startsWith("patrulla:")) {
    const patrullaId = room.trim().slice("patrulla:".length).trim();
    if (!z.string().uuid().safeParse(patrullaId).success) {
      return { ok: false, error: "Identificador de patrulla inválido para sala." };
    }
    try {
      const actor = await verificarAlgunPermiso(socketData.userId, []);
      if (esActorMandoGlobal(actor)) {
        return { ok: true };
      }
      if (esActorRestringidoACuadrante(actor) && actor.cuadranteId) {
        const patrulla = await db
          .selectFrom("patrulla_verificadora")
          .select("cuadrante_id")
          .where("id", "=", patrullaId)
          .executeTakeFirst();
        if (patrulla && patrulla.cuadrante_id === actor.cuadranteId) {
          return { ok: true };
        }
        return { ok: false, error: "La patrulla solicitada no pertenece a su cuadrante." };
      }
    } catch {
      // Continuar a validación de pertenencia directa en patrulla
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
    try {
      const actor = await verificarAlgunPermiso(socketData.userId, []);
      if (esActorMandoGlobal(actor)) {
        return { ok: true };
      }
      if (esActorRestringidoACuadrante(actor) && actor.cuadranteId) {
        const cuadrilla = await db
          .selectFrom("cuadrilla")
          .select("cuadrante_id")
          .where("id", "=", cuadrillaId)
          .executeTakeFirst();
        if (cuadrilla && cuadrilla.cuadrante_id === actor.cuadranteId) {
          return { ok: true };
        }
        return { ok: false, error: "La cuadrilla solicitada no pertenece a su cuadrante." };
      }
    } catch {
      // Continuar a validación de pertenencia directa en cuadrilla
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
    const res = await validarPermisosSala(
      [PERMISO_LEER_MISION],
      "No fue posible validar permisos para suscribirse a la sala de misión."
    );
    if (!res.ok) return { ok: false, error: res.error };

    if (esActorRestringidoACuadrante(res.actor)) {
      if (!z.string().uuid().safeParse(misionId).success || !res.actor.cuadranteId) {
        return { ok: false, error: "No está autorizado para suscribirse a esta misión." };
      }
      const mision = await db
        .selectFrom("mision")
        .leftJoin("incidente", "incidente.id", "mision.incidente_id")
        .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
        .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
        .select([
          "incidente.cuadrante_id as inc_cid",
          "cuadrilla.cuadrante_id as cua_cid",
          "patrulla_verificadora.cuadrante_id as pat_cid",
        ])
        .where("mision.id", "=", misionId)
        .executeTakeFirst();
      const cuad = mision?.inc_cid ?? mision?.cua_cid ?? mision?.pat_cid ?? null;
      if (cuad !== res.actor.cuadranteId) {
        return { ok: false, error: "La misión solicitada no pertenece a su cuadrante." };
      }
      return { ok: true };
    }

    if (!esActorMandoGlobal(res.actor) && z.string().uuid().safeParse(misionId).success) {
      const autorizado = await usuarioAutorizadoEnMision(socketData.userId, misionId);
      if (!autorizado) {
        return { ok: false, error: "No está asignado a la misión solicitada." };
      }
    }
    return { ok: true };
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
