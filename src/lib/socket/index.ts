import { randomUUID } from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import Redis from "ioredis";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  RedisSocketMessage,
  MisionRechazadaPayload,
  AdjuntoCreadoPayload,
  MisionApoyoSolicitadoPayload,
} from "./types";
import type {
  PosicionUnidadActivaDTO,
  TelemetriaInactivaDTO,
} from "@/modules/geolocalizacion/telemetria.schema";

export interface IncidenteNotificacionPayload {
  id: string;
  codigo: string;
  tipoAfectacion: string;
  direccion: string;
  latitud: number;
  longitud: number;
  estado: string;
  prioridad: string;
  requiereAsistenciaSocial?: boolean;
  creadoEn: string;
}

export interface SeguimientoEstadoPayload {
  codigoSeguimiento: string;
  estado: string;
  estadoEtiqueta: string;
  estadoDescripcion: string;
  actualizadoEn: string;
}

export interface IncidenteActualizadoPayload {
  id: string;
  codigo: string;
  nuevoEstado: string;
  prioridad: string;
  prioridadSugerida?: string | null;
  justificacionPrioridad?: string | null;
  requiereAsistenciaSocial?: boolean;
  verificado?: boolean;
  cuadrillaAceptada?: boolean;
  tieneMisionEnCurso?: boolean;
  faenasCuadrillaCompletadas?: boolean;
  apoyoSolicitado?: boolean;
  requiereCuadrillaAdicional?: boolean;
  detalleApoyoRequerido?: string | null;
  actualizadoEn: string;
  tipoIncidenteId?: string | null;
  tipoAfectacion?: string;
  justificacion?: string | null;
  motivoNoAbordable?: string | null;
  fechaCierre?: string | null;
  dictamen?: string | null;
  reporteTerreno?: Record<string, unknown> | null;
  eventoAsistenciaSocial?: Record<string, unknown> | null;
  hitoDerivacionSocial?: Record<string, unknown> | null;
}

export type TypedSocketServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const globalForSocket = globalThis as typeof globalThis & {
  __sgraiSocketIo?: TypedSocketServer | SocketIOServer | null;
};

let ioInstance: TypedSocketServer | SocketIOServer | null = null;
let redisPublisher: Redis | null = null;

export const REDIS_SOCKET_CHANNEL = "sgrai:socket-events";
export const REDIS_SOCKET_ROOM_PREFIX = "sgrai:socket-room:";
export const SOCKET_INSTANCE_ID = randomUUID();

export function esSalaOperativaPresencia(room: string): boolean {
  return room.startsWith("cuadrilla:") || room.startsWith("patrulla:");
}

export function setSocketServer(server: TypedSocketServer | SocketIOServer | null): void {
  ioInstance = server;
  globalForSocket.__sgraiSocketIo = server;
}

export function setRedisPublisherForTesting(publisher: Redis | null): void {
  redisPublisher = publisher;
}

export function getSocketServer(): TypedSocketServer | SocketIOServer | null {
  return ioInstance ?? globalForSocket.__sgraiSocketIo ?? null;
}

export function setRedisPublisherForTest(client: Redis | null): void {
  redisPublisher = client;
}

function getRedisPublisher(): Redis | null {
  if (!redisPublisher && process.env.REDIS_URL) {
    redisPublisher = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => Math.min(times * 500, 5000),
      lazyConnect: true,
    });
    redisPublisher.on("error", () => { });
  }
  return redisPublisher;
}

/**
 * Emite a las salas de Socket.IO tanto localmente como por Redis Pub/Sub
 */
function emitirEvento<E extends keyof ServerToClientEvents>(
  room: string,
  event: E,
  payload: Parameters<ServerToClientEvents[E]>[0]
): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to(room) as any).emit(event, payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    const message: RedisSocketMessage = { room, event, payload };
    publisher.publish(REDIS_SOCKET_CHANNEL, JSON.stringify(message)).catch((err) => {
      console.error("[Socket.io Redis Publisher Error]:", err);
    });
  }
}

/**
 * Emite una notificación en tiempo real a la sala de encargados cuando se registra
 * un nuevo incidente manual o verificado.
 */
export function notificarIncidenteCreado(incidente: IncidenteNotificacionPayload): boolean {
  const io = getSocketServer();
  if (io) {
    try {
      io.to("sala:encargados").emit("incidente:creado", {
        evento: "incidente:creado",
        datos: incidente,
        emitidoEn: new Date().toISOString(),
      });
      return true;
    } catch (error) {
      console.error("Error al emitir notificación de incidente vía Socket.io:", error);
      return false;
    }
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher.publish(
      REDIS_SOCKET_CHANNEL,
      JSON.stringify({
        room: "sala:encargados",
        event: "incidente:creado",
        payload: { evento: "incidente:creado", datos: incidente, emitidoEn: new Date().toISOString() },
      })
    ).catch(() => { });
    return true;
  }

  return false;
}

/**
 * Emite una actualización en tiempo real a la sala específica del informante
 * identificada por su código de seguimiento numérico.
 */
export function notificarActualizacionSeguimiento(datos: SeguimientoEstadoPayload): boolean {
  const io = getSocketServer();
  if (io) {
    try {
      io.to(`sala:seguimiento:${datos.codigoSeguimiento}`).emit("incidente:estado_actualizado", {
        evento: "incidente:estado_actualizado",
        datos,
        emitidoEn: new Date().toISOString(),
      });
      return true;
    } catch (error) {
      console.error("Error al emitir actualización de seguimiento vía Socket.io:", error);
      return false;
    }
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher.publish(
      REDIS_SOCKET_CHANNEL,
      JSON.stringify({
        room: `sala:seguimiento:${datos.codigoSeguimiento}`,
        event: "incidente:estado_actualizado",
        payload: { evento: "incidente:estado_actualizado", datos, emitidoEn: new Date().toISOString() },
      })
    ).catch(() => { });
    return true;
  }

  return false;
}

const SALAS_INCIDENTE_ACTUALIZADO = ["sala:encargados", "encargado", "mapa"] as const;
const SALAS_RECURSO_ACTUALIZADO = ["encargado", "sala:encargados", "supervisor", "mapa"] as const;

function emitirEventoASalas(
  rooms: readonly string[],
  event: string,
  payload: unknown
): boolean {
  const io = getSocketServer();
  if (io) {
    try {
      for (const room of rooms) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (io.to(room) as any).emit(event, payload);
      }
      return true;
    } catch (error) {
      console.error(`Error al emitir '${event}' vía Socket.io:`, error);
      return false;
    }
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event,
            payload,
          })
        )
        .catch(() => { });
    }
    return true;
  }

  return false;
}

/**
 * Emite una actualización en tiempo real a la sala de encargados cuando se modifica
 * el estado, prioridad o gestión operativa de un incidente.
 */
export function notificarIncidenteActualizado(datos: IncidenteActualizadoPayload): boolean {
  const payload = {
    evento: "incidente:actualizado",
    datos,
    emitidoEn: new Date().toISOString(),
  };

  return emitirEventoASalas(SALAS_INCIDENTE_ACTUALIZADO, "incidente:actualizado", payload);
}

/**
 * Emite el evento de nuevo aviso a los operadores del Call Center.
 */
export function emitirNuevoAviso(aviso: Record<string, unknown>): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  emitirEvento("call-center", "aviso:nuevo", aviso as any);
}

/**
 * Emite la notificación de aviso verificado y convertido a incidente.
 */
export function emitirAvisoVerificado(payload: {
  avisoId: string;
  incidenteId: string;
  folio: string;
}): void {
  emitirEvento("call-center", "aviso:verificado", payload);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  emitirEvento("encargado", "incidente:creado" as any, payload as any);
}

/**
 * Emite la notificación de aviso descartado por el Call Center.
 */
export function emitirAvisoDescartado(payload: {
  avisoId: string;
  motivoDescarte: string;
}): void {
  emitirEvento("call-center", "aviso:descartado", payload);
}

/**
 * Emite la notificación de recurso actualizado a las vistas de Encargado, Supervisor y Mapa.
 */
export function emitirRecursoActualizado(recurso: Record<string, unknown>): void {
  emitirEventoASalas(SALAS_RECURSO_ACTUALIZADO, "recurso:actualizado", recurso);
}

/**
 * Emite la notificación de recurso eliminado a las vistas de Encargado, Supervisor y Administrador.
 */
export function emitirRecursoEliminado(payload: {
  id: string;
  nombre: string;
  eliminadoPorId: string;
  eliminadoEn: string;
}): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("recurso:eliminado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("recurso:eliminado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("recurso:eliminado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "encargado",
          event: "recurso:eliminado",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de nuevo punto crítico creado a las vistas de Encargado, Supervisor y Administrador (HU-58).
 * Permite reflejar inmediatamente el nuevo punto en el mapa interactivo y módulos cartográficos.
 */
export function emitirPuntoCriticoCreado(payload: Record<string, unknown>): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("punto_critico:creado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("punto_critico:creado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("administrador") as any).emit("punto_critico:creado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("punto_critico:creado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "administrador",
          event: "punto_critico:creado",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de nuevo Evento ATP creado a las salas operativas,
 * administrativas y al mapa interactivo (H61).
 */
export function emitirEventoAtpCreado(payload: unknown): void {
  const salas = [
    "sala:encargados",
    "encargado",
    "supervisor",
    "mapa",
    "admin",
    "administrador",
  ];

  if (ioInstance) {
    // Una sola emisión multi-sala: Socket.io deduplica los sockets que
    // pertenecen a más de una sala y no se realiza broadcast global.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to(salas) as any).emit("evento_atp:creado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: salas,
          event: "evento_atp:creado",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de vinculación/desvinculación de entidades a un
 * Evento ATP (H60) a las salas operativas encargado, supervisor y mapa.
 */
export function emitirEventoAtpVinculado(payload: unknown): void {
  const salas = ["encargado", "sala:encargados", "supervisor", "mapa"];

  if (ioInstance) {
    // Una sola emisión multi-sala: Socket.io deduplica los sockets presentes
    // en más de una sala y evita notificaciones repetidas al mismo cliente.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to(salas) as any).emit("evento_atp:vinculado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: salas,
          event: "evento_atp:vinculado",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de nuevo evento de recuperación creado a las vistas de Encargado y al mapa interactivo.
 */
export function emitirRecuperacionCreada(payload: unknown): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("sala:encargados") as any).emit("recuperacion:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("recuperacion:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("mapa") as any).emit("recuperacion:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("recuperacion:creada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "sala:encargados",
          event: "recuperacion:creada",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de evento de recuperación actualizado (HU-32 / HU-74)
 * a las vistas de Encargado y al mapa interactivo.
 */
export function emitirRecuperacionActualizada(payload: unknown): void {
  const salas = ["sala:encargados", "encargado", "mapa"];
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to(salas) as any).emit("recuperacion:actualizada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: salas,
          event: "recuperacion:actualizada",
          payload,
        })
      )
      .catch(() => {});
  }
}

/**
 * Notifica a la patrulla liberada que su misión de recuperación fue reasignada a otra unidad (HU-74).
 */
export function emitirPatrullaLiberadaDeOperativo(payload: {
  recuperacionId: string;
  misionId: string;
  codigoMision: string;
  patrullaAnteriorId: string;
  patrullaNuevaId: string;
}): void {
  const room = `patrulla:${payload.patrullaAnteriorId}`;
  if (ioInstance) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to(room) as any).emit("mision:reasignada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room,
          event: "mision:reasignada",
          payload,
        })
      )
      .catch(() => { });
  }
}

export const SALAS_ASISTENCIA_SOCIAL = [
  "asistente_social",
  "centro_mando",
  "sala:encargados",
  "encargado",
  "administrador",
] as const;

function emitirEventoAsistenciaSocial(
  evento: "asistencia_social:creada" | "asistencia_social:actualizada",
  payload: unknown
): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to([...SALAS_ASISTENCIA_SOCIAL]) as any).emit(evento, payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of SALAS_ASISTENCIA_SOCIAL) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: evento,
            payload,
          })
        )
        .catch(() => {});
    }
  }
}

/**
 * Emite la notificación de nuevo evento de asistencia social creado al panel de eventos pendientes
 * y a las vistas autorizadas de Asistencia Social, Centro de Mando, Encargado y Administrador (H28 / HU-25).
 */
export function emitirAsistenciaSocialCreada(payload: unknown): void {
  emitirEventoAsistenciaSocial("asistencia_social:creada", payload);
}

/**
 * Emite la notificación de evento de asistencia social actualizado (ej. asignación en H31 / reasignación en H25)
 * hacia las salas autorizadas de Asistencia Social, Centro de Mando, Encargado y Administrador.
 */
export function emitirAsistenciaSocialActualizada(payload: unknown): void {
  emitirEventoAsistenciaSocial("asistencia_social:actualizada", payload);
}

/**
 * Emite la notificación de punto crítico actualizado a las vistas de Encargado, Supervisor y Administrador (HU-55).
 * Permite reflejar inmediatamente los cambios geoespaciales y atributos en el módulo cartográfico.
 */
export function emitirPuntoCriticoActualizado(payload: Record<string, unknown>): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("punto_critico:actualizado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("punto_critico:actualizado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("administrador") as any).emit("punto_critico:actualizado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("punto_critico:actualizado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "administrador",
          event: "punto_critico:actualizado",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de punto crítico eliminado lógicamente a las vistas de Encargado, Supervisor y Administrador (HU-56).
 */
export function emitirPuntoCriticoEliminado(payload: {
  id: string;
  codigo: string;
  nombre: string;
  eliminadoPorId: string;
  eliminadoEn: string;
}): void {
  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("punto_critico:eliminado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("punto_critico:eliminado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("administrador") as any).emit("punto_critico:eliminado", payload);
    // Difusión general para actualización reactiva de mapas y tablas
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("punto_critico:eliminado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "encargado",
          event: "punto_critico:eliminado",
          payload,
        })
      )
      .catch(() => { });
  }
}

/**
 * Emite la notificación de nuevo evento de prevención creado a las vistas de Encargado,
 * al mapa interactivo y a la sala específica de la patrulla asignada (HU-30).
 */
export function emitirEventoPrevencionCreado(payload: {
  id: string;
  codigo: string;
  nombre: string;
  patrulla?: { id: string; nombre: string; estado: string } | null;
  [key: string]: unknown;
}): void {
  const patrullaRoom = payload.patrulla?.id ? `patrulla:${payload.patrulla.id}` : null;

  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("sala:encargados") as any).emit("prevencion:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("prevencion:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("mapa") as any).emit("prevencion:creada", payload);
    if (patrullaRoom) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(patrullaRoom) as any).emit("prevencion:creada", payload);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(`sala:${patrullaRoom}`) as any).emit("prevencion:creada", payload);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("prevencion:creada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "sala:encargados",
          event: "prevencion:creada",
          payload,
        })
      )
      .catch(() => { });

    if (patrullaRoom) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room: patrullaRoom,
            event: "prevencion:creada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

/**
 * Emite una notificación en tiempo real cuando se actualiza la planificación
 * o la asignación de patrullas/recursos de un evento de prevención activo (H77 / HU-33).
 */
export function emitirEventoPrevencionActualizado(payload: {
  id: string;
  codigo: string;
  nombre: string;
  patrulla?: { id: string; nombre: string; estado: string } | null;
  [key: string]: unknown;
}): void {
  const patrullaRoom = payload.patrulla?.id ? `patrulla:${payload.patrulla.id}` : null;
  const rooms = ["sala:encargados", "encargado", "mapa"];
  if (patrullaRoom) {
    rooms.push(patrullaRoom, `sala:${patrullaRoom}`);
  }

  emitirEventoASalas(rooms, "prevencion:actualizada", payload);
}

/**
 * Emite la notificación de creación de cuadrilla en tiempo real a las salas operativas (H79).
 */
export function emitirCuadrillaCreada(payload: unknown): void {
  emitirEvento("operaciones", "cuadrilla:creada", payload);
  emitirEvento("encargado", "cuadrilla:creada", payload);
  emitirEvento("supervisor", "cuadrilla:creada", payload);
}

/**
 * Emite la notificación de cuadrilla actualizada con nueva dotación a las salas operativas (H81 / HU-68).
 */
export function emitirCuadrillaActualizada(payload: unknown): void {
  emitirEvento("operaciones", "cuadrilla:actualizada", payload);
  emitirEvento("encargado", "cuadrilla:actualizada", payload);
  emitirEvento("sala:encargados", "cuadrilla:actualizada", payload);
  emitirEvento("supervisor", "cuadrilla:actualizada", payload);
  emitirEvento("mapa", "cuadrilla:actualizada", payload);
}

/**
 * Emite la notificación de cuadrilla desactivada (baja lógica) a las salas operativas (H82).
 */
export function emitirCuadrillaDesactivada(payload: unknown): void {
  emitirEvento("operaciones", "cuadrilla:desactivada", payload);
  emitirEvento("encargado", "cuadrilla:desactivada", payload);
  emitirEvento("supervisor", "cuadrilla:desactivada", payload);
}

/**
 * Emite una notificación en tiempo real a las salas de 'encargado', 'supervisor' y mapa
 * cuando se actualiza el estado o información de una patrulla verificadora.
 */
export function notificarPatrullaActualizada(payload: {
  patrullaId: string;
  nombre: string;
  estado: string;
  delegacionId: string | null;
  usuarioLiderId: string | null;
  misionActivaId?: string | null;
  incidenteId?: string | null;
  actualizadoEn: string;
}): void {
  const patrullaRoom = `patrulla:${payload.patrullaId}`;

  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("patrulla:actualizada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("sala:encargados") as any).emit("patrulla:actualizada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("patrulla:actualizada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("mapa") as any).emit("patrulla:actualizada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to(patrullaRoom) as any).emit("patrulla:actualizada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("patrulla:actualizada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    const rooms = ["encargado", "sala:encargados", "supervisor", "mapa", patrullaRoom];
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "patrulla:actualizada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

export const emitirPatrullaActualizada = notificarPatrullaActualizada;

/**
 * Emite una notificación en tiempo real a las salas de 'encargado', 'supervisor', 'mapa' y 'administrador'
 * cuando se desactiva (baja lógica) una patrulla verificadora (HU-85).
 */
export function notificarPatrullaDesactivada(payload: {
  patrullaId: string;
  nombre: string;
  eliminadoPorId?: string | null;
  eliminadoEn: string;
}): void {
  const patrullaRoom = `patrulla:${payload.patrullaId}`;

  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("patrulla:desactivada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("sala:encargados") as any).emit("patrulla:desactivada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("patrulla:desactivada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("administrador") as any).emit("patrulla:desactivada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("mapa") as any).emit("patrulla:desactivada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to(patrullaRoom) as any).emit("patrulla:desactivada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("patrulla:desactivada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    const rooms = ["encargado", "sala:encargados", "supervisor", "administrador", "mapa", patrullaRoom];
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "patrulla:desactivada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

/**
 * Emite una notificación en tiempo real a las salas de 'encargado', 'supervisor' y 'mapa'
 * cuando se registra una nueva patrulla verificadora en el sistema.
 */
export function notificarPatrullaCreada(payload: {
  patrullaId: string;
  codigo?: string | null;
  nombre: string;
  estado: string;
  delegacionId: string | null;
  vehiculoId?: string | null;
  usuarioLiderId: string | null;
  creadoEn: string;
}): void {
  const patrullaRoom = `patrulla:${payload.patrullaId}`;

  const io = getSocketServer();
  if (io) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("encargado") as any).emit("patrulla:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("sala:encargados") as any).emit("patrulla:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("supervisor") as any).emit("patrulla:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to("mapa") as any).emit("patrulla:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io.to(patrullaRoom) as any).emit("patrulla:creada", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("patrulla:creada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    const rooms = ["encargado", "sala:encargados", "supervisor", "mapa", patrullaRoom];
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "patrulla:creada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

export async function registrarSocketEnSala(
  room: string,
  socketId: string
): Promise<void> {
  if (!esSalaOperativaPresencia(room) || !socketId) return;
  const publisher = getRedisPublisher();
  if (!publisher) return;
  try {
    const key = `${REDIS_SOCKET_ROOM_PREFIX}${room}`;
    await publisher.sadd(key, socketId);
    await publisher.expire(key, 86400);
  } catch {
    // No bloquear ciclo Socket.IO si Redis falla temporalmente
  }
}

export async function removerSocketDeSala(
  room: string,
  socketId: string
): Promise<void> {
  if (!esSalaOperativaPresencia(room) || !socketId) return;
  const publisher = getRedisPublisher();
  if (!publisher) return;
  try {
    await publisher.srem(`${REDIS_SOCKET_ROOM_PREFIX}${room}`, socketId);
  } catch {
    // Silenciar errores transitorios de Redis
  }
}

export async function limpiarPresenciaSocket(
  rooms: Iterable<string>,
  socketId: string
): Promise<void> {
  if (!socketId) return;
  const publisher = getRedisPublisher();
  if (!publisher) return;
  const ops: Promise<void>[] = [];
  for (const room of rooms) {
    if (esSalaOperativaPresencia(room)) {
      ops.push(removerSocketDeSala(room, socketId));
    }
  }
  if (ops.length > 0) {
    await Promise.all(ops);
  }
}

export async function limpiarPresenciaSalasRedis(): Promise<void> {
  const publisher = getRedisPublisher();
  if (!publisher) return;
  try {
    const keys = await publisher.keys(`${REDIS_SOCKET_ROOM_PREFIX}*`);
    if (keys.length > 0) {
      await publisher.del(...keys);
    }
  } catch {
    // Silenciar fallo al limpiar presencia residual
  }
}

/**
 * Verifica si existen sockets activos conectados a una sala específica.
 */
export async function tieneConexionEnSala(room: string): Promise<boolean> {
  const io = getSocketServer();
  if (io) {
    try {
      const sockets = await io.in(room).fetchSockets();
      if (sockets.length > 0) {
        return true;
      }
    } catch {
      // Fallback a adapter local
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const roomSet = (io as any).sockets?.adapter?.rooms?.get(room);
      if (roomSet && roomSet.size > 0) {
        return true;
      }
    }
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    try {
      const count = await publisher.scard(`${REDIS_SOCKET_ROOM_PREFIX}${room}`);
      return Number(count) > 0;
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Emite una notificación en tiempo real cuando se asigna una misión a una patrulla o cuadrilla.
 */
export function notificarMisionAsignada(payload: {
  notificacionId?: string;
  misionId: string;
  codigo: string;
  tipoMision: string;
  tipoUnidad?: "PATRULLA" | "CUADRILLA";
  patrullaId?: string | null;
  cuadrillaId?: string | null;
  incidenteId?: string | null;
  incidenteCodigo?: string | null;
  incidenteFolio?: string | null;
  tipoAfectacion?: string | null;
  direccion?: string | null;
  prioridad?: string;
  asignadoEn: string;
}): void {
  const rooms = ["encargado", "sala:encargados", "supervisor", "mapa"];
  if (payload.cuadrillaId) {
    rooms.push(`cuadrilla:${payload.cuadrillaId}`);
  }
  if (payload.patrullaId) {
    rooms.push(`patrulla:${payload.patrullaId}`);
  }

  const io = getSocketServer();
  if (io) {
    for (const room of rooms) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(room) as any).emit("mision:asignada", payload);
    }
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "mision:asignada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

export interface MisionActualizadaPayload {
  misionId: string;
  codigo: string;
  estado: string;
  tipoMision?: string;
  patrullaId?: string | null;
  patrullaNombre?: string | null;
  cuadrillaId?: string | null;
  cuadrillaNombre?: string | null;
  incidenteId?: string | null;
  incidenteCodigo?: string | null;
  prioridad?: string | null;
  fechaInicio?: string | null;
  fechaCierre?: string | null;
  hito: {
    id: string;
    hito: string;
    descripcion: string;
    registradoPorId?: string | null;
    creadoEn?: string;
    [key: string]: unknown;
  };
  reporteTerreno?: Record<string, unknown> | null;
  actualizadoEn: string;
}

/**
 * Emite una notificación en tiempo real hacia las salas del Centro de Mando (`encargado`, `sala:encargados`,
 * `supervisor` y `mapa`) y a la unidad asignada cuando una unidad de terreno actualiza, acepta, reporta llegada o cierra una misión (HU-36, HU-40, HU-42, HU-68).
 */
export function notificarMisionActualizada(payload: MisionActualizadaPayload): void {
  const rooms = ["encargado", "sala:encargados", "supervisor", "mapa"];
  if (payload.cuadrillaId) {
    rooms.push(`cuadrilla:${payload.cuadrillaId}`);
  }
  if (payload.patrullaId) {
    rooms.push(`patrulla:${payload.patrullaId}`);
  }

  const io = getSocketServer();
  if (io) {
    for (const room of rooms) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(room) as any).emit("mision:actualizada", payload);
    }
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "mision:actualizada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

/**
 * Emite el evento de trazabilidad de notificación hacia las salas de monitoreo de la Central.
 */
export function notificarTrazabilidadActualizada(payload: {
  notificacionId: string;
  misionId: string;
  incidenteId?: string | null;
  patrullaId: string | null;
  cuadrillaId?: string | null;
  tipoUnidad?: "PATRULLA" | "CUADRILLA";
  estado: "PENDIENTE_ENVIO" | "ENVIADA" | "RECIBIDA" | "LEIDA";
  intentosEnvio: number;
  creadaAt: string;
  enviadaAt?: string | null;
  recibidaAt?: string | null;
  leidaAt?: string | null;
  actualizadoEn: string;
}): void {
  const rooms = ["encargado", "sala:encargados", "supervisor"];

  const io = getSocketServer();
  if (io) {
    for (const room of rooms) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(room) as any).emit("notificacion:trazabilidad_actualizada", payload);
    }
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "notificacion:trazabilidad_actualizada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

/**
 * Emite una notificación en tiempo real cuando una patrulla verificadora es liberada
 * automáticamente al despachar una cuadrilla operativa (Regla §3.2 ICS).
 */
export function notificarPatrullaLiberada(payload: {
  patrullaId: string;
  nombre: string;
  misionPreviaId?: string | null;
  incidenteId: string;
  estado: string;
  liberadaEn: string;
}): void {
  const patrullaRoom = `patrulla:${payload.patrullaId}`;
  const rooms = ["encargado", "sala:encargados", "supervisor", "mapa", patrullaRoom];

  const io = getSocketServer();
  if (io) {
    for (const room of rooms) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(room) as any).emit("patrulla:liberada", payload);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (io as any).emit("patrulla:liberada", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "patrulla:liberada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

/**
 * Emite una alerta prioritaria en tiempo real hacia la sala 'encargado' del Centro de Mando
 * cuando una cuadrilla operativa (HU-41) o patrulla verificadora (HU-69) rechaza una misión asignada.
 */
export function notificarMisionRechazada(payload: MisionRechazadaPayload): void {
  const rooms = ["encargado", "sala:encargados", "supervisor"];
  if (payload.cuadrillaId) {
    rooms.push(`cuadrilla:${payload.cuadrillaId}`);
  }
  if (payload.patrullaId) {
    rooms.push(`patrulla:${payload.patrullaId}`);
  }

  const io = getSocketServer();
  if (io) {
    for (const room of rooms) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(room) as any).emit("mision:rechazada", payload);
    }
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "mision:rechazada",
            payload,
          })
        )
        .catch(() => { });
    }
  }
}

/**
 * Emite una notificación en tiempo real cuando se registra un hito en la bitácora de la misión (HU-42).
 * Impacta la línea de tiempo vertical del Encargado (H23) y el Centro de Mando.
 */
export function notificarHitoMisionRegistrado(payload: {
  misionId: string;
  codigoMision: string;
  hito: string;
  descripcion: string;
  latitud: number;
  longitud: number;
  registradoPor: {
    id: string;
    nombre: string;
  };
  registradoEn: string;
  nuevoEstadoMision: string;
}): void {
  const misionRoom = `mision:${payload.misionId}`;

  if (ioInstance) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to("encargado") as any).emit("mision:hito_registrado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to("sala:encargados") as any).emit("mision:hito_registrado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to("supervisor") as any).emit("mision:hito_registrado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to(misionRoom) as any).emit("mision:hito_registrado", payload);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance as any).emit("mision:hito_registrado", payload);
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    publisher
      .publish(
        REDIS_SOCKET_CHANNEL,
        JSON.stringify({
          room: "encargado",
          event: "mision:hito_registrado",
          payload,
        })
      )
      .catch(() => {});
  }
}

/**
 * Emite un evento a una sala localmente y lo propaga vía Redis Pub/Sub con `originInstanceId`
 * para soportar despliegues multi-instancia sin duplicar entregas en el nodo emisor.
 */
function emitirYPropagarPorRedis<E extends keyof ServerToClientEvents>(
  room: string,
  event: E,
  payload: Parameters<ServerToClientEvents[E]>[0]
): void {
  if (ioInstance) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ioInstance.to(room) as any).emit(event, payload);
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    const message: RedisSocketMessage = {
      room,
      event,
      payload,
      originInstanceId: SOCKET_INSTANCE_ID,
    };
    publisher.publish(REDIS_SOCKET_CHANNEL, JSON.stringify(message)).catch((err) => {
      console.warn("[Socket.io Redis Broker Warning]:", err);
    });
  }
}

/**
 * Emite la posición de telemetría de una unidad hacia la sala 'mapa'
 * (localmente y replicada vía Redis Pub/Sub para multi-instancia).
 */
export function notificarTelemetriaPosicion(posicion: PosicionUnidadActivaDTO): void {
  emitirYPropagarPorRedis("mapa", "telemetria:posicion", posicion);
}

/**
 * Notifica a la sala 'mapa' que una unidad pausó/finalizó su transmisión de telemetría
 * o retornó a estado DISPONIBLE, permitiendo retirar su marcador activo en tiempo real.
 */
export function notificarTelemetriaInactiva(payload: TelemetriaInactivaDTO): void {
  emitirYPropagarPorRedis("mapa", "telemetria:inactiva", payload);
}
/**
 * Emite una notificación en tiempo real hacia el Centro de Mando
 * cuando se adjunta nueva evidencia multimedia (HU-43).
 */
export function notificarAdjuntoCreado(payload: AdjuntoCreadoPayload): void {
  const rooms = ["encargado", "sala:encargados", "supervisor"];
  for (const room of rooms) {
    emitirEvento(room, "adjunto:creado", payload);
  }
}

/**
 * Emite una alerta visual prioritaria en tiempo real hacia la sala `encargado` del Centro de Mando
 * cuando una cuadrilla operativa o unidad de terreno solicita apoyo adicional (HU-44).
 */
export function notificarApoyoSolicitado(payload: MisionApoyoSolicitadoPayload): void {
  const rooms = ["encargado", "sala:encargados", "supervisor"];
  const io = getSocketServer();
  if (io) {
    for (const room of rooms) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (io.to(room) as any).emit("mision:apoyo_solicitado", payload);
    }
    return;
  }

  const publisher = getRedisPublisher();
  if (publisher) {
    for (const room of rooms) {
      publisher
        .publish(
          REDIS_SOCKET_CHANNEL,
          JSON.stringify({
            room,
            event: "mision:apoyo_solicitado",
            payload,
          })
        )
        .catch(() => {});
    }
  }
}
export * from "./types";
