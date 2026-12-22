import {
  aIsoString,
  aIsoStringNullable,
  construirMapaCapaMeta,
  mapearCuadranteMapa,
} from "@/modules/geolocalizacion/mapa.utils";
import { listarPuntosCriticosMapaRepo } from "./punto-critico-mapa.repository";
import type {
  ListarPuntosCriticosMapaQuery,
  ListarPuntosCriticosMapaResponse,
  PuntoCriticoMapaItem,
} from "./punto-critico-mapa.schema";

export async function listarPuntosCriticosMapaService(
  filtros: ListarPuntosCriticosMapaQuery
): Promise<ListarPuntosCriticosMapaResponse> {
  const { filas, total } = await listarPuntosCriticosMapaRepo(filtros);

  const data: PuntoCriticoMapaItem[] = filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    descripcion: fila.descripcion ?? null,
    tipoRiesgo: fila.tipo_riesgo ?? null,
    prioridad: fila.prioridad || "MEDIA",
    latitud: Number(fila.latitud),
    longitud: Number(fila.longitud),
    cuadrante: mapearCuadranteMapa(
      fila.cuadrante_id,
      fila.cuadrante_codigo,
      fila.cuadrante_nombre
    ),
    misionesPreventivasActivas: Number(fila.misiones_preventivas_activas ?? 0),
    creadoEn: aIsoString(fila.creado_en),
    actualizadoEn: aIsoStringNullable(fila.actualizado_en),
  }));

  return {
    message: "Capa de puntos críticos activos obtenida exitosamente.",
    data,
    meta: construirMapaCapaMeta(total, data.length),
  };
}
