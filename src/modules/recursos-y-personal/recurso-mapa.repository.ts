import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import {
  LIMITE_MAXIMO_MAPA,
  parsearBbox,
} from "@/modules/geolocalizacion/mapa.schema";
import { construirExpresionBboxSql } from "@/modules/geolocalizacion/mapa.utils";
import type {
  EstadoRecursoMapa,
  ListarRecursosMapaQuery,
} from "./recurso-mapa.schema";

export interface FilaRecursoMapa {
  id: string;
  nombre: string;
  es_individual: boolean;
  estado: EstadoRecursoMapa;
  cantidad_inventario: number;
  cantidad_en_uso: number;
  cantidad_minima: number;
  descripcion: string | null;
  detalles: Record<string, unknown> | null;
  latitud: number | string;
  longitud: number | string;
  delegacion_id: string | null;
  delegacion_codigo: string | null;
  delegacion_nombre: string | null;
  actualizado_en: Date | string;
}

/**
 * Consulta en una sola query los recursos individuales (`es_individual = true`)
 * no eliminados y con stock efectivo disponible, excluyendo `NO_DISPONIBLE`,
 * `ASIGNADO`, recursos asignados activamente a una cuadrilla operativa o a
 * una patrulla verificadora activa (`patrulla_verificadora.vehiculo_id`).
 */
export async function listarRecursosMapaRepo(
  filtros: ListarRecursosMapaQuery,
  executor: Kysely<Database> = db
): Promise<{ filas: FilaRecursoMapa[]; total: number }> {
  const bbox = parsearBbox(filtros.bbox);

  const aplicarFiltros = <T extends ReturnType<typeof executor.selectFrom<"recurso">>>(
    q: T
  ) => {
    let query = q
      .where("recurso.eliminado_en", "is", null)
      .where("recurso.es_individual", "=", true)
      .where("recurso.estado", "not in", ["NO_DISPONIBLE", "ASIGNADO"])
      .where("recurso.cantidad_inventario", ">", 0)
      .where(sql<boolean>`recurso.cantidad_en_uso < recurso.cantidad_inventario`)
      .where("recurso.latitud", "is not", null)
      .where("recurso.longitud", "is not", null)
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom("cuadrilla_recurso as cr")
              .select("cr.id")
              .whereRef("cr.recurso_id", "=", "recurso.id")
              .where(sql<boolean>`COALESCE(cr.activo, true) = true`)
              .where("cr.desvinculado_en", "is", null)
          )
        )
      )
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom("patrulla_verificadora as pv")
              .select("pv.id")
              .whereRef("pv.vehiculo_id", "=", "recurso.id")
              .where("pv.activo", "=", true)
              .where("pv.eliminado_en", "is", null)
          )
        )
      );

    if (filtros.estado) {
      query = query.where("recurso.estado", "=", filtros.estado);
    }
    if (filtros.delegacionId) {
      query = query.where("recurso.delegacion_id", "=", filtros.delegacionId);
    }
    if (bbox) {
      query = query.where(construirExpresionBboxSql("recurso.ubicacion", bbox));
    }
    return query;
  };

  const baseConteo = aplicarFiltros(executor.selectFrom("recurso"));
  const baseFilas = aplicarFiltros(executor.selectFrom("recurso"))
    .leftJoin("delegacion", "delegacion.id", "recurso.delegacion_id")
    .select([
      "recurso.id",
      "recurso.nombre",
      "recurso.es_individual",
      "recurso.estado",
      "recurso.cantidad_inventario",
      "recurso.cantidad_en_uso",
      "recurso.cantidad_minima",
      "recurso.descripcion",
      "recurso.detalles",
      "recurso.latitud",
      "recurso.longitud",
      "delegacion.id as delegacion_id",
      "delegacion.codigo as delegacion_codigo",
      "delegacion.nombre as delegacion_nombre",
      "recurso.actualizado_en",
    ])
    .orderBy("recurso.actualizado_en", "desc")
    .limit(LIMITE_MAXIMO_MAPA);

  const [resConteo, filas] = await Promise.all([
    baseConteo
      .select(sql<number>`count(recurso.id)::int`.as("total"))
      .executeTakeFirst(),
    baseFilas.execute(),
  ]);

  return {
    filas: filas as unknown as FilaRecursoMapa[],
    total: Number(resConteo?.total ?? 0),
  };
}
