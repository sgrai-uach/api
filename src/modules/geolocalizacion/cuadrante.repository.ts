import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import { LIMITE_MAXIMO_MAPA } from "./mapa.schema";
import type { ListarLimitesCuadrantesQuery } from "./cuadrante.schema";

export interface FilaCuadranteLimite {
  id: string;
  codigo: string;
  nombre: string;
  direccion: string | null;
  descripcion: string | null;
  color: string;
  textura: string;
  geometry_geojson: string | null;
  incidentes_activos_count: number | null;
}

/**
 * Consulta los cuadrantes activos con su geometría límite serializada
 * mediante PostGIS `ST_AsGeoJSON(ST_SimplifyPreserveTopology(limite, 0.0001))`,
 * color, textura y (opcionalmente) el conteo de incidentes activos.
 */
export async function listarLimitesCuadrantesRepo(
  filtros: Pick<ListarLimitesCuadrantesQuery, "cuadranteId">,
  opciones: { incluirConteoIncidentes?: boolean } = {},
  executor: Kysely<Database> = db
): Promise<FilaCuadranteLimite[]> {
  const incluirConteo = Boolean(opciones.incluirConteoIncidentes);

  let query = executor
    .selectFrom("cuadrante")
    .select([
      "cuadrante.id",
      "cuadrante.codigo",
      "cuadrante.nombre",
      "cuadrante.direccion",
      "cuadrante.descripcion",
      "cuadrante.color",
      "cuadrante.textura",
      sql<string | null>`CASE WHEN cuadrante.limite IS NOT NULL THEN ST_AsGeoJSON(ST_SimplifyPreserveTopology(cuadrante.limite, 0.0001)) ELSE NULL END`.as(
        "geometry_geojson"
      ),
      incluirConteo
        ? sql<number>`(
            SELECT COUNT(*)::int
            FROM incidente i
            WHERE i.cuadrante_id = cuadrante.id
              AND upper(i.estado) IN ('REPORTADO', 'DERIVADO_CUADRANTE', 'VERIFICANDO', 'EN_ATENCION')
          )`.as("incidentes_activos_count")
        : sql<null>`NULL::int`.as("incidentes_activos_count"),
    ])
    .where("cuadrante.activo", "=", true);

  if (filtros.cuadranteId) {
    query = query.where("cuadrante.id", "=", filtros.cuadranteId);
  }

  const filas = await query
    .orderBy("cuadrante.codigo", "asc")
    .limit(LIMITE_MAXIMO_MAPA)
    .execute();

  return filas as unknown as FilaCuadranteLimite[];
}
