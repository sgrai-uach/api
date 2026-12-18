import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import {
  listarMisionesPaginadoRepo,
  type OpcionesListadoMisiones,
} from "./mision-listado.repository";
import type {
  ListarMisionesQuery,
  ListarMisionesResponse,
  MisionItem,
} from "./mision-listado.schema";

export async function listarMisionesService(
  filtros: ListarMisionesQuery,
  opciones?: OpcionesListadoMisiones
): Promise<ListarMisionesResponse> {
  const { filas, total } = opciones
    ? await listarMisionesPaginadoRepo(filtros, undefined, opciones)
    : await listarMisionesPaginadoRepo(filtros);
  const meta = buildPaginationMeta(total, filtros.page, filtros.limit);

  const data: MisionItem[] = filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    titulo:
      fila.tipo_mision === "VERIFICACION" &&
      fila.incidente_tipo_afectacion &&
      fila.incidente_codigo
        ? `Verificación: ${fila.incidente_tipo_afectacion} - ${fila.incidente_codigo}`
        : fila.titulo,
    descripcion: fila.descripcion,
    tipoMision: fila.tipo_mision as MisionItem["tipoMision"],
    estado: fila.estado as MisionItem["estado"],
    prioridad: fila.prioridad as MisionItem["prioridad"],
    justificacionRechazo: fila.justificacion_rechazo,
    ...(fila.trazabilidad_notificacion
      ? {
          trazabilidadNotificacion:
            fila.trazabilidad_notificacion as MisionItem["trazabilidadNotificacion"],
        }
      : {}),
    incidenteId: fila.incidente_id,
    incidenteCodigo: fila.incidente_codigo,
    incidenteTipoAfectacion: fila.incidente_tipo_afectacion ?? null,
    prevencionId: fila.prevencion_id ?? null,
    prevencionCodigo: fila.prevencion_codigo ?? null,
    prevencionNombre: fila.prevencion_nombre ?? null,
    eventoPrevencionId: fila.evento_prevencion_id ?? null,
    eventoPrevencionCodigo: fila.evento_prevencion_codigo ?? null,
    eventoPrevencionNombre: fila.evento_prevencion_nombre ?? null,
    recuperacionId: fila.recuperacion_id ?? null,
    recuperacionCodigo: fila.recuperacion_codigo ?? null,
    recuperacionNombre: fila.recuperacion_nombre ?? null,
    eventoAtpId: fila.evento_atp_id ?? null,
    eventoAtpCodigo: fila.evento_atp_codigo ?? null,
    eventoAtpNombre: fila.evento_atp_nombre ?? null,
    cuadrillaId: fila.cuadrilla_id,
    cuadrillaNombre: fila.cuadrilla_nombre,
    patrullaId: fila.patrulla_id,
    patrullaNombre: fila.patrulla_nombre,
    delegacionId: fila.delegacion_id,
    delegacionNombre: fila.delegacion_nombre,
    fechaInicio: fila.fecha_inicio
      ? new Date(fila.fecha_inicio).toISOString()
      : null,
    fechaCierre: fila.fecha_cierre
      ? new Date(fila.fecha_cierre).toISOString()
      : null,
    evaluadorId: fila.evaluador_id ?? null,
    evaluadorNombre: fila.evaluador_nombre ?? null,
    creadoEn:
      typeof fila.creado_en === "string"
        ? fila.creado_en
        : new Date(fila.creado_en).toISOString(),
    actualizadoEn:
      typeof fila.actualizado_en === "string"
        ? fila.actualizado_en
        : new Date(fila.actualizado_en).toISOString(),
  }));

  return {
    message: "Listado de misiones obtenido exitosamente",
    data,
    meta,
  };
}
