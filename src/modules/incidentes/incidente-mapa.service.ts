import {
  aIsoString,
  construirMapaCapaMeta,
  mapearDelegacionMapa,
} from "@/modules/geolocalizacion/mapa.utils";
import { listarIncidentesMapaRepo } from "./incidente-mapa.repository";
import type {
  EstadoIncidenteActivoMapa,
  IncidenteMapaItem,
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

  if (normalizado === "VERIFICANDO") return "VERIFICANDO";
  if (normalizado === "EN_ATENCION") return "EN_ATENCION";
  return "REPORTADO";
}

export async function listarIncidentesMapaService(
  filtros: ListarIncidentesMapaQuery
): Promise<ListarIncidentesMapaResponse> {
  const { filas, total } = await listarIncidentesMapaRepo(filtros);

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
    delegacion: mapearDelegacionMapa(
      fila.delegacion_id,
      fila.delegacion_codigo,
      fila.delegacion_nombre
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
