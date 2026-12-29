import { db } from "@/lib/db";
import { sql } from "kysely";
import { sanitizarPatronBusquedaIlike } from "@/lib/shared/supervisor-filters.schema";
import type { ListarIncidentesQuery } from "./incidente-kanban.schema";

export interface FilaIncidenteResumen {
  id: string;
  codigo: string;
  codigo_seguimiento: string;
  tipo_afectacion: string;
  descripcion: string | null;
  direccion_texto: string;
  latitud: number | string;
  longitud: number | string;
  estado: string;
  prioridad: string;
  prioridad_sugerida?: string | null;
  justificacion_prioridad?: string | null;
  total_reportes_terreno?: number | string;
  requiere_asistencia_social: boolean;
  personas_afectadas?: number | string | null;
  evento_asistencia_social_resumen?: Record<string, unknown> | string | null;
  fecha_cierre?: Date | string | null;
  motivo_no_abordable?: string | null;
  dictamen_terreno?: string | null;
  fuente_origen: string;
  evento_atp_id: string | null;
  informante_nombre: string | null;
  cuadrante_nombre: string | null;
  total_misiones: number | string;
  tiene_mision_despachada?: boolean;
  tiene_mision_en_curso?: boolean;
  cuadrilla_aceptada?: boolean | number;
  cuadrilla_en_terreno?: boolean | number;
  trazabilidad_notificacion?: string | null;
  trazabilidad_mision_id?: string | null;
  trazabilidad_tipo_unidad?: string | null;
  verificado?: boolean | number;
  faenas_cuadrilla_completadas?: boolean | number;
  estado_terreno_final?: string | null;
  horas_hombre_registradas?: number | string | null;
  reclasificado_en_terreno?: boolean | number;
  justificacion_reclasificacion?: string | null;
  apoyo_solicitado?: boolean | number;
  requiere_cuadrilla_adicional?: boolean | number;
  detalle_apoyo_requerido?: string | null;
  creado_en: Date | string;
  actualizado_en: Date | string;
}

/**
 * Ventana temporal por defecto (en días) para incidentes cerrados (`RESUELTO` / `NO_ABORDABLE`)
 * en la vista de supervisión (H47). Los incidentes activos siempre se muestran.
 */
export const VENTANA_DIAS_CERRADOS_SUPERVISION = 30;

/**
 * Sanea los caracteres comodín de PostgreSQL (`\`, `%`, `_`) para búsqueda literal con `ILIKE`
 * conforme al estándar H34 (§1.4).
 */
export function sanearPatronBusqueda(termino: string): string {
  return `%${sanitizarPatronBusquedaIlike(termino)}%`;
}

/**
 * Consulta la lista paginada de incidentes con filtros opcionales para el tablero Kanban
 * y la vista de supervisión en solo lectura (H47).
 */
export async function listarIncidentesPaginadosRepo(
  filtros: ListarIncidentesQuery,
  dbInstancia = db,
  opciones?: { excluirReportados?: boolean }
) {
  let consultaBase = dbInstancia
    .selectFrom("incidente")
    .leftJoin("informante", "informante.id", "incidente.informante_id")
    .leftJoin("cuadrante", "cuadrante.id", "incidente.cuadrante_id");

  // Exclusión estricta de incidentes REPORTADO (aún no derivados por Encargado de Operaciones)
  if (opciones?.excluirReportados) {
    consultaBase = consultaBase.where(sql<boolean>`upper(incidente.estado) <> 'REPORTADO'`);
  }

  // Filtro por Estado (en mayúsculas canónicas conforme a GEMINI.md §6 para aprovechar idx_incidente_cuadrante_estado_creado_en)
  if (filtros.estado) {
    consultaBase = consultaBase.where("incidente.estado", "=", filtros.estado);
  }

  // Filtro por Prioridad
  if (filtros.prioridad) {
    consultaBase = consultaBase.where("incidente.prioridad", "=", filtros.prioridad);
  }

  // Filtro por Tipo de Afectación
  if (filtros.tipoAfectacion && filtros.tipoAfectacion.trim() !== "") {
    consultaBase = consultaBase.where(
      "incidente.tipo_afectacion",
      "=",
      filtros.tipoAfectacion.trim()
    );
  }

  // Filtro por Búsqueda de Texto (comodines saneados según estándar H34 §1.4)
  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${sanitizarPatronBusquedaIlike(filtros.busqueda)}%`;
    consultaBase = consultaBase.where((eb) =>
      eb.or([
        eb("incidente.codigo", "ilike", patron),
        eb("incidente.folio", "ilike", patron),
        eb("incidente.codigo_seguimiento", "ilike", patron),
        eb("incidente.tipo_afectacion", "ilike", patron),
        eb("incidente.direccion_texto", "ilike", patron),
        eb("incidente.descripcion", "ilike", patron),
      ])
    );
  }

  // Filtro por Cuadrante Territorial
  if (filtros.cuadranteId) {
    consultaBase = consultaBase.where("incidente.cuadrante_id", "=", filtros.cuadranteId);
  }

  // Filtro por Fuente de Origen
  if (filtros.fuenteOrigen) {
    consultaBase = consultaBase.where("incidente.fuente_origen", "=", filtros.fuenteOrigen);
  }

  // Filtro por Evento ATP (H60)
  if (filtros.eventoAtpId) {
    consultaBase = consultaBase.where(
      "incidente.evento_atp_id",
      "=",
      filtros.eventoAtpId
    );
  }

  // Filtro Temporal: fecha exacta, soloHoy, rango explícito (fechaDesde/fechaHasta) o ventana supervisión (30 días cerrados)
  if (filtros.fecha) {
    consultaBase = consultaBase
      .where(
        "incidente.creado_en",
        ">=",
        sql<Date>`(${sql.val(filtros.fecha)}::timestamp AT TIME ZONE 'America/Santiago')`
      )
      .where(
        "incidente.creado_en",
        "<",
        sql<Date>`((${sql.val(filtros.fecha)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
      );
  } else if (filtros.soloHoy) {
    consultaBase = consultaBase
      .where(
        "incidente.creado_en",
        ">=",
        sql<Date>`((CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date::timestamp AT TIME ZONE 'America/Santiago')`
      )
      .where(
        "incidente.creado_en",
        "<",
        sql<Date>`(((CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
      );
  } else if (filtros.fechaDesde || filtros.fechaHasta) {
    if (filtros.fechaDesde) {
      consultaBase = consultaBase.where(
        "incidente.creado_en",
        ">=",
        sql<Date>`(${sql.val(filtros.fechaDesde)}::timestamp AT TIME ZONE 'America/Santiago')`
      );
    }
    if (filtros.fechaHasta) {
      consultaBase = consultaBase.where(
        "incidente.creado_en",
        "<",
        sql<Date>`((${sql.val(filtros.fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
      );
    }
  } else if (filtros.vista === "supervision") {
    // En supervisión (H47): los incidentes activos siempre aparecen; cerrados solo en los últimos 30 días en hora Chile
    consultaBase = consultaBase.where((eb) =>
      eb.or([
        sql<boolean>`upper(incidente.estado) NOT IN ('RESUELTO', 'NO_ABORDABLE')`,
        sql<boolean>`COALESCE(incidente.fecha_cierre, incidente.creado_en) >= (((CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date - INTERVAL '30 days') AT TIME ZONE 'America/Santiago')`,
      ])
    );
  }

  // Conteo total para metadatos de paginación
  const resultadoConteo = await consultaBase
    .select(sql<number>`count(incidente.id)::int`.as("total"))
    .executeTakeFirst();

  const total = Number(resultadoConteo?.total ?? 0);

  const limite = filtros.limit ?? 20;
  const desplazamiento = ((filtros.page ?? 1) - 1) * limite;

  // Vista de supervisión (H47): proyección liviana sin subconsultas exclusivas de tarjetas Kanban
  // y orden determinista por actividad (EN_ATENCION -> VERIFICANDO -> REPORTADO -> cerrados) y fecha descendente.
  if (filtros.vista === "supervision") {
    let querySupervision = consultaBase.select([
      "incidente.id",
      "incidente.codigo",
      "incidente.codigo_seguimiento",
      "incidente.tipo_afectacion",
      "incidente.descripcion",
      "incidente.direccion_texto",
      "incidente.latitud",
      "incidente.longitud",
      "incidente.estado",
      "incidente.prioridad",
      "incidente.prioridad_sugerida",
      "incidente.justificacion_prioridad",
      "incidente.requiere_asistencia_social",
      "incidente.fecha_cierre",
      "incidente.motivo_no_abordable",
      "incidente.fuente_origen",
      "incidente.evento_atp_id",
      "informante.nombre as informante_nombre",
      "cuadrante.nombre as cuadrante_nombre",
      "incidente.creado_en",
      "incidente.actualizado_en",
      (eb) =>
        eb
          .selectFrom("mision")
          .select(sql<number>`count(mision.id)::int`.as("count"))
          .whereRef("mision.incidente_id", "=", "incidente.id")
          .as("total_misiones"),
    ]);

    const dir = filtros.orden ?? "desc";
    switch (filtros.ordenarPor) {
      case "codigo":
        querySupervision = querySupervision.orderBy("incidente.codigo", dir);
        break;
      case "prioridad":
        querySupervision = querySupervision.orderBy(
          sql`CASE upper(incidente.prioridad)
            WHEN 'CRITICA' THEN 4
            WHEN 'ALTA' THEN 3
            WHEN 'MEDIA' THEN 2
            WHEN 'BAJA' THEN 1
            ELSE 0
          END`,
          dir
        );
        break;
      case "estado":
        querySupervision = querySupervision.orderBy("incidente.estado", dir);
        break;
      case "creadoEn":
        querySupervision = querySupervision.orderBy("incidente.creado_en", dir);
        break;
      default:
        querySupervision = querySupervision
          .orderBy(
            sql`CASE upper(incidente.estado)
              WHEN 'EN_ATENCION' THEN 1
              WHEN 'VERIFICANDO' THEN 2
              WHEN 'REPORTADO' THEN 3
              ELSE 4
            END`,
            "asc"
          )
          .orderBy("incidente.creado_en", "desc");
        break;
    }

    const filasSupervision = await querySupervision
      .orderBy("incidente.id", "desc")
      .limit(limite)
      .offset(desplazamiento)
      .execute();

    return {
      filas: filasSupervision as unknown as FilaIncidenteResumen[],
      total,
    };
  }

  // Obtener filas paginadas (vista Kanban por defecto, comportamiento operativo intacto)
  const ejecutarConsultaFilas = () => {
    let queryKanban = consultaBase.select([
        "incidente.id",
        "incidente.codigo",
        "incidente.codigo_seguimiento",
        "incidente.tipo_afectacion",
        "incidente.descripcion",
        "incidente.direccion_texto",
        "incidente.latitud",
        "incidente.longitud",
        "incidente.estado",
        "incidente.prioridad",
        "incidente.prioridad_sugerida",
        "incidente.justificacion_prioridad",
        "incidente.requiere_asistencia_social",
        sql<number>`COALESCE(
          (
            SELECT rt.personas_afectadas
            FROM reporte_terreno rt
            INNER JOIN mision m ON m.id = rt.mision_id
            WHERE m.incidente_id = incidente.id
              AND COALESCE(rt.personas_afectadas, 0) > 0
            ORDER BY
              CASE rt.tipo_reporte
                WHEN 'REPORTE_CUADRILLA' THEN 3
                WHEN 'VERIFICACION_CIERRE' THEN 2
                WHEN 'EVALUACION_PRIORIDAD' THEN 1
                ELSE 0
              END DESC,
              COALESCE(rt.version_reporte, 0) DESC,
              rt.creado_en DESC
            LIMIT 1
          ),
          (
            SELECT eas.personas_afectadas
            FROM evento_asistencia_social eas
            WHERE eas.incidente_id = incidente.id
              AND eas.eliminado_en IS NULL
              AND eas.estado <> 'DESCARTADO'
            ORDER BY eas.creado_en DESC
            LIMIT 1
          ),
          0
        )::int`.as("personas_afectadas"),
        sql<Record<string, unknown> | null>`(
          SELECT json_build_object(
            'id', eas.id,
            'codigo', eas.codigo,
            'estado', eas.estado,
            'asistenteSocialId', eas.asistente_social_id,
            'asistenteSocialNombre', asu.nombre,
            'personasAfectadas', eas.personas_afectadas,
            'familiasAfectadas', eas.familias_afectadas,
            'prioridad', eas.prioridad,
            'actualizadoEn', eas.actualizado_en
          )
          FROM evento_asistencia_social eas
          LEFT JOIN usuario asu ON asu.id = eas.asistente_social_id
          WHERE eas.incidente_id = incidente.id
            AND eas.eliminado_en IS NULL
            AND eas.estado <> 'DESCARTADO'
          ORDER BY eas.creado_en DESC
          LIMIT 1
        )`.as("evento_asistencia_social_resumen"),
        "incidente.fecha_cierre",
        "incidente.motivo_no_abordable",
        "incidente.fuente_origen",
        "incidente.evento_atp_id",
        "informante.nombre as informante_nombre",
        "cuadrante.nombre as cuadrante_nombre",
        "incidente.creado_en",
        "incidente.actualizado_en",
        (eb) =>
          eb
            .selectFrom("mision")
            .select(sql<number>`count(mision.id)::int`.as("count"))
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .as("total_misiones"),
        sql<number>`(
          SELECT count(rt.id)::int
          FROM reporte_terreno rt
          INNER JOIN mision m ON m.id = rt.mision_id
          WHERE m.incidente_id = incidente.id
        )`.as("total_reportes_terreno"),
        sql<boolean>`(
          EXISTS (
            SELECT 1
            FROM mision m
            LEFT JOIN reporte_terreno rt ON rt.mision_id = m.id
            WHERE m.incidente_id = incidente.id
              AND (
                (m.tipo_mision = 'ATENCION_CUADRILLA' AND m.estado = 'COMPLETADA')
                OR rt.tipo_reporte = 'REPORTE_CUADRILLA'
              )
          )
          AND NOT EXISTS (
            SELECT 1
            FROM mision m2
            WHERE m2.incidente_id = incidente.id
              AND m2.tipo_mision = 'ATENCION_CUADRILLA'
              AND m2.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
          )
        )`.as("faenas_cuadrilla_completadas"),
        sql<string | null>`(
          SELECT rt.estado_terreno
          FROM reporte_terreno rt
          INNER JOIN mision m ON m.id = rt.mision_id
          WHERE m.incidente_id = incidente.id
            AND rt.tipo_reporte = 'REPORTE_CUADRILLA'
          ORDER BY rt.creado_en DESC
          LIMIT 1
        )`.as("estado_terreno_final"),
        sql<number | null>`(
          SELECT rt.horas_hombre
          FROM reporte_terreno rt
          INNER JOIN mision m ON m.id = rt.mision_id
          WHERE m.incidente_id = incidente.id
            AND rt.tipo_reporte = 'REPORTE_CUADRILLA'
          ORDER BY rt.creado_en DESC
          LIMIT 1
        )`.as("horas_hombre_registradas"),
        sql<string | null>`(
          SELECT rt.dictamen
          FROM reporte_terreno rt
          INNER JOIN mision m ON m.id = rt.mision_id
          WHERE m.incidente_id = incidente.id
            AND rt.dictamen IS NOT NULL
          ORDER BY rt.creado_en DESC
          LIMIT 1
        )`.as("dictamen_terreno"),
        sql<string | null>`(
          SELECT nm.estado
          FROM notificaciones_mision nm
          INNER JOIN mision m ON m.id = nm.mision_id
          WHERE m.incidente_id = incidente.id
            AND m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
          ORDER BY nm.creada_at DESC
          LIMIT 1
        )`.as("trazabilidad_notificacion"),
        sql<string | null>`(
          SELECT nm.mision_id
          FROM notificaciones_mision nm
          INNER JOIN mision m ON m.id = nm.mision_id
          WHERE m.incidente_id = incidente.id
            AND m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
          ORDER BY nm.creada_at DESC
          LIMIT 1
        )`.as("trazabilidad_mision_id"),
        sql<string | null>`(
          SELECT CASE WHEN nm.cuadrilla_id IS NOT NULL THEN 'CUADRILLA' ELSE 'PATRULLA' END
          FROM notificaciones_mision nm
          INNER JOIN mision m ON m.id = nm.mision_id
          WHERE m.incidente_id = incidente.id
            AND m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
          ORDER BY nm.creada_at DESC
          LIMIT 1
        )`.as("trazabilidad_tipo_unidad"),
        (eb) =>
          eb
            .selectFrom("mision")
            .innerJoin("reporte_terreno", "reporte_terreno.mision_id", "mision.id")
            .select(sql<number>`count(reporte_terreno.id)::int`.as("count"))
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .as("total_reportes_terreno"),
        (eb) =>
          eb
            .selectFrom("mision")
            .select(
              sql<boolean>`case when count(mision.id) > 0 then true else false end`.as(
                "tiene_mision_despachada"
              )
            )
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .where("mision.estado", "in", ["PLANIFICADA", "DESPACHADA"])
            .as("tiene_mision_despachada"),
        (eb) =>
          eb
            .selectFrom("mision")
            .select(
              sql<boolean>`case when count(mision.id) > 0 then true else false end`.as(
                "tiene_mision_en_curso"
              )
            )
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .where("mision.estado", "=", "EN_CURSO")
            .as("tiene_mision_en_curso"),
        sql<boolean>`(
          EXISTS (
            SELECT 1
            FROM mision m
            WHERE m.incidente_id = incidente.id
              AND m.cuadrilla_id IS NOT NULL
              AND m.tipo_mision <> 'VERIFICACION'
              AND m.estado IN ('EN_CURSO', 'COMPLETADA')
          )
        )`.as("cuadrilla_aceptada"),
        (eb) =>
          eb
            .selectFrom("mision")
            .innerJoin("mision_hito", "mision_hito.mision_id", "mision.id")
            .select(
              sql<boolean>`case when count(mision.id) > 0 then true else false end`.as(
                "cuadrilla_en_terreno"
              )
            )
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .where("mision.tipo_mision", "=", "ATENCION_CUADRILLA")
            .where("mision.estado", "=", "EN_CURSO")
            .where("mision_hito.hito", "=", "LLEGADA_TERRENO")
            .as("cuadrilla_en_terreno"),
        (eb) =>
          eb
            .selectFrom("mision")
            .leftJoin("mision_hito", "mision_hito.mision_id", "mision.id")
            .select(
              sql<boolean>`case when count(mision.id) > 0 then true else false end`.as("verificado")
            )
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .where("mision.tipo_mision", "=", "VERIFICACION")
            .where((ebOr) =>
              ebOr.or([
                ebOr("mision.estado", "=", "COMPLETADA"),
                ebOr("mision_hito.hito", "in", [
                  "TIPOLOGIA_RECLASIFICADA",
                  "PRIORIDAD_ASIGNADA",
                  "PRIORIDAD_RECTIFICADA",
                ]),
              ])
            )
            .as("verificado"),
        (eb) =>
          eb
            .selectFrom("mision")
            .leftJoin("mision_hito", "mision_hito.mision_id", "mision.id")
            .select(
              sql<boolean>`case when count(mision.id) > 0 then true else false end`.as("reclasificado_en_terreno")
            )
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .where("mision.tipo_mision", "=", "VERIFICACION")
            .where((ebOr) =>
              ebOr.or([
                ebOr("mision.estado", "=", "COMPLETADA"),
                ebOr("mision_hito.hito", "in", [
                  "TIPOLOGIA_RECLASIFICADA",
                  "PRIORIDAD_ASIGNADA",
                  "PRIORIDAD_RECTIFICADA",
                ]),
              ])
            )
            .as("reclasificado_en_terreno"),
        (eb) =>
          eb
            .selectFrom("mision")
            .innerJoin("mision_hito", "mision_hito.mision_id", "mision.id")
            .select("mision_hito.descripcion")
            .whereRef("mision.incidente_id", "=", "incidente.id")
            .where("mision_hito.hito", "=", "TIPOLOGIA_RECLASIFICADA")
            .orderBy("mision_hito.creado_en", "desc")
            .limit(1)
            .as("justificacion_reclasificacion"),
        sql<boolean>`(
          incidente.estado NOT IN ('RESUELTO', 'NO_ABORDABLE')
          AND EXISTS (
            SELECT 1
            FROM reporte_terreno rt
            INNER JOIN mision m ON m.id = rt.mision_id
            WHERE m.incidente_id = incidente.id
              AND m.cuadrilla_id IS NOT NULL
              AND m.tipo_mision <> 'VERIFICACION'
              AND m.estado NOT IN ('COMPLETADA', 'CANCELADA', 'RECHAZADA')
              AND rt.requiere_apoyo_adicional = true
              AND rt.tipo_reporte = 'SOLICITUD_APOYO'
              AND NOT EXISTS (
                SELECT 1
                FROM reporte_terreno rt2
                INNER JOIN mision m_rt2 ON m_rt2.id = rt2.mision_id
                WHERE m_rt2.incidente_id = incidente.id
                  AND rt2.tipo_reporte IN ('SOLICITUD_APOYO', 'REPORTE_CUADRILLA')
                  AND rt2.requiere_apoyo_adicional = false
                  AND (
                    rt2.creado_en > rt.creado_en
                    OR (rt2.mision_id = rt.mision_id AND rt2.version_reporte > rt.version_reporte)
                  )
              )
              AND NOT EXISTS (
                SELECT 1
                FROM mision m2
                WHERE m2.incidente_id = incidente.id
                  AND m2.cuadrilla_id IS NOT NULL
                  AND m2.tipo_mision <> 'VERIFICACION'
                  AND m2.estado NOT IN ('RECHAZADA', 'CANCELADA')
                  AND m2.creado_en > rt.creado_en
              )
          )
        )`.as("apoyo_solicitado"),
        sql<boolean>`CASE
          WHEN incidente.estado IN ('RESUELTO', 'NO_ABORDABLE') THEN false
          ELSE COALESCE((
            SELECT rt.requiere_cuadrilla_adicional
            FROM reporte_terreno rt
            INNER JOIN mision m ON m.id = rt.mision_id
            WHERE m.incidente_id = incidente.id
              AND m.cuadrilla_id IS NOT NULL
              AND m.tipo_mision <> 'VERIFICACION'
              AND m.estado NOT IN ('COMPLETADA', 'CANCELADA', 'RECHAZADA')
              AND rt.requiere_apoyo_adicional = true
              AND rt.tipo_reporte = 'SOLICITUD_APOYO'
              AND NOT EXISTS (
                SELECT 1
                FROM reporte_terreno rt2
                INNER JOIN mision m_rt2 ON m_rt2.id = rt2.mision_id
                WHERE m_rt2.incidente_id = incidente.id
                  AND rt2.tipo_reporte IN ('SOLICITUD_APOYO', 'REPORTE_CUADRILLA')
                  AND rt2.requiere_apoyo_adicional = false
                  AND (
                    rt2.creado_en > rt.creado_en
                    OR (rt2.mision_id = rt.mision_id AND rt2.version_reporte > rt.version_reporte)
                  )
              )
              AND NOT EXISTS (
                SELECT 1
                FROM mision m2
                WHERE m2.incidente_id = incidente.id
                  AND m2.cuadrilla_id IS NOT NULL
                  AND m2.tipo_mision <> 'VERIFICACION'
                  AND m2.estado NOT IN ('RECHAZADA', 'CANCELADA')
                  AND m2.creado_en > rt.creado_en
              )
            ORDER BY rt.creado_en DESC
            LIMIT 1
          ), false)
        END`.as("requiere_cuadrilla_adicional"),
        sql<string | null>`CASE
          WHEN incidente.estado IN ('RESUELTO', 'NO_ABORDABLE') THEN NULL
          ELSE (
            SELECT rt.detalle_apoyo_requerido
            FROM reporte_terreno rt
            INNER JOIN mision m ON m.id = rt.mision_id
            WHERE m.incidente_id = incidente.id
              AND m.cuadrilla_id IS NOT NULL
              AND m.tipo_mision <> 'VERIFICACION'
              AND m.estado NOT IN ('COMPLETADA', 'CANCELADA', 'RECHAZADA')
              AND rt.requiere_apoyo_adicional = true
              AND rt.tipo_reporte = 'SOLICITUD_APOYO'
              AND NOT EXISTS (
                SELECT 1
                FROM reporte_terreno rt2
                INNER JOIN mision m_rt2 ON m_rt2.id = rt2.mision_id
                WHERE m_rt2.incidente_id = incidente.id
                  AND rt2.tipo_reporte IN ('SOLICITUD_APOYO', 'REPORTE_CUADRILLA')
                  AND rt2.requiere_apoyo_adicional = false
                  AND (
                    rt2.creado_en > rt.creado_en
                    OR (rt2.mision_id = rt.mision_id AND rt2.version_reporte > rt.version_reporte)
                  )
              )
              AND NOT EXISTS (
                SELECT 1
                FROM mision m2
                WHERE m2.incidente_id = incidente.id
                  AND m2.cuadrilla_id IS NOT NULL
                  AND m2.tipo_mision <> 'VERIFICACION'
                  AND m2.estado NOT IN ('RECHAZADA', 'CANCELADA')
                  AND m2.creado_en > rt.creado_en
              )
            ORDER BY rt.creado_en DESC
            LIMIT 1
          )
        END`.as("detalle_apoyo_requerido"),
      ]);

    // Orden explícito por nivel de amenaza para el tablero Kanban (prioridad como criterio principal).
    // Sin ordenarPor explícito se conserva intacto el orden operativo histórico.
    if (filtros.ordenarPor === "prioridad") {
      queryKanban = queryKanban.orderBy(
        sql`CASE upper(incidente.prioridad)
          WHEN 'CRITICA' THEN 4
          WHEN 'ALTA' THEN 3
          WHEN 'MEDIA' THEN 2
          WHEN 'BAJA' THEN 1
          ELSE 0
        END`,
        filtros.orden ?? "desc"
      );
    }

    queryKanban = queryKanban
      .orderBy(
        sql`case when exists (
          select 1 from mision m 
          left join mision_hito mh on mh.mision_id = m.id
          where m.incidente_id = incidente.id 
            and m.tipo_mision = 'VERIFICACION' 
            and (m.estado = 'COMPLETADA' or mh.hito = 'TIPOLOGIA_RECLASIFICADA')
        ) then 1 else 0 end`,
        "desc"
      )
      .orderBy(
        sql`case when upper(incidente.estado) = 'EN_ATENCION' and exists (
          select 1 from mision m
          left join reporte_terreno rt on rt.mision_id = m.id
          where m.incidente_id = incidente.id
            and (
              (m.tipo_mision = 'ATENCION_CUADRILLA' and m.estado = 'COMPLETADA')
              or rt.tipo_reporte = 'REPORTE_CUADRILLA'
            )
        ) and not exists (
          select 1 from mision m2
          where m2.incidente_id = incidente.id
            and m2.tipo_mision = 'ATENCION_CUADRILLA'
            and m2.estado in ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
        ) then 1 else 0 end`,
        "desc"
      )
      .orderBy("incidente.creado_en", "desc");

    if (filtros.ordenarPor === "prioridad") {
      queryKanban = queryKanban.orderBy("incidente.id", "desc");
    }

    return queryKanban
      .limit(filtros.limit ?? 20)
      .offset(((filtros.page ?? 1) - 1) * (filtros.limit ?? 20))
      .execute();
  };

  const filas = await ejecutarConsultaFilas();

  return {
    filas: filas as unknown as FilaIncidenteResumen[],
    total,
  };
}

/**
 * Consulta los datos detallados de un incidente junto a sus misiones y recursos asociados.
 */
export async function obtenerIncidenteDetallePorIdRepo(id: string) {
  const ejecutarConsultaIncidente = () =>
    db
      .selectFrom("incidente")
      .leftJoin("informante", "informante.id", "incidente.informante_id")
      .leftJoin("cuadrante", "cuadrante.id", "incidente.cuadrante_id")
      .leftJoin("usuario as creador", "creador.id", "incidente.creado_por_id")
      .leftJoin("usuario as encargado", "encargado.id", "incidente.encargado_id")
      .select([
        "incidente.id",
        "incidente.codigo",
        "incidente.codigo_seguimiento",
        "incidente.tipo_afectacion",
        "incidente.descripcion",
        "incidente.direccion_texto",
        "incidente.latitud",
        "incidente.longitud",
        "incidente.estado",
        "incidente.prioridad",
        "incidente.prioridad_sugerida",
        "incidente.justificacion_prioridad",
        "incidente.requiere_asistencia_social",
        "incidente.fecha_cierre",
        "incidente.motivo_no_abordable",
        "incidente.fuente_origen",
        "incidente.evento_atp_id",
        "incidente.asterisk_call_id",
        "incidente.asterisk_caller_phone",
        "incidente.creado_en",
        "incidente.actualizado_en",
        "informante.id as informante_id",
        "informante.rut as informante_rut",
        "informante.nombre as informante_nombre",
        "informante.telefono as informante_telefono",
        "cuadrante.id as cuadrante_id",
        "cuadrante.nombre as cuadrante_nombre",
        "cuadrante.descripcion as cuadrante_descripcion",
        "creador.id as creador_id",
        "creador.nombre as creador_nombre",
        "creador.email as creador_email",
        "encargado.id as encargado_id",
        "encargado.nombre as encargado_nombre",
        "encargado.email as encargado_email",
      ])
      .where("incidente.id", "=", id)
      .executeTakeFirst();

  const incidente = await ejecutarConsultaIncidente();

  if (!incidente) {
    return null;
  }

  // Consultar misiones asignadas a este incidente
  const misiones = await db
    .selectFrom("mision")
    .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
    .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
    .select([
      "mision.id",
      "mision.codigo",
      "mision.titulo",
      "mision.descripcion",
      "mision.tipo_mision",
      "mision.estado",
      "mision.prioridad",
      "mision.justificacion_rechazo",
      "mision.fecha_inicio",
      "mision.fecha_cierre",
      "mision.creado_en",
      "patrulla_verificadora.id as patrulla_id",
      "patrulla_verificadora.nombre as patrulla_nombre",
      "patrulla_verificadora.estado as patrulla_estado",
      "cuadrilla.id as cuadrilla_id",
      "cuadrilla.nombre as cuadrilla_nombre",
      "cuadrilla.estado as cuadrilla_estado",
      sql<string | null>`(
        SELECT nm.estado
        FROM notificaciones_mision nm
        WHERE nm.mision_id = mision.id
        ORDER BY nm.creada_at DESC
        LIMIT 1
      )`.as("trazabilidad_notificacion"),
      sql<string | null>`(
        SELECT nm.id
        FROM notificaciones_mision nm
        WHERE nm.mision_id = mision.id
        ORDER BY nm.creada_at DESC
        LIMIT 1
      )`.as("notificacion_id"),
    ])
    .where("mision.incidente_id", "=", id)
    .orderBy("mision.creado_en", "asc")
    .execute();

  // Consultar recursos asignados a las cuadrillas de dichas misiones
  const cuadrillaIds = Array.from(
    new Set(
      misiones
        .map((m) => m.cuadrilla_id)
        .filter((cId): cId is string => Boolean(cId))
    )
  );

  let recursosAsociados: Array<{
    recursoId: string;
    nombre: string;
    esIndividual: boolean;
    cantidadAsignadaTotal: number;
    estadoRecurso: string;
    cuadrillaNombre: string | null;
  }> = [];

  if (cuadrillaIds.length > 0) {
    const filasRecursos = await db
      .selectFrom("cuadrilla_recurso")
      .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
      .leftJoin("cuadrilla", "cuadrilla.id", "cuadrilla_recurso.cuadrilla_id")
      .select([
        "recurso.id as recurso_id",
        "recurso.nombre as recurso_nombre",
        "recurso.es_individual",
        "recurso.estado as recurso_estado",
        "cuadrilla_recurso.cantidad_asignada",
        "cuadrilla.nombre as cuadrilla_nombre",
      ])
      .where("cuadrilla_recurso.cuadrilla_id", "in", cuadrillaIds)
      .where("cuadrilla_recurso.activo", "=", true)
      .where("cuadrilla_recurso.desvinculado_en", "is", null)
      .where("recurso.eliminado_en", "is", null)
      .execute();

    recursosAsociados = filasRecursos.map((r) => ({
      recursoId: r.recurso_id,
      nombre: r.recurso_nombre,
      esIndividual: Boolean(r.es_individual),
      cantidadAsignadaTotal: Number(r.cantidad_asignada),
      estadoRecurso: r.recurso_estado,
      cuadrillaNombre: r.cuadrilla_nombre ?? null,
    }));
  }

  // Consultar hito de reclasificación técnica si existiese
  const hitoReclasificacion = await db
    .selectFrom("mision")
    .innerJoin("mision_hito", "mision_hito.mision_id", "mision.id")
    .select("mision_hito.descripcion")
    .where("mision.incidente_id", "=", id)
    .where("mision_hito.hito", "in", [
      "TIPOLOGIA_RECLASIFICADA",
      "PRIORIDAD_ASIGNADA",
      "PRIORIDAD_RECTIFICADA",
    ])
    .orderBy("mision_hito.creado_en", "desc")
    .limit(1)
    .executeTakeFirst();

  // Consultar detalle estructurado del último cambio de tipología (TIPOLOGIA_RECLASIFICADA)
  let reclasificacionTipologiaRaw: {
    hito_id: string;
    mision_id: string;
    mision_codigo: string;
    descripcion: string;
    metadatos?: Record<string, unknown> | string | null;
    registrador_nombre: string | null;
    creado_en: Date | string;
  } | null = null;

  try {
    const filaReclasif = await db
      .selectFrom("mision")
      .innerJoin("mision_hito", "mision_hito.mision_id", "mision.id")
      .leftJoin("usuario as registrador", "registrador.id", "mision_hito.registrado_por_id")
      .select([
        "mision_hito.id as hito_id",
        "mision.id as mision_id",
        "mision.codigo as mision_codigo",
        "mision_hito.descripcion",
        "mision_hito.metadatos",
        "registrador.nombre as registrador_nombre",
        "mision_hito.creado_en",
      ])
      .where("mision.incidente_id", "=", id)
      .where("mision_hito.hito", "=", "TIPOLOGIA_RECLASIFICADA")
      .orderBy("mision_hito.creado_en", "desc")
      .limit(1)
      .executeTakeFirst();

    reclasificacionTipologiaRaw = filaReclasif ?? null;
  } catch {
    reclasificacionTipologiaRaw = null;
  }

  // Consultar historial de reportes de evaluación en terreno asociados a las misiones del incidente (HU-38 / HU-39)
  let reportesEvaluacionTerreno: Array<{
    id: string;
    mision_id: string;
    evaluador_id: string;
    tipo_reporte?: string | null;
    dictamen?: string | null;
    motivo_no_abordable?: string | null;
    requiere_asistencia_social?: boolean | null;
    estado_terreno?: string | null;
    version_reporte?: number | null;
    es_rectificacion?: boolean | null;
    prioridad_sugerida?: string | null;
    prioridad_asignada?: string | null;
    justificacion_prioridad?: string | null;
    resumen_tecnico: string;
    acciones_realizadas: string | null;
    danos_estimados: string | null;
    observaciones: string | null;
    personas_afectadas: number;
    requiere_apoyo_adicional: boolean;
    requiere_cuadrilla_adicional?: boolean | null;
    detalle_apoyo_requerido?: string | null;
    detalles_evaluacion?: Record<string, unknown> | string | null;
    horas_hombre?: number | string | null;
    materiales_consumidos?: unknown;
    evaluador_nombre: string | null;
    evaluador_email: string | null;
    evaluador_rut: string | null;
    creado_en: Date | string;
    adjuntos?: Array<{
      id: string;
      nombre_archivo: string;
      url: string;
      tipo_mime: string;
      tamano_bytes: number | string | bigint;
      creado_en: Date | string;
    }>;
  }> = [];

  try {
    const misionIds = misiones.map((m) => m.id);
    if (misionIds.length > 0) {
      const ejecutarConsultaReportesInc = () =>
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
            "reporte_terreno.estado_terreno",
            "reporte_terreno.version_reporte",
            "reporte_terreno.es_rectificacion",
            "reporte_terreno.prioridad_sugerida",
            "reporte_terreno.prioridad_asignada",
            "reporte_terreno.justificacion_prioridad",
            "reporte_terreno.resumen_tecnico",
            "reporte_terreno.acciones_realizadas",
            "reporte_terreno.danos_estimados",
            "reporte_terreno.observaciones",
            "reporte_terreno.personas_afectadas",
            "reporte_terreno.requiere_apoyo_adicional",
            "reporte_terreno.requiere_cuadrilla_adicional",
            "reporte_terreno.detalle_apoyo_requerido",
            "reporte_terreno.detalles_evaluacion",
            "reporte_terreno.horas_hombre",
            "reporte_terreno.materiales_consumidos",
            "evaluador.nombre as evaluador_nombre",
            "evaluador.email as evaluador_email",
            "evaluador.rut as evaluador_rut",
            "reporte_terreno.creado_en",
          ])
          .where("reporte_terreno.mision_id", "in", misionIds)
          .orderBy("reporte_terreno.version_reporte", "desc")
          .orderBy("reporte_terreno.creado_en", "desc")
          .execute();

      const filasRep = await ejecutarConsultaReportesInc();

      const repIds = filasRep.map((r) => r.id);
      let adjFilas: Array<{
        id: string;
        nombre_archivo: string;
        url: string;
        tipo_mime: string;
        tamano_bytes: number | string | bigint;
        reporte_terreno_id?: string | null;
        creado_en: Date | string;
      }> = [];

      if (repIds.length > 0) {
        try {
          adjFilas = await db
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
            .where("reporte_terreno_id", "in", repIds)
            .orderBy("creado_en", "asc")
            .execute();
        } catch {
          adjFilas = [];
        }
      }

      reportesEvaluacionTerreno = filasRep.map((rep) => ({
        ...rep,
        adjuntos: adjFilas
          .filter((a) => a.reporte_terreno_id === rep.id)
          .map((a) => ({
            id: a.id,
            nombre_archivo: a.nombre_archivo,
            url: a.url,
            tipo_mime: a.tipo_mime,
            tamano_bytes: a.tamano_bytes,
            creado_en: a.creado_en,
          })),
      }));
    }
  } catch {
    // Si la tabla o columnas no están presentes en mocks de pruebas aisladas, retornar vacío
  }

  let adjuntosIncidente: Array<{
    id: string;
    nombre_archivo: string;
    url: string;
    tipo_mime: string;
    tamano_bytes: number | string | bigint;
    creado_en: Date | string;
  }> = [];

  try {
    adjuntosIncidente = await db
      .selectFrom("adjunto")
      .select([
        "id",
        "nombre_archivo",
        "url",
        "tipo_mime",
        "tamano_bytes",
        "creado_en",
      ])
      .where("incidente_id", "=", id)
      .orderBy("creado_en", "asc")
      .execute();
  } catch {
    adjuntosIncidente = [];
  }

  let eventoAsistenciaSocialRaw: {
    id: string;
    codigo: string;
    estado: string;
    asistente_social_id: string | null;
    asistente_social_nombre: string | null;
    personas_afectadas: number | string;
    familias_afectadas: number | string;
    prioridad: string;
    actualizado_en: Date | string;
  } | null = null;

  try {
    const filaAsistencia = await db
      .selectFrom("evento_asistencia_social")
      .leftJoin(
        "usuario as asistente",
        "asistente.id",
        "evento_asistencia_social.asistente_social_id"
      )
      .select([
        "evento_asistencia_social.id",
        "evento_asistencia_social.codigo",
        "evento_asistencia_social.estado",
        "evento_asistencia_social.asistente_social_id",
        "asistente.nombre as asistente_social_nombre",
        "evento_asistencia_social.personas_afectadas",
        "evento_asistencia_social.familias_afectadas",
        "evento_asistencia_social.prioridad",
        "evento_asistencia_social.actualizado_en",
      ])
      .where("evento_asistencia_social.incidente_id", "=", id)
      .where("evento_asistencia_social.eliminado_en", "is", null)
      .where("evento_asistencia_social.estado", "<>", "DESCARTADO")
      .orderBy("evento_asistencia_social.creado_en", "desc")
      .limit(1)
      .executeTakeFirst();

    eventoAsistenciaSocialRaw = filaAsistencia ?? null;
  } catch {
    eventoAsistenciaSocialRaw = null;
  }

  let bitacoraHitosRaw: Array<{
    id: string;
    mision_id: string;
    mision_codigo: string;
    hito: string;
    descripcion: string;
    registrador_nombre: string | null;
    metadatos?: Record<string, unknown> | string | null;
    creado_en: Date | string;
  }> = [];

  try {
    const filasHitos = await db
      .selectFrom("mision")
      .innerJoin("mision_hito", "mision_hito.mision_id", "mision.id")
      .leftJoin("usuario as registrador", "registrador.id", "mision_hito.registrado_por_id")
      .select([
        "mision_hito.id",
        "mision.id as mision_id",
        "mision.codigo as mision_codigo",
        "mision_hito.hito",
        "mision_hito.descripcion",
        "registrador.nombre as registrador_nombre",
        "mision_hito.metadatos",
        "mision_hito.creado_en",
      ])
      .where("mision.incidente_id", "=", id)
      .orderBy("mision_hito.creado_en", "asc")
      .execute();

    if (Array.isArray(filasHitos)) {
      bitacoraHitosRaw = filasHitos;
    }
  } catch {
    bitacoraHitosRaw = [];
  }

  return {
    incidente,
    misiones,
    recursosAsociados,
    reportesEvaluacionTerreno,
    adjuntosIncidente,
    justificacionReclasificacion: hitoReclasificacion?.descripcion ?? null,
    reclasificacionTipologiaRaw,
    eventoAsistenciaSocialRaw,
    bitacoraHitosRaw,
  } as {
    incidente: Omit<
      typeof incidente,
      "prioridad_sugerida" | "justificacion_prioridad" | "fecha_cierre" | "motivo_no_abordable"
    > & {
      prioridad_sugerida?: typeof incidente.prioridad_sugerida;
      justificacion_prioridad?: typeof incidente.justificacion_prioridad;
      fecha_cierre?: Date | string | null;
      motivo_no_abordable?: string | null;
    };
    misiones: typeof misiones;
    recursosAsociados: typeof recursosAsociados;
    reportesEvaluacionTerreno?: typeof reportesEvaluacionTerreno;
    adjuntosIncidente?: typeof adjuntosIncidente;
    justificacionReclasificacion: string | null;
    reclasificacionTipologiaRaw?: typeof reclasificacionTipologiaRaw;
    eventoAsistenciaSocialRaw?: typeof eventoAsistenciaSocialRaw;
    bitacoraHitosRaw?: typeof bitacoraHitosRaw;
  };
}
