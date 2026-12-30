import { db } from "@/lib/db";
import { sql, type ExpressionBuilder, type Transaction } from "kysely";
import {
  BadRequestError,
  NotFoundError,
  ConflictError,
  ForbiddenError,
} from "@/modules/seguridad/errors";
import { calcularDisponibilidadOperativa } from "@/modules/recursos-y-personal/recurso.utils";
import type {
  Database,
  DictamenVerificacion,
  EstadoRecurso,
  PrioridadIncidente,
} from "@/lib/db/types";
import type {
  CrearMisionVerificacionInput,
  AceptarMisionInput,
  AsignarCuadrillaMisionInput,
  CrearReporteVerificacionInput,
  CerrarMisionCuadrillaInput,
  MaterialConsumidoDetalle,
  SolicitarApoyoMisionInput,
} from "./mision.schema";
import type { ReportarLlegadaBody } from "./mision-llegada.schema";
import { crearNotificacionMisionRepo } from "./notificacion-mision.repository";
import type { NotificacionMisionDetalle } from "./notificacion-mision.schema";
import { consolidarFamiliasCanonicas } from "@/modules/shared/familia-afectada.schema";
import {
  formatearEstadoLegible,
  humanizarTextoConEnums,
} from "@/lib/shared/estado-legible";
import {
  PERMISO_EJECUTAR_MISION_TERRENO,
  PERMISO_VERIFICAR_MISION_TERRENO,
} from "@/modules/seguridad/permisos.constants";
import {
  devolverAsignacionesTemporalesTx,
  type ResultadoDevolucionTemporales,
} from "@/modules/solicitudes-apoyo/solicitud-apoyo.repository";

export type MisionTrx = Transaction<Database>;

export interface MisionDetalleQueryResult {
  mision: {
    id: string;
    codigo: string;
    titulo: string;
    descripcion: string | null;
    tipo_mision: string;
    estado: string;
    prioridad: string;
    justificacion_rechazo: string | null;
    notificacion_id?: string | null;
    trazabilidad_notificacion?: string | null;
    incidente_id: string | null;
    prevencion_id: string | null;
    recuperacion_id?: string | null;
    evento_prevencion_id?: string | null;
    cuadrilla_id: string | null;
    patrulla_id: string | null;
    encargado_id: string | null;
    creado_por_id: string;
    fecha_inicio: Date | string | null;
    fecha_cierre: Date | string | null;
    creado_en: Date | string;
    actualizado_en: Date | string;

    // Incidente
    incidente_codigo?: string | null;
    incidente_codigo_seguimiento?: string | null;
    incidente_tipo_afectacion?: string | null;
    incidente_descripcion?: string | null;
    incidente_direccion?: string | null;
    incidente_latitud?: number | string | null;
    incidente_longitud?: number | string | null;
    incidente_estado?: string | null;
    incidente_prioridad?: string | null;
    incidente_prioridad_sugerida?: string | null;
    incidente_justificacion_prioridad?: string | null;
    incidente_requiere_asistencia_social?: boolean | null;
    incidente_fecha_cierre?: Date | string | null;
    incidente_motivo_no_abordable?: string | null;
    incidente_cuadrante_nombre?: string | null;

    // Prevención
    prevencion_codigo?: string | null;
    prevencion_nombre?: string | null;
    prevencion_descripcion?: string | null;
    prevencion_latitud?: number | string | null;
    prevencion_longitud?: number | string | null;
    prevencion_cuadrante_nombre?: string | null;

    // Evento de Prevención
    evento_prevencion_codigo?: string | null;
    evento_prevencion_nombre?: string | null;
    evento_prevencion_descripcion?: string | null;
    evento_prevencion_sector?: string | null;
    evento_prevencion_direccion?: string | null;
    evento_prevencion_estado?: string | null;
    evento_prevencion_latitud?: number | string | null;
    evento_prevencion_longitud?: number | string | null;
    evento_prevencion_cuadrante_nombre?: string | null;

    // Evento ATP vinculado
    evento_atp_id?: string | null;
    evento_atp_codigo?: string | null;
    evento_atp_nombre?: string | null;
    evento_atp_nivel_alerta?: string | null;
    evento_atp_estado?: string | null;

    // Creador
    creador_id?: string | null;
    creador_nombre?: string | null;
    creador_email?: string | null;

    // Encargado
    encargado_id_res?: string | null;
    encargado_nombre?: string | null;
    encargado_email?: string | null;

    // Cuadrilla
    cuadrilla_nombre?: string | null;
    cuadrilla_estado?: string | null;
    cuadrilla_cuadrante_nombre?: string | null;
    delegado_id?: string | null;
    delegado_nombre?: string | null;
    delegado_email?: string | null;

    // Patrulla
    patrulla_nombre?: string | null;
    patrulla_estado?: string | null;
    patrulla_cuadrante_nombre?: string | null;
    lider_id?: string | null;
    lider_nombre?: string | null;
    lider_email?: string | null;
  };
  recursosCuadrilla: Array<{
    id: string;
    nombre: string;
    tipo: string;
    cantidadAsignada: number;
    esIndividual?: boolean;
    unidad?: string | null;
  }>;
  recuperacionDetalle?: {
    id: string;
    codigo: string;
    nombre?: string | null;
    estado: string;
    sector: string;
    recursos: Array<{ recursoId: string; nombre: string; esIndividual?: boolean; cantidadAsignada: number }>;
    reportePatrulla: {
      resumen: string;
      consumos: Array<{ recursoId: string; cantidadConsumida: number }>;
      reportadoEn: string;
      reportadoPor: { id: string; nombre: string } | null;
    } | null;
  } | null;
  recursosPatrulla?: Array<{
    id: string;
    nombre: string;
    tipo: string;
    cantidadAsignada: number;
    esIndividual?: boolean;
    estadoRecurso?: string | null;
  }>;
  reportesTerreno: Array<{
    id: string;
    mision_id: string;
    evaluador_id: string;
    tipo_reporte?: string | null;
    dictamen?: string | null;
    motivo_no_abordable?: string | null;
    requiere_asistencia_social?: boolean | null;
    resumen_tecnico: string;
    acciones_realizadas: string | null;
    requiere_apoyo_adicional: boolean;
    requiere_cuadrilla_adicional?: boolean | null;
    detalle_apoyo_requerido?: string | null;
    danos_estimados: string | null;
    observaciones: string | null;
    personas_afectadas: number;
    estado_terreno: string;
    version_reporte?: number | null;
    es_rectificacion?: boolean | null;
    prioridad_sugerida?: string | null;
    prioridad_asignada?: string | null;
    justificacion_prioridad?: string | null;
    detalles_evaluacion?: Record<string, unknown> | string | null;
    horas_hombre?: number | string | null;
    materiales_consumidos?: unknown;
    creado_en: Date | string;
    actualizado_en: Date | string;
    evaluador_nombre: string | null;
    evaluador_email: string | null;
    evaluador_rut: string | null;
    adjuntos: Array<{
      id: string;
      nombre_archivo: string;
      url: string;
      tipo_mime: string;
      tamano_bytes: number | string | bigint;
      creado_en: Date | string;
    }>;
  }>;
  hitos?: Array<{
    id: string;
    mision_id: string;
    hito: string;
    descripcion: string;
    registrado_por_id?: string | null;
    latitud: number | string | null;
    longitud: number | string | null;
    metadatos?: Record<string, unknown> | string | null;
    creado_en: Date | string;
    registrador_nombre?: string | null;
    registrador_email?: string | null;
  }>;
  adjuntosIncidente?: Array<{
    id: string;
    nombre_archivo: string;
    url: string;
    tipo_mime: string;
    tamano_bytes: number | string | bigint;
    reporte_terreno_id?: string | null;
    creado_en: Date | string;
  }>;
}

/**
 * Consulta la base de datos para obtener el detalle exhaustivo de una misión por su ID.
 * Realiza los JOIN correspondientes entre Misión, Incidente, Prevención, Cuadrilla, Patrulla,
 * Reportes de Terreno y sus Evidencias Adjuntas.
 */
export async function obtenerMisionDetallePorIdRepo(
  id: string
): Promise<MisionDetalleQueryResult | null> {
  const ejecutarConsultaMision = () =>
    db
      .selectFrom("mision")
      .leftJoin("incidente", "incidente.id", "mision.incidente_id")
      .leftJoin("cuadrante as cuadrante_incidente", "cuadrante_incidente.id", "incidente.cuadrante_id")
      .leftJoin("prevencion", "prevencion.id", "mision.prevencion_id")
      .leftJoin("cuadrante as cuadrante_prevencion", "cuadrante_prevencion.id", "prevencion.cuadrante_id")
      .leftJoin("evento_prevencion", "evento_prevencion.id", "mision.evento_prevencion_id")
      .leftJoin(
        "cuadrante as cuadrante_evento_prevencion",
        "cuadrante_evento_prevencion.id",
        "evento_prevencion.cuadrante_id"
      )
      .leftJoin("recuperacion", "recuperacion.id", "mision.recuperacion_id")
      .leftJoin("evento_atp", (join) =>
        join.on(
          "evento_atp.id",
          "=",
          sql`COALESCE(incidente.evento_atp_id, evento_prevencion.evento_atp_id, recuperacion.evento_atp_id)`
        )
      )
      .leftJoin("usuario as creador", "creador.id", "mision.creado_por_id")
      .leftJoin("usuario as encargado", "encargado.id", "mision.encargado_id")
      .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
      .leftJoin("cuadrante as cuadrante_cuadrilla", "cuadrante_cuadrilla.id", "cuadrilla.cuadrante_id")
      .leftJoin("usuario as delegado", "delegado.id", "cuadrilla.usuario_delegado_id")
      .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
      .leftJoin("cuadrante as cuadrante_patrulla", "cuadrante_patrulla.id", "patrulla_verificadora.cuadrante_id")
      .leftJoin("usuario as lider", "lider.id", "patrulla_verificadora.usuario_lider_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.titulo",
        "mision.descripcion",
        "mision.tipo_mision",
        "mision.estado",
        "mision.prioridad",
        "mision.justificacion_rechazo",
        sql<string | null>`(
          SELECT nm.id
          FROM notificaciones_mision nm
          WHERE nm.mision_id = mision.id
          ORDER BY nm.creada_at DESC
          LIMIT 1
        )`.as("notificacion_id"),
        sql<string | null>`(
          SELECT nm.estado
          FROM notificaciones_mision nm
          WHERE nm.mision_id = mision.id
          ORDER BY nm.creada_at DESC
          LIMIT 1
        )`.as("trazabilidad_notificacion"),
        "mision.incidente_id",
        "mision.prevencion_id",
        "mision.recuperacion_id",
        "mision.evento_prevencion_id",
        "mision.cuadrilla_id",
        "mision.patrulla_id",
        "mision.encargado_id",
        "mision.creado_por_id",
        "mision.fecha_inicio",
        "mision.fecha_cierre",
        "mision.creado_en",
        "mision.actualizado_en",

        // Incidente
        "incidente.codigo as incidente_codigo",
        "incidente.codigo_seguimiento as incidente_codigo_seguimiento",
        "incidente.tipo_afectacion as incidente_tipo_afectacion",
        "incidente.descripcion as incidente_descripcion",
        "incidente.direccion_texto as incidente_direccion",
        "incidente.latitud as incidente_latitud",
        "incidente.longitud as incidente_longitud",
        "incidente.estado as incidente_estado",
        "incidente.prioridad as incidente_prioridad",
        "incidente.prioridad_sugerida as incidente_prioridad_sugerida",
        "incidente.justificacion_prioridad as incidente_justificacion_prioridad",
        "incidente.requiere_asistencia_social as incidente_requiere_asistencia_social",
        "incidente.fecha_cierre as incidente_fecha_cierre",
        "incidente.motivo_no_abordable as incidente_motivo_no_abordable",
        "cuadrante_incidente.nombre as incidente_cuadrante_nombre",

        // Prevención
        "prevencion.codigo as prevencion_codigo",
        "prevencion.nombre as prevencion_nombre",
        "prevencion.descripcion as prevencion_descripcion",
        "prevencion.latitud as prevencion_latitud",
        "prevencion.longitud as prevencion_longitud",
        "cuadrante_prevencion.nombre as prevencion_cuadrante_nombre",

        // Evento de Prevención
        "evento_prevencion.codigo as evento_prevencion_codigo",
        "evento_prevencion.nombre as evento_prevencion_nombre",
        "evento_prevencion.descripcion as evento_prevencion_descripcion",
        "evento_prevencion.sector as evento_prevencion_sector",
        "evento_prevencion.direccion_texto as evento_prevencion_direccion",
        "evento_prevencion.estado as evento_prevencion_estado",
        "evento_prevencion.latitud as evento_prevencion_latitud",
        "evento_prevencion.longitud as evento_prevencion_longitud",
        "cuadrante_evento_prevencion.nombre as evento_prevencion_cuadrante_nombre",

        // Evento ATP vinculado
        "evento_atp.id as evento_atp_id",
        "evento_atp.codigo as evento_atp_codigo",
        "evento_atp.nombre as evento_atp_nombre",
        "evento_atp.nivel_alerta as evento_atp_nivel_alerta",
        "evento_atp.estado as evento_atp_estado",

        // Creador
        "creador.id as creador_id",
        "creador.nombre as creador_nombre",
        "creador.email as creador_email",

        // Encargado
        "encargado.id as encargado_id_res",
        "encargado.nombre as encargado_nombre",
        "encargado.email as encargado_email",

        // Cuadrilla
        "cuadrilla.nombre as cuadrilla_nombre",
        "cuadrilla.estado as cuadrilla_estado",
        "cuadrante_cuadrilla.nombre as cuadrilla_cuadrante_nombre",
        "delegado.id as delegado_id",
        "delegado.nombre as delegado_nombre",
        "delegado.email as delegado_email",

        // Patrulla
        "patrulla_verificadora.nombre as patrulla_nombre",
        "patrulla_verificadora.estado as patrulla_estado",
        "cuadrante_patrulla.nombre as patrulla_cuadrante_nombre",
        "lider.id as lider_id",
        "lider.nombre as lider_nombre",
        "lider.email as lider_email",
      ])
      .where("mision.id", "=", id)
      .executeTakeFirst();

  const mision = await ejecutarConsultaMision();

  if (!mision) {
    return null;
  }

  // Recursos asignados a la cuadrilla de la misión (si corresponde)
  let recursosCuadrilla: Array<{
    id: string;
    nombre: string;
    tipo: string;
    cantidadAsignada: number;
    esIndividual?: boolean;
    unidad?: string | null;
  }> = [];

  if (mision.cuadrilla_id) {
    const filasRecursos = await db
      .selectFrom("cuadrilla_recurso")
      .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
      .select([
        "recurso.id",
        "recurso.nombre",
        "recurso.es_individual",
        "recurso.detalles",
        "cuadrilla_recurso.cantidad_asignada",
      ])
      .where("cuadrilla_recurso.cuadrilla_id", "=", mision.cuadrilla_id)
      .where("cuadrilla_recurso.activo", "=", true)
      .where("cuadrilla_recurso.desvinculado_en", "is", null)
      .where("recurso.eliminado_en", "is", null)
      .execute();

    recursosCuadrilla = filasRecursos.map((r) => {
      const detallesObj = parsearObjetoJson(r.detalles);
      const unidad =
        typeof detallesObj.unidad === "string" && detallesObj.unidad.trim().length > 0
          ? detallesObj.unidad.trim()
          : null;
      return {
        id: r.id,
        nombre: r.nombre,
        tipo: r.es_individual ? "INDIVIDUAL" : "GRUPAL",
        cantidadAsignada: Number(r.cantidad_asignada),
        esIndividual: Boolean(r.es_individual),
        unidad,
      };
    });
  }

  // Recursos asignados directamente a la misión (ej. misiones preventivas de patrulla)
  let recursosPatrulla: Array<{
    id: string;
    nombre: string;
    tipo: string;
    cantidadAsignada: number;
    esIndividual: boolean;
    estadoRecurso: string | null;
  }> = [];

  if (mision.patrulla_id) {
    try {
      const filasRecursosMision = await db
        .selectFrom("evento_prevencion_recurso as epr")
        .innerJoin("recurso as r", "r.id", "epr.recurso_id")
        .select([
          "r.id",
          "r.nombre",
          "r.es_individual",
          "r.estado",
          "epr.cantidad_asignada",
        ])
        .where("epr.mision_id", "=", mision.id)
        .execute();

      recursosPatrulla = filasRecursosMision.map((r) => ({
        id: r.id,
        nombre: r.nombre,
        tipo: r.es_individual ? "INDIVIDUAL" : "GRUPAL",
        cantidadAsignada: Number(r.cantidad_asignada),
        esIndividual: Boolean(r.es_individual),
        estadoRecurso: r.estado ?? null,
      }));
    } catch {
      recursosPatrulla = [];
    }
  }

  // Reportes de terreno elaborados para esta misión
  const ejecutarConsultaReportes = () =>
    db
      .selectFrom("reporte_terreno")
      .leftJoin("usuario as evaluador", "evaluador.id", "reporte_terreno.evaluador_id")
      .select([
        "reporte_terreno.id",
        "reporte_terreno.mision_id",
        "reporte_terreno.evaluador_id",
        "reporte_terreno.tipo_reporte",
        "reporte_terreno.dictamen",
        "reporte_terreno.motivo_no_abordable",
        "reporte_terreno.requiere_asistencia_social",
        "reporte_terreno.resumen_tecnico",
        "reporte_terreno.acciones_realizadas",
        "reporte_terreno.requiere_apoyo_adicional",
        "reporte_terreno.requiere_cuadrilla_adicional",
        "reporte_terreno.detalle_apoyo_requerido",
        "reporte_terreno.danos_estimados",
        "reporte_terreno.observaciones",
        "reporte_terreno.personas_afectadas",
        "reporte_terreno.estado_terreno",
        "reporte_terreno.version_reporte",
        "reporte_terreno.es_rectificacion",
        "reporte_terreno.prioridad_sugerida",
        "reporte_terreno.prioridad_asignada",
        "reporte_terreno.justificacion_prioridad",
        "reporte_terreno.detalles_evaluacion",
        "reporte_terreno.horas_hombre",
        "reporte_terreno.materiales_consumidos",
        "reporte_terreno.creado_en",
        "reporte_terreno.actualizado_en",
        "evaluador.nombre as evaluador_nombre",
        "evaluador.email as evaluador_email",
        "evaluador.rut as evaluador_rut",
      ])
      .where("reporte_terreno.mision_id", "=", id)
      .orderBy("reporte_terreno.creado_en", "asc")
      .execute();

  const reportesFilas = await ejecutarConsultaReportes();

  const reporteIds = reportesFilas.map((r) => r.id);
  type AdjuntoFila = {
    id: string;
    nombre_archivo: string;
    url: string;
    tipo_mime: string;
    tamano_bytes: number | string | bigint;
    reporte_terreno_id: string | null;
    creado_en: Date | string;
  };

  let adjuntosFilas: AdjuntoFila[] = [];

  if (reporteIds.length > 0) {
    adjuntosFilas = (await db
      .selectFrom("adjunto")
      .select([
        "id",
        "nombre_archivo",
        "url",
        "tipo_mime",
        "tamano_bytes",
        "reporte_terreno_id",
        "creado_en",
      ])
      .where("reporte_terreno_id", "in", reporteIds)
      .orderBy("creado_en", "asc")
      .execute()) as AdjuntoFila[];
  }

  // Asociar adjuntos a sus respectivos reportes de terreno
  const reportesTerreno = reportesFilas.map((rep) => ({
    ...rep,
    adjuntos: adjuntosFilas
      .filter((adj) => adj.reporte_terreno_id === rep.id)
      .map((adj) => ({
        id: adj.id,
        nombre_archivo: adj.nombre_archivo,
        url: adj.url,
        tipo_mime: adj.tipo_mime,
        tamano_bytes: adj.tamano_bytes,
        creado_en: adj.creado_en,
      })),
  }));

  // Consultar trazabilidad cronológica en mision_hito (ej. TIPOLOGIA_RECLASIFICADA, MISION_ACEPTADA)
  let hitos: Array<{
    id: string;
    mision_id: string;
    hito: string;
    descripcion: string;
    registrado_por_id?: string | null;
    latitud: number | string | null;
    longitud: number | string | null;
    metadatos?: Record<string, unknown> | string | null;
    creado_en: Date | string;
    registrador_nombre?: string | null;
    registrador_email?: string | null;
  }> = [];

  try {
    const filasHitos = await db
      .selectFrom("mision_hito")
      .leftJoin("usuario as registrador", "registrador.id", "mision_hito.registrado_por_id")
      .select([
        "mision_hito.id",
        "mision_hito.mision_id",
        "mision_hito.hito",
        "mision_hito.descripcion",
        "mision_hito.registrado_por_id",
        "mision_hito.latitud",
        "mision_hito.longitud",
        "mision_hito.metadatos",
        "mision_hito.creado_en",
        "registrador.nombre as registrador_nombre",
        "registrador.email as registrador_email",
      ])
      .where("mision_hito.mision_id", "=", id)
      .orderBy("mision_hito.creado_en", "asc")
      .orderBy("mision_hito.id", "asc")
      .execute();

    hitos = filasHitos.map((h) => ({
      id: h.id,
      mision_id: h.mision_id,
      hito: h.hito,
      descripcion: h.descripcion,
      registrado_por_id: h.registrado_por_id ?? null,
      latitud: h.latitud !== null && h.latitud !== undefined ? Number(h.latitud) : null,
      longitud: h.longitud !== null && h.longitud !== undefined ? Number(h.longitud) : null,
      metadatos: h.metadatos ?? null,
      creado_en: h.creado_en,
      registrador_nombre: h.registrador_nombre ?? null,
      registrador_email: h.registrador_email ?? null,
    }));
  } catch {
    // Si la tabla o mock no está presente en algún test unitario aislado
  }

  // Adjuntos directos asociados al incidente de la misión (HU-43)
  let adjuntosIncidente: Array<{
    id: string;
    nombre_archivo: string;
    url: string;
    tipo_mime: string;
    tamano_bytes: number | string | bigint;
    reporte_terreno_id?: string | null;
    creado_en: Date | string;
  }> = [];

  if (mision.incidente_id) {
    try {
      adjuntosIncidente = await db
        .selectFrom("adjunto")
        .select([
          "id",
          "nombre_archivo",
          "url",
          "tipo_mime",
          "tamano_bytes",
          "reporte_terreno_id",
          "creado_en",
        ])
        .where("incidente_id", "=", mision.incidente_id)
        .orderBy("creado_en", "asc")
        .execute();
    } catch {
      adjuntosIncidente = [];
    }
  }

  let recuperacionDetalle: {
    id: string;
    codigo: string;
    nombre?: string | null;
    estado: string;
    sector: string;
    recursos: Array<{ recursoId: string; nombre: string; esIndividual?: boolean; cantidadAsignada: number }>;
    reportePatrulla: {
      resumen: string;
      consumos: Array<{ recursoId: string; cantidadConsumida: number }>;
      reportadoEn: string;
      reportadoPor: { id: string; nombre: string } | null;
    } | null;
  } | null = null;

  if (mision.recuperacion_id) {
    const recRow = await db
      .selectFrom("recuperacion")
      .select([
        "recuperacion.id",
        "recuperacion.codigo",
        "recuperacion.nombre",
        "recuperacion.estado",
        "recuperacion.sector",
        sql<string | null>`CASE WHEN (to_jsonb(recuperacion) ? 'reporte_patrulla_resumen') THEN (to_jsonb(recuperacion)->>'reporte_patrulla_resumen') ELSE NULL END`.as("reporte_patrulla_resumen"),
        sql<unknown | null>`CASE WHEN (to_jsonb(recuperacion) ? 'reporte_patrulla_consumos') THEN (to_jsonb(recuperacion)->'reporte_patrulla_consumos') ELSE NULL END`.as("reporte_patrulla_consumos"),
        sql<Date | null>`CASE WHEN (to_jsonb(recuperacion) ? 'reporte_patrulla_en') THEN (to_jsonb(recuperacion)->>'reporte_patrulla_en')::timestamptz ELSE NULL END`.as("reporte_patrulla_en"),
        sql<string | null>`CASE WHEN (to_jsonb(recuperacion) ? 'reporte_patrulla_por_id') THEN (to_jsonb(recuperacion)->>'reporte_patrulla_por_id')::uuid ELSE NULL END`.as("reporte_patrulla_por_id"),
      ])
      .where("recuperacion.id", "=", mision.recuperacion_id)
      .executeTakeFirst();

    if (recRow) {
      const recInsumos = await db
        .selectFrom("recuperacion_recurso")
        .innerJoin("recurso", "recurso.id", "recuperacion_recurso.recurso_id")
        .select([
          "recuperacion_recurso.recurso_id",
          "recurso.nombre as recurso_nombre",
          "recurso.es_individual as recurso_es_individual",
          "recuperacion_recurso.cantidad_asignada",
        ])
        .where("recuperacion_recurso.recuperacion_id", "=", recRow.id)
        .execute();

      let reportePatrulla: {
        resumen: string;
        consumos: Array<{ recursoId: string; cantidadConsumida: number }>;
        reportadoEn: string;
        reportadoPor: { id: string; nombre: string } | null;
      } | null = null;
      if (recRow.reporte_patrulla_resumen && recRow.reporte_patrulla_en) {
        let autorNombre = "Patrulla en Terreno";
        if (recRow.reporte_patrulla_por_id) {
          const autor = await db
            .selectFrom("usuario")
            .select(["id", "nombre"])
            .where("id", "=", recRow.reporte_patrulla_por_id)
            .executeTakeFirst();
          if (autor?.nombre) autorNombre = autor.nombre;
        }
        reportePatrulla = {
          resumen: recRow.reporte_patrulla_resumen,
          consumos: Array.isArray(recRow.reporte_patrulla_consumos)
            ? (recRow.reporte_patrulla_consumos as Array<{
              recursoId: string;
              cantidadConsumida: number;
            }>)
            : [],
          reportadoEn: new Date(recRow.reporte_patrulla_en).toISOString(),
          reportadoPor: recRow.reporte_patrulla_por_id
            ? { id: recRow.reporte_patrulla_por_id, nombre: autorNombre }
            : null,
        };
      }

      recuperacionDetalle = {
        id: recRow.id,
        codigo: recRow.codigo,
        nombre: recRow.nombre ?? null,
        estado: recRow.estado,
        sector: recRow.sector,
        recursos: recInsumos.map((r) => ({
          recursoId: r.recurso_id,
          nombre: r.recurso_nombre || "Recurso",
          esIndividual: Boolean(r.recurso_es_individual),
          cantidadAsignada: Number(r.cantidad_asignada ?? 0),
        })),
        reportePatrulla,
      };
    }
  }

  return {
    mision,
    recursosCuadrilla,
    recuperacionDetalle,
    recursosPatrulla,
    reportesTerreno,
    hitos,
    adjuntosIncidente,
  };
}

export interface MisionVerificacionCreadaResult {
  mision: {
    id: string;
    codigo: string;
    titulo: string;
    descripcion: string | null;
    tipoMision: "VERIFICACION" | "ATENCION_CUADRILLA" | "PREVENCION" | "RECUPERACION" | "ASISTENCIA_SOCIAL";
    estado: "PLANIFICADA" | "DESPACHADA" | "EN_CURSO" | "COMPLETADA" | "CANCELADA" | "RECHAZADA";
    prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
    incidenteId: string;
    patrullaId: string;
    encargadoId: string | null;
    fechaInicio: string | null;
    creadoEn: string;
  };
  incidente: {
    id: string;
    codigo: string;
    codigoSeguimiento?: string | null;
    folio?: string | null;
    tipoAfectacion?: string | null;
    direccion?: string | null;
    estado: string;
    prioridad: string;
  };
  patrulla: {
    id: string;
    nombre: string;
    estado: string;
    cuadranteId: string | null;
    usuarioLiderId: string | null;
  };
  hitoInicial: {
    id: string;
    hito: string;
    descripcion: string;
    creadoEn: string;
  };
  notificacion: NotificacionMisionDetalle;
}

/**
 * HU-20 - Ejecuta la transacción atómica de asignación y despacho de patrulla verificadora.
 * 1. Verifica que el incidente exista y esté en estado 'REPORTADO'.
 * 2. Actualiza atómicamente la patrulla verificadora a 'EN_VERIFICACION' asegurando que esté 'DISPONIBLE'.
 * 3. Crea la misión con tipo 'VERIFICACION' y estado 'DESPACHADA'.
 * 4. Actualiza el estado del incidente a 'VERIFICANDO'.
 * 5. Registra el hito inicial 'DESPACHADA' en la bitácora de la misión ('mision_hito').
 */
export async function crearMisionVerificacionRepo(
  input: CrearMisionVerificacionInput,
  operadorId: string
): Promise<MisionVerificacionCreadaResult> {
  return await db.transaction().execute(async (trx) => {
    // 1. Validar existencia y estado del incidente con bloqueo pesimista (FOR UPDATE)
    const incidente = await trx
      .selectFrom("incidente")
      .select([
        "id",
        "codigo",
        "folio",
        "estado",
        "prioridad",
        "tipo_afectacion",
        "direccion_texto",
        "cuadrante_id",
      ])
      .where("id", "=", input.incidenteId)
      .forUpdate()
      .executeTakeFirst();

    if (!incidente) {
      throw new NotFoundError(`Incidente con ID '${input.incidenteId}' no encontrado.`);
    }

    if (incidente.estado !== "DERIVADO_CUADRANTE") {
      throw new ConflictError(
        `El incidente se encuentra en estado '${incidente.estado}', por lo que no puede ser asignado a una patrulla verificadora. Solo se pueden verificar incidentes derivados a cuadrante ('DERIVADO_CUADRANTE').`
      );
    }

    // Validar que no posea ya una misión activa en curso o pendiente de confirmación
    const misionActiva = await trx
      .selectFrom("mision")
      .select(["id", "codigo", "estado"])
      .where("incidente_id", "=", input.incidenteId)
      .where("estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
      .executeTakeFirst();

    if (misionActiva) {
      throw new ConflictError(
        `El incidente ya posee una misión activa (${misionActiva.codigo} en estado '${misionActiva.estado}').`
      );
    }

    // 2. Bloqueo y actualización atómica de la patrulla verificadora
    const patrullaActualizada = await trx
      .updateTable("patrulla_verificadora")
      .set({
        estado: "EN_VERIFICACION",
        actualizado_en: new Date(),
      })
      .where("id", "=", input.patrullaId)
      .where("estado", "=", "DISPONIBLE")
      .where("eliminado_en", "is", null)
      .returning(["id", "nombre", "estado", "cuadrante_id", "usuario_lider_id"])
      .executeTakeFirst();

    if (!patrullaActualizada) {
      // Diferenciar entre inexistencia y conflicto concurrente
      const patrullaExistente = await trx
        .selectFrom("patrulla_verificadora")
        .select(["id", "nombre", "estado", "eliminado_en"])
        .where("id", "=", input.patrullaId)
        .executeTakeFirst();

      if (!patrullaExistente || patrullaExistente.eliminado_en !== null) {
        throw new NotFoundError(
          `Patrulla verificadora con ID '${input.patrullaId}' no existe o ha sido desactivada.`
        );
      }

      throw new ConflictError(
        `La patrulla verificadora '${patrullaExistente.nombre}' ya no se encuentra en estado 'DISPONIBLE' (estado actual: '${patrullaExistente.estado}').`
      );
    }

    // 3. Generar código correlativo único secuencial protegido contra colisiones concurrentes (advisory lock)
    await sql`SELECT pg_advisory_xact_lock(hashtext('mision_codigo_seq'))`.execute(trx);

    const year = new Date().getFullYear();
    const prefijo = `MIS-${year}-`;

    const ultimaMision = await trx
      .selectFrom("mision")
      .select("codigo")
      .where("codigo", "like", `${prefijo}%`)
      .orderBy("codigo", "desc")
      .limit(1)
      .executeTakeFirst();

    let correlativo = 1;
    if (ultimaMision?.codigo) {
      const partes = ultimaMision.codigo.split("-");
      const num = parseInt(partes[2] || "0", 10);
      if (!isNaN(num) && num >= 1) {
        correlativo = num + 1;
      }
    }
    const codigo = `${prefijo}${String(correlativo).padStart(4, "0")}`;

    // 4. Crear registro en la tabla mision (fecha_inicio en null para estado DESPACHADA)
    const titulo = input.titulo?.trim() || `Verificación de Incidente ${incidente.codigo}`;
    const descripcion = input.descripcion?.trim() || null;
    const prioridad = (input.prioridad || incidente.prioridad || "MEDIA") as "BAJA" | "MEDIA" | "ALTA" | "CRITICA";

    const nuevaMision = await trx
      .insertInto("mision")
      .values({
        codigo,
        titulo,
        descripcion,
        tipo_mision: "VERIFICACION",
        estado: "DESPACHADA",
        prioridad,
        incidente_id: input.incidenteId,
        patrulla_id: input.patrullaId,
        encargado_id: operadorId,
        creado_por_id: operadorId,
        fecha_inicio: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 5. Actualizar incidente a VERIFICANDO validando que se mantenga en DERIVADO_CUADRANTE
    const incidenteActualizado = await trx
      .updateTable("incidente")
      .set({
        estado: "VERIFICANDO",
        actualizado_en: new Date(),
      })
      .where("id", "=", input.incidenteId)
      .where("estado", "=", "DERIVADO_CUADRANTE")
      .returning(["id", "codigo", "codigo_seguimiento", "estado", "prioridad"])
      .executeTakeFirst();

    if (!incidenteActualizado) {
      throw new ConflictError(
        `El incidente con ID '${input.incidenteId}' ya no se encuentra en estado 'DERIVADO_CUADRANTE' (fue modificado concurrentemente).`
      );
    }

    // 6. Registrar hito inicial en mision_hito
    const hitoInicial = await trx
      .insertInto("mision_hito")
      .values({
        mision_id: nuevaMision.id,
        hito: "DESPACHADA",
        descripcion: `Misión de verificación asignada y despachada a la patrulla ${patrullaActualizada.nombre}.`,
        registrado_por_id: operadorId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 7. Crear registro inicial de notificación en estado PENDIENTE_ENVIO
    const notificacionInicial = await crearNotificacionMisionRepo(
      nuevaMision.id,
      input.patrullaId,
      trx
    );

    return {
      mision: {
        id: nuevaMision.id,
        codigo: nuevaMision.codigo,
        titulo: nuevaMision.titulo,
        descripcion: nuevaMision.descripcion,
        tipoMision: nuevaMision.tipo_mision as MisionVerificacionCreadaResult["mision"]["tipoMision"],
        estado: nuevaMision.estado as MisionVerificacionCreadaResult["mision"]["estado"],
        prioridad: nuevaMision.prioridad as MisionVerificacionCreadaResult["mision"]["prioridad"],
        incidenteId: input.incidenteId,
        patrullaId: input.patrullaId,
        encargadoId: nuevaMision.encargado_id,
        fechaInicio: nuevaMision.fecha_inicio ? new Date(nuevaMision.fecha_inicio).toISOString() : null,
        creadoEn: new Date(nuevaMision.creado_en).toISOString(),
      },
      incidente: {
        id: incidenteActualizado.id,
        codigo: incidenteActualizado.codigo,
        codigoSeguimiento: incidenteActualizado.codigo_seguimiento ?? null,
        folio: incidente.folio ?? null,
        tipoAfectacion: incidente.tipo_afectacion ?? null,
        direccion: incidente.direccion_texto ?? null,
        estado: incidenteActualizado.estado,
        prioridad: incidenteActualizado.prioridad,
      },
      patrulla: {
        id: patrullaActualizada.id,
        nombre: patrullaActualizada.nombre,
        estado: patrullaActualizada.estado,
        cuadranteId: patrullaActualizada.cuadrante_id,
        usuarioLiderId: patrullaActualizada.usuario_lider_id,
      },
      hitoInicial: {
        id: hitoInicial.id,
        hito: hitoInicial.hito,
        descripcion: hitoInicial.descripcion,
        creadoEn: new Date(hitoInicial.creado_en).toISOString(),
      },
      notificacion: notificacionInicial,
    };
  });
}

// ========================================================
// HU-21: Asignar Cuadrilla a Incidente y Liberar Patrulla
// ========================================================

export interface EstadoOperativoIncidenteResult {
  cuadrillaAceptada: boolean;
  tieneMisionEnCurso: boolean;
  faenasCuadrillaCompletadas: boolean;
  apoyoSolicitado: boolean;
  requiereCuadrillaAdicional: boolean;
  detalleApoyoRequerido: string | null;
}

async function calcularEstadoOperativoIncidenteEnTrx(
  trx: MisionTrx,
  incidenteId: string,
  fallback?: Partial<EstadoOperativoIncidenteResult>
): Promise<EstadoOperativoIncidenteResult> {
  const defaults: EstadoOperativoIncidenteResult = {
    cuadrillaAceptada: fallback?.cuadrillaAceptada ?? false,
    tieneMisionEnCurso: fallback?.tieneMisionEnCurso ?? false,
    faenasCuadrillaCompletadas: fallback?.faenasCuadrillaCompletadas ?? false,
    apoyoSolicitado: fallback?.apoyoSolicitado ?? false,
    requiereCuadrillaAdicional: fallback?.requiereCuadrillaAdicional ?? false,
    detalleApoyoRequerido: fallback?.detalleApoyoRequerido ?? null,
  };

  if (typeof trx.selectFrom !== "function") {
    return defaults;
  }

  const incidenteRow = await trx
    .selectFrom("incidente")
    .select(["estado"])
    .where("id", "=", incidenteId)
    .executeTakeFirst();
  const incidenteEstado =
    typeof incidenteRow?.estado === "string"
      ? incidenteRow.estado.toUpperCase()
      : null;
  const esIncidenteTerminal =
    incidenteEstado === "RESUELTO" || incidenteEstado === "NO_ABORDABLE";

  const misionesRaw = await trx
    .selectFrom("mision")
    .select(["id", "tipo_mision", "estado", "cuadrilla_id", "creado_en"])
    .where("incidente_id", "=", incidenteId)
    .execute();

  const misionesIncidente = Array.isArray(misionesRaw) ? misionesRaw : [];
  if (misionesIncidente.length === 0) {
    return defaults;
  }

  const misionesCuadrilla = misionesIncidente.filter(
    (m) => Boolean(m.cuadrilla_id) && m.tipo_mision !== "VERIFICACION"
  );

  const cuadrillaAceptada = misionesCuadrilla.some(
    (m) => m.estado === "EN_CURSO" || m.estado === "COMPLETADA"
  );
  const tieneMisionEnCurso = misionesIncidente.some(
    (m) => m.estado === "EN_CURSO"
  );
  const tieneCuadrillaActiva = misionesCuadrilla.some((m) =>
    ["PLANIFICADA", "DESPACHADA", "EN_CURSO"].includes(m.estado)
  );
  const tieneCuadrillaCompletada = misionesCuadrilla.some(
    (m) => m.estado === "COMPLETADA"
  );
  const faenasCuadrillaCompletadas = Boolean(
    (tieneCuadrillaCompletada || fallback?.faenasCuadrillaCompletadas) &&
      !tieneCuadrillaActiva
  );

  if (esIncidenteTerminal) {
    return {
      cuadrillaAceptada,
      tieneMisionEnCurso,
      faenasCuadrillaCompletadas,
      apoyoSolicitado: false,
      requiereCuadrillaAdicional: false,
      detalleApoyoRequerido: null,
    };
  }

  const filasApoyo = await trx
    .selectFrom("reporte_terreno")
    .innerJoin("mision", "mision.id", "reporte_terreno.mision_id")
    .select([
      "reporte_terreno.id",
      "reporte_terreno.mision_id",
      "reporte_terreno.tipo_reporte",
      "reporte_terreno.version_reporte",
      "reporte_terreno.requiere_apoyo_adicional",
      "reporte_terreno.requiere_cuadrilla_adicional",
      "reporte_terreno.detalle_apoyo_requerido",
      "reporte_terreno.creado_en",
      "mision.estado as mision_estado",
    ])
    .where("mision.incidente_id", "=", incidenteId)
    .where("mision.cuadrilla_id", "is not", null)
    .where("mision.tipo_mision", "<>", "VERIFICACION")
    .where("reporte_terreno.tipo_reporte", "in", [
      "SOLICITUD_APOYO",
      "REPORTE_CUADRILLA",
    ])
    .orderBy("reporte_terreno.creado_en", "desc")
    .execute();

  const reportesFlujo = Array.isArray(filasApoyo) ? filasApoyo : [];
  const reportesCierreApagado = reportesFlujo.filter(
    (r) => !r.requiere_apoyo_adicional
  );

  const misionesCuadrillaValidas = misionesCuadrilla.filter(
    (m) => m.estado !== "RECHAZADA" && m.estado !== "CANCELADA"
  );
  const reporteApoyoActivo = reportesFlujo.find((rt) => {
    if (rt.tipo_reporte !== "SOLICITUD_APOYO" || !rt.requiere_apoyo_adicional) {
      return false;
    }
    if (
      rt.mision_estado &&
      ["COMPLETADA", "CANCELADA", "RECHAZADA"].includes(rt.mision_estado)
    ) {
      return false;
    }
    const tsReporte = new Date(rt.creado_en).getTime();
    const versionRt = Number(rt.version_reporte ?? 1);
    const apagadoPosterior = reportesCierreApagado.some((rt2) => {
      const ts2 = new Date(rt2.creado_en).getTime();
      if (ts2 > tsReporte) return true;
      return (
        rt2.mision_id === rt.mision_id &&
        Number(rt2.version_reporte ?? 1) > versionRt
      );
    });
    if (apagadoPosterior) return false;

    return !misionesCuadrillaValidas.some(
      (m2) => new Date(m2.creado_en).getTime() > tsReporte
    );
  });

  const apoyoSolicitado = Boolean(reporteApoyoActivo);
  const requiereCuadrillaAdicional = apoyoSolicitado
    ? Boolean(reporteApoyoActivo?.requiere_cuadrilla_adicional)
    : false;
  const detalleApoyoRequerido = apoyoSolicitado
    ? (reporteApoyoActivo?.detalle_apoyo_requerido ?? null)
    : null;

  return {
    cuadrillaAceptada,
    tieneMisionEnCurso,
    faenasCuadrillaCompletadas,
    apoyoSolicitado,
    requiereCuadrillaAdicional,
    detalleApoyoRequerido,
  };
}

export interface AsignarCuadrillaResult {
  mision: {
    id: string;
    codigo: string;
    titulo: string;
    descripcion: string | null;
    tipoMision: "ATENCION_CUADRILLA";
    estado: "DESPACHADA";
    prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
    incidenteId: string;
    cuadrillaId: string;
    encargadoId: string | null;
    creadoPorId: string;
    fechaInicio: string | null;
    creadoEn: string;
  };
  cuadrilla: {
    id: string;
    nombre: string;
    estado: "EN_MISION";
    cuadranteId?: string | null;
  };
  incidente: {
    id: string;
    codigo: string;
    codigoSeguimiento?: string | null;
    folio?: string | null;
    tipoAfectacion?: string | null;
    direccion?: string | null;
    estado: "EN_ATENCION";
    prioridad: string;
  };
  notificacion?: NotificacionMisionDetalle;
  patrullaLiberada: {
    id: string;
    nombre: string;
    estado: "DISPONIBLE";
    misionPreviaId?: string | null;
  } | null;
  hitoCuadrilla: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    creadoEn: string;
  };
  hitoPatrulla: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    creadoEn: string;
  } | null;
  recursosAdicionalesAsignados?: Array<{
    id: string;
    nombre: string;
    cantidadAsignada: number;
    cantidadEnUsoActual: number;
    estado: string;
  }>;
  estadoOperativoIncidente?: EstadoOperativoIncidenteResult;
}

/**
 * Sincroniza la disponibilidad operativa de la dotación humana de una cuadrilla.
 *
 * Cuando una cuadrilla es despachada a terreno, su dotación (integrantes activos de
 * `cuadrilla_personal` y el delegado de la cuadrilla) debe quedar en estado 'en_mision',
 * que es el atributo que consume la vista de personal del SGRAI
 * (`usuario.estado_operativo`, única fuente de verdad desde la migración 025).
 *
 * Reglas:
 * - Solo se actualizan usuarios activos.
 * - No se sobrescriben estados no operativos ('licencia', 'descanso', 'inactivo').
 * - No se altera `personal.disponible_terreno` (aptitud para terreno, no disponibilidad).
 */
export async function marcarDotacionCuadrillaEnMision(
  trx: MisionTrx,
  cuadrillaId: string,
  usuarioDelegadoId: string | null
): Promise<void> {
  // 1. Integrantes activos de la cuadrilla
  await trx
    .updateTable("usuario")
    .set({
      estado_operativo: "en_mision",
      actualizado_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("activo", "=", true)
    .where("estado_operativo", "in", ["disponible", "en_mision"])
    .where(
      "id",
      "in",
      trx
        .selectFrom("cuadrilla_personal")
        .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
        .select("personal.usuario_id")
        .where("cuadrilla_personal.cuadrilla_id", "=", cuadrillaId)
        .where("cuadrilla_personal.activo", "=", true)
        .where("cuadrilla_personal.desvinculado_en", "is", null)
    )
    .execute();

  // 2. Delegado de la cuadrilla (puede no estar registrado en cuadrilla_personal)
  if (usuarioDelegadoId) {
    await trx
      .updateTable("usuario")
      .set({
        estado_operativo: "en_mision",
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", usuarioDelegadoId)
      .where("activo", "=", true)
      .where("estado_operativo", "in", ["disponible", "en_mision"])
      .execute();
  }
}

export async function asignarCuadrillaIncidenteRepo(
  input: AsignarCuadrillaMisionInput,
  usuarioId: string
): Promise<AsignarCuadrillaResult> {
  return await db.transaction().execute(async (trx) => {
    // 1. Bloqueo pesimista en lecturas iniciales (BUG-H21-API-01)
    const incidente = await trx
      .selectFrom("incidente")
      .select([
        "id",
        "codigo",
        "folio",
        "estado",
        "prioridad",
        "cuadrante_id",
        "tipo_afectacion",
        "direccion_texto",
      ])
      .where("id", "=", input.incidenteId)
      .forUpdate()
      .executeTakeFirst();

    if (!incidente) {
      throw new NotFoundError("No se encontró ningún incidente con el identificador proporcionado.");
    }

    if (
      incidente.estado !== "REPORTADO" &&
      incidente.estado !== "DERIVADO_CUADRANTE" &&
      incidente.estado !== "VERIFICANDO" &&
      incidente.estado !== "EN_ATENCION"
    ) {
      throw new ConflictError(
        `El incidente no puede ser asignado a cuadrilla porque su estado actual es '${incidente.estado}'. Solo se pueden despachar cuadrillas a incidentes en estado 'REPORTADO', 'DERIVADO_CUADRANTE', 'VERIFICANDO' o 'EN_ATENCION'.`
      );
    }

    const esApoyoEnAtencion = incidente.estado === "EN_ATENCION";

    // 2. Bloqueo pesimista y validación de cuadrilla activa (BUG-H21-API-01, BUG-H21-API-02)
    const cuadrilla = await trx
      .selectFrom("cuadrilla")
      .select(["id", "nombre", "estado", "cuadrante_id", "usuario_delegado_id"])
      .where("id", "=", input.cuadrillaId)
      .where("eliminado_en", "is", null)
      .where("activo", "=", true)
      .forUpdate()
      .executeTakeFirst();

    if (!cuadrilla) {
      throw new NotFoundError("No se encontró ninguna cuadrilla con el identificador proporcionado.");
    }

    if (cuadrilla.estado !== "DISPONIBLE") {
      throw new ConflictError(
        `La cuadrilla '${cuadrilla.nombre}' no está disponible para asignación (estado actual: '${cuadrilla.estado}'). Solo cuadrillas en estado 'DISPONIBLE' pueden ser despachadas.`
      );
    }

    // 3. Buscar si el incidente tiene una misión de verificación activa y patrulla asignada
    const misionVerificacionActiva = await trx
      .selectFrom("mision")
      .innerJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
      .select([
        "mision.id as mision_id",
        "mision.codigo as mision_codigo",
        "mision.estado as mision_estado",
        "mision.prioridad as mision_prioridad",
        "patrulla_verificadora.id as patrulla_id",
        "patrulla_verificadora.nombre as patrulla_nombre",
        "patrulla_verificadora.estado as patrulla_estado",
      ])
      .where("mision.incidente_id", "=", input.incidenteId)
      .where("mision.tipo_mision", "=", "VERIFICACION")
      .where("mision.estado", "in", ["DESPACHADA", "EN_CURSO", "COMPLETADA"])
      .orderBy("mision.creado_en", "desc")
      .executeTakeFirst();

    // 3.1. Validación previa: Si está VERIFICANDO y hay patrulla asignada, debe existir reporte técnico de terreno
    if (misionVerificacionActiva && incidente.estado === "VERIFICANDO") {
      const reporteTerreno = await trx
        .selectFrom("reporte_terreno")
        .select("id")
        .where("mision_id", "=", misionVerificacionActiva.mision_id)
        .executeTakeFirst();

      const hitoEvaluacion = await trx
        .selectFrom("mision_hito")
        .select("id")
        .where("mision_id", "=", misionVerificacionActiva.mision_id)
        .where("hito", "in", [
          "EVALUACION_COMPLETADA",
          "REPORTE_EMITIDO",
          "VERIFICACION_COMPLETADA",
          "EVALUACION_FINALIZADA",
          "REPORTE_TERRENO_REGISTRADO",
        ])
        .executeTakeFirst();

      if (!reporteTerreno && !hitoEvaluacion) {
        throw new ConflictError(
          `No es posible despachar una cuadrilla operativa: la patrulla verificadora asignada ('${misionVerificacionActiva.patrulla_nombre}') aún no ha finalizado la evaluación técnica en terreno.`,
          "VERIFICACION_EN_CURSO",
          {
            incidenteId: input.incidenteId,
            misionVerificacionId: misionVerificacionActiva.mision_id,
            patrullaId: misionVerificacionActiva.patrulla_id,
            patrullaNombre: misionVerificacionActiva.patrulla_nombre,
            estadoMision: misionVerificacionActiva.mision_estado,
          }
        );
      }
    }

    // 4. Determinar prioridad: heredar de misión de verificación activa o incidente
    const prioridadFinal = (
      input.prioridad ??
      misionVerificacionActiva?.mision_prioridad ??
      incidente.prioridad ??
      "MEDIA"
    ) as "BAJA" | "MEDIA" | "ALTA" | "CRITICA";

    // 5. Generar código correlativo de misión protegido contra colisiones concurrentes (advisory lock) (BUG-H21-API-01)
    await sql`SELECT pg_advisory_xact_lock(hashtext('mision_codigo_seq'))`.execute(trx);

    const year = new Date().getFullYear();
    const prefijo = `MIS-${year}-`;

    const ultimaMision = await trx
      .selectFrom("mision")
      .select("codigo")
      .where("codigo", "like", `${prefijo}%`)
      .orderBy("codigo", "desc")
      .limit(1)
      .executeTakeFirst();

    let correlativo = 1;
    if (ultimaMision?.codigo) {
      const partes = ultimaMision.codigo.split("-");
      const num = parseInt(partes[2] || "0", 10);
      if (!isNaN(num) && num >= 1) {
        correlativo = num + 1;
      }
    }
    const nuevoCodigo = `${prefijo}${String(correlativo).padStart(4, "0")}`;
    const tituloFinal =
      input.titulo?.trim() ||
      (esApoyoEnAtencion
        ? `Apoyo táctico - Incidente ${incidente.codigo}`
        : `Atención táctica - Incidente ${incidente.codigo}`);

    // 6. Crear misión para la cuadrilla (DESPACHADA, fecha_inicio = null)
    const nuevaMision = await trx
      .insertInto("mision")
      .values({
        codigo: nuevoCodigo,
        titulo: tituloFinal,
        descripcion: input.descripcion?.trim() || null,
        tipo_mision: "ATENCION_CUADRILLA",
        estado: "DESPACHADA",
        prioridad: prioridadFinal,
        incidente_id: input.incidenteId,
        cuadrilla_id: input.cuadrillaId,
        encargado_id: usuarioId,
        creado_por_id: usuarioId,
        fecha_inicio: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 7. Transición atómica de cuadrilla a 'EN_MISION' con precondición de estado (BUG-H21-API-01)
    const cuadrillaActualizada = await trx
      .updateTable("cuadrilla")
      .set({
        estado: "EN_MISION",
        actualizado_en: sql`CURRENT_TIMESTAMP`,
        actualizado_por_id: usuarioId,
      })
      .where("id", "=", input.cuadrillaId)
      .where("estado", "=", "DISPONIBLE")
      .returning("id")
      .executeTakeFirst();

    if (!cuadrillaActualizada) {
      throw new ConflictError(
        `La cuadrilla '${cuadrilla.nombre}' ya fue asignada concurrentemente a otra misión.`
      );
    }

    // 7.1. Sincronizar la disponibilidad de la dotación humana de la cuadrilla ('en_mision')
    await marcarDotacionCuadrillaEnMision(
      trx,
      input.cuadrillaId,
      cuadrilla.usuario_delegado_id
    );

    // 7.2. Asignar recursos adicionales permanentes a la dotación activa de la cuadrilla (HU-44)
    const recursosAdicionalesAsignados: NonNullable<
      AsignarCuadrillaResult["recursosAdicionalesAsignados"]
    > = [];
    const recursosAdicionalesInput = input.recursosAdicionales ?? [];
    if (recursosAdicionalesInput.length > 0) {
      const vistos = new Set<string>();
      for (const item of recursosAdicionalesInput) {
        if (vistos.has(item.recursoId)) {
          throw new BadRequestError(
            "No se permiten recursos duplicados en el listado de recursos adicionales."
          );
        }
        vistos.add(item.recursoId);
      }

      const itemsOrdenados = [...recursosAdicionalesInput].sort((a, b) =>
        a.recursoId.localeCompare(b.recursoId)
      );

      for (const item of itemsOrdenados) {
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
          ])
          .where("id", "=", item.recursoId)
          .where("eliminado_en", "is", null)
          .forUpdate()
          .executeTakeFirst();

        if (!recurso) {
          throw new NotFoundError(
            `No se encontró ningún recurso activo con el identificador '${item.recursoId}'.`
          );
        }

        if (
          recurso.estado === "EN_MANTENCION" ||
          recurso.estado === "NO_DISPONIBLE"
        ) {
          throw new ConflictError(
            `El recurso adicional '${recurso.nombre}' no se encuentra operable para asignación (estado actual: '${recurso.estado}').`
          );
        }

        if (recurso.es_individual && item.cantidad > 1) {
          throw new BadRequestError(
            `El recurso individual o vehículo '${recurso.nombre}' solo admite una cantidad de 1 unidad.`
          );
        }

        const cantidadInventario = Number(recurso.cantidad_inventario);
        const cantidadEnUso = Number(recurso.cantidad_en_uso ?? 0);
        const cantidadMinima = Number(recurso.cantidad_minima ?? 0);

        // Detectar si el recurso proviene de una asignación temporal activa hacia el cuadrante del incidente
        let asignacionTemporal = null as null | {
          id: string;
          cantidad_asignada: number;
          cantidad_en_cuadrilla: number;
          cantidad_consumida: number;
        };

        if (item.asignacionTemporalId) {
          const atr = await trx
            .selectFrom("asignacion_temporal_recurso")
            .select([
              "id",
              "cantidad_asignada",
              "cantidad_en_cuadrilla",
              "cantidad_consumida",
              "recurso_id",
              "cuadrante_destino_id",
              "estado",
            ])
            .where("id", "=", item.asignacionTemporalId)
            .forUpdate()
            .executeTakeFirst();

          if (!atr || atr.recurso_id !== item.recursoId) {
            throw new NotFoundError(
              `La asignación temporal '${item.asignacionTemporalId}' no existe o no corresponde al recurso '${recurso.nombre}'.`
            );
          }
          if (!["ACTIVA", "EN_CUADRILLA"].includes(atr.estado)) {
            throw new ConflictError(
              `La asignación temporal del recurso '${recurso.nombre}' ya no está activa.`
            );
          }
          if (incidente.cuadrante_id && atr.cuadrante_destino_id !== incidente.cuadrante_id) {
            throw new ConflictError(
              `El préstamo temporal de '${recurso.nombre}' pertenece a otro cuadrante distinto al del incidente.`
            );
          }
          asignacionTemporal = atr;
        } else if (incidente.cuadrante_id) {
          const atrAuto = await trx
            .selectFrom("asignacion_temporal_recurso")
            .select([
              "id",
              "cantidad_asignada",
              "cantidad_en_cuadrilla",
              "cantidad_consumida",
            ])
            .where("recurso_id", "=", item.recursoId)
            .where("incidente_id", "=", input.incidenteId)
            .where("cuadrante_destino_id", "=", incidente.cuadrante_id)
            .where("estado", "in", ["ACTIVA", "EN_CUADRILLA"])
            .where(
              sql<boolean>`(cantidad_asignada - cantidad_en_cuadrilla - cantidad_consumida) > 0`
            )
            .orderBy("asignado_en", "asc")
            .forUpdate()
            .executeTakeFirst();
          if (atrAuto) {
            asignacionTemporal = atrAuto;
          }
        }

        if (asignacionTemporal) {
          const saldoPrestamo = Math.max(
            0,
            Number(asignacionTemporal.cantidad_asignada) -
              Number(asignacionTemporal.cantidad_en_cuadrilla) -
              Number(asignacionTemporal.cantidad_consumida)
          );
          if (item.cantidad > saldoPrestamo) {
            throw new ConflictError(
              `Cantidad superior al saldo disponible del préstamo temporal para '${recurso.nombre}' (solicitado: ${item.cantidad}, disponible: ${saldoPrestamo}).`
            );
          }
        } else {
          const disponible = Math.max(0, cantidadInventario - cantidadEnUso);
          if (item.cantidad > disponible) {
            throw new ConflictError(
              `Stock insuficiente para el recurso adicional '${recurso.nombre}' (solicitado: ${item.cantidad}, disponible: ${disponible}).`
            );
          }
        }

        if (recurso.es_individual) {
          const asignacionIndividualExistente = await trx
            .selectFrom("cuadrilla_recurso")
            .innerJoin("cuadrilla", "cuadrilla.id", "cuadrilla_recurso.cuadrilla_id")
            .select([
              "cuadrilla.id as cuadrilla_id",
              "cuadrilla.nombre as cuadrilla_nombre",
            ])
            .where("cuadrilla_recurso.recurso_id", "=", item.recursoId)
            .where("cuadrilla_recurso.activo", "=", true)
            .where("cuadrilla_recurso.desvinculado_en", "is", null)
            .where("cuadrilla.activo", "=", true)
            .where("cuadrilla.eliminado_en", "is", null)
            .executeTakeFirst();

          if (asignacionIndividualExistente) {
            if (asignacionIndividualExistente.cuadrilla_id === input.cuadrillaId) {
              throw new ConflictError(
                `El recurso individual '${recurso.nombre}' ya forma parte de la dotación activa de esta cuadrilla.`
              );
            }
            throw new ConflictError(
              `El recurso individual '${recurso.nombre}' ya se encuentra asignado a otra cuadrilla operativa ('${asignacionIndividualExistente.cuadrilla_nombre}').`
            );
          }
        }

        const asignacionActual = await trx
          .selectFrom("cuadrilla_recurso")
          .select(["id", "cantidad_asignada"])
          .where("cuadrilla_id", "=", input.cuadrillaId)
          .where("recurso_id", "=", item.recursoId)
          .where("activo", "=", true)
          .where("desvinculado_en", "is", null)
          .forUpdate()
          .executeTakeFirst();

        let cantidadAsignadaFinal = item.cantidad;
        if (asignacionActual) {
          cantidadAsignadaFinal =
            Number(asignacionActual.cantidad_asignada) + item.cantidad;
          await trx
            .updateTable("cuadrilla_recurso")
            .set({
              cantidad_asignada: cantidadAsignadaFinal,
              ...(asignacionTemporal ? { asignacion_temporal_id: asignacionTemporal.id } : {}),
            })
            .where("id", "=", asignacionActual.id)
            .execute();
        } else {
          await trx
            .insertInto("cuadrilla_recurso")
            .values({
              cuadrilla_id: input.cuadrillaId,
              recurso_id: item.recursoId,
              cantidad_asignada: item.cantidad,
              asignacion_temporal_id: asignacionTemporal?.id ?? null,
              activo: true,
              desvinculado_en: null,
            })
            .execute();
        }

        let nuevoEnUso = cantidadEnUso;
        let nuevoEstado = recurso.estado as EstadoRecurso;

        if (asignacionTemporal) {
          // No duplicar la reserva en recurso.cantidad_en_uso (ya reservado al aprobar el préstamo)
          await trx
            .updateTable("asignacion_temporal_recurso")
            .set({
              cantidad_en_cuadrilla: Number(asignacionTemporal.cantidad_en_cuadrilla) + item.cantidad,
              cuadrilla_id: input.cuadrillaId,
              mision_id: nuevaMision.id,
              estado: "EN_CUADRILLA",
            })
            .where("id", "=", asignacionTemporal.id)
            .execute();
        } else {
          nuevoEnUso = cantidadEnUso + item.cantidad;
          nuevoEstado = calcularDisponibilidadOperativa(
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
              actualizado_por_id: usuarioId,
              actualizado_en: sql`CURRENT_TIMESTAMP`,
            })
            .where("id", "=", item.recursoId)
            .execute();
        }

        recursosAdicionalesAsignados.push({
          id: recurso.id,
          nombre: recurso.nombre,
          cantidadAsignada: cantidadAsignadaFinal,
          cantidadEnUsoActual: nuevoEnUso,
          estado: nuevoEstado,
        });
      }
    }

    // 8. Transición atómica de incidente a 'EN_ATENCION' con precondición de estado (BUG-H21-API-01)
    // Incluye DERIVADO_CUADRANTE para permitir despacho directo de cuadrilla sobre incidentes derivados.
    const incidenteActualizado = await trx
      .updateTable("incidente")
      .set({
        estado: "EN_ATENCION",
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", input.incidenteId)
      .where("estado", "in", ["REPORTADO", "DERIVADO_CUADRANTE", "VERIFICANDO", "EN_ATENCION"])
      .returning(["id", "codigo", "codigo_seguimiento", "estado", "prioridad"])
      .executeTakeFirst();

    if (!incidenteActualizado) {
      throw new ConflictError(`El incidente ya fue actualizado concurrentemente a otro estado.`);
    }

    // 9. Registrar hito en mision_hito para la nueva misión de cuadrilla
    const hitoCuadrillaRow = await trx
      .insertInto("mision_hito")
      .values({
        mision_id: nuevaMision.id,
        hito: "CUADRILLA_DESPACHADA",
        descripcion: esApoyoEnAtencion
          ? "Cuadrilla adicional despachada a terreno para apoyo táctico del incidente"
          : "Cuadrilla despachada a terreno para resolución táctica del incidente",
        registrado_por_id: usuarioId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 9.1. Crear registro inicial de notificación para trazabilidad unificada de cuadrilla (HU-35 / HU-40)
    const notificacionInicial = await crearNotificacionMisionRepo(
      nuevaMision.id,
      { cuadrillaId: input.cuadrillaId },
      trx
    );

    // 10. Regla §3.2 ICS: Liberar patrulla verificadora y completar su misión si existía (BUG-H21-API-03)
    // Evitar re-liberar la patrulla si su misión de verificación ya estaba COMPLETADA y la patrulla DISPONIBLE
    let patrullaLiberada: AsignarCuadrillaResult["patrullaLiberada"] = null;
    let hitoPatrulla: AsignarCuadrillaResult["hitoPatrulla"] = null;

    if (
      misionVerificacionActiva &&
      (misionVerificacionActiva.mision_estado !== "COMPLETADA" ||
        misionVerificacionActiva.patrulla_estado !== "DISPONIBLE")
    ) {
      // a) Solo cerrar la misión de verificación previa e insertar hito si NO estaba ya COMPLETADA
      if (misionVerificacionActiva.mision_estado !== "COMPLETADA") {
        await trx
          .updateTable("mision")
          .set({
            estado: "COMPLETADA",
            fecha_cierre: sql`CURRENT_TIMESTAMP`,
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", misionVerificacionActiva.mision_id)
          .execute();

        const hitoPatrullaRow = await trx
          .insertInto("mision_hito")
          .values({
            mision_id: misionVerificacionActiva.mision_id,
            hito: "VERIFICACION_FINALIZADA",
            descripcion:
              "Misión de verificación concluida automáticamente por asignación y relevo de cuadrilla operativa",
            registrado_por_id: usuarioId,
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        hitoPatrulla = {
          id: hitoPatrullaRow.id,
          misionId: hitoPatrullaRow.mision_id,
          hito: hitoPatrullaRow.hito,
          descripcion: hitoPatrullaRow.descripcion,
          creadoEn: new Date(hitoPatrullaRow.creado_en).toISOString(),
        };
      }

      // b) Verificar si la patrulla tiene otra misión activa (DESPACHADA o EN_CURSO) en otro incidente
      const otraMisionActiva = await trx
        .selectFrom("mision")
        .select("id")
        .where("patrulla_id", "=", misionVerificacionActiva.patrulla_id)
        .where("id", "!=", misionVerificacionActiva.mision_id)
        .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
        .executeTakeFirst();

      // c) Liberar patrulla verificadora solo si no tiene otra misión activa y no está NO_DISPONIBLE
      if (!otraMisionActiva && misionVerificacionActiva.patrulla_estado !== "NO_DISPONIBLE") {
        await trx
          .updateTable("patrulla_verificadora")
          .set({
            estado: "DISPONIBLE",
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", misionVerificacionActiva.patrulla_id)
          .execute();

        patrullaLiberada = {
          id: misionVerificacionActiva.patrulla_id,
          nombre: misionVerificacionActiva.patrulla_nombre,
          estado: "DISPONIBLE",
          misionPreviaId: misionVerificacionActiva.mision_id,
        };
      }
    }

    const estadoOperativoIncidente = await calcularEstadoOperativoIncidenteEnTrx(
      trx,
      input.incidenteId,
      {
        cuadrillaAceptada: false,
        tieneMisionEnCurso: false,
        faenasCuadrillaCompletadas: false,
        apoyoSolicitado: false,
        requiereCuadrillaAdicional: false,
        detalleApoyoRequerido: null,
      }
    );

    return {
      mision: {
        id: nuevaMision.id,
        codigo: nuevaMision.codigo,
        titulo: nuevaMision.titulo,
        descripcion: nuevaMision.descripcion,
        tipoMision: "ATENCION_CUADRILLA",
        estado: "DESPACHADA",
        prioridad: nuevaMision.prioridad as "BAJA" | "MEDIA" | "ALTA" | "CRITICA",
        incidenteId: input.incidenteId,
        cuadrillaId: input.cuadrillaId,
        encargadoId: nuevaMision.encargado_id,
        creadoPorId: nuevaMision.creado_por_id,
        fechaInicio: nuevaMision.fecha_inicio ? new Date(nuevaMision.fecha_inicio).toISOString() : null,
        creadoEn: new Date(nuevaMision.creado_en).toISOString(),
      },
      cuadrilla: {
        id: cuadrilla.id,
        nombre: cuadrilla.nombre,
        estado: "EN_MISION",
        cuadranteId: cuadrilla.cuadrante_id,
      },
      incidente: {
        id: incidenteActualizado.id,
        codigo: incidenteActualizado.codigo,
        codigoSeguimiento: incidenteActualizado.codigo_seguimiento ?? null,
        folio: (incidente as { folio?: string | null }).folio ?? null,
        tipoAfectacion: incidente.tipo_afectacion ?? null,
        direccion:
          (incidente as { direccion_texto?: string | null }).direccion_texto ?? null,
        estado: "EN_ATENCION",
        prioridad: incidenteActualizado.prioridad,
      },
      notificacion: notificacionInicial,
      patrullaLiberada,
      hitoCuadrilla: {
        id: hitoCuadrillaRow.id,
        misionId: hitoCuadrillaRow.mision_id,
        hito: hitoCuadrillaRow.hito,
        descripcion: hitoCuadrillaRow.descripcion,
        creadoEn: new Date(hitoCuadrillaRow.creado_en).toISOString(),
      },
      hitoPatrulla,
      ...(recursosAdicionalesAsignados.length > 0
        ? { recursosAdicionalesAsignados }
        : {}),
      estadoOperativoIncidente,
    };
  });
}

// ========================================================
// HU-39: Informe Técnico de Verificación y Cierre de Misión
// ========================================================

export interface CrearReporteVerificacionResult {
  reporteTerreno: {
    id: string;
    misionId: string;
    tipoReporte: string;
    dictamen: DictamenVerificacion;
    motivoNoAbordable: string | null;
    requiereAsistenciaSocial: boolean;
    versionReporte: number;
    esRectificacion: boolean;
    etiquetaReporte: string;
    prioridadSugerida: PrioridadIncidente | null;
    prioridadAsignada: PrioridadIncidente | null;
    justificacionPrioridad: string | null;
    detallesEvaluacion: Record<string, unknown>;
    evaluador: {
      id: string;
      nombre: string;
      email: string;
      rut: string | null;
    };
    resumenTecnico: string;
    accionesRealizadas: string | null;
    requiereApoyoAdicional: boolean;
    danosEstimados: string | null;
    observaciones: string | null;
    personasAfectadas: number;
    estadoTerreno: string;
    adjuntos: Array<{
      id: string;
      nombreArchivo: string;
      url: string;
      tipoMime: string;
      tamanoBytes: number;
      creadoEn: string;
    }>;
    creadoEn: string;
    actualizadoEn: string;
  };
  mision: {
    id: string;
    codigo: string;
    titulo: string;
    tipoMision:
    | "VERIFICACION"
    | "ATENCION_CUADRILLA"
    | "PREVENCION"
    | "RECUPERACION"
    | "ASISTENCIA_SOCIAL";
    estado:
    | "PLANIFICADA"
    | "DESPACHADA"
    | "EN_CURSO"
    | "COMPLETADA"
    | "CANCELADA"
    | "RECHAZADA";
    prioridad: PrioridadIncidente;
    incidenteId: string | null;
    patrullaId: string | null;
    fechaInicio: string | null;
    fechaCierre: string;
    actualizadoEn: string;
  };
  patrulla: {
    id: string;
    nombre: string;
    estado: string;
    cuadranteId: string | null;
    usuarioLiderId: string | null;
  } | null;
  incidente: {
    id: string;
    codigo: string;
    codigoSeguimiento?: string | null;
    estado: string;
    prioridad: string;
    requiereAsistenciaSocial: boolean;
    fechaCierre: string | null;
    motivoNoAbordable: string | null;
  } | null;
  hito: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    registradoPorId: string | null;
    latitud: number | null;
    longitud: number | null;
    metadatos: Record<string, unknown> | null;
    creadoEn: string;
  };
  estadoOperativoIncidente?: EstadoOperativoIncidenteResult;
  devolucionTemporales?: ResultadoDevolucionTemporales;
}

function normalizarTextoOpcional(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio.length > 0 ? limpio : null;
}

function parsearObjetoJson(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (raw && typeof raw === "object") {
    return raw as Record<string, unknown>;
  }
  return {};
}

/**
 * HU-39 / HU-86 - Persiste el informe técnico de verificación en terreno y cierra la misión
 * inicial de patrullaje dentro de una transacción atómica Kysely:
 * 1. Valida que la misión exista, esté `EN_CURSO` y pertenezca a la patrulla del usuario (salvo Admin).
 * 2. Rescata `personas_afectadas` del reporte previo de evaluación de prioridad (HU-38) si no fue modificado.
 * 3. Crea el registro en `reporte_terreno` (`tipo_reporte = 'VERIFICACION_CIERRE'`, `evaluador_id = usuarioId`).
 * 4. Vincula adjuntos fotográficos si fueron enviados (sección preparada para HU-43).
 * 5. Actualiza `mision.estado = 'COMPLETADA'` y `mision.fecha_cierre = CURRENT_TIMESTAMP`.
 * 6. Libera `patrulla_verificadora.estado = 'DISPONIBLE'` si no tiene otra misión activa.
 * 7. Actualiza `incidente` (`NO_ABORDABLE` con `fecha_cierre` y `motivo_no_abordable`, o mantiene `VERIFICANDO`)
 *    y marca `incidente.requiere_asistencia_social = true` si el reporte solicita Ficha FIBE.
 * 8. Registra el hito `'VERIFICACION_COMPLETADA'` en `mision_hito`.
 */
export async function crearReporteVerificacionYCerrarMisionRepo(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: CrearReporteVerificacionInput
): Promise<CrearReporteVerificacionResult> {
  const ejecutarTransaccion = async (): Promise<CrearReporteVerificacionResult> => {
    return await db.transaction().execute(async (trx) => {
      // 1. Consultar misión, patrulla e incidente asociado
      const misionExistente = await trx
        .selectFrom("mision")
        .leftJoin(
          "patrulla_verificadora",
          "patrulla_verificadora.id",
          "mision.patrulla_id"
        )
        .leftJoin("incidente", "incidente.id", "mision.incidente_id")
        .select([
          "mision.id",
          "mision.codigo",
          "mision.titulo",
          "mision.tipo_mision",
          "mision.estado",
          "mision.prioridad",
          "mision.incidente_id",
          "mision.patrulla_id",
          "mision.fecha_inicio",
          "patrulla_verificadora.nombre as patrulla_nombre",
          "patrulla_verificadora.estado as patrulla_estado",
          "patrulla_verificadora.activo as patrulla_activo",
          "patrulla_verificadora.cuadrante_id as patrulla_cuadrante_id",
          "patrulla_verificadora.usuario_lider_id as patrulla_lider_id",
          "incidente.codigo as incidente_codigo",
          "incidente.estado as incidente_estado",
          "incidente.prioridad as incidente_prioridad",
          "incidente.prioridad_sugerida as incidente_prioridad_sugerida",
          "incidente.justificacion_prioridad as incidente_justificacion_prioridad",
          "incidente.requiere_asistencia_social as incidente_requiere_asistencia_social",
        ])
        .where("mision.id", "=", misionId)
        .forUpdate("mision")
        .executeTakeFirst();

      if (!misionExistente) {
        throw new NotFoundError(
          "No se encontró ninguna misión con el identificador proporcionado."
        );
      }

      // 2. Validar invariantes ICS de tipo de misión, patrulla e incidente asociado
      if (
        misionExistente.tipo_mision !== "VERIFICACION" ||
        !misionExistente.patrulla_id
      ) {
        throw new ConflictError(
          "La misión indicada no corresponde a una verificación con patrulla asignada."
        );
      }

      // 2b. Validar estado de la misión
      if (misionExistente.estado !== "EN_CURSO") {
        if (misionExistente.estado === "DESPACHADA") {
          throw new ConflictError(
            "La patrulla debe aceptar la misión asignada antes de poder enviar el informe técnico de verificación."
          );
        }
        if (misionExistente.estado === "COMPLETADA") {
          throw new ConflictError(
            "La misión ya fue completada y cerrada previamente."
          );
        }
        throw new ConflictError(
          `La misión se encuentra en estado '${misionExistente.estado}'. Solo se puede enviar el informe técnico de verificación en misiones activas en curso.`
        );
      }

      if (
        misionExistente.patrulla_activo === false ||
        misionExistente.patrulla_estado !== "EN_VERIFICACION"
      ) {
        throw new ConflictError(
          "La patrulla verificadora asignada no se encuentra activa o en estado 'EN_VERIFICACION'."
        );
      }

      if (
        misionExistente.incidente_id &&
        !["REPORTADO", "VERIFICANDO"].includes(
          String(misionExistente.incidente_estado)
        )
      ) {
        throw new ConflictError(
          `El incidente asociado no puede cerrarse por verificación porque su estado actual es '${misionExistente.incidente_estado}'.`
        );
      }

      // 3. Validar pertenencia del usuario a la patrulla asignada (salvo Administrador)
      if (!esAdmin) {
        const esLiderDirecto = misionExistente.patrulla_lider_id === usuarioId;
        if (!esLiderDirecto) {
          const integrante = await trx
            .selectFrom("patrulla_personal")
            .innerJoin("personal", "personal.id", "patrulla_personal.personal_id")
            .select("patrulla_personal.id")
            .where("patrulla_personal.patrulla_id", "=", misionExistente.patrulla_id)
            .where("personal.usuario_id", "=", usuarioId)
            .executeTakeFirst();

          if (!integrante) {
            throw new ForbiddenError(
              "No está autorizado para enviar el informe técnico ni cerrar una misión asignada a otra patrulla verificadora."
            );
          }
        }
      }

      // 4. Validar datos técnicos y reglas de negocio
      const dictamen = (input.dictamen ??
        input.dictamenAtencion ??
        input.dictamen_atencion) as DictamenVerificacion;

      const motivoLimpio = normalizarTextoOpcional(
        input.motivoNoAbordable ?? input.motivo_no_abordable
      );

      if (dictamen === "NO_ABORDABLE" && (!motivoLimpio || motivoLimpio.length < 15)) {
        throw new BadRequestError(
          "Cuando el dictamen es 'NO_ABORDABLE', el campo 'motivo_no_abordable' es obligatorio y debe contener al menos 15 caracteres."
        );
      }

      const resumenLimpio =
        normalizarTextoOpcional(input.resumenTecnico ?? input.resumen_tecnico) ?? "";
      if (dictamen !== "NO_ABORDABLE" && resumenLimpio.length < 10) {
        throw new BadRequestError(
          "El resumen técnico del siniestro es obligatorio y debe contener al menos 10 caracteres."
        );
      }

      const estadoTerrenoFinal =
        normalizarTextoOpcional(input.estadoTerreno ?? input.estado_terreno) ??
        "FINALIZADO";
      const danosEstimadosFinal = normalizarTextoOpcional(
        input.danosEstimados ?? input.danos_estimados
      );
      const observacionesFinal = normalizarTextoOpcional(input.observaciones);
      const accionesRealizadasFinal = normalizarTextoOpcional(
        input.accionesRealizadas ?? input.acciones_realizadas
      );
      const requiereAsistenciaSocialReportada = Boolean(
        input.requiereAsistenciaSocial ?? input.requiere_asistencia_social ?? false
      );
      const requiereApoyoAdicionalFinal = dictamen === "REQUIERE_CUADRILLA";

      // 5. Consultar reportes previos de la misión para versionado y rescate de personas_afectadas (HU-38)
      const reportesPrevios = await trx
        .selectFrom("reporte_terreno")
        .select([
          "id",
          "tipo_reporte",
          "personas_afectadas",
          "version_reporte",
          "detalles_evaluacion",
          "creado_en",
        ])
        .where("mision_id", "=", misionExistente.id)
        .orderBy("version_reporte", "desc")
        .orderBy("creado_en", "desc")
        .execute();

      const versionReporte = reportesPrevios.length + 1;
      const reportePrioridadPrevio =
        reportesPrevios.find(
          (r) => !r.tipo_reporte || r.tipo_reporte === "EVALUACION_PRIORIDAD"
        ) ?? reportesPrevios[0];

      const personasAfectadasPrevias = reportePrioridadPrevio
        ? Number(reportePrioridadPrevio.personas_afectadas ?? 0)
        : 0;

      const consolidadoFamilias =
        Array.isArray(input.familias) && input.familias.length > 0
          ? consolidarFamiliasCanonicas(
              input.familias as Array<Record<string, unknown>>
            )
          : null;

      const personasAfectadasInput =
        input.personasAfectadas ?? input.personas_afectadas;
      const tienePersonasAfectadasInput =
        personasAfectadasInput !== undefined && personasAfectadasInput !== null;
      const personasAfectadasFinal = consolidadoFamilias
        ? consolidadoFamilias.nucleoFamiliarTotal
        : tienePersonasAfectadasInput
          ? Number(personasAfectadasInput)
          : personasAfectadasPrevias;
      const personasAfectadasModificadas =
        consolidadoFamilias !== null
          ? consolidadoFamilias.nucleoFamiliarTotal !== personasAfectadasPrevias
          : tienePersonasAfectadasInput &&
            Number(personasAfectadasInput) !== personasAfectadasPrevias;

      const evaluacionPrioridadPreviaObj = reportePrioridadPrevio
        ? parsearObjetoJson(reportePrioridadPrevio.detalles_evaluacion)
        : null;

      const detallesEvaluacionPayload: Record<string, unknown> = {
        tipoReporte: "VERIFICACION_CIERRE",
        dictamen,
        motivoNoAbordable: dictamen === "NO_ABORDABLE" ? motivoLimpio : null,
        estadoTerreno: estadoTerrenoFinal,
        personasAfectadasPrevias,
        personasAfectadas: personasAfectadasFinal,
        personasAfectadasModificadas,
        requiereAsistenciaSocial: requiereAsistenciaSocialReportada,
        ...(consolidadoFamilias
          ? {
              familias: consolidadoFamilias.familias,
              familiasAfectadas: consolidadoFamilias.familiasAfectadas,
              nucleoFamiliarTotal: consolidadoFamilias.nucleoFamiliarTotal,
              cantidadNinos: consolidadoFamilias.cantidadNinos,
              cantidadAdultosMayores: consolidadoFamilias.cantidadAdultosMayores,
              personasDiscapacitadas: consolidadoFamilias.personasDiscapacitadas,
              personasElectrodependientes:
                consolidadoFamilias.personasElectrodependientes,
              mascotasAfectadas: consolidadoFamilias.mascotasAfectadas,
              nivelCompromisoVivienda: consolidadoFamilias.nivelCompromisoVivienda,
            }
          : {}),
        ...(evaluacionPrioridadPreviaObj
          ? { evaluacionPrioridadPrevia: evaluacionPrioridadPreviaObj }
          : {}),
      };

      // 6. Insertar reporte técnico en `reporte_terreno`
      const prioridadSugeridaInc =
        (misionExistente.incidente_prioridad_sugerida as PrioridadIncidente | null) ??
        null;
      const prioridadAsignadaInc =
        (misionExistente.incidente_prioridad as PrioridadIncidente | null) ??
        (misionExistente.prioridad as PrioridadIncidente | null) ??
        null;

      const reporteInsertado = await trx
        .insertInto("reporte_terreno")
        .values({
          mision_id: misionExistente.id,
          evaluador_id: usuarioId,
          tipo_reporte: "VERIFICACION_CIERRE",
          dictamen,
          motivo_no_abordable: dictamen === "NO_ABORDABLE" ? motivoLimpio : null,
          requiere_asistencia_social: requiereAsistenciaSocialReportada,
          version_reporte: versionReporte,
          es_rectificacion: false,
          prioridad_sugerida: prioridadSugeridaInc,
          prioridad_asignada: prioridadAsignadaInc,
          justificacion_prioridad:
            misionExistente.incidente_justificacion_prioridad ?? null,
          resumen_tecnico: resumenLimpio,
          acciones_realizadas: accionesRealizadasFinal,
          requiere_apoyo_adicional: requiereApoyoAdicionalFinal,
          danos_estimados: danosEstimadosFinal,
          observaciones: observacionesFinal,
          personas_afectadas: personasAfectadasFinal,
          estado_terreno: estadoTerrenoFinal,
          detalles_evaluacion: JSON.stringify(detallesEvaluacionPayload),
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // 7. Sección preparada para integración de evidencia fotográfica (HU-43)
      const adjuntosMapeados: CrearReporteVerificacionResult["reporteTerreno"]["adjuntos"] =
        [];
      const adjuntoIdsDirectos = input.adjuntoIds ?? input.adjunto_ids ?? [];
      const adjuntoIdsDesdeObjetos = (input.adjuntos ?? [])
        .map((a) => a.id)
        .filter((id): id is string => Boolean(id));
      const todosLosAdjuntoIds = Array.from(
        new Set([...adjuntoIdsDirectos, ...adjuntoIdsDesdeObjetos])
      );

      if (todosLosAdjuntoIds.length > 0) {
        const adjuntosExistentes = await trx
          .selectFrom("adjunto")
          .select(["id", "incidente_id", "reporte_terreno_id"])
          .where("id", "in", todosLosAdjuntoIds)
          .execute();

        const mapaExistentes = new Map(
          adjuntosExistentes.map((adj) => [adj.id, adj])
        );

        for (const reqId of todosLosAdjuntoIds) {
          const existente = mapaExistentes.get(reqId);
          if (!existente) {
            throw new NotFoundError(
              `El adjunto '${reqId}' no existe en el sistema.`
            );
          }
          if (existente.reporte_terreno_id !== null) {
            throw new ConflictError(
              `El adjunto '${reqId}' ya se encuentra vinculado a otro reporte de terreno.`
            );
          }
          if (
            existente.incidente_id !== null &&
            misionExistente.incidente_id &&
            existente.incidente_id !== misionExistente.incidente_id
          ) {
            throw new ForbiddenError(
              `El adjunto '${reqId}' pertenece a otro incidente y no puede vincularse a esta misión.`
            );
          }
        }

        const adjuntosVinculados = await trx
          .updateTable("adjunto")
          .set({
            reporte_terreno_id: reporteInsertado.id,
            ...(misionExistente.incidente_id
              ? { incidente_id: misionExistente.incidente_id }
              : {}),
          })
          .where("id", "in", todosLosAdjuntoIds)
          .returningAll()
          .execute();

        for (const adj of adjuntosVinculados) {
          adjuntosMapeados.push({
            id: adj.id,
            nombreArchivo: adj.nombre_archivo,
            url: adj.url,
            tipoMime: adj.tipo_mime,
            tamanoBytes: Number(adj.tamano_bytes),
            creadoEn: adj.creado_en
              ? new Date(adj.creado_en).toISOString()
              : new Date().toISOString(),
          });
        }
      }

      if (input.adjuntos && input.adjuntos.length > 0) {
        for (const adjInput of input.adjuntos) {
          if (adjInput.id) {
            continue;
          }
          const urlAdj = normalizarTextoOpcional(adjInput.url);
          if (!urlAdj) {
            throw new BadRequestError(
              "Cada adjunto nuevo debe incluir una URL válida."
            );
          }

          const nombreArchivo =
            normalizarTextoOpcional(
              adjInput.nombreArchivo ?? adjInput.nombre_archivo
            ) ?? "evidencia.jpg";
          const tipoMime =
            normalizarTextoOpcional(adjInput.tipoMime ?? adjInput.tipo_mime) ??
            "image/jpeg";
          const tamanoBytes = Number(
            adjInput.tamanoBytes ?? adjInput.tamano_bytes ?? 0
          );

          const adjCreado = await trx
            .insertInto("adjunto")
            .values({
              nombre_archivo: nombreArchivo,
              url: urlAdj,
              tipo_mime: tipoMime,
              tamano_bytes: tamanoBytes,
              aviso_id: null,
              incidente_id: misionExistente.incidente_id ?? null,
              reporte_terreno_id: reporteInsertado.id,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

          adjuntosMapeados.push({
            id: adjCreado.id,
            nombreArchivo: adjCreado.nombre_archivo,
            url: adjCreado.url,
            tipoMime: adjCreado.tipo_mime,
            tamanoBytes: Number(adjCreado.tamano_bytes),
            creadoEn: adjCreado.creado_en
              ? new Date(adjCreado.creado_en).toISOString()
              : new Date().toISOString(),
          });
        }
      }

      // 8. Transicionar atómicamente `mision.estado = 'COMPLETADA'` con `fecha_cierre = CURRENT_TIMESTAMP`
      const misionActualizada = await trx
        .updateTable("mision")
        .set({
          estado: "COMPLETADA",
          fecha_cierre: sql`CURRENT_TIMESTAMP`,
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", misionId)
        .where("estado", "=", "EN_CURSO")
        .returningAll()
        .executeTakeFirst();

      if (!misionActualizada) {
        throw new ConflictError(
          "La misión fue modificada o cerrada concurrentemente por otro proceso."
        );
      }

      // 9. Liberar patrulla verificadora a `DISPONIBLE` si no posee otra misión activa
      let patrullaResultado: CrearReporteVerificacionResult["patrulla"] =
        misionExistente.patrulla_id
          ? {
            id: misionExistente.patrulla_id,
            nombre: misionExistente.patrulla_nombre ?? "Patrulla Verificadora",
            estado: misionExistente.patrulla_estado ?? "EN_VERIFICACION",
            cuadranteId: misionExistente.patrulla_cuadrante_id ?? null,
            usuarioLiderId: misionExistente.patrulla_lider_id ?? null,
          }
          : null;

      if (misionExistente.patrulla_id) {
        const otraMisionActiva = await trx
          .selectFrom("mision")
          .select("id")
          .where("patrulla_id", "=", misionExistente.patrulla_id)
          .where("id", "!=", misionId)
          .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
          .executeTakeFirst();

        if (!otraMisionActiva) {
          await trx
            .updateTable("patrulla_verificadora")
            .set({
              estado: "DISPONIBLE",
              actualizado_en: sql`CURRENT_TIMESTAMP`,
            })
            .where("id", "=", misionExistente.patrulla_id)
            .execute();

          patrullaResultado = {
            id: misionExistente.patrulla_id,
            nombre: misionExistente.patrulla_nombre ?? "Patrulla Verificadora",
            estado: "DISPONIBLE",
            cuadranteId: misionExistente.patrulla_cuadrante_id ?? null,
            usuarioLiderId: misionExistente.patrulla_lider_id ?? null,
          };
        }
      }

      // 10. Actualizar incidente asociado
      let incidenteResultado: CrearReporteVerificacionResult["incidente"] = null;
      let devolucionTemporales: ResultadoDevolucionTemporales | undefined;
      if (misionExistente.incidente_id) {
        const requiereAsistenciaSocialFinal = requiereAsistenciaSocialReportada
          ? true
          : Boolean(misionExistente.incidente_requiere_asistencia_social);

        const incidenteActualizado = await trx
          .updateTable("incidente")
          .set(
            dictamen === "NO_ABORDABLE"
              ? {
                estado: "NO_ABORDABLE",
                fecha_cierre: sql`CURRENT_TIMESTAMP`,
                motivo_no_abordable: motivoLimpio,
                requiere_asistencia_social: requiereAsistenciaSocialFinal,
                actualizado_en: sql`CURRENT_TIMESTAMP`,
              }
              : {
                estado: sql`CASE WHEN estado = 'REPORTADO' THEN 'VERIFICANDO' ELSE estado END`,
                requiere_asistencia_social: requiereAsistenciaSocialFinal,
                actualizado_en: sql`CURRENT_TIMESTAMP`,
              }
          )
          .where("id", "=", misionExistente.incidente_id)
          .returningAll()
          .executeTakeFirstOrThrow();

        incidenteResultado = {
          id: incidenteActualizado.id,
          codigo: incidenteActualizado.codigo,
          codigoSeguimiento: incidenteActualizado.codigo_seguimiento ?? null,
          estado: incidenteActualizado.estado,
          prioridad: incidenteActualizado.prioridad,
          requiereAsistenciaSocial: Boolean(
            incidenteActualizado.requiere_asistencia_social ??
            requiereAsistenciaSocialFinal
          ),
          fechaCierre: incidenteActualizado.fecha_cierre
            ? new Date(incidenteActualizado.fecha_cierre).toISOString()
            : null,
          motivoNoAbordable: incidenteActualizado.motivo_no_abordable ?? null,
        };

        if (dictamen === "NO_ABORDABLE") {
          devolucionTemporales = await devolverAsignacionesTemporalesTx(trx, {
            incidenteId: misionExistente.incidente_id,
            motivoCierre: "CIERRE_INCIDENTE_NO_ABORDABLE",
            usuarioId,
            forzar: true,
          });
        }
      }

      // 11. Registrar hito de cierre en `mision_hito`
      const descripcionHito =
        dictamen === "NO_ABORDABLE"
          ? `Informe técnico enviado y misión cerrada. Dictamen: NO_ABORDABLE. Motivo: ${motivoLimpio}`
          : `Informe técnico enviado y misión cerrada. Dictamen: REQUIERE_CUADRILLA. Personas afectadas: ${personasAfectadasFinal}.`;

      const metadatosHito = {
        reporteId: reporteInsertado.id,
        dictamen,
        motivoNoAbordable: dictamen === "NO_ABORDABLE" ? motivoLimpio : null,
        estadoTerreno: estadoTerrenoFinal,
        personasAfectadasPrevias,
        personasAfectadas: personasAfectadasFinal,
        personasAfectadasModificadas,
        requiereAsistenciaSocial: requiereAsistenciaSocialReportada,
      };

      const hitoRegistrado = await trx
        .insertInto("mision_hito")
        .values({
          mision_id: misionId,
          hito: "VERIFICACION_COMPLETADA",
          descripcion: descripcionHito,
          registrado_por_id: usuarioId,
          latitud: input.latitud ?? null,
          longitud: input.longitud ?? null,
          metadatos: JSON.stringify(metadatosHito),
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // 12. Datos del evaluador
      let evaluadorNombre = "Patrullero en Terreno";
      let evaluadorEmail = "patrulla@valdivia.cl";
      let evaluadorRut: string | null = null;

      const usr = await trx
        .selectFrom("usuario")
        .select(["nombre", "email", "rut"])
        .where("id", "=", usuarioId)
        .executeTakeFirst();
      if (usr?.nombre) evaluadorNombre = usr.nombre;
      if (usr?.email) evaluadorEmail = usr.email;
      if (usr?.rut) evaluadorRut = usr.rut;

      const fechaCierreIso = misionActualizada.fecha_cierre
        ? new Date(misionActualizada.fecha_cierre).toISOString()
        : new Date().toISOString();
      const actualizadoEnIso = misionActualizada.actualizado_en
        ? new Date(misionActualizada.actualizado_en).toISOString()
        : fechaCierreIso;
      const reporteCreadoEnIso = reporteInsertado.creado_en
        ? new Date(reporteInsertado.creado_en).toISOString()
        : fechaCierreIso;
      const reporteActualizadoEnIso = reporteInsertado.actualizado_en
        ? new Date(reporteInsertado.actualizado_en).toISOString()
        : reporteCreadoEnIso;
      const hitoCreadoEnIso = hitoRegistrado.creado_en
        ? new Date(hitoRegistrado.creado_en).toISOString()
        : fechaCierreIso;

      const etiquetaReporte =
        dictamen === "NO_ABORDABLE"
          ? "Informe Técnico de Verificación (Cierre — No Abordable)"
          : "Informe Técnico de Verificación (Cierre — Requiere Cuadrilla)";

      return {
        reporteTerreno: {
          id: reporteInsertado.id,
          misionId: misionExistente.id,
          tipoReporte: "VERIFICACION_CIERRE",
          dictamen,
          motivoNoAbordable: dictamen === "NO_ABORDABLE" ? motivoLimpio : null,
          requiereAsistenciaSocial: requiereAsistenciaSocialReportada,
          versionReporte,
          esRectificacion: false,
          etiquetaReporte,
          prioridadSugerida: prioridadSugeridaInc,
          prioridadAsignada: prioridadAsignadaInc,
          justificacionPrioridad:
            misionExistente.incidente_justificacion_prioridad ?? null,
          detallesEvaluacion: detallesEvaluacionPayload,
          evaluador: {
            id: usuarioId,
            nombre: evaluadorNombre,
            email: evaluadorEmail,
            rut: evaluadorRut,
          },
          resumenTecnico: reporteInsertado.resumen_tecnico ?? resumenLimpio,
          accionesRealizadas:
            reporteInsertado.acciones_realizadas ?? accionesRealizadasFinal,
          requiereApoyoAdicional: Boolean(
            reporteInsertado.requiere_apoyo_adicional ?? requiereApoyoAdicionalFinal
          ),
          danosEstimados: reporteInsertado.danos_estimados ?? danosEstimadosFinal,
          observaciones: reporteInsertado.observaciones ?? observacionesFinal,
          personasAfectadas: Number(
            reporteInsertado.personas_afectadas ?? personasAfectadasFinal
          ),
          estadoTerreno: reporteInsertado.estado_terreno ?? estadoTerrenoFinal,
          adjuntos: adjuntosMapeados,
          creadoEn: reporteCreadoEnIso,
          actualizadoEn: reporteActualizadoEnIso,
        },
        mision: {
          id: misionActualizada.id,
          codigo: misionActualizada.codigo,
          titulo: misionActualizada.titulo,
          tipoMision:
            misionActualizada.tipo_mision as CrearReporteVerificacionResult["mision"]["tipoMision"],
          estado:
            misionActualizada.estado as CrearReporteVerificacionResult["mision"]["estado"],
          prioridad: misionActualizada.prioridad as PrioridadIncidente,
          incidenteId: misionActualizada.incidente_id,
          patrullaId: misionActualizada.patrulla_id,
          fechaInicio: misionActualizada.fecha_inicio
            ? new Date(misionActualizada.fecha_inicio).toISOString()
            : null,
          fechaCierre: fechaCierreIso,
          actualizadoEn: actualizadoEnIso,
        },
        patrulla: patrullaResultado,
        incidente: incidenteResultado,
        hito: {
          id: hitoRegistrado.id,
          misionId: hitoRegistrado.mision_id,
          hito: hitoRegistrado.hito,
          descripcion: hitoRegistrado.descripcion,
          registradoPorId: hitoRegistrado.registrado_por_id,
          latitud:
            hitoRegistrado.latitud !== null && hitoRegistrado.latitud !== undefined
              ? Number(hitoRegistrado.latitud)
              : null,
          longitud:
            hitoRegistrado.longitud !== null && hitoRegistrado.longitud !== undefined
              ? Number(hitoRegistrado.longitud)
              : null,
          metadatos: metadatosHito,
          creadoEn: hitoCreadoEnIso,
        },
        ...(devolucionTemporales ? { devolucionTemporales } : {}),
      };
    });
  };

  return await ejecutarTransaccion();
}

export interface AceptarMisionPatrullaResult {
  mision: {
    id: string;
    codigo: string;
    titulo: string;
    descripcion: string | null;
    tipoMision: "VERIFICACION" | "ATENCION_CUADRILLA" | "PREVENCION" | "RECUPERACION" | "ASISTENCIA_SOCIAL";
    estado: "PLANIFICADA" | "DESPACHADA" | "EN_CURSO" | "COMPLETADA" | "CANCELADA" | "RECHAZADA";
    prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
    incidenteId: string | null;
    patrullaId: string | null;
    cuadrillaId?: string | null;
    fechaInicio: string;
    actualizadoEn: string;
  };
  cuadrilla?: {
    id: string;
    nombre: string;
    estado: string;
    cuadranteId?: string | null;
    usuarioDelegadoId?: string | null;
  } | null;
  patrulla: {
    id: string;
    nombre: string;
    estado: string;
  } | null;
  incidente: {
    id: string;
    codigo: string;
    estado: string;
    prioridad?: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  } | null;
  recuperacionActualizadaId?: string | null;
  hito: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    registradoPorId: string | null;
    latitud: number | null;
    longitud: number | null;
    creadoEn: string;
  };
  estadoOperativoIncidente?: EstadoOperativoIncidenteResult;
}

export type AceptarMisionResult = AceptarMisionPatrullaResult;

export interface OpcionesPermisoAceptarMision {
  puedeEjecutarCuadrilla?: boolean;
  puedeVerificarPatrulla?: boolean;
}


function obtenerEstadoEsperadoPatrulla(tipoMision?: string | null): string {
  if (tipoMision === "PREVENCION") return "EN_PREVENCION";
  if (tipoMision === "RECUPERACION") return "EN_RECUPERACION";
  return "EN_VERIFICACION";
}

/**
 * HU-36 / HU-40 - Ejecuta la transición atómica cuando una patrulla verificadora (HU-36)
 * o un delegado de cuadrilla (HU-40) confirma y acepta la misión asignada desde la PWA:
 * 1. Verifica con bloqueo pesimista (`FOR UPDATE OF mision`) que la misión exista y el usuario esté autorizado.
 * 2. Para Cuadrilla (`ATENCION_CUADRILLA` / `cuadrilla_id !== null`):
 *    - Actualiza `mision.estado` de `DESPACHADA` a `EN_CURSO` y fija `fecha_inicio = CURRENT_TIMESTAMP`.
 *    - Actualiza `cuadrilla.estado = 'EN_MISION'` y sincroniza dotación humana (`usuario.estado_operativo = 'en_mision'`).
 *    - Actualiza `incidente.estado = 'EN_ATENCION'`.
 *    - Registra el hito `'MISION_ACEPTADA'` (`'Asignación Aceptada por Cuadrilla'`) en `mision_hito`.
 * 3. Para Patrulla Verificadora (`VERIFICACION` / `PREVENCION` / `RECUPERACION`):
 *    - Mantiene las invariantes operativas según tipo de misión (EN_VERIFICACION / EN_PREVENCION / EN_RECUPERACION),
 *      transiciona el evento de prevención si aplica y registra el hito `'Misión Aceptada por Patrulla'`.
 */
export async function aceptarMisionPatrullaRepo(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input?: AceptarMisionInput,
  opcionesPermiso?: OpcionesPermisoAceptarMision
): Promise<AceptarMisionPatrullaResult> {
  return await db.transaction().execute(async (trx) => {
    // 1. Consultar la misión con bloqueo pesimista (FOR UPDATE OF mision) junto a cuadrilla, patrulla e incidente asociado
    const misionExistente = await trx
      .selectFrom("mision")
      .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
      .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
      .leftJoin("incidente", "incidente.id", "mision.incidente_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.tipo_mision",
        "mision.estado",
        "mision.prioridad",
        "mision.cuadrilla_id",
        "mision.patrulla_id",
        "mision.incidente_id",
        "mision.recuperacion_id",
        "mision.evento_prevencion_id",
        "cuadrilla.nombre as cuadrilla_nombre",
        "cuadrilla.estado as cuadrilla_estado",
        "cuadrilla.activo as cuadrilla_activo",
        "cuadrilla.eliminado_en as cuadrilla_eliminado_en",
        "cuadrilla.cuadrante_id as cuadrilla_cuadrante_id",
        "cuadrilla.usuario_delegado_id as cuadrilla_delegado_id",
        "patrulla_verificadora.nombre as patrulla_nombre",
        "patrulla_verificadora.estado as patrulla_estado",
        "patrulla_verificadora.eliminado_en as patrulla_eliminado_en",
        "patrulla_verificadora.usuario_lider_id as patrulla_lider_id",
        "incidente.codigo as incidente_codigo",
        "incidente.codigo_seguimiento as incidente_codigo_seguimiento",
        "incidente.estado as incidente_estado",
        "incidente.prioridad as incidente_prioridad",
        "incidente.cuadrante_id as incidente_cuadrante_id",
      ])
      .where("mision.id", "=", misionId)
      .forUpdate("mision")
      .executeTakeFirst();

    if (!misionExistente) {
      throw new NotFoundError("No se encontró ninguna misión con el identificador proporcionado.");
    }

    const esMisionCuadrilla =
      misionExistente.tipo_mision === "ATENCION_CUADRILLA" ||
      Boolean(misionExistente.cuadrilla_id);

    if (esMisionCuadrilla) {
      // =====================================================
      // FLUJO HU-40: Aceptación de Asignación por Cuadrilla
      // =====================================================
      if (!esAdmin && opcionesPermiso && opcionesPermiso.puedeEjecutarCuadrilla === false) {
        throw new ForbiddenError("No cuenta con el permiso requerido: misiones:terreno:ejecutar");
      }

      if (!misionExistente.cuadrilla_id) {
        throw new ConflictError(
          "La misión indicada no tiene una cuadrilla operativa asignada."
        );
      }

      // Validar pertenencia del usuario a la cuadrilla asignada, salvo Administrador (patrón HU-41)
      if (!esAdmin) {
        const esDelegadoDirecto = misionExistente.cuadrilla_delegado_id === usuarioId;
        if (!esDelegadoDirecto) {
          const integrante = await trx
            .selectFrom("cuadrilla_personal")
            .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
            .select("cuadrilla_personal.id")
            .where("cuadrilla_personal.cuadrilla_id", "=", misionExistente.cuadrilla_id)
            .where("cuadrilla_personal.activo", "=", true)
            .where("cuadrilla_personal.desvinculado_en", "is", null)
            .where("personal.usuario_id", "=", usuarioId)
            .executeTakeFirst();

          if (!integrante) {
            throw new ForbiddenError(
              "No está autorizado para aceptar una misión asignada a otra cuadrilla operativa."
            );
          }
        }
      }

      // Validar invariantes ICS de cuadrilla activa e incidente no terminado
      if (
        (misionExistente.cuadrilla_eliminado_en !== undefined &&
          misionExistente.cuadrilla_eliminado_en !== null) ||
        misionExistente.cuadrilla_activo === false
      ) {
        throw new ConflictError(
          "La cuadrilla operativa asignada a la misión ha sido desactivada o dada de baja."
        );
      }

      if (misionExistente.cuadrilla_estado === "NO_DISPONIBLE") {
        throw new ConflictError(
          "La cuadrilla operativa asignada se encuentra en estado 'NO_DISPONIBLE'."
        );
      }

      if (
        misionExistente.incidente_id &&
        misionExistente.incidente_estado !== undefined &&
        misionExistente.incidente_estado !== null &&
        !["REPORTADO", "VERIFICANDO", "EN_ATENCION"].includes(misionExistente.incidente_estado)
      ) {
        throw new ConflictError(
          `El incidente asociado no se encuentra en un estado válido para atención (estado actual: '${misionExistente.incidente_estado}').`
        );
      }

      // (1) Actualizar mision.estado de DESPACHADA a EN_CURSO fijando fecha_inicio = CURRENT_TIMESTAMP
      const misionActualizada = await trx
        .updateTable("mision")
        .set({
          estado: "EN_CURSO",
          fecha_inicio: sql`CURRENT_TIMESTAMP`,
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", misionId)
        .where("estado", "=", "DESPACHADA")
        .returningAll()
        .executeTakeFirst();

      if (!misionActualizada) {
        const misionReciente = await trx
          .selectFrom("mision")
          .select("estado")
          .where("id", "=", misionId)
          .executeTakeFirst();

        const estadoActual = misionReciente?.estado ?? misionExistente.estado;
        throw new ConflictError(
          `La misión no puede ser aceptada porque su estado actual es '${estadoActual}'. Solo se pueden aceptar misiones en estado 'DESPACHADA'.`
        );
      }

      // (1.1) Si es misión preventiva asociada a un evento en PLANIFICADA, pasarlo a EN_EJECUCION
      if (misionExistente.evento_prevencion_id) {
        await trx
          .updateTable("evento_prevencion")
          .set({
            estado: "EN_EJECUCION",
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", misionExistente.evento_prevencion_id)
          .where("estado", "=", "PLANIFICADA")
          .execute();
      }

      // (2) Actualizar cuadrilla.estado = 'EN_MISION' y sincronizar dotación humana
      const cuadrillaActualizada = await trx
        .updateTable("cuadrilla")
        .set({
          estado: "EN_MISION",
          actualizado_en: sql`CURRENT_TIMESTAMP`,
          actualizado_por_id: usuarioId,
        })
        .where("id", "=", misionExistente.cuadrilla_id)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .where("estado", "!=", "NO_DISPONIBLE")
        .returning([
          "id",
          "nombre",
          "estado",
          "cuadrante_id",
          "usuario_delegado_id",
        ])
        .executeTakeFirst();

      if (!cuadrillaActualizada) {
        throw new ConflictError(
          "La cuadrilla operativa asignada fue desactivada o modificada concurrentemente."
        );
      }

      const cuadrillaNombreFinal =
        cuadrillaActualizada.nombre ?? misionExistente.cuadrilla_nombre ?? "Cuadrilla Operativa";
      const cuadrillaCuadranteFinal =
        cuadrillaActualizada.cuadrante_id ?? misionExistente.cuadrilla_cuadrante_id ?? null;
      const cuadrillaDelegadoFinal =
        cuadrillaActualizada.usuario_delegado_id ?? misionExistente.cuadrilla_delegado_id ?? null;

      await marcarDotacionCuadrillaEnMision(
        trx,
        misionExistente.cuadrilla_id,
        cuadrillaDelegadoFinal
      );

      // (3) Actualizar incidente.estado = 'EN_ATENCION'
      let incidenteResultado: AceptarMisionPatrullaResult["incidente"] = null;
      if (misionExistente.incidente_id) {
        const incidenteActualizado = await trx
          .updateTable("incidente")
          .set({
            estado: "EN_ATENCION",
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", misionExistente.incidente_id)
          .where("estado", "in", ["REPORTADO", "VERIFICANDO", "EN_ATENCION"])
          .returning(["id", "codigo", "estado", "prioridad"])
          .executeTakeFirst();

        if (!incidenteActualizado) {
          throw new ConflictError(
            "El incidente asociado fue modificado concurrentemente a un estado terminal y no puede pasar a 'EN_ATENCION'."
          );
        }

        incidenteResultado = {
          id: incidenteActualizado.id,
          codigo: incidenteActualizado.codigo,
          estado: incidenteActualizado.estado,
          prioridad: (incidenteActualizado.prioridad ??
            misionExistente.incidente_prioridad ??
            misionActualizada.prioridad ??
            "MEDIA") as "BAJA" | "MEDIA" | "ALTA" | "CRITICA",
        };
      }

      // (4) Registrar hito 'Asignación Aceptada por Cuadrilla' en mision_hito
      const hitoRegistrado = await trx
        .insertInto("mision_hito")
        .values({
          mision_id: misionId,
          hito: "MISION_ACEPTADA",
          descripcion: "Asignación Aceptada por Cuadrilla",
          registrado_por_id: usuarioId,
          latitud: input?.latitud ?? null,
          longitud: input?.longitud ?? null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      const fechaInicioIso = misionActualizada.fecha_inicio
        ? new Date(misionActualizada.fecha_inicio).toISOString()
        : new Date().toISOString();
      const actualizadoEnIso = misionActualizada.actualizado_en
        ? new Date(misionActualizada.actualizado_en).toISOString()
        : new Date().toISOString();
      const hitoCreadoEnIso = hitoRegistrado.creado_en
        ? new Date(hitoRegistrado.creado_en).toISOString()
        : new Date().toISOString();

      return {
        mision: {
          id: misionActualizada.id,
          codigo: misionActualizada.codigo,
          titulo: misionActualizada.titulo,
          descripcion: misionActualizada.descripcion,
          tipoMision: misionActualizada.tipo_mision as AceptarMisionPatrullaResult["mision"]["tipoMision"],
          estado: misionActualizada.estado as AceptarMisionPatrullaResult["mision"]["estado"],
          prioridad: misionActualizada.prioridad as AceptarMisionPatrullaResult["mision"]["prioridad"],
          incidenteId: misionActualizada.incidente_id,
          patrullaId: misionActualizada.patrulla_id,
          cuadrillaId: misionActualizada.cuadrilla_id ?? misionExistente.cuadrilla_id,
          fechaInicio: fechaInicioIso,
          actualizadoEn: actualizadoEnIso,
        },
        cuadrilla: {
          id: misionExistente.cuadrilla_id,
          nombre: cuadrillaNombreFinal,
          estado: cuadrillaActualizada?.estado ?? "EN_MISION",
          cuadranteId: cuadrillaCuadranteFinal,
          usuarioDelegadoId: cuadrillaDelegadoFinal,
        },
        patrulla: null,
        incidente: incidenteResultado,
        hito: {
          id: hitoRegistrado.id,
          misionId: hitoRegistrado.mision_id,
          hito: hitoRegistrado.hito,
          descripcion: hitoRegistrado.descripcion,
          registradoPorId: hitoRegistrado.registrado_por_id,
          latitud: hitoRegistrado.latitud !== null ? Number(hitoRegistrado.latitud) : null,
          longitud: hitoRegistrado.longitud !== null ? Number(hitoRegistrado.longitud) : null,
          creadoEn: hitoCreadoEnIso,
        },
      };
    }

    // =====================================================
    // FLUJO HU-36: Aceptación de Misión por Patrulla Verificadora
    // =====================================================
    if (!esAdmin && opcionesPermiso && opcionesPermiso.puedeVerificarPatrulla === false) {
      throw new ForbiddenError("No cuenta con el permiso requerido: misiones:terreno:verificar");
    }

    // 2. Validar explícitamente que la misión tenga una patrulla verificadora asignada (BUG-H36-API-01)
    if (!misionExistente.patrulla_id) {
      throw new ConflictError(
        "La misión indicada no tiene una patrulla verificadora asignada."
      );
    }

    // 3. Validar pertenencia del operador a la patrulla verificadora asignada, salvo Administrador (BUG-H36-API-01)
    if (!esAdmin) {
      const esLiderDirecto = misionExistente.patrulla_lider_id === usuarioId;
      if (!esLiderDirecto) {
        const integrante = await trx
          .selectFrom("patrulla_personal")
          .innerJoin("personal", "personal.id", "patrulla_personal.personal_id")
          .select("patrulla_personal.id")
          .where("patrulla_personal.patrulla_id", "=", misionExistente.patrulla_id)
          .where("personal.usuario_id", "=", usuarioId)
          .executeTakeFirst();

        if (!integrante) {
          throw new ForbiddenError(
            "No está autorizado para aceptar una misión asignada a otra patrulla verificadora."
          );
        }
      }
    }

    // 4. Validar invariantes operativas de la patrulla según tipo de misión y del incidente (si aplica)
    if (
      misionExistente.patrulla_eliminado_en !== undefined &&
      misionExistente.patrulla_eliminado_en !== null
    ) {
      throw new ConflictError(
        "La patrulla verificadora asignada a la misión ha sido desactivada o dada de baja."
      );
    }

    const estadoEsperadoPatrulla = obtenerEstadoEsperadoPatrulla(misionExistente.tipo_mision);
    if (
      misionExistente.patrulla_estado !== undefined &&
      misionExistente.patrulla_estado !== null &&
      misionExistente.patrulla_estado !== estadoEsperadoPatrulla
    ) {
      throw new ConflictError(
        `La patrulla verificadora asignada no se encuentra en estado ${formatearEstadoLegible(estadoEsperadoPatrulla)} (estado actual: ${formatearEstadoLegible(misionExistente.patrulla_estado)}).`
      );
    }

    if (
      misionExistente.incidente_id &&
      misionExistente.incidente_estado !== undefined &&
      misionExistente.incidente_estado !== null &&
      misionExistente.incidente_estado !== "VERIFICANDO"
    ) {
      throw new ConflictError(
        `El incidente asociado no se encuentra en estado Verificando (estado actual: ${formatearEstadoLegible(misionExistente.incidente_estado)}).`
      );
    }

    // 5. Transición atómica con control de concurrencia condicional (estado = 'DESPACHADA')
    const misionActualizada = await trx
      .updateTable("mision")
      .set({
        estado: "EN_CURSO",
        fecha_inicio: sql`CURRENT_TIMESTAMP`,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", misionId)
      .where("estado", "=", "DESPACHADA")
      .returningAll()
      .executeTakeFirst();

    if (!misionActualizada) {
      const misionReciente = await trx
        .selectFrom("mision")
        .select("estado")
        .where("id", "=", misionId)
        .executeTakeFirst();

      const estadoActual = misionReciente?.estado ?? misionExistente.estado;
      throw new ConflictError(
        `La misión no puede ser aceptada porque su estado actual es ${formatearEstadoLegible(estadoActual)}. Solo se pueden aceptar misiones en estado Despachada.`
      );
    }

    // 5.1. Si es misión preventiva asociada a un evento en PLANIFICADA, pasarlo a EN_EJECUCION
    if (misionExistente.evento_prevencion_id) {
      await trx
        .updateTable("evento_prevencion")
        .set({
          estado: "EN_EJECUCION",
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", misionExistente.evento_prevencion_id)
        .where("estado", "=", "PLANIFICADA")
        .execute();
    }

    // 6. Si es misión de RECUPERACION, validar operativo activo y transicionar PLANIFICADA -> EN_EJECUCION
    let recuperacionActualizadaId: string | null = null;
    if (
      misionExistente.tipo_mision === "RECUPERACION" &&
      misionExistente.recuperacion_id
    ) {
      const recExistente = await trx
        .selectFrom("recuperacion")
        .select(["id", "estado"])
        .where("id", "=", misionExistente.recuperacion_id)
        .where("eliminado_en", "is", null)
        .forUpdate()
        .executeTakeFirst();

      if (!recExistente) {
        throw new NotFoundError("El operativo de recuperación vinculado no fue encontrado.");
      }

      if (recExistente.estado === "COMPLETADA" || recExistente.estado === "CANCELADA") {
        throw new ConflictError(
          `No es posible aceptar una misión cuyo operativo de recuperación ya está en estado '${recExistente.estado}'.`
        );
      }

      if (recExistente.estado === "PLANIFICADA") {
        const recActualizada = await trx
          .updateTable("recuperacion")
          .set({
            estado: "EN_EJECUCION",
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", recExistente.id)
          .where("estado", "=", "PLANIFICADA")
          .where("eliminado_en", "is", null)
          .returning("id")
          .executeTakeFirst();

        if (recActualizada?.id) {
          recuperacionActualizadaId = recActualizada.id;
        }
      }
    }

    // 7. Registrar el hito automático en mision_hito vinculando al usuario en sesión
    const hitoRegistrado = await trx
      .insertInto("mision_hito")
      .values({
        mision_id: misionId,
        hito: "MISION_ACEPTADA",
        descripcion: "Misión Aceptada por Patrulla",
        registrado_por_id: usuarioId,
        latitud: input?.latitud ?? null,
        longitud: input?.longitud ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const fechaInicioIso = misionActualizada.fecha_inicio
      ? new Date(misionActualizada.fecha_inicio).toISOString()
      : new Date().toISOString();
    const actualizadoEnIso = misionActualizada.actualizado_en
      ? new Date(misionActualizada.actualizado_en).toISOString()
      : new Date().toISOString();
    const hitoCreadoEnIso = hitoRegistrado.creado_en
      ? new Date(hitoRegistrado.creado_en).toISOString()
      : new Date().toISOString();

    const estadoPatrullaResult = misionExistente.patrulla_estado || estadoEsperadoPatrulla;

    return {
      mision: {
        id: misionActualizada.id,
        codigo: misionActualizada.codigo,
        titulo: misionActualizada.titulo,
        descripcion: misionActualizada.descripcion,
        tipoMision: misionActualizada.tipo_mision as AceptarMisionPatrullaResult["mision"]["tipoMision"],
        estado: misionActualizada.estado as AceptarMisionPatrullaResult["mision"]["estado"],
        prioridad: misionActualizada.prioridad as AceptarMisionPatrullaResult["mision"]["prioridad"],
        incidenteId: misionActualizada.incidente_id,
        patrullaId: misionActualizada.patrulla_id,
        fechaInicio: fechaInicioIso,
        actualizadoEn: actualizadoEnIso,
      },
      patrulla: {
        id: misionExistente.patrulla_id,
        nombre: misionExistente.patrulla_nombre ?? "Patrulla Verificadora",
        estado: estadoPatrullaResult,
      },
      incidente: misionExistente.incidente_id
        ? {
          id: misionExistente.incidente_id,
          codigo: misionExistente.incidente_codigo ?? "",
          estado: "VERIFICANDO",
        }
        : null,
      recuperacionActualizadaId,
      hito: {
        id: hitoRegistrado.id,
        misionId: hitoRegistrado.mision_id,
        hito: hitoRegistrado.hito,
        descripcion: hitoRegistrado.descripcion,
        registradoPorId: hitoRegistrado.registrado_por_id,
        latitud: hitoRegistrado.latitud !== null ? Number(hitoRegistrado.latitud) : null,
        longitud: hitoRegistrado.longitud !== null ? Number(hitoRegistrado.longitud) : null,
        creadoEn: hitoCreadoEnIso,
      },
    };
  });
}

export const aceptarMisionCuadrillaRepo = aceptarMisionPatrullaRepo;

export interface ReportarCierreRecuperacionRepoResult {
  misionId: string;
  misionCodigo: string;
  patrullaId: string | null;
  recuperacionId: string;
  fechaInicio: string | null;
  reportePatrulla: {
    resumen: string;
    consumos: Array<{ recursoId: string; cantidadConsumida: number }>;
    reportadoEn: string;
    reportadoPor: { id: string; nombre: string } | null;
  };
  hito: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    registradoPorId: string | null;
    latitud: number | null;
    longitud: number | null;
    creadoEn: string;
  };
}


export async function reportarCierreRecuperacionRepo(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: {
    resumenCierre: string;
    consumos?: Array<{ recursoId: string; cantidadConsumida: number }>;
    latitud?: number;
    longitud?: number;
  }
): Promise<ReportarCierreRecuperacionRepoResult> {
  return await db.transaction().execute(async (trx) => {
    const misionExistente = await trx
      .selectFrom("mision")
      .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.tipo_mision",
        "mision.estado",
        "mision.patrulla_id",
        "mision.recuperacion_id",
        "mision.fecha_inicio",
        "patrulla_verificadora.usuario_lider_id as patrulla_lider_id",
        "patrulla_verificadora.activo as patrulla_activo",
        "patrulla_verificadora.eliminado_en as patrulla_eliminado_en",
      ])
      .where("mision.id", "=", misionId)
      .forUpdate("mision")
      .executeTakeFirst();

    if (!misionExistente) {
      throw new NotFoundError("No se encontró ninguna misión con el identificador proporcionado.");
    }

    if (misionExistente.tipo_mision !== "RECUPERACION" || !misionExistente.recuperacion_id) {
      throw new ConflictError("La misión indicada no corresponde a un operativo de recuperación.");
    }

    if (
      !misionExistente.patrulla_id ||
      !misionExistente.patrulla_activo ||
      misionExistente.patrulla_eliminado_en !== null
    ) {
      throw new ConflictError("La misión indicada no tiene una patrulla verificadora activa asignada.");
    }

    if (!esAdmin) {
      const esLider = misionExistente.patrulla_lider_id === usuarioId;
      if (!esLider) {
        const integrante = await trx
          .selectFrom("patrulla_personal")
          .innerJoin("personal", "personal.id", "patrulla_personal.personal_id")
          .select("patrulla_personal.id")
          .where("patrulla_personal.patrulla_id", "=", misionExistente.patrulla_id)
          .where("personal.usuario_id", "=", usuarioId)
          .executeTakeFirst();

        if (!integrante) {
          throw new ForbiddenError(
            "No está autorizado para reportar el cierre de una misión asignada a otra patrulla."
          );
        }
      }
    }

    if (misionExistente.estado !== "EN_CURSO") {
      throw new ConflictError(
        `Solo se puede reportar el cierre de una misión en estado 'EN_CURSO' (estado actual: '${misionExistente.estado}').`
      );
    }

    const recuperacion = await trx
      .selectFrom("recuperacion")
      .select(["id", "estado"])
      .where("id", "=", misionExistente.recuperacion_id)
      .where("eliminado_en", "is", null)
      .forUpdate()
      .executeTakeFirst();

    if (!recuperacion) {
      throw new NotFoundError("El operativo de recuperación vinculado no fue encontrado.");
    }

    if (recuperacion.estado !== "EN_EJECUCION") {
      throw new ConflictError(
        `El operativo de recuperación debe estar en estado 'EN_EJECUCION' (estado actual: '${recuperacion.estado}').`
      );
    }

    const recursosAsignados = await trx
      .selectFrom("recuperacion_recurso as rr")
      .innerJoin("recurso as r", "r.id", "rr.recurso_id")
      .select([
        "rr.recurso_id",
        "rr.cantidad_asignada",
        "r.nombre as recurso_nombre",
        "r.es_individual as es_individual",
      ])
      .where("rr.recuperacion_id", "=", recuperacion.id)
      .execute();

    const asignadosMap = new Map<
      string,
      { cantidadAsignada: number; nombre: string; esIndividual: boolean }
    >();
    for (const r of recursosAsignados) {
      const prev = asignadosMap.get(r.recurso_id);
      const cant = Number(r.cantidad_asignada ?? 0);
      if (prev) {
        prev.cantidadAsignada += cant;
      } else {
        asignadosMap.set(r.recurso_id, {
          cantidadAsignada: cant,
          nombre: r.recurso_nombre || "Recurso",
          esIndividual: Boolean(r.es_individual),
        });
      }
    }

    const consumosNormalizados: Array<{ recursoId: string; cantidadConsumida: number }> = [];
    for (const item of input.consumos ?? []) {
      const info = asignadosMap.get(item.recursoId);
      if (!info) {
        throw new BadRequestError(
          `El recurso '${item.recursoId}' no forma parte de la dotación asignada a este operativo.`
        );
      }
      if (info.esIndividual && item.cantidadConsumida > 0) {
        throw new BadRequestError(
          `El activo individual "${info.nombre}" no es consumible y debe reportarse con cantidadConsumida = 0.`
        );
      }
      if (item.cantidadConsumida > info.cantidadAsignada) {
        throw new BadRequestError(
          `La cantidad consumida (${item.cantidadConsumida}) no puede superar la cantidad asignada (${info.cantidadAsignada}).`
        );
      }
      consumosNormalizados.push({
        recursoId: item.recursoId,
        cantidadConsumida: item.cantidadConsumida,
      });
    }

    const ahora = new Date();

    await trx
      .updateTable("recuperacion")
      .set({
        reporte_patrulla_resumen: input.resumenCierre.trim(),
        reporte_patrulla_consumos: JSON.stringify(consumosNormalizados),
        reporte_patrulla_en: ahora,
        reporte_patrulla_por_id: usuarioId,
        actualizado_en: ahora,
      })
      .where("id", "=", recuperacion.id)
      .execute();

    const autor = await trx
      .selectFrom("usuario")
      .select(["id", "nombre"])
      .where("id", "=", usuarioId)
      .executeTakeFirst();

    const hitoRegistrado = await trx
      .insertInto("mision_hito")
      .values({
        mision_id: misionId,
        hito: "REPORTE_CIERRE_RECUPERACION",
        descripcion: `Reporte de cierre desde terreno: ${input.resumenCierre.trim()}`,
        registrado_por_id: usuarioId,
        latitud: input.latitud ?? null,
        longitud: input.longitud ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const fechaInicioIso = misionExistente.fecha_inicio
      ? misionExistente.fecha_inicio instanceof Date
        ? misionExistente.fecha_inicio.toISOString()
        : new Date(misionExistente.fecha_inicio).toISOString()
      : null;

    return {
      misionId,
      misionCodigo: misionExistente.codigo,
      patrullaId: misionExistente.patrulla_id,
      recuperacionId: recuperacion.id,
      fechaInicio: fechaInicioIso,
      reportePatrulla: {
        resumen: input.resumenCierre.trim(),
        consumos: consumosNormalizados,
        reportadoEn: ahora.toISOString(),
        reportadoPor: {
          id: usuarioId,
          nombre: autor?.nombre || "Patrulla en Terreno",
        },
      },
      hito: {
        id: hitoRegistrado.id,
        misionId: hitoRegistrado.mision_id,
        hito: hitoRegistrado.hito,
        descripcion: hitoRegistrado.descripcion,
        registradoPorId: hitoRegistrado.registrado_por_id,
        latitud: hitoRegistrado.latitud !== null ? Number(hitoRegistrado.latitud) : null,
        longitud: hitoRegistrado.longitud !== null ? Number(hitoRegistrado.longitud) : null,
        creadoEn:
          hitoRegistrado.creado_en instanceof Date
            ? hitoRegistrado.creado_en.toISOString()
            : new Date(hitoRegistrado.creado_en).toISOString(),
      },
    };
  });
}

// ========================================================
// HU-41 / HU-69: Rechazar Asignación de Misión (Cuadrilla y Patrulla)
// ========================================================

export interface RechazarMisionCuadrillaResult {
  mision: {
    id: string;
    codigo: string;
    tipoMision: "VERIFICACION" | "ATENCION_CUADRILLA" | "PREVENCION" | "RECUPERACION" | "ASISTENCIA_SOCIAL";
    estado: "PLANIFICADA" | "DESPACHADA" | "EN_CURSO" | "COMPLETADA" | "CANCELADA" | "RECHAZADA";
    justificacionRechazo: string;
    fechaCierre: string;
    actualizadoEn: string;
  };
  cuadrilla: {
    id: string;
    nombre: string;
    estado: string;
    cuadranteId?: string | null;
    usuarioDelegadoId?: string | null;
  };
  incidente: {
    id: string;
    codigo: string;
    codigoSeguimiento?: string | null;
    estado: string;
    prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  } | null;
  incidenteActualizado?: boolean;
  hito: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    registradoPorId: string | null;
    latitud: number | null;
    longitud: number | null;
    creadoEn: string;
  };
  estadoOperativoIncidente?: EstadoOperativoIncidenteResult;
}


export interface RechazarMisionPatrullaResult {
  mision: {
    id: string;
    codigo: string;
    tipoMision?: "VERIFICACION" | "ATENCION_CUADRILLA" | "PREVENCION" | "RECUPERACION" | "ASISTENCIA_SOCIAL";
    estado: "PLANIFICADA" | "DESPACHADA" | "EN_CURSO" | "COMPLETADA" | "CANCELADA" | "RECHAZADA";
    justificacionRechazo: string;
    fechaCierre?: string;
    actualizadoEn: string;
  };
  patrulla: {
    id: string;
    nombre: string;
    estado: string;
    cuadranteId?: string | null;
    usuarioLiderId?: string | null;
  };
  incidente: {
    id: string;
    codigo: string;
    codigoSeguimiento?: string | null;
    estado: string;
    prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  };
  incidenteActualizado?: boolean;
  hito: {
    id: string;
    misionId?: string;
    hito: string;
    descripcion: string;
    registradoPorId?: string | null;
    latitud?: number | null;
    longitud?: number | null;
    creadoEn: string;
  };
}

export type RechazarMisionResult =
  | (RechazarMisionCuadrillaResult & { patrulla?: never })
  | (RechazarMisionPatrullaResult & { cuadrilla?: never });

const ESTADOS_PATRULLA_DESPLEGADA = [
  "EN_VERIFICACION",
  "EN_PREVENCION",
  "EN_RECUPERACION",
  "EN_MISION",
] as const;

function condicionSinOtrasUnidadesActivas(
  eb: ExpressionBuilder<Database, "usuario">,
  cuadrillaId: string
) {
  return eb.and([
    // 1. No ser delegado de otra cuadrilla activa en misión o con misión activa
    eb.not(
      eb.exists(
        eb
          .selectFrom("cuadrilla as c_otra")
          .select("c_otra.id")
          .whereRef("c_otra.usuario_delegado_id", "=", "usuario.id")
          .where("c_otra.id", "!=", cuadrillaId)
          .where("c_otra.activo", "=", true)
          .where("c_otra.eliminado_en", "is", null)
          .where((ebC) =>
            ebC.or([
              ebC("c_otra.estado", "=", "EN_MISION"),
              ebC.exists(
                ebC
                  .selectFrom("mision as m_cd")
                  .select("m_cd.id")
                  .whereRef("m_cd.cuadrilla_id", "=", "c_otra.id")
                  .where("m_cd.estado", "in", ["DESPACHADA", "EN_CURSO"])
              ),
            ])
          )
      )
    ),
    // 2. No ser integrante activo de otra cuadrilla activa en misión o con misión activa
    eb.not(
      eb.exists(
        eb
          .selectFrom("cuadrilla_personal as cp_otra")
          .innerJoin("personal as p_otra", "p_otra.id", "cp_otra.personal_id")
          .innerJoin("cuadrilla as c_p_otra", "c_p_otra.id", "cp_otra.cuadrilla_id")
          .select("cp_otra.id")
          .whereRef("p_otra.usuario_id", "=", "usuario.id")
          .where("cp_otra.cuadrilla_id", "!=", cuadrillaId)
          .where("cp_otra.activo", "=", true)
          .where("cp_otra.desvinculado_en", "is", null)
          .where("c_p_otra.activo", "=", true)
          .where("c_p_otra.eliminado_en", "is", null)
          .where((ebCp) =>
            ebCp.or([
              ebCp("c_p_otra.estado", "=", "EN_MISION"),
              ebCp.exists(
                ebCp
                  .selectFrom("mision as m_cp")
                  .select("m_cp.id")
                  .whereRef("m_cp.cuadrilla_id", "=", "c_p_otra.id")
                  .where("m_cp.estado", "in", ["DESPACHADA", "EN_CURSO"])
              ),
            ])
          )
      )
    ),
    // 3. No ser líder de una patrulla verificadora activa desplegada o con misión activa
    eb.not(
      eb.exists(
        eb
          .selectFrom("patrulla_verificadora as pv_l")
          .select("pv_l.id")
          .whereRef("pv_l.usuario_lider_id", "=", "usuario.id")
          .where("pv_l.activo", "=", true)
          .where("pv_l.eliminado_en", "is", null)
          .where((ebPv) =>
            ebPv.or([
              ebPv("pv_l.estado", "in", [...ESTADOS_PATRULLA_DESPLEGADA]),
              ebPv.exists(
                ebPv
                  .selectFrom("mision as m_pvl")
                  .select("m_pvl.id")
                  .whereRef("m_pvl.patrulla_id", "=", "pv_l.id")
                  .where("m_pvl.estado", "in", ["DESPACHADA", "EN_CURSO"])
              ),
            ])
          )
      )
    ),
    // 4. No ser integrante de una patrulla verificadora activa desplegada o con misión activa
    eb.not(
      eb.exists(
        eb
          .selectFrom("patrulla_personal as pp_o")
          .innerJoin("personal as p_pp", "p_pp.id", "pp_o.personal_id")
          .innerJoin("patrulla_verificadora as pv_p", "pv_p.id", "pp_o.patrulla_id")
          .select("pp_o.id")
          .whereRef("p_pp.usuario_id", "=", "usuario.id")
          .where("pv_p.activo", "=", true)
          .where("pv_p.eliminado_en", "is", null)
          .where((ebPpv) =>
            ebPpv.or([
              ebPpv("pv_p.estado", "in", [...ESTADOS_PATRULLA_DESPLEGADA]),
              ebPpv.exists(
                ebPpv
                  .selectFrom("mision as m_pvp")
                  .select("m_pvp.id")
                  .whereRef("m_pvp.patrulla_id", "=", "pv_p.id")
                  .where("m_pvp.estado", "in", ["DESPACHADA", "EN_CURSO"])
              ),
            ])
          )
      )
    ),
  ]);
}

/**
 * Libera la disponibilidad operativa de la dotación humana de una cuadrilla
 * cuando su misión es rechazada o finalizada, retornando a `'disponible'` solo si
 * el usuario no participa simultáneamente en otra cuadrilla o patrulla activa.
 */
export async function liberarDotacionCuadrillaDeMision(
  trx: MisionTrx,
  cuadrillaId: string,
  usuarioDelegadoId: string | null
): Promise<void> {
  await trx
    .updateTable("usuario")
    .set({
      estado_operativo: "disponible",
      actualizado_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("activo", "=", true)
    .where("estado_operativo", "=", "en_mision")
    .where(
      "id",
      "in",
      trx
        .selectFrom("cuadrilla_personal")
        .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
        .select("personal.usuario_id")
        .where("cuadrilla_personal.cuadrilla_id", "=", cuadrillaId)
        .where("cuadrilla_personal.activo", "=", true)
        .where("cuadrilla_personal.desvinculado_en", "is", null)
    )
    .where((eb) => condicionSinOtrasUnidadesActivas(eb, cuadrillaId))
    .execute();

  if (usuarioDelegadoId) {
    await trx
      .updateTable("usuario")
      .set({
        estado_operativo: "disponible",
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", usuarioDelegadoId)
      .where("activo", "=", true)
      .where("estado_operativo", "=", "en_mision")
      .where((eb) => condicionSinOtrasUnidadesActivas(eb, cuadrillaId))
      .execute();
  }
}

interface MisionCuadrillaRow {
  id: string;
  codigo: string;
  estado: string;
  tipo_mision: string;
  cuadrilla_id: string | null;
  incidente_id: string | null;
  cuadrilla_nombre?: string | null;
  cuadrilla_estado?: string | null;
  cuadrilla_activo?: boolean | null;
  cuadrilla_eliminado_en?: Date | string | null;
  cuadrilla_cuadrante_id?: string | null;
  cuadrilla_delegado_id?: string | null;
  incidente_codigo?: string | null;
  incidente_codigo_seguimiento?: string | null;
  incidente_estado?: string | null;
  incidente_prioridad?: string | null;
  incidente_cuadrante_id?: string | null;
}

interface MisionPatrullaRow {
  id: string;
  codigo: string;
  estado: string;
  tipo_mision: string;
  patrulla_id: string | null;
  incidente_id: string | null;
  patrulla_nombre?: string | null;
  patrulla_estado?: string | null;
  patrulla_activo?: boolean | null;
  patrulla_eliminado_en?: Date | string | null;
  patrulla_cuadrante_id?: string | null;
  patrulla_lider_id?: string | null;
  incidente_codigo?: string | null;
  incidente_codigo_seguimiento?: string | null;
  incidente_estado?: string | null;
  incidente_prioridad?: string | null;
  incidente_cuadrante_id?: string | null;
}

async function ejecutarRechazoCuadrillaEnTrx(
  trx: MisionTrx,
  misionExistente: MisionCuadrillaRow,
  misionId: string,
  usuarioId: string,
  justificacionRechazo: string,
  esAdmin: boolean,
  input?: { latitud?: number; longitud?: number }
): Promise<RechazarMisionCuadrillaResult> {
  if (!misionExistente.cuadrilla_id) {
    throw new ConflictError(
      "La misión indicada no tiene una cuadrilla operativa asignada para ser rechazada."
    );
  }

  if (!esAdmin) {
    const esDelegadoDirecto = misionExistente.cuadrilla_delegado_id === usuarioId;
    if (!esDelegadoDirecto) {
      const integrante = await trx
        .selectFrom("cuadrilla_personal")
        .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
        .select("cuadrilla_personal.id")
        .where("cuadrilla_personal.cuadrilla_id", "=", misionExistente.cuadrilla_id)
        .where("cuadrilla_personal.activo", "=", true)
        .where("cuadrilla_personal.desvinculado_en", "is", null)
        .where("personal.usuario_id", "=", usuarioId)
        .executeTakeFirst();

      if (!integrante) {
        throw new ForbiddenError(
          "No está autorizado para rechazar una misión asignada a otra cuadrilla operativa."
        );
      }
    }
  }

  if (misionExistente.estado === "RECHAZADA") {
    throw new ConflictError("La misión ya ha sido rechazada previamente.");
  }

  if (misionExistente.estado !== "DESPACHADA") {
    throw new ConflictError(
      `La misión no se encuentra en estado 'DESPACHADA' para ser rechazada (estado actual: '${misionExistente.estado}').`
    );
  }

  if (
    misionExistente.incidente_id &&
    (misionExistente.incidente_estado === "RESUELTO" ||
      misionExistente.incidente_estado === "NO_ABORDABLE")
  ) {
    throw new ConflictError(
      `No es posible rechazar la misión porque el incidente asociado ya se encuentra en estado terminal '${misionExistente.incidente_estado}'.`
    );
  }

  const misionActualizada = await trx
    .updateTable("mision")
    .set({
      estado: "RECHAZADA",
      justificacion_rechazo: justificacionRechazo,
      fecha_cierre: sql`CURRENT_TIMESTAMP`,
      actualizado_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("id", "=", misionId)
    .where("estado", "=", "DESPACHADA")
    .returning([
      "id",
      "codigo",
      "tipo_mision",
      "estado",
      "justificacion_rechazo",
      "fecha_cierre",
      "actualizado_en",
    ])
    .executeTakeFirst();

  if (!misionActualizada) {
    throw new ConflictError(
      "La misión ya no se encuentra en estado 'DESPACHADA' debido a una actualización concurrente."
    );
  }

  // Liberar préstamos temporales vinculados a la misión rechazada para que puedan reasignarse
  // a otra cuadrilla (sin decrementar recurso.cantidad_en_uso, ya que el préstamo sigue activo).
  const prestamosMisionRaw = await trx
    .selectFrom("asignacion_temporal_recurso")
    .select(["id", "cantidad_en_cuadrilla"])
    .where("mision_id", "=", misionId)
    .where("estado", "=", "EN_CUADRILLA")
    .forUpdate()
    .execute();
  const prestamosMision = Array.isArray(prestamosMisionRaw) ? prestamosMisionRaw : [];

  for (const prestamo of prestamosMision) {
    const desvinculadosRaw = await trx
      .updateTable("cuadrilla_recurso")
      .set({
        activo: false,
        desvinculado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("cuadrilla_id", "=", misionExistente.cuadrilla_id)
      .where("asignacion_temporal_id", "=", prestamo.id)
      .where("activo", "=", true)
      .returning(["cantidad_asignada"])
      .execute();
    const desvinculados = Array.isArray(desvinculadosRaw) ? desvinculadosRaw : [];

    const cantidadLiberada =
      desvinculados.length > 0
        ? desvinculados.reduce((acc, row) => acc + Number(row.cantidad_asignada ?? 0), 0)
        : Number(prestamo.cantidad_en_cuadrilla ?? 0);
    const nuevaEnCuadrilla = Math.max(
      0,
      Number(prestamo.cantidad_en_cuadrilla ?? 0) - cantidadLiberada
    );

    await trx
      .updateTable("asignacion_temporal_recurso")
      .set({
        cantidad_en_cuadrilla: nuevaEnCuadrilla,
        cuadrilla_id: null,
        mision_id: null,
        estado: nuevaEnCuadrilla === 0 ? "ACTIVA" : "EN_CUADRILLA",
      })
      .where("id", "=", prestamo.id)
      .execute();
  }

  let cuadrillaNombre = misionExistente.cuadrilla_nombre ?? "Cuadrilla Operativa";
  let cuadrillaEstado = misionExistente.cuadrilla_estado ?? "DISPONIBLE";
  let cuadrillaCuadranteId = misionExistente.cuadrilla_cuadrante_id ?? null;
  let cuadrillaDelegadoId = misionExistente.cuadrilla_delegado_id ?? null;

  if (misionExistente.cuadrilla_activo !== false && !misionExistente.cuadrilla_eliminado_en) {
    const otraMisionActiva = await trx
      .selectFrom("mision")
      .select("id")
      .where("cuadrilla_id", "=", misionExistente.cuadrilla_id)
      .where("id", "!=", misionId)
      .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
      .executeTakeFirst();

    if (!otraMisionActiva) {
      const cuadrillaRes = await trx
        .updateTable("cuadrilla")
        .set({
          estado: "DISPONIBLE",
          actualizado_en: sql`CURRENT_TIMESTAMP`,
          actualizado_por_id: usuarioId,
        })
        .where("id", "=", misionExistente.cuadrilla_id)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .returning([
          "id",
          "nombre",
          "estado",
          "cuadrante_id",
          "usuario_delegado_id",
        ])
        .executeTakeFirst();

      if (cuadrillaRes) {
        cuadrillaNombre = cuadrillaRes.nombre;
        cuadrillaEstado = cuadrillaRes.estado;
        cuadrillaCuadranteId = cuadrillaRes.cuadrante_id;
        cuadrillaDelegadoId = cuadrillaRes.usuario_delegado_id;
      }

      await liberarDotacionCuadrillaDeMision(
        trx,
        misionExistente.cuadrilla_id,
        cuadrillaDelegadoId
      );
    }
  }

  let incidenteResultado: RechazarMisionCuadrillaResult["incidente"] = null;
  let incidenteActualizado = false;

  if (misionExistente.incidente_id) {
    const otraMisionActivaIncidente = await trx
      .selectFrom("mision")
      .select("id")
      .where("incidente_id", "=", misionExistente.incidente_id)
      .where("id", "!=", misionId)
      .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
      .executeTakeFirst();

    let incidenteCodigo = misionExistente.incidente_codigo ?? "";
    let incidenteEstado = misionExistente.incidente_estado ?? "EN_ATENCION";
    let incidentePrioridad = (misionExistente.incidente_prioridad ?? "MEDIA") as
      | "BAJA"
      | "MEDIA"
      | "ALTA"
      | "CRITICA";

    if (!otraMisionActivaIncidente) {
      const verificacionCompletada = await trx
        .selectFrom("mision")
        .select("id")
        .where("incidente_id", "=", misionExistente.incidente_id)
        .where("tipo_mision", "=", "VERIFICACION")
        .where("estado", "=", "COMPLETADA")
        .executeTakeFirst();

      const estadoDestino = verificacionCompletada ? "VERIFICANDO" : "REPORTADO";
      incidenteEstado = estadoDestino;

      const incidenteRes = await trx
        .updateTable("incidente")
        .set({
          estado: estadoDestino,
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", misionExistente.incidente_id)
        .where("estado", "in", ["EN_ATENCION", "VERIFICANDO", "REPORTADO"])
        .returning(["id", "codigo", "codigo_seguimiento", "estado", "prioridad"])
        .executeTakeFirst();

      if (incidenteRes) {
        incidenteCodigo = incidenteRes.codigo;
        incidenteEstado = incidenteRes.estado;
        if (incidenteRes.prioridad) {
          incidentePrioridad = incidenteRes.prioridad as "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
        }
        incidenteActualizado = true;
      } else if (misionExistente.incidente_estado) {
        incidenteEstado = misionExistente.incidente_estado;
      }
    }

    incidenteResultado = {
      id: misionExistente.incidente_id,
      codigo: incidenteCodigo,
      codigoSeguimiento: misionExistente.incidente_codigo_seguimiento ?? null,
      estado: incidenteEstado,
      prioridad: incidentePrioridad,
    };
  }

  const hito = await trx
    .insertInto("mision_hito")
    .values({
      mision_id: misionId,
      hito: "RECHAZADA",
      descripcion: `Misión rechazada por cuadrilla: ${justificacionRechazo}`,
      registrado_por_id: usuarioId,
      latitud: input?.latitud != null ? String(input.latitud) : null,
      longitud: input?.longitud != null ? String(input.longitud) : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  const fechaCierreIso = misionActualizada.fecha_cierre
    ? new Date(misionActualizada.fecha_cierre).toISOString()
    : new Date().toISOString();
  const actualizadoEnIso = misionActualizada.actualizado_en
    ? new Date(misionActualizada.actualizado_en).toISOString()
    : new Date().toISOString();
  const hitoCreadoEnIso = hito.creado_en
    ? new Date(hito.creado_en).toISOString()
    : new Date().toISOString();

  return {
    mision: {
      id: misionActualizada.id,
      codigo: misionActualizada.codigo,
      tipoMision: misionActualizada.tipo_mision as RechazarMisionCuadrillaResult["mision"]["tipoMision"],
      estado: misionActualizada.estado as RechazarMisionCuadrillaResult["mision"]["estado"],
      justificacionRechazo: misionActualizada.justificacion_rechazo ?? justificacionRechazo,
      fechaCierre: fechaCierreIso,
      actualizadoEn: actualizadoEnIso,
    },
    cuadrilla: {
      id: misionExistente.cuadrilla_id,
      nombre: cuadrillaNombre,
      estado: cuadrillaEstado,
      cuadranteId: cuadrillaCuadranteId,
      usuarioDelegadoId: cuadrillaDelegadoId,
    },
    incidente: incidenteResultado,
    incidenteActualizado,
    hito: {
      id: hito.id,
      misionId: hito.mision_id,
      hito: hito.hito,
      descripcion: hito.descripcion,
      registradoPorId: hito.registrado_por_id,
      latitud: hito.latitud !== null ? Number(hito.latitud) : null,
      longitud: hito.longitud !== null ? Number(hito.longitud) : null,
      creadoEn: hitoCreadoEnIso,
    },
  };
}

async function ejecutarRechazoPatrullaEnTrx(
  trx: MisionTrx,
  misionExistente: MisionPatrullaRow,
  misionId: string,
  usuarioId: string,
  justificacionRechazo: string,
  esAdmin: boolean,
  input?: { latitud?: number; longitud?: number }
): Promise<RechazarMisionPatrullaResult> {
  if (misionExistente.tipo_mision !== "VERIFICACION" || !misionExistente.patrulla_id) {
    throw new ConflictError(
      "Solo es posible rechazar por esta vía misiones de verificación asignadas a una patrulla verificadora."
    );
  }

  if (!misionExistente.incidente_id) {
    throw new ConflictError("La misión de verificación no tiene un incidente asociado válido.");
  }

  if (!esAdmin) {
    const esLiderDirecto = misionExistente.patrulla_lider_id === usuarioId;
    if (!esLiderDirecto) {
      const integrante = await trx
        .selectFrom("patrulla_personal")
        .innerJoin("personal", "personal.id", "patrulla_personal.personal_id")
        .select("patrulla_personal.id")
        .where("patrulla_personal.patrulla_id", "=", misionExistente.patrulla_id)
        .where("personal.usuario_id", "=", usuarioId)
        .executeTakeFirst();

      if (!integrante) {
        throw new ForbiddenError(
          "No está autorizado para rechazar una misión asignada a otra patrulla verificadora."
        );
      }
    }
  }

  if (misionExistente.estado === "RECHAZADA") {
    throw new ConflictError("La misión ya ha sido rechazada previamente.");
  }

  if (misionExistente.estado !== "DESPACHADA") {
    throw new ConflictError(
      `La misión no se encuentra en estado 'DESPACHADA' para ser rechazada (estado actual: '${misionExistente.estado}').`
    );
  }

  if (
    misionExistente.incidente_id &&
    (misionExistente.incidente_estado === "RESUELTO" ||
      misionExistente.incidente_estado === "NO_ABORDABLE")
  ) {
    throw new ConflictError(
      `No es posible rechazar la misión porque el incidente asociado ya se encuentra en estado terminal '${misionExistente.incidente_estado}'.`
    );
  }

  const misionActualizada = await trx
    .updateTable("mision")
    .set({
      estado: "RECHAZADA",
      justificacion_rechazo: justificacionRechazo,
      fecha_cierre: sql`CURRENT_TIMESTAMP`,
      actualizado_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("id", "=", misionId)
    .where("estado", "=", "DESPACHADA")
    .returning([
      "id",
      "codigo",
      "estado",
      "justificacion_rechazo",
      "patrulla_id",
      "incidente_id",
      "actualizado_en",
    ])
    .executeTakeFirst();

  if (!misionActualizada) {
    throw new ConflictError(
      "La misión ya no se encuentra en estado 'DESPACHADA' debido a una actualización concurrente."
    );
  }

  let patrullaNombre = misionExistente.patrulla_nombre ?? "Patrulla Verificadora";
  let patrullaEstado = misionExistente.patrulla_estado ?? "DISPONIBLE";
  let patrullaCuadranteId = misionExistente.patrulla_cuadrante_id ?? null;
  let patrullaLiderId = misionExistente.patrulla_lider_id ?? null;

  if (misionExistente.patrulla_activo && !misionExistente.patrulla_eliminado_en) {
    const patrullaRes = await trx
      .updateTable("patrulla_verificadora")
      .set({
        estado: "DISPONIBLE",
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", misionExistente.patrulla_id)
      .where("activo", "=", true)
      .where("eliminado_en", "is", null)
      .returning(["id", "nombre", "estado", "cuadrante_id", "usuario_lider_id"])
      .executeTakeFirst();

    if (patrullaRes) {
      patrullaNombre = patrullaRes.nombre;
      patrullaEstado = patrullaRes.estado;
      patrullaCuadranteId = patrullaRes.cuadrante_id;
      patrullaLiderId = patrullaRes.usuario_lider_id;
    }
  }

  const otraMisionActivaIncidente = await trx
    .selectFrom("mision")
    .select("id")
    .where("incidente_id", "=", misionExistente.incidente_id)
    .where("id", "!=", misionId)
    .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
    .executeTakeFirst();

  let incidenteCodigo = misionExistente.incidente_codigo ?? "";
  let incidenteEstado = misionExistente.incidente_estado ?? "REPORTADO";
  let incidentePrioridad = (misionExistente.incidente_prioridad ?? "MEDIA") as
    | "BAJA"
    | "MEDIA"
    | "ALTA"
    | "CRITICA";
  let incidenteActualizado = false;

  if (!otraMisionActivaIncidente) {
    const estadoRevertido = misionExistente.incidente_cuadrante_id
      ? "DERIVADO_CUADRANTE"
      : "REPORTADO";
    incidenteEstado = estadoRevertido;
    const incidenteRes = await trx
      .updateTable("incidente")
      .set({
        estado: estadoRevertido,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", misionExistente.incidente_id)
      .where("estado", "in", ["REPORTADO", "DERIVADO_CUADRANTE", "VERIFICANDO"])
      .returning(["id", "codigo", "codigo_seguimiento", "estado", "prioridad"])
      .executeTakeFirst();

    if (incidenteRes) {
      incidenteCodigo = incidenteRes.codigo;
      incidenteEstado = incidenteRes.estado;
      if (incidenteRes.prioridad) {
        incidentePrioridad = incidenteRes.prioridad as "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
      }
      incidenteActualizado = true;
    } else if (misionExistente.incidente_estado) {
      incidenteEstado = misionExistente.incidente_estado;
    }
  }

  const hito = await trx
    .insertInto("mision_hito")
    .values({
      mision_id: misionId,
      hito: "RECHAZADA",
      descripcion: `Misión rechazada por patrulla: ${justificacionRechazo}`,
      registrado_por_id: usuarioId,
      latitud: input?.latitud != null ? String(input.latitud) : null,
      longitud: input?.longitud != null ? String(input.longitud) : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  const actualizadoEnIso = new Date(misionActualizada.actualizado_en).toISOString();

  return {
    mision: {
      id: misionActualizada.id,
      codigo: misionActualizada.codigo,
      tipoMision: "VERIFICACION",
      estado: misionActualizada.estado as RechazarMisionPatrullaResult["mision"]["estado"],
      justificacionRechazo: misionActualizada.justificacion_rechazo ?? justificacionRechazo,
      fechaCierre: actualizadoEnIso,
      actualizadoEn: actualizadoEnIso,
    },
    patrulla: {
      id: misionExistente.patrulla_id,
      nombre: patrullaNombre,
      estado: patrullaEstado,
      cuadranteId: patrullaCuadranteId,
      usuarioLiderId: patrullaLiderId,
    },
    incidente: {
      id: misionExistente.incidente_id,
      codigo: incidenteCodigo,
      codigoSeguimiento: misionExistente.incidente_codigo_seguimiento ?? null,
      estado: incidenteEstado,
      prioridad: incidentePrioridad,
    },
    incidenteActualizado,
    hito: {
      id: hito.id,
      misionId: hito.mision_id ?? misionId,
      hito: hito.hito,
      descripcion: hito.descripcion,
      registradoPorId: hito.registrado_por_id ?? usuarioId,
      latitud: hito.latitud != null ? Number(hito.latitud) : null,
      longitud: hito.longitud != null ? Number(hito.longitud) : null,
      creadoEn: new Date(hito.creado_en).toISOString(),
    },
  };
}

/**
 * HU-41 - Ejecuta la transacción atómica cuando un Delegado de Cuadrilla rechaza
 * una misión asignada ingresando una justificación técnica obligatoria (Regla §3.3).
 */
export async function rechazarMisionCuadrillaRepo(
  misionId: string,
  usuarioId: string,
  justificacionRechazo: string,
  esAdmin: boolean,
  input?: { latitud?: number; longitud?: number }
): Promise<RechazarMisionCuadrillaResult> {
  return await db.transaction().execute(async (trx) => {
    const misionExistente = await trx
      .selectFrom("mision")
      .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
      .leftJoin("incidente", "incidente.id", "mision.incidente_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.estado",
        "mision.tipo_mision",
        "mision.cuadrilla_id",
        "mision.incidente_id",
        "cuadrilla.nombre as cuadrilla_nombre",
        "cuadrilla.estado as cuadrilla_estado",
        "cuadrilla.activo as cuadrilla_activo",
        "cuadrilla.eliminado_en as cuadrilla_eliminado_en",
        "cuadrilla.cuadrante_id as cuadrilla_cuadrante_id",
        "cuadrilla.usuario_delegado_id as cuadrilla_delegado_id",
        "incidente.codigo as incidente_codigo",
        "incidente.codigo_seguimiento as incidente_codigo_seguimiento",
        "incidente.estado as incidente_estado",
        "incidente.prioridad as incidente_prioridad",
        "incidente.cuadrante_id as incidente_cuadrante_id",
      ])
      .where("mision.id", "=", misionId)
      .forUpdate("mision")
      .executeTakeFirst();

    if (!misionExistente) {
      throw new NotFoundError("No se encontró ninguna misión con el identificador proporcionado.");
    }

    return ejecutarRechazoCuadrillaEnTrx(
      trx,
      misionExistente,
      misionId,
      usuarioId,
      justificacionRechazo,
      esAdmin,
      input
    );
  });
}

/**
 * HU-69 - Transacción atómica para rechazar una misión asignada a una patrulla verificadora.
 */
export async function rechazarMisionPatrullaRepo(
  misionId: string,
  usuarioId: string,
  justificacionRechazo: string,
  esAdmin: boolean,
  input?: { latitud?: number; longitud?: number }
): Promise<RechazarMisionPatrullaResult> {
  return await db.transaction().execute(async (trx) => {
    const misionExistente = await trx
      .selectFrom("mision")
      .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
      .leftJoin("usuario as lider", "lider.id", "patrulla_verificadora.usuario_lider_id")
      .leftJoin("rol as rol_lider", "rol_lider.id", "lider.rol_id")
      .leftJoin("incidente", "incidente.id", "mision.incidente_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.estado",
        "mision.tipo_mision",
        "mision.cuadrilla_id",
        "mision.patrulla_id",
        "mision.incidente_id",
        "patrulla_verificadora.nombre as patrulla_nombre",
        "patrulla_verificadora.estado as patrulla_estado",
        "patrulla_verificadora.activo as patrulla_activo",
        "patrulla_verificadora.eliminado_en as patrulla_eliminado_en",
        "patrulla_verificadora.cuadrante_id as patrulla_cuadrante_id",
        "patrulla_verificadora.usuario_lider_id as patrulla_lider_id",
        "rol_lider.codigo as lider_rol_codigo",
        "rol_lider.nombre as lider_rol_nombre",
        "incidente.codigo as incidente_codigo",
        "incidente.codigo_seguimiento as incidente_codigo_seguimiento",
        "incidente.estado as incidente_estado",
        "incidente.prioridad as incidente_prioridad",
        "incidente.cuadrante_id as incidente_cuadrante_id",
      ])
      .where("mision.id", "=", misionId)
      .forUpdate("mision")
      .executeTakeFirst();

    if (!misionExistente) {
      throw new NotFoundError("No se encontró ninguna misión con el identificador proporcionado.");
    }

    return ejecutarRechazoPatrullaEnTrx(
      trx,
      misionExistente,
      misionId,
      usuarioId,
      justificacionRechazo,
      esAdmin,
      input
    );
  });
}

/**
 * Repositorio unificado (HU-41 Cuadrilla / HU-69 Patrulla) para rechazar una misión
 * con bloqueo pesimista y validación cruzada de permiso RBAC según la unidad asignada.
 */
export async function rechazarMisionRepo(
  misionId: string,
  usuarioId: string,
  justificacionRechazo: string,
  esAdmin: boolean,
  input?: { latitud?: number; longitud?: number },
  permisosUsuario?: string[]
): Promise<RechazarMisionResult> {
  return await db.transaction().execute(async (trx) => {
    const misionExistente = await trx
      .selectFrom("mision")
      .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
      .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
      .leftJoin("incidente", "incidente.id", "mision.incidente_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.estado",
        "mision.tipo_mision",
        "mision.cuadrilla_id",
        "mision.patrulla_id",
        "mision.incidente_id",
        "cuadrilla.nombre as cuadrilla_nombre",
        "cuadrilla.estado as cuadrilla_estado",
        "cuadrilla.activo as cuadrilla_activo",
        "cuadrilla.eliminado_en as cuadrilla_eliminado_en",
        "cuadrilla.cuadrante_id as cuadrilla_cuadrante_id",
        "cuadrilla.usuario_delegado_id as cuadrilla_delegado_id",
        "patrulla_verificadora.nombre as patrulla_nombre",
        "patrulla_verificadora.estado as patrulla_estado",
        "patrulla_verificadora.activo as patrulla_activo",
        "patrulla_verificadora.eliminado_en as patrulla_eliminado_en",
        "patrulla_verificadora.cuadrante_id as patrulla_cuadrante_id",
        "patrulla_verificadora.usuario_lider_id as patrulla_lider_id",
        "incidente.codigo as incidente_codigo",
        "incidente.codigo_seguimiento as incidente_codigo_seguimiento",
        "incidente.estado as incidente_estado",
        "incidente.prioridad as incidente_prioridad",
        "incidente.cuadrante_id as incidente_cuadrante_id",
      ])
      .where("mision.id", "=", misionId)
      .forUpdate("mision")
      .executeTakeFirst();

    if (!misionExistente) {
      throw new NotFoundError("No se encontró ninguna misión con el identificador proporcionado.");
    }

    if (misionExistente.cuadrilla_id && misionExistente.tipo_mision !== "VERIFICACION") {
      if (
        !esAdmin &&
        permisosUsuario &&
        !permisosUsuario.includes(PERMISO_EJECUTAR_MISION_TERRENO)
      ) {
        throw new ForbiddenError(
          `No cuenta con el permiso requerido para rechazar misiones de cuadrilla: ${PERMISO_EJECUTAR_MISION_TERRENO}`
        );
      }

      return ejecutarRechazoCuadrillaEnTrx(
        trx,
        misionExistente,
        misionId,
        usuarioId,
        justificacionRechazo,
        esAdmin,
        input
      );
    }

    if (misionExistente.tipo_mision === "VERIFICACION" && misionExistente.patrulla_id) {
      if (
        !esAdmin &&
        permisosUsuario &&
        !permisosUsuario.includes(PERMISO_VERIFICAR_MISION_TERRENO)
      ) {
        throw new ForbiddenError(
          `No cuenta con el permiso requerido para rechazar misiones de patrulla: ${PERMISO_VERIFICAR_MISION_TERRENO}`
        );
      }

      return ejecutarRechazoPatrullaEnTrx(
        trx,
        misionExistente,
        misionId,
        usuarioId,
        justificacionRechazo,
        esAdmin,
        input
      );
    }

    throw new ConflictError(
      "La misión indicada no tiene una unidad operativa asignada compatible para ser rechazada."
    );
  });
}

// ========================================================
// HU-68: Informe Técnico Final y Cierre de Misión de Cuadrilla
// ========================================================

export interface CerrarMisionCuadrillaResult {
  reporteTerreno: {
    id: string;
    misionId: string;
    tipoReporte: string;
    dictamen: null;
    motivoNoAbordable: null;
    requiereAsistenciaSocial: boolean;
    versionReporte: number;
    esRectificacion: boolean;
    etiquetaReporte: string;
    prioridadSugerida: PrioridadIncidente | null;
    prioridadAsignada: PrioridadIncidente | null;
    justificacionPrioridad: string | null;
    detallesEvaluacion: Record<string, unknown>;
    evaluador: {
      id: string;
      nombre: string;
      email: string;
      rut: string | null;
    };
    resumenTecnico: string;
    accionesRealizadas: string | null;
    requiereApoyoAdicional: boolean;
    danosEstimados: string | null;
    observaciones: string | null;
    personasAfectadas: number;
    estadoTerreno: string;
    horasHombre: number;
    materialesConsumidos: MaterialConsumidoDetalle[];
    adjuntos: Array<{
      id: string;
      nombreArchivo: string;
      url: string;
      tipoMime: string;
      tamanoBytes: number;
      creadoEn: string;
    }>;
    creadoEn: string;
    actualizadoEn: string;
  };
  mision: {
    id: string;
    codigo: string;
    titulo: string;
    tipoMision:
    | "VERIFICACION"
    | "ATENCION_CUADRILLA"
    | "PREVENCION"
    | "RECUPERACION"
    | "ASISTENCIA_SOCIAL";
    estado:
    | "PLANIFICADA"
    | "DESPACHADA"
    | "EN_CURSO"
    | "COMPLETADA"
    | "CANCELADA"
    | "RECHAZADA";
    prioridad: PrioridadIncidente;
    incidenteId: string | null;
    cuadrillaId: string | null;
    fechaInicio: string | null;
    fechaCierre: string;
    actualizadoEn: string;
  };
  cuadrilla: {
    id: string;
    nombre: string;
    estado: string;
    cuadranteId: string | null;
  };
  incidente: {
    id: string;
    codigo: string;
    estado: string;
    prioridad: string;
    requiereAsistenciaSocial: boolean;
  } | null;
  recursosActualizados: Array<{
    id: string;
    nombre: string;
    cantidadConsumida: number;
    cantidadInventarioAnterior: number;
    cantidadInventarioActual: number;
    cantidadEnUsoActual: number;
    estado: string;
  }>;
  hito: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    registradoPorId: string | null;
    latitud: number | null;
    longitud: number | null;
    metadatos: Record<string, unknown> | null;
    creadoEn: string;
  };
  estadoOperativoIncidente?: EstadoOperativoIncidenteResult;
}

/**
 * HU-68 - Persiste el informe técnico final de resolución de emergencia emitido por el
 * Delegado de Cuadrilla y cierra la misión dentro de una transacción atómica Kysely:
 *
 * 1. Bloquea la misión (`FOR UPDATE OF mision`) y valida existencia, cuadrilla asignada,
 *    pertenencia del usuario (salvo ADMIN) y estado `EN_CURSO`.
 * 2. Descuenta los materiales consumidos en `recurso` y `cuadrilla_recurso` ordenados
 *    por `recursoId` para prevenir deadlocks, respetando `CHECK (cantidad_asignada > 0)`.
 * 3. Inserta el registro en `reporte_terreno` (`tipo_reporte = 'REPORTE_CUADRILLA'`).
 * 4. Vincula los adjuntos multimedia (HU-43) si fueron enviados.
 * 5. Transiciona `mision.estado = 'COMPLETADA'` con `fecha_cierre = CURRENT_TIMESTAMP`.
 * 6. Libera `cuadrilla.estado = 'DISPONIBLE'` y su dotación humana (si no posee otra misión activa).
 * 7. Mantiene el `incidente` abierto en su estado vigente (H86), actualizando `actualizado_en`
 *    y `requiere_asistencia_social` si se solicitó derivación FIBE.
 * 8. Registra el hito `'MISION_COMPLETADA'` en `mision_hito`.
 */
export async function cerrarMisionCuadrillaRepo(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: CerrarMisionCuadrillaInput
): Promise<CerrarMisionCuadrillaResult> {
  const ejecutarTransaccion = async (): Promise<CerrarMisionCuadrillaResult> => {
    return await db.transaction().execute(async (trx) => {
      // 1. Consultar misión, cuadrilla e incidente asociado con bloqueo pesimista
      const misionExistente = await trx
        .selectFrom("mision")
        .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
        .leftJoin("incidente", "incidente.id", "mision.incidente_id")
        .select([
          "mision.id",
          "mision.codigo",
          "mision.titulo",
          "mision.tipo_mision",
          "mision.estado",
          "mision.prioridad",
          "mision.incidente_id",
          "mision.cuadrilla_id",
          "mision.fecha_inicio",
          "cuadrilla.nombre as cuadrilla_nombre",
          "cuadrilla.estado as cuadrilla_estado",
          "cuadrilla.activo as cuadrilla_activo",
          "cuadrilla.eliminado_en as cuadrilla_eliminado_en",
          "cuadrilla.cuadrante_id as cuadrilla_cuadrante_id",
          "cuadrilla.usuario_delegado_id as cuadrilla_delegado_id",
          "incidente.codigo as incidente_codigo",
          "incidente.estado as incidente_estado",
          "incidente.prioridad as incidente_prioridad",
          "incidente.prioridad_sugerida as incidente_prioridad_sugerida",
          "incidente.justificacion_prioridad as incidente_justificacion_prioridad",
          "incidente.requiere_asistencia_social as incidente_requiere_asistencia_social",
        ])
        .where("mision.id", "=", misionId)
        .forUpdate("mision")
        .executeTakeFirst();

      if (!misionExistente) {
        throw new NotFoundError(
          "No se encontró ninguna misión con el identificador proporcionado."
        );
      }

      // 2. Validar que la misión tenga cuadrilla operativa asignada
      if (!misionExistente.cuadrilla_id) {
        throw new ConflictError(
          "La misión indicada no tiene una cuadrilla operativa asignada para ser cerrada."
        );
      }

      // 3. Validar pertenencia del usuario a la cuadrilla asignada (salvo Administrador)
      if (!esAdmin) {
        const esDelegadoDirecto = misionExistente.cuadrilla_delegado_id === usuarioId;
        if (!esDelegadoDirecto) {
          const integrante = await trx
            .selectFrom("cuadrilla_personal")
            .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
            .select("cuadrilla_personal.id")
            .where("cuadrilla_personal.cuadrilla_id", "=", misionExistente.cuadrilla_id)
            .where("cuadrilla_personal.activo", "=", true)
            .where("cuadrilla_personal.desvinculado_en", "is", null)
            .where("personal.usuario_id", "=", usuarioId)
            .executeTakeFirst();

          if (!integrante) {
            throw new ForbiddenError(
              "No está autorizado para enviar el informe técnico final ni cerrar una misión asignada a otra cuadrilla operativa."
            );
          }
        }
      }

      // 4. Validar estado de la misión
      if (misionExistente.estado !== "EN_CURSO") {
        if (misionExistente.estado === "DESPACHADA") {
          throw new ConflictError(
            "La cuadrilla debe reportar llegada o iniciar la misión antes de enviar el informe técnico final y cerrarla."
          );
        }
        if (misionExistente.estado === "COMPLETADA") {
          throw new ConflictError("La misión ya fue completada y cerrada previamente.");
        }
        throw new ConflictError(
          `La misión se encuentra en estado '${misionExistente.estado}'. Solo se pueden cerrar misiones activas en curso.`
        );
      }

      // 5. Descontar atómicamente los materiales consumidos en `recurso` y `cuadrilla_recurso`
      const materialesPersistidos: MaterialConsumidoDetalle[] = [];
      const recursosActualizados: CerrarMisionCuadrillaResult["recursosActualizados"] = [];

      if (input.materialesConsumidos.length > 0) {
        const itemsOrdenados = [...input.materialesConsumidos].sort((a, b) =>
          a.recursoId.localeCompare(b.recursoId)
        );

        for (const item of itemsOrdenados) {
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
              "detalles",
            ])
            .where("id", "=", item.recursoId)
            .where("eliminado_en", "is", null)
            .forUpdate()
            .executeTakeFirst();

          if (!recurso) {
            throw new NotFoundError(
              `No se encontró ningún recurso activo con el identificador '${item.recursoId}'.`
            );
          }

          if (recurso.es_individual) {
            throw new BadRequestError(
              `El recurso '${recurso.nombre}' es un vehículo o maquinaria individual y no puede descontarse como insumo consumible.`
            );
          }

          if (recurso.estado === "EN_MANTENCION") {
            throw new ConflictError(
              `El recurso '${recurso.nombre}' se encuentra en estado EN_MANTENCION y no puede consumirse en terreno.`
            );
          }

          const asignacion = await trx
            .selectFrom("cuadrilla_recurso")
            .select(["id", "cantidad_asignada", "asignacion_temporal_id"])
            .where("cuadrilla_id", "=", misionExistente.cuadrilla_id)
            .where("recurso_id", "=", item.recursoId)
            .where("activo", "=", true)
            .where("desvinculado_en", "is", null)
            .forUpdate()
            .executeTakeFirst();

          const cantidadInventario = Number(recurso.cantidad_inventario);
          const cantidadEnUso = Number(recurso.cantidad_en_uso ?? 0);
          const cantidadMinima = Number(recurso.cantidad_minima ?? 0);
          const cantidadAsignada = asignacion ? Number(asignacion.cantidad_asignada) : 0;

          const disponibleBodega = Math.max(0, cantidadInventario - cantidadEnUso);
          const totalConsumible = Math.min(
            cantidadInventario,
            cantidadAsignada + disponibleBodega
          );

          if (item.cantidad > totalConsumible) {
            throw new ConflictError(
              `Stock insuficiente para el recurso '${recurso.nombre}' (consumo reportado: ${item.cantidad}, disponible para consumo: ${totalConsumible}).`
            );
          }

          const nuevoInventario = cantidadInventario - item.cantidad;
          const descuentoEnUso = Math.min(item.cantidad, cantidadAsignada);
          const nuevoEnUso = Math.min(
            nuevoInventario,
            Math.max(0, cantidadEnUso - descuentoEnUso)
          );
          const nuevoEstado = calcularDisponibilidadOperativa(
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
              estado: nuevoEstado,
              actualizado_por_id: usuarioId,
              actualizado_en: sql`CURRENT_TIMESTAMP`,
            })
            .where("id", "=", item.recursoId)
            .execute();

          if (asignacion && descuentoEnUso > 0) {
            const restanteAsignado = cantidadAsignada - descuentoEnUso;
            if (restanteAsignado > 0) {
              await trx
                .updateTable("cuadrilla_recurso")
                .set({
                  cantidad_asignada: restanteAsignado,
                })
                .where("id", "=", asignacion.id)
                .execute();
            } else {
              // CHECK (cantidad_asignada > 0) en cuadrilla_recurso exige desvinculación lógica al llegar a 0
              await trx
                .updateTable("cuadrilla_recurso")
                .set({
                  activo: false,
                  desvinculado_en: sql`CURRENT_TIMESTAMP`,
                })
                .where("id", "=", asignacion.id)
                .execute();
            }

            if (asignacion.asignacion_temporal_id) {
              await trx
                .updateTable("asignacion_temporal_recurso")
                .set({
                  cantidad_consumida: sql`cantidad_consumida + ${descuentoEnUso}`,
                  cantidad_en_cuadrilla: sql`GREATEST(0, cantidad_en_cuadrilla - ${descuentoEnUso})`,
                })
                .where("id", "=", asignacion.asignacion_temporal_id)
                .execute();
            }
          }

          const detallesRecurso = parsearObjetoJson(recurso.detalles);
          const unidadRecurso =
            item.unidad ??
            (typeof detallesRecurso.unidad === "string" &&
              detallesRecurso.unidad.trim().length > 0
              ? detallesRecurso.unidad.trim()
              : null);

          materialesPersistidos.push({
            recursoId: recurso.id,
            nombre: recurso.nombre,
            cantidad: item.cantidad,
            unidad: unidadRecurso,
            observacion: item.observacion ?? null,
            stockAnterior: cantidadInventario,
            stockPosterior: nuevoInventario,
          });

          recursosActualizados.push({
            id: recurso.id,
            nombre: recurso.nombre,
            cantidadConsumida: item.cantidad,
            cantidadInventarioAnterior: cantidadInventario,
            cantidadInventarioActual: nuevoInventario,
            cantidadEnUsoActual: nuevoEnUso,
            estado: nuevoEstado,
          });
        }
      }

      // 6. Calcular versión correlativa (MAX + 1), heredar/consolidar afectación social e insertar informe técnico en `reporte_terreno`
      let maxVersionMision = 0;
      let personasAfectadasHeredadas = 0;
      let familiasHeredadas: Array<Record<string, unknown>> = [];

      let consultaPrevios = trx
        .selectFrom("reporte_terreno")
        .select([
          "reporte_terreno.id",
          "reporte_terreno.mision_id",
          "reporte_terreno.version_reporte",
          "reporte_terreno.personas_afectadas",
          "reporte_terreno.detalles_evaluacion",
          "reporte_terreno.creado_en",
        ]);

      if (misionExistente.incidente_id) {
        consultaPrevios = consultaPrevios
          .innerJoin("mision", "mision.id", "reporte_terreno.mision_id")
          .where("mision.incidente_id", "=", misionExistente.incidente_id);
      } else {
        consultaPrevios = consultaPrevios.where(
          "reporte_terreno.mision_id",
          "=",
          misionExistente.id
        );
      }

      const reportesPreviosRaw = await consultaPrevios.execute();
      const reportesPrevios = Array.isArray(reportesPreviosRaw)
        ? reportesPreviosRaw
        : [];
      const reportesMision = reportesPrevios.filter(
        (r) => !r.mision_id || r.mision_id === misionExistente.id
      );
      maxVersionMision = reportesMision.reduce((max, r) => {
        const ver = Number(r.version_reporte ?? 1);
        return Number.isFinite(ver) && ver > max ? Math.trunc(ver) : max;
      }, 0);

      const ordenadosDesc = [...reportesPrevios].sort(
        (a, b) =>
          new Date(b.creado_en ?? 0).getTime() - new Date(a.creado_en ?? 0).getTime()
      );
      for (const repPrevio of ordenadosDesc) {
        const pers = Number(repPrevio.personas_afectadas ?? 0);
        if (pers > 0 && personasAfectadasHeredadas === 0) {
          personasAfectadasHeredadas = Math.trunc(pers);
        }
        if (familiasHeredadas.length === 0 && repPrevio.detalles_evaluacion) {
          const detPrev = parsearObjetoJson(repPrevio.detalles_evaluacion);
          if (Array.isArray(detPrev?.familias) && detPrev.familias.length > 0) {
            familiasHeredadas = detPrev.familias as Array<Record<string, unknown>>;
          }
        }
      }

      const consolidadoFamilias =
        Array.isArray(input.familias) && input.familias.length > 0
          ? consolidarFamiliasCanonicas(
              input.familias as Array<Record<string, unknown>>
            )
          : null;

      const personasAfectadasFinal = consolidadoFamilias
        ? consolidadoFamilias.nucleoFamiliarTotal
        : input.personasAfectadas !== undefined
          ? Math.max(0, Math.trunc(Number(input.personasAfectadas)))
          : personasAfectadasHeredadas;

      const versionReporte = Math.max(maxVersionMision, reportesMision.length) + 1;
      const prioridadSugeridaInc =
        (misionExistente.incidente_prioridad_sugerida as PrioridadIncidente | null) ?? null;
      const prioridadAsignadaInc =
        (misionExistente.incidente_prioridad as PrioridadIncidente | null) ??
        (misionExistente.prioridad as PrioridadIncidente | null) ??
        null;

      const detallesEvaluacionPayload: Record<string, unknown> = {
        tipoReporte: "REPORTE_CUADRILLA",
        resumenFaenas: input.resumenFaenas,
        horasHombre: input.horasHombre,
        estadoTerreno: input.estadoTerreno,
        materialesConsumidos: materialesPersistidos,
        requiereApoyoAdicional: input.requiereApoyoAdicional,
        requiereAsistenciaSocial: input.requiereAsistenciaSocial,
        personasAfectadas: personasAfectadasFinal,
        ...(consolidadoFamilias
          ? {
              familias: consolidadoFamilias.familias,
              familiasAfectadas: consolidadoFamilias.familiasAfectadas,
              nucleoFamiliarTotal: consolidadoFamilias.nucleoFamiliarTotal,
              cantidadNinos: consolidadoFamilias.cantidadNinos,
              cantidadAdultosMayores: consolidadoFamilias.cantidadAdultosMayores,
              personasDiscapacitadas: consolidadoFamilias.personasDiscapacitadas,
              personasElectrodependientes:
                consolidadoFamilias.personasElectrodependientes,
              mascotasAfectadas: consolidadoFamilias.mascotasAfectadas,
              nivelCompromisoVivienda: consolidadoFamilias.nivelCompromisoVivienda,
            }
          : familiasHeredadas.length > 0
            ? { familias: familiasHeredadas }
            : {}),
      };

      const reporteInsertado = await trx
        .insertInto("reporte_terreno")
        .values({
          mision_id: misionExistente.id,
          evaluador_id: usuarioId,
          tipo_reporte: "REPORTE_CUADRILLA",
          dictamen: null,
          motivo_no_abordable: null,
          requiere_asistencia_social: input.requiereAsistenciaSocial,
          version_reporte: versionReporte,
          es_rectificacion: false,
          prioridad_sugerida: prioridadSugeridaInc,
          prioridad_asignada: prioridadAsignadaInc,
          justificacion_prioridad: misionExistente.incidente_justificacion_prioridad ?? null,
          resumen_tecnico: input.resumenFaenas,
          acciones_realizadas: input.resumenFaenas,
          requiere_apoyo_adicional: input.requiereApoyoAdicional,
          danos_estimados: input.danosEstimados,
          observaciones: input.observaciones,
          personas_afectadas: personasAfectadasFinal,
          estado_terreno: input.estadoTerreno,
          horas_hombre: input.horasHombre,
          materiales_consumidos: JSON.stringify(materialesPersistidos),
          detalles_evaluacion: JSON.stringify(detallesEvaluacionPayload),
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // 7. Vincular evidencia multimedia (HU-43) con validación de existencia y propiedad anti-IDOR
      const adjuntosMapeados: CerrarMisionCuadrillaResult["reporteTerreno"]["adjuntos"] = [];
      const adjuntoIdsDirectos = input.adjuntoIds ?? [];
      const adjuntoIdsDesdeObjetos = (input.adjuntos ?? [])
        .map((a) => a.id)
        .filter((id): id is string => Boolean(id));
      const todosLosAdjuntoIds = Array.from(
        new Set([...adjuntoIdsDirectos, ...adjuntoIdsDesdeObjetos])
      );

      if (todosLosAdjuntoIds.length > 0) {
        const adjuntosExistentes = await trx
          .selectFrom("adjunto")
          .select(["id", "incidente_id", "reporte_terreno_id"])
          .where("id", "in", todosLosAdjuntoIds)
          .forUpdate()
          .execute();

        const mapaExistentes = new Map(adjuntosExistentes.map((adj) => [adj.id, adj]));

        for (const reqId of todosLosAdjuntoIds) {
          const existente = mapaExistentes.get(reqId);
          if (!existente) {
            throw new NotFoundError(`El adjunto '${reqId}' no existe en el sistema.`);
          }
          if (existente.reporte_terreno_id !== null) {
            throw new ConflictError(
              `El adjunto '${reqId}' ya se encuentra vinculado a otro reporte de terreno.`
            );
          }
          if (
            existente.incidente_id !== null &&
            existente.incidente_id !== (misionExistente.incidente_id ?? null)
          ) {
            throw new ForbiddenError(
              `El adjunto '${reqId}' pertenece a otro incidente y no puede vincularse a esta misión.`
            );
          }
        }

        const adjuntosVinculados = await trx
          .updateTable("adjunto")
          .set({
            reporte_terreno_id: reporteInsertado.id,
            ...(misionExistente.incidente_id
              ? { incidente_id: misionExistente.incidente_id }
              : {}),
          })
          .where("id", "in", todosLosAdjuntoIds)
          .where("reporte_terreno_id", "is", null)
          .returningAll()
          .execute();

        if (adjuntosVinculados.length !== todosLosAdjuntoIds.length) {
          throw new ConflictError(
            "Uno o más adjuntos fueron vinculados concurrentemente a otro reporte."
          );
        }

        for (const adj of adjuntosVinculados) {
          adjuntosMapeados.push({
            id: adj.id,
            nombreArchivo: adj.nombre_archivo,
            url: adj.url,
            tipoMime: adj.tipo_mime,
            tamanoBytes: Number(adj.tamano_bytes),
            creadoEn: adj.creado_en
              ? new Date(adj.creado_en).toISOString()
              : new Date().toISOString(),
          });
        }
      }

      if (input.adjuntos && input.adjuntos.length > 0) {
        for (const adjInput of input.adjuntos) {
          if (adjInput.id) {
            continue;
          }
          const urlAdj = normalizarTextoOpcional(adjInput.url);
          if (!urlAdj) {
            throw new BadRequestError("Cada adjunto nuevo debe incluir una URL válida.");
          }

          const nombreArchivo =
            normalizarTextoOpcional(adjInput.nombreArchivo ?? adjInput.nombre_archivo) ??
            "evidencia.jpg";
          const tipoMime =
            normalizarTextoOpcional(adjInput.tipoMime ?? adjInput.tipo_mime) ?? "image/jpeg";
          const tamanoBytes = Number(adjInput.tamanoBytes ?? adjInput.tamano_bytes ?? 0);

          const adjCreado = await trx
            .insertInto("adjunto")
            .values({
              nombre_archivo: nombreArchivo,
              url: urlAdj,
              tipo_mime: tipoMime,
              tamano_bytes: tamanoBytes,
              aviso_id: null,
              incidente_id: misionExistente.incidente_id ?? null,
              reporte_terreno_id: reporteInsertado.id,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

          adjuntosMapeados.push({
            id: adjCreado.id,
            nombreArchivo: adjCreado.nombre_archivo,
            url: adjCreado.url,
            tipoMime: adjCreado.tipo_mime,
            tamanoBytes: Number(adjCreado.tamano_bytes),
            creadoEn: adjCreado.creado_en
              ? new Date(adjCreado.creado_en).toISOString()
              : new Date().toISOString(),
          });
        }
      }

      // 8. Transicionar atómicamente `mision.estado = 'COMPLETADA'` con `fecha_cierre = CURRENT_TIMESTAMP`
      const misionActualizada = await trx
        .updateTable("mision")
        .set({
          estado: "COMPLETADA",
          fecha_cierre: sql`CURRENT_TIMESTAMP`,
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", misionId)
        .where("estado", "=", "EN_CURSO")
        .returningAll()
        .executeTakeFirst();

      if (!misionActualizada) {
        throw new ConflictError(
          "La misión fue modificada o cerrada concurrentemente por otro proceso."
        );
      }

      // 9. Bloquear cuadrilla (mision -> recurso -> cuadrilla) y transicionar a DISPONIBLE si no hay otra misión activa
      const cuadrillaBloqueada = await trx
        .selectFrom("cuadrilla")
        .select(["id", "nombre", "estado", "activo", "eliminado_en", "cuadrante_id"])
        .where("id", "=", misionExistente.cuadrilla_id)
        .forUpdate()
        .executeTakeFirst();

      let cuadrillaNombre =
        cuadrillaBloqueada?.nombre ?? misionExistente.cuadrilla_nombre ?? "Cuadrilla Operativa";
      let cuadrillaEstado =
        cuadrillaBloqueada?.estado ?? misionExistente.cuadrilla_estado ?? "EN_MISION";
      let cuadrillaCuadranteId =
        cuadrillaBloqueada?.cuadrante_id ?? misionExistente.cuadrilla_cuadrante_id ?? null;
      const cuadrillaDelegadoId = misionExistente.cuadrilla_delegado_id ?? null;

      if (
        cuadrillaBloqueada &&
        cuadrillaBloqueada.activo !== false &&
        !cuadrillaBloqueada.eliminado_en &&
        cuadrillaBloqueada.estado !== "NO_DISPONIBLE"
      ) {
        const otraMisionActiva = await trx
          .selectFrom("mision")
          .select("id")
          .where("cuadrilla_id", "=", misionExistente.cuadrilla_id)
          .where("id", "!=", misionId)
          .where("estado", "in", ["DESPACHADA", "EN_CURSO"])
          .executeTakeFirst();

        if (!otraMisionActiva) {
          const cuadrillaRes = await trx
            .updateTable("cuadrilla")
            .set({
              estado: "DISPONIBLE",
              actualizado_en: sql`CURRENT_TIMESTAMP`,
              actualizado_por_id: usuarioId,
            })
            .where("id", "=", misionExistente.cuadrilla_id)
            .where("activo", "=", true)
            .where("eliminado_en", "is", null)
            .returning(["id", "nombre", "estado", "cuadrante_id"])
            .executeTakeFirst();

          if (cuadrillaRes) {
            cuadrillaNombre = cuadrillaRes.nombre;
            cuadrillaEstado = cuadrillaRes.estado;
            cuadrillaCuadranteId = cuadrillaRes.cuadrante_id;
          } else {
            cuadrillaEstado = "DISPONIBLE";
          }

          await liberarDotacionCuadrillaDeMision(
            trx,
            misionExistente.cuadrilla_id,
            cuadrillaDelegadoId
          );
        }
      }

      // 10. Actualizar timestamp / derivación social en incidente SIN cerrarlo (evaluación final queda en H86)
      let incidenteResultado: CerrarMisionCuadrillaResult["incidente"] = null;
      if (misionExistente.incidente_id) {
        const requiereAsistenciaSocialFinal = input.requiereAsistenciaSocial
          ? true
          : Boolean(misionExistente.incidente_requiere_asistencia_social);

        const incidenteActualizado = await trx
          .updateTable("incidente")
          .set({
            requiere_asistencia_social: requiereAsistenciaSocialFinal,
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", misionExistente.incidente_id)
          .returning(["id", "codigo", "estado", "prioridad", "requiere_asistencia_social"])
          .executeTakeFirst();

        incidenteResultado = {
          id: incidenteActualizado?.id ?? misionExistente.incidente_id,
          codigo: incidenteActualizado?.codigo ?? misionExistente.incidente_codigo ?? "",
          estado: incidenteActualizado?.estado ?? misionExistente.incidente_estado ?? "EN_ATENCION",
          prioridad:
            incidenteActualizado?.prioridad ??
            misionExistente.incidente_prioridad ??
            misionExistente.prioridad,
          requiereAsistenciaSocial: Boolean(
            incidenteActualizado?.requiere_asistencia_social ?? requiereAsistenciaSocialFinal
          ),
        };
      }

      // 11. Registrar hito de término en `mision_hito`
      const metadatosHito = {
        reporteId: reporteInsertado.id,
        tipoReporte: "REPORTE_CUADRILLA",
        estadoTerreno: input.estadoTerreno,
        horasHombre: input.horasHombre,
        totalMaterialesConsumidos: materialesPersistidos.length,
        materialesConsumidos: materialesPersistidos,
        requiereApoyoAdicional: input.requiereApoyoAdicional,
        requiereAsistenciaSocial: input.requiereAsistenciaSocial,
      };

      const hitoRegistrado = await trx
        .insertInto("mision_hito")
        .values({
          mision_id: misionId,
          hito: "MISION_COMPLETADA",
          descripcion: humanizarTextoConEnums(
            `Informe técnico final enviado por cuadrilla y misión cerrada. Estado final del terreno: ${input.estadoTerreno}. Horas hombre: ${input.horasHombre}.`
          ),
          registrado_por_id: usuarioId,
          latitud: input.latitud ?? null,
          longitud: input.longitud ?? null,
          metadatos: JSON.stringify(metadatosHito),
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // 12. Datos del evaluador
      let evaluadorNombre = "Delegado de Cuadrilla";
      let evaluadorEmail = "cuadrilla@valdivia.cl";
      let evaluadorRut: string | null = null;

      const usr = await trx
        .selectFrom("usuario")
        .select(["nombre", "email", "rut"])
        .where("id", "=", usuarioId)
        .executeTakeFirst();
      if (usr?.nombre) evaluadorNombre = usr.nombre;
      if (usr?.email) evaluadorEmail = usr.email;
      if (usr?.rut) evaluadorRut = usr.rut;

      const fechaCierreIso = misionActualizada.fecha_cierre
        ? new Date(misionActualizada.fecha_cierre).toISOString()
        : new Date().toISOString();
      const actualizadoEnIso = misionActualizada.actualizado_en
        ? new Date(misionActualizada.actualizado_en).toISOString()
        : fechaCierreIso;
      const reporteCreadoEnIso = reporteInsertado.creado_en
        ? new Date(reporteInsertado.creado_en).toISOString()
        : fechaCierreIso;
      const reporteActualizadoEnIso = reporteInsertado.actualizado_en
        ? new Date(reporteInsertado.actualizado_en).toISOString()
        : reporteCreadoEnIso;
      const hitoCreadoEnIso = hitoRegistrado.creado_en
        ? new Date(hitoRegistrado.creado_en).toISOString()
        : fechaCierreIso;

      const estadoOperativoIncidente = misionExistente.incidente_id
        ? await calcularEstadoOperativoIncidenteEnTrx(
            trx,
            misionExistente.incidente_id,
            {
              cuadrillaAceptada: true,
              tieneMisionEnCurso: false,
              faenasCuadrillaCompletadas: true,
              apoyoSolicitado: false,
              requiereCuadrillaAdicional: false,
              detalleApoyoRequerido: null,
            }
          )
        : undefined;

      return {
        reporteTerreno: {
          id: reporteInsertado.id,
          misionId: misionExistente.id,
          tipoReporte: "REPORTE_CUADRILLA",
          dictamen: null,
          motivoNoAbordable: null,
          requiereAsistenciaSocial: input.requiereAsistenciaSocial,
          versionReporte,
          esRectificacion: false,
          etiquetaReporte: "Informe Técnico Final de Cuadrilla (Cierre de Misión)",
          prioridadSugerida: prioridadSugeridaInc,
          prioridadAsignada: prioridadAsignadaInc,
          justificacionPrioridad: misionExistente.incidente_justificacion_prioridad ?? null,
          detallesEvaluacion: detallesEvaluacionPayload,
          evaluador: {
            id: usuarioId,
            nombre: evaluadorNombre,
            email: evaluadorEmail,
            rut: evaluadorRut,
          },
          resumenTecnico: reporteInsertado.resumen_tecnico ?? input.resumenFaenas,
          accionesRealizadas: reporteInsertado.acciones_realizadas ?? input.resumenFaenas,
          requiereApoyoAdicional: Boolean(
            reporteInsertado.requiere_apoyo_adicional ?? input.requiereApoyoAdicional
          ),
          danosEstimados: reporteInsertado.danos_estimados ?? input.danosEstimados,
          observaciones: reporteInsertado.observaciones ?? input.observaciones,
          personasAfectadas: Number(
            reporteInsertado.personas_afectadas ?? personasAfectadasFinal
          ),
          estadoTerreno: reporteInsertado.estado_terreno ?? input.estadoTerreno,
          horasHombre: Number(reporteInsertado.horas_hombre ?? input.horasHombre),
          materialesConsumidos: materialesPersistidos,
          adjuntos: adjuntosMapeados,
          creadoEn: reporteCreadoEnIso,
          actualizadoEn: reporteActualizadoEnIso,
        },
        mision: {
          id: misionActualizada.id,
          codigo: misionActualizada.codigo,
          titulo: misionActualizada.titulo,
          tipoMision:
            misionActualizada.tipo_mision as CerrarMisionCuadrillaResult["mision"]["tipoMision"],
          estado:
            misionActualizada.estado as CerrarMisionCuadrillaResult["mision"]["estado"],
          prioridad: misionActualizada.prioridad as PrioridadIncidente,
          incidenteId: misionActualizada.incidente_id,
          cuadrillaId: misionActualizada.cuadrilla_id,
          fechaInicio: misionActualizada.fecha_inicio
            ? new Date(misionActualizada.fecha_inicio).toISOString()
            : null,
          fechaCierre: fechaCierreIso,
          actualizadoEn: actualizadoEnIso,
        },
        cuadrilla: {
          id: misionExistente.cuadrilla_id,
          nombre: cuadrillaNombre,
          estado: cuadrillaEstado,
          cuadranteId: cuadrillaCuadranteId,
        },
        incidente: incidenteResultado,
        recursosActualizados,
        hito: {
          id: hitoRegistrado.id,
          misionId: hitoRegistrado.mision_id,
          hito: hitoRegistrado.hito,
          descripcion: hitoRegistrado.descripcion,
          registradoPorId: hitoRegistrado.registrado_por_id,
          latitud:
            hitoRegistrado.latitud !== null && hitoRegistrado.latitud !== undefined
              ? Number(hitoRegistrado.latitud)
              : null,
          longitud:
            hitoRegistrado.longitud !== null && hitoRegistrado.longitud !== undefined
              ? Number(hitoRegistrado.longitud)
              : null,
          metadatos: metadatosHito,
          creadoEn: hitoCreadoEnIso,
        },
        ...(estadoOperativoIncidente ? { estadoOperativoIncidente } : {}),
      };
    });
  };

  return await ejecutarTransaccion();
}

// ========================================================
// HU-44: Solicitar Apoyo Adicional en Reporte de Terreno
// ========================================================

export interface RegistrarSolicitudApoyoResult {
  reporteId: string;
  misionId: string;
  misionCodigo: string;
  cuadrillaId: string | null;
  cuadrillaNombre: string | null;
  evaluadorId: string;
  evaluadorNombre: string | null;
  incidente: {
    id: string;
    codigo: string;
    estado: string;
    prioridad: string;
  } | null;
  requiereApoyoAdicional: boolean;
  requiereCuadrillaAdicional: boolean;
  detalleApoyoRequerido: string | null;
  hito: {
    id: string;
    misionId: string;
    hito: string;
    descripcion: string;
    registradoPorId: string | null;
    latitud: number | null;
    longitud: number | null;
    creadoEn: string;
  } | null;
  estadoOperativoIncidente?: EstadoOperativoIncidenteResult;
  creadoEn: string;
}

/**
 * Registra atómicamente una solicitud de apoyo adicional en terreno (HU-44).
 *
 * 1. Verifica existencia de la misión y bloquea la fila.
 * 2. Valida pertenencia del usuario a la cuadrilla (delegado) o patrulla (líder), salvo Administrador.
 * 3. Exige que la misión se encuentre en estado `EN_CURSO`.
 * 4. Persiste el registro en `reporte_terreno` (`tipo_reporte = 'SOLICITUD_APOYO'`) con
 *    `requiere_apoyo_adicional`, `requiere_cuadrilla_adicional` y `detalle_apoyo_requerido`.
 * 5. Si `requiereApoyoAdicional` es true, inserta el hito `APOYO_SOLICITADO` en `mision_hito`.
 * 6. Si la misión posee un incidente asociado, actualiza `incidente.actualizado_en`.
 */
export async function registrarSolicitudApoyoMisionRepo(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: SolicitarApoyoMisionInput
): Promise<RegistrarSolicitudApoyoResult> {
  const ejecutarTransaccion = async (): Promise<RegistrarSolicitudApoyoResult> => {
    return await db.transaction().execute(async (trx) => {
      const mision = await trx
        .selectFrom("mision")
        .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
        .leftJoin(
          "patrulla_verificadora",
          "patrulla_verificadora.id",
          "mision.patrulla_id"
        )
        .leftJoin("incidente", "incidente.id", "mision.incidente_id")
        .select([
          "mision.id",
          "mision.codigo",
          "mision.estado",
          "mision.tipo_mision",
          "mision.cuadrilla_id",
          "mision.patrulla_id",
          "mision.incidente_id",
          "cuadrilla.nombre as cuadrilla_nombre",
          "cuadrilla.activo as cuadrilla_activo",
          "cuadrilla.eliminado_en as cuadrilla_eliminado_en",
          "cuadrilla.usuario_delegado_id as cuadrilla_delegado_id",
          "patrulla_verificadora.usuario_lider_id as patrulla_lider_id",
          "incidente.codigo as incidente_codigo",
          "incidente.estado as incidente_estado",
          "incidente.prioridad as incidente_prioridad",
        ])
        .where("mision.id", "=", misionId)
        .forUpdate("mision")
        .executeTakeFirst();

      if (!mision) {
        throw new NotFoundError(
          "No se encontró ninguna misión con el identificador proporcionado."
        );
      }

      if (!mision.cuadrilla_id || mision.tipo_mision === "VERIFICACION") {
        throw new ConflictError(
          "Solo es posible solicitar apoyo adicional en terreno para misiones que cuenten con una cuadrilla operativa asignada."
        );
      }

      if (!esAdmin) {
        const esDelegadoCuadrilla = mision.cuadrilla_delegado_id === usuarioId;

        if (!esDelegadoCuadrilla) {
          throw new ForbiddenError(
            "No tiene autorización para registrar solicitudes de apoyo sobre una misión asignada a otra unidad operativa."
          );
        }
      }

      if (mision.estado !== "EN_CURSO") {
        throw new ConflictError(
          `Solo es posible solicitar apoyo adicional en terreno cuando la misión está en estado 'EN_CURSO' (estado actual: '${mision.estado}').`
        );
      }

      if (
        mision.cuadrilla_activo === false ||
        (mision.cuadrilla_eliminado_en !== null && mision.cuadrilla_eliminado_en !== undefined)
      ) {
        throw new ConflictError(
          "No es posible solicitar apoyo adicional porque la cuadrilla asignada se encuentra desactivada o dada de baja."
        );
      }

      if (
        mision.incidente_id &&
        mision.incidente_estado &&
        ["RESUELTO", "NO_ABORDABLE"].includes(mision.incidente_estado.toUpperCase())
      ) {
        throw new ConflictError(
          `No es posible solicitar apoyo adicional porque el incidente asociado se encuentra en estado terminal '${mision.incidente_estado}'.`
        );
      }

      const maxVersionRow = await trx
        .selectFrom("reporte_terreno")
        .select(sql<number>`COALESCE(MAX(version_reporte), 0)`.as("max_version"))
        .where("mision_id", "=", misionId)
        .executeTakeFirst();
      const siguienteVersion = Number(maxVersionRow?.max_version ?? 0) + 1;

      const evaluador = await trx
        .selectFrom("usuario")
        .select(["id", "nombre"])
        .where("id", "=", usuarioId)
        .executeTakeFirst();

      const requiereCuadrillaAdicional = input.requiereApoyoAdicional
        ? Boolean(input.requiereCuadrillaAdicional)
        : false;
      const detalleNormalizado = input.requiereApoyoAdicional
        ? (input.detalleApoyoRequerido ?? "").trim()
        : null;

      const resumenTecnico =
        input.resumenTecnico?.trim() ||
        (input.requiereApoyoAdicional
          ? `Solicitud de apoyo adicional en terreno: ${detalleNormalizado}`
          : "Actualización en terreno sin requerimiento de apoyo adicional");

      const reporteCreado = await trx
        .insertInto("reporte_terreno")
        .values({
          mision_id: misionId,
          evaluador_id: usuarioId,
          tipo_reporte: "SOLICITUD_APOYO",
          version_reporte: siguienteVersion,
          resumen_tecnico: resumenTecnico,
          requiere_apoyo_adicional: input.requiereApoyoAdicional,
          requiere_cuadrilla_adicional: requiereCuadrillaAdicional,
          detalle_apoyo_requerido: detalleNormalizado,
          observaciones: input.observaciones ?? null,
          estado_terreno: "EN_CURSO",
        })
        .returning(["id", "creado_en"])
        .executeTakeFirstOrThrow();

      let hitoResultado: RegistrarSolicitudApoyoResult["hito"] = null;
      if (input.requiereApoyoAdicional && detalleNormalizado) {
        const hitoInsertado = await trx
          .insertInto("mision_hito")
          .values({
            mision_id: misionId,
            hito: "APOYO_SOLICITADO",
            descripcion: detalleNormalizado,
            registrado_por_id: usuarioId,
            metadatos: JSON.stringify({
              reporteId: reporteCreado.id,
              requiereCuadrillaAdicional,
            }),
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        hitoResultado = {
          id: hitoInsertado.id,
          misionId: hitoInsertado.mision_id,
          hito: hitoInsertado.hito,
          descripcion: hitoInsertado.descripcion,
          registradoPorId: hitoInsertado.registrado_por_id,
          latitud:
            hitoInsertado.latitud !== null && hitoInsertado.latitud !== undefined
              ? Number(hitoInsertado.latitud)
              : null,
          longitud:
            hitoInsertado.longitud !== null && hitoInsertado.longitud !== undefined
              ? Number(hitoInsertado.longitud)
              : null,
          creadoEn: new Date(hitoInsertado.creado_en).toISOString(),
        };
      }

      let estadoOperativoIncidente: EstadoOperativoIncidenteResult | undefined;
      if (mision.incidente_id) {
        await trx
          .updateTable("incidente")
          .set({ actualizado_en: sql`CURRENT_TIMESTAMP` })
          .where("id", "=", mision.incidente_id)
          .execute();

        if (!input.requiereApoyoAdicional) {
          estadoOperativoIncidente = await calcularEstadoOperativoIncidenteEnTrx(
            trx,
            mision.incidente_id
          );
        }
      }

      return {
        reporteId: reporteCreado.id,
        misionId: mision.id,
        misionCodigo: mision.codigo,
        cuadrillaId: mision.cuadrilla_id ?? null,
        cuadrillaNombre: mision.cuadrilla_nombre ?? null,
        evaluadorId: usuarioId,
        evaluadorNombre: evaluador?.nombre ?? null,
        incidente: mision.incidente_id
          ? {
              id: mision.incidente_id,
              codigo: mision.incidente_codigo ?? "",
              estado: mision.incidente_estado ?? "EN_ATENCION",
              prioridad: mision.incidente_prioridad ?? "MEDIA",
            }
          : null,
        requiereApoyoAdicional: input.requiereApoyoAdicional,
        requiereCuadrillaAdicional,
        detalleApoyoRequerido: detalleNormalizado,
        hito: hitoResultado,
        ...(estadoOperativoIncidente ? { estadoOperativoIncidente } : {}),
        creadoEn: new Date(reporteCreado.creado_en).toISOString(),
      };
    });
  };

  return await ejecutarTransaccion();
}

export interface ReportarLlegadaResultado {
  hito: {
    id: string;
    hitoId: string;
    misionId: string;
    codigoMision: string;
    hito: "LLEGADA_TERRENO";
    descripcion: string;
    latitud: number;
    longitud: number;
    registradoEn: string;
    registradoPor: {
      id: string;
      nombre: string;
    };
    estadoMision: string;
    miembrosActualizados: number;
  };
  mision: {
    id: string;
    codigo: string;
    estado: string;
    tipoMision: string;
    cuadrillaId: string | null;
    cuadrillaNombre: string | null;
    incidenteId: string | null;
    incidenteCodigo: string | null;
    prioridad: string | null;
    fechaInicio: string | null;
  };
}

/**
 * Registra atómicamente la llegada a terreno de una cuadrilla (HU-42).
 *
 * 1. Verifica la existencia de la misión y bloquea la fila (`FOR UPDATE OF mision`) para evitar concurrencia.
 * 2. Valida que la misión posea una cuadrilla asignada y que el usuario sea el delegado de la misma (o Administrador).
 * 3. Valida invariantes ICS de cuadrilla activa, incidente no terminado y estado operativo de misión.
 * 4. Valida que no se haya reportado previamente el hito LLEGADA_TERRENO (409 Conflict).
 * 5. Inserta el hito 'LLEGADA_TERRENO' en 'mision_hito' con coordenadas PostGIS.
 * 6. Transiciona 'mision.estado' a 'EN_CURSO' si estaba 'DESPACHADA', fija 'fecha_inicio' y sincroniza cuadrilla e incidente.
 * 7. Actualiza 'personal.ultima_ubicacion' y 'personal.ultima_actualizacion_ubicacion' solo para integrantes y usuarios activos.
 */
export async function reportarLlegadaCuadrillaRepo(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: ReportarLlegadaBody
): Promise<ReportarLlegadaResultado> {
  return await db.transaction().execute(async (trx) => {
    // 1. Obtener la misión con su cuadrilla e incidente asociados y bloquear para actualización
    const mision = await trx
      .selectFrom("mision")
      .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
      .leftJoin("incidente", "incidente.id", "mision.incidente_id")
      .select([
        "mision.id",
        "mision.codigo",
        "mision.estado",
        "mision.tipo_mision",
        "mision.prioridad",
        "mision.cuadrilla_id",
        "mision.incidente_id",
        "mision.fecha_inicio",
        "cuadrilla.usuario_delegado_id",
        "cuadrilla.nombre as cuadrilla_nombre",
        "cuadrilla.estado as cuadrilla_estado",
        "cuadrilla.activo as cuadrilla_activo",
        "cuadrilla.eliminado_en as cuadrilla_eliminado_en",
        "incidente.codigo as incidente_codigo",
        "incidente.codigo_seguimiento as incidente_codigo_seguimiento",
        "incidente.estado as incidente_estado",
        "incidente.prioridad as incidente_prioridad",
        "incidente.cuadrante_id as incidente_cuadrante_id",
      ])
      .where("mision.id", "=", misionId)
      .forUpdate("mision")
      .executeTakeFirst();

    if (!mision) {
      throw new NotFoundError("No se encontró ninguna misión con el identificador proporcionado.");
    }

    if (!mision.cuadrilla_id) {
      throw new BadRequestError("La misión no tiene una cuadrilla operativa asignada.");
    }

    // 2. Validar pertenencia táctica: solo el delegado asignado o un Administrador pueden reportar arribo
    if (!esAdmin && mision.usuario_delegado_id !== usuarioId) {
      throw new ForbiddenError(
        "Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno."
      );
    }

    // 3. Validar invariantes ICS de cuadrilla activa, incidente no terminado y estado operativo de misión
    if (
      (mision.cuadrilla_eliminado_en !== undefined && mision.cuadrilla_eliminado_en !== null) ||
      mision.cuadrilla_activo === false
    ) {
      throw new ConflictError(
        "La cuadrilla operativa asignada a la misión ha sido desactivada o dada de baja."
      );
    }

    if (mision.cuadrilla_estado === "NO_DISPONIBLE") {
      throw new ConflictError(
        "La cuadrilla operativa asignada se encuentra en estado 'NO_DISPONIBLE'."
      );
    }

    if (
      mision.incidente_id &&
      mision.incidente_estado !== undefined &&
      mision.incidente_estado !== null &&
      !["REPORTADO", "VERIFICANDO", "EN_ATENCION"].includes(mision.incidente_estado)
    ) {
      throw new ConflictError(
        `El incidente asociado no se encuentra en un estado válido para atención (estado actual: '${mision.incidente_estado}').`
      );
    }

    if (!["DESPACHADA", "EN_CURSO"].includes(mision.estado)) {
      throw new ConflictError(
        `No es posible reportar llegada a terreno para una misión con estado ${mision.estado}.`
      );
    }

    // 4. Validar que no se haya reportado la llegada con anterioridad
    const hitoPrevio = await trx
      .selectFrom("mision_hito")
      .select("id")
      .where("mision_id", "=", misionId)
      .where("hito", "=", "LLEGADA_TERRENO")
      .executeTakeFirst();

    if (hitoPrevio) {
      throw new ConflictError("La llegada a terreno ya fue reportada previamente para esta misión.");
    }

    // 5. Insertar hito LLEGADA_TERRENO en mision_hito
    const glosaHito = input.observaciones
      ? `Llegada a terreno reportada. ${input.observaciones}`
      : "Llegada a terreno reportada por la brigada operativa.";

    const hitoInsertado = await trx
      .insertInto("mision_hito")
      .values({
        mision_id: misionId,
        hito: "LLEGADA_TERRENO",
        descripcion: glosaHito,
        registrado_por_id: usuarioId,
        latitud: input.latitud,
        longitud: input.longitud,
        ubicacion: sql`ST_SetSRID(ST_MakePoint(${input.longitud}, ${input.latitud}), 4326)`,
        creado_en: sql`CURRENT_TIMESTAMP`,
      })
      .returning([
        "id",
        "mision_id",
        "hito",
        "descripcion",
        "latitud",
        "longitud",
        "registrado_por_id",
        "creado_en",
      ])
      .executeTakeFirstOrThrow();

    // 6. Transicionar misión a EN_CURSO si estaba DESPACHADA, fijar fecha_inicio y sincronizar cuadrilla/incidente
    const transicionaDesdeDespachada = mision.estado === "DESPACHADA";
    const nuevoEstado = transicionaDesdeDespachada ? "EN_CURSO" : mision.estado;
    const fechaInicioEfectiva = mision.fecha_inicio ?? hitoInsertado.creado_en;

    await trx
      .updateTable("mision")
      .set({
        estado: nuevoEstado,
        fecha_inicio: mision.fecha_inicio ?? sql`CURRENT_TIMESTAMP`,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", misionId)
      .execute();

    if (transicionaDesdeDespachada) {
      await trx
        .updateTable("cuadrilla")
        .set({
          estado: "EN_MISION",
          actualizado_en: sql`CURRENT_TIMESTAMP`,
          actualizado_por_id: usuarioId,
        })
        .where("id", "=", mision.cuadrilla_id)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .execute();

      if (mision.incidente_id) {
        await trx
          .updateTable("incidente")
          .set({
            estado: "EN_ATENCION",
            actualizado_en: sql`CURRENT_TIMESTAMP`,
          })
          .where("id", "=", mision.incidente_id)
          .where("estado", "in", ["REPORTADO", "VERIFICANDO", "EN_ATENCION"])
          .execute();
      }
    }

    // 7. Actualizar última ubicación en personal solo para integrantes activos vigentes y usuarios activos
    const integrantesCuadrilla = await trx
      .selectFrom("cuadrilla_personal")
      .select("personal_id")
      .where("cuadrilla_id", "=", mision.cuadrilla_id)
      .where("activo", "=", true)
      .where("desvinculado_en", "is", null)
      .execute();

    const personalIds = integrantesCuadrilla.map((i) => i.personal_id);

    let miembrosActualizados = 0;
    const updateResult = await trx
      .updateTable("personal")
      .set({
        ultima_ubicacion: sql`ST_SetSRID(ST_MakePoint(${input.longitud}, ${input.latitud}), 4326)`,
        ultima_actualizacion_ubicacion: sql`CURRENT_TIMESTAMP`,
      })
      .where(
        "usuario_id",
        "in",
        trx.selectFrom("usuario").select("id").where("activo", "=", true)
      )
      .where((eb) => {
        const condiciones = [];
        if (personalIds.length > 0) {
          condiciones.push(eb("id", "in", personalIds));
        }
        if (mision.usuario_delegado_id) {
          condiciones.push(eb("usuario_id", "=", mision.usuario_delegado_id));
        }
        if (condiciones.length === 0) {
          return eb(sql`false`, "=", true);
        }
        return eb.or(condiciones);
      })
      .executeTakeFirst();

    miembrosActualizados = Number(updateResult.numUpdatedRows ?? 0);

    // 8. Consultar nombre del usuario para el payload
    const usuarioRegistrador = await trx
      .selectFrom("usuario")
      .select(["id", "nombre"])
      .where("id", "=", usuarioId)
      .executeTakeFirst();

    const fechaIso =
      hitoInsertado.creado_en instanceof Date
        ? hitoInsertado.creado_en.toISOString()
        : new Date(hitoInsertado.creado_en).toISOString();

    const fechaInicioIso =
      fechaInicioEfectiva instanceof Date
        ? fechaInicioEfectiva.toISOString()
        : fechaInicioEfectiva
          ? new Date(fechaInicioEfectiva).toISOString()
          : fechaIso;

    return {
      hito: {
        id: hitoInsertado.id,
        hitoId: hitoInsertado.id,
        misionId: hitoInsertado.mision_id,
        codigoMision: mision.codigo,
        hito: "LLEGADA_TERRENO",
        descripcion: hitoInsertado.descripcion,
        latitud: Number(hitoInsertado.latitud),
        longitud: Number(hitoInsertado.longitud),
        registradoEn: fechaIso,
        registradoPor: {
          id: usuarioRegistrador?.id ?? usuarioId,
          nombre: usuarioRegistrador?.nombre ?? "Delegado de Cuadrilla",
        },
        estadoMision: nuevoEstado,
        miembrosActualizados,
      },
      mision: {
        id: mision.id,
        codigo: mision.codigo,
        estado: nuevoEstado,
        tipoMision: mision.tipo_mision,
        cuadrillaId: mision.cuadrilla_id,
        cuadrillaNombre: mision.cuadrilla_nombre ?? null,
        incidenteId: mision.incidente_id ?? null,
        incidenteCodigo: mision.incidente_codigo ?? null,
        prioridad: mision.incidente_prioridad ?? mision.prioridad ?? null,
        fechaInicio: fechaInicioIso,
      },
    };
  });
}
