import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import { LIMITE_MAXIMO_MAPA } from "./mapa.schema";
import type { ListarLimitesDelegacionesQuery } from "./delegacion.schema";

export interface FilaDelegacionLimite {
  id: string;
  codigo: string;
  nombre: string;
  direccion: string | null;
  descripcion: string | null;
  geometry_geojson: string | null;
}

/**
 * Consulta las delegaciones municipales activas con su geometría límite serializada
 * mediante PostGIS `ST_AsGeoJSON(ST_SimplifyPreserveTopology(limite, 0.0001))`.
 */
export async function listarLimitesDelegacionesRepo(
  filtros: ListarLimitesDelegacionesQuery,
  executor: Kysely<Database> = db
): Promise<FilaDelegacionLimite[]> {
  let query = executor
    .selectFrom("delegacion")
    .select([
      "delegacion.id",
      "delegacion.codigo",
      "delegacion.nombre",
      "delegacion.direccion",
      "delegacion.descripcion",
      sql<string | null>`CASE WHEN delegacion.limite IS NOT NULL THEN ST_AsGeoJSON(ST_SimplifyPreserveTopology(delegacion.limite, 0.0001)) ELSE NULL END`.as(
        "geometry_geojson"
      ),
    ])
    .where("delegacion.activo", "=", true);

  if (filtros.delegacionId) {
    query = query.where("delegacion.id", "=", filtros.delegacionId);
  }

  const filas = await query
    .orderBy("delegacion.codigo", "asc")
    .limit(LIMITE_MAXIMO_MAPA)
    .execute();

  return filas as unknown as FilaDelegacionLimite[];
}
