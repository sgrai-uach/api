import {
  aIsoString,
  construirMapaCapaMeta,
  mapearDelegacionMapa,
} from "@/modules/geolocalizacion/mapa.utils";
import { listarRecursosMapaRepo } from "./recurso-mapa.repository";
import type {
  ListarRecursosMapaQuery,
  ListarRecursosMapaResponse,
  RecursoMapaItem,
} from "./recurso-mapa.schema";

export async function listarRecursosMapaService(
  filtros: ListarRecursosMapaQuery
): Promise<ListarRecursosMapaResponse> {
  const { filas, total } = await listarRecursosMapaRepo(filtros);

  const data: RecursoMapaItem[] = filas.map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    esIndividual: Boolean(fila.es_individual),
    estado: fila.estado,
    descripcion: fila.descripcion ?? null,
    detalles: (fila.detalles ?? {}) as Record<string, unknown>,
    latitud: Number(fila.latitud),
    longitud: Number(fila.longitud),
    delegacion: mapearDelegacionMapa(
      fila.delegacion_id,
      fila.delegacion_codigo,
      fila.delegacion_nombre
    ),
    actualizadoEn: aIsoString(fila.actualizado_en),
  }));

  return {
    message: "Capa de recursos individuales obtenida exitosamente.",
    data,
    meta: construirMapaCapaMeta(total, data.length),
  };
}
