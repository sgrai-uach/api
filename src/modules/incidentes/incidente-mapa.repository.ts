import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import {
  LIMITE_MAXIMO_MAPA,
  parsearBbox,
} from "@/modules/geolocalizacion/mapa.schema";
import { sanitizarPatronBusquedaIlike } from "@/lib/shared/supervisor-filters.schema";
import { construirExpresionBboxSql } from "@/modules/geolocalizacion/mapa.utils";
import type { ListarIncidentesMapaQuery } from "./incidente-mapa.schema";

export interface FilaIncidenteMapa {
  id: string;
  codigo: string;
  folio: string;
  tipo_incidente_nombre: string | null;
  tipo_afectacion: string;
  descripcion: string | null;
  direccion_texto: string;
  latitud: number | string;
  longitud: number | string;
  estado: string;
  prioridad: string;
  requiere_asistencia_social: boolean;
  cuadrante_id: string | null;
  cuadrante_codigo: string | null;
  cuadrante_nombre: string | null;
  mision_id: string | null;
  mision_codigo: string | null;
  mision_tipo: string | null;
  mision_estado: string | null;
  creado_en: Date | string;
  actualizado_en: Date | string;
}

const ESTADOS_SQL_POR_FILTRO: Record<string, string[]> = {
  REPORTADO: ["REPORTADO"],
  DERIVADO_CUADRANTE: ["DERIVADO_CUADRANTE", "DERIVADO A CUADRANTE"],
  VERIFICANDO: ["VERIFICANDO"],
  EN_ATENCION: ["EN_ATENCION", "EN ATENCIÓN", "EN ATENCION"],
};

const TODOS_ESTADOS_ACTIVOS_SQL = [
  "REPORTADO",
  "DERIVADO_CUADRANTE",
  "DERIVADO A CUADRANTE",
  "VERIFICANDO",
  "EN_ATENCION",
  "EN ATENCIÓN",
  "EN ATENCION",
];

/**
 * Consulta en una sola query (sin N+1 y sin PII del informante) los incidentes
 * activos georreferenciados, aprovechando el índice espacial GIST sobre `ubicacion`.
 */
export async function listarIncidentesMapaRepo(
  filtros: ListarIncidentesMapaQuery,
  executor: Kysely<Database> = db,
  opciones?: { excluirReportados?: boolean }
): Promise<{ filas: FilaIncidenteMapa[]; total: number }> {
  const bbox = parsearBbox(filtros.bbox);
  const estadosBase = filtros.estado
    ? ESTADOS_SQL_POR_FILTRO[filtros.estado] ?? [filtros.estado]
    : TODOS_ESTADOS_ACTIVOS_SQL;
  const estadosPermitidos = opciones?.excluirReportados
    ? estadosBase.filter((e) => e.toUpperCase() !== "REPORTADO")
    : estadosBase;
  if (estadosPermitidos.length === 0) {
    return { filas: [], total: 0 };
  }

  const aplicarFiltros = <T extends ReturnType<typeof executor.selectFrom<"incidente">>>(
    q: T
  ) => {
    let query = q
      .where("incidente.latitud", "is not", null)
      .where("incidente.longitud", "is not", null)
      .where(
        sql<boolean>`upper(incidente.estado) = ANY(${sql`ARRAY[${sql.join(
          estadosPermitidos.map((e) => sql`${e}`)
        )}]::text[]`})`
      );

    if (filtros.cuadranteId) {
      query = query.where("incidente.cuadrante_id", "=", filtros.cuadranteId);
    }
    if (filtros.prioridad) {
      query = query.where("incidente.prioridad", "=", filtros.prioridad);
    }
    if (typeof filtros.requiereAsistenciaSocial === "boolean") {
      query = query.where(
        "incidente.requiere_asistencia_social",
        "=",
        filtros.requiereAsistenciaSocial
      );
    }
    if (bbox) {
      query = query.where(construirExpresionBboxSql("incidente.ubicacion", bbox));
    }
    if (filtros.eventoAtpId) {
      query = query.where("incidente.evento_atp_id", "=", filtros.eventoAtpId);
    }
    if (filtros.fechaDesde) {
      query = query.where(
        "incidente.creado_en",
        ">=",
        sql<Date>`(${sql.val(filtros.fechaDesde)}::timestamp AT TIME ZONE 'America/Santiago')`
      );
    }
    if (filtros.fechaHasta) {
      query = query.where(
        "incidente.creado_en",
        "<",
        sql<Date>`((${sql.val(filtros.fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
      );
    }
    if (filtros.busqueda && filtros.busqueda.trim() !== "") {
      const patron = `%${sanitizarPatronBusquedaIlike(filtros.busqueda)}%`;
      query = query.where((eb) =>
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
    return query;
  };

  const baseConteo = aplicarFiltros(executor.selectFrom("incidente"));
  const baseFilas = aplicarFiltros(executor.selectFrom("incidente"))
    .leftJoin("cuadrante", "cuadrante.id", "incidente.cuadrante_id")
    .leftJoin("tipo_incidente", "tipo_incidente.id", "incidente.tipo_incidente_id")
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom("mision")
          .select([
            "mision.id as mision_id",
            "mision.codigo as mision_codigo",
            "mision.tipo_mision as mision_tipo",
            "mision.estado as mision_estado",
          ])
          .whereRef("mision.incidente_id", "=", "incidente.id")
          .where("mision.estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
          .orderBy(
            sql`CASE mision.estado WHEN 'EN_CURSO' THEN 1 WHEN 'DESPACHADA' THEN 2 ELSE 3 END`
          )
          .orderBy("mision.creado_en", "desc")
          .limit(1)
          .as("mision_activa"),
      (join) => join.onTrue()
    )
    .select([
      "incidente.id",
      "incidente.codigo",
      "incidente.folio",
      "tipo_incidente.nombre as tipo_incidente_nombre",
      "incidente.tipo_afectacion",
      "incidente.descripcion",
      "incidente.direccion_texto",
      "incidente.latitud",
      "incidente.longitud",
      "incidente.estado",
      "incidente.prioridad",
      "incidente.requiere_asistencia_social",
      "cuadrante.id as cuadrante_id",
      "cuadrante.codigo as cuadrante_codigo",
      "cuadrante.nombre as cuadrante_nombre",
      "mision_activa.mision_id",
      "mision_activa.mision_codigo",
      "mision_activa.mision_tipo",
      "mision_activa.mision_estado",
      "incidente.creado_en",
      "incidente.actualizado_en",
    ])
    .orderBy(
      sql`CASE incidente.prioridad WHEN 'CRITICA' THEN 4 WHEN 'ALTA' THEN 3 WHEN 'MEDIA' THEN 2 WHEN 'BAJA' THEN 1 ELSE 0 END`,
      "desc"
    )
    .orderBy("incidente.creado_en", "desc")
    .limit(LIMITE_MAXIMO_MAPA);

  const [resConteo, filas] = await Promise.all([
    baseConteo
      .select(sql<number>`count(incidente.id)::int`.as("total"))
      .executeTakeFirst(),
    baseFilas.execute(),
  ]);

  return {
    filas: filas as unknown as FilaIncidenteMapa[],
    total: Number(resConteo?.total ?? 0),
  };
}
