import { db } from "@/lib/db";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import {
  PERMISO_CREAR_ASISTENCIA_SOCIAL,
  PERMISO_GESTIONAR_FIBE,
  PERMISO_LEER_ASISTENCIA_SOCIAL,
} from "@/modules/seguridad/permisos.constants";
import {
  emitirAsistenciaSocialCreada,
  emitirAsistenciaSocialActualizada,
} from "@/lib/socket";
import {
  generarSiguienteCodigoAsistenciaSocial,
  insertarEventoAsistenciaSocial,
  listarEventosAsistenciaSocialPaginados,
  contarEventosAsistenciaSocial,
  finalizarCasoSocialRepo,
  type FilaEventoAsistenciaSocialConRelaciones,
  type DatosInsertarEventoAsistenciaSocialRepo,
} from "./asistencia-social.repository";
import { obtenerEstadoEventoAtp } from "./evento-atp.repository";
import {
  CasoSocialIdParamSchema,
  CrearEventoAsistenciaSocialInputSchema,
  FinalizarCasoSocialInputSchema,
  ListarEventosAsistenciaSocialQuerySchema,
  type CrearEventoAsistenciaSocialInput,
  type FinalizarCasoSocialInput,
  type ListarEventosAsistenciaSocialQuery,
  type EventoAsistenciaSocialResponse,
  type ListarEventosAsistenciaSocialResponse,
  type PrioridadEventoAsistenciaSocial,
  type EstadoEventoAsistenciaSocial,
} from "./asistencia-social.schema";

/**
 * Error de negocio cuando el Evento ATP solicitado no existe o no está ACTIVO (H60).
 */
export class EventoAtpVinculacionError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 404 | 409
  ) {
    super(message);
    this.name = "EventoAtpVinculacionError";
  }
}

/**
 * Mapea una fila de base de datos relacional al formato canónico de respuesta de la API.
 */export function mapearFilaEventoAsistenciaSocial(
  fila: FilaEventoAsistenciaSocialConRelaciones
): EventoAsistenciaSocialResponse {
  return {
    id: fila.id,
    codigo: fila.codigo,
    descripcion: fila.descripcion,
    tipoAfectacion: fila.tipo_afectacion,
    personasAfectadas: Number(fila.personas_afectadas ?? 0),
    familiasAfectadas: Number(fila.familias_afectadas ?? 0),
    direccionTexto: fila.direccion_texto,
    latitud: Number(fila.latitud),
    longitud: Number(fila.longitud),
    prioridad: fila.prioridad as PrioridadEventoAsistenciaSocial,
    estado: fila.estado as EstadoEventoAsistenciaSocial,
    fechaCierre: fila.fecha_cierre
      ? fila.fecha_cierre instanceof Date
        ? fila.fecha_cierre.toISOString()
        : new Date(fila.fecha_cierre).toISOString()
      : null,
    observacionesCierre: fila.observaciones_cierre ?? null,
    contactoNombre: fila.contacto_nombre ?? null,
    contactoTelefono: fila.contacto_telefono ?? null,
    contactoRut: fila.contacto_rut ?? null,
    delegacionId: fila.delegacion_id ?? null,
    delegacionNombre: fila.delegacion_nombre ?? null,
    incidenteId: fila.incidente_id ?? null,
    eventoAtpId: fila.evento_atp_id ?? null,
    asistenteSocialId: fila.asistente_social_id ?? null,
    asistenteSocialNombre: fila.asistente_social_nombre ?? null,
    creadoPor: {
      id: fila.creado_por_id,
      nombre: fila.creado_por_nombre ?? "Encargado de Operaciones",
    },
    creadoEn:
      fila.creado_en instanceof Date
        ? fila.creado_en.toISOString()
        : new Date(fila.creado_en).toISOString(),
    actualizadoEn:
      fila.actualizado_en instanceof Date
        ? fila.actualizado_en.toISOString()
        : new Date(fila.actualizado_en).toISOString(),
  };
}

/**
 * Servicio para registrar un evento excepcional de asistencia social (H28).
 * - Restringido al rol Encargado (y Administrador) mediante el permiso asistencia_social:crear.
 * - Soporta la creación de eventos sin asociación obligatoria a un incidente.
 * - Genera el correlativo institucional anual único (ej. AS-2026-0001).
 * - Persiste coordenadas PostGIS y emite evento en tiempo real vía Socket.io.
 */
export async function crearEventoAsistenciaSocialService(
  input: CrearEventoAsistenciaSocialInput,
  usuarioId: string
): Promise<EventoAsistenciaSocialResponse> {
  // 1. Control de Acceso RBAC: Requiere permiso asistencia_social:crear
  const usuario = await verificarPermiso(usuarioId, PERMISO_CREAR_ASISTENCIA_SOCIAL);

  // 2. Validar estructura de datos
  const datosValidados = CrearEventoAsistenciaSocialInputSchema.parse(input);

  // 2.b Validar Evento ATP y persistir dentro de una única transacción (H60).
  //     El bloqueo compartido impide que el evento pase a FINALIZADO/CANCELADO
  //     entre la validación y el INSERT.
  const respuesta = await db.transaction().execute(async (trx) => {
    if (datosValidados.eventoAtpId) {
      const eventoAtp = await obtenerEstadoEventoAtp(
        datosValidados.eventoAtpId,
        trx
      );

      if (!eventoAtp) {
        throw new EventoAtpVinculacionError(
          "El Evento ATP indicado no fue encontrado.",
          404
        );
      }

      if (eventoAtp.estado !== "ACTIVO") {
        throw new EventoAtpVinculacionError(
          `El Evento ATP '${eventoAtp.codigo}' no está ACTIVO y no admite vinculaciones.`,
          409
        );
      }
    }

    // 3. Generar código correlativo oficial (AS-YYYY-XXXX)
    const codigo = await generarSiguienteCodigoAsistenciaSocial(trx);

    // 4. Preparar payload de inserción
    const datosParaInsertar: DatosInsertarEventoAsistenciaSocialRepo = {
      codigo,
      descripcion: datosValidados.descripcion,
      tipoAfectacion: datosValidados.tipoAfectacion,
      personasAfectadas: datosValidados.personasAfectadas,
      familiasAfectadas: datosValidados.familiasAfectadas,
      direccionTexto: datosValidados.direccionTexto,
      latitud: datosValidados.latitud,
      longitud: datosValidados.longitud,
      prioridad: datosValidados.prioridad,
      contactoNombre: datosValidados.contactoNombre,
      contactoTelefono: datosValidados.contactoTelefono,
      contactoRut: datosValidados.contactoRut,
      delegacionId: datosValidados.delegacionId,
      incidenteId: datosValidados.incidenteId ?? null,
      eventoAtpId: datosValidados.eventoAtpId ?? null,
      creadoPorId: usuario.id,
    };

    // 5. Insertar en base de datos relacional con geometría PostGIS
    const filaInsertada = await insertarEventoAsistenciaSocial(
      datosParaInsertar,
      trx
    );

    return mapearFilaEventoAsistenciaSocial(filaInsertada);
  });

  // 6. Notificar en tiempo real al panel de eventos pendientes y salas operativas
  emitirAsistenciaSocialCreada(respuesta);

  return respuesta;
}

/**
 * Servicio para listar eventos de asistencia social paginados y filtrados.
 * Utilizado por el panel de eventos pendientes para la asignación de asistentes sociales.
 */
export async function listarEventosAsistenciaSocialService(
  query: ListarEventosAsistenciaSocialQuery,
  usuarioId: string
): Promise<ListarEventosAsistenciaSocialResponse> {
  // 1. Control de Acceso RBAC: Requiere permiso asistencia_social:leer
  await verificarPermiso(usuarioId, PERMISO_LEER_ASISTENCIA_SOCIAL);

  const queryValidada = ListarEventosAsistenciaSocialQuerySchema.parse(query);
  const { pagina, limite, ...filtros } = queryValidada;

  // 2. Consultar registros y totalizador en paralelo
  const [filas, total] = await Promise.all([
    listarEventosAsistenciaSocialPaginados(filtros, { pagina, limite }),
    contarEventosAsistenciaSocial(filtros),
  ]);

  const totalPaginas = Math.ceil(total / limite) || 1;

  return {
    data: filas.map(mapearFilaEventoAsistenciaSocial),
    total,
    pagina,
    limite,
    totalPaginas,
  };
}

/**
 * Cierra oficialmente un caso de asistencia social en evaluación FIBE (HU-72).
 *
 * - Restringido al permiso `asistencia_social:fibe:gestionar`.
 * - Solo permite la transición EN_EVALUACION_FIBE -> FINALIZADO.
 * - Persiste `fecha_cierre`, el resumen opcional de dictamen y emite el evento
 *   `asistencia_social:actualizada` hacia el Centro de Mando.
 */
export async function finalizarCasoSocialService(
  id: string,
  input: FinalizarCasoSocialInput,
  usuarioId: string
): Promise<EventoAsistenciaSocialResponse> {
  await verificarPermiso(usuarioId, PERMISO_GESTIONAR_FIBE);

  const idValidado = CasoSocialIdParamSchema.parse(id);
  const datosValidados = FinalizarCasoSocialInputSchema.parse(input);
  const observaciones =
    datosValidados.observacionesCierre && datosValidados.observacionesCierre.length > 0
      ? datosValidados.observacionesCierre
      : null;

  const filaActualizada = await finalizarCasoSocialRepo(idValidado, observaciones);
  const respuesta = mapearFilaEventoAsistenciaSocial(filaActualizada);

  emitirAsistenciaSocialActualizada(respuesta);

  return respuesta;
}
