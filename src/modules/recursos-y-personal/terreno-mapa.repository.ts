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
  cuadrante_id: string | null;
  cuadrante_nombre: string | null;
  mision_activa_id: string | null;
  lng: number | string | null;
  lat: number | string | null;
  ultima_actualizacion_ubicacion?: Date | string | null;
}

/**
 * Consulta patrullas verificadoras activas comparando por timestamp la posición propia
 * de `patrulla_verificadora` contra `personal.ultima_ubicacion` del líder (BUG-H19-API-05).
 * No corta por bbox en SQL para permitir superposición exacta con Redis (BUG-H19-API-04).
 */
export async function listarPatrullasTerrenoMapaRepo(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<FilaUnidadTerrenoMapa[]> {
  let query = db
    .selectFrom("patrulla_verificadora as pv")
    .leftJoin("personal as p", "p.usuario_id", "pv.usuario_lider_id")
    .leftJoin("cuadrante as d", "d.id", "pv.cuadrante_id")
    .select([
      "pv.id",
      "p.id as personal_id",
      "pv.usuario_lider_id as usuario_id",
      sql<"PATRULLA">`'PATRULLA'`.as("tipo_unidad"),
      "pv.nombre",
      "pv.codigo",
      "pv.estado",
      "pv.cuadrante_id",
      "d.nombre as cuadrante_nombre",
      sql<string | null>`(
        SELECT m.id
        FROM mision m
        WHERE m.patrulla_id = pv.id
          AND m.estado IN ('DESPACHADA', 'EN_CURSO')
        ORDER BY m.creado_en DESC
        LIMIT 1
      )`.as("mision_activa_id"),
      sql<number | null>`CASE
        WHEN COALESCE(pv.ubicacion, CASE WHEN pv.longitud IS NOT NULL AND pv.latitud IS NOT NULL THEN ST_SetSRID(ST_MakePoint(pv.longitud::double precision, pv.latitud::double precision), 4326) END) IS NOT NULL
          AND (
            p.ultima_ubicacion IS NULL
            OR (SELECT count(*) FROM patrulla_verificadora pv2 WHERE pv2.usuario_lider_id = pv.usuario_lider_id AND pv2.activo = true AND pv2.eliminado_en IS NULL) > 1
            OR pv.ultima_actualizacion_ubicacion IS NULL
            OR pv.ultima_actualizacion_ubicacion >= COALESCE(p.ultima_actualizacion_ubicacion, to_timestamp(0))
          )
        THEN COALESCE(ST_X(pv.ubicacion), pv.longitud::double precision)
        ELSE ST_X(p.ultima_ubicacion)
      END`.as("lng"),
      sql<number | null>`CASE
        WHEN COALESCE(pv.ubicacion, CASE WHEN pv.longitud IS NOT NULL AND pv.latitud IS NOT NULL THEN ST_SetSRID(ST_MakePoint(pv.longitud::double precision, pv.latitud::double precision), 4326) END) IS NOT NULL
          AND (
            p.ultima_ubicacion IS NULL
            OR (SELECT count(*) FROM patrulla_verificadora pv2 WHERE pv2.usuario_lider_id = pv.usuario_lider_id AND pv2.activo = true AND pv2.eliminado_en IS NULL) > 1
            OR pv.ultima_actualizacion_ubicacion IS NULL
            OR pv.ultima_actualizacion_ubicacion >= COALESCE(p.ultima_actualizacion_ubicacion, to_timestamp(0))
          )
        THEN COALESCE(ST_Y(pv.ubicacion), pv.latitud::double precision)
        ELSE ST_Y(p.ultima_ubicacion)
      END`.as("lat"),
      sql<Date | null>`CASE
        WHEN COALESCE(pv.ubicacion, CASE WHEN pv.longitud IS NOT NULL AND pv.latitud IS NOT NULL THEN ST_SetSRID(ST_MakePoint(pv.longitud::double precision, pv.latitud::double precision), 4326) END) IS NOT NULL
          AND (SELECT count(*) FROM patrulla_verificadora pv2 WHERE pv2.usuario_lider_id = pv.usuario_lider_id AND pv2.activo = true AND pv2.eliminado_en IS NULL) > 1
        THEN pv.ultima_actualizacion_ubicacion
        ELSE GREATEST(pv.ultima_actualizacion_ubicacion, p.ultima_actualizacion_ubicacion)
      END`.as("ultima_actualizacion_ubicacion"),
    ])
    .where("pv.activo", "=", true)
    .where("pv.eliminado_en", "is", null);

  if (filtros.cuadranteId) {
    query = query.where("pv.cuadrante_id", "=", filtros.cuadranteId);
  }
  if (filtros.estado) {
    query = query.where("pv.estado", "=", filtros.estado.toUpperCase() as never);
  }

  return query.execute();
}

/**
 * Consulta cuadrillas operativas activas (`c.activo = true` y `c.eliminado_en IS NULL`),
 * comparando `cuadrilla.ubicacion` (migración 099) contra `personal.ultima_ubicacion` del delegado.
 */
export async function listarCuadrillasTerrenoMapaRepo(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<FilaUnidadTerrenoMapa[]> {
  let query = db
    .selectFrom("cuadrilla as c")
    .leftJoin("personal as p", "p.usuario_id", "c.usuario_delegado_id")
    .leftJoin("cuadrante as d", "d.id", "c.cuadrante_id")
    .select([
      "c.id",
      "p.id as personal_id",
      "c.usuario_delegado_id as usuario_id",
      sql<"CUADRILLA">`'CUADRILLA'`.as("tipo_unidad"),
      "c.nombre",
      sql<string | null>`NULL`.as("codigo"),
      "c.estado",
      "c.cuadrante_id",
      "d.nombre as cuadrante_nombre",
      sql<string | null>`(
        SELECT m.id
        FROM mision m
        WHERE m.cuadrilla_id = c.id
          AND m.estado IN ('DESPACHADA', 'EN_CURSO')
        ORDER BY m.creado_en DESC
        LIMIT 1
      )`.as("mision_activa_id"),
      sql<number | null>`CASE
        WHEN COALESCE(c.ubicacion, CASE WHEN c.longitud IS NOT NULL AND c.latitud IS NOT NULL THEN ST_SetSRID(ST_MakePoint(c.longitud::double precision, c.latitud::double precision), 4326) END) IS NOT NULL
          AND (
            p.ultima_ubicacion IS NULL
            OR (SELECT count(*) FROM cuadrilla c2 WHERE c2.usuario_delegado_id = c.usuario_delegado_id AND c2.activo = true AND c2.eliminado_en IS NULL) > 1
            OR c.ultima_actualizacion_ubicacion IS NULL
            OR c.ultima_actualizacion_ubicacion >= COALESCE(p.ultima_actualizacion_ubicacion, to_timestamp(0))
          )
        THEN COALESCE(ST_X(c.ubicacion), c.longitud::double precision)
        ELSE ST_X(p.ultima_ubicacion)
      END`.as("lng"),
      sql<number | null>`CASE
        WHEN COALESCE(c.ubicacion, CASE WHEN c.longitud IS NOT NULL AND c.latitud IS NOT NULL THEN ST_SetSRID(ST_MakePoint(c.longitud::double precision, c.latitud::double precision), 4326) END) IS NOT NULL
          AND (
            p.ultima_ubicacion IS NULL
            OR (SELECT count(*) FROM cuadrilla c2 WHERE c2.usuario_delegado_id = c.usuario_delegado_id AND c2.activo = true AND c2.eliminado_en IS NULL) > 1
            OR c.ultima_actualizacion_ubicacion IS NULL
            OR c.ultima_actualizacion_ubicacion >= COALESCE(p.ultima_actualizacion_ubicacion, to_timestamp(0))
          )
        THEN COALESCE(ST_Y(c.ubicacion), c.latitud::double precision)
        ELSE ST_Y(p.ultima_ubicacion)
      END`.as("lat"),
      sql<Date | null>`CASE
        WHEN COALESCE(c.ubicacion, CASE WHEN c.longitud IS NOT NULL AND c.latitud IS NOT NULL THEN ST_SetSRID(ST_MakePoint(c.longitud::double precision, c.latitud::double precision), 4326) END) IS NOT NULL
          AND (SELECT count(*) FROM cuadrilla c2 WHERE c2.usuario_delegado_id = c.usuario_delegado_id AND c2.activo = true AND c2.eliminado_en IS NULL) > 1
        THEN c.ultima_actualizacion_ubicacion
        ELSE GREATEST(c.ultima_actualizacion_ubicacion, p.ultima_actualizacion_ubicacion)
      END`.as("ultima_actualizacion_ubicacion"),
    ])
    .where("c.activo", "=", true)
    .where("c.eliminado_en", "is", null);

  if (filtros.cuadranteId) {
    query = query.where("c.cuadrante_id", "=", filtros.cuadranteId);
  }
  if (filtros.estado) {
    query = query.where("c.estado", "=", filtros.estado.toUpperCase() as never);
  }

  return query.execute();
}

/**
 * Consulta asistentes sociales habilitados en terreno (`disponible_terreno = true`).
 * No descarta filas sin `ultima_ubicacion` en SQL para permitir superposición con Redis (BUG-H19-API-04).
 */
export async function listarAsistentesSocialesTerrenoMapaRepo(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<FilaUnidadTerrenoMapa[]> {
  let query = db
    .selectFrom("personal as p")
    .innerJoin("usuario as u", "u.id", "p.usuario_id")
    .innerJoin("rol as r", "r.id", "u.rol_id")
    .leftJoin("cuadrante as d", "d.id", "p.cuadrante_id")
    .select([
      "p.id",
      "p.id as personal_id",
      "u.id as usuario_id",
      sql<"ASISTENTE_SOCIAL">`'ASISTENTE_SOCIAL'`.as("tipo_unidad"),
      "u.nombre",
      sql<string | null>`NULL`.as("codigo"),
      "u.estado_operativo as estado",
      "p.cuadrante_id",
      "d.nombre as cuadrante_nombre",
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
    .where(sql<boolean>`
      EXISTS (
        SELECT 1
        FROM rol_permiso rp
        INNER JOIN permiso perm ON perm.id = rp.permiso_id
        WHERE rp.rol_id = r.id
          AND perm.codigo = 'asistencia_social:asignable'
      )
    `)
    .where("u.activo", "=", true)
    .where("p.disponible_terreno", "=", true);

  if (filtros.cuadranteId) {
    query = query.where("p.cuadrante_id", "=", filtros.cuadranteId);
  }
  if (filtros.estado) {
    query = query.where(sql`upper(u.estado_operativo::text)`, "=", filtros.estado.toUpperCase());
  }

  return query.execute();
}
