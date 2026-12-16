import { db } from "@/lib/db";
import { seguridadService } from "@/modules/seguridad/service";
import {
  PERMISO_LEER_EVENTOS_PREVENCION,
  PERMISO_VINCULAR_EVENTO_ATP,
} from "@/modules/seguridad/permisos.constants";
import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import type {
  AsignarRecursosPrevencionInput,
  AsignarRecursosPrevencionResponseData,
  CrearEventoPrevencionInput,
  EditarEventoPrevencionInput,
  EstadoEventoPrevencion,
  EventoPrevencionDetalleResponseData,
  EventoPrevencionEditado,
  EventoPrevencionListadoItem,
  EventoPrevencionResponse,
  ListarEventosPrevencionQuery,
  ListarEventosPrevencionResponse,
  PrioridadEventoPrevencion,
  RecursoAsignadoPrevencionDetalle,
} from "./evento-prevencion.schema";
import * as repo from "./evento-prevencion.repository";
import {
  crearNotificacionMisionRepo,
  marcarNotificacionEnviadaRepo,
} from "@/modules/misiones/notificacion-mision.repository";
import {
  emitirEventoPrevencionActualizado,
  emitirEventoPrevencionCreado,
  emitirRecursoActualizado,
  notificarMisionAsignada,
  notificarPatrullaActualizada,
  notificarTrazabilidadActualizada,
  tieneConexionEnSala,
} from "@/lib/socket";
import { emitirMisionHitoRegistrado } from "@/modules/misiones/mision-hito.service";

export class PatrullaNoDisponibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PatrullaNoDisponibleError";
  }
}

export class StockInsuficienteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockInsuficienteError";
  }
}

export class RecursoNoDisponibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecursoNoDisponibleError";
  }
}

export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

export class ConflictoEstadoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictoEstadoError";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class EventoPrevencionNoEditableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventoPrevencionNoEditableError";
  }
}

export class EventoAtpNoActivoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventoAtpNoActivoError";
  }
}

/**
 * Valida regla de negocio §3.6 (Inventario híbrido) para recursos asignados a eventos de prevención.
 */
function validarDisponibilidadRecursosPrevencion(
  recursosEnBd: Awaited<ReturnType<typeof repo.obtenerRecursosParaBloqueo>>,
  mapaRecursosSolicitados: Map<string, number>
): void {
  for (const recurso of recursosEnBd) {
    const cantidadSolicitada = mapaRecursosSolicitados.get(recurso.id)!;
    const inventario = Number(recurso.cantidad_inventario);
    const enUso = Number(recurso.cantidad_en_uso ?? 0);
    const disponible = Math.max(0, inventario - enUso);

    if (recurso.es_individual) {
      if (cantidadSolicitada !== 1) {
        throw new BadRequestError(
          `El activo individual o vehículo "${recurso.nombre}" solo admite una cantidad asignada de 1 unidad.`
        );
      }
      if (recurso.estado === "EN_MANTENCION") {
        throw new RecursoNoDisponibleError(
          `El activo individual "${recurso.nombre}" se encuentra en mantención y no puede ser asignado.`
        );
      }
      if (recurso.estado === "NO_DISPONIBLE") {
        throw new RecursoNoDisponibleError(
          `El activo individual "${recurso.nombre}" no se encuentra disponible.`
        );
      }
      if (recurso.estado === "ASIGNADO" || enUso >= 1) {
        throw new RecursoNoDisponibleError(
          `El activo individual "${recurso.nombre}" ya se encuentra asignado a otra misión u operación activa.`
        );
      }
      if (disponible < 1) {
        throw new RecursoNoDisponibleError(
          `El activo individual "${recurso.nombre}" no cuenta con stock disponible en inventario.`
        );
      }
    } else {
      if (recurso.estado === "EN_MANTENCION") {
        throw new RecursoNoDisponibleError(
          `El recurso "${recurso.nombre}" se encuentra en mantención y no puede ser asignado.`
        );
      }
      if (recurso.estado === "NO_DISPONIBLE") {
        throw new RecursoNoDisponibleError(
          `El recurso "${recurso.nombre}" no se encuentra disponible.`
        );
      }
      if (disponible < cantidadSolicitada) {
        throw new StockInsuficienteError(
          `Stock insuficiente para el recurso "${recurso.nombre}". Solicitado: ${cantidadSolicitada}, Disponible: ${disponible}.`
        );
      }
    }
  }
}

function validarEdicionRecursosPrevencion(
  recursosEnBd: Awaited<ReturnType<typeof repo.obtenerRecursosParaBloqueo>>,
  actualesMap: Map<string, number>,
  deseadosMap: Map<string, number>
): void {
  for (const recurso of recursosEnBd) {
    const actual = actualesMap.get(recurso.id) ?? 0;
    const deseado = deseadosMap.get(recurso.id) ?? 0;
    const delta = deseado - actual;
    const inventario = Number(recurso.cantidad_inventario);
    const enUso = Number(recurso.cantidad_en_uso ?? 0);
    const disponible = Math.max(0, inventario - enUso);

    if (recurso.es_individual) {
      if (deseado > 1) {
        throw new BadRequestError(
          `El activo individual o vehículo "${recurso.nombre}" solo admite una cantidad asignada de 1 unidad.`
        );
      }
      if (delta > 0) {
        if (recurso.estado === "EN_MANTENCION") {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" se encuentra en mantención y no puede ser asignado.`
          );
        }
        if (recurso.estado === "NO_DISPONIBLE") {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" no se encuentra disponible.`
          );
        }
        if (recurso.estado === "ASIGNADO" || enUso >= 1) {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" ya se encuentra asignado a otra misión u operación activa.`
          );
        }
        if (disponible < 1) {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" no cuenta con stock disponible en inventario.`
          );
        }
      }
    } else if (delta > 0) {
      if (recurso.estado === "EN_MANTENCION") {
        throw new RecursoNoDisponibleError(
          `El recurso "${recurso.nombre}" se encuentra en mantención y no puede ser asignado.`
        );
      }
      if (recurso.estado === "NO_DISPONIBLE") {
        throw new RecursoNoDisponibleError(
          `El recurso "${recurso.nombre}" no se encuentra disponible.`
        );
      }
      if (disponible < delta) {
        throw new StockInsuficienteError(
          `Stock insuficiente para el recurso "${recurso.nombre}". Solicitado adicional: ${delta}, Disponible: ${disponible}.`
        );
      }
    }
  }
}

function construirPayloadRecursoSocket(
  recursoActualizado: {
    id: string;
    nombre: string;
    es_individual: boolean;
    estado: string;
    cantidad_inventario: number;
    cantidad_en_uso: number | null;
    cantidad_minima: number | null;
  },
  actualizadoEn: string
): Record<string, unknown> {
  const invActual = Number(recursoActualizado.cantidad_inventario);
  const enUsoActual = Number(recursoActualizado.cantidad_en_uso ?? 0);
  return {
    id: recursoActualizado.id,
    recursoId: recursoActualizado.id,
    nombre: recursoActualizado.nombre,
    esIndividual: Boolean(recursoActualizado.es_individual),
    estado: recursoActualizado.estado,
    cantidadInventario: invActual,
    cantidadEnUso: enUsoActual,
    cantidadDisponible: Math.max(0, invActual - enUsoActual),
    cantidadMinima: Number(recursoActualizado.cantidad_minima ?? 0),
    actualizadoEn,
  };
}

async function marcarIntegrantesPatrullaEnMision(
  trx: repo.Trx,
  patrulla: { id: string; usuario_lider_id: string | null }
): Promise<void> {
  const integrantes = await repo.listarIntegrantesPatrullaIds(trx, patrulla.id);
  const usuariosAOcupar = new Set<string>(integrantes);
  if (patrulla.usuario_lider_id) {
    usuariosAOcupar.add(patrulla.usuario_lider_id);
  }

  for (const uid of usuariosAOcupar) {
    await repo.actualizarEstadoPersonalLider(trx, uid, "en_mision");
  }
}

async function despacharNotificacionMisionPrevencion(params: {
  notificacion: Awaited<ReturnType<typeof crearNotificacionMisionRepo>> | null;
  misionId: string;
  codigoMision: string;
  patrullaId: string;
  prioridad: string;
  direccion: string | null;
  asignadoEn: string;
}): Promise<void> {
  const patrullaRoom = `patrulla:${params.patrullaId}`;
  const patrullaConectada = await tieneConexionEnSala(patrullaRoom);

  let notificacionActualizada = params.notificacion;
  if (patrullaConectada && notificacionActualizada?.id) {
    const enviada = await marcarNotificacionEnviadaRepo(notificacionActualizada.id);
    if (enviada) {
      notificacionActualizada = enviada;
    }
  }

  notificarMisionAsignada({
    notificacionId: notificacionActualizada?.id,
    misionId: params.misionId,
    codigo: params.codigoMision,
    tipoMision: "PREVENCION",
    patrullaId: params.patrullaId,
    incidenteId: null,
    direccion: params.direccion,
    prioridad: params.prioridad,
    asignadoEn: params.asignadoEn,
  });

  if (patrullaConectada && notificacionActualizada?.id) {
    notificarTrazabilidadActualizada({
      notificacionId: notificacionActualizada.id,
      misionId: params.misionId,
      patrullaId: params.patrullaId,
      estado: notificacionActualizada.estado,
      intentosEnvio: notificacionActualizada.intentosEnvio,
      creadaAt: notificacionActualizada.creadaAt,
      enviadaAt: notificacionActualizada.enviadaAt,
      recibidaAt: notificacionActualizada.recibidaAt,
      leidaAt: notificacionActualizada.leidaAt,
      actualizadoEn: new Date().toISOString(),
    });
  }
}

/**
 * Servicio de negocio para la creación atómica de eventos de prevención (HU-30).
 * Valida disponibilidad de patrulla, existencia de delegación y punto crítico (si aplica),
 * valida y reserva recursos solicitados, y despacha la misión preventiva notificando en tiempo real.
 */
export async function crearEventoPrevencionService(
  input: CrearEventoPrevencionInput,
  usuarioId: string
): Promise<EventoPrevencionResponse> {
  const { eventoCreado, notificacionDespacho, hitoInicial } = await db.transaction().execute(async (trx) => {
    // 1. Validar existencia y disponibilidad de la patrulla verificadora con bloqueo FOR UPDATE (solo si se despacha al crear)
    let patrulla: Awaited<ReturnType<typeof repo.buscarPatrullaParaBloqueo>> | null = null;
    if (input.patrullaId) {
      patrulla = await repo.buscarPatrullaParaBloqueo(trx, input.patrullaId);
      if (!patrulla) {
        throw new NotFoundError("La patrulla verificadora indicada no fue encontrada.");
      }

      if (patrulla.estado !== "DISPONIBLE") {
        throw new PatrullaNoDisponibleError(
          `La patrulla "${patrulla.nombre}" no está disponible para asignación (estado actual: ${patrulla.estado}).`
        );
      }
    }

    // 2. Validar existencia de la delegación territorial
    const delegacion = await repo.buscarDelegacionPorId(trx, input.delegacionId);
    if (!delegacion) {
      throw new NotFoundError("La delegación territorial indicada no fue encontrada.");
    }

    // 3. Validar punto crítico si fue especificado
    let puntoCriticoData = null;
    if (input.puntoCriticoId) {
      const pc = await repo.buscarPuntoCriticoPorId(trx, input.puntoCriticoId);
      if (!pc) {
        throw new NotFoundError("El punto crítico indicado no fue encontrado.");
      }
      puntoCriticoData = {
        id: pc.id,
        codigo: pc.codigo,
        nombre: pc.nombre,
      };
    }

    // 4. Si hay patrulla y se indicaron recursos, consolidar y validar disponibilidad §3.6
    const mapaRecursosSolicitados = new Map<string, number>();
    if (patrulla && input.recursos && input.recursos.length > 0) {
      for (const item of input.recursos) {
        const acumulado = mapaRecursosSolicitados.get(item.recursoId) ?? 0;
        mapaRecursosSolicitados.set(item.recursoId, acumulado + item.cantidad);
      }
    }

    const recursoIds = Array.from(mapaRecursosSolicitados.keys()).sort();
    const mapaNombresRecursos = new Map<string, string>();
    let recursosEnBd: Awaited<ReturnType<typeof repo.obtenerRecursosParaBloqueo>> = [];

    if (recursoIds.length > 0) {
      recursosEnBd = await repo.obtenerRecursosParaBloqueo(trx, recursoIds);
      if (recursosEnBd.length !== recursoIds.length) {
        const encontrados = new Set(recursosEnBd.map((r) => r.id));
        const faltantes = recursoIds.filter((id) => !encontrados.has(id));
        throw new NotFoundError(
          `Uno o más recursos solicitados no existen en el inventario: ${faltantes.join(", ")}`
        );
      }

      for (const recurso of recursosEnBd) {
        mapaNombresRecursos.set(recurso.id, recurso.nombre);
      }
      validarDisponibilidadRecursosPrevencion(recursosEnBd, mapaRecursosSolicitados);
    }

    // 5. Generar correlativos institucionales
    const codigoPrevencion = await repo.generarSiguienteCodigoPrevencion(trx);

    // 5.b Validar Evento ATP si se solicitó vincular (H60)
    if (input.eventoAtpId) {
      const eventoAtp = await trx
        .selectFrom("evento_atp")
        .select(["id", "codigo", "estado"])
        .where("id", "=", input.eventoAtpId)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .forShare()
        .executeTakeFirst();

      if (!eventoAtp) {
        throw new NotFoundError("El Evento ATP indicado no fue encontrado.");
      }

      if (eventoAtp.estado !== "ACTIVO") {
        throw new EventoAtpNoActivoError(
          `El Evento ATP '${eventoAtp.codigo}' no está ACTIVO y no admite vinculaciones.`
        );
      }
    }

    // 6. Insertar evento de prevención con coordenadas PostGIS
    const nuevoEvento = await repo.insertarEventoPrevencion(trx, {
      codigo: codigoPrevencion,
      nombre: input.nombre,
      descripcion: input.descripcion,
      prioridad: input.prioridad,
      sector: input.sector,
      direccionTexto: input.direccionTexto,
      puntoCriticoId: input.puntoCriticoId,
      delegacionId: input.delegacionId,
      latitud: input.latitud,
      longitud: input.longitud,
      fechaEstimadaFin: input.fechaEstimadaFin ? new Date(input.fechaEstimadaFin) : null,
      eventoAtpId: input.eventoAtpId ?? null,
      creadoPorId: usuarioId,
    });

    // 7. Si se indicó patrulla, generar la misión y vincular los recursos exclusivamente a esa misión
    let misionResumen: EventoPrevencionResponse["mision"] = null;
    let patrullaResumen: EventoPrevencionResponse["patrulla"] = null;
    let hitoInicialRow: Awaited<ReturnType<typeof repo.registrarHitoMisionPrevencion>> | null = null;
    let notificacionPendiente: {
      notificacion: Awaited<ReturnType<typeof crearNotificacionMisionRepo>> | null;
      misionId: string;
      codigoMision: string;
      patrullaId: string;
    } | null = null;

    if (patrulla) {
      const codigoMision = await repo.generarSiguienteCodigoMision(trx);
      const nuevaMision = await repo.insertarMisionPrevencion(trx, {
        codigo: codigoMision,
        titulo: input.nombre,
        descripcion: input.descripcion,
        prioridad: input.prioridad,
        eventoPrevencionId: nuevoEvento.id,
        puntoCriticoId: input.puntoCriticoId,
        patrullaId: patrulla.id,
        encargadoId: usuarioId,
        creadoPorId: usuarioId,
      });

      if (recursoIds.length > 0) {
        const asignaciones = Array.from(mapaRecursosSolicitados.entries()).map(([recursoId, cantidad]) => ({
          eventoPrevencionId: nuevoEvento.id,
          recursoId,
          misionId: nuevaMision.id,
          cantidad,
        }));
        await repo.insertarRecursosPrevencionConMision(trx, asignaciones);

        for (const recurso of recursosEnBd) {
          const cantidadSolicitada = mapaRecursosSolicitados.get(recurso.id)!;
          if (recurso.es_individual) {
            await repo.actualizarRecursoIndividualAsignado(trx, recurso.id);
          } else {
            await repo.actualizarRecursoGranelUso(trx, recurso.id, cantidadSolicitada);
          }
        }
      }

      const patrullaActualizada = await repo.actualizarEstadoPatrulla(
        trx,
        patrulla.id,
        "EN_PREVENCION"
      );
      if (!patrullaActualizada) {
        throw new PatrullaNoDisponibleError(
          `La patrulla "${patrulla.nombre}" ya no se encuentra disponible para asignación.`
        );
      }

      await marcarIntegrantesPatrullaEnMision(trx, patrulla);
      hitoInicialRow = await repo.registrarHitoMisionPrevencion(trx, {
        misionId: nuevaMision.id,
        descripcion: `Misión preventiva despachada a terreno con la patrulla "${patrulla.nombre}".`,
        registradoPorId: usuarioId,
        latitud: input.latitud,
        longitud: input.longitud,
      });
      const notificacionCreada = await crearNotificacionMisionRepo(nuevaMision.id, patrulla.id, trx);

      notificacionPendiente = {
        notificacion: notificacionCreada ?? null,
        misionId: nuevaMision.id,
        codigoMision: nuevaMision.codigo,
        patrullaId: patrulla.id,
      };

      misionResumen = {
        id: nuevaMision.id,
        codigo: nuevaMision.codigo,
        titulo: nuevaMision.titulo,
        estado: nuevaMision.estado,
        tipoMision: nuevaMision.tipo_mision,
      };
      patrullaResumen = {
        id: patrulla.id,
        nombre: patrulla.nombre,
        estado: "EN_PREVENCION",
      };
    }

    // 8. Formatear respuesta estructurada
    const recursosRespuesta = Array.from(mapaRecursosSolicitados.entries()).map(([recursoId, cantidad]) => ({
      recursoId,
      nombre: mapaNombresRecursos.get(recursoId) || "Recurso",
      cantidadAsignada: cantidad,
    }));

    const respuesta: EventoPrevencionResponse = {
      id: nuevoEvento.id,
      codigo: nuevoEvento.codigo,
      nombre: nuevoEvento.nombre,
      descripcion: nuevoEvento.descripcion,
      sector: nuevoEvento.sector,
      direccionTexto: nuevoEvento.direccion_texto,
      prioridad: nuevoEvento.prioridad,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      estado: nuevoEvento.estado as any,
      latitud: Number(nuevoEvento.latitud),
      longitud: Number(nuevoEvento.longitud),
      puntoCritico: puntoCriticoData,
      delegacion: {
        id: delegacion.id,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        codigo: (delegacion as any).codigo || (delegacion as any).codigo_delegacion || "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        nombre: (delegacion as any).nombre || (delegacion as any).nombre_delegacion || "",
      },
      mision: misionResumen,
      patrulla: patrullaResumen,
      recursos: recursosRespuesta,
      fechaEstimadaFin: toIsoString(nuevoEvento.fecha_estimada_fin),
      eventoAtpId: nuevoEvento.evento_atp_id ?? null,
      creadoPorId: usuarioId,
      actualizadoPorId: nuevoEvento.actualizado_por_id ?? null,
      creadoEn: nuevoEvento.creado_en instanceof Date
        ? nuevoEvento.creado_en.toISOString()
        : String(nuevoEvento.creado_en),
      actualizadoEn: nuevoEvento.actualizado_en instanceof Date
        ? nuevoEvento.actualizado_en.toISOString()
        : String(nuevoEvento.actualizado_en),
    };

    return {
      eventoCreado: respuesta,
      notificacionDespacho: notificacionPendiente,
      hitoInicial: hitoInicialRow,
    };
  });

  // 12. Notificar en tiempo real vía Socket.io
  try {
    emitirEventoPrevencionCreado(eventoCreado);
    if (notificacionDespacho) {
      await despacharNotificacionMisionPrevencion({
        notificacion: notificacionDespacho.notificacion,
        misionId: notificacionDespacho.misionId,
        codigoMision: notificacionDespacho.codigoMision,
        patrullaId: notificacionDespacho.patrullaId,
        prioridad: eventoCreado.prioridad,
        direccion: eventoCreado.direccionTexto ?? eventoCreado.sector ?? null,
        asignadoEn: eventoCreado.creadoEn,
      });
    }
  } catch (err) {
    console.error("Error al emitir notificación Socket.io de evento de prevención:", err);
  }

  if (hitoInicial?.id) {
    await emitirMisionHitoRegistrado({
      id: hitoInicial.id,
      misionId: hitoInicial.mision_id,
      hito: hitoInicial.hito,
      descripcion: hitoInicial.descripcion,
      registradoPorId: hitoInicial.registrado_por_id,
      latitud: hitoInicial.latitud,
      longitud: hitoInicial.longitud,
      metadatos: hitoInicial.metadatos,
      creadoEn: hitoInicial.creado_en,
    });
  }

  return eventoCreado;
}

/* ==========================================================================
   Listado de eventos de prevención con filtros H34 y Evento ATP
   ========================================================================== */

function toIsoString(fecha: Date | string | null | undefined): string | null {
  if (!fecha) return null;
  return fecha instanceof Date ? fecha.toISOString() : String(fecha);
}

type GeoJsonPoint = { type: "Point"; coordinates: [number, number] };

function toGeoJsonPoint(raw: unknown): GeoJsonPoint | null {
  if (
    raw &&
    typeof raw === "object" &&
    "type" in raw &&
    (raw as { type: unknown }).type === "Point" &&
    "coordinates" in raw &&
    Array.isArray((raw as { coordinates: unknown }).coordinates) &&
    (raw as { coordinates: unknown[] }).coordinates.length >= 2
  ) {
    const coords = (raw as { coordinates: unknown[] }).coordinates;
    return {
      type: "Point",
      coordinates: [Number(coords[0]), Number(coords[1])],
    };
  }
  return null;
}

/**
 * Servicio de negocio para listar eventos de prevención paginados con filtros H34 (H76)
 * y filtro opcional por Evento ATP (H60).
 */
export async function listarEventosPrevencionService(
  filtros: ListarEventosPrevencionQuery,
  usuarioId: string
): Promise<ListarEventosPrevencionResponse> {
  await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_LEER_EVENTOS_PREVENCION, PERMISO_VINCULAR_EVENTO_ATP],
    "Acceso denegado. Se requiere el permiso 'prevencion:eventos:leer' o 'eventos_atp:vincular' para consultar eventos de prevención."
  );

  const { total, eventos, misionesPorEvento, recursosPorEvento } =
    await repo.listarEventosPrevencionPaginados(filtros);

  const data: EventoPrevencionListadoItem[] = eventos.map((row) => {
    const misionRow = misionesPorEvento.get(row.ep_id);
    const recursos = recursosPorEvento.get(row.ep_id) ?? [];

    return {
      id: row.ep_id,
      codigo: row.ep_codigo,
      nombre: row.ep_nombre,
      descripcion: row.ep_descripcion,
      sector: row.ep_sector,
      direccionTexto: row.ep_direccion_texto,
      prioridad: row.ep_prioridad as PrioridadEventoPrevencion,
      estado: row.ep_estado as EstadoEventoPrevencion,
      latitud: Number(row.ep_latitud),
      longitud: Number(row.ep_longitud),
      ubicacionGeoJson: toGeoJsonPoint(row.ep_ubicacion_geojson),
      puntoCritico: row.pc_id
        ? {
            id: row.pc_id,
            codigo: row.pc_codigo!,
            nombre: row.pc_nombre!,
            descripcion: row.pc_descripcion ?? null,
            tipoRiesgo: row.pc_tipo_riesgo ?? null,
            prioridad: (row.pc_prioridad ?? "MEDIA") as PrioridadEventoPrevencion,
            latitud: Number(row.pc_latitud),
            longitud: Number(row.pc_longitud),
            ubicacionGeoJson: toGeoJsonPoint(row.pc_ubicacion_geojson),
          }
        : null,
      delegacion: row.del_id
        ? {
            id: row.del_id,
            codigo: row.del_codigo ?? "",
            nombre: row.del_nombre ?? "",
          }
        : null,
      mision: misionRow
        ? {
            id: misionRow.m_id,
            codigo: misionRow.m_codigo,
            titulo: misionRow.m_titulo,
            estado: misionRow.m_estado,
            tipoMision: misionRow.m_tipo_mision,
            fechaInicio: toIsoString(misionRow.m_fecha_inicio),
            fechaCierre: toIsoString(misionRow.m_fecha_cierre),
          }
        : null,
      patrulla: misionRow?.pv_id
        ? {
            id: misionRow.pv_id,
            nombre: misionRow.pv_nombre!,
            estado: misionRow.pv_estado!,
          }
        : null,
      cuadrilla: misionRow?.c_id
        ? {
            id: misionRow.c_id,
            nombre: misionRow.c_nombre!,
            estado: misionRow.c_estado!,
          }
        : null,
      recursos,
      fechaEstimadaFin: toIsoString(row.ep_fecha_estimada_fin),
      eventoAtpId: row.ep_evento_atp_id ?? null,
      creadoPorId: row.ep_creado_por_id,
      actualizadoPorId: row.ep_actualizado_por_id ?? null,
      creadoEn: toIsoString(row.ep_creado_en)!,
      actualizadoEn: toIsoString(row.ep_actualizado_en)!,
    };
  });

  const page = filtros.page ?? 1;
  const limit = filtros.limit ?? 10;

  return {
    message: "Eventos de prevención obtenidos exitosamente.",
    data,
    meta: buildPaginationMeta(total, page, limit),
  };
}


const ESTADOS_NO_EDITABLES = new Set<string>(["COMPLETADA", "CANCELADA"]);

/**
 * Servicio de negocio para editar tareas, prioridad, fecha estimada y recursos
 * de un evento de prevención activo (H77).
 * Bloquea con 409 Conflict si el evento está en estado COMPLETADA, CANCELADA o inactivo.
 * Registra auditoría (actualizado_en, actualizado_por_id) y ajusta inventario por delta.
 */
export async function editarEventoPrevencionService(
  eventoId: string,
  input: EditarEventoPrevencionInput,
  usuarioId: string
): Promise<EventoPrevencionEditado> {
  const { eventoEditado, recursosParaSocket } = await db.transaction().execute(async (trx) => {
    // 1. Obtener y bloquear el evento de prevención
    const eventoActual = await repo.buscarEventoPrevencionParaEdicion(trx, eventoId);
    if (!eventoActual || eventoActual.eliminado_en !== null) {
      throw new NotFoundError("El evento de prevención indicado no fue encontrado.");
    }

    if (!eventoActual.activo) {
      throw new EventoPrevencionNoEditableError(
        `No es posible editar el evento de prevención "${eventoActual.nombre}" porque se encuentra desactivado del sistema.`
      );
    }

    if (ESTADOS_NO_EDITABLES.has(eventoActual.estado)) {
      throw new EventoPrevencionNoEditableError(
        `No es posible editar el evento de prevención en estado ${eventoActual.estado}.`
      );
    }

    // 2. Obtener dotación actual de recursos asignados al evento y calcular diferencial si input.recursos fue enviado
    const asignacionesActuales = await repo.listarRecursosAsignadosPrevencion(trx, eventoId);
    const misionPatrulla = await repo.obtenerMisionYPatrullaDeEventoPrevencion(trx, eventoId);
    const recursosParaSocketTx: Record<string, unknown>[] = [];
    let recursosRespuesta: { recursoId: string; nombre: string; cantidadAsignada: number }[];

    if (input.recursos !== undefined) {
      const actualesMap = new Map<string, number>();
      const misionIdPorRecurso = new Map<string, string | null>();
      for (const r of asignacionesActuales) {
        actualesMap.set(r.recursoId, (actualesMap.get(r.recursoId) ?? 0) + Number(r.cantidadAsignada));
        if (!misionIdPorRecurso.has(r.recursoId) || r.misionId) {
          misionIdPorRecurso.set(r.recursoId, r.misionId ?? null);
        }
      }

      const deseadosMap = new Map<string, number>();
      for (const item of input.recursos) {
        deseadosMap.set(item.recursoId, (deseadosMap.get(item.recursoId) ?? 0) + item.cantidad);
      }

      const recursoIds = Array.from(new Set([...actualesMap.keys(), ...deseadosMap.keys()])).sort();
      const nombrePorRecurso = new Map<string, string>();

      if (recursoIds.length > 0) {
        const recursosEnBd = await repo.obtenerRecursosParaBloqueo(trx, recursoIds);
        const encontrados = new Set(recursosEnBd.map((r) => r.id));
        const faltantesSolicitados = Array.from(deseadosMap.keys()).filter((id) => !encontrados.has(id));
        if (faltantesSolicitados.length > 0) {
          throw new NotFoundError(
            `Uno o más recursos solicitados no existen en el inventario: ${faltantesSolicitados.join(", ")}`
          );
        }

        validarEdicionRecursosPrevencion(recursosEnBd, actualesMap, deseadosMap);

        const ahoraIso = new Date().toISOString();
        for (const recurso of recursosEnBd) {
          nombrePorRecurso.set(recurso.id, recurso.nombre);
          const actual = actualesMap.get(recurso.id) ?? 0;
          const deseado = deseadosMap.get(recurso.id) ?? 0;
          const delta = deseado - actual;

          if (delta === 0) continue;

          const recursoActualizado = recurso.es_individual
            ? delta > 0
              ? await repo.actualizarRecursoIndividualAsignado(trx, recurso.id)
              : await repo.actualizarRecursoIndividualDisponible(trx, recurso.id)
            : await repo.actualizarRecursoGranelUso(trx, recurso.id, delta);

          recursosParaSocketTx.push(construirPayloadRecursoSocket(recursoActualizado, ahoraIso));
        }
      }

      await repo.eliminarRecursosPrevencion(trx, eventoId);
      const misionActivaId = misionPatrulla?.m_id ?? null;
      const nuevasAsignaciones = Array.from(deseadosMap.entries()).map(([recursoId, cantidad]) => ({
        eventoPrevencionId: eventoId,
        recursoId,
        misionId: misionIdPorRecurso.get(recursoId) ?? misionActivaId,
        cantidad,
      }));
      if (nuevasAsignaciones.length > 0) {
        await repo.insertarRecursosPrevencion(trx, nuevasAsignaciones);
      }

      recursosRespuesta = Array.from(deseadosMap.entries()).map(([recursoId, cantidadAsignada]) => ({
        recursoId,
        nombre: nombrePorRecurso.get(recursoId) ?? "",
        cantidadAsignada,
      }));
    } else {
      recursosRespuesta = asignacionesActuales.map((r) => ({
        recursoId: r.recursoId,
        nombre: r.nombre,
        cantidadAsignada: Number(r.cantidadAsignada),
      }));
    }

    // 3. Actualizar evento_prevencion con auditoría
    const fechaEstimadaFinDate =
      input.fechaEstimadaFin === undefined
        ? undefined
        : input.fechaEstimadaFin === null
        ? null
        : new Date(input.fechaEstimadaFin);

    const actualizado = await repo.actualizarEventoPrevencion(trx, eventoId, {
      nombre: input.nombre,
      descripcion: input.descripcion,
      prioridad: input.prioridad,
      fechaEstimadaFin: fechaEstimadaFinDate,
      actualizadoPorId: usuarioId,
    });

    // 4. Sincronizar misión táctica vinculada si cambiaron nombre, descripción o prioridad
    await repo.sincronizarMisionPrevencion(trx, eventoId, {
      titulo: input.nombre,
      descripcion: input.descripcion,
      prioridad: input.prioridad,
    });

    // 5. Consultar relaciones para construir respuesta completa
    const delegacion = await repo.buscarDelegacionPorId(trx, actualizado.delegacion_id);
    const puntoCritico = actualizado.punto_critico_id
      ? await repo.buscarPuntoCriticoPorId(trx, actualizado.punto_critico_id)
      : null;

    const respuesta: EventoPrevencionEditado = {
      id: actualizado.id,
      codigo: actualizado.codigo,
      nombre: actualizado.nombre,
      descripcion: actualizado.descripcion,
      sector: actualizado.sector,
      direccionTexto: actualizado.direccion_texto,
      prioridad: actualizado.prioridad as PrioridadEventoPrevencion,
      estado: actualizado.estado as EstadoEventoPrevencion,
      latitud: Number(actualizado.latitud),
      longitud: Number(actualizado.longitud),
      puntoCritico: puntoCritico
        ? {
            id: puntoCritico.id,
            codigo: puntoCritico.codigo,
            nombre: puntoCritico.nombre,
          }
        : null,
      delegacion: delegacion
        ? {
            id: delegacion.id,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            codigo: (delegacion as any).codigo || (delegacion as any).codigo_delegacion || "",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            nombre: (delegacion as any).nombre || (delegacion as any).nombre_delegacion || "",
          }
        : null,
      mision: misionPatrulla
        ? {
            id: misionPatrulla.m_id,
            codigo: misionPatrulla.m_codigo,
            titulo: misionPatrulla.m_titulo,
            estado: misionPatrulla.m_estado,
            tipoMision: misionPatrulla.m_tipo_mision,
          }
        : null,
      patrulla: misionPatrulla?.pv_id
        ? {
            id: misionPatrulla.pv_id,
            nombre: misionPatrulla.pv_nombre!,
            estado: misionPatrulla.pv_estado!,
          }
        : null,
      recursos: recursosRespuesta,
      fechaEstimadaFin: toIsoString(actualizado.fecha_estimada_fin),
      eventoAtpId: actualizado.evento_atp_id ?? null,
      creadoPorId: actualizado.creado_por_id,
      actualizadoPorId: actualizado.actualizado_por_id ?? usuarioId,
      creadoEn: toIsoString(actualizado.creado_en)!,
      actualizadoEn: toIsoString(actualizado.actualizado_en)!,
    };

    return { eventoEditado: respuesta, recursosParaSocket: recursosParaSocketTx };
  });

  // 6. Notificar en tiempo real vía Socket.io
  try {
    emitirEventoPrevencionActualizado(eventoEditado);
    for (const recurso of recursosParaSocket) {
      emitirRecursoActualizado(recurso);
    }
  } catch (err) {
    console.error("Error al emitir notificación Socket.io de edición de evento de prevención:", err);
  }

  return eventoEditado;
}

/**
 * Servicio para asignar patrulla verificadora y recursos logísticos a un evento de prevención (HU-33).
 * Aplica bloqueo transaccional SELECT FOR UPDATE sobre evento, patrulla y recurso (§3.6),
 * valida disponibilidad efectiva para granel y prohibición de individuales en mantención/asignados,
 * genera misión táctica con tipo_mision = 'PREVENCION', persiste en evento_prevencion_recurso
 * actualizando cantidad_en_uso y emite eventos WebSocket prevencion:actualizada, recurso:actualizado y patrulla:actualizada.
 */
export async function asignarRecursosPrevencionService(
  eventoPrevencionId: string,
  input: AsignarRecursosPrevencionInput,
  usuarioId: string
): Promise<AsignarRecursosPrevencionResponseData> {
  const { resultado, recursosParaSocket, patrullaPayload, notificacionDespacho, hitoDespacho } = await db
    .transaction()
    .execute(async (trx) => {
      // 1. Validar existencia y estado operativo del evento de prevención con bloqueo FOR UPDATE
      const evento = await repo.buscarEventoPrevencionParaEdicion(trx, eventoPrevencionId);
      if (!evento || evento.eliminado_en !== null) {
        throw new NotFoundError("El evento de prevención indicado no fue encontrado.");
      }

      if (!evento.activo) {
        throw new ConflictoEstadoError(
          `No es posible asignar recursos al evento de prevención "${evento.nombre}" porque se encuentra desactivado del sistema.`
        );
      }

      if (ESTADOS_NO_EDITABLES.has(evento.estado)) {
        throw new ConflictoEstadoError(
          `No es posible asignar recursos a un evento de prevención en estado ${evento.estado}.`
        );
      }

      // 2. Validar existencia y disponibilidad de la patrulla verificadora con bloqueo FOR UPDATE
      const patrulla = await repo.buscarPatrullaParaBloqueo(trx, input.patrullaId);
      if (!patrulla) {
        throw new NotFoundError("La patrulla verificadora indicada no fue encontrada.");
      }

      if (patrulla.estado !== "DISPONIBLE") {
        throw new PatrullaNoDisponibleError(
          `La patrulla "${patrulla.nombre}" no está disponible para asignación (estado actual: ${patrulla.estado}).`
        );
      }

      // 3. Consolidar recursos requeridos agrupando cantidades por recursoId y ordenando IDs para evitar deadlocks
      const mapaRecursosSolicitados = new Map<string, number>();
      for (const item of input.recursos) {
        const acumulado = mapaRecursosSolicitados.get(item.recursoId) ?? 0;
        mapaRecursosSolicitados.set(item.recursoId, acumulado + item.cantidad);
      }
      const recursoIds = Array.from(mapaRecursosSolicitados.keys()).sort();

      // 4. Bloquear filas de recursos con SELECT ... FOR UPDATE
      const recursosEnBd = await repo.obtenerRecursosParaBloqueo(trx, recursoIds);
      if (recursosEnBd.length !== recursoIds.length) {
        const encontrados = new Set(recursosEnBd.map((r) => r.id));
        const faltantes = recursoIds.filter((id) => !encontrados.has(id));
        throw new NotFoundError(
          `Uno o más recursos solicitados no existen en el inventario: ${faltantes.join(", ")}`
        );
      }

      // 5. Validar regla de negocio §3.6 (Inventario híbrido)
      validarDisponibilidadRecursosPrevencion(recursosEnBd, mapaRecursosSolicitados);

      // 6. Generar correlativo oficial de misión
      const codigoMision = await repo.generarSiguienteCodigoMision(trx);

      // 7. Crear misión táctica tipo PREVENCION vinculada a evento_prevencion_id (sin incidente previo §3.4)
      const nuevaMision = await repo.insertarMisionPrevencion(trx, {
        codigo: codigoMision,
        titulo: `Despacho preventivo: ${evento.nombre}`,
        descripcion: evento.descripcion,
        prioridad: evento.prioridad,
        eventoPrevencionId: evento.id,
        puntoCriticoId: evento.punto_critico_id,
        patrullaId: patrulla.id,
        encargadoId: usuarioId,
        creadoPorId: usuarioId,
      });

      // 8. Registrar asignaciones en evento_prevencion_recurso vinculadas a mision_id y actualizar cantidad_en_uso
      const asignaciones = Array.from(mapaRecursosSolicitados.entries()).map(
        ([recursoId, cantidad]) => ({
          eventoPrevencionId: evento.id,
          recursoId,
          misionId: nuevaMision.id,
          cantidad,
        })
      );
      await repo.insertarRecursosPrevencionConMision(trx, asignaciones);

      const asignadoEn = new Date().toISOString();
      const recursosDetalleRespuesta: RecursoAsignadoPrevencionDetalle[] = [];
      const recursosParaSocket: Record<string, unknown>[] = [];

      for (const recurso of recursosEnBd) {
        const cantidadSolicitada = mapaRecursosSolicitados.get(recurso.id)!;
        const recursoActualizado = recurso.es_individual
          ? await repo.actualizarRecursoIndividualAsignado(trx, recurso.id)
          : await repo.actualizarRecursoGranelUso(trx, recurso.id, cantidadSolicitada);

        const invActual = Number(recursoActualizado.cantidad_inventario);
        const enUsoActual = Number(recursoActualizado.cantidad_en_uso ?? 0);

        recursosDetalleRespuesta.push({
          recursoId: recursoActualizado.id,
          nombre: recursoActualizado.nombre,
          esIndividual: Boolean(recursoActualizado.es_individual),
          cantidadAsignada: cantidadSolicitada,
          cantidadEnUso: enUsoActual,
          estadoRecurso: recursoActualizado.estado,
        });

        recursosParaSocket.push({
          id: recursoActualizado.id,
          recursoId: recursoActualizado.id,
          nombre: recursoActualizado.nombre,
          esIndividual: Boolean(recursoActualizado.es_individual),
          estado: recursoActualizado.estado,
          cantidadInventario: invActual,
          cantidadEnUso: enUsoActual,
          cantidadDisponible: Math.max(0, invActual - enUsoActual),
          cantidadMinima: Number(recursoActualizado.cantidad_minima ?? 0),
          actualizadoEn: asignadoEn,
        });
      }

      // 9. Transicionar patrulla a EN_PREVENCION, evento a EN_EJECUCION y registrar hito + notificación móvil
      const patrullaActualizada = await repo.actualizarEstadoPatrulla(
        trx,
        patrulla.id,
        "EN_PREVENCION"
      );
      if (!patrullaActualizada) {
        throw new PatrullaNoDisponibleError(
          `La patrulla "${patrulla.nombre}" ya no se encuentra disponible para asignación.`
        );
      }

      await marcarIntegrantesPatrullaEnMision(trx, patrulla);
      if (evento.estado === "PLANIFICADA") {
        await repo.actualizarEstadoEventoPrevencionEnCurso(trx, evento.id, usuarioId);
      } else {
        await repo.marcarActualizacionEventoPrevencion(trx, evento.id, usuarioId);
      }
      const hitoDespachoRow = await repo.insertarHitoDespachoMisionPrevencion(
        trx,
        nuevaMision.id,
        patrulla.nombre,
        usuarioId,
        {
          latitud: evento.latitud != null && Number.isFinite(Number(evento.latitud)) ? Number(evento.latitud) : null,
          longitud: evento.longitud != null && Number.isFinite(Number(evento.longitud)) ? Number(evento.longitud) : null,
        }
      );
      const notificacionCreada = await crearNotificacionMisionRepo(nuevaMision.id, patrulla.id, trx);

      const estadoEventoActualizado =
        evento.estado === "PLANIFICADA" ? "EN_EJECUCION" : evento.estado;

      const patrullaPayload = {
        patrullaId: patrulla.id,
        nombre: patrulla.nombre,
        estado: "EN_PREVENCION",
        delegacionId: patrulla.delegacion_id,
        usuarioLiderId: patrulla.usuario_lider_id,
        misionActivaId: nuevaMision.id,
        incidenteId: null,
        actualizadoEn: asignadoEn,
      };

      const resultado: AsignarRecursosPrevencionResponseData = {
        evento: {
          id: evento.id,
          codigo: evento.codigo,
          nombre: evento.nombre,
          estado: estadoEventoActualizado as EstadoEventoPrevencion,
        },
        mision: {
          id: nuevaMision.id,
          codigo: nuevaMision.codigo,
          titulo: nuevaMision.titulo,
          estado: nuevaMision.estado,
          tipoMision: nuevaMision.tipo_mision,
        },
        patrulla: {
          id: patrulla.id,
          nombre: patrulla.nombre,
          estado: "EN_PREVENCION",
        },
        recursos: recursosDetalleRespuesta,
        asignadoEn,
      };

      return {
        resultado,
        recursosParaSocket,
        patrullaPayload,
        hitoDespacho: hitoDespachoRow,
        notificacionDespacho: {
          notificacion: notificacionCreada ?? null,
          misionId: nuevaMision.id,
          codigoMision: nuevaMision.codigo,
          patrullaId: patrulla.id,
          prioridad: evento.prioridad,
          direccion: evento.direccion_texto ?? evento.sector ?? null,
          asignadoEn,
        },
      };
    });

  // 11. Emisiones en tiempo real vía WebSockets / Redis PubSub
  try {
    await despacharNotificacionMisionPrevencion(notificacionDespacho);
    emitirEventoPrevencionActualizado({
      id: resultado.evento.id,
      codigo: resultado.evento.codigo,
      nombre: resultado.evento.nombre,
      ...resultado,
    });
    for (const recurso of recursosParaSocket) {
      emitirRecursoActualizado(recurso);
    }
    notificarPatrullaActualizada(patrullaPayload);

    if (hitoDespacho && !Array.isArray(hitoDespacho) && "id" in hitoDespacho && hitoDespacho.id) {
      await emitirMisionHitoRegistrado({
        id: hitoDespacho.id,
        misionId: hitoDespacho.mision_id,
        hito: hitoDespacho.hito,
        descripcion: hitoDespacho.descripcion,
        registradoPorId: hitoDespacho.registrado_por_id,
        latitud: hitoDespacho.latitud,
        longitud: hitoDespacho.longitud,
        metadatos: hitoDespacho.metadatos,
        creadoEn: hitoDespacho.creado_en,
      });
    }
  } catch (err) {
    console.error(
      "Error al emitir notificaciones Socket.io tras asignación a prevención:",
      err
    );
  }

  return resultado;
}

/**
 * Consulta el detalle integral de un evento de prevención comunal, incluyendo
 * punto crítico PostGIS asociado, delegación, misiones desplegadas y recursos asignados (HU-33).
 */
export async function obtenerDetalleEventoPrevencionService(
  eventoPrevencionId: string
): Promise<EventoPrevencionDetalleResponseData> {
  const evento = await repo.buscarEventoPrevencionDetallePorId(eventoPrevencionId);
  if (!evento) {
    throw new NotFoundError("El evento de prevención indicado no fue encontrado.");
  }

  const [misionesDb, recursosDb] = await Promise.all([
    repo.buscarMisionesPorEventoPrevencionId(evento.ep_id),
    repo.buscarRecursosAsignadosDetallePorEventoPrevencionId(evento.ep_id),
  ]);

  return {
    id: evento.ep_id,
    codigo: evento.ep_codigo,
    nombre: evento.ep_nombre,
    descripcion: evento.ep_descripcion,
    sector: evento.ep_sector,
    direccionTexto: evento.ep_direccion_texto,
    prioridad: evento.ep_prioridad as PrioridadEventoPrevencion,
    estado: evento.ep_estado as EstadoEventoPrevencion,
    latitud: Number(evento.ep_latitud),
    longitud: Number(evento.ep_longitud),
    ubicacionGeoJson: toGeoJsonPoint(evento.ep_ubicacion_geojson),
    puntoCritico: evento.pc_id
      ? {
          id: evento.pc_id,
          codigo: evento.pc_codigo!,
          nombre: evento.pc_nombre!,
          descripcion: evento.pc_descripcion ?? null,
          tipoRiesgo: evento.pc_tipo_riesgo ?? null,
          prioridad: (evento.pc_prioridad ?? "MEDIA") as PrioridadEventoPrevencion,
          latitud: Number(evento.pc_latitud),
          longitud: Number(evento.pc_longitud),
          ubicacionGeoJson: toGeoJsonPoint(evento.pc_ubicacion_geojson),
        }
      : null,
    delegacion: evento.del_id
      ? {
          id: evento.del_id,
          codigo: evento.del_codigo ?? "",
          nombre: evento.del_nombre ?? "",
        }
      : null,
    misiones: misionesDb.map((m) => ({
      id: m.m_id,
      codigo: m.m_codigo,
      titulo: m.m_titulo,
      estado: m.m_estado,
      tipoMision: m.m_tipo_mision,
      patrulla: m.pv_id
        ? {
            id: m.pv_id,
            nombre: m.pv_nombre!,
            estado: m.pv_estado!,
          }
        : null,
      cuadrilla: m.c_id
        ? {
            id: m.c_id,
            nombre: m.c_nombre!,
            estado: m.c_estado!,
          }
        : null,
      fechaInicio: toIsoString(m.m_fecha_inicio),
      fechaCierre: toIsoString(m.m_fecha_cierre),
      creadoEn: toIsoString(m.m_creado_en)!,
    })),
    recursosAsignados: recursosDb.map((r) => ({
      id: r.id,
      recursoId: r.recurso_id,
      nombre: r.recurso_nombre ?? "Recurso",
      esIndividual: Boolean(r.recurso_es_individual),
      cantidadAsignada: Number(r.cantidad_asignada),
      misionId: r.mision_id ?? null,
      creadoEn: toIsoString(r.creado_en)!,
    })),
    fechaEstimadaFin: toIsoString(evento.ep_fecha_estimada_fin),
    creadoPorId: evento.ep_creado_por_id,
    actualizadoPorId: evento.ep_actualizado_por_id ?? null,
    creadoEn: toIsoString(evento.ep_creado_en)!,
    actualizadoEn: toIsoString(evento.ep_actualizado_en)!,
  };
}
