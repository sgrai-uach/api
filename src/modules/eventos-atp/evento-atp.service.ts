import { seguridadService } from "@/modules/seguridad/service";
import {
  PERMISO_CREAR_EVENTO_ATP,
  PERMISO_EDITAR_EVENTO_ATP,
  PERMISO_LEER_EVENTO_ATP,
  PERMISO_VINCULAR_EVENTO_ATP,
} from "@/modules/seguridad/permisos.constants";
import { NotFoundError } from "@/modules/seguridad/errors";
import {
  emitirEventoAtpActualizado,
  emitirEventoAtpCreado,
} from "@/lib/socket";
import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import {
  ActualizarEventoAtpInputSchema,
  CrearEventoAtpInputSchema,
  ListarEventosAtpQuerySchema,
  type ActualizarEventoAtpInput,
  type CrearEventoAtpInput,
  type EventoAtpDetalle,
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
  insertarEventoAtpConDelegaciones,
  listarEventosAtpPaginadosRepo,
  obtenerEventoAtpPorId,
  obtenerVinculosEventoAtp,
  type DatosActualizarEventoAtpRepo,
  type DatosCrearEventoAtpRepo,
  type FilaEventoAtp,
  type FilaDelegacionEventoAtp,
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
  delegaciones: FilaDelegacionEventoAtp[]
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
    delegaciones: delegaciones.map((delegacion) => ({
      id: delegacion.id,
      codigo: delegacion.codigo,
      nombre: delegacion.nombre,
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
 * - Valida estrictamente fechas, campos obligatorios y delegaciones.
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

  // 3. Normalizar las delegaciones seleccionadas (sin duplicados)
  const delegacionIds = Array.from(new Set(datosValidados.delegacionIds ?? []));

  // 4. Preparar payload de persistencia transaccional.
  //    La unicidad del código y la existencia de las delegaciones activas se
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
    delegacionIds,
    creadoPorId: usuario.id,
  };

  const { evento, delegaciones } =
    await insertarEventoAtpConDelegaciones(datosParaInsertar);

  const respuesta = mapearEventoAtp(evento, delegaciones);

  // 5. Notificar en tiempo real a las salas operativas y administrativas
  emitirEventoAtpCreado(respuesta);

  return respuesta;
}

/* ==========================================================================
   H60 - Listado y detalle de Eventos ATP
   ========================================================================== */

/**
 * Permiso de lectura del módulo Eventos ATP (H62).
 *
 * La lectura se separa de la creación y de la vinculación. El rol
 * Administrador pasa automáticamente; el resto de los perfiles requiere el
 * permiso explícito `eventos_atp:leer`.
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

  const { eventos, delegaciones, total } = await listarEventosAtpPaginadosRepo(
    filtrosRepo,
    { page, limit }
  );

  const conteos = await contarVinculosPorEventoAtp(
    eventos.map((evento) => evento.id)
  );

  const data: EventoAtpResumen[] = eventos.map((evento) => ({
    ...mapearEventoAtp(evento, delegaciones.get(evento.id) ?? []),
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
    ...mapearEventoAtp(registro.evento, registro.delegaciones),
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
    ...mapearEventoAtp(registro.evento, registro.delegaciones),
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
 * - La actualización y la sincronización de delegaciones son transaccionales.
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
    delegacionIds: datosValidados.delegacionIds
      ? Array.from(new Set(datosValidados.delegacionIds))
      : undefined,
    estado: datosValidados.estado,
  };

  const { evento, delegaciones } = await actualizarEventoAtpRepo(
    id,
    datosParaActualizar,
    usuario.id
  );

  const respuesta = mapearEventoAtp(evento, delegaciones);

  try {
    emitirEventoAtpActualizado(respuesta);
  } catch (error) {
    console.error(
      "Error al emitir evento_atp:actualizado tras la edición:",
      error
    );
  }

  return respuesta;
}
