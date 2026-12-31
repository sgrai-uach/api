import type { Generated, ColumnType } from "kysely";

export type EstadoRecurso =
  | "DISPONIBLE"
  | "ASIGNADO"
  | "EN_MANTENCION"
  | "BAJO_STOCK"
  | "NO_DISPONIBLE";

export interface RecursoTable {
  id: Generated<string>;
  nombre: string;
  es_individual: boolean;
  estado: EstadoRecurso;
  cantidad_inventario: number;
  cantidad_en_uso: ColumnType<number, number | undefined, number>;
  cantidad_minima: ColumnType<number, number | undefined, number>;
  latitud: number;
  longitud: number;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  descripcion: string | null;
  detalles: ColumnType<Record<string, unknown>, Record<string, unknown> | undefined, Record<string, unknown>>;
  cuadrante_id?: string | null;
  clase?: string | null;
  tipo_recurso?: string | null;
  creado_por_id: string;
  actualizado_por_id: string | null;
  eliminado_por_id: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
  eliminado_en: Date | null;
}

/**
 * Estado operativo de un usuario (disponibilidad actual).
 * En H11 se normalizó desde `personal.estado_operativo` a `usuario.estado_operativo`,
 * ya que la disponibilidad es un atributo de todas las cuentas del sistema.
 */
export type EstadoOperativo =
  | "disponible"
  | "en_mision"
  | "en_patrulla"
  | "descanso"
  | "licencia"
  | "inactivo";

/**
 * @deprecated Alias de retrocompatibilidad. Utilizar `EstadoOperativo`.
 * Se mantiene para no romper imports históricos de los módulos de terreno.
 */
export type EstadoOperativoPersonal = EstadoOperativo;

export interface CuadranteTable {
  id: Generated<string>;
  codigo?: string;
  codigo_cuadrante?: string;
  nombre: string;
  nombre_cuadrante?: string;
  direccion?: string | null;
  descripcion?: string | null;
  color: ColumnType<string, string | undefined, string>;
  textura: ColumnType<string, string | undefined, string>;
  limite?: ColumnType<unknown, unknown, unknown> | null;
  activo?: ColumnType<boolean, boolean | undefined, boolean>;
  creado_en?: Generated<Date>;
  actualizado_en?: Generated<Date>;
  created_at?: Generated<Date>;
  updated_at?: Generated<Date>;
}

export interface RolTable {
  id: Generated<string>;
  codigo?: string;
  nombre: string;
  descripcion: string | null;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  es_sistema: ColumnType<boolean, boolean | undefined, boolean>;
  es_global: ColumnType<boolean, boolean | undefined, boolean>;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
  created_at?: Generated<Date>;
  updated_at?: Generated<Date>;
}

export interface PermisoTable {
  id: Generated<string>;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  modulo: string;
  creado_en: Generated<Date>;
  created_at?: Generated<Date>;
}

export interface PermisoImplicacionTable {
  permiso_padre_id: string;
  permiso_hijo_id: string;
  creado_en: Generated<Date>;
}

export interface RolPermisoTable {
  rol_id: string;
  permiso_id: string;
  asignado_por_id: string | null;
  asignado_en: Generated<Date>;
  created_at?: Generated<Date>;
}

export interface UsuarioTable {
  id: Generated<string>;
  rut: string;
  nombre: Generated<string>;
  nombres?: string;
  apellidos?: string;
  email: string;
  telefono?: string | null;
  password_hash?: string;
  rol_id: string;
  cuadrante_id?: string | null;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  estado_operativo: ColumnType<
    EstadoOperativo,
    EstadoOperativo | undefined,
    EstadoOperativo
  >;
  intentos_fallidos?: ColumnType<number, number | undefined, number>;
  bloqueado_hasta?: Date | null;
  ultimo_acceso?: Date | null;
  token_version?: ColumnType<number, number | undefined, number>;
  debe_cambiar_contrasena?: ColumnType<boolean, boolean | undefined, boolean>;
  fecha_ingreso?: string | null;
  fecha_salida?: string | null;
  creado_en: Generated<Date>;
  actualizado_en?: Generated<Date>;
  created_at?: Generated<Date>;
  updated_at?: Generated<Date>;
}

export interface PersonalTable {
  id: Generated<string>;
  usuario_id: string;
  cuadrante_id: string | null;
  especialidad: string | null;
  cargo: string | null;
  /**
   * Capacidad/aptitud para salir a terreno. El estado operativo vive en `usuario.estado_operativo`.
   */
  disponible_terreno: ColumnType<boolean, boolean | undefined, boolean>;
  ultima_ubicacion?: string | null;
  ultima_actualizacion_ubicacion?: Date | null;
  observaciones?: string | null;
  created_at?: Generated<Date>;
  updated_at?: Generated<Date>;
}

export interface LogCambiosUsuariosTable {
  id: Generated<string>;
  usuario_modificado_id: string;
  modificado_por_id: string | null;
  campos_modificados: string;
  created_at: Generated<Date>;
}

export interface TokenRecuperacionContrasenaTable {
  id: Generated<string>;
  usuario_id: string;
  token_hash: string;
  expira_en: Date;
  usado_en?: Date | null;
  creado_en: Generated<Date>;
}

export type EstadoIncidente =
  | "REPORTADO"
  | "DERIVADO_CUADRANTE"
  | "VERIFICANDO"
  | "EN_ATENCION"
  | "NO_ABORDABLE"
  | "RESUELTO"
  | "Reportado"
  | "Derivado a Cuadrante"
  | "Verificando"
  | "En Atención"
  | "No Abordable"
  | "Resuelto";

// Alias de retrocompatibilidad
export type EstadoAvisoIncidente = EstadoIncidente;

export type PrioridadIncidente = "BAJA" | "MEDIA" | "ALTA" | "CRITICA";

export type OrigenReporte =
  | "CHATBOT"
  | "LLAMADA_TELEFONICA"
  | "FUNCIONARIO_TERRENO"
  | "WEB";

export interface InformanteTable {
  id: Generated<string>;
  rut: string | null;
  nombre: string | null;
  telefono: string | null;
  creado_en: Generated<Date>;
}

export interface TipoIncidenteTable {
  id: Generated<string>;
  nombre: string;
  descripcion: string | null;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  creado_en: Generated<Date>;
}

export interface FuenteIncidenteTable {
  id: Generated<string>;
  nombre: string;
  descripcion: string | null;
  creado_en: Generated<Date>;
}

export interface PrevencionTable {
  id: Generated<string>;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo_riesgo: ColumnType<string | null, string | null | undefined, string | null>;
  prioridad: ColumnType<
    PrioridadIncidente,
    PrioridadIncidente | undefined,
    PrioridadIncidente
  >;
  latitud: number;
  longitud: number;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  cuadrante_id: string | null;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  creado_en: Generated<Date>;
  creado_por_id?: string | null;
  actualizado_en?: ColumnType<Date | null, Date | null | undefined, Date | null>;
  actualizado_por_id?: string | null;
  eliminado_en?: Date | null;
  eliminado_por_id?: string | null;
}

export type EstadoPatrulla =
  | "DISPONIBLE"
  | "EN_VERIFICACION"
  | "EN_PREVENCION"
  | "EN_RECUPERACION"
  | "EN_MISION"
  | "NO_DISPONIBLE";

export type EstadoRecuperacion =
  | "PLANIFICADA"
  | "EN_EJECUCION"
  | "COMPLETADA"
  | "CANCELADA";

export interface RecuperacionTable {
  id: Generated<string>;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  sector: string;
  direccion_texto: string | null;
  prioridad: ColumnType<
    PrioridadIncidente,
    PrioridadIncidente | undefined,
    PrioridadIncidente
  >;
  contacto_nombre: string | null;
  contacto_telefono: string | null;
  latitud: number;
  longitud: number;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  estado: ColumnType<
    EstadoRecuperacion,
    EstadoRecuperacion | undefined,
    EstadoRecuperacion
  >;
  familias_afectadas: ColumnType<number, number | undefined, number>;
  cuadrante_id: string | null;
  evento_atp_id: string | null;
  fecha_estimada_fin: Date | null;
  fecha_cierre: Date | null;
  observaciones_cierre: string | null;
  eliminado_en?: Date | null;
  creado_por_id: string;
  actualizado_por_id: string | null;
  cerrado_por_id?: string | null;
  reporte_patrulla_resumen?: string | null;
  reporte_patrulla_consumos?: unknown | null;
  reporte_patrulla_en?: Date | string | null;
  reporte_patrulla_por_id?: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface RecuperacionRecursoTable {
  id: Generated<string>;
  recuperacion_id: string;
  recurso_id: string;
  mision_id?: string | null;
  descontado_de_uso?: ColumnType<boolean, boolean | undefined, boolean>;
  cantidad_asignada: number;
  cantidad_consumida?: number | null;
  cantidad_devuelta?: number | null;
  devuelto_en?: Date | null;
  creado_en: Generated<Date>;
}

export type EstadoEventoAsistenciaSocial =
  | "PENDIENTE"
  | "ASIGNADO"
  | "EN_EVALUACION_FIBE"
  | "FINALIZADO"
  | "DESCARTADO";

export interface EventoAsistenciaSocialTable {
  id: Generated<string>;
  codigo: string;
  descripcion: string;
  tipo_afectacion: string;
  personas_afectadas: ColumnType<number, number | undefined, number>;
  familias_afectadas: ColumnType<number, number | undefined, number>;
  direccion_texto: string;
  latitud: number;
  longitud: number;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  contacto_nombre: string | null;
  contacto_telefono: string | null;
  contacto_rut: string | null;
  prioridad: ColumnType<
    PrioridadIncidente,
    PrioridadIncidente | undefined,
    PrioridadIncidente
  >;
  estado: ColumnType<
    EstadoEventoAsistenciaSocial,
    EstadoEventoAsistenciaSocial | undefined,
    EstadoEventoAsistenciaSocial
  >;
  incidente_id: string | null;
  cuadrante_id: string | null;
  asistente_social_id: string | null;
  evento_atp_id: string | null;
  fecha_cierre: Date | null;
  observaciones_cierre: string | null;
  detalles_evaluacion?: ColumnType<
    Record<string, unknown> | null,
    Record<string, unknown> | string | null | undefined,
    Record<string, unknown> | string | null
  >;
  datos_fibe?: ColumnType<
    Record<string, unknown> | null,
    Record<string, unknown> | string | null | undefined,
    Record<string, unknown> | string | null
  >;
  folio_fibe: string | null;
  nivel_dano_vivienda: string | null;
  observaciones_fibe: string | null;
  fibe_registrada_en: Date | null;
  fibe_registrada_por_id: string | null;
  creado_por_id: string;
  asignado_por_id: string | null;
  asignado_en: Date | null;
  actualizado_por_id: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
  eliminado_en: Date | null;
  eliminado_por_id: string | null;
}

export type TipoAmenazaEventoAtp =
  | "METEOROLOGICA"
  | "MAREJADAS"
  | "REMOCION_EN_MASA"
  | "INUNDACION"
  | "INCENDIO_FORESTAL"
  | "SISMICA"
  | "OTRO";

export type NivelAlertaEventoAtp = "VERDE" | "AMARILLA" | "ROJA";

export type EstadoEventoAtp = "ACTIVO" | "FINALIZADO" | "CANCELADO";

export interface EventoAtpTable {
  id: Generated<string>;
  codigo: string;
  nombre: string;
  descripcion: string;
  tipo_amenaza: TipoAmenazaEventoAtp;
  nivel_alerta: NivelAlertaEventoAtp;
  fecha_inicio: Date;
  fecha_termino: Date;
  estado: ColumnType<EstadoEventoAtp, EstadoEventoAtp | undefined, EstadoEventoAtp>;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  eliminado_en: Date | null;
  eliminado_por_id: string | null;
  creado_por_id: string | null;
  actualizado_por_id: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface EventoAtpCuadranteTable {
  id: Generated<string>;
  evento_atp_id: string;
  cuadrante_id: string;
  creado_en: Generated<Date>;
}

export interface PatrullaVerificadoraTable {
  id: Generated<string>;
  codigo: string;
  nombre: string;
  estado: ColumnType<EstadoPatrulla, EstadoPatrulla | undefined, EstadoPatrulla>;
  cuadrante_id: string | null;
  vehiculo_id: string | null;
  usuario_lider_id: string | null;
  latitud: ColumnType<number | null, number | string | null | undefined, number | string | null>;
  longitud: ColumnType<number | null, number | string | null | undefined, number | string | null>;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  ultima_actualizacion_ubicacion: Date | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
  eliminado_en: Date | null;
  eliminado_por_id: string | null;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface PatrullaPersonalTable {
  id: Generated<string>;
  patrulla_id: string;
  personal_id: string;
  rol_en_patrulla: ColumnType<string, string | undefined, string>;
  asignado_en: Generated<Date>;
}

export type EstadoCuadrilla = "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE";

export interface CuadrillaTable {
  id: Generated<string>;
  nombre: string;
  estado: ColumnType<EstadoCuadrilla, EstadoCuadrilla | undefined, EstadoCuadrilla>;
  cuadrante_id: string | null;
  usuario_delegado_id: string | null;
  latitud?: ColumnType<number | null, number | string | null | undefined, number | string | null>;
  longitud?: ColumnType<number | null, number | string | null | undefined, number | string | null>;
  ubicacion?: ColumnType<unknown, unknown, unknown> | null;
  ultima_actualizacion_ubicacion?: Date | null;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  creado_por_id?: string | null;
  actualizado_por_id?: string | null;
  creado_en: Generated<Date>;
  actualizado_en?: Generated<Date>;
  eliminado_en?: Date | null;
  eliminado_por_id?: string | null;
}

export interface CuadrillaRecursoTable {
  id: Generated<string>;
  cuadrilla_id: string;
  recurso_id: string;
  cantidad_asignada: number;
  asignacion_temporal_id?: string | null;
  asignado_en: Generated<Date>;
  activo?: ColumnType<boolean, boolean | undefined, boolean>;
  desvinculado_en?: Date | null;
}

export interface CuadrillaPersonalTable {
  id: Generated<string>;
  cuadrilla_id: string;
  personal_id: string;
  asignado_en: Generated<Date>;
  activo?: ColumnType<boolean, boolean | undefined, boolean>;
  desvinculado_en?: Date | null;
}

export type CuadrillaIntegranteTable = CuadrillaPersonalTable;
export type PatrullaIntegranteTable = PatrullaPersonalTable;

export type TipoMision =
  | "VERIFICACION"
  | "ATENCION_CUADRILLA"
  | "PREVENCION"
  | "RECUPERACION"
  | "ASISTENCIA_SOCIAL";

export type EstadoMision =
  | "PLANIFICADA"
  | "DESPACHADA"
  | "EN_CURSO"
  | "COMPLETADA"
  | "CANCELADA"
  | "RECHAZADA";

export type EstadoNotificacionMision =
  | "PENDIENTE_ENVIO"
  | "ENVIADA"
  | "RECIBIDA"
  | "LEIDA";

export interface NotificacionesMisionTable {
  id: Generated<string>;
  mision_id: string;
  patrulla_id: string | null;
  cuadrilla_id?: string | null;
  estado: ColumnType<
    EstadoNotificacionMision,
    EstadoNotificacionMision | undefined,
    EstadoNotificacionMision
  >;
  intentos_envio: ColumnType<number, number | undefined, number>;
  creada_at: Generated<Date>;
  enviada_at: Date | null;
  recibida_at: Date | null;
  leida_at: Date | null;
}

export interface MisionTable {
  id: Generated<string>;
  codigo: string;
  titulo: string;
  descripcion: string | null;
  tipo_mision: TipoMision;
  estado: ColumnType<EstadoMision, EstadoMision | undefined, EstadoMision>;
  prioridad: ColumnType<PrioridadIncidente, PrioridadIncidente | undefined, PrioridadIncidente>;
  justificacion_rechazo: string | null;
  incidente_id: string | null;
  prevencion_id: string | null;
  evento_prevencion_id?: string | null;
  recuperacion_id?: string | null;
  cuadrilla_id: string | null;
  patrulla_id: string | null;
  encargado_id: string | null;
  creado_por_id: string;
  fecha_inicio: Date | null;
  fecha_cierre: Date | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface IncidenteTable {
  id: Generated<string>;
  codigo: ColumnType<string, string | undefined, string>;
  codigo_seguimiento: ColumnType<string, string | undefined, string>;
  folio: ColumnType<string, string | undefined, string>;
  informante_id: string | null;
  tipo_incidente_id?: string | null;
  cuadrante_id?: string | null;
  fuente_incidente_id?: string | null;
  tipo_afectacion: ColumnType<string, string | undefined, string>;
  descripcion: string | null;
  direccion_texto: ColumnType<string, string | undefined, string>;
  referencia_ubicacion?: string | null;
  latitud: number;
  longitud: number;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  estado: ColumnType<EstadoIncidente, EstadoIncidente | undefined, EstadoIncidente>;
  prioridad: ColumnType<PrioridadIncidente, PrioridadIncidente | undefined, PrioridadIncidente>;
  prioridad_base?: ColumnType<
    PrioridadIncidente | null,
    PrioridadIncidente | null | undefined,
    PrioridadIncidente | null
  >;
  puntaje_prioridad_base?: number | null;
  datos_grupo_familiar?: ColumnType<
    Record<string, unknown> | null,
    Record<string, unknown> | null | undefined,
    Record<string, unknown> | null
  >;
  prioridad_sugerida?: ColumnType<
    PrioridadIncidente | null,
    PrioridadIncidente | null | undefined,
    PrioridadIncidente | null
  >;
  justificacion_prioridad?: ColumnType<
    string | null,
    string | null | undefined,
    string | null
  >;
  requiere_asistencia_social: ColumnType<boolean, boolean | undefined, boolean>;
  fuente_origen: ColumnType<OrigenReporte | string, OrigenReporte | string | undefined, OrigenReporte | string>;
  asterisk_call_id: string | null;
  asterisk_caller_phone: string | null;
  creado_por_id: string | null;
  operador_id?: string | null;
  encargado_id: string | null;
  derivado_cuadrante_en?: Date | string | null;
  derivado_por_id?: string | null;
  aviso_id?: string | null;
  evento_atp_id: string | null;
  fecha_cierre?: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  motivo_no_abordable?: ColumnType<string | null, string | null | undefined, string | null>;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface AvisoIncidenteTable {
  id: Generated<string>;
  codigo_seguimiento: string;
  tipo_afectacion: string;
  direccion_texto: string;
  referencia_ubicacion?: string | null;
  latitud: number;
  longitud: number;
  ubicacion: ColumnType<unknown, unknown, unknown>;
  descripcion: string | null;
  prioridad_base?: PrioridadIncidente | null;
  puntaje_prioridad_base?: number | null;
  datos_grupo_familiar?: Record<string, unknown> | null;
  informante_nombre: string;
  informante_rut: string;
  informante_telefono: string | null;
  origen_reporte: ColumnType<
    "WEB" | "CHATBOT" | "LLAMADA_TELEFONICA",
    "WEB" | "CHATBOT" | "LLAMADA_TELEFONICA" | string | undefined,
    "WEB" | "CHATBOT" | "LLAMADA_TELEFONICA"
  >;
  estado: ColumnType<
    "PENDIENTE_VERIFICACION" | "NO_VERIFICADO" | "VERIFICADO" | "DESCARTADO",
    "PENDIENTE_VERIFICACION" | "NO_VERIFICADO" | "VERIFICADO" | "DESCARTADO" | string | undefined,
    "PENDIENTE_VERIFICACION" | "NO_VERIFICADO" | "VERIFICADO" | "DESCARTADO"
  >;
  es_duplicado: ColumnType<boolean, boolean | undefined, boolean>;
  aviso_original_id: string | null;
  motivo_descarte: string | null;
  operador_id: string | null;
  incidente_id: string | null;
  cuadrante_id?: string | null;
  cuadrante_manual?: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface AdjuntoTable {
  id: Generated<string>;
  nombre_archivo: string;
  url: string;
  tipo_mime: string;
  tamano_bytes: number;
  aviso_id: string | null;
  incidente_id: string | null;
  reporte_terreno_id?: string | null;
  sha256_hash?: string | null;
  creado_en: Generated<Date>;
}

export type DictamenVerificacion = "REQUIERE_CUADRILLA" | "NO_ABORDABLE";

export type TipoReporteTerreno =
  | "EVALUACION_PRIORIDAD"
  | "VERIFICACION_CIERRE"
  | "REPORTE_CUADRILLA"
  | "SOLICITUD_APOYO";

export interface ReporteTerrenoTable {
  id: Generated<string>;
  mision_id: string;
  evaluador_id: string;
  tipo_reporte?: ColumnType<
    TipoReporteTerreno | string,
    TipoReporteTerreno | string | undefined,
    TipoReporteTerreno | string
  >;
  dictamen?: ColumnType<
    DictamenVerificacion | null,
    DictamenVerificacion | null | undefined,
    DictamenVerificacion | null
  >;
  motivo_no_abordable?: ColumnType<
    string | null,
    string | null | undefined,
    string | null
  >;
  requiere_asistencia_social?: ColumnType<
    boolean,
    boolean | undefined,
    boolean
  >;
  resumen_tecnico: string;
  acciones_realizadas: string | null;
  requiere_apoyo_adicional: ColumnType<boolean, boolean | undefined, boolean>;
  requiere_cuadrilla_adicional?: ColumnType<boolean, boolean | undefined, boolean>;
  detalle_apoyo_requerido?: ColumnType<
    string | null,
    string | null | undefined,
    string | null
  >;
  danos_estimados: string | null;
  observaciones: string | null;
  personas_afectadas: ColumnType<number, number | undefined, number>;
  estado_terreno: ColumnType<string, string | undefined, string>;
  version_reporte?: ColumnType<number, number | undefined, number>;
  es_rectificacion?: ColumnType<boolean, boolean | undefined, boolean>;
  prioridad_sugerida?: ColumnType<
    PrioridadIncidente | null,
    PrioridadIncidente | null | undefined,
    PrioridadIncidente | null
  >;
  prioridad_asignada?: ColumnType<
    PrioridadIncidente | null,
    PrioridadIncidente | null | undefined,
    PrioridadIncidente | null
  >;
  justificacion_prioridad?: ColumnType<
    string | null,
    string | null | undefined,
    string | null
  >;
  detalles_evaluacion?: ColumnType<
    Record<string, unknown>,
    Record<string, unknown> | string | undefined,
    Record<string, unknown> | string
  >;
  horas_hombre?: ColumnType<
    number | string | null,
    number | string | null | undefined,
    number | string | null
  >;
  materiales_consumidos?: ColumnType<
    unknown,
    unknown | string | undefined,
    unknown | string
  >;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface EventoPrevencionTable {
  id: Generated<string>;
  codigo: string;
  nombre: string;
  descripcion: string;
  prioridad: ColumnType<PrioridadIncidente, PrioridadIncidente | undefined, PrioridadIncidente>;
  estado: ColumnType<string, string | undefined, string>;
  sector: string | null;
  direccion_texto: string | null;
  punto_critico_id: string | null;
  cuadrante_id: string;
  latitud: ColumnType<number, number | string, number | string>;
  longitud: ColumnType<number, number | string, number | string>;
  ubicacion: unknown;
  evento_atp_id: string | null;
  creado_por_id: string;
  fecha_estimada_fin: Date | null;
  actualizado_por_id: string | null;
  cerrado_por_id: string | null;
  observaciones_cierre: string | null;
  fecha_cierre: Date | null;
  es_compromiso_cogrid?: ColumnType<boolean, boolean | undefined, boolean>;
  estado_compromiso_cogrid?: string | null;
  observacion_cogrid?: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
  activo: ColumnType<boolean, boolean | undefined, boolean>;
  eliminado_en: Date | null;
  eliminado_por_id: string | null;
}

export interface EventoPrevencionRecursoTable {
  id: Generated<string>;
  evento_prevencion_id: string;
  recurso_id: string;
  mision_id?: string | null;
  cantidad_asignada: number;
  cantidad_consumida: number | null;
  cantidad_devuelta: number | null;
  devuelto_en: Date | null;
  creado_en: Generated<Date>;
}

export interface MisionHitoTable {
  id: Generated<string>;
  mision_id: string;
  hito: string;
  descripcion: string;
  registrado_por_id: string | null;
  latitud: ColumnType<number | null, number | string | null | undefined, number | string | null>;
  longitud: ColumnType<number | null, number | string | null | undefined, number | string | null>;
  ubicacion?: unknown;
  metadatos?: ColumnType<
    Record<string, unknown> | null,
    Record<string, unknown> | string | null | undefined,
    Record<string, unknown> | string | null
  >;
  creado_en: Generated<Date>;
}

export type FormatoExportacionReporte = "PDF" | "CSV";

export interface AuditoriaExportacionReporteTable {
  id: Generated<string>;
  tipo_reporte: ColumnType<string, string | undefined, string>;
  formato: FormatoExportacionReporte;
  usuario_id: string;
  fecha_desde: ColumnType<Date | string | null, string | Date | null | undefined, string | Date | null>;
  fecha_hasta: ColumnType<Date | string | null, string | Date | null | undefined, string | Date | null>;
  cuadrante_id: string | null;
  evento_atp_id: string | null;
  numero_informe?: string | null;
  anio_informe?: number | null;
  correlativo_anual?: number | null;
  payload_informe?: ColumnType<
    Record<string, unknown>,
    Record<string, unknown> | string | undefined,
    Record<string, unknown> | string
  >;
  filtros_aplicados: ColumnType<
    Record<string, unknown>,
    Record<string, unknown> | string | undefined,
    Record<string, unknown> | string
  >;
  resumen_metricas: ColumnType<
    Record<string, unknown>,
    Record<string, unknown> | string | undefined,
    Record<string, unknown> | string
  >;
  nombre_archivo: string;
  creado_en: Generated<Date>;
}

export interface AuditoriaSeguridadTable {
  id: Generated<string>;
  evento: string;
  severidad: ColumnType<string, string | undefined, string>;
  modulo: ColumnType<string, string | undefined, string>;
  accion: ColumnType<string, string | undefined, string>;
  entidad_tipo: string | null;
  entidad_id: string | null;
  entidad_nombre: string | null;
  resumen: string | null;
  usuario_id: string | null;
  ip: string | null;
  user_agent: string | null;
  ruta: string | null;
  metodo: string | null;
  codigo_http: number | null;
  detalle_json: unknown | null;
  integrity_hash?: string | null;
  creado_en: Generated<Date>;
}

export interface RateLimitBucketsTable {
  clave: string;
  contador: number;
  expira_en: ColumnType<Date, Date | string, Date | string>;
}

export interface JwtRevocadosTable {
  jti: string;
  expira_en: ColumnType<Date, Date | string, Date | string>;
}

export interface IncidenteRelacionTable {
  id: Generated<string>;
  incidente_origen_id: string;
  incidente_destino_id: string;
  tipo_relacion: ColumnType<"DUPLICADO" | "RELACIONADO", "DUPLICADO" | "RELACIONADO" | undefined, "DUPLICADO" | "RELACIONADO">;
  observacion: string | null;
  creado_por_id: string | null;
  creado_en: Generated<Date>;
}

export type UrgenciaSolicitudApoyo = "BAJA" | "MEDIA" | "ALTA" | "CRITICA";

export type EstadoSolicitudApoyo =
  | "PENDIENTE"
  | "APROBADA"
  | "RECHAZADA"
  | "COMPLETADA"
  | "CANCELADA";

export type EstadoAsignacionTemporal =
  | "ACTIVA"
  | "EN_CUADRILLA"
  | "DEVUELTA"
  | "DEVUELTA_PARCIAL"
  | "CONSUMIDA";

export interface SolicitudApoyoRecursoTable {
  id: Generated<string>;
  codigo: string;
  incidente_id: string;
  cuadrante_solicitante_id: string;
  solicitado_por_id: string;
  clase_recurso: string;
  tipo_recurso: string;
  cantidad_solicitada: number;
  urgencia: UrgenciaSolicitudApoyo;
  duracion_estimada_horas: ColumnType<number | string | null, number | string | null | undefined, number | string | null>;
  justificacion: string | null;
  estado: ColumnType<EstadoSolicitudApoyo, EstadoSolicitudApoyo | undefined, EstadoSolicitudApoyo>;
  resuelto_por_id: string | null;
  resuelto_en: Date | string | null;
  motivo_rechazo: string | null;
  cerrado_por_id: string | null;
  cerrado_en: Date | string | null;
  motivo_cierre: string | null;
  creado_en: Generated<Date>;
  actualizado_en: Generated<Date>;
}

export interface AsignacionTemporalRecursoTable {
  id: Generated<string>;
  solicitud_apoyo_id: string;
  recurso_id: string;
  incidente_id: string;
  cuadrante_origen_id: string | null;
  cuadrante_destino_id: string;
  es_consumible: ColumnType<boolean, boolean | undefined, boolean>;
  cantidad_asignada: number;
  cantidad_en_cuadrilla: ColumnType<number, number | undefined, number>;
  cantidad_consumida: ColumnType<number, number | undefined, number>;
  cantidad_devuelta: ColumnType<number, number | undefined, number>;
  cuadrilla_id: string | null;
  mision_id: string | null;
  estado: ColumnType<EstadoAsignacionTemporal, EstadoAsignacionTemporal | undefined, EstadoAsignacionTemporal>;
  asignado_por_id: string;
  asignado_en: Generated<Date>;
  fecha_estimada_retorno: Date | string | null;
  devuelto_en: Date | string | null;
  devuelto_por_id: string | null;
  observacion_retorno: string | null;
}

export interface NotificacionOperativaTable {
  id: Generated<string>;
  usuario_destino_id: string;
  cuadrante_id: string | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  entidad_tipo: string | null;
  entidad_id: string | null;
  metadatos: ColumnType<
    Record<string, unknown>,
    Record<string, unknown> | string | undefined,
    Record<string, unknown> | string
  >;
  leida: ColumnType<boolean, boolean | undefined, boolean>;
  leida_en: Date | string | null;
  creado_en: Generated<Date>;
}

export interface Database {
  // Entidades principales (nombres singulares de Kysely)
  recurso: RecursoTable;
  permiso: PermisoTable;
  permiso_implicacion: PermisoImplicacionTable;
  rol: RolTable;
  rol_permiso: RolPermisoTable;
  usuario: UsuarioTable;
  informante: InformanteTable;
  incidente: IncidenteTable;
  incidente_relacion: IncidenteRelacionTable;
  cuadrante: CuadranteTable;
  tipo_incidente: TipoIncidenteTable;
  fuente_incidente: FuenteIncidenteTable;
  prevencion: PrevencionTable;
  recuperacion: RecuperacionTable;
  recuperacion_recurso: RecuperacionRecursoTable;
  evento_asistencia_social: EventoAsistenciaSocialTable;
  patrulla_verificadora: PatrullaVerificadoraTable;
  patrulla_personal: PatrullaPersonalTable;
  cuadrilla: CuadrillaTable;
  cuadrilla_recurso: CuadrillaRecursoTable;
  cuadrilla_personal: CuadrillaPersonalTable;
  mision: MisionTable;
  mision_hito: MisionHitoTable;
  notificaciones_mision: NotificacionesMisionTable;
  notificacion_mision: NotificacionesMisionTable;
  notificacion_operativa: NotificacionOperativaTable;
  solicitud_apoyo_recurso: SolicitudApoyoRecursoTable;
  asignacion_temporal_recurso: AsignacionTemporalRecursoTable;
  aviso_incidente: AvisoIncidenteTable;
  adjunto: AdjuntoTable;
  reporte_terreno: ReporteTerrenoTable;
  personal: PersonalTable;
  log_cambios_usuarios: LogCambiosUsuariosTable;
  evento_prevencion: EventoPrevencionTable;
  evento_prevencion_recurso: EventoPrevencionRecursoTable;
  evento_atp: EventoAtpTable;
  evento_atp_cuadrante: EventoAtpCuadranteTable;
  token_recuperacion_contrasena: TokenRecuperacionContrasenaTable;
  cuadrilla_integrante: CuadrillaIntegranteTable;
  patrulla_integrante: PatrullaIntegranteTable;
  auditoria_exportacion_reporte: AuditoriaExportacionReporteTable;
  auditoria_seguridad: AuditoriaSeguridadTable;
  rate_limit_buckets: RateLimitBucketsTable;
  jwt_revocados: JwtRevocadosTable;

  // Aliases plurales para compatibilidad transversal con servicios de H12 y consultas directas
  recursos: RecursoTable;
  permisos: PermisoTable;
  roles: RolTable;
  rol_permisos: RolPermisoTable;
  usuarios: UsuarioTable;
  informantes: InformanteTable;
  incidentes: IncidenteTable;
  cuadrantes: CuadranteTable;
  tipos_incidentes: TipoIncidenteTable;
  misiones: MisionTable;
  misiones_hitos: MisionHitoTable;
  recuperaciones: RecuperacionTable;
  recuperacion_recursos: RecuperacionRecursoTable;
  eventos_asistencia_social: EventoAsistenciaSocialTable;
  avisos_incidentes: AvisoIncidenteTable;
  adjuntos: AdjuntoTable;
  reportes_terreno: ReporteTerrenoTable;
  eventos_prevencion: EventoPrevencionTable;
  eventos_prevencion_recursos: EventoPrevencionRecursoTable;
  eventos_atp: EventoAtpTable;
  eventos_atp_cuadrantes: EventoAtpCuadranteTable;
  tokens_recuperacion_contrasena: TokenRecuperacionContrasenaTable;
}
