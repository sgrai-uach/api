import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  emitirRecursoActualizado,
  emitirSolicitudApoyoActualizada,
  emitirSolicitudApoyoCreada,
} from "@/lib/socket";
import { despacharNotificacionesSocket } from "@/modules/notificaciones/notificacion-operativa.service";
import {
  esActorRestringidoACuadrante,
  resolverCuadranteObligatorio,
  type ActorAlcanceTerritorial,
} from "@/modules/seguridad/alcance-territorial.service";
import { ForbiddenError, NotFoundError } from "@/modules/seguridad/errors";
import { PERMISO_SOLICITUDES_APOYO_GESTIONAR } from "@/modules/seguridad/permisos.constants";
import {
  aprobarSolicitudApoyoRepo,
  cerrarSolicitudApoyoRepo,
  crearSolicitudApoyoRepo,
  listarSolicitudesApoyoRepo,
  obtenerCandidatosSolicitudRepo,
  obtenerCatalogoClaseTipoRepo,
  obtenerSolicitudApoyoPorIdRepo,
  rechazarSolicitudApoyoRepo,
  type ResultadoDevolucionTemporales,
} from "./solicitud-apoyo.repository";
import type {
  AprobarSolicitudApoyoInput,
  CerrarSolicitudApoyoInput,
  CrearSolicitudApoyoInput,
  ListarSolicitudesApoyoQuery,
  RechazarSolicitudApoyoInput,
} from "./solicitud-apoyo.schema";

export function emitirPostDevolucionTemporales(
  resultado: ResultadoDevolucionTemporales
): void {
  try {
    for (const rec of resultado.recursosModificados) {
      emitirRecursoActualizado(rec, resultado.cuadranteIdsAfectados);
    }
    for (const sid of resultado.solicitudesCerradasIds) {
      emitirSolicitudApoyoActualizada(
        { id: sid, evento: "solicitud_apoyo:actualizada", estado: "COMPLETADA" },
        resultado.cuadranteIdsAfectados
      );
    }
    despacharNotificacionesSocket(resultado.notificaciones);
  } catch (err) {
    console.warn("[SolicitudesApoyo] Error emitiendo eventos post-devolución:", err);
  }
}

export async function obtenerCatalogoClaseTipoService() {
  return obtenerCatalogoClaseTipoRepo();
}

export async function listarSolicitudesApoyoService(
  filtros: ListarSolicitudesApoyoQuery,
  actor: ActorAlcanceTerritorial
) {
  const restringido = esActorRestringidoACuadrante(actor);
  const cuadranteRestringidoId = restringido
    ? await resolverCuadranteObligatorio(actor, undefined, {
        ruta: "/api/solicitudes-apoyo",
        metodo: "GET",
      })
    : undefined;

  const { data, total } = await listarSolicitudesApoyoRepo(
    filtros,
    cuadranteRestringidoId
  );

  return {
    data,
    meta: buildPaginationMeta(total, filtros.page, filtros.limit),
  };
}

export async function obtenerSolicitudApoyoDetalleService(
  solicitudId: string,
  actor: ActorAlcanceTerritorial
) {
  const solicitud = await obtenerSolicitudApoyoPorIdRepo(solicitudId);
  if (!solicitud) {
    throw new NotFoundError("Solicitud de apoyo no encontrada.");
  }

  if (esActorRestringidoACuadrante(actor)) {
    const esSolicitante = solicitud.cuadranteSolicitanteId === actor.cuadranteId;
    const esCedente = solicitud.asignaciones.some(
      (a) => a.cuadranteOrigenId === actor.cuadranteId
    );
    if (!esSolicitante && !esCedente) {
      throw new ForbiddenError(
        "No tiene autorización para consultar esta solicitud de apoyo."
      );
    }
  }

  return solicitud;
}

export async function crearSolicitudApoyoService(
  input: CrearSolicitudApoyoInput,
  actor: ActorAlcanceTerritorial
) {
  const cuadranteRestringidoId = esActorRestringidoACuadrante(actor)
    ? await resolverCuadranteObligatorio(actor, undefined, {
        ruta: "/api/solicitudes-apoyo",
        metodo: "POST",
      })
    : undefined;

  const { solicitud, notificaciones } = await crearSolicitudApoyoRepo(
    input,
    actor.id,
    cuadranteRestringidoId
  );

  await registrarAuditoriaSeguridad({
    evento: "SOLICITUD_APOYO_CREADA",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "CREAR",
    entidadTipo: "solicitud_apoyo",
    entidadId: solicitud.id,
    entidadNombre: solicitud.codigo,
    resumen: `Solicitud ${solicitud.codigo} creada por ${solicitud.cuadranteSolicitanteNombre} (${solicitud.cantidadSolicitada} x ${solicitud.tipoRecurso})`,
    usuarioId: actor.id,
    ruta: "/api/solicitudes-apoyo",
    metodo: "POST",
    codigoHttp: 201,
  }).catch(() => {});

  try {
    emitirSolicitudApoyoCreada(solicitud, solicitud.cuadranteSolicitanteId);
    despacharNotificacionesSocket(notificaciones);
  } catch (err) {
    console.warn("[SolicitudesApoyo] Error emitiendo creación:", err);
  }

  return solicitud;
}

export async function obtenerCandidatosSolicitudService(solicitudId: string) {
  return obtenerCandidatosSolicitudRepo(solicitudId);
}

export async function aprobarSolicitudApoyoService(
  solicitudId: string,
  input: AprobarSolicitudApoyoInput,
  actor: ActorAlcanceTerritorial
) {
  const { solicitud, recursosModificados, cuadranteOrigenIds, notificaciones } =
    await aprobarSolicitudApoyoRepo(solicitudId, input, actor.id);

  await registrarAuditoriaSeguridad({
    evento: "SOLICITUD_APOYO_APROBADA",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "solicitud_apoyo",
    entidadId: solicitud.id,
    entidadNombre: solicitud.codigo,
    resumen: `Solicitud ${solicitud.codigo} aprobada con ${recursosModificados.length} asignación(es) temporal(es)`,
    usuarioId: actor.id,
    ruta: `/api/solicitudes-apoyo/${solicitudId}/aprobar`,
    metodo: "POST",
    codigoHttp: 200,
    detalle: { cuadranteOrigenIds, recursosModificados },
  }).catch(() => {});

  try {
    const cuadrantesInvolucrados = [
      solicitud.cuadranteSolicitanteId,
      ...cuadranteOrigenIds,
    ];
    for (const rec of recursosModificados) {
      emitirRecursoActualizado(rec, cuadrantesInvolucrados);
    }
    emitirSolicitudApoyoActualizada(solicitud, cuadrantesInvolucrados);
    despacharNotificacionesSocket(notificaciones);
  } catch (err) {
    console.warn("[SolicitudesApoyo] Error emitiendo aprobación:", err);
  }

  return solicitud;
}

export async function rechazarSolicitudApoyoService(
  solicitudId: string,
  input: RechazarSolicitudApoyoInput,
  actor: ActorAlcanceTerritorial
) {
  const { solicitud, notificaciones } = await rechazarSolicitudApoyoRepo(
    solicitudId,
    input,
    actor.id
  );

  await registrarAuditoriaSeguridad({
    evento: "SOLICITUD_APOYO_RECHAZADA",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "solicitud_apoyo",
    entidadId: solicitud.id,
    entidadNombre: solicitud.codigo,
    resumen: `Solicitud ${solicitud.codigo} rechazada: ${input.motivoRechazo}`,
    usuarioId: actor.id,
    ruta: `/api/solicitudes-apoyo/${solicitudId}/rechazar`,
    metodo: "POST",
    codigoHttp: 200,
  }).catch(() => {});

  try {
    emitirSolicitudApoyoActualizada(solicitud, [solicitud.cuadranteSolicitanteId]);
    despacharNotificacionesSocket(notificaciones);
  } catch (err) {
    console.warn("[SolicitudesApoyo] Error emitiendo rechazo:", err);
  }

  return solicitud;
}

export async function cerrarSolicitudApoyoService(
  solicitudId: string,
  input: CerrarSolicitudApoyoInput,
  actor: ActorAlcanceTerritorial
) {
  const actual = await obtenerSolicitudApoyoPorIdRepo(solicitudId);
  if (!actual) {
    throw new NotFoundError("Solicitud de apoyo no encontrada.");
  }

  const esGestor =
    Boolean(actor.esAdmin) ||
    (actor.permisos ?? []).includes(PERMISO_SOLICITUDES_APOYO_GESTIONAR);

  if (!esGestor) {
    if (esActorRestringidoACuadrante(actor)) {
      if (actual.cuadranteSolicitanteId !== actor.cuadranteId) {
        throw new ForbiddenError(
          "Solo el cuadrante solicitante o un gestor centralizado puede cerrar esta solicitud."
        );
      }
    }
  }

  const { solicitud, resultadoDevolucion } = await cerrarSolicitudApoyoRepo(
    solicitudId,
    input,
    actor.id
  );

  await registrarAuditoriaSeguridad({
    evento: "SOLICITUD_APOYO_CERRADA",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "solicitud_apoyo",
    entidadId: solicitud.id,
    entidadNombre: solicitud.codigo,
    resumen: `Solicitud ${solicitud.codigo} cerrada con estado ${solicitud.estado}`,
    usuarioId: actor.id,
    ruta: `/api/solicitudes-apoyo/${solicitudId}/cerrar`,
    metodo: "POST",
    codigoHttp: 200,
  }).catch(() => {});

  emitirPostDevolucionTemporales(resultadoDevolucion);

  return solicitud;
}
