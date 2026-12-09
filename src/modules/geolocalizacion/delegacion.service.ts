import { getRedisClient } from "@/lib/redis";
import {
  REDIS_CACHE_LIMITES_KEY,
  REDIS_CACHE_LIMITES_PREFIJO,
} from "./delegacion-limites.importer";
import { listarLimitesDelegacionesRepo } from "./delegacion.repository";
import {
  type DelegacionLimiteItem,
  type GeoJsonLimitesGeometry,
  type ListarLimitesDelegacionesQuery,
  type ListarLimitesDelegacionesResponse,
} from "./delegacion.schema";
import { construirMapaCapaMeta } from "./mapa.utils";

export const TTL_CACHE_LIMITES_SEGUNDOS = 3600;

function obtenerClaveCacheLimites(delegacionId?: string): string {
  return delegacionId
    ? `${REDIS_CACHE_LIMITES_PREFIJO}${delegacionId}`
    : REDIS_CACHE_LIMITES_KEY;
}

function parsearGeoJsonSeguro(raw: string | null): GeoJsonLimitesGeometry | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GeoJsonLimitesGeometry;
  } catch {
    return null;
  }
}

export async function listarLimitesDelegacionesService(
  filtros: ListarLimitesDelegacionesQuery
): Promise<ListarLimitesDelegacionesResponse> {
  const claveCache = obtenerClaveCacheLimites(filtros.delegacionId);
  const redis = getRedisClient();

  if (redis) {
    try {
      if (redis.status === "wait") {
        await redis.connect();
      }
      const cacheado = await redis.get(claveCache);
      if (cacheado) {
        return JSON.parse(cacheado) as ListarLimitesDelegacionesResponse;
      }
    } catch (err) {
      console.warn("[Cache Limites Read Warning]:", err);
    }
  }

  const filas = await listarLimitesDelegacionesRepo(filtros);

  const data: DelegacionLimiteItem[] = filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    direccion: fila.direccion ?? null,
    descripcion: fila.descripcion ?? null,
    geometry: parsearGeoJsonSeguro(fila.geometry_geojson),
  }));

  const respuesta: ListarLimitesDelegacionesResponse = {
    message: "Límites de delegaciones municipales obtenidos exitosamente.",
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
        TTL_CACHE_LIMITES_SEGUNDOS
      );
    } catch (err) {
      console.warn("[Cache Limites Write Warning]:", err);
    }
  }

  return respuesta;
}
