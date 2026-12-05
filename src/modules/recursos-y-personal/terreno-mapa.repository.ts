import { sql } from "kysely";
import { db } from "@/lib/db";
import type { ListarRecursosTerrenoMapaQuery } from "./terreno-mapa.schema";

export interface FilaUnidadTerrenoMapa {
  id: string;
  personal_id: string | null;
  usuario_id: string | null;
  tipo_unidad: "PATRULLA" | "CUADRILLA" | "ASISTENTE_SOCIAL";
  nombre: string;
  codigo: string | null;
  estado: string;
  delegacion_id: string | null;
  delegacion_nombre: string | null;
  mision_activa_id: string | null;
  lng: number | string | null;
  lat: number | string | null;
  ultima_actualizacion_ubicacion?: Date | string | null;
}

/**
 * Consulta patrullas verificadoras activas con ubicación desde `personal.ultima_ubicacion`
 * (del líder) o fallback a `patrulla_verificadora.ubicacion`.
 */
export async function listarPatrullasTerrenoMapaRepo(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<FilaUnidadTerrenoMapa[]> {
  let query = db
    .selectFrom("patrulla_verificadora as pv")
    .leftJoin("personal as p", "p.usuario_id", "pv.usuario_lider_id")
    .leftJoin("delegacion as d", "d.id", "pv.delegacion_id")
    .select([
      "pv.id",
      "p.id as personal_id",
      "pv.usuario_lider_id as usuario_id",
      sql<"PATRULLA">`'PATRULLA'`.as("tipo_unidad"),
      "pv.nombre",
      "pv.codigo",
      "pv.estado",
      "pv.delegacion_id",
      "d.nombre as delegacion_nombre",
      sql<string | null>`(
        SELECT m.id
        FROM mision m
        WHERE m.patrulla_id = pv.id
          AND m.estado IN ('DESPACHADA', 'EN_CURSO')
        ORDER BY m.creado_en DESC
        LIMIT 1
      )`.as("mision_activa_id"),
      sql<number | null>`COALESCE(ST_X(p.ultima_ubicacion), ST_X(pv.ubicacion), pv.longitud::double precision)`.as(
        "lng"
      ),
      sql<number | null>`COALESCE(ST_Y(p.ultima_ubicacion), ST_Y(pv.ubicacion), pv.latitud::double precision)`.as(
        "lat"
      ),
      sql<Date | null>`COALESCE(p.ultima_actualizacion_ubicacion, pv.ultima_actualizacion_ubicacion)`.as(
        "ultima_actualizacion_ubicacion"
      ),
    ])
    .where("pv.activo", "=", true)
    .where("pv.eliminado_en", "is", null);

  if (filtros.delegacionId) {
    query = query.where("pv.delegacion_id", "=", filtros.delegacionId);
  }
  if (filtros.estado) {
    query = query.where("pv.estado", "=", filtros.estado.toUpperCase() as never);
  }
  if (filtros.bbox) {
    const [minLng, minLat, maxLng, maxLat] = filtros.bbox;
    query = query.where(
      sql<boolean>`ST_Intersects(COALESCE(p.ultima_ubicacion, pv.ubicacion), ST_MakeEnvelope(${minLng}, ${minLat}, ${maxLng}, ${maxLat}, 4326))`
    );
  }

  return query.execute();
}

/**
 * Consulta cuadrillas operativas activas con ubicación desde `personal.ultima_ubicacion`
 * del delegado de cuadrilla.
 */
export async function listarCuadrillasTerrenoMapaRepo(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<FilaUnidadTerrenoMapa[]> {
  let query = db
    .selectFrom("cuadrilla as c")
    .leftJoin("personal as p", "p.usuario_id", "c.usuario_delegado_id")
    .leftJoin("delegacion as d", "d.id", "c.delegacion_id")
    .select([
      "c.id",
      "p.id as personal_id",
      "c.usuario_delegado_id as usuario_id",
      sql<"CUADRILLA">`'CUADRILLA'`.as("tipo_unidad"),
      "c.nombre",
      sql<string | null>`NULL`.as("codigo"),
      "c.estado",
      "c.delegacion_id",
      "d.nombre as delegacion_nombre",
      sql<string | null>`(
        SELECT m.id
        FROM mision m
        WHERE m.cuadrilla_id = c.id
          AND m.estado IN ('DESPACHADA', 'EN_CURSO')
        ORDER BY m.creado_en DESC
        LIMIT 1
      )`.as("mision_activa_id"),
      sql<number | null>`ST_X(p.ultima_ubicacion)`.as("lng"),
      sql<number | null>`ST_Y(p.ultima_ubicacion)`.as("lat"),
      "p.ultima_actualizacion_ubicacion",
    ])
    .where("c.eliminado_en", "is", null);

  if (filtros.delegacionId) {
    query = query.where("c.delegacion_id", "=", filtros.delegacionId);
  }
  if (filtros.estado) {
    query = query.where("c.estado", "=", filtros.estado.toUpperCase() as never);
  }
  if (filtros.bbox) {
    const [minLng, minLat, maxLng, maxLat] = filtros.bbox;
    query = query.where(
      sql<boolean>`p.ultima_ubicacion IS NOT NULL AND ST_Intersects(p.ultima_ubicacion, ST_MakeEnvelope(${minLng}, ${minLat}, ${maxLng}, ${maxLat}, 4326))`
    );
  }

  return query.execute();
}

/**
 * Consulta asistentes sociales habilitados en terreno desde `personal.ultima_ubicacion`.
 */
export async function listarAsistentesSocialesTerrenoMapaRepo(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<FilaUnidadTerrenoMapa[]> {
  let query = db
    .selectFrom("personal as p")
    .innerJoin("usuario as u", "u.id", "p.usuario_id")
    .innerJoin("rol as r", "r.id", "u.rol_id")
    .leftJoin("delegacion as d", "d.id", "p.delegacion_id")
    .select([
      "p.id",
      "p.id as personal_id",
      "u.id as usuario_id",
      sql<"ASISTENTE_SOCIAL">`'ASISTENTE_SOCIAL'`.as("tipo_unidad"),
      "u.nombre",
      sql<string | null>`NULL`.as("codigo"),
      "u.estado_operativo as estado",
      "p.delegacion_id",
      "d.nombre as delegacion_nombre",
      sql<string | null>`(
        SELECT eas.id
        FROM evento_asistencia_social eas
        WHERE eas.asistente_social_id = u.id
          AND eas.eliminado_en IS NULL
          AND eas.estado IN ('ASIGNADO', 'EN_EVALUACION_FIBE')
        ORDER BY eas.creado_en DESC
        LIMIT 1
      )`.as("mision_activa_id"),
      sql<number | null>`ST_X(p.ultima_ubicacion)`.as("lng"),
      sql<number | null>`ST_Y(p.ultima_ubicacion)`.as("lat"),
      "p.ultima_actualizacion_ubicacion",
    ])
    .where("r.codigo", "=", "ASISTENTE_SOCIAL")
    .where("u.activo", "=", true)
    .where("p.disponible_terreno", "=", true)
    .where("p.ultima_ubicacion", "is not", null);

  if (filtros.delegacionId) {
    query = query.where("p.delegacion_id", "=", filtros.delegacionId);
  }
  if (filtros.estado) {
    query = query.where(sql`upper(u.estado_operativo::text)`, "=", filtros.estado.toUpperCase());
  }
  if (filtros.bbox) {
    const [minLng, minLat, maxLng, maxLat] = filtros.bbox;
    query = query.where(
      sql<boolean>`ST_Intersects(p.ultima_ubicacion, ST_MakeEnvelope(${minLng}, ${minLat}, ${maxLng}, ${maxLat}, 4326))`
    );
  }

  return query.execute();
}
