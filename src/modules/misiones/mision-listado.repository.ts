import { db } from "@/lib/db";
import { sql } from "kysely";
import { sanitizarPatronBusquedaIlike } from "@/lib/shared/supervisor-filters.schema";
import type { ListarMisionesQuery } from "./mision-listado.schema";

export interface FilaMisionListado {
  id: string;
  codigo: string;
  titulo: string;
  descripcion: string | null;
  tipo_mision: string;
  estado: string;
  prioridad: string;
  justificacion_rechazo: string | null;
  trazabilidad_notificacion?: string | null;
  incidente_id: string | null;
  incidente_codigo: string | null;
  incidente_tipo_afectacion?: string | null;
  prevencion_id?: string | null;
  prevencion_codigo?: string | null;
  prevencion_nombre?: string | null;
  evento_prevencion_id?: string | null;
  evento_prevencion_codigo?: string | null;
  evento_prevencion_nombre?: string | null;
  recuperacion_id?: string | null;
  recuperacion_codigo?: string | null;
  recuperacion_nombre?: string | null;
  evento_atp_id?: string | null;
  evento_atp_codigo?: string | null;
  evento_atp_nombre?: string | null;
  cuadrilla_id: string | null;
  cuadrilla_nombre: string | null;
  patrulla_id: string | null;
  patrulla_nombre: string | null;
  delegacion_id: string | null;
  delegacion_nombre: string | null;
  fecha_inicio: Date | string | null;
  fecha_cierre: Date | string | null;
  creado_en: Date | string;
  actualizado_en: Date | string;
}

export async function listarMisionesPaginadoRepo(filtros: ListarMisionesQuery) {
  const page = filtros.page || 1;
  const limit = filtros.limit || 20;
  const offset = (page - 1) * limit;
  const orden = filtros.orden ?? "desc";

  let baseQuery = db
    .selectFrom("mision")
    .leftJoin("incidente", "incidente.id", "mision.incidente_id")
    .leftJoin("prevencion", "prevencion.id", "mision.prevencion_id")
    .leftJoin("evento_prevencion", "evento_prevencion.id", "mision.evento_prevencion_id")
    .leftJoin("recuperacion", "recuperacion.id", "mision.recuperacion_id")
    .leftJoin("evento_atp", (join) =>
      join.on(
        "evento_atp.id",
        "=",
        sql`COALESCE(incidente.evento_atp_id, evento_prevencion.evento_atp_id, recuperacion.evento_atp_id)`
      )
    )
    .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
    .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
    .leftJoin("delegacion", (join) =>
      join.on(
        "delegacion.id",
        "=",
        sql`COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id)`
      )
    );

  // Filtros
  if (filtros.estado) {
    baseQuery = baseQuery.where("mision.estado", "=", filtros.estado);
  }

  if (filtros.tipoMision) {
    baseQuery = baseQuery.where("mision.tipo_mision", "=", filtros.tipoMision);
  }

  if (filtros.prioridad) {
    baseQuery = baseQuery.where("mision.prioridad", "=", filtros.prioridad);
  }

  if (filtros.delegacionId) {
    baseQuery = baseQuery.where((eb) =>
      eb.or([
        eb("incidente.delegacion_id", "=", filtros.delegacionId!),
        eb("evento_prevencion.delegacion_id", "=", filtros.delegacionId!),
        eb("prevencion.delegacion_id", "=", filtros.delegacionId!),
        eb("recuperacion.delegacion_id", "=", filtros.delegacionId!),
        eb("cuadrilla.delegacion_id", "=", filtros.delegacionId!),
        eb("patrulla_verificadora.delegacion_id", "=", filtros.delegacionId!),
      ])
    );
  }

  if (filtros.incidenteId) {
    baseQuery = baseQuery.where("mision.incidente_id", "=", filtros.incidenteId);
  }

  if (filtros.cuadrillaId) {
    baseQuery = baseQuery.where("mision.cuadrilla_id", "=", filtros.cuadrillaId);
  }

  if (filtros.patrullaId) {
    baseQuery = baseQuery.where("mision.patrulla_id", "=", filtros.patrullaId);
  }

  if (filtros.eventoAtpId) {
    baseQuery = baseQuery.where((eb) =>
      eb.or([
        eb("incidente.evento_atp_id", "=", filtros.eventoAtpId!),
        eb("evento_prevencion.evento_atp_id", "=", filtros.eventoAtpId!),
        eb("recuperacion.evento_atp_id", "=", filtros.eventoAtpId!),
      ])
    );
  }

  if (filtros.fechaDesde) {
    baseQuery = baseQuery.where(
      "mision.creado_en",
      ">=",
      sql<Date>`(${sql.val(filtros.fechaDesde)}::date AT TIME ZONE 'America/Santiago')`
    );
  }

  if (filtros.fechaHasta) {
    baseQuery = baseQuery.where(
      "mision.creado_en",
      "<",
      sql<Date>`((${sql.val(filtros.fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
    );
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const terminoSanitizado = sanitizarPatronBusquedaIlike(filtros.busqueda);
    const patron = `%${terminoSanitizado}%`;
    baseQuery = baseQuery.where((eb) =>
      eb.or([
        eb("mision.codigo", "ilike", patron),
        eb("mision.titulo", "ilike", patron),
        eb("mision.descripcion", "ilike", patron),
        eb("incidente.codigo", "ilike", patron),
        eb("evento_prevencion.codigo", "ilike", patron),
        eb("evento_prevencion.nombre", "ilike", patron),
        eb("prevencion.codigo", "ilike", patron),
        eb("prevencion.nombre", "ilike", patron),
        eb("recuperacion.codigo", "ilike", patron),
        eb("recuperacion.nombre", "ilike", patron),
        eb("evento_atp.codigo", "ilike", patron),
        eb("evento_atp.nombre", "ilike", patron),
        eb("cuadrilla.nombre", "ilike", patron),
        eb("patrulla_verificadora.nombre", "ilike", patron),
      ])
    );
  }

  // Conteo total para paginación
  const countResult = await baseQuery
    .select(sql<number>`count(mision.id)::int`.as("total"))
    .executeTakeFirst();
  const total = Number(countResult?.total ?? 0);

  // Ordenamiento
  if (filtros.ordenarPor === "codigo") {
    baseQuery = baseQuery.orderBy("mision.codigo", orden);
  } else if (filtros.ordenarPor === "prioridad") {
    baseQuery = baseQuery.orderBy("mision.prioridad", orden);
  } else {
    baseQuery = baseQuery.orderBy("mision.creado_en", orden);
  }

  // Filas paginadas
  const filas = await baseQuery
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
        SELECT nm.estado
        FROM notificaciones_mision nm
        WHERE nm.mision_id = mision.id
        ORDER BY nm.creada_at DESC
        LIMIT 1
      )`.as("trazabilidad_notificacion"),
      "mision.incidente_id",
      "incidente.codigo as incidente_codigo",
      "incidente.tipo_afectacion as incidente_tipo_afectacion",
      "mision.prevencion_id",
      "prevencion.codigo as prevencion_codigo",
      "prevencion.nombre as prevencion_nombre",
      "mision.evento_prevencion_id",
      "evento_prevencion.codigo as evento_prevencion_codigo",
      "evento_prevencion.nombre as evento_prevencion_nombre",
      "mision.recuperacion_id",
      "recuperacion.codigo as recuperacion_codigo",
      "recuperacion.nombre as recuperacion_nombre",
      sql<string | null>`COALESCE(incidente.evento_atp_id, evento_prevencion.evento_atp_id, recuperacion.evento_atp_id)`.as("evento_atp_id"),
      "evento_atp.codigo as evento_atp_codigo",
      "evento_atp.nombre as evento_atp_nombre",
      "mision.cuadrilla_id",
      "cuadrilla.nombre as cuadrilla_nombre",
      "mision.patrulla_id",
      "patrulla_verificadora.nombre as patrulla_nombre",
      sql<string | null>`COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id)`.as("delegacion_id"),
      "delegacion.nombre as delegacion_nombre",
      "mision.fecha_inicio",
      "mision.fecha_cierre",
      "mision.creado_en",
      "mision.actualizado_en",
    ])
    .limit(limit)
    .offset(offset)
    .execute();

  return {
    filas: filas as unknown as FilaMisionListado[],
    total,
  };
}
