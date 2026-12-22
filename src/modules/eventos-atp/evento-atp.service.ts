import { seguridadService } from "@/modules/seguridad/service";
import {
  PERMISO_CREAR_EVENTO_ATP,
  PERMISO_EDITAR_EVENTO_ATP,
  PERMISO_ELIMINAR_EVENTO_ATP,
  PERMISO_LEER_EVENTO_ATP,
  PERMISO_VINCULAR_EVENTO_ATP,
} from "@/modules/seguridad/permisos.constants";
import { NotFoundError } from "@/modules/seguridad/errors";
import {
  emitirEventoAtpActualizado,
  emitirEventoAtpCreado,
  emitirEventoAtpEliminado,
} from "@/lib/socket";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import {
  ActualizarEventoAtpInputSchema,
  CrearEventoAtpInputSchema,
  ListarEventosAtpQuerySchema,
  type ActualizarEventoAtpInput,
  type CrearEventoAtpInput,
  type EliminarEventoAtpResponse,
  type EventoAtpDetalle,
  type EventoAtpEliminadoPayload,
  type EventoAtpResponse,
  type EventoAtpResumen,
  type EventoAtpResumenEntidades,
  type ListarEventosAtpQuery,
  type ListarEventosAtpResponse,
} from "./evento-atp.schema";
import {
  actualizarEventoAtpRepo,
  contarEntidadesEventoAtp,
  contarVinculosPorEventoAtp,
  eliminarEventoAtpLogicoRepo,
  insertarEventoAtpConCuadrantes,
  listarEventosAtpPaginadosRepo,
  obtenerEventoAtpPorId,
  obtenerVinculosEventoAtp,
  type DatosActualizarEventoAtpRepo,
  type DatosCrearEventoAtpRepo,
  type FilaEventoAtp,
  type FilaCuadranteEventoAtp,
} from "./evento-atp.repository";

/**
 * Mensaje institucional de denegación de acceso al módulo de Eventos ATP.
 */
export const MENSAJE_ACCESO_DENEGADO_EVENTO_ATP =
  "Acceso denegado. Se requiere el perfil de Administrador o el permiso eventos_atp:crear.";

function aISO(fecha: Date | string): string {
  return fecha instanceof Date
    ? fecha.toISOString()
    : new Date(fecha).toISOString();
}

/**
 * Mapea una fila de base de datos al contrato canónico de respuesta.
 */
export function mapearEventoAtp(
  fila: FilaEventoAtp,
  cuadrantes: FilaCuadranteEventoAtp[]
): EventoAtpResponse {
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    tipoAmenaza: fila.tipo_amenaza,
    nivelAlerta: fila.nivel_alerta,
    fechaInicio: aISO(fila.fecha_inicio),
    fechaTermino: aISO(fila.fecha_termino),
    estado: fila.estado,
    cuadrantes: cuadrantes.map((cuadrante) => ({
      id: cuadrante.id,
      codigo: cuadrante.codigo,
      nombre: cuadrante.nombre,
    })),
    creadoPorId: fila.creado_por_id ?? null,
    creadoEn: aISO(fila.creado_en),
    actualizadoEn: aISO(fila.actualizado_en),
  };
}

/**
 * Crea un Evento de Alerta Temprana Preventiva (H61).
 *
 * Reglas de negocio:
 * - Requiere rol Administrador o el permiso explícito eventos_atp:crear.
 * - Valida estrictamente fechas, campos obligatorios y cuadrantes.
 * - Persiste el evento y su tabla puente en una sola transacción.
 * - Emite evento_atp:creado a las salas operativas y administrativas.
 */
export async function crearEventoAtpService(
  input: CrearEventoAtpInput,
  usuarioId?: string | null
): Promise<EventoAtpResponse> {
  // 1. Control de acceso RBAC
  const usuario = await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_CREAR_EVENTO_ATP],
    MENSAJE_ACCESO_DENEGADO_EVENTO_ATP
  );

  // 2. Validación estricta del contrato de entrada
  const datosValidados = CrearEventoAtpInputSchema.parse(input);

  const codigoManual = datosValidados.codigo?.trim().toUpperCase();

  // 3. Normalizar las cuadrantes seleccionadas (sin duplicados)
  const cuadranteIds = Array.from(new Set(datosValidados.cuadranteIds ?? []));

  // 4. Preparar payload de persistencia transaccional.
  //    La unicidad del código y la existencia de las cuadrantes activas se
  //    validan dentro de la misma transacción en el repositorio, evitando
  //    condiciones de carrera (TOCTOU) entre la verificación y el INSERT.
  const datosParaInsertar: DatosCrearEventoAtpRepo = {
    codigo: codigoManual,
    nombre: datosValidados.nombre,
    descripcion: datosValidados.descripcion,
    tipoAmenaza: datosValidados.tipoAmenaza,
    nivelAlerta: datosValidados.nivelAlerta,
    fechaInicio: new Date(datosValidados.fechaInicio),
    fechaTermino: new Date(datosValidados.fechaTermino),
    cuadranteIds,
    creadoPorId: usuario.id,
  };

  const { evento, cuadrantes } =
    await insertarEventoAtpConCuadrantes(datosParaInsertar);

  const respuesta = mapearEventoAtp(evento, cuadrantes);

  // 5. Notificar en tiempo real a las salas operativas y administrativas
  emitirEventoAtpCreado(respuesta);

  await registrarAuditoriaSeguridad({
    evento: "EVENTO_ATP_CREADO",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "CREAR",
    entidadTipo: "evento_atp",
    entidadId: respuesta.id,
    entidadNombre: `${respuesta.codigo} - ${respuesta.nombre}`,
    resumen: `Evento ATP '${respuesta.codigo}' (${respuesta.nombre}) creado`,
    usuarioId: usuario.id,
    ruta: "/api/eventos-atp",
    metodo: "POST",
    codigoHttp: 201,
    detalle: {
      id: respuesta.id,
      codigo: respuesta.codigo,
      nombre: respuesta.nombre,
      nivelAlerta: respuesta.nivelAlerta,
    },
  });

  return respuesta;
}

/* ==========================================================================
   H60 - Listado y detalle de Eventos ATP
   ========================================================================== */

/**
 * Permisos de lectura del módulo Eventos ATP (H60 / H62).
 *
 * H62 separa la lectura del catálogo (`eventos_atp:leer`) de la vinculación
 * (`eventos_atp:vincular`). El detalle mantiene compatibilidad con H60 para
 * los selectores y paneles de vinculación. El rol Administrador pasa
 * automáticamente.
 */
const PERMISOS_CONSULTA_EVENTO_ATP = [PERMISO_LEER_EVENTO_ATP];

const PERMISOS_DETALLE_EVENTO_ATP = [
  PERMISO_LEER_EVENTO_ATP,
  PERMISO_VINCULAR_EVENTO_ATP,
  PERMISO_EDITAR_EVENTO_ATP,
];

const MENSAJE_ACCESO_DENEGADO_CONSULTA_ATP =
  "Acceso denegado. Se requiere el permiso 'eventos_atp:leer' o el rol Administrador para consultar Eventos ATP.";

const MENSAJE_ACCESO_DENEGADO_DETALLE_ATP =
  "Acceso denegado. Se requiere el permiso 'eventos_atp:leer', 'eventos_atp:vincular', 'eventos_atp:editar' o el rol Administrador para consultar el detalle del Evento ATP.";

/**
 * Lista Eventos ATP con filtros y paginación.
 * El conteo de entidades vinculadas se obtiene con una consulta agrupada,
 * evitando el patrón N+1.
 */
export async function listarEventosAtpService(
  query: ListarEventosAtpQuery,
  usuarioId: string
): Promise<ListarEventosAtpResponse> {
  await seguridadService.validarAccesoRoles(
    usuarioId,
    PERMISOS_CONSULTA_EVENTO_ATP,
    MENSAJE_ACCESO_DENEGADO_CONSULTA_ATP
  );

  const filtros = ListarEventosAtpQuerySchema.parse(query);
  const { page, limit, ...filtrosRepo } = filtros;

  const { eventos, cuadrantes, total } = await listarEventosAtpPaginadosRepo(
    filtrosRepo,
    { page, limit }
  );

  const conteos = await contarVinculosPorEventoAtp(
    eventos.map((evento) => evento.id)
  );

  const data: EventoAtpResumen[] = eventos.map((evento) => ({
    ...mapearEventoAtp(evento, cuadrantes.get(evento.id) ?? []),
    totalVinculados: conteos.get(evento.id) ?? 0,
  }));

  const meta = buildPaginationMeta(total, page, limit);

  return {
    message: "Listado de Eventos ATP obtenido exitosamente.",
    data,
    meta,
    total: meta.total,
    totalPages: meta.totalPages,
  };
}

/**
 * Obtiene el detalle de un Evento ATP con sus entidades vinculadas.
 */
export async function obtenerEventoAtpDetalleService(
  id: string,
  usuarioId: string
): Promise<EventoAtpDetalle> {
  await seguridadService.validarAccesoRoles(
    usuarioId,
    PERMISOS_DETALLE_EVENTO_ATP,
    MENSAJE_ACCESO_DENEGADO_DETALLE_ATP
  );

  const registro = await obtenerEventoAtpPorId(id);

  if (!registro) {
    throw new NotFoundError(`El Evento ATP '${id}' no existe en el sistema.`);
  }

  const vinculos = await obtenerVinculosEventoAtp(id);
  const totalVinculados =
    vinculos.incidentes.length +
    vinculos.eventosPrevencion.length +
    vinculos.recuperaciones.length +
    vinculos.eventosAsistenciaSocial.length;

  return {
    ...mapearEventoAtp(registro.evento, registro.cuadrantes),
    vinculos,
    totalVinculados,
  };
}

/**
 * Obtiene el resumen técnico de un Evento ATP para el drawer lateral de H62.
 *
 * Devuelve los datos del evento y los contadores agregados por tipo de entidad
 * sin cargar las entidades completas. La consulta de contadores es fija y no
 * incurre en N+1.
 */
export async function obtenerResumenEventoAtpService(
  id: string,
  usuarioId: string
): Promise<EventoAtpResumenEntidades> {
  await seguridadService.validarAccesoRoles(
    usuarioId,
    PERMISOS_CONSULTA_EVENTO_ATP,
    MENSAJE_ACCESO_DENEGADO_CONSULTA_ATP
  );

  const registro = await obtenerEventoAtpPorId(id);

  if (!registro) {
    throw new NotFoundError(`El Evento ATP '${id}' no existe en el sistema.`);
  }

  const contadores = await contarEntidadesEventoAtp(id);

  return {
    ...mapearEventoAtp(registro.evento, registro.cuadrantes),
    contadores,
  };
}

/* ==========================================================================
   H64 - Edición y cierre de Eventos ATP
   ========================================================================== */

export const MENSAJE_ACCESO_DENEGADO_EDITAR_EVENTO_ATP =
  "Acceso denegado. Se requiere el permiso 'eventos_atp:editar' o el rol Administrador para editar Eventos ATP.";

/**
 * Edita un Evento ATP activo y permite decretar su cierre oficial (H64).
 *
 * Reglas:
 * - Requiere el permiso explícito `eventos_atp:editar` (o rol Administrador).
 * - La actualización y la sincronización de cuadrantes son transaccionales.
 * - Solo se permite la transición ACTIVO -> FINALIZADO; los eventos cerrados
 *   quedan en solo lectura.
 * - Cada edición registra `actualizado_en` y `actualizado_por_id`.
 * - Emite `evento_atp:actualizado` a las salas administrativas y operativas
 *   después del commit, sin revertir la edición si el socket falla.
 */
export async function actualizarEventoAtpService(
  id: string,
  input: ActualizarEventoAtpInput,
  usuarioId: string
): Promise<EventoAtpResponse> {
  const usuario = await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_EDITAR_EVENTO_ATP],
    MENSAJE_ACCESO_DENEGADO_EDITAR_EVENTO_ATP
  );

  const datosValidados = ActualizarEventoAtpInputSchema.parse(input);

  const datosParaActualizar: DatosActualizarEventoAtpRepo = {
    nombre: datosValidados.nombre,
    descripcion: datosValidados.descripcion,
    tipoAmenaza: datosValidados.tipoAmenaza,
    nivelAlerta: datosValidados.nivelAlerta,
    fechaInicio: datosValidados.fechaInicio
      ? new Date(datosValidados.fechaInicio)
      : undefined,
    fechaTermino: datosValidados.fechaTermino
      ? new Date(datosValidados.fechaTermino)
      : undefined,
    cuadranteIds: datosValidados.cuadranteIds
      ? Array.from(new Set(datosValidados.cuadranteIds))
      : undefined,
    estado: datosValidados.estado,
  };

  const { evento, cuadrantes } = await actualizarEventoAtpRepo(
    id,
    datosParaActualizar,
    usuario.id
  );

  const respuesta = mapearEventoAtp(evento, cuadrantes);

  try {
    emitirEventoAtpActualizado(respuesta);
  } catch (error) {
    console.error(
      "Error al emitir evento_atp:actualizado tras la edición:",
      error
    );
  }

  await registrarAuditoriaSeguridad({
    evento: "EVENTO_ATP_ACTUALIZADO",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "evento_atp",
    entidadId: respuesta.id,
    entidadNombre: `${respuesta.codigo} - ${respuesta.nombre}`,
    resumen: `Evento ATP '${respuesta.codigo}' (${respuesta.nombre}) actualizado`,
    usuarioId: usuario.id,
    ruta: `/api/eventos-atp/${id}`,
    metodo: "PATCH",
    codigoHttp: 200,
    detalle: {
      id: respuesta.id,
      codigo: respuesta.codigo,
      nombre: respuesta.nombre,
      estado: respuesta.estado,
      nivelAlerta: respuesta.nivelAlerta,
    },
  });

  return respuesta;
}

/**
 * Mensaje institucional de denegación de acceso a la baja lógica.
 */
export const MENSAJE_ACCESO_DENEGADO_ELIMINAR_EVENTO_ATP =
  "Acceso denegado. Se requiere el perfil de Administrador o el permiso eventos_atp:eliminar.";

/**
 * Aplica la baja lógica de un Evento ATP (H63).
 *
 * Reglas:
 * - Requiere rol Administrador o el permiso explícito `eventos_atp:eliminar`.
 * - La validación de operaciones activas y la actualización se ejecutan en
 *   una única transacción con bloqueo FOR UPDATE sobre `evento_atp`.
 * - Si existen incidentes, prevenciones, recuperaciones, asistencias sociales
 *   o misiones en estado activo, el repositorio lanza `409 Conflict` con el
 *   detalle estructurado de las operaciones que impiden la baja. Las entidades
 *   ya resueltas o cerradas no impiden la baja y conservan su vínculo histórico.
 * - La emisión WebSocket ocurre después del commit y nunca revierte la baja.
 */
export async function eliminarEventoAtpService(
  id: string,
  usuarioId: string
): Promise<EliminarEventoAtpResponse> {
  const usuario = await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_ELIMINAR_EVENTO_ATP],
    MENSAJE_ACCESO_DENEGADO_ELIMINAR_EVENTO_ATP
  );

  const fila = await eliminarEventoAtpLogicoRepo(id, usuario.id);

  const payload: EventoAtpEliminadoPayload = {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    activo: false,
    eliminadoPorId: fila.eliminado_por_id ?? usuario.id,
    eliminadoEn: aISO(fila.eliminado_en),
  };

  try {
    emitirEventoAtpEliminado(payload);
  } catch (error) {
    console.error(
      "Error al emitir evento_atp:eliminado tras la baja lógica:",
      error
    );
  }

  await registrarAuditoriaSeguridad({
    evento: "EVENTO_ATP_ELIMINADO",
    severidad: "WARN",
    modulo: "OPERACIONES",
    accion: "ELIMINAR",
    entidadTipo: "evento_atp",
    entidadId: payload.id,
    entidadNombre: `${payload.codigo} - ${payload.nombre}`,
    resumen: `Evento ATP '${payload.codigo}' (${payload.nombre}) dado de baja`,
    usuarioId: usuario.id,
    ruta: `/api/eventos-atp/${id}`,
    metodo: "DELETE",
    codigoHttp: 200,
    detalle: {
      id: payload.id,
      codigo: payload.codigo,
      nombre: payload.nombre,
    },
  });

  return {
    message: "Evento ATP dado de baja lógicamente exitosamente.",
    data: payload,
  };
}
