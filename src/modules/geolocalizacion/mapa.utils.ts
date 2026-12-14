import { sql } from "kysely";
import {
  LIMITE_MAXIMO_MAPA,
  type BoundingBox,
  type DelegacionResumenMapa,
  type MapaCapaMeta,
} from "./mapa.schema";

export function construirMapaCapaMeta(
  total: number,
  devueltos: number,
  limite = LIMITE_MAXIMO_MAPA
): MapaCapaMeta {
  return {
    total,
    devueltos,
    limite,
    truncado: total > devueltos,
  };
}

export function aIsoString(valor: Date | string): string {
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

export function aIsoStringNullable(
  valor: Date | string | null | undefined
): string | null {
  if (!valor) return null;
  return aIsoString(valor);
}

export function mapearDelegacionMapa(
  id: string | null | undefined,
  codigo: string | null | undefined,
  nombre: string | null | undefined
): DelegacionResumenMapa | null {
  if (!id) return null;
  return {
    id,
    codigo: codigo ?? "",
    nombre: nombre ?? "",
  };
}

/**
 * Construye el predicado espacial PostGIS `ubicacion && ST_MakeEnvelope(...)`
 * compatible con índices GIST para filtrado eficiente por bounding box.
 */
export function construirExpresionBboxSql(
  columnaUbicacion: string,
  bbox: BoundingBox
) {
  return sql<boolean>`${sql.ref(columnaUbicacion)} && ST_MakeEnvelope(${bbox.minLng}, ${bbox.minLat}, ${bbox.maxLng}, ${bbox.maxLat}, 4326)`;
}

export function estaDentroDeBbox(
  lat: number,
  lng: number,
  bbox: BoundingBox
): boolean {
  return (
    lng >= bbox.minLng &&
    lng <= bbox.maxLng &&
    lat >= bbox.minLat &&
    lat <= bbox.maxLat
  );
}
