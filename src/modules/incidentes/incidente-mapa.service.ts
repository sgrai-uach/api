import {
  aIsoString,
  construirMapaCapaMeta,
  mapearCuadranteMapa,
} from "@/modules/geolocalizacion/mapa.utils";
import { listarIncidentesMapaRepo } from "./incidente-mapa.repository";
import type {
  EstadoIncidenteActivoMapa,
  IncidenteMapaItem,
  IncidentesMapaGeoJsonResponse,
  ListarIncidentesMapaQuery,
  ListarIncidentesMapaResponse,
} from "./incidente-mapa.schema";

/**
 * Normaliza variantes históricas de `incidente.estado` (ej. 'En Atención')
 * al formato canónico en mayúsculas.
 */
export function normalizarEstadoIncidenteActivo(
  estado: string
): EstadoIncidenteActivoMapa {
  const normalizado = estado
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");

  if (normalizado === "DERIVADO_CUADRANTE") return "DERIVADO_CUADRANTE";
  if (normalizado === "VERIFICANDO") return "VERIFICANDO";
  if (normalizado === "EN_ATENCION") return "EN_ATENCION";
  return "REPORTADO";
}

export async function listarIncidentesMapaService(
  filtros: Omit<ListarIncidentesMapaQuery, "formato"> & { formato: "geojson" },
  opciones?: { excluirReportados?: boolean }
): Promise<IncidentesMapaGeoJsonResponse>;
export async function listarIncidentesMapaService(
  filtros: Omit<ListarIncidentesMapaQuery, "formato"> & { formato?: "estandar" },
  opciones?: { excluirReportados?: boolean }
): Promise<ListarIncidentesMapaResponse>;
export async function listarIncidentesMapaService(
  filtros: ListarIncidentesMapaQuery,
  opciones?: { excluirReportados?: boolean }
): Promise<ListarIncidentesMapaResponse | IncidentesMapaGeoJsonResponse>;
export async function listarIncidentesMapaService(
  filtros: ListarIncidentesMapaQuery,
  opciones?: { excluirReportados?: boolean }
): Promise<ListarIncidentesMapaResponse | IncidentesMapaGeoJsonResponse> {
  const { filas, total } = await listarIncidentesMapaRepo(filtros, undefined, opciones);

  if (filtros.formato === "geojson") {
    const features = filas
      .map((fila) => {
        const lng = Number(fila.longitud);
        const lat = Number(fila.latitud);
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;

        return {
          type: "Feature" as const,
          id: fila.id,
          geometry: {
            type: "Point" as const,
            coordinates: [lng, lat] as [number, number],
          },
          properties: {
            id: fila.id,
            folio: fila.folio ?? null,
            codigo: fila.codigo,
            tipoAfectacion: fila.tipo_afectacion,
            prioridad: fila.prioridad,
            estado: normalizarEstadoIncidenteActivo(fila.estado),
            direccionTexto: fila.direccion_texto,
            requiereAsistenciaSocial: Boolean(fila.requiere_asistencia_social),
            cuadranteId: fila.cuadrante_id ?? null,
            cuadranteNombre: fila.cuadrante_nombre ?? null,
            misionActivaId: fila.mision_id ?? null,
            creadoEn: aIsoString(fila.creado_en),
          },
        };
      })
      .filter((f): f is NonNullable<typeof f> => f !== null);

    return {
      type: "FeatureCollection",
      features,
      metadata: {
        total,
        srid: 4326,
      },
    };
  }

  const data: IncidenteMapaItem[] = filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    folio: fila.folio,
    tipoIncidenteNombre: fila.tipo_incidente_nombre ?? null,
    tipoAfectacion: fila.tipo_afectacion,
    descripcion: fila.descripcion ?? null,
    direccion: fila.direccion_texto,
    latitud: Number(fila.latitud),
    longitud: Number(fila.longitud),
    estado: normalizarEstadoIncidenteActivo(fila.estado),
    prioridad: fila.prioridad as IncidenteMapaItem["prioridad"],
    requiereAsistenciaSocial: Boolean(fila.requiere_asistencia_social),
    cuadrante: mapearCuadranteMapa(
      fila.cuadrante_id,
      fila.cuadrante_codigo,
      fila.cuadrante_nombre
    ),
    misionActiva: fila.mision_id
      ? {
          id: fila.mision_id,
          codigo: fila.mision_codigo ?? "",
          tipoMision: fila.mision_tipo ?? "",
          estado: fila.mision_estado ?? "",
        }
      : null,
    creadoEn: aIsoString(fila.creado_en),
    actualizadoEn: aIsoString(fila.actualizado_en),
  }));

  return {
    message: "Capa de incidentes activos obtenida exitosamente.",
    data,
    meta: construirMapaCapaMeta(total, data.length),
  };
}
