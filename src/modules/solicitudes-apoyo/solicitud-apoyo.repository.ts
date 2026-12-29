import { sql, type Kysely, type Transaction } from "kysely";
import { db, type Database } from "@/lib/db";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/modules/seguridad/errors";
import { calcularDisponibilidadOperativa } from "@/modules/recursos-y-personal/recurso.utils";
import type { EstadoRecurso } from "@/modules/recursos-y-personal/recurso.schema";
import {
  PERMISO_SOLICITUDES_APOYO_GESTIONAR,
  PERMISO_SOLICITUDES_APOYO_LEER,
} from "@/modules/seguridad/permisos.constants";
import {
  crearNotificacionesPorPermisoEnCuadranteTx,
  crearNotificacionesPorPermisoGlobalTx,
} from "@/modules/notificaciones/notificacion-operativa.repository";
import type { NotificacionOperativaItem } from "@/modules/notificaciones/notificacion-operativa.schema";
import type {
  AprobarSolicitudApoyoInput,
  CrearSolicitudApoyoInput,
  DevolucionRecursoInput,
  EstadoAsignacionTemporal,
  EstadoSolicitudApoyo,
  ListarSolicitudesApoyoQuery,
  UrgenciaSolicitudApoyo,
} from "./solicitud-apoyo.schema";

type DbExecutor = Kysely<Database> | Transaction<Database>;

export interface AsignacionTemporalDTO {
  id: string;
  solicitudApoyoId: string;
  recursoId: string;
  recursoNombre: string;
  recursoClase: string | null;
  recursoTipo: string | null;
  esIndividual: boolean;
  esConsumible: boolean;
  incidenteId: string;
  cuadranteOrigenId: string | null;
  cuadranteOrigenNombre: string;
  cuadranteDestinoId: string;
  cuadranteDestinoNombre: string;
  cantidadAsignada: number;
  cantidadEnCuadrilla: number;
  cantidadConsumida: number;
  cantidadDevuelta: number;
  saldoPendiente: number;
  cuadrillaId: string | null;
  cuadrillaNombre: string | null;
  misionId: string | null;
  estado: EstadoAsignacionTemporal;
  asignadoPorId: string;
  asignadoPorNombre: string | null;
  asignadoEn: string;
  fechaEstimadaRetorno: string | null;
  devueltoEn: string | null;
  observacionRetorno: string | null;
}

export interface SolicitudApoyoDTO {
  id: string;
  codigo: string;
  incidenteId: string;
  incidenteCodigo: string;
  incidenteEstado: string;
  incidenteTipoAfectacion: string;
  incidenteDireccion: string;
  cuadranteSolicitanteId: string;
  cuadranteSolicitanteNombre: string;
  solicitadoPorId: string;
  solicitadoPorNombre: string;
  claseRecurso: string;
  tipoRecurso: string;
  cantidadSolicitada: number;
  urgencia: UrgenciaSolicitudApoyo;
  duracionEstimadaHoras: number | null;
  justificacion: string | null;
  estado: EstadoSolicitudApoyo;
  resueltoPorId: string | null;
  resueltoPorNombre: string | null;
  resueltoEn: string | null;
  motivoRechazo: string | null;
  cerradoPorId: string | null;
  cerradoEn: string | null;
  motivoCierre: string | null;
  creadoEn: string;
  actualizadoEn: string;
  asignaciones: AsignacionTemporalDTO[];
}

export interface RecursoCandidatoDTO {
  id: string;
  nombre: string;
  clase: string | null;
  tipoRecurso: string | null;
  esIndividual: boolean;
  esConsumible: boolean;
  estado: string;
  cantidadInventario: number;
  cantidadEnUso: number;
  cantidadDisponible: number;
  distanciaKm: number | null;
  coincidencia: "EXACTA" | "CLASE" | "COMPATIBLE";
}

export interface CuadranteCandidatoDTO {
  cuadranteId: string | null;
  cuadranteNombre: string;
  esBodegaCentral: boolean;
  incidentesActivos: number;
  incidentesCriticos: number;
  misionesActivas: number;
  cuadrillasEnMision: number;
  cuadrillasTotales: number;
  nivelCarga: "BAJA" | "MEDIA" | "ALTA";
  distanciaPromedioKm: number | null;
  recursos: RecursoCandidatoDTO[];
}

export interface ResultadoDevolucionTemporales {
  asignacionesActualizadas: Array<{
    id: string;
    solicitudApoyoId: string;
    recursoId: string;
    recursoNombre: string;
    cuadranteOrigenId: string | null;
    cuadranteDestinoId: string;
    esConsumible: boolean;
    cantidadDevuelta: number;
    cantidadConsumidaTotal: number;
    estado: EstadoAsignacionTemporal;
  }>;
  recursosModificados: Array<{
    id: string;
    nombre: string;
    estado: EstadoRecurso;
    cantidadInventario: number;
    cantidadEnUso: number;
    cantidadDisponible: number;
    cuadranteId: string | null;
  }>;
  solicitudesCerradasIds: string[];
  cuadranteIdsAfectados: string[];
  notificaciones: NotificacionOperativaItem[];
}

const PESO_URGENCIA_SQL = sql`
  CASE sar.urgencia
    WHEN 'CRITICA' THEN 1
    WHEN 'ALTA' THEN 2
    WHEN 'MEDIA' THEN 3
    ELSE 4
  END
`;

const aIso = (v: Date | string | null | undefined): string | null => {
  if (!v) return null;
  return typeof v === "string" ? new Date(v).toISOString() : v.toISOString();
};

export async function obtenerCatalogoClaseTipoRepo(): Promise<
  Array<{ clase: string; tipos: Array<{ tipoRecurso: string; esIndividual: boolean; esConsumible: boolean }> }>
> {
  const filas = await sql<{
    clase: string;
    tipo_recurso: string;
    es_individual: boolean;
  }>`
    SELECT DISTINCT
      COALESCE(NULLIF(trim(clase), ''), 'Sin clasificar') AS clase,
      COALESCE(NULLIF(trim(tipo_recurso), ''), nombre) AS tipo_recurso,
      es_individual
    FROM recurso
    WHERE eliminado_en IS NULL
    ORDER BY clase ASC, tipo_recurso ASC
  `.execute(db);

  const mapa = new Map<
    string,
    Array<{ tipoRecurso: string; esIndividual: boolean; esConsumible: boolean }>
  >();

  for (const row of filas.rows) {
    const lista = mapa.get(row.clase) ?? [];
    if (!lista.some((item) => item.tipoRecurso.toLowerCase() === row.tipo_recurso.toLowerCase())) {
      lista.push({
        tipoRecurso: row.tipo_recurso,
        esIndividual: Boolean(row.es_individual),
        esConsumible: !row.es_individual,
      });
    }
    mapa.set(row.clase, lista);
  }

  return Array.from(mapa.entries()).map(([clase, tipos]) => ({ clase, tipos }));
}

async function cargarAsignacionesPorSolicitudes(
  executor: DbExecutor,
  solicitudIds: string[]
): Promise<Map<string, AsignacionTemporalDTO[]>> {
  const mapa = new Map<string, AsignacionTemporalDTO[]>();
  if (solicitudIds.length === 0) return mapa;

  const rows = await executor
    .selectFrom("asignacion_temporal_recurso as atr")
    .innerJoin("recurso as r", "r.id", "atr.recurso_id")
    .leftJoin("cuadrante as co", "co.id", "atr.cuadrante_origen_id")
    .innerJoin("cuadrante as cd", "cd.id", "atr.cuadrante_destino_id")
    .leftJoin("cuadrilla as cu", "cu.id", "atr.cuadrilla_id")
    .leftJoin("usuario as ua", "ua.id", "atr.asignado_por_id")
    .select([
      "atr.id",
      "atr.solicitud_apoyo_id",
      "atr.recurso_id",
      "r.nombre as recurso_nombre",
      "r.clase as recurso_clase",
      "r.tipo_recurso as recurso_tipo",
      "r.es_individual as recurso_es_individual",
      "atr.es_consumible",
      "atr.incidente_id",
      "atr.cuadrante_origen_id",
      "co.nombre as cuadrante_origen_nombre",
      "atr.cuadrante_destino_id",
      "cd.nombre as cuadrante_destino_nombre",
      "atr.cantidad_asignada",
      "atr.cantidad_en_cuadrilla",
      "atr.cantidad_consumida",
      "atr.cantidad_devuelta",
      "atr.cuadrilla_id",
      "cu.nombre as cuadrilla_nombre",
      "atr.mision_id",
      "atr.estado",
      "atr.asignado_por_id",
      "ua.nombre as asignado_por_nombre",
      "atr.asignado_en",
      "atr.fecha_estimada_retorno",
      "atr.devuelto_en",
      "atr.observacion_retorno",
    ])
    .where("atr.solicitud_apoyo_id", "in", solicitudIds)
    .orderBy("atr.asignado_en", "asc")
    .execute();

  for (const r of rows) {
    const cantidadAsignada = Number(r.cantidad_asignada);
    const cantidadConsumida = Number(r.cantidad_consumida);
    const cantidadDevuelta = Number(r.cantidad_devuelta);
    const dto: AsignacionTemporalDTO = {
      id: r.id,
      solicitudApoyoId: r.solicitud_apoyo_id,
      recursoId: r.recurso_id,
      recursoNombre: r.recurso_nombre,
      recursoClase: r.recurso_clase ?? null,
      recursoTipo: r.recurso_tipo ?? null,
      esIndividual: Boolean(r.recurso_es_individual),
      esConsumible: Boolean(r.es_consumible),
      incidenteId: r.incidente_id,
      cuadranteOrigenId: r.cuadrante_origen_id ?? null,
      cuadranteOrigenNombre: r.cuadrante_origen_nombre ?? "Bodega Central",
      cuadranteDestinoId: r.cuadrante_destino_id,
      cuadranteDestinoNombre: r.cuadrante_destino_nombre,
      cantidadAsignada,
      cantidadEnCuadrilla: Number(r.cantidad_en_cuadrilla),
      cantidadConsumida,
      cantidadDevuelta,
      saldoPendiente: Math.max(0, cantidadAsignada - cantidadConsumida - cantidadDevuelta),
      cuadrillaId: r.cuadrilla_id ?? null,
      cuadrillaNombre: r.cuadrilla_nombre ?? null,
      misionId: r.mision_id ?? null,
      estado: r.estado as EstadoAsignacionTemporal,
      asignadoPorId: r.asignado_por_id,
      asignadoPorNombre: r.asignado_por_nombre ?? null,
      asignadoEn: aIso(r.asignado_en) ?? new Date().toISOString(),
      fechaEstimadaRetorno: aIso(r.fecha_estimada_retorno),
      devueltoEn: aIso(r.devuelto_en),
      observacionRetorno: r.observacion_retorno ?? null,
    };

    const lista = mapa.get(r.solicitud_apoyo_id) ?? [];
    lista.push(dto);
    mapa.set(r.solicitud_apoyo_id, lista);
  }

  return mapa;
}

export async function obtenerSolicitudApoyoPorIdRepo(
  solicitudId: string,
  executor: DbExecutor = db
): Promise<SolicitudApoyoDTO | null> {
  const row = await executor
    .selectFrom("solicitud_apoyo_recurso as sar")
    .innerJoin("incidente as i", "i.id", "sar.incidente_id")
    .innerJoin("cuadrante as cs", "cs.id", "sar.cuadrante_solicitante_id")
    .innerJoin("usuario as us", "us.id", "sar.solicitado_por_id")
    .leftJoin("usuario as ur", "ur.id", "sar.resuelto_por_id")
    .select([
      "sar.id",
      "sar.codigo",
      "sar.incidente_id",
      "i.codigo as incidente_codigo",
      "i.estado as incidente_estado",
      "i.tipo_afectacion as incidente_tipo_afectacion",
      "i.direccion_texto as incidente_direccion",
      "sar.cuadrante_solicitante_id",
      "cs.nombre as cuadrante_solicitante_nombre",
      "sar.solicitado_por_id",
      "us.nombre as solicitado_por_nombre",
      "sar.clase_recurso",
      "sar.tipo_recurso",
      "sar.cantidad_solicitada",
      "sar.urgencia",
      "sar.duracion_estimada_horas",
      "sar.justificacion",
      "sar.estado",
      "sar.resuelto_por_id",
      "ur.nombre as resuelto_por_nombre",
      "sar.resuelto_en",
      "sar.motivo_rechazo",
      "sar.cerrado_por_id",
      "sar.cerrado_en",
      "sar.motivo_cierre",
      "sar.creado_en",
      "sar.actualizado_en",
    ])
    .where("sar.id", "=", solicitudId)
    .executeTakeFirst();

  if (!row) return null;

  const asignacionesMap = await cargarAsignacionesPorSolicitudes(executor, [row.id]);
  return {
    id: row.id,
    codigo: row.codigo,
    incidenteId: row.incidente_id,
    incidenteCodigo: row.incidente_codigo,
    incidenteEstado: row.incidente_estado,
    incidenteTipoAfectacion: row.incidente_tipo_afectacion,
    incidenteDireccion: row.incidente_direccion,
    cuadranteSolicitanteId: row.cuadrante_solicitante_id,
    cuadranteSolicitanteNombre: row.cuadrante_solicitante_nombre,
    solicitadoPorId: row.solicitado_por_id,
    solicitadoPorNombre: row.solicitado_por_nombre,
    claseRecurso: row.clase_recurso,
    tipoRecurso: row.tipo_recurso,
    cantidadSolicitada: Number(row.cantidad_solicitada),
    urgencia: row.urgencia as UrgenciaSolicitudApoyo,
    duracionEstimadaHoras:
      row.duracion_estimada_horas !== null && row.duracion_estimada_horas !== undefined
        ? Number(row.duracion_estimada_horas)
        : null,
    justificacion: row.justificacion ?? null,
    estado: row.estado as EstadoSolicitudApoyo,
    resueltoPorId: row.resuelto_por_id ?? null,
    resueltoPorNombre: row.resuelto_por_nombre ?? null,
    resueltoEn: aIso(row.resuelto_en),
    motivoRechazo: row.motivo_rechazo ?? null,
    cerradoPorId: row.cerrado_por_id ?? null,
    cerradoEn: aIso(row.cerrado_en),
    motivoCierre: row.motivo_cierre ?? null,
    creadoEn: aIso(row.creado_en) ?? new Date().toISOString(),
    actualizadoEn: aIso(row.actualizado_en) ?? new Date().toISOString(),
    asignaciones: asignacionesMap.get(row.id) ?? [],
  };
}

export async function listarSolicitudesApoyoRepo(
  filtros: ListarSolicitudesApoyoQuery,
  cuadranteRestringidoId?: string
): Promise<{ data: SolicitudApoyoDTO[]; total: number }> {
  const aplicarFiltros = <T>(q: T): T => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let qb = q as any;

    if (cuadranteRestringidoId) {
      if (filtros.rolCuadrante === "SOLICITANTE") {
        qb = qb.where("sar.cuadrante_solicitante_id", "=", cuadranteRestringidoId);
      } else if (filtros.rolCuadrante === "CEDENTE") {
        qb = qb.where(
          sql<boolean>`EXISTS (
            SELECT 1 FROM asignacion_temporal_recurso atr_f
            WHERE atr_f.solicitud_apoyo_id = sar.id
              AND atr_f.cuadrante_origen_id = ${cuadranteRestringidoId}
          )`
        );
      } else {
        qb = qb.where(
          sql<boolean>`(
            sar.cuadrante_solicitante_id = ${cuadranteRestringidoId}
            OR EXISTS (
              SELECT 1 FROM asignacion_temporal_recurso atr_f
              WHERE atr_f.solicitud_apoyo_id = sar.id
                AND atr_f.cuadrante_origen_id = ${cuadranteRestringidoId}
            )
          )`
        );
      }
    } else {
      if (filtros.cuadranteSolicitanteId) {
        qb = qb.where("sar.cuadrante_solicitante_id", "=", filtros.cuadranteSolicitanteId);
      }
      if (filtros.cuadranteOrigenId) {
        qb = qb.where(
          sql<boolean>`EXISTS (
            SELECT 1 FROM asignacion_temporal_recurso atr_o
            WHERE atr_o.solicitud_apoyo_id = sar.id
              AND atr_o.cuadrante_origen_id = ${filtros.cuadranteOrigenId}
          )`
        );
      }
    }

    if (filtros.estado) {
      qb = qb.where("sar.estado", "=", filtros.estado);
    }
    if (filtros.urgencia) {
      qb = qb.where("sar.urgencia", "=", filtros.urgencia);
    }
    if (filtros.incidenteId) {
      qb = qb.where("sar.incidente_id", "=", filtros.incidenteId);
    }
    if (filtros.busqueda && filtros.busqueda.trim() !== "") {
      const patron = `%${filtros.busqueda.trim().replace(/[%_\\]/g, "\\$&")}%`;
      qb = qb.where(
        sql<boolean>`(
          sar.codigo ILIKE ${patron}
          OR sar.clase_recurso ILIKE ${patron}
          OR sar.tipo_recurso ILIKE ${patron}
          OR i.codigo ILIKE ${patron}
        )`
      );
    }

    return qb as T;
  };

  const countQuery = aplicarFiltros(
    db
      .selectFrom("solicitud_apoyo_recurso as sar")
      .innerJoin("incidente as i", "i.id", "sar.incidente_id")
  );
  const countRow = await countQuery
    .select((eb) => eb.fn.count<number>("sar.id").as("total"))
    .executeTakeFirst();
  const total = Number(countRow?.total ?? 0);

  if (total === 0) {
    return { data: [], total: 0 };
  }

  const offset = (filtros.page - 1) * filtros.limit;
  const rowsQuery = aplicarFiltros(
    db
      .selectFrom("solicitud_apoyo_recurso as sar")
      .innerJoin("incidente as i", "i.id", "sar.incidente_id")
      .innerJoin("cuadrante as cs", "cs.id", "sar.cuadrante_solicitante_id")
      .innerJoin("usuario as us", "us.id", "sar.solicitado_por_id")
      .leftJoin("usuario as ur", "ur.id", "sar.resuelto_por_id")
  );

  const rows = await rowsQuery
    .select([
      "sar.id",
      "sar.codigo",
      "sar.incidente_id",
      "i.codigo as incidente_codigo",
      "i.estado as incidente_estado",
      "i.tipo_afectacion as incidente_tipo_afectacion",
      "i.direccion_texto as incidente_direccion",
      "sar.cuadrante_solicitante_id",
      "cs.nombre as cuadrante_solicitante_nombre",
      "sar.solicitado_por_id",
      "us.nombre as solicitado_por_nombre",
      "sar.clase_recurso",
      "sar.tipo_recurso",
      "sar.cantidad_solicitada",
      "sar.urgencia",
      "sar.duracion_estimada_horas",
      "sar.justificacion",
      "sar.estado",
      "sar.resuelto_por_id",
      "ur.nombre as resuelto_por_nombre",
      "sar.resuelto_en",
      "sar.motivo_rechazo",
      "sar.cerrado_por_id",
      "sar.cerrado_en",
      "sar.motivo_cierre",
      "sar.creado_en",
      "sar.actualizado_en",
    ])
    .orderBy(
      sql`CASE sar.estado WHEN 'PENDIENTE' THEN 1 WHEN 'APROBADA' THEN 2 ELSE 3 END`,
      "asc"
    )
    .orderBy(PESO_URGENCIA_SQL, "asc")
    .orderBy("sar.creado_en", "desc")
    .limit(filtros.limit)
    .offset(offset)
    .execute();

  const asignacionesMap = await cargarAsignacionesPorSolicitudes(
    db,
    rows.map((r) => r.id)
  );

  const data: SolicitudApoyoDTO[] = rows.map((row) => ({
    id: row.id,
    codigo: row.codigo,
    incidenteId: row.incidente_id,
    incidenteCodigo: row.incidente_codigo,
    incidenteEstado: row.incidente_estado,
    incidenteTipoAfectacion: row.incidente_tipo_afectacion,
    incidenteDireccion: row.incidente_direccion,
    cuadranteSolicitanteId: row.cuadrante_solicitante_id,
    cuadranteSolicitanteNombre: row.cuadrante_solicitante_nombre,
    solicitadoPorId: row.solicitado_por_id,
    solicitadoPorNombre: row.solicitado_por_nombre,
    claseRecurso: row.clase_recurso,
    tipoRecurso: row.tipo_recurso,
    cantidadSolicitada: Number(row.cantidad_solicitada),
    urgencia: row.urgencia as UrgenciaSolicitudApoyo,
    duracionEstimadaHoras:
      row.duracion_estimada_horas !== null && row.duracion_estimada_horas !== undefined
        ? Number(row.duracion_estimada_horas)
        : null,
    justificacion: row.justificacion ?? null,
    estado: row.estado as EstadoSolicitudApoyo,
    resueltoPorId: row.resuelto_por_id ?? null,
    resueltoPorNombre: row.resuelto_por_nombre ?? null,
    resueltoEn: aIso(row.resuelto_en),
    motivoRechazo: row.motivo_rechazo ?? null,
    cerradoPorId: row.cerrado_por_id ?? null,
    cerradoEn: aIso(row.cerrado_en),
    motivoCierre: row.motivo_cierre ?? null,
    creadoEn: aIso(row.creado_en) ?? new Date().toISOString(),
    actualizadoEn: aIso(row.actualizado_en) ?? new Date().toISOString(),
    asignaciones: asignacionesMap.get(row.id) ?? [],
  }));

  return { data, total };
}

export async function crearSolicitudApoyoRepo(
  input: CrearSolicitudApoyoInput,
  actorId: string,
  cuadranteRestringidoId?: string
): Promise<{
  solicitud: SolicitudApoyoDTO;
  notificaciones: NotificacionOperativaItem[];
}> {
  return db.transaction().execute(async (trx) => {
    const incidente = await trx
      .selectFrom("incidente")
      .innerJoin("cuadrante", "cuadrante.id", "incidente.cuadrante_id")
      .select([
        "incidente.id",
        "incidente.codigo",
        "incidente.estado",
        "incidente.cuadrante_id",
        "cuadrante.nombre as cuadrante_nombre",
      ])
      .where("incidente.id", "=", input.incidenteId)
      .executeTakeFirst();

    if (!incidente) {
      throw new NotFoundError("El incidente especificado no existe.");
    }

    if (!incidente.cuadrante_id) {
      throw new ConflictError(
        "El incidente aún no está derivado a un cuadrante territorial."
      );
    }

    if (cuadranteRestringidoId && incidente.cuadrante_id !== cuadranteRestringidoId) {
      throw new ConflictError(
        "Solo puede generar solicitudes de apoyo para incidentes de su cuadrante."
      );
    }

    const estadoNorm = incidente.estado.toUpperCase();
    if (!["DERIVADO_CUADRANTE", "VERIFICANDO", "EN_ATENCION"].includes(estadoNorm)) {
      throw new ConflictError(
        `No se pueden solicitar apoyos para un incidente en estado '${incidente.estado}'. Solo aplica para incidentes derivados o en atención.`
      );
    }

    await sql`SELECT pg_advisory_xact_lock(hashtext('solicitud_apoyo_codigo_seq'))`.execute(trx);
    const year = new Date().getFullYear();
    const prefijo = `SAP-${year}-`;
    const ultima = await trx
      .selectFrom("solicitud_apoyo_recurso")
      .select("codigo")
      .where("codigo", "like", `${prefijo}%`)
      .orderBy("codigo", "desc")
      .limit(1)
      .executeTakeFirst();

    let correlativo = 1;
    if (ultima?.codigo) {
      const partes = ultima.codigo.split("-");
      const num = parseInt(partes[2] || "0", 10);
      if (!isNaN(num) && num >= 1) correlativo = num + 1;
    }
    const codigo = `${prefijo}${String(correlativo).padStart(4, "0")}`;

    const insertada = await trx
      .insertInto("solicitud_apoyo_recurso")
      .values({
        codigo,
        incidente_id: incidente.id,
        cuadrante_solicitante_id: incidente.cuadrante_id,
        solicitado_por_id: actorId,
        clase_recurso: input.claseRecurso,
        tipo_recurso: input.tipoRecurso,
        cantidad_solicitada: input.cantidadSolicitada,
        urgencia: input.urgencia,
        duracion_estimada_horas: input.duracionEstimadaHoras ?? null,
        justificacion: input.justificacion?.trim() || null,
        estado: "PENDIENTE",
        resuelto_por_id: null,
        resuelto_en: null,
        motivo_rechazo: null,
        cerrado_por_id: null,
        cerrado_en: null,
        motivo_cierre: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const notificaciones = await crearNotificacionesPorPermisoGlobalTx(trx, {
      permisoCodigo: PERMISO_SOLICITUDES_APOYO_GESTIONAR,
      cuadranteId: incidente.cuadrante_id,
      tipo: "SOLICITUD_APOYO_CREADA",
      titulo: `Nueva solicitud de apoyo (${codigo})`,
      mensaje: `${incidente.cuadrante_nombre} solicitó ${input.cantidadSolicitada} × ${input.tipoRecurso} (${input.claseRecurso}) para ${incidente.codigo}.`,
      entidadTipo: "solicitud_apoyo",
      entidadId: insertada.id,
      metadatos: {
        codigo,
        incidenteId: incidente.id,
        incidenteCodigo: incidente.codigo,
        cuadranteSolicitanteId: incidente.cuadrante_id,
        urgencia: input.urgencia,
      },
      excluirUsuarioId: actorId,
    });

    const solicitud = await obtenerSolicitudApoyoPorIdRepo(insertada.id, trx);
    if (!solicitud) {
      throw new Error("No se pudo recuperar la solicitud de apoyo recién creada.");
    }

    return { solicitud, notificaciones };
  });
}

export async function obtenerCandidatosSolicitudRepo(
  solicitudId: string
): Promise<{
  solicitud: SolicitudApoyoDTO;
  cuadrantes: CuadranteCandidatoDTO[];
}> {
  const solicitud = await obtenerSolicitudApoyoPorIdRepo(solicitudId);
  if (!solicitud) {
    throw new NotFoundError("Solicitud de apoyo no encontrada.");
  }

  const cargaRows = await sql<{
    cuadrante_id: string;
    cuadrante_nombre: string;
    incidentes_activos: number;
    incidentes_criticos: number;
    misiones_activas: number;
    cuadrillas_en_mision: number;
    cuadrillas_totales: number;
  }>`
    SELECT
      c.id AS cuadrante_id,
      c.nombre AS cuadrante_nombre,
      COALESCE((
        SELECT COUNT(*)::int FROM incidente i
        WHERE i.cuadrante_id = c.id
          AND upper(i.estado) IN ('DERIVADO_CUADRANTE', 'VERIFICANDO', 'EN_ATENCION')
      ), 0) AS incidentes_activos,
      COALESCE((
        SELECT COUNT(*)::int FROM incidente i
        WHERE i.cuadrante_id = c.id
          AND upper(i.estado) IN ('DERIVADO_CUADRANTE', 'VERIFICANDO', 'EN_ATENCION')
          AND upper(i.prioridad) = 'CRITICA'
      ), 0) AS incidentes_criticos,
      COALESCE((
        SELECT COUNT(*)::int FROM mision m
        LEFT JOIN incidente i ON i.id = m.incidente_id
        WHERE i.cuadrante_id = c.id
          AND m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
      ), 0) AS misiones_activas,
      COALESCE((
        SELECT COUNT(*)::int FROM cuadrilla cu
        WHERE cu.cuadrante_id = c.id
          AND cu.activo = true AND cu.eliminado_en IS NULL
          AND cu.estado = 'EN_MISION'
      ), 0) AS cuadrillas_en_mision,
      COALESCE((
        SELECT COUNT(*)::int FROM cuadrilla cu
        WHERE cu.cuadrante_id = c.id
          AND cu.activo = true AND cu.eliminado_en IS NULL
      ), 0) AS cuadrillas_totales
    FROM cuadrante c
    WHERE c.activo = true
      AND c.id <> ${solicitud.cuadranteSolicitanteId}
    ORDER BY c.nombre ASC
  `.execute(db);

  const recursosRows = await sql<{
    id: string;
    nombre: string;
    clase: string | null;
    tipo_recurso: string | null;
    es_individual: boolean;
    estado: string;
    cantidad_inventario: number;
    cantidad_en_uso: number;
    cuadrante_id: string | null;
    cuadrante_nombre: string | null;
    distancia_km: number | null;
  }>`
    SELECT
      r.id,
      r.nombre,
      r.clase,
      r.tipo_recurso,
      r.es_individual,
      r.estado,
      r.cantidad_inventario,
      r.cantidad_en_uso,
      r.cuadrante_id,
      c.nombre AS cuadrante_nombre,
      CASE
        WHEN r.ubicacion IS NOT NULL AND inc.ubicacion IS NOT NULL
        THEN ROUND((ST_DistanceSphere(r.ubicacion, inc.ubicacion) / 1000.0)::numeric, 2)::float8
        ELSE NULL
      END AS distancia_km
    FROM recurso r
    LEFT JOIN cuadrante c ON c.id = r.cuadrante_id
    CROSS JOIN (
      SELECT ubicacion FROM incidente WHERE id = ${solicitud.incidenteId}
    ) inc
    WHERE r.eliminado_en IS NULL
      AND r.estado NOT IN ('EN_MANTENCION', 'NO_DISPONIBLE')
      AND (r.cantidad_inventario - r.cantidad_en_uso) > 0
      AND (r.cuadrante_id IS NULL OR r.cuadrante_id <> ${solicitud.cuadranteSolicitanteId})
    ORDER BY distancia_km ASC NULLS LAST, r.nombre ASC
  `.execute(db);

  const claseNorm = solicitud.claseRecurso.trim().toLowerCase();
  const tipoNorm = solicitud.tipoRecurso.trim().toLowerCase();

  const grupos = new Map<string, CuadranteCandidatoDTO>();

  for (const row of cargaRows.rows) {
    const incidentesActivos = Number(row.incidentes_activos);
    const incidentesCriticos = Number(row.incidentes_criticos);
    const nivelCarga: "BAJA" | "MEDIA" | "ALTA" =
      incidentesCriticos >= 2 || incidentesActivos >= 5
        ? "ALTA"
        : incidentesActivos >= 2
          ? "MEDIA"
          : "BAJA";

    grupos.set(row.cuadrante_id, {
      cuadranteId: row.cuadrante_id,
      cuadranteNombre: row.cuadrante_nombre,
      esBodegaCentral: false,
      incidentesActivos,
      incidentesCriticos,
      misionesActivas: Number(row.misiones_activas),
      cuadrillasEnMision: Number(row.cuadrillas_en_mision),
      cuadrillasTotales: Number(row.cuadrillas_totales),
      nivelCarga,
      distanciaPromedioKm: null,
      recursos: [],
    });
  }

  for (const r of recursosRows.rows) {
    const key = r.cuadrante_id ?? "__BODEGA_CENTRAL__";
    if (!grupos.has(key)) {
      grupos.set(key, {
        cuadranteId: null,
        cuadranteNombre: "Bodega Central Municipal",
        esBodegaCentral: true,
        incidentesActivos: 0,
        incidentesCriticos: 0,
        misionesActivas: 0,
        cuadrillasEnMision: 0,
        cuadrillasTotales: 0,
        nivelCarga: "BAJA",
        distanciaPromedioKm: null,
        recursos: [],
      });
    }

    const rClase = (r.clase ?? "").trim().toLowerCase();
    const rTipo = (r.tipo_recurso ?? r.nombre).trim().toLowerCase();
    const coincideClase = rClase === claseNorm || rClase.includes(claseNorm);
    const coincideTipo =
      rTipo === tipoNorm ||
      rTipo.includes(tipoNorm) ||
      r.nombre.toLowerCase().includes(tipoNorm);

    const coincidencia: "EXACTA" | "CLASE" | "COMPATIBLE" =
      coincideClase && coincideTipo
        ? "EXACTA"
        : coincideClase || coincideTipo
          ? "CLASE"
          : "COMPATIBLE";

    grupos.get(key)!.recursos.push({
      id: r.id,
      nombre: r.nombre,
      clase: r.clase ?? null,
      tipoRecurso: r.tipo_recurso ?? null,
      esIndividual: Boolean(r.es_individual),
      esConsumible: !r.es_individual,
      estado: r.estado,
      cantidadInventario: Number(r.cantidad_inventario),
      cantidadEnUso: Number(r.cantidad_en_uso),
      cantidadDisponible: Math.max(
        0,
        Number(r.cantidad_inventario) - Number(r.cantidad_en_uso)
      ),
      distanciaKm: r.distancia_km !== null ? Number(r.distancia_km) : null,
      coincidencia,
    });
  }

  const pesoCoincidencia = (c: "EXACTA" | "CLASE" | "COMPATIBLE") =>
    c === "EXACTA" ? 0 : c === "CLASE" ? 1 : 2;
  const pesoCarga = (c: "BAJA" | "MEDIA" | "ALTA") =>
    c === "BAJA" ? 0 : c === "MEDIA" ? 1 : 2;

  const cuadrantes = Array.from(grupos.values()).map((g) => {
    g.recursos.sort((a, b) => {
      const pc = pesoCoincidencia(a.coincidencia) - pesoCoincidencia(b.coincidencia);
      if (pc !== 0) return pc;
      const da = a.distanciaKm ?? 9999;
      const dbv = b.distanciaKm ?? 9999;
      return da - dbv;
    });
    const dists = g.recursos
      .map((rec) => rec.distanciaKm)
      .filter((d): d is number => d !== null);
    g.distanciaPromedioKm =
      dists.length > 0
        ? Math.round((dists.reduce((acc, v) => acc + v, 0) / dists.length) * 100) / 100
        : null;
    return g;
  });

  cuadrantes.sort((a, b) => {
    const bestA = a.recursos[0] ? pesoCoincidencia(a.recursos[0].coincidencia) : 3;
    const bestB = b.recursos[0] ? pesoCoincidencia(b.recursos[0].coincidencia) : 3;
    if (bestA !== bestB) return bestA - bestB;
    const lc = pesoCarga(a.nivelCarga) - pesoCarga(b.nivelCarga);
    if (lc !== 0) return lc;
    return (a.distanciaPromedioKm ?? 9999) - (b.distanciaPromedioKm ?? 9999);
  });

  return { solicitud, cuadrantes };
}

export async function aprobarSolicitudApoyoRepo(
  solicitudId: string,
  input: AprobarSolicitudApoyoInput,
  actorId: string
): Promise<{
  solicitud: SolicitudApoyoDTO;
  recursosModificados: Array<{
    id: string;
    nombre: string;
    estado: EstadoRecurso;
    cantidadInventario: number;
    cantidadEnUso: number;
    cantidadDisponible: number;
    cuadranteId: string | null;
  }>;
  cuadranteOrigenIds: string[];
  notificaciones: NotificacionOperativaItem[];
}> {
  return db.transaction().execute(async (trx) => {
    const solicitudRow = await trx
      .selectFrom("solicitud_apoyo_recurso")
      .innerJoin("incidente", "incidente.id", "solicitud_apoyo_recurso.incidente_id")
      .innerJoin("cuadrante as cs", "cs.id", "solicitud_apoyo_recurso.cuadrante_solicitante_id")
      .select([
        "solicitud_apoyo_recurso.id",
        "solicitud_apoyo_recurso.codigo",
        "solicitud_apoyo_recurso.estado",
        "solicitud_apoyo_recurso.incidente_id",
        "incidente.codigo as incidente_codigo",
        "incidente.estado as incidente_estado",
        "solicitud_apoyo_recurso.cuadrante_solicitante_id",
        "cs.nombre as cuadrante_solicitante_nombre",
        "solicitud_apoyo_recurso.duracion_estimada_horas",
      ])
      .where("solicitud_apoyo_recurso.id", "=", solicitudId)
      .forUpdate()
      .executeTakeFirst();

    if (!solicitudRow) {
      throw new NotFoundError("Solicitud de apoyo no encontrada.");
    }
    if (solicitudRow.estado !== "PENDIENTE") {
      throw new ConflictError(
        `La solicitud ya no está pendiente (estado actual: '${solicitudRow.estado}').`
      );
    }
    if (["RESUELTO", "NO_ABORDABLE"].includes(solicitudRow.incidente_estado.toUpperCase())) {
      throw new ConflictError(
        "El incidente asociado ya se encuentra cerrado; no es posible aprobar la solicitud."
      );
    }

    const vistos = new Set<string>();
    for (const item of input.asignaciones) {
      if (vistos.has(item.recursoId)) {
        throw new BadRequestError("No se permiten recursos duplicados en la aprobación.");
      }
      vistos.add(item.recursoId);
    }

    const itemsOrdenados = [...input.asignaciones].sort((a, b) =>
      a.recursoId.localeCompare(b.recursoId)
    );

    const ahora = new Date();
    const horas = solicitudRow.duracion_estimada_horas
      ? Number(solicitudRow.duracion_estimada_horas)
      : null;
    const fechaEstimadaRetorno =
      horas && horas > 0 ? new Date(ahora.getTime() + horas * 3600 * 1000) : null;

    const recursosModificados: Array<{
      id: string;
      nombre: string;
      estado: EstadoRecurso;
      cantidadInventario: number;
      cantidadEnUso: number;
      cantidadDisponible: number;
      cuadranteId: string | null;
    }> = [];
    const origenIdsSet = new Set<string>();
    const resumenOrigen = new Map<string, { nombre: string; items: string[] }>();

    for (const item of itemsOrdenados) {
      const recurso = await trx
        .selectFrom("recurso")
        .leftJoin("cuadrante", "cuadrante.id", "recurso.cuadrante_id")
        .select([
          "recurso.id",
          "recurso.nombre",
          "recurso.es_individual",
          "recurso.estado",
          "recurso.cantidad_inventario",
          "recurso.cantidad_en_uso",
          "recurso.cantidad_minima",
          "recurso.cuadrante_id",
          "cuadrante.nombre as cuadrante_nombre",
        ])
        .where("recurso.id", "=", item.recursoId)
        .where("recurso.eliminado_en", "is", null)
        .forUpdate("recurso")
        .executeTakeFirst();

      if (!recurso) {
        throw new NotFoundError(`Recurso '${item.recursoId}' no encontrado o eliminado.`);
      }
      if (recurso.cuadrante_id === solicitudRow.cuadrante_solicitante_id) {
        throw new BadRequestError(
          `El recurso '${recurso.nombre}' ya pertenece al cuadrante solicitante.`
        );
      }
      if (recurso.estado === "EN_MANTENCION" || recurso.estado === "NO_DISPONIBLE") {
        throw new ConflictError(
          `El recurso '${recurso.nombre}' no está operativo (estado: '${recurso.estado}').`
        );
      }
      if (recurso.es_individual && item.cantidad > 1) {
        throw new BadRequestError(
          `El activo individual '${recurso.nombre}' solo admite asignar 1 unidad por ítem.`
        );
      }

      const cantidadInventario = Number(recurso.cantidad_inventario);
      const cantidadEnUso = Number(recurso.cantidad_en_uso ?? 0);
      const cantidadMinima = Number(recurso.cantidad_minima ?? 0);
      const disponible = Math.max(0, cantidadInventario - cantidadEnUso);

      if (item.cantidad > disponible) {
        throw new ConflictError(
          `Stock insuficiente para '${recurso.nombre}' (solicitado: ${item.cantidad}, disponible: ${disponible}).`
        );
      }

      const nuevoEnUso = cantidadEnUso + item.cantidad;
      const nuevoEstado = calcularDisponibilidadOperativa(
        recurso.estado as EstadoRecurso,
        cantidadInventario,
        nuevoEnUso,
        cantidadMinima
      );

      await trx
        .updateTable("recurso")
        .set({
          cantidad_en_uso: nuevoEnUso,
          estado: nuevoEstado,
          actualizado_por_id: actorId,
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", recurso.id)
        .execute();

      await trx
        .insertInto("asignacion_temporal_recurso")
        .values({
          solicitud_apoyo_id: solicitudRow.id,
          recurso_id: recurso.id,
          incidente_id: solicitudRow.incidente_id,
          cuadrante_origen_id: recurso.cuadrante_id ?? null,
          cuadrante_destino_id: solicitudRow.cuadrante_solicitante_id,
          es_consumible: !recurso.es_individual,
          cantidad_asignada: item.cantidad,
          cantidad_en_cuadrilla: 0,
          cantidad_consumida: 0,
          cantidad_devuelta: 0,
          cuadrilla_id: null,
          mision_id: null,
          estado: "ACTIVA",
          asignado_por_id: actorId,
          asignado_en: ahora,
          fecha_estimada_retorno: fechaEstimadaRetorno,
          devuelto_en: null,
          devuelto_por_id: null,
          observacion_retorno: input.observacion ?? null,
        })
        .execute();

      recursosModificados.push({
        id: recurso.id,
        nombre: recurso.nombre,
        estado: nuevoEstado,
        cantidadInventario,
        cantidadEnUso: nuevoEnUso,
        cantidadDisponible: Math.max(0, cantidadInventario - nuevoEnUso),
        cuadranteId: recurso.cuadrante_id ?? null,
      });

      if (recurso.cuadrante_id) {
        origenIdsSet.add(recurso.cuadrante_id);
        const entry = resumenOrigen.get(recurso.cuadrante_id) ?? {
          nombre: recurso.cuadrante_nombre ?? "Cuadrante origen",
          items: [],
        };
        entry.items.push(`${item.cantidad} × ${recurso.nombre}`);
        resumenOrigen.set(recurso.cuadrante_id, entry);
      }
    }

    await trx
      .updateTable("solicitud_apoyo_recurso")
      .set({
        estado: "APROBADA",
        resuelto_por_id: actorId,
        resuelto_en: ahora,
        actualizado_en: ahora,
      })
      .where("id", "=", solicitudRow.id)
      .execute();

    const notificaciones: NotificacionOperativaItem[] = [];
    const detalleAsignados = recursosModificados
      .map((r) => {
        const cant = input.asignaciones.find((a) => a.recursoId === r.id)?.cantidad ?? 1;
        return `${cant} × ${r.nombre}`;
      })
      .join(", ");

    notificaciones.push(
      ...(await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
        cuadranteId: solicitudRow.cuadrante_solicitante_id,
        permisoCodigo: PERMISO_SOLICITUDES_APOYO_LEER,
        tipo: "SOLICITUD_APOYO_APROBADA",
        titulo: `Solicitud ${solicitudRow.codigo} aprobada`,
        mensaje: `Se asignó temporalmente para ${solicitudRow.incidente_codigo}: ${detalleAsignados}. Ya disponible para asignar a cuadrilla.`,
        entidadTipo: "solicitud_apoyo",
        entidadId: solicitudRow.id,
        metadatos: {
          solicitudId: solicitudRow.id,
          codigo: solicitudRow.codigo,
          incidenteId: solicitudRow.incidente_id,
          incidenteCodigo: solicitudRow.incidente_codigo,
        },
      }))
    );

    for (const [origenId, info] of resumenOrigen.entries()) {
      notificaciones.push(
        ...(await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
          cuadranteId: origenId,
          permisoCodigo: PERMISO_SOLICITUDES_APOYO_LEER,
          tipo: "RECURSO_ASIGNADO_TEMPORALMENTE_ORIGEN",
          titulo: `Recurso cedido temporalmente (${solicitudRow.codigo})`,
          mensaje: `${info.items.join(", ")} fue asignado temporalmente a ${solicitudRow.cuadrante_solicitante_nombre} para atender ${solicitudRow.incidente_codigo}.`,
          entidadTipo: "solicitud_apoyo",
          entidadId: solicitudRow.id,
          metadatos: {
            solicitudId: solicitudRow.id,
            codigo: solicitudRow.codigo,
            incidenteId: solicitudRow.incidente_id,
            cuadranteDestinoId: solicitudRow.cuadrante_solicitante_id,
          },
        }))
      );
    }

    const solicitud = await obtenerSolicitudApoyoPorIdRepo(solicitudRow.id, trx);
    if (!solicitud) {
      throw new Error("No se pudo recuperar la solicitud de apoyo aprobada.");
    }

    return {
      solicitud,
      recursosModificados,
      cuadranteOrigenIds: Array.from(origenIdsSet),
      notificaciones,
    };
  });
}

export async function rechazarSolicitudApoyoRepo(
  solicitudId: string,
  input: { motivoRechazo: string },
  actorId: string
): Promise<{
  solicitud: SolicitudApoyoDTO;
  notificaciones: NotificacionOperativaItem[];
}> {
  return db.transaction().execute(async (trx) => {
    const row = await trx
      .selectFrom("solicitud_apoyo_recurso")
      .innerJoin("incidente", "incidente.id", "solicitud_apoyo_recurso.incidente_id")
      .select([
        "solicitud_apoyo_recurso.id",
        "solicitud_apoyo_recurso.codigo",
        "solicitud_apoyo_recurso.estado",
        "solicitud_apoyo_recurso.incidente_id",
        "incidente.codigo as incidente_codigo",
        "solicitud_apoyo_recurso.cuadrante_solicitante_id",
      ])
      .where("solicitud_apoyo_recurso.id", "=", solicitudId)
      .forUpdate()
      .executeTakeFirst();

    if (!row) {
      throw new NotFoundError("Solicitud de apoyo no encontrada.");
    }
    if (row.estado !== "PENDIENTE") {
      throw new ConflictError(
        `Solo se pueden rechazar solicitudes en estado PENDIENTE (actual: '${row.estado}').`
      );
    }

    const ahora = new Date();
    await trx
      .updateTable("solicitud_apoyo_recurso")
      .set({
        estado: "RECHAZADA",
        motivo_rechazo: input.motivoRechazo.trim(),
        resuelto_por_id: actorId,
        resuelto_en: ahora,
        actualizado_en: ahora,
      })
      .where("id", "=", row.id)
      .execute();

    const notificaciones = await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
      cuadranteId: row.cuadrante_solicitante_id,
      permisoCodigo: PERMISO_SOLICITUDES_APOYO_LEER,
      tipo: "SOLICITUD_APOYO_RECHAZADA",
      titulo: `Solicitud ${row.codigo} rechazada`,
      mensaje: `Rechazada para ${row.incidente_codigo}. Motivo: ${input.motivoRechazo.trim()}`,
      entidadTipo: "solicitud_apoyo",
      entidadId: row.id,
      metadatos: {
        solicitudId: row.id,
        codigo: row.codigo,
        motivoRechazo: input.motivoRechazo.trim(),
      },
    });

    const solicitud = await obtenerSolicitudApoyoPorIdRepo(row.id, trx);
    if (!solicitud) {
      throw new Error("No se pudo recuperar la solicitud rechazada.");
    }

    return { solicitud, notificaciones };
  });
}

/**
 * Liquida y retorna al cuadrante base todas las asignaciones temporales activas
 * de una solicitud o de un incidente completo (para uso dentro de una transacción).
 *
 * - Para recursos retornables (`es_consumible = false`): siempre retorna el 100% a `DISPONIBLE`.
 * - Para insumos consumibles (`es_consumible = true`): permite informar `cantidadNoUtilizada`,
 *   descontando el consumo adicional de `recurso.cantidad_inventario` y devolviendo el sobrante.
 */
export async function devolverAsignacionesTemporalesTx(
  trx: Transaction<Database>,
  params: {
    solicitudApoyoId?: string;
    incidenteId?: string;
    motivoCierre: string;
    usuarioId: string | null;
    forzar?: boolean;
    observacion?: string | null;
    devoluciones?: DevolucionRecursoInput[];
  }
): Promise<ResultadoDevolucionTemporales> {
  if (!params.solicitudApoyoId && !params.incidenteId) {
    return {
      asignacionesActualizadas: [],
      recursosModificados: [],
      solicitudesCerradasIds: [],
      cuadranteIdsAfectados: [],
      notificaciones: [],
    };
  }

  let queryAsig = trx
    .selectFrom("asignacion_temporal_recurso as atr")
    .innerJoin("solicitud_apoyo_recurso as sar", "sar.id", "atr.solicitud_apoyo_id")
    .innerJoin("incidente as i", "i.id", "atr.incidente_id")
    .leftJoin("cuadrante as co", "co.id", "atr.cuadrante_origen_id")
    .innerJoin("cuadrante as cd", "cd.id", "atr.cuadrante_destino_id")
    .select([
      "atr.id",
      "atr.solicitud_apoyo_id",
      "sar.codigo as solicitud_codigo",
      "atr.recurso_id",
      "atr.incidente_id",
      "i.codigo as incidente_codigo",
      "atr.cuadrante_origen_id",
      "co.nombre as cuadrante_origen_nombre",
      "atr.cuadrante_destino_id",
      "cd.nombre as cuadrante_destino_nombre",
      "atr.es_consumible",
      "atr.cantidad_asignada",
      "atr.cantidad_en_cuadrilla",
      "atr.cantidad_consumida",
      "atr.cuadrilla_id",
      "atr.estado",
    ])
    .where("atr.estado", "in", ["ACTIVA", "EN_CUADRILLA"]);

  if (params.solicitudApoyoId) {
    queryAsig = queryAsig.where("atr.solicitud_apoyo_id", "=", params.solicitudApoyoId);
  } else if (params.incidenteId) {
    queryAsig = queryAsig.where("atr.incidente_id", "=", params.incidenteId);
  }

  const asignaciones = await queryAsig
    .orderBy("atr.recurso_id", "asc")
    .forUpdate("atr")
    .execute();

  const devolucionesMap = new Map<string, DevolucionRecursoInput>();
  for (const d of params.devoluciones ?? []) {
    devolucionesMap.set(d.asignacionTemporalId, d);
  }

  const ahora = new Date();
  const asignacionesActualizadas: ResultadoDevolucionTemporales["asignacionesActualizadas"] = [];
  const recursosModificados: ResultadoDevolucionTemporales["recursosModificados"] = [];
  const cuadranteIdsSet = new Set<string>();
  const solicitudesConAsig = new Set<string>();
  const notificaciones: NotificacionOperativaItem[] = [];

  for (const asig of asignaciones) {
    solicitudesConAsig.add(asig.solicitud_apoyo_id);
    cuadranteIdsSet.add(asig.cuadrante_destino_id);
    if (asig.cuadrante_origen_id) cuadranteIdsSet.add(asig.cuadrante_origen_id);

    // Protección operativa en cierre manual: impedir quitar equipo retornable a cuadrilla en misión activa
    if (!params.forzar && !asig.es_consumible && asig.cuadrilla_id) {
      const misionActiva = await trx
        .selectFrom("mision")
        .select(["id", "codigo"])
        .where("incidente_id", "=", asig.incidente_id)
        .where("cuadrilla_id", "=", asig.cuadrilla_id)
        .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
        .executeTakeFirst();

      if (misionActiva) {
        throw new ConflictError(
          `El recurso retornable se encuentra asignado a una misión activa de cuadrilla (${misionActiva.codigo}). Cierre primero la misión para liberarlo.`
        );
      }
    }

    // Desvincular de cualquier cuadrilla
    await trx
      .updateTable("cuadrilla_recurso")
      .set({
        activo: false,
        desvinculado_en: ahora,
      })
      .where("asignacion_temporal_id", "=", asig.id)
      .where("activo", "=", true)
      .execute();

    // Bloquear fila de recurso para actualización contable exacta
    const recurso = await trx
      .selectFrom("recurso")
      .select([
        "id",
        "nombre",
        "es_individual",
        "estado",
        "cantidad_inventario",
        "cantidad_en_uso",
        "cantidad_minima",
        "cuadrante_id",
      ])
      .where("id", "=", asig.recurso_id)
      .forUpdate()
      .executeTakeFirst();

    if (!recurso) continue;

    const cantidadAsignada = Number(asig.cantidad_asignada);
    const cantidadConsumidaPrevia = Number(asig.cantidad_consumida);
    const saldoRestante = Math.max(0, cantidadAsignada - cantidadConsumidaPrevia);
    const cantidadInventario = Number(recurso.cantidad_inventario);
    const cantidadEnUso = Number(recurso.cantidad_en_uso ?? 0);
    const cantidadMinima = Number(recurso.cantidad_minima ?? 0);

    let cantidadDevuelta = 0;
    let consumoAdicional = 0;
    let nuevoInventario = cantidadInventario;
    let nuevoEnUso = cantidadEnUso;
    let nuevoEstadoAsig: EstadoAsignacionTemporal = "DEVUELTA";

    const devInput = devolucionesMap.get(asig.id);

    if (!asig.es_consumible) {
      cantidadDevuelta = cantidadAsignada;
      consumoAdicional = 0;
      nuevoEnUso = Math.max(0, cantidadEnUso - cantidadAsignada);
      nuevoEstadoAsig = "DEVUELTA";
    } else {
      if (devInput !== undefined) {
        if (devInput.cantidadNoUtilizada < 0 || devInput.cantidadNoUtilizada > saldoRestante) {
          throw new BadRequestError(
            `La cantidad no utilizada para '${recurso.nombre}' debe estar entre 0 y ${saldoRestante}.`
          );
        }
        cantidadDevuelta = devInput.cantidadNoUtilizada;
        consumoAdicional = saldoRestante - cantidadDevuelta;
      } else {
        cantidadDevuelta = saldoRestante;
        consumoAdicional = 0;
      }

      nuevoInventario = Math.max(0, cantidadInventario - consumoAdicional);
      nuevoEnUso = Math.min(nuevoInventario, Math.max(0, cantidadEnUso - saldoRestante));

      const consumoTotal = cantidadConsumidaPrevia + consumoAdicional;
      if (cantidadDevuelta === 0 && consumoTotal > 0) {
        nuevoEstadoAsig = "CONSUMIDA";
      } else if (cantidadDevuelta > 0 && consumoTotal > 0) {
        nuevoEstadoAsig = "DEVUELTA_PARCIAL";
      } else {
        nuevoEstadoAsig = "DEVUELTA";
      }
    }

    const nuevoEstadoRecurso = calcularDisponibilidadOperativa(
      recurso.estado as EstadoRecurso,
      nuevoInventario,
      nuevoEnUso,
      cantidadMinima
    );

    await trx
      .updateTable("recurso")
      .set({
        cantidad_inventario: nuevoInventario,
        cantidad_en_uso: nuevoEnUso,
        estado: nuevoEstadoRecurso,
        actualizado_por_id: params.usuarioId,
        actualizado_en: ahora,
      })
      .where("id", "=", recurso.id)
      .execute();

    const cantidadConsumidaTotal = cantidadConsumidaPrevia + consumoAdicional;
    const obsFinal = devInput?.observacion ?? params.observacion ?? null;

    await trx
      .updateTable("asignacion_temporal_recurso")
      .set({
        estado: nuevoEstadoAsig,
        cantidad_en_cuadrilla: 0,
        cantidad_consumida: cantidadConsumidaTotal,
        cantidad_devuelta: cantidadDevuelta,
        devuelto_en: ahora,
        devuelto_por_id: params.usuarioId,
        observacion_retorno: obsFinal,
      })
      .where("id", "=", asig.id)
      .execute();

    asignacionesActualizadas.push({
      id: asig.id,
      solicitudApoyoId: asig.solicitud_apoyo_id,
      recursoId: recurso.id,
      recursoNombre: recurso.nombre,
      cuadranteOrigenId: asig.cuadrante_origen_id ?? null,
      cuadranteDestinoId: asig.cuadrante_destino_id,
      esConsumible: Boolean(asig.es_consumible),
      cantidadDevuelta,
      cantidadConsumidaTotal,
      estado: nuevoEstadoAsig,
    });

    recursosModificados.push({
      id: recurso.id,
      nombre: recurso.nombre,
      estado: nuevoEstadoRecurso,
      cantidadInventario: nuevoInventario,
      cantidadEnUso: nuevoEnUso,
      cantidadDisponible: Math.max(0, nuevoInventario - nuevoEnUso),
      cuadranteId: recurso.cuadrante_id ?? null,
    });

    const origenLabel = asig.cuadrante_origen_nombre ?? "Bodega Central";
    const resumenTexto = asig.es_consumible
      ? `${recurso.nombre} (${asig.solicitud_codigo} / ${asig.incidente_codigo}): ${cantidadConsumidaTotal} consumida(s), ${cantidadDevuelta} retornada(s) a ${origenLabel}.`
      : `${recurso.nombre} (${asig.solicitud_codigo} / ${asig.incidente_codigo}) retornó a disponibilidad en ${origenLabel}.`;

    notificaciones.push(
      ...(await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
        cuadranteId: asig.cuadrante_destino_id,
        permisoCodigo: PERMISO_SOLICITUDES_APOYO_LEER,
        tipo: "RECURSO_RETORNADO_AUTOMATICAMENTE",
        titulo: `Cierre de apoyo temporal (${asig.solicitud_codigo})`,
        mensaje: resumenTexto,
        entidadTipo: "solicitud_apoyo",
        entidadId: asig.solicitud_apoyo_id,
        metadatos: {
          solicitudId: asig.solicitud_apoyo_id,
          incidenteId: asig.incidente_id,
          recursoId: recurso.id,
          estado: nuevoEstadoAsig,
          cantidadDevuelta,
          cantidadConsumidaTotal,
        },
      }))
    );

    if (asig.cuadrante_origen_id) {
      notificaciones.push(
        ...(await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
          cuadranteId: asig.cuadrante_origen_id,
          permisoCodigo: PERMISO_SOLICITUDES_APOYO_LEER,
          tipo: "RECURSO_RETORNADO_AUTOMATICAMENTE",
          titulo: `Retorno de recurso cedido (${asig.solicitud_codigo})`,
          mensaje: resumenTexto,
          entidadTipo: "solicitud_apoyo",
          entidadId: asig.solicitud_apoyo_id,
          metadatos: {
            solicitudId: asig.solicitud_apoyo_id,
            incidenteId: asig.incidente_id,
            recursoId: recurso.id,
            estado: nuevoEstadoAsig,
            cantidadDevuelta,
            cantidadConsumidaTotal,
          },
        }))
      );
    }
  }

  // Cerrar solicitudes aprobadas cuyas asignaciones quedaron liquidadas
  const solicitudesCerradasIds: string[] = [];
  for (const sid of solicitudesConAsig) {
    await trx
      .updateTable("solicitud_apoyo_recurso")
      .set({
        estado: "COMPLETADA",
        cerrado_por_id: params.usuarioId,
        cerrado_en: ahora,
        motivo_cierre: params.motivoCierre,
        actualizado_en: ahora,
      })
      .where("id", "=", sid)
      .where("estado", "=", "APROBADA")
      .execute();
    solicitudesCerradasIds.push(sid);
  }

  // Si es cierre de incidente, cancelar solicitudes PENDIENTE que aún quedaban abiertas
  if (params.incidenteId) {
    const pendientes = await trx
      .updateTable("solicitud_apoyo_recurso")
      .set({
        estado: "CANCELADA",
        cerrado_por_id: params.usuarioId,
        cerrado_en: ahora,
        motivo_cierre: params.motivoCierre,
        actualizado_en: ahora,
      })
      .where("incidente_id", "=", params.incidenteId)
      .where("estado", "=", "PENDIENTE")
      .returning(["id", "codigo", "cuadrante_solicitante_id"])
      .execute();

    for (const p of pendientes) {
      solicitudesCerradasIds.push(p.id);
      cuadranteIdsSet.add(p.cuadrante_solicitante_id);
      notificaciones.push(
        ...(await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
          cuadranteId: p.cuadrante_solicitante_id,
          permisoCodigo: PERMISO_SOLICITUDES_APOYO_LEER,
          tipo: "SOLICITUD_APOYO_CANCELADA",
          titulo: `Solicitud ${p.codigo} cancelada por cierre de incidente`,
          mensaje: `La solicitud pendiente fue cancelada automáticamente al cerrarse el incidente asociado.`,
          entidadTipo: "solicitud_apoyo",
          entidadId: p.id,
          metadatos: { solicitudId: p.id, codigo: p.codigo },
        }))
      );
    }
  }

  return {
    asignacionesActualizadas,
    recursosModificados,
    solicitudesCerradasIds,
    cuadranteIdsAfectados: Array.from(cuadranteIdsSet),
    notificaciones,
  };
}

export async function cerrarSolicitudApoyoRepo(
  solicitudId: string,
  input: {
    observacion?: string | null;
    forzar?: boolean;
    devoluciones?: DevolucionRecursoInput[];
  },
  actorId: string
): Promise<{
  solicitud: SolicitudApoyoDTO;
  resultadoDevolucion: ResultadoDevolucionTemporales;
}> {
  return db.transaction().execute(async (trx) => {
    const row = await trx
      .selectFrom("solicitud_apoyo_recurso")
      .select(["id", "codigo", "estado", "cuadrante_solicitante_id"])
      .where("id", "=", solicitudId)
      .forUpdate()
      .executeTakeFirst();

    if (!row) {
      throw new NotFoundError("Solicitud de apoyo no encontrada.");
    }

    if (row.estado === "PENDIENTE") {
      const ahora = new Date();
      await trx
        .updateTable("solicitud_apoyo_recurso")
        .set({
          estado: "CANCELADA",
          cerrado_por_id: actorId,
          cerrado_en: ahora,
          motivo_cierre: "CANCELADA_MANUAL",
          actualizado_en: ahora,
        })
        .where("id", "=", row.id)
        .execute();

      const notificaciones = await crearNotificacionesPorPermisoGlobalTx(trx, {
        permisoCodigo: PERMISO_SOLICITUDES_APOYO_GESTIONAR,
        cuadranteId: row.cuadrante_solicitante_id,
        tipo: "SOLICITUD_APOYO_CANCELADA",
        titulo: `Solicitud ${row.codigo} cancelada`,
        mensaje: `El solicitante canceló la solicitud pendiente.`,
        entidadTipo: "solicitud_apoyo",
        entidadId: row.id,
        excluirUsuarioId: actorId,
      });

      const solicitud = await obtenerSolicitudApoyoPorIdRepo(row.id, trx);
      if (!solicitud) throw new Error("No se pudo recuperar la solicitud cancelada.");

      return {
        solicitud,
        resultadoDevolucion: {
          asignacionesActualizadas: [],
          recursosModificados: [],
          solicitudesCerradasIds: [row.id],
          cuadranteIdsAfectados: [row.cuadrante_solicitante_id],
          notificaciones,
        },
      };
    }

    if (row.estado !== "APROBADA") {
      throw new ConflictError(
        `No se puede cerrar una solicitud en estado '${row.estado}'.`
      );
    }

    const resultadoDevolucion = await devolverAsignacionesTemporalesTx(trx, {
      solicitudApoyoId: row.id,
      motivoCierre: "CIERRE_MANUAL_REQUERIMIENTO",
      usuarioId: actorId,
      forzar: input.forzar,
      observacion: input.observacion,
      devoluciones: input.devoluciones,
    });

    const solicitud = await obtenerSolicitudApoyoPorIdRepo(row.id, trx);
    if (!solicitud) throw new Error("No se pudo recuperar la solicitud cerrada.");

    return { solicitud, resultadoDevolucion };
  });
}
