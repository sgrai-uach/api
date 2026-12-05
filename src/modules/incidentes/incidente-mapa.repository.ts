import { sql } from "kysely";
import { db } from "@/lib/db";
import {
  ESTADOS_INCIDENTE_ACTIVOS,
  type ListarIncidentesMapaQuery,
} from "./incidente-mapa.schema";

export interface FilaIncidenteMapa {
  id: string;
  folio: string | null;
  codigo: string;
  tipo_afectacion: string;
  prioridad: string;
  estado: string;
  direccion_texto: string;
  requiere_asistencia_social: boolean;
  delegacion_id: string | null;
  delegacion_nombre: string | null;
  mision_activa_id: string | null;
  lng: number | string;
  lat: number | string;
  creado_en: Date | string;
}

/**
 * Consulta geoespacial de incidentes activos en formato PostGIS EPSG:4326
 * aprovechando el índice GiST `idx_incidente_ubicacion`.
 */
export async function listarIncidentesMapaRepo(
  filtros: ListarIncidentesMapaQuery
): Promise<FilaIncidenteMapa[]> {
  let query = db
    .selectFrom("incidente")
    .leftJoin("aviso_incidente", "aviso_incidente.id", "incidente.aviso_id")
    .leftJoin("delegacion", (join) =>
      join.onRef(
        "delegacion.id",
        "=",
        sql<string>`COALESCE(incidente.delegacion_id, aviso_incidente.delegacion_id)`
      )
    )
    .select([
      "incidente.id",
      "incidente.folio",
      "incidente.codigo",
      "incidente.tipo_afectacion",
      "incidente.prioridad",
      "incidente.estado",
      "incidente.direccion_texto",
      "incidente.requiere_asistencia_social",
      sql<string | null>`COALESCE(incidente.delegacion_id, aviso_incidente.delegacion_id)`.as(
        "delegacion_id"
      ),
      "delegacion.nombre as delegacion_nombre",
      sql<string | null>`(
        SELECT m.id
        FROM mision m
        WHERE m.incidente_id = incidente.id
          AND m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
        ORDER BY m.creado_en DESC
        LIMIT 1
      )`.as("mision_activa_id"),
      sql<number>`COALESCE(ST_X(incidente.ubicacion), incidente.longitud::double precision)`.as(
        "lng"
      ),
      sql<number>`COALESCE(ST_Y(incidente.ubicacion), incidente.latitud::double precision)`.as(
        "lat"
      ),
      "incidente.creado_en",
    ]);

  if (filtros.estado) {
    query = query.where(sql`upper(incidente.estado)`, "=", filtros.estado.toUpperCase());
  } else {
    query = query.where(
      sql`upper(incidente.estado)`,
      "in",
      [...ESTADOS_INCIDENTE_ACTIVOS]
    );
  }

  if (filtros.prioridad) {
    query = query.where("incidente.prioridad", "=", filtros.prioridad);
  }

  if (filtros.delegacionId) {
    query = query.where(
      sql`COALESCE(incidente.delegacion_id, aviso_incidente.delegacion_id)`,
      "=",
      filtros.delegacionId
    );
  }

  if (typeof filtros.requiereAsistenciaSocial === "boolean") {
    query = query.where(
      "incidente.requiere_asistencia_social",
      "=",
      filtros.requiereAsistenciaSocial
    );
  }

  if (filtros.bbox) {
    const [minLng, minLat, maxLng, maxLat] = filtros.bbox;
    query = query.where(
      sql<boolean>`ST_Intersects(incidente.ubicacion, ST_MakeEnvelope(${minLng}, ${minLat}, ${maxLng}, ${maxLat}, 4326))`
    );
  }

  return query.orderBy("incidente.creado_en", "desc").execute();
}
