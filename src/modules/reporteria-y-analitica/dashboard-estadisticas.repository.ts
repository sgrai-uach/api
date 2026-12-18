import { sql } from "kysely";
import { db } from "@/lib/db";
import type { EstadoRecurso } from "@/lib/db/types";
import { sanitizarPatronBusquedaIlike } from "@/lib/shared/supervisor-filters.schema";
import type { EstadoIncidenteDashboard } from "./dashboard-estadisticas.schema";

export interface FiltrosDashboardResueltos {
  fechaDesde: string;
  fechaHasta: string;
  delegacionId?: string;
  estado?: EstadoIncidenteDashboard;
  eventoAtpId?: string;
  busqueda?: string;
}

export interface FilaRecursoInventarioDashboard {
  id: string;
  nombre: string;
  es_individual: boolean;
  estado: EstadoRecurso;
  cantidad_inventario: number;
  cantidad_en_uso: number;
  cantidad_minima: number;
  delegacion_id: string | null;
  delegacion_nombre: string | null;
}

export interface FilaIncidenteMensualEstado {
  mes: string;
  total: number;
  reportado: number;
  verificando: number;
  en_atencion: number;
  resuelto: number;
  no_abordable: number;
}

export interface FilaIncidenteMensualTipologia {
  mes: string;
  tipo_incidente_id: string | null;
  tipologia: string;
  cantidad: number;
}

export interface FilaTiempoDelegacion {
  delegacion_id: string | null;
  delegacion_codigo: string | null;
  delegacion_nombre: string | null;
  total_incidentes: number;
  incidentes_con_respuesta: number;
  incidentes_resueltos: number;
  promedio_respuesta_min: number | null;
  promedio_resolucion_min: number | null;
}

export interface FilaConteoMisionesDashboard {
  misiones_totales: number;
  misiones_completadas: number;
}

export interface DatosCrudosDashboardEstadisticas {
  recursos: FilaRecursoInventarioDashboard[];
  incidentesMensualesEstado: FilaIncidenteMensualEstado[];
  incidentesMensualesTipologia: FilaIncidenteMensualTipologia[];
  tiemposDelegacion: FilaTiempoDelegacion[];
  conteoMisiones: FilaConteoMisionesDashboard;
}

function aplicarFiltrosComunesIncidente<T extends ReturnType<typeof db.selectFrom<"incidente">>>(
  query: T,
  filtros: FiltrosDashboardResueltos
): T {
  let consulta = query
    .where(
      "incidente.creado_en",
      ">=",
      sql<Date>`(${sql.val(filtros.fechaDesde)}::timestamp AT TIME ZONE 'America/Santiago')`
    )
    .where(
      "incidente.creado_en",
      "<",
      sql<Date>`((${sql.val(filtros.fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
    );

  if (filtros.delegacionId) {
    consulta = consulta.where("incidente.delegacion_id", "=", filtros.delegacionId);
  }

  if (filtros.estado) {
    consulta = consulta.where("incidente.estado", "=", filtros.estado);
  }

  if (filtros.eventoAtpId) {
    consulta = consulta.where("incidente.evento_atp_id", "=", filtros.eventoAtpId);
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${sanitizarPatronBusquedaIlike(filtros.busqueda)}%`;
    consulta = consulta.where((eb) =>
      eb.or([
        eb("incidente.codigo", "ilike", patron),
        eb("incidente.folio", "ilike", patron),
        eb("incidente.tipo_afectacion", "ilike", patron),
        eb("incidente.descripcion", "ilike", patron),
        eb("incidente.direccion_texto", "ilike", patron),
      ])
    );
  }

  return consulta as T;
}

async function obtenerRecursosInventarioRepo(
  filtros: FiltrosDashboardResueltos
): Promise<FilaRecursoInventarioDashboard[]> {
  let query = db
    .selectFrom("recurso")
    .leftJoin("delegacion", "delegacion.id", "recurso.delegacion_id")
    .where("recurso.eliminado_en", "is", null)
    .select([
      "recurso.id",
      "recurso.nombre",
      "recurso.es_individual",
      "recurso.estado",
      "recurso.cantidad_inventario",
      "recurso.cantidad_en_uso",
      "recurso.cantidad_minima",
      "recurso.delegacion_id",
      "delegacion.nombre as delegacion_nombre",
    ]);

  if (filtros.delegacionId) {
    query = query.where("recurso.delegacion_id", "=", filtros.delegacionId);
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${sanitizarPatronBusquedaIlike(filtros.busqueda)}%`;
    query = query.where((eb) =>
      eb.or([
        eb("recurso.nombre", "ilike", patron),
        eb("recurso.descripcion", "ilike", patron),
      ])
    );
  }

  const filas = await query.execute();
  return filas.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    es_individual: Boolean(f.es_individual),
    estado: f.estado,
    cantidad_inventario: Number(f.cantidad_inventario ?? 0),
    cantidad_en_uso: Number(f.cantidad_en_uso ?? 0),
    cantidad_minima: Number(f.cantidad_minima ?? 0),
    delegacion_id: f.delegacion_id ?? null,
    delegacion_nombre: f.delegacion_nombre ?? null,
  }));
}

async function obtenerIncidentesMensualesPorEstadoRepo(
  filtros: FiltrosDashboardResueltos
): Promise<FilaIncidenteMensualEstado[]> {
  const mesExpr = sql<string>`to_char(incidente.creado_en AT TIME ZONE 'America/Santiago', 'YYYY-MM')`;

  const base = aplicarFiltrosComunesIncidente(db.selectFrom("incidente"), filtros);

  const filas = await base
    .select([
      mesExpr.as("mes"),
      sql<number>`count(incidente.id)::int`.as("total"),
      sql<number>`coalesce(count(incidente.id) filter (where upper(incidente.estado) = 'REPORTADO'), 0)::int`.as(
        "reportado"
      ),
      sql<number>`coalesce(count(incidente.id) filter (where upper(incidente.estado) = 'VERIFICANDO'), 0)::int`.as(
        "verificando"
      ),
      sql<number>`coalesce(count(incidente.id) filter (where upper(incidente.estado) = 'EN_ATENCION'), 0)::int`.as(
        "en_atencion"
      ),
      sql<number>`coalesce(count(incidente.id) filter (where upper(incidente.estado) = 'RESUELTO'), 0)::int`.as(
        "resuelto"
      ),
      sql<number>`coalesce(count(incidente.id) filter (where upper(incidente.estado) = 'NO_ABORDABLE'), 0)::int`.as(
        "no_abordable"
      ),
    ])
    .groupBy(mesExpr)
    .orderBy(mesExpr, "asc")
    .execute();

  return filas.map((f) => ({
    mes: String(f.mes),
    total: Number(f.total ?? 0),
    reportado: Number(f.reportado ?? 0),
    verificando: Number(f.verificando ?? 0),
    en_atencion: Number(f.en_atencion ?? 0),
    resuelto: Number(f.resuelto ?? 0),
    no_abordable: Number(f.no_abordable ?? 0),
  }));
}

async function obtenerIncidentesMensualesPorTipologiaRepo(
  filtros: FiltrosDashboardResueltos
): Promise<FilaIncidenteMensualTipologia[]> {
  const mesExpr = sql<string>`to_char(incidente.creado_en AT TIME ZONE 'America/Santiago', 'YYYY-MM')`;
  const tipologiaExpr = sql<string>`COALESCE(NULLIF(TRIM(tipo_incidente.nombre), ''), NULLIF(TRIM(incidente.tipo_afectacion), ''), 'Sin tipología')`;

  const base = aplicarFiltrosComunesIncidente(
    db
      .selectFrom("incidente")
      .leftJoin("tipo_incidente", "tipo_incidente.id", "incidente.tipo_incidente_id"),
    filtros
  );

  const filas = await base
    .select([
      mesExpr.as("mes"),
      sql<string | null>`MAX(tipo_incidente.id::text)::uuid`.as("tipo_incidente_id"),
      tipologiaExpr.as("tipologia"),
      sql<number>`count(incidente.id)::int`.as("cantidad"),
    ])
    .groupBy([mesExpr, tipologiaExpr])
    .orderBy(mesExpr, "asc")
    .execute();

  return filas.map((f) => ({
    mes: String(f.mes),
    tipo_incidente_id: f.tipo_incidente_id ?? null,
    tipologia: String(f.tipologia),
    cantidad: Number(f.cantidad ?? 0),
  }));
}

async function obtenerTiemposPorDelegacionRepo(
  filtros: FiltrosDashboardResueltos
): Promise<FilaTiempoDelegacion[]> {
  const subqueryBase = aplicarFiltrosComunesIncidente(
    db
      .selectFrom("incidente")
      .leftJoin("mision", (join) =>
        join
          .onRef("mision.incidente_id", "=", "incidente.id")
          .on("mision.estado", "not in", ["CANCELADA", "RECHAZADA"])
      ),
    filtros
  );

  const filas = await db
    .with("incidente_tiempos", () =>
      subqueryBase
        .select([
          "incidente.id as incidente_id",
          "incidente.delegacion_id as delegacion_id",
          sql<number | null>`
            CASE
              WHEN MIN(COALESCE(mision.fecha_inicio, mision.creado_en)) IS NOT NULL
                AND MIN(COALESCE(mision.fecha_inicio, mision.creado_en)) >= incidente.creado_en
              THEN EXTRACT(EPOCH FROM (MIN(COALESCE(mision.fecha_inicio, mision.creado_en)) - incidente.creado_en)) / 60.0
              ELSE NULL
            END
          `.as("tiempo_respuesta_min"),
          sql<number | null>`
            CASE
              WHEN UPPER(incidente.estado) = 'RESUELTO'
                AND COALESCE(
                  incidente.fecha_cierre,
                  MAX(mision.fecha_cierre) FILTER (WHERE mision.estado = 'COMPLETADA'),
                  incidente.actualizado_en
                ) >= incidente.creado_en
              THEN EXTRACT(EPOCH FROM (
                COALESCE(
                  incidente.fecha_cierre,
                  MAX(mision.fecha_cierre) FILTER (WHERE mision.estado = 'COMPLETADA'),
                  incidente.actualizado_en
                ) - incidente.creado_en
              )) / 60.0
              ELSE NULL
            END
          `.as("tiempo_resolucion_min"),
        ])
        .groupBy([
          "incidente.id",
          "incidente.delegacion_id",
          "incidente.creado_en",
          "incidente.estado",
          "incidente.fecha_cierre",
          "incidente.actualizado_en",
        ])
    )
    .selectFrom("incidente_tiempos")
    .leftJoin("delegacion", "delegacion.id", "incidente_tiempos.delegacion_id")
    .select([
      "delegacion.id as delegacion_id",
      "delegacion.codigo as delegacion_codigo",
      "delegacion.nombre as delegacion_nombre",
      sql<number>`count(incidente_tiempos.incidente_id)::int`.as("total_incidentes"),
      sql<number>`count(incidente_tiempos.tiempo_respuesta_min)::int`.as("incidentes_con_respuesta"),
      sql<number>`count(incidente_tiempos.tiempo_resolucion_min)::int`.as("incidentes_resueltos"),
      sql<number | null>`avg(incidente_tiempos.tiempo_respuesta_min)::float8`.as(
        "promedio_respuesta_min"
      ),
      sql<number | null>`avg(incidente_tiempos.tiempo_resolucion_min)::float8`.as(
        "promedio_resolucion_min"
      ),
    ])
    .groupBy(["delegacion.id", "delegacion.codigo", "delegacion.nombre"])
    .execute();

  return filas.map((f) => ({
    delegacion_id: f.delegacion_id ?? null,
    delegacion_codigo: f.delegacion_codigo ?? null,
    delegacion_nombre: f.delegacion_nombre ?? null,
    total_incidentes: Number(f.total_incidentes ?? 0),
    incidentes_con_respuesta: Number(f.incidentes_con_respuesta ?? 0),
    incidentes_resueltos: Number(f.incidentes_resueltos ?? 0),
    promedio_respuesta_min:
      f.promedio_respuesta_min !== null && f.promedio_respuesta_min !== undefined
        ? Number(f.promedio_respuesta_min)
        : null,
    promedio_resolucion_min:
      f.promedio_resolucion_min !== null && f.promedio_resolucion_min !== undefined
        ? Number(f.promedio_resolucion_min)
        : null,
  }));
}

async function obtenerConteoMisionesDashboardRepo(
  filtros: FiltrosDashboardResueltos
): Promise<FilaConteoMisionesDashboard> {
  let query = db
    .selectFrom("mision")
    .leftJoin("incidente", "incidente.id", "mision.incidente_id")
    .leftJoin("prevencion", "prevencion.id", "mision.prevencion_id")
    .leftJoin("evento_prevencion", "evento_prevencion.id", "mision.evento_prevencion_id")
    .leftJoin("recuperacion", "recuperacion.id", "mision.recuperacion_id")
    .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
    .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
    .where(
      "mision.creado_en",
      ">=",
      sql<Date>`(${sql.val(filtros.fechaDesde)}::timestamp AT TIME ZONE 'America/Santiago')`
    )
    .where(
      "mision.creado_en",
      "<",
      sql<Date>`((${sql.val(filtros.fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
    );

  if (filtros.delegacionId) {
    query = query.where(
      sql<boolean>`COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id) = ${filtros.delegacionId}`
    );
  }

  if (filtros.estado) {
    query = query.where("incidente.estado", "=", filtros.estado);
  }

  if (filtros.eventoAtpId) {
    query = query.where((eb) =>
      eb.or([
        eb("incidente.evento_atp_id", "=", filtros.eventoAtpId!),
        eb("evento_prevencion.evento_atp_id", "=", filtros.eventoAtpId!),
        eb("recuperacion.evento_atp_id", "=", filtros.eventoAtpId!),
      ])
    );
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${sanitizarPatronBusquedaIlike(filtros.busqueda)}%`;
    query = query.where((eb) =>
      eb.or([
        eb("mision.codigo", "ilike", patron),
        eb("mision.titulo", "ilike", patron),
        eb("mision.descripcion", "ilike", patron),
        eb("incidente.codigo", "ilike", patron),
        eb("incidente.folio", "ilike", patron),
        eb("incidente.tipo_afectacion", "ilike", patron),
        eb("incidente.descripcion", "ilike", patron),
        eb("incidente.direccion_texto", "ilike", patron),
        eb("cuadrilla.nombre", "ilike", patron),
        eb("patrulla_verificadora.nombre", "ilike", patron),
        eb("evento_prevencion.nombre", "ilike", patron),
        eb("recuperacion.nombre", "ilike", patron),
      ])
    );
  }

  const fila = await query
    .select([
      sql<number>`count(mision.id)::int`.as("misiones_totales"),
      sql<number>`coalesce(count(mision.id) filter (where mision.estado = 'COMPLETADA'), 0)::int`.as(
        "misiones_completadas"
      ),
    ])
    .executeTakeFirst();

  return {
    misiones_totales: Number(fila?.misiones_totales ?? 0),
    misiones_completadas: Number(fila?.misiones_completadas ?? 0),
  };
}

/**
 * Ejecuta en paralelo las consultas agregadas Kysely para el dashboard estadístico.
 */
export async function obtenerDatosDashboardEstadisticasRepo(
  filtros: FiltrosDashboardResueltos
): Promise<DatosCrudosDashboardEstadisticas> {
  const [
    recursos,
    incidentesMensualesEstado,
    incidentesMensualesTipologia,
    tiemposDelegacion,
    conteoMisiones,
  ] = await Promise.all([
    obtenerRecursosInventarioRepo(filtros),
    obtenerIncidentesMensualesPorEstadoRepo(filtros),
    obtenerIncidentesMensualesPorTipologiaRepo(filtros),
    obtenerTiemposPorDelegacionRepo(filtros),
    obtenerConteoMisionesDashboardRepo(filtros),
  ]);

  return {
    recursos,
    incidentesMensualesEstado,
    incidentesMensualesTipologia,
    tiemposDelegacion,
    conteoMisiones,
  };
}
