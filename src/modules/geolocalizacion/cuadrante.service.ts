import { getRedisClient } from "@/lib/redis";
import {
  REDIS_CACHE_LIMITES_KEY,
  REDIS_CACHE_LIMITES_PREFIJO,
} from "./cuadrante-limites.importer";
import { listarLimitesCuadrantesRepo } from "./cuadrante.repository";
import {
  type CuadranteLimiteItem,
  type GeoJsonLimitesGeometry,
  type ListarLimitesCuadrantesQuery,
  type ListarLimitesCuadrantesResponse,
} from "./cuadrante.schema";
import { TEXTURAS_CUADRANTE, type TexturaCuadrante } from "./cuadrante-spatial";
import { construirMapaCapaMeta } from "./mapa.utils";

export const TTL_CACHE_LIMITES_SEGUNDOS = 300;

function obtenerClaveCacheLimites(
  cuadranteId?: string,
  incluirConteoIncidentes?: boolean
): string {
  const sufijoConteo = incluirConteoIncidentes ? ":conteo" : ":publico";
  return cuadranteId
    ? `${REDIS_CACHE_LIMITES_PREFIJO}${cuadranteId}${sufijoConteo}`
    : `${REDIS_CACHE_LIMITES_KEY}${sufijoConteo}`;
}

function parsearGeoJsonSeguro(raw: string | null): GeoJsonLimitesGeometry | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GeoJsonLimitesGeometry;
  } catch {
    return null;
  }
}

function normalizarTextura(raw: string | null | undefined): TexturaCuadrante {
  if (raw && (TEXTURAS_CUADRANTE as readonly string[]).includes(raw)) {
    return raw as TexturaCuadrante;
  }
  return "SOLIDO";
}

export async function listarLimitesCuadrantesService(
  filtros: Partial<ListarLimitesCuadrantesQuery>,
  opciones: { incluirConteoIncidentes?: boolean } = {}
): Promise<ListarLimitesCuadrantesResponse> {
  const incluirConteo = Boolean(opciones.incluirConteoIncidentes);
  const claveCache = obtenerClaveCacheLimites(filtros.cuadranteId, incluirConteo);
  const redis = getRedisClient();

  if (redis) {
    try {
      if (redis.status === "wait") {
        await redis.connect();
      }
      const cacheado = await redis.get(claveCache);
      if (cacheado) {
        return JSON.parse(cacheado) as ListarLimitesCuadrantesResponse;
      }
    } catch (err) {
      console.warn("[Cache Limites Read Warning]:", err);
    }
  }

  const filas = await listarLimitesCuadrantesRepo(
    { cuadranteId: filtros.cuadranteId },
    { incluirConteoIncidentes: incluirConteo }
  );

  const data: CuadranteLimiteItem[] = filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    direccion: fila.direccion ?? null,
    descripcion: fila.descripcion ?? null,
    color: fila.color || "#1B6F7D",
    textura: normalizarTextura(fila.textura),
    incidentesActivosCount:
      incluirConteo && typeof fila.incidentes_activos_count === "number"
        ? fila.incidentes_activos_count
        : null,
    geometry: parsearGeoJsonSeguro(fila.geometry_geojson),
  }));

  const respuesta: ListarLimitesCuadrantesResponse = {
    message: "Límites de cuadrantes obtenidos exitosamente.",
    data,
    meta: construirMapaCapaMeta(data.length, data.length),
  };

  if (redis) {
    try {
      if (redis.status === "wait") {
        await redis.connect();
      }
      await redis.set(
        claveCache,
        JSON.stringify(respuesta),
        "EX",
        incluirConteo ? 30 : TTL_CACHE_LIMITES_SEGUNDOS
      );
    } catch (err) {
      console.warn("[Cache Limites Write Warning]:", err);
    }
  }

  return respuesta;
}
