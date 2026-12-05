import { listarIncidentesMapaRepo } from "./incidente-mapa.repository";
import type {
  ListarIncidentesMapaQuery,
  IncidentesMapaResponseDTO,
  IncidenteMapaFeatureDTO,
} from "./incidente-mapa.schema";

/**
 * Construye el GeoJSON FeatureCollection (EPSG:4326) de incidentes activos
 * para el mapa interactivo del Centro de Incidentes.
 */
export async function listarIncidentesMapaService(
  filtros: ListarIncidentesMapaQuery
): Promise<IncidentesMapaResponseDTO> {
  const filas = await listarIncidentesMapaRepo(filtros);

  const features: IncidenteMapaFeatureDTO[] = filas
    .map((fila) => {
      const lng = Number(fila.lng);
      const lat = Number(fila.lat);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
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
          folio: fila.folio ?? null,
          codigo: fila.codigo,
          tipoAfectacion: fila.tipo_afectacion,
          prioridad: fila.prioridad,
          estado: fila.estado,
          direccionTexto: fila.direccion_texto,
          requiereAsistenciaSocial: Boolean(fila.requiere_asistencia_social),
          delegacionId: fila.delegacion_id ?? null,
          delegacionNombre: fila.delegacion_nombre ?? null,
          misionActivaId: fila.mision_activa_id ?? null,
          creadoEn:
            fila.creado_en instanceof Date
              ? fila.creado_en.toISOString()
              : String(fila.creado_en),
        },
      };
    })
    .filter((f): f is IncidenteMapaFeatureDTO => f !== null);

  return {
    type: "FeatureCollection",
    features,
    metadata: {
      total: features.length,
      srid: 4326,
    },
  };
}
