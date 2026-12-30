import { createHash } from "node:crypto";
import { ensureRedisReady, getRedisClient } from "@/lib/redis";
import type {
  GeocodificarDireccionData,
  GeocodificarInversaData,
} from "./geocoding.schema";

export interface Coordenadas {
  latitud: number;
  longitud: number;
}

// Bounding box de la comuna de Valdivia (minLon, maxLat, maxLon, minLat para Nominatim)
const VALDIVIA_VIEWBOX = "-73.46,-39.65,-73.00,-39.96";
const GEOCODING_CACHE_TTL_SECONDS = 86_400; // 24 horas
const MAX_MEMORY_CACHE_ENTRIES = 500;
const NOMINATIM_USER_AGENT = "sgrai-api/0.14.0 (geocodificacion@valdivia.cl)";

// Coordenadas de respaldo por sectores y avenidas representativas de Valdivia
// (solo se usan cuando Nominatim no entrega resultados o falla la red).
const REFERENCIAS_VALDIVIA: Record<string, Coordenadas> = {
  picarte: { latitud: -39.8256, longitud: -73.2321 },
  alemania: { latitud: -39.8175, longitud: -73.2412 },
  teja: { latitud: -39.8089, longitud: -73.2534 },
  niebla: { latitud: -39.8667, longitud: -73.3986 },
  collico: { latitud: -39.8055, longitud: -73.2189 },
  animas: { latitud: -39.7995, longitud: -73.2356 },
  corvi: { latitud: -39.8312, longitud: -73.2285 },
  angachilla: { latitud: -39.8456, longitud: -73.2398 },
  costanera: { latitud: -39.8122, longitud: -73.2485 },
  ercilla: { latitud: -39.8221, longitud: -73.2388 },
  arauco: { latitud: -39.8164, longitud: -73.2443 },
  bueras: { latitud: -39.8198, longitud: -73.2435 },
  francia: { latitud: -39.8335, longitud: -73.2302 },
  centro: { latitud: -39.81422, longitud: -73.24589 },
};

const NOMBRES_SECTORES_VALDIVIA: Record<string, string> = {
  centro: "Sector Centro",
  picarte: "Avenida Ramón Picarte",
  alemania: "Avenida Alemania",
  teja: "Sector Isla Teja",
  niebla: "Sector Niebla",
  collico: "Sector Collico",
  animas: "Sector Las Ánimas",
  corvi: "Sector Corvi",
  angachilla: "Sector Angachilla",
  costanera: "Avenida Costanera Arturo Prat",
  ercilla: "Calle Alonso de Ercilla",
  arauco: "Calle Arauco",
  bueras: "Calle Coronel Bueras",
  francia: "Avenida Francia",
};

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryForwardCache = new Map<string, CacheEntry<GeocodificarDireccionData>>();
const memoryReverseCache = new Map<string, CacheEntry<GeocodificarInversaData>>();

/** Limpia la caché en memoria para aislar pruebas unitarias. */
export function limpiarCacheGeocodingParaTests(): void {
  memoryForwardCache.clear();
  memoryReverseCache.clear();
}

function setMemoryCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  value: T
): void {
  if (cache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, {
    value,
    expiresAt: Date.now() + GEOCODING_CACHE_TTL_SECONDS * 1000,
  });
}

function getMemoryCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string
): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

async function leerCache<T>(
  redisKey: string,
  memoryCache: Map<string, CacheEntry<T>>
): Promise<T | null> {
  const memHit = getMemoryCache(memoryCache, redisKey);
  if (memHit) return memHit;

  try {
    const redisListo = await ensureRedisReady(150);
    const redis = getRedisClient();
    if (redisListo && redis && redis.status === "ready") {
      const raw = await redis.get(redisKey);
      if (raw) {
        const parsed = JSON.parse(raw) as T;
        setMemoryCache(memoryCache, redisKey, parsed);
        return parsed;
      }
    }
  } catch {
    // Degradar silenciosamente a caché en memoria
  }

  return null;
}

async function guardarCache<T>(
  redisKey: string,
  memoryCache: Map<string, CacheEntry<T>>,
  value: T
): Promise<void> {
  setMemoryCache(memoryCache, redisKey, value);
  try {
    const redisListo = await ensureRedisReady(150);
    const redis = getRedisClient();
    if (redisListo && redis && redis.status === "ready") {
      await redis.set(
        redisKey,
        JSON.stringify(value),
        "EX",
        GEOCODING_CACHE_TTL_SECONDS
      );
    }
  } catch {
    // Degradar silenciosamente a caché en memoria
  }
}

/**
 * Normaliza un texto eliminando tildes y espacios sobrantes en minúsculas.
 */
function limpiarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Verifica que las coordenadas caigan dentro de la envolvente comunal de Valdivia.
 */
export function estaEnValdivia(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -40.0 &&
    lat <= -39.6 &&
    lon >= -73.5 &&
    lon <= -72.95
  );
}

function prepararTextoDireccion(direccion: string): string {
  return direccion
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\bavda\.?\b/gi, "Avenida")
    .replace(/\bav\.?\b/gi, "Avenida")
    .replace(/\bpje\.?\b/gi, "Pasaje")
    .replace(/\bpobl\.?\b/gi, "Población");
}

function construirQueryNominatim(textoPreparado: string): string {
  const normalizado = limpiarTexto(textoPreparado);
  if (normalizado.includes("valdivia")) {
    if (normalizado.includes("chile")) {
      return textoPreparado;
    }
    return `${textoPreparado}, Chile`;
  }
  return `${textoPreparado}, Valdivia, Región de Los Ríos, Chile`;
}

function simplificarDireccionReferencia(textoPreparado: string): string {
  return textoPreparado
    .replace(/\([^)]*\)/g, " ")
    .replace(
      /\b(frente\s+a|cerca\s+de|detras\s+de|detrás\s+de|al\s+lado\s+de|esquina\s+con)\b.*$/i,
      ""
    )
    .replace(/[,;\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

interface NominatimSearchItem {
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: {
    road?: string;
    pedestrian?: string;
    house_number?: string;
    suburb?: string;
    neighbourhood?: string;
    city?: string;
  };
}

interface NominatimReverseResponse {
  display_name?: string;
  address?: {
    road?: string;
    pedestrian?: string;
    house_number?: string;
    suburb?: string;
    neighbourhood?: string;
  };
}

function formatearDireccionNominatim(item: NominatimSearchItem): string | null {
  const road = item.address?.road || item.address?.pedestrian || "";
  const houseNumber = item.address?.house_number || "";
  const suburb = item.address?.suburb || item.address?.neighbourhood || "";

  if (road) {
    const base = houseNumber ? `${road} ${houseNumber}` : road;
    if (suburb && !road.toLowerCase().includes(suburb.toLowerCase())) {
      return `${base}, ${suburb}, Valdivia`;
    }
    return `${base}, Valdivia`;
  }

  if (item.display_name) {
    const partes = item.display_name
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (partes.length >= 2) {
      return `${partes[0]}, ${partes[1]}`;
    }
    return partes[0] ?? null;
  }

  return null;
}

async function consultarNominatimSearch(
  query: string
): Promise<{ ok: boolean; resultados: NominatimSearchItem[] }> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(
    query
  )}&limit=3&countrycodes=cl&viewbox=${VALDIVIA_VIEWBOX}&bounded=1`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT,
        "Accept-Language": "es",
      },
    });
    if (!res.ok) {
      return { ok: false, resultados: [] };
    }
    const data = (await res.json()) as NominatimSearchItem[];
    return {
      ok: true,
      resultados: Array.isArray(data) ? data : [],
    };
  } catch {
    return { ok: false, resultados: [] };
  } finally {
    clearTimeout(timeoutId);
  }
}

function seleccionarResultadoValdivia(
  items: NominatimSearchItem[]
): { item: NominatimSearchItem; lat: number; lon: number } | null {
  const validos = items
    .map((item) => {
      const lat = Number.parseFloat(item.lat ?? "");
      const lon = Number.parseFloat(item.lon ?? "");
      return { item, lat, lon };
    })
    .filter(({ lat, lon }) => estaEnValdivia(lat, lon));

  if (validos.length === 0) return null;

  const conNumero = validos.find(({ item }) => Boolean(item.address?.house_number));
  if (conNumero) return conNumero;

  const conCalle = validos.find(({ item }) =>
    Boolean(item.address?.road || item.address?.pedestrian)
  );
  return conCalle ?? validos[0]!;
}

function buscarSectorFallback(
  direccionLimpia: string
): { clave: string; coord: Coordenadas } | null {
  const entradas = Object.entries(REFERENCIAS_VALDIVIA);
  // Priorizar coincidencia de palabra completa antes de substring, evaluando 'centro' al final
  for (const [clave, coord] of entradas) {
    const regex = new RegExp(`\\b${clave}\\b`, "i");
    if (regex.test(direccionLimpia)) {
      return { clave, coord };
    }
  }
  for (const [clave, coord] of entradas) {
    if (direccionLimpia.includes(clave)) {
      return { clave, coord };
    }
  }
  return null;
}

/**
 * Geocodifica una dirección en Valdivia priorizando OpenStreetMap Nominatim
 * y degradando al sector comunal solo cuando Nominatim no encuentra resultados o falla.
 */
export async function geocodificarDireccionDetallada(
  direccion: string
): Promise<GeocodificarDireccionData> {
  const direccionLimpia = limpiarTexto(direccion);
  if (direccionLimpia.length < 3) {
    return {
      latitud: null,
      longitud: null,
      fuente: "sin_coincidencia",
      esAproximada: true,
      direccionResuelta: null,
    };
  }

  const cacheHash = createHash("sha256")
    .update(direccionLimpia)
    .digest("hex")
    .slice(0, 24);
  const cacheKey = `sgrai:geocode:fwd:${cacheHash}`;

  const cached = await leerCache(cacheKey, memoryForwardCache);
  if (cached) return cached;

  const preparada = prepararTextoDireccion(direccion);
  const queryPrincipal = construirQueryNominatim(preparada);

  let consulta = await consultarNominatimSearch(queryPrincipal);
  let elegido = seleccionarResultadoValdivia(consulta.resultados);

  if (consulta.ok && !elegido) {
    const simplificada = simplificarDireccionReferencia(preparada);
    if (simplificada.length >= 3 && simplificada !== preparada) {
      const consultaSimplificada = await consultarNominatimSearch(
        construirQueryNominatim(simplificada)
      );
      if (consultaSimplificada.ok) {
        consulta = consultaSimplificada;
        elegido = seleccionarResultadoValdivia(consultaSimplificada.resultados);
      }
    }
  }

  if (elegido) {
    const resultado: GeocodificarDireccionData = {
      latitud: Number(elegido.lat.toFixed(6)),
      longitud: Number(elegido.lon.toFixed(6)),
      fuente: "nominatim",
      esAproximada: !Boolean(elegido.item.address?.house_number),
      direccionResuelta: formatearDireccionNominatim(elegido.item),
    };
    await guardarCache(cacheKey, memoryForwardCache, resultado);
    return resultado;
  }

  // Fallback por sector comunal solo si Nominatim falló o no entregó resultados en Valdivia
  const sector = buscarSectorFallback(direccionLimpia);
  if (sector) {
    const resultadoSector: GeocodificarDireccionData = {
      latitud: sector.coord.latitud,
      longitud: sector.coord.longitud,
      fuente: "sector",
      esAproximada: true,
      direccionResuelta: `${NOMBRES_SECTORES_VALDIVIA[sector.clave] ?? "Valdivia"}, Valdivia`,
    };
    if (consulta.ok) {
      await guardarCache(cacheKey, memoryForwardCache, resultadoSector);
    }
    return resultadoSector;
  }

  const sinCoincidencia: GeocodificarDireccionData = {
    latitud: null,
    longitud: null,
    fuente: "sin_coincidencia",
    esAproximada: true,
    direccionResuelta: null,
  };
  if (consulta.ok) {
    await guardarCache(cacheKey, memoryForwardCache, sinCoincidencia);
  }
  return sinCoincidencia;
}

/**
 * Geocodifica una dirección textual a coordenadas geográficas (latitud, longitud)
 * garantizando siempre un punto de respaldo dentro de Valdivia para persistencia en BD.
 */
export async function geocodificarDireccion(
  direccion: string
): Promise<Coordenadas> {
  const detallada = await geocodificarDireccionDetallada(direccion);
  if (detallada.latitud !== null && detallada.longitud !== null) {
    return {
      latitud: detallada.latitud,
      longitud: detallada.longitud,
    };
  }
  return REFERENCIAS_VALDIVIA.centro!;
}

/**
 * Resuelve coordenadas WGS84 a una dirección legible en Valdivia mediante Nominatim reverse,
 * usando el sector comunal más cercano como respaldo ante fallo de red.
 */
export async function geocodificarCoordenadasInversa(
  latitud: number,
  longitud: number
): Promise<GeocodificarInversaData> {
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud)) {
    return { direccion: null, fuente: "sector" };
  }

  const cacheKey = `sgrai:geocode:rev:${latitud.toFixed(5)},${longitud.toFixed(5)}`;
  const cached = await leerCache(cacheKey, memoryReverseCache);
  if (cached) return cached;

  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
    latitud
  )}&lon=${encodeURIComponent(longitud)}&zoom=18&addressdetails=1`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT,
        "Accept-Language": "es",
      },
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = (await res.json()) as NominatimReverseResponse;
      if (data.address) {
        const calle = data.address.road || data.address.pedestrian || "";
        const numero = data.address.house_number || "";
        const sector = data.address.suburb || data.address.neighbourhood || "";

        if (calle) {
          const partes: string[] = [numero ? `${calle} ${numero}` : calle];
          if (sector && !calle.toLowerCase().includes(sector.toLowerCase())) {
            partes.push(sector);
          }
          const resultado: GeocodificarInversaData = {
            direccion: partes.join(", "),
            fuente: "nominatim",
          };
          await guardarCache(cacheKey, memoryReverseCache, resultado);
          return resultado;
        }
      }

      if (data.display_name) {
        const partes = data.display_name
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);
        if (partes.length > 0) {
          const direccion =
            partes.length >= 2 ? `${partes[0]}, ${partes[1]}` : partes[0]!;
          const resultado: GeocodificarInversaData = {
            direccion,
            fuente: "nominatim",
          };
          await guardarCache(cacheKey, memoryReverseCache, resultado);
          return resultado;
        }
      }
    }
  } catch {
    clearTimeout(timeoutId);
  }

  let menorDistancia = Infinity;
  let sectorCercano = "centro";

  for (const [clave, coord] of Object.entries(REFERENCIAS_VALDIVIA)) {
    const dist = Math.hypot(coord.latitud - latitud, coord.longitud - longitud);
    if (dist < menorDistancia) {
      menorDistancia = dist;
      sectorCercano = clave;
    }
  }

  const nombreSector = NOMBRES_SECTORES_VALDIVIA[sectorCercano] || "Valdivia";
  return {
    direccion: `${nombreSector}, Valdivia`,
    fuente: "sector",
  };
}
