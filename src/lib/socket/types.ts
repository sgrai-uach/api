import type { AvisoItemDTO } from "@/modules/incidentes/types";
import type {
  TelemetriaPosicionDTO,
  PosicionUnidadActivaDTO,
  DetenerTelemetriaDTO,
  TelemetriaInactivaDTO,
} from "@/modules/geolocalizacion/telemetria.schema";

export interface TelemetriaAckResponse {
  ok: boolean;
  codigo?: string;
  error?: string;
  omitidaPorObsoleta?: boolean;
  data?: PosicionUnidadActivaDTO;
}

export interface ServerToClientEvents {
    "aviso:nuevo": (aviso: AvisoItemDTO | Record<string, unknown>) => void;
    "aviso:verificado": (payload: { avisoId: string; incidenteId: string; folio: string }) => void;
    "aviso:descartado": (payload: { avisoId: string; motivoDescarte: string }) => void;
    "incidente:creado": (payload: unknown) => void;
    "incidente:actualizado": (payload: unknown) => void;
    "recurso:actualizado": (payload: unknown) => void;
    "prevencion:creada": (payload: unknown) => void;
    "prevencion:actualizada": (payload: unknown) => void;
    "recuperacion:creada": (payload: unknown) => void;
    "recuperacion:actualizada": (payload: unknown) => void;
    "asistencia_social:creada": (payload: unknown) => void;
    "asistencia_social:actualizada": (payload: unknown) => void;
    "punto_critico:creado": (payload: unknown) => void;
    "evento_atp:creado": (payload: unknown) => void;
    "evento_atp:vinculado": (payload: unknown) => void;
    "punto_critico:eliminado": (payload: {
        id: string;
        codigo: string;
        nombre: string;
        eliminadoPorId: string;
        eliminadoEn: string;
    }) => void;
    "punto_critico:actualizado": (payload: unknown) => void;
    "cuadrilla:creada": (payload: unknown) => void;
    "cuadrilla:actualizada": (payload: unknown) => void;
    "cuadrilla:desactivada": (payload: unknown) => void;
    "patrulla:actualizada": (payload: {
        patrullaId: string;
        nombre: string;
        estado: string;
        delegacionId: string | null;
        usuarioLiderId: string | null;
        misionActivaId?: string | null;
        incidenteId?: string | null;
        actualizadoEn: string;
    }) => void;
    "patrulla:liberada": (payload: {
        patrullaId: string;
        nombre: string;
        misionPreviaId?: string | null;
        incidenteId: string;
        estado: string;
        liberadaEn: string;
    }) => void;
    "patrulla:desactivada": (payload: {
        patrullaId: string;
        nombre: string;
        eliminadoPorId?: string | null;
        eliminadoEn: string;
    }) => void;
    "mision:asignada": (payload: {
        notificacionId?: string;
        misionId: string;
        codigo: string;
        tipoMision: string;
        patrullaId?: string | null;
        cuadrillaId?: string | null;
        incidenteId?: string | null;
        incidenteCodigo?: string | null;
        incidenteFolio?: string | null;
        tipoAfectacion?: string | null;
        direccion?: string | null;
        prioridad?: string;
        asignadoEn: string;
    }) => void;
    "mision:actualizada": (payload: {
        misionId: string;
        codigo: string;
        estado: string;
        tipoMision: string;
        patrullaId?: string | null;
        patrullaNombre?: string | null;
        cuadrillaId?: string | null;
        cuadrillaNombre?: string | null;
        incidenteId?: string | null;
        incidenteCodigo?: string | null;
        prioridad?: string | null;
        fechaInicio: string | null;
        fechaCierre?: string | null;
        hito: {
            id: string;
            hito: string;
            descripcion: string;
            registradoPorId: string | null;
            creadoEn: string;
        };
        reporteTerreno?: Record<string, unknown> | null;
        actualizadoEn: string;
    }) => void;
    "notificacion:trazabilidad_actualizada": (payload: {
        notificacionId: string;
        misionId: string;
        patrullaId: string;
        estado: "PENDIENTE_ENVIO" | "ENVIADA" | "RECIBIDA" | "LEIDA";
        intentosEnvio: number;
        creadaAt: string;
        enviadaAt?: string | null;
        recibidaAt?: string | null;
        leidaAt?: string | null;
        actualizadoEn: string;
    }) => void;
    "mision:rechazada": (payload: MisionRechazadaPayload) => void;
    "mision:reasignada": (payload: {
        recuperacionId: string;
        misionId: string;
        codigoMision: string;
        patrullaAnteriorId: string;
        patrullaNuevaId: string;
    }) => void;
    "adjunto:creado": (payload: AdjuntoCreadoPayload) => void;
}

export interface AdjuntoCreadoPayload {
  id: string;
  nombreArchivo: string;
  url: string;
  tipoMime: string;
  tamanoBytes: number;
  incidenteId: string | null;
  reporteTerrenoId: string | null;
  misionId?: string | null;
  creadoEn: string;
}

export interface ServerToClientEvents {
  "aviso:nuevo": (aviso: AvisoItemDTO | Record<string, unknown>) => void;
  "aviso:verificado": (payload: { avisoId: string; incidenteId: string; folio: string }) => void;
  "aviso:descartado": (payload: { avisoId: string; motivoDescarte: string }) => void;
  "incidente:creado": (payload: unknown) => void;
  "incidente:actualizado": (payload: unknown) => void;
  "recurso:actualizado": (payload: unknown) => void;
  "prevencion:creada": (payload: unknown) => void;
  "prevencion:actualizada": (payload: unknown) => void;
  "recuperacion:creada": (payload: unknown) => void;
  "recuperacion:actualizada": (payload: unknown) => void;
  "asistencia_social:creada": (payload: unknown) => void;
  "asistencia_social:actualizada": (payload: unknown) => void;
  "punto_critico:creado": (payload: unknown) => void;
  "evento_atp:creado": (payload: unknown) => void;
  "evento_atp:vinculado": (payload: unknown) => void;
  "punto_critico:eliminado": (payload: {
    id: string;
    codigo: string;
    nombre: string;
    eliminadoPorId: string;
    eliminadoEn: string;
  }) => void;
  "punto_critico:actualizado": (payload: unknown) => void;
  "cuadrilla:creada": (payload: unknown) => void;
  "cuadrilla:actualizada": (payload: unknown) => void;
  "cuadrilla:desactivada": (payload: unknown) => void;
  "patrulla:actualizada": (payload: {
    patrullaId: string;
    nombre: string;
    estado: string;
    delegacionId: string | null;
    usuarioLiderId: string | null;
    misionActivaId?: string | null;
    incidenteId?: string | null;
    actualizadoEn: string;
  }) => void;
  "patrulla:liberada": (payload: {
    patrullaId: string;
    nombre: string;
    misionPreviaId?: string | null;
    incidenteId: string;
    estado: string;
    liberadaEn: string;
  }) => void;
  "patrulla:desactivada": (payload: {
    patrullaId: string;
    nombre: string;
    eliminadoPorId?: string | null;
    eliminadoEn: string;
  }) => void;
  "mision:asignada": (payload: {
    notificacionId?: string;
    misionId: string;
    codigo: string;
    tipoMision: string;
    patrullaId?: string | null;
    cuadrillaId?: string | null;
    incidenteId?: string | null;
    incidenteCodigo?: string | null;
    incidenteFolio?: string | null;
    tipoAfectacion?: string | null;
    direccion?: string | null;
    prioridad?: string;
    asignadoEn: string;
  }) => void;
  "mision:rechazada": (payload: MisionRechazadaPayload) => void;
  "mision:reasignada": (payload: {
    recuperacionId: string;
    misionId: string;
    codigoMision: string;
    patrullaAnteriorId: string;
    patrullaNuevaId: string;
  }) => void;
  "mision:actualizada": (payload: {
    misionId: string;
    codigo: string;
    estado: string;
    tipoMision: string;
    patrullaId?: string | null;
    cuadrillaId?: string | null;
    cuadrillaNombre?: string | null;
    incidenteId?: string | null;
    incidenteCodigo?: string | null;
    fechaInicio: string | null;
    fechaCierre?: string | null;
    hito: {
      id: string;
      hito: string;
      descripcion: string;
      registradoPorId: string | null;
      creadoEn: string;
    };
    reporteTerreno?: Record<string, unknown> | null;
    actualizadoEn: string;
  }) => void;
  "notificacion:trazabilidad_actualizada": (payload: {
    notificacionId: string;
    misionId: string;
    patrullaId: string;
    estado: "PENDIENTE_ENVIO" | "ENVIADA" | "RECIBIDA" | "LEIDA";
    intentosEnvio: number;
    creadaAt: string;
    enviadaAt?: string | null;
    recibidaAt?: string | null;
    leidaAt?: string | null;
    actualizadoEn: string;
  }) => void;
  "adjunto:creado": (payload: AdjuntoCreadoPayload) => void;
  "telemetria:posicion": (payload: PosicionUnidadActivaDTO | TelemetriaPosicionDTO) => void;
  "telemetria:inactiva": (payload: TelemetriaInactivaDTO) => void;
}

export interface RoomJoinAckResponse {
  ok: boolean;
  error?: string;
}

export interface MisionRechazadaPayload {
  misionId: string;
  codigo: string;
  tipoMision: string;
  motivo: string;
  justificacionRechazo?: string;
  cuadrillaId?: string | null;
  cuadrillaNombre?: string | null;
  patrullaId?: string | null;
  patrullaNombre?: string | null;
  incidenteId: string | null;
  incidenteCodigo?: string | null;
  rechazadoPorId?: string | null;
  rechazadoEn: string;
}
export interface ClientToServerEvents {
  join: (room: string, callback?: (response: RoomJoinAckResponse) => void) => void;
  leave: (room: string) => void;
  unirse: (room: string, callback?: (response: RoomJoinAckResponse) => void) => void;
  salir: (room: string) => void;
  "telemetria:posicion": (
    payload: TelemetriaPosicionDTO,
    callback?: (response: TelemetriaAckResponse) => void
  ) => void;
  "telemetria:detener": (
    payload: DetenerTelemetriaDTO,
    callback?: (response: { ok: boolean; codigo?: string; error?: string }) => void
  ) => void;
  "notificacion:ack": (
    payload: { notificacionId: string; estado: "RECIBIDA" | "LEIDA" },
    callback?: (response: { ok: boolean; message?: string; error?: string }) => void
  ) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  userId?: string;
  role?: string;
}

export interface RedisSocketMessage {
  room: string | string[];
  event: keyof ServerToClientEvents;
  payload: unknown;
  originInstanceId?: string;
}
