import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import {
  LIMITE_MAXIMO_MAPA,
  parsearBbox,
} from "@/modules/geolocalizacion/mapa.schema";
import { construirExpresionBboxSql } from "@/modules/geolocalizacion/mapa.utils";
import type { PrioridadPuntoCritico } from "./punto-critico.schema";
import type { ListarPuntosCriticosMapaQuery } from "./punto-critico-mapa.schema";

export interface FilaPuntoCriticoMapa {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo_riesgo: string | null;
  prioridad: PrioridadPuntoCritico;
  latitud: number | string;
  longitud: number | string;
  delegacion_id: string | null;
  delegacion_codigo: string | null;
  delegacion_nombre: string | null;
  misiones_preventivas_activas: number | string;
  creado_en: Date | string;
  actualizado_en: Date | string | null;
}

/**
 * Consulta en una sola operación los puntos críticos activos (`activo = true` y sin
 * borrado lógico) con coordenadas válidas, conteo de misiones preventivas activas
 * y soporte espacial `bbox` con índice GIST.
 */
export async function listarPuntosCriticosMapaRepo(
  filtros: ListarPuntosCriticosMapaQuery,
  executor: Kysely<Database> = db
): Promise<{ filas: FilaPuntoCriticoMapa[]; total: number }> {
  const bbox = parsearBbox(filtros.bbox);

  const aplicarFiltros = <T extends ReturnType<typeof executor.selectFrom<"prevencion">>>(
    q: T
  ) => {
    let query = q
      .where("prevencion.activo", "=", true)
      .where("prevencion.eliminado_en", "is", null)
      .where("prevencion.latitud", "is not", null)
      .where("prevencion.longitud", "is not", null);

    if (filtros.delegacionId) {
      query = query.where("prevencion.delegacion_id", "=", filtros.delegacionId);
    }
    if (filtros.prioridad) {
      query = query.where("prevencion.prioridad", "=", filtros.prioridad);
    }
    if (bbox) {
      query = query.where(construirExpresionBboxSql("prevencion.ubicacion", bbox));
    }
    return query;
  };

  const baseConteo = aplicarFiltros(executor.selectFrom("prevencion"));
  const baseFilas = aplicarFiltros(executor.selectFrom("prevencion"))
    .leftJoin("delegacion", "delegacion.id", "prevencion.delegacion_id")
    .select([
      "prevencion.id",
      "prevencion.codigo",
      "prevencion.nombre",
      "prevencion.descripcion",
      "prevencion.tipo_riesgo",
      "prevencion.prioridad",
      "prevencion.latitud",
      "prevencion.longitud",
      "delegacion.id as delegacion_id",
      "delegacion.codigo as delegacion_codigo",
      "delegacion.nombre as delegacion_nombre",
      sql<number>`(
        SELECT count(DISTINCT m.id)::int
        FROM mision m
        LEFT JOIN evento_prevencion ep ON ep.id = m.evento_prevencion_id
        WHERE m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
          AND (
            m.prevencion_id = prevencion.id
            OR (
              ep.punto_critico_id = prevencion.id
              AND COALESCE(ep.activo, true) = true
              AND ep.eliminado_en IS NULL
            )
          )
      )`.as("misiones_preventivas_activas"),
      "prevencion.creado_en",
      "prevencion.actualizado_en",
    ])
    .orderBy(
      sql`CASE prevencion.prioridad WHEN 'CRITICA' THEN 4 WHEN 'ALTA' THEN 3 WHEN 'MEDIA' THEN 2 WHEN 'BAJA' THEN 1 ELSE 0 END`,
      "desc"
    )
    .orderBy("prevencion.creado_en", "desc")
    .limit(LIMITE_MAXIMO_MAPA);

  const [resConteo, filas] = await Promise.all([
    baseConteo
      .select(sql<number>`count(prevencion.id)::int`.as("total"))
      .executeTakeFirst(),
    baseFilas.execute(),
  ]);

  return {
    filas: filas as unknown as FilaPuntoCriticoMapa[],
    total: Number(resConteo?.total ?? 0),
  };
}
