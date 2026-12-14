import { parsearBbox } from "@/modules/geolocalizacion/mapa.schema";
import { estaDentroDeBbox } from "@/modules/geolocalizacion/mapa.utils";
import { obtenerTodasLasPosicionesActivas } from "@/modules/geolocalizacion/telemetria-cache.service";
import {
  listarPatrullasTerrenoMapaRepo,
  listarCuadrillasTerrenoMapaRepo,
  listarAsistentesSocialesTerrenoMapaRepo,
  type FilaUnidadTerrenoMapa,
} from "./terreno-mapa.repository";
import type {
  ListarRecursosTerrenoMapaQuery,
  RecursosTerrenoMapaResponseDTO,
  RecursoTerrenoMapaFeatureDTO,
} from "./terreno-mapa.schema";

const UMBRAL_UBICACION_RECIENTE_MS = 30 * 60 * 1000;

function esUbicacionReciente(fechaIso: string | null): boolean {
  if (!fechaIso) return false;
  const ms = new Date(fechaIso).getTime();
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms <= UMBRAL_UBICACION_RECIENTE_MS;
}

/**
 * Construye el GeoJSON FeatureCollection (EPSG:4326) de todas las unidades en terreno
 * (patrullas verificadoras, cuadrillas operativas y asistentes sociales) fusionando
 * PostgreSQL y telemetría activa en Redis antes de aplicar el recorte `bbox` (BUG-H19-API-04).
 */
export async function listarRecursosTerrenoMapaService(
  filtros: ListarRecursosTerrenoMapaQuery
): Promise<RecursosTerrenoMapaResponseDTO> {
  const consultPatrullas = !filtros.tipoUnidad || filtros.tipoUnidad === "PATRULLA";
  const consultCuadrillas = !filtros.tipoUnidad || filtros.tipoUnidad === "CUADRILLA";
  const consultAsistentes =
    !filtros.tipoUnidad || filtros.tipoUnidad === "ASISTENTE_SOCIAL";
  const bbox = parsearBbox(filtros.bbox);

  const [patrullas, cuadrillas, asistentes, posicionesRedis] = await Promise.all([
    consultPatrullas ? listarPatrullasTerrenoMapaRepo(filtros) : Promise.resolve([]),
    consultCuadrillas ? listarCuadrillasTerrenoMapaRepo(filtros) : Promise.resolve([]),
    consultAsistentes
      ? listarAsistentesSocialesTerrenoMapaRepo(filtros)
      : Promise.resolve([]),
    obtenerTodasLasPosicionesActivas(
      filtros.tipoUnidad ? { tipoUnidad: filtros.tipoUnidad } : undefined
    ).catch(() => []),
  ]);

  const mapaRedis = new Map(
    posicionesRedis.map((p) => [`${p.tipoUnidad}:${p.unidadId}`, p])
  );

  const filas: FilaUnidadTerrenoMapa[] = [...patrullas, ...cuadrillas, ...asistentes];

  const features: RecursoTerrenoMapaFeatureDTO[] = filas
    .map((fila) => {
      const claveRedis = `${fila.tipo_unidad}:${fila.id}`;
      const claveRedisUsuario =
        fila.tipo_unidad === "ASISTENTE_SOCIAL" && fila.usuario_id
          ? `ASISTENTE_SOCIAL:${fila.usuario_id}`
          : null;
      const vivo =
        mapaRedis.get(claveRedis) ??
        (claveRedisUsuario ? mapaRedis.get(claveRedisUsuario) : undefined);

      let lng = fila.lng !== null && fila.lng !== undefined ? Number(fila.lng) : NaN;
      let lat = fila.lat !== null && fila.lat !== undefined ? Number(fila.lat) : NaN;
      let ultimaActualizacion =
        fila.ultima_actualizacion_ubicacion instanceof Date
          ? fila.ultima_actualizacion_ubicacion.toISOString()
          : fila.ultima_actualizacion_ubicacion ?? null;

      if (vivo) {
        const tsVivo = new Date(vivo.timestamp).getTime();
        const tsDb = ultimaActualizacion ? new Date(ultimaActualizacion).getTime() : 0;
        if (!Number.isNaN(tsVivo) && tsVivo >= tsDb) {
          lng = vivo.lng;
          lat = vivo.lat;
          ultimaActualizacion = vivo.timestamp;
        }
      }

      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        return null;
      }

      if (bbox && !estaDentroDeBbox(lat, lng, bbox)) {
        return null;
      }

      const reciente = esUbicacionReciente(ultimaActualizacion);
      if (filtros.soloUbicacionReciente && !reciente) {
        return null;
      }

      return {
        type: "Feature" as const,
        id: fila.id,
        geometry: {
          type: "Point" as const,
          coordinates: [lng, lat] as [number, number],
        },
        properties: {
          id: fila.id,
          personalId: fila.personal_id ?? null,
          usuarioId: fila.usuario_id ?? null,
          tipoUnidad: fila.tipo_unidad,
          nombre: fila.nombre,
          codigo: fila.codigo ?? null,
          estado: fila.estado,
          delegacionId: fila.delegacion_id ?? null,
          delegacionNombre: fila.delegacion_nombre ?? null,
          misionActivaId: fila.mision_activa_id ?? null,
          ultimaActualizacionUbicacion: ultimaActualizacion,
          ubicacionReciente: reciente,
        },
      };
    })
    .filter((f): f is RecursoTerrenoMapaFeatureDTO => f !== null);

  return {
    type: "FeatureCollection",
    features,
    metadata: {
      total: features.length,
      srid: 4326,
    },
  };
}
