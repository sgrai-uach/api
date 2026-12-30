import { sql, type Kysely } from "kysely";
import type { Database } from "@/lib/db";

export const TEXTURAS_CUADRANTE = [
  "SOLIDO",
  "DIAGONAL_DER",
  "DIAGONAL_IZQ",
  "CUADRICULA",
  "PUNTOS",
  "HORIZONTAL",
  "VERTICAL",
  "ROMBOS",
] as const;

export type TexturaCuadrante = (typeof TEXTURAS_CUADRANTE)[number];

export interface CoordenadaPin {
  latitud: number;
  longitud: number;
}

export interface MultiPolygonGeoJson {
  type: "MultiPolygon";
  coordinates: number[][][][];
}

/**
 * Detecta el cuadrante activo que contiene las coordenadas WGS84 (EPSG:4326)
 * utilizando PostGIS `ST_Contains(limite, punto)`.
 * Si existen cuadrantes superpuestos, prioriza el de menor área.
 */
export async function detectarCuadrantePorCoordenadas(
  executor: Kysely<Database>,
  latitud: number,
  longitud: number
): Promise<string | null> {
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud)) {
    return null;
  }

  const punto = sql`ST_SetSRID(ST_MakePoint(${longitud}, ${latitud}), 4326)`;

  const fila = await executor
    .selectFrom("cuadrante")
    .select(["id"])
    .where("activo", "=", true)
    .where(sql<boolean>`limite IS NOT NULL AND ST_Contains(limite, ${punto})`)
    .orderBy(sql`ST_Area(limite) ASC`)
    .limit(1)
    .executeTakeFirst();

  return fila?.id ?? null;
}

/**
 * Construye un GeoJSON MultiPolygon (EPSG:4326) a partir de una lista ordenada de
 * coordenadas (>= 4 vértices, sin límite máximo), cerrando automáticamente el anillo.
 */
export function construirMultiPolygonDesdeCoordenadas(
  coordenadas: CoordenadaPin[]
): MultiPolygonGeoJson {
  if (!Array.isArray(coordenadas) || coordenadas.length < 4) {
    throw new Error("Se requieren al menos 4 coordenadas para delimitar un cuadrante.");
  }

  const anillo: number[][] = coordenadas.map((c) => [
    Number(c.longitud),
    Number(c.latitud),
  ]);

  const primero = anillo[0];
  const ultimo = anillo[anillo.length - 1];
  if (primero[0] !== ultimo[0] || primero[1] !== ultimo[1]) {
    anillo.push([primero[0], primero[1]]);
  }

  return {
    type: "MultiPolygon",
    coordinates: [[anillo]],
  };
}

/**
 * Extrae las coordenadas editables (anillo exterior abierto, sin repetir el punto de cierre)
 * desde un GeoJSON Polygon o MultiPolygon.
 */
export function extraerCoordenadasDesdeGeoJson(
  geojson: unknown
): CoordenadaPin[] {
  if (!geojson || typeof geojson !== "object") return [];
  const obj = geojson as { type?: string; coordinates?: unknown };

  let anillo: unknown[] | undefined;
  if (obj.type === "Polygon" && Array.isArray(obj.coordinates)) {
    anillo = obj.coordinates[0] as unknown[] | undefined;
  } else if (obj.type === "MultiPolygon" && Array.isArray(obj.coordinates)) {
    const firstPoly = obj.coordinates[0] as unknown[] | undefined;
    anillo = firstPoly?.[0] as unknown[] | undefined;
  }

  if (!Array.isArray(anillo) || anillo.length === 0) return [];

  const coords: CoordenadaPin[] = [];
  for (const pt of anillo) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      coords.push({ latitud: lat, longitud: lng });
    }
  }

  if (coords.length > 1) {
    const primero = coords[0];
    const ultimo = coords[coords.length - 1];
    if (
      Math.abs(primero.latitud - ultimo.latitud) < 1e-9 &&
      Math.abs(primero.longitud - ultimo.longitud) < 1e-9
    ) {
      coords.pop();
    }
  }

  return coords;
}
