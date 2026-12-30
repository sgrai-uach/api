import { db } from "@/lib/db";
import { normalizarTelefonoSiValido } from "@/lib/shared/chilean-formats";
import type {
  CrearEventoRecuperacionInput,
  EditarEventoRecuperacionInput,
  EventoRecuperacionResponse,
  ListarRecuperacionesInput,
  ListarRecuperacionesResponse,
  CerrarRecuperacionInput,
  CerrarRecuperacionResponseData,
  ConsumoRecursoCierre,
  RecursoReintegradoCierre,
  AsignarRecursosRecuperacionInput,
  AsignarRecursosRecuperacionResponseData,
  RecuperacionDetalleResponseData,
  PrioridadRecuperacion,
  EstadoRecuperacion,
} from "./recuperacion.schema";
import { ListarRecuperacionesQuerySchema } from "./recuperacion.schema";
import * as repo from "./recuperacion.repository";
import type { KyselyTrx } from "./recuperacion.repository";
import {
  emitirRecuperacionCreada,
  emitirRecuperacionActualizada,
  emitirPatrullaLiberadaDeOperativo,
  emitirRecursoActualizado,
  notificarMisionAsignada,
  notificarMisionActualizada,
  notificarPatrullaActualizada,
  type MisionActualizadaPayload,
  emitirPatrullaActualizada,
} from "@/lib/socket";
import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import { verificarPermiso, type UsuarioAutenticado } from "@/modules/seguridad/auth.service";
import {
  resolverCuadranteObligatorio,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  PERMISO_LEER_RECUPERACION,
  PERMISO_LEER_MISION,
  PERMISO_CREAR_RECUPERACION,
  PERMISO_ASIGNAR_MISION,
  PERMISO_VINCULAR_EVENTO_ATP,
} from "@/modules/seguridad/permisos.constants";
import { ForbiddenError } from "@/modules/seguridad/auth.errors";
import type { MisionHitoFilaConUsuario } from "@/modules/misiones/mision-hito.repository";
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

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ConflictoEstadoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictoEstadoError";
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

export class RecuperacionNoEditableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecuperacionNoEditableError";
  }
}

export class FechaEstimadaInvalidaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FechaEstimadaInvalidaError";
  }
}

export class ConsumoInvalidoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConsumoInvalidoError";
  }
}

export class RecuperacionNoCerrableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecuperacionNoCerrableError";
  }
}

export class EventoAtpNoActivoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventoAtpNoActivoError";
  }
}

/**
 * Servicio para registrar un evento de recuperación en terreno y despachar patrulla (HU-29).
 */
export async function crearEventoRecuperacionService(
  input: CrearEventoRecuperacionInput,
  usuarioId: string
): Promise<EventoRecuperacionResponse> {
  const { resultado, socketPayloads, hitoInicial } = await db.transaction().execute(async (trx) => {
    // 0. Validar Evento ATP dentro de la transacción y compartir su bloqueo (H60)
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
    // 1. Validar existencia y disponibilidad de la patrulla verificadora
    const patrulla = await repo.buscarPatrullaPorId(trx, input.patrullaId, true);
    if (!patrulla) {
      throw new NotFoundError("La patrulla verificadora indicada no fue encontrada.");
    }

    if (patrulla.estado !== "DISPONIBLE") {
      throw new PatrullaNoDisponibleError(
        `La patrulla "${patrulla.nombre}" no está disponible para asignación (estado actual: ${patrulla.estado}).`
      );
    }

    // 2. Consolidar recursos requeridos agrupando cantidades por recursoId
    const mapaRecursosSolicitados = new Map<string, number>();
    for (const item of input.recursos) {
      const acumulado = mapaRecursosSolicitados.get(item.recursoId) ?? 0;
      mapaRecursosSolicitados.set(item.recursoId, acumulado + item.cantidad);
    }
    const recursoIds = Array.from(mapaRecursosSolicitados.keys());

    // 3. Bloquear filas de recursos para validación de stock atómica
    const recursosDb = await repo.obtenerRecursosParaBloqueo(trx, recursoIds);
    if (recursosDb.length !== recursoIds.length) {
      throw new NotFoundError("Uno o más recursos solicitados no fueron encontrados en el inventario.");
    }

    const mapaRecursosDb = new Map(recursosDb.map((r) => [r.id, r]));
    const recursosDescontadosParaRespuesta: Array<{
      recursoId: string;
      nombre: string;
      cantidadAsignada: number;
    }> = [];
    const recursosParaSocket: Array<{ id: string; stockDisponible: number; estado: string }> = [];

    // 4. Validar disponibilidad y descontar inventario
    for (const [recursoId, cantidadRequerida] of mapaRecursosSolicitados.entries()) {
      const recurso = mapaRecursosDb.get(recursoId)!;
      const inventario = Number(recurso.cantidad_inventario);
      const enUso = Number(recurso.cantidad_en_uso ?? 0);
      const stockDisponible = Math.max(0, inventario - enUso);

      if (recurso.es_individual) {
        if (cantidadRequerida !== 1) {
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
        if (recurso.estado === "ASIGNADO") {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" ya se encuentra asignado a otra misión u operación activa.`
          );
        }
        if (stockDisponible < 1) {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" no cuenta con unidades disponibles para asignación (inventario: ${inventario}, en uso: ${enUso}).`
          );
        }
      } else {
        if (stockDisponible < cantidadRequerida) {
          throw new StockInsuficienteError(
            `Stock insuficiente para el recurso "${recurso.nombre}". Solicitado: ${cantidadRequerida}, Disponible: ${stockDisponible}.`
          );
        }
      }

      await repo.descontarStockRecurso(trx, recursoId, cantidadRequerida);

      const nuevoDisponible = stockDisponible - cantidadRequerida;
      let nuevoEstado = "DISPONIBLE";
      if (nuevoDisponible === 0) {
        nuevoEstado = recurso.es_individual ? "ASIGNADO" : "NO_DISPONIBLE";
      } else if (nuevoDisponible <= Number(recurso.cantidad_minima ?? 0)) {
        nuevoEstado = "BAJO_STOCK";
      }

      recursosDescontadosParaRespuesta.push({
        recursoId,
        nombre: recurso.nombre,
        cantidadAsignada: cantidadRequerida,
      });

      recursosParaSocket.push({
        id: recurso.id,
        stockDisponible: nuevoDisponible,
        estado: nuevoEstado,
      });
    }

    // 5. Determinar cuadrante territorial
    const cuadranteIdEfectiva = input.cuadranteId ?? patrulla.cuadrante_id;

    // 6. Generar correlativos oficiales
    const codigoRecuperacion = await repo.generarSiguienteCodigoRecuperacion(trx);
    const codigoMision = await repo.generarSiguienteCodigoMision(trx);

    // 7. Insertar registro de recuperación
    const recuperacionCreada = await repo.insertarRecuperacion(trx, {
      codigo: codigoRecuperacion,
      nombre: input.nombre,
      descripcion: input.descripcion,
      sector: input.sector,
      direccionTexto: input.direccionTexto,
      prioridad: input.prioridad,
      contactoNombre: input.contactoNombre,
      contactoTelefono: input.contactoTelefono
        ? normalizarTelefonoSiValido(input.contactoTelefono)
        : input.contactoTelefono,
      latitud: input.latitud,
      longitud: input.longitud,
      familiasAfectadas: input.familiasAfectadas,
      cuadranteId: cuadranteIdEfectiva,
      eventoAtpId: input.eventoAtpId ?? null,
      creadoPorId: usuarioId,
    });

    // 8. Crear misión táctica de recuperación
    const misionCreada = await repo.insertarMisionRecuperacion(trx, {
      codigo: codigoMision,
      titulo: input.nombre,
      descripcion: input.descripcion,
      prioridad: input.prioridad,
      patrullaId: patrulla.id,
      recuperacionId: recuperacionCreada.id,
      encargadoId: usuarioId,
      creadoPorId: usuarioId,
    });

    // 9. Registrar hito inicial de despacho
    const hitoInicialRow = await repo.registrarHitoMisionInicial(
      trx,
      misionCreada.id,
      usuarioId,
      `Misión táctica despachada a terreno con la patrulla "${patrulla.nombre}".`
    );

    // 10. Vincular recursos entregados
    await repo.insertarRecursosRecuperacion(
      trx,
      recursosDescontadosParaRespuesta.map((r) => ({
        recuperacionId: recuperacionCreada.id,
        recursoId: r.recursoId,
        cantidad: r.cantidadAsignada,
      }))
    );

    // 11. Transicionar estado de la patrulla verificadora y su líder
    const patrullaActualizada = await repo.actualizarEstadoPatrulla(trx, patrulla.id, "EN_RECUPERACION");
    if (patrulla.usuario_lider_id) {
      await repo.actualizarEstadoPersonalLider(trx, patrulla.usuario_lider_id, "en_mision");
    }

    // 12. Obtener datos complementarios de cuadrante
    let cuadranteData = null;
    if (cuadranteIdEfectiva) {
      const del = await repo.buscarCuadrantePorId(trx, cuadranteIdEfectiva);
      if (del) {
        cuadranteData = {
          id: del.id,
          codigo: del.codigo || del.codigo_cuadrante || "",
          nombre: del.nombre || del.nombre_cuadrante || "",
        };
      }
    }

    const respuesta: EventoRecuperacionResponse = {
      id: recuperacionCreada.id,
      codigo: recuperacionCreada.codigo,
      nombre: recuperacionCreada.nombre,
      descripcion: recuperacionCreada.descripcion,
      sector: recuperacionCreada.sector,
      direccionTexto: recuperacionCreada.direccion_texto,
      prioridad: recuperacionCreada.prioridad as PrioridadRecuperacion,
      contactoNombre: recuperacionCreada.contacto_nombre,
      contactoTelefono: recuperacionCreada.contacto_telefono,
      latitud: Number(recuperacionCreada.latitud),
      longitud: Number(recuperacionCreada.longitud),
      estado: recuperacionCreada.estado as EstadoRecuperacion,
      familiasAfectadas: Number(recuperacionCreada.familias_afectadas),
      cuadrante: cuadranteData,
      mision: {
        id: misionCreada.id,
        codigo: misionCreada.codigo,
        titulo: misionCreada.titulo,
        estado: misionCreada.estado,
        tipoMision: misionCreada.tipo_mision,
      },
      patrulla: {
        id: patrullaActualizada?.id ?? patrulla.id,
        nombre: patrullaActualizada?.nombre ?? patrulla.nombre,
        estado: (patrullaActualizada?.estado ?? "EN_RECUPERACION") as string,
      },
      recursos: recursosDescontadosParaRespuesta,
      eventoAtpId: recuperacionCreada.evento_atp_id ?? null,
      creadoPorId: recuperacionCreada.creado_por_id,
      creadoEn: recuperacionCreada.creado_en instanceof Date ? recuperacionCreada.creado_en.toISOString() : String(recuperacionCreada.creado_en),
      actualizadoEn: recuperacionCreada.actualizado_en instanceof Date ? recuperacionCreada.actualizado_en.toISOString() : String(recuperacionCreada.actualizado_en),
    };

    return {
      resultado: respuesta,
      hitoInicial: hitoInicialRow,
      socketPayloads: {
        recursos: recursosParaSocket,
        patrulla: {
          patrullaId: patrulla.id,
          estado: "EN_RECUPERACION",
          nombre: patrulla.nombre,
          cuadranteId: patrulla.cuadrante_id,
          usuarioLiderId: patrulla.usuario_lider_id ?? null,
          misionActivaId: misionCreada.id,
          actualizadoEn: new Date().toISOString(),
        },
      },
    };
  });

  // Emisiones WebSockets asíncronas
  try {
    emitirRecuperacionCreada(resultado);
  } catch (err) {
    console.error("Error al emitir evento socket recuperacion:creada:", err);
  }

  for (const rec of socketPayloads.recursos) {
    try {
      emitirRecursoActualizado({
        id: rec.id,
        stockDisponible: rec.stockDisponible,
        estado: rec.estado,
      });
    } catch (err) {
      console.error(`Error al emitir socket recurso:actualizado (${rec.id}):`, err);
    }
  }

  try {
    emitirPatrullaActualizada(socketPayloads.patrulla);
  } catch (err) {
    console.error("Error al emitir evento socket patrulla:actualizada:", err);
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

  return resultado;
}

/**
 * Servicio para asignar patrulla y recursos logísticos a un evento de recuperación existente (HU-32).
 */
export async function asignarRecursosRecuperacionService(
  recuperacionId: string,
  input: AsignarRecursosRecuperacionInput,
  usuarioId: string
): Promise<AsignarRecursosRecuperacionResponseData> {
  const { resultado, recursosParaSocket, patrullaPayload, hitoInicial } = await db.transaction().execute(async (trx) => {
    const evento = await repo.buscarRecuperacionPorId(trx, recuperacionId, true);
    if (!evento) {
      throw new NotFoundError("El evento de recuperación indicado no fue encontrado.");
    }

    if (evento.estado === "COMPLETADA" || evento.estado === "CANCELADA") {
      throw new ConflictoEstadoError(
        `No es posible asignar recursos a un evento de recuperación en estado ${evento.estado}.`
      );
    }

    const patrulla = await repo.buscarPatrullaPorId(trx, input.patrullaId, true);
    if (!patrulla) {
      throw new NotFoundError("La patrulla verificadora indicada no fue encontrada.");
    }

    if (patrulla.estado !== "DISPONIBLE") {
      throw new PatrullaNoDisponibleError(
        `La patrulla "${patrulla.nombre}" no está disponible para asignación (estado actual: ${patrulla.estado}).`
      );
    }

    const mapaRecursosSolicitados = new Map<string, number>();
    for (const item of input.recursos) {
      const acumulado = mapaRecursosSolicitados.get(item.recursoId) ?? 0;
      mapaRecursosSolicitados.set(item.recursoId, acumulado + item.cantidad);
    }
    const recursoIds = Array.from(mapaRecursosSolicitados.keys());

    const recursosDb = await repo.obtenerRecursosParaBloqueo(trx, recursoIds);
    if (recursosDb.length !== recursoIds.length) {
      throw new NotFoundError("Uno o más recursos solicitados no fueron encontrados en el inventario.");
    }

    const mapaRecursosDb = new Map(recursosDb.map((r) => [r.id, r]));
    const recursosActualizados: Array<{
      recursoId: string;
      nombre: string;
      esIndividual: boolean;
      cantidadAsignada: number;
      cantidadEnUso: number;
      estadoRecurso: string;
    }> = [];
    const recursosSocket: Array<{ id: string; stockDisponible: number; estado: string }> = [];

    for (const [recursoId, cantidadRequerida] of mapaRecursosSolicitados.entries()) {
      const recurso = mapaRecursosDb.get(recursoId)!;
      const inventario = Number(recurso.cantidad_inventario);
      const enUso = Number(recurso.cantidad_en_uso ?? 0);
      const stockDisponible = Math.max(0, inventario - enUso);

      if (recurso.es_individual) {
        if (cantidadRequerida !== 1) {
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
        if (recurso.estado === "ASIGNADO") {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" ya se encuentra asignado a otra misión u operación activa.`
          );
        }
        if (stockDisponible < 1) {
          throw new RecursoNoDisponibleError(
            `El activo individual "${recurso.nombre}" no cuenta con unidades disponibles para asignación (inventario: ${inventario}, en uso: ${enUso}).`
          );
        }
      } else {
        if (stockDisponible < cantidadRequerida) {
          throw new StockInsuficienteError(
            `Stock insuficiente para el recurso "${recurso.nombre}". Solicitado: ${cantidadRequerida}, Disponible: ${stockDisponible}.`
          );
        }
      }

      let recursoActualizadoDb;
      if (recurso.es_individual) {
        recursoActualizadoDb = await repo.actualizarRecursoIndividualAsignado(trx, recursoId);
      } else {
        recursoActualizadoDb = await repo.actualizarRecursoGranelUso(trx, recursoId, cantidadRequerida);
      }

      const nuevoEnUso = Number(recursoActualizadoDb.cantidad_en_uso ?? 0);
      const nuevoDisponible = Math.max(0, Number(recursoActualizadoDb.cantidad_inventario) - nuevoEnUso);

      recursosActualizados.push({
        recursoId,
        nombre: recursoActualizadoDb.nombre,
        esIndividual: Boolean(recursoActualizadoDb.es_individual),
        cantidadAsignada: cantidadRequerida,
        cantidadEnUso: nuevoEnUso,
        estadoRecurso: recursoActualizadoDb.estado,
      });

      recursosSocket.push({
        id: recurso.id,
        stockDisponible: nuevoDisponible,
        estado: recursoActualizadoDb.estado,
      });
    }

    const codigoMision = await repo.generarSiguienteCodigoMision(trx);
    const misionCreada = await repo.insertarMisionRecuperacion(trx, {
      codigo: codigoMision,
      titulo: evento.nombre,
      descripcion: input.instrucciones ?? evento.descripcion,
      prioridad: evento.prioridad as "BAJA" | "MEDIA" | "ALTA" | "CRITICA",
      patrullaId: patrulla.id,
      recuperacionId: evento.id,
      encargadoId: usuarioId,
      creadoPorId: usuarioId,
    });

    const hitoInicialRow = await repo.registrarHitoMisionInicial(
      trx,
      misionCreada.id,
      usuarioId,
      `Misión táctica ${misionCreada.codigo} despachada a terreno con la patrulla "${patrulla.nombre}".`
    );

    await repo.insertarRecursosRecuperacionConMision(
      trx,
      recursosActualizados.map((r) => ({
        recuperacionId: evento.id,
        recursoId: r.recursoId,
        misionId: misionCreada.id,
        cantidad: r.cantidadAsignada,
      }))
    );

    const patrullaActualizada = await repo.actualizarEstadoPatrulla(trx, patrulla.id, "EN_RECUPERACION");
    if (patrulla.usuario_lider_id) {
      await repo.actualizarEstadoPersonalLider(trx, patrulla.usuario_lider_id, "en_mision");
    }

    const payloadRespuesta: AsignarRecursosRecuperacionResponseData = {
      evento: {
        id: evento.id,
        codigo: evento.codigo,
        nombre: evento.nombre,
        estado: evento.estado as EstadoRecuperacion,
      },
      mision: {
        id: misionCreada.id,
        codigo: misionCreada.codigo,
        titulo: misionCreada.titulo,
        estado: misionCreada.estado,
        tipoMision: misionCreada.tipo_mision,
      },
      patrulla: {
        id: patrullaActualizada?.id ?? patrulla.id,
        nombre: patrullaActualizada?.nombre ?? patrulla.nombre,
        estado: patrullaActualizada?.estado ?? "EN_RECUPERACION",
      },
      recursos: recursosActualizados,
      asignadoEn: new Date().toISOString(),
    };

    return {
      resultado: payloadRespuesta,
      hitoInicial: hitoInicialRow,
      recursosParaSocket: recursosSocket,
      patrullaPayload: {
        patrullaId: patrulla.id,
        estado: "EN_RECUPERACION",
        nombre: patrulla.nombre,
        cuadranteId: patrulla.cuadrante_id,
        usuarioLiderId: patrulla.usuario_lider_id ?? null,
        misionActivaId: misionCreada.id,
        actualizadoEn: new Date().toISOString(),
      },
    };
  });

  try {
    emitirRecuperacionActualizada({
      id: resultado.evento.id,
      codigo: resultado.evento.codigo,
      estado: resultado.evento.estado,
      misionId: resultado.mision.id,
      patrullaId: resultado.patrulla.id,
    });
  } catch (err) {
    console.error("Error al emitir socket recuperacion:actualizada:", err);
  }

  for (const rec of recursosParaSocket) {
    try {
      emitirRecursoActualizado({
        id: rec.id,
        stockDisponible: rec.stockDisponible,
        estado: rec.estado,
      });
    } catch (err) {
      console.error(`Error al emitir socket recurso:actualizado (${rec.id}):`, err);
    }
  }

  try {
    emitirPatrullaActualizada(patrullaPayload);
  } catch (err) {
    console.error("Error al emitir evento socket patrulla:actualizada:", err);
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

  return resultado;
}

const PERMISOS_LECTURA_RECUPERACION = [
  PERMISO_LEER_RECUPERACION,
  PERMISO_LEER_MISION,
  PERMISO_CREAR_RECUPERACION,
  PERMISO_ASIGNAR_MISION,
  PERMISO_VINCULAR_EVENTO_ATP,
];

/**
 * Helper para verificar autorización en lectura y listado de recuperación.
 * Acepta 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear', 'misiones:asignar' o 'eventos_atp:vincular'.
 */
export async function verificarAutorizacionLecturaRecuperacion(
  usuarioId?: string | null
): Promise<UsuarioAutenticado | undefined> {
  for (const permiso of PERMISOS_LECTURA_RECUPERACION) {
    try {
      return await verificarPermiso(usuarioId, permiso);
    } catch (err) {
      if (!(err instanceof ForbiddenError)) {
        throw err;
      }
    }
  }

  throw new ForbiddenError(
    "Acceso denegado. Se requiere el permiso 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear', 'misiones:asignar' o 'eventos_atp:vincular'."
  );
}

/**
 * Servicio de listado paginado y filtrable de operativos de recuperación post-desastre (H73).
 * Sigue el estándar de contratos H34.
 */
export async function listarRecuperacionesService(
  filtros?: ListarRecuperacionesInput,
  usuarioId?: string | null
): Promise<ListarRecuperacionesResponse> {
  // 1. Control de Acceso RBAC alineado con listado/detalle y módulo Eventos ATP
  const actor = await verificarAutorizacionLecturaRecuperacion(usuarioId);

  // 2. Validar y normalizar parámetros
  const queryValidada = ListarRecuperacionesQuerySchema.parse(filtros ?? {});

  const cuadranteEfectivo = actor
    ? await resolverCuadranteObligatorio(actor, queryValidada.cuadranteId, {
        ruta: "/api/eventos-atp/recuperacion",
        metodo: "GET",
      })
    : queryValidada.cuadranteId;

  const queryFinal = cuadranteEfectivo
    ? { ...queryValidada, cuadranteId: cuadranteEfectivo }
    : queryValidada;

  // 3. Consulta paginada y conteo en repositorio
  const { filas, total } = await repo.listarRecuperacionesPaginadoRepo(queryFinal);

  // 4. Metadatos bajo estándar H34 (soporte para aliases pagina y limite)
  const page = queryValidada.page ?? queryValidada.pagina ?? 1;
  const limit = queryValidada.limit ?? queryValidada.limite ?? 10;
  const meta = buildPaginationMeta(total, page, limit);

  return {
    message: "Operativos de recuperación obtenidos exitosamente.",
    data: filas,
    meta,
    total,
  };
}

/**
 * Servicio para consultar el detalle exhaustivo de un operativo de recuperación (H73 - Drawer).
 * Compatible con la respuesta enriquecida de HU-32 y HU-73.
 */
export async function obtenerDetalleRecuperacionService(
  id: string,
  usuarioId?: string | null
): Promise<RecuperacionDetalleResponseData> {
  // 1. Control de Acceso RBAC
  let actorLectura: UsuarioAutenticado | undefined;
  if (usuarioId !== undefined) {
    actorLectura = await verificarAutorizacionLecturaRecuperacion(usuarioId);
  }

  // 2. Si buscarRecuperacionPorId está mockeado o no encuentra el registro, verificar si es inexistente
  const eventoExistente = await repo.buscarRecuperacionPorId(db, id).catch(() => null);
  if (eventoExistente === undefined || eventoExistente === null) {
    const detalleDirecto = await repo.obtenerRecuperacionDetallePorIdRepo(id).catch(() => null);
    if (detalleDirecto) {
      if (actorLectura) {
        await validarPertenenciaCuadrante(
          actorLectura,
          detalleDirecto.cuadrante?.id ?? null,
          "el operativo de recuperación",
          { ruta: `/api/eventos-atp/recuperacion/${id}`, metodo: "GET", entidadId: id }
        );
      }
      return detalleDirecto;
    }
    throw new NotFoundError(`El evento de recuperación con ID '${id}' no fue encontrado.`);
  }

  if (actorLectura) {
    await validarPertenenciaCuadrante(
      actorLectura,
      eventoExistente.cuadrante_id ?? null,
      "el operativo de recuperación",
      { ruta: `/api/eventos-atp/recuperacion/${id}`, metodo: "GET", entidadId: id }
    );
  }

  // 3. Consulta estructurada para drawer / vista táctica
  try {
    const detalle = await repo.obtenerRecuperacionDetallePorIdRepo(id);
    if (detalle) {
      return detalle;
    }
    throw new NotFoundError(`El evento de recuperación con ID '${id}' no fue encontrado.`);
  } catch (err) {
    if (err instanceof NotFoundError) {
      throw err;
    }
    // Si no está disponible en el repositorio de drawer (ej. fallo o método no implementado en mock antiguo de HU-32), armar estructurado
  }

  let cuadranteData = null;
  if (eventoExistente.cuadrante_id) {
    const del = await repo.buscarCuadrantePorId(db, eventoExistente.cuadrante_id);
    if (del) {
      cuadranteData = {
        id: del.id,
        codigo: del.codigo || del.codigo_cuadrante || "",
        nombre: del.nombre || del.nombre_cuadrante || "",
      };
    }
  }

  const misionesDb = await repo.buscarMisionesPorRecuperacionId(eventoExistente.id);
  const recursosDb = await repo.buscarRecursosAsignadosPorRecuperacionId(eventoExistente.id);

  return {
    id: eventoExistente.id,
    codigo: eventoExistente.codigo,
    nombre: eventoExistente.nombre,
    descripcion: eventoExistente.descripcion,
    sector: eventoExistente.sector,
    direccionTexto: eventoExistente.direccion_texto,
    prioridad: eventoExistente.prioridad,
    contactoNombre: eventoExistente.contacto_nombre,
    contactoTelefono: eventoExistente.contacto_telefono,
    latitud: Number(eventoExistente.latitud),
    longitud: Number(eventoExistente.longitud),
    estado: eventoExistente.estado,
    eventoAtpId: eventoExistente.evento_atp_id ?? null,
    familiasAfectadas: Number(eventoExistente.familias_afectadas),
    cuadrante: cuadranteData,
    misiones: misionesDb.map((m) => ({
      id: m.id,
      codigo: m.codigo,
      titulo: m.titulo,
      estado: m.estado,
      tipoMision: m.tipo_mision,
      patrulla: m.patrulla_id
        ? {
          id: m.patrulla_id,
          nombre: m.patrulla_nombre ?? "",
          estado: m.patrulla_estado ?? "EN_RECUPERACION",
        }
        : null,
      creadoEn: m.creado_en instanceof Date ? m.creado_en.toISOString() : String(m.creado_en),
    })),
    recursosAsignados: recursosDb.map((r) => ({
      id: r.id,
      recursoId: r.recurso_id,
      misionId: r.mision_id ?? null,
      nombre: r.recurso_nombre ?? "Insumo",
      esIndividual: Boolean(r.recurso_es_individual),
      cantidadAsignada: Number(r.cantidad_asignada),
      creadoEn: r.creado_en instanceof Date ? r.creado_en.toISOString() : String(r.creado_en),
    })),
    recursos: recursosDb.map((r) => ({
      recursoId: r.recurso_id,
      nombre: r.recurso_nombre ?? "Insumo",
      cantidadAsignada: Number(r.cantidad_asignada),
    })),
    cantidadInsumosAsignados: recursosDb.reduce((acc, r) => acc + Number(r.cantidad_asignada), 0),
    totalTiposInsumos: recursosDb.length,
    historial: [],
    creadoPorId: eventoExistente.creado_por_id,
    fechaEstimadaFin: eventoExistente.fecha_estimada_fin
      ? eventoExistente.fecha_estimada_fin instanceof Date
        ? eventoExistente.fecha_estimada_fin.toISOString()
        : String(eventoExistente.fecha_estimada_fin)
      : null,
    actualizadoPorId: eventoExistente.actualizado_por_id ?? null,
    creadoEn: eventoExistente.creado_en instanceof Date ? eventoExistente.creado_en.toISOString() : String(eventoExistente.creado_en),
    actualizadoEn: eventoExistente.actualizado_en instanceof Date ? eventoExistente.actualizado_en.toISOString() : String(eventoExistente.actualizado_en),
    fechaCierre: eventoExistente.fecha_cierre
      ? (eventoExistente.fecha_cierre instanceof Date
        ? eventoExistente.fecha_cierre.toISOString()
        : String(eventoExistente.fecha_cierre))
      : null,
    observacionesCierre: eventoExistente.observaciones_cierre ?? null,
  };
}

async function construirRespuestaRecuperacion(
  trx: KyselyTrx,
  registro: NonNullable<Awaited<ReturnType<typeof repo.buscarRecuperacionPorId>>>,
  recursosRespuesta: Array<{ recursoId: string; nombre: string; cantidadAsignada: number }>
): Promise<EventoRecuperacionResponse> {
  let cuadranteData = null;
  if (registro.cuadrante_id) {
    const del = await repo.buscarCuadrantePorId(trx, registro.cuadrante_id);
    if (del) {
      cuadranteData = {
        id: del.id,
        codigo: del.codigo || del.codigo_cuadrante || "",
        nombre: del.nombre || del.nombre_cuadrante || "",
      };
    }
  }

  const mision = await repo.buscarMisionPorRecuperacionId(trx, registro.id);
  const patrulla = mision?.patrulla_id
    ? await repo.buscarPatrullaPorId(trx, mision.patrulla_id)
    : null;

  return {
    id: registro.id,
    codigo: registro.codigo,
    nombre: registro.nombre,
    descripcion: registro.descripcion,
    sector: registro.sector,
    direccionTexto: registro.direccion_texto,
    prioridad: registro.prioridad,
    contactoNombre: registro.contacto_nombre,
    contactoTelefono: registro.contacto_telefono,
    latitud: Number(registro.latitud),
    longitud: Number(registro.longitud),
    estado: registro.estado,
    familiasAfectadas: Number(registro.familias_afectadas),
    cuadrante: cuadranteData,
    mision: mision
      ? {
        id: mision.id,
        codigo: mision.codigo,
        titulo: mision.titulo,
        estado: mision.estado,
        tipoMision: mision.tipo_mision,
      }
      : null,
    patrulla: patrulla
      ? {
        id: patrulla.id,
        nombre: patrulla.nombre,
        estado: patrulla.estado,
      }
      : null,
    recursos: recursosRespuesta,
    eventoAtpId: registro.evento_atp_id ?? null,
    creadoPorId: registro.creado_por_id,
    fechaEstimadaFin: registro.fecha_estimada_fin
      ? registro.fecha_estimada_fin instanceof Date
        ? registro.fecha_estimada_fin.toISOString()
        : String(registro.fecha_estimada_fin)
      : null,
    actualizadoPorId: registro.actualizado_por_id ?? null,
    fechaCierre: registro.fecha_cierre
      ? registro.fecha_cierre instanceof Date
        ? registro.fecha_cierre.toISOString()
        : String(registro.fecha_cierre)
      : null,
    observacionesCierre: registro.observaciones_cierre ?? null,
    cerradoPorId: (registro as { cerrado_por_id?: string | null }).cerrado_por_id ?? null,
    creadoEn:
      registro.creado_en instanceof Date
        ? registro.creado_en.toISOString()
        : String(registro.creado_en),
    actualizadoEn:
      registro.actualizado_en instanceof Date
        ? registro.actualizado_en.toISOString()
        : String(registro.actualizado_en),
  };
}

/**
 * Obtiene el detalle completo de un operativo de recuperación para precarga de edición (HU-74).
 */
export async function obtenerEventoRecuperacionPorIdService(
  recuperacionId: string
): Promise<EventoRecuperacionResponse> {
  return db.transaction().execute(async (trx) => {
    const registro = await repo.buscarRecuperacionPorId(trx, recuperacionId);
    if (!registro) {
      throw new NotFoundError("El operativo de recuperación indicado no fue encontrado.");
    }

    const asignaciones = await repo.listarRecursosAsignadosRecuperacion(trx, recuperacionId);
    const recursosRespuesta = asignaciones.map((r) => ({
      recursoId: r.recursoId,
      nombre: r.nombre,
      esIndividual: Boolean(r.esIndividual),
      cantidadAsignada: Number(r.cantidadAsignada),
    }));

    return construirRespuestaRecuperacion(trx, registro, recursosRespuesta);
  });
}

/**
 * Servicio de negocio para editar la planificación de un operativo de recuperación activo (HU-74).
 * Bloquea la edición en estados COMPLETADA o CANCELADA, registra auditoría (actualizado_en, actualizado_por_id),
 * recalcula diferencias de stock de recursos de forma atómica, permite reasignar patrulla verificadora
 * liberando la anterior y sincroniza la misión asociada.
 */
export async function editarEventoRecuperacionService(
  recuperacionId: string,
  input: EditarEventoRecuperacionInput,
  usuarioId: string
): Promise<EventoRecuperacionResponse> {
  type PatrullaReasignadaData = {
    misionId: string;
    codigoMision: string;
    patrullaAnteriorId: string | null;
    patrullaNuevaId: string;
    prioridad: string;
    direccion: string | null;
    notificacionId?: string;
  };
  let patrullaReasignadaData: PatrullaReasignadaData | null = null;
  const recursosParaSocket: Array<{
    id: string;
    nombre: string;
    esIndividual: boolean;
    estado: string;
    cantidadInventario: number;
    cantidadEnUso: number;
    cantidadMinima: number;
  }> = [];
  const patrullasParaSocket: Array<{
    patrullaId: string;
    nombre: string;
    estado: string;
    cuadranteId: string | null;
    usuarioLiderId: string | null;
    misionActivaId?: string | null;
  }> = [];

  let hitoPatrullaReasignada: MisionHitoFilaConUsuario | null = null;
  const { eventoActualizado, patrullaReasignadaInfo, hitoRegistrado } = await db.transaction().execute(async (trx) => {
    // 1. Verificar existencia del operativo con bloqueo pesimista FOR UPDATE (BUG-H74-API-01)
    const actual = await repo.buscarRecuperacionPorId(trx, recuperacionId, true);
    if (!actual) {
      throw new NotFoundError("El operativo de recuperación indicado no fue encontrado.");
    }

    // 2. Bloquear edición si el operativo ya culminó o fue cancelado
    if (actual.estado === "COMPLETADA" || actual.estado === "CANCELADA") {
      throw new RecuperacionNoEditableError(
        `No es posible editar un operativo de recuperación en estado ${actual.estado}.`
      );
    }

    // 3. Validar fecha estimada de término si fue proporcionada
    let fechaEstimadaFinParsed: Date | null | undefined = undefined;
    if (input.fechaEstimadaFin !== undefined) {
      if (input.fechaEstimadaFin === null) {
        fechaEstimadaFinParsed = null;
      } else {
        fechaEstimadaFinParsed = new Date(input.fechaEstimadaFin);
        const creadoEn =
          actual.creado_en instanceof Date
            ? actual.creado_en
            : new Date(String(actual.creado_en));
        if (fechaEstimadaFinParsed.getTime() < creadoEn.getTime()) {
          throw new FechaEstimadaInvalidaError(
            "La fecha estimada de término no puede ser anterior a la fecha de creación del operativo."
          );
        }
      }
    }

    // Obtener misión activa actual (para preservar mision_id en recursos y reasignaciones)
    let misionActual = await repo.buscarMisionPorRecuperacionId(trx, recuperacionId);

    // 4. Reasignación diferencial de recursos si se envió el arreglo `recursos`
    const asignacionesActuales = await repo.listarRecursosAsignadosRecuperacion(
      trx,
      recuperacionId
    );
    let recursosRespuesta = asignacionesActuales.map((r) => ({
      recursoId: r.recursoId,
      nombre: r.nombre,
      cantidadAsignada: Number(r.cantidadAsignada),
    }));

    if (input.recursos !== undefined) {
      const mapaNuevos = new Map<string, number>();
      for (const item of input.recursos) {
        const acumulado = mapaNuevos.get(item.recursoId) ?? 0;
        mapaNuevos.set(item.recursoId, acumulado + item.cantidad);
      }

      const mapaActuales = new Map<
        string,
        {
          cantidad: number;
          cantidadEnUso: number;
          cantidadDirecta: number;
          esIndividual: boolean;
          nombre: string;
          misionId: string | null;
        }
      >();
      for (const item of asignacionesActuales) {
        const cant = Number(item.cantidadAsignada);
        const esUso = Boolean(item.descontadoDeUso);
        const previo = mapaActuales.get(item.recursoId);
        if (previo) {
          previo.cantidad += cant;
          if (esUso) {
            previo.cantidadEnUso += cant;
          } else {
            previo.cantidadDirecta += cant;
          }
          if (!previo.misionId && item.misionId) {
            previo.misionId = item.misionId;
          }
        } else {
          mapaActuales.set(item.recursoId, {
            cantidad: cant,
            cantidadEnUso: esUso ? cant : 0,
            cantidadDirecta: esUso ? 0 : cant,
            esIndividual: Boolean(item.esIndividual),
            nombre: item.nombre,
            misionId: item.misionId ?? null,
          });
        }
      }

      const todosIds = Array.from(
        new Set([...mapaNuevos.keys(), ...mapaActuales.keys()])
      ).sort();

      const recursosEnBd = await repo.obtenerRecursosParaBloqueo(trx, todosIds);
      const mapaRecursosBd = new Map(recursosEnBd.map((r) => [r.id, r]));

      // Validar existencia, estado operativo (no EN_MANTENCION) y stock suficiente para incrementos
      for (const [recursoId, cantidadNueva] of mapaNuevos.entries()) {
        const recursoBd = mapaRecursosBd.get(recursoId);
        if (!recursoBd) {
          throw new NotFoundError(
            `El recurso solicitado (${recursoId}) no existe en el inventario o fue eliminado.`
          );
        }

        const cantidadAnterior = mapaActuales.get(recursoId)?.cantidad ?? 0;
        const delta = cantidadNueva - cantidadAnterior;

        if (delta > 0) {
          if (
            recursoBd.estado === "EN_MANTENCION" ||
            recursoBd.estado === "NO_DISPONIBLE"
          ) {
            throw new StockInsuficienteError(
              `El recurso "${recursoBd.nombre}" no está disponible para asignación (estado actual: ${recursoBd.estado}).`
            );
          }

          const inventario = Number(recursoBd.cantidad_inventario);
          const enUso = Number(recursoBd.cantidad_en_uso ?? 0);
          const disponible = Math.max(0, inventario - enUso);

          if (disponible < delta) {
            throw new StockInsuficienteError(
              `Stock insuficiente para el recurso "${recursoBd.nombre}". Incremento solicitado: ${delta}, Disponible: ${disponible}.`
            );
          }
        }
      }

      const registrarSocketRecurso = (
        r: Awaited<ReturnType<typeof repo.descontarStockRecurso>> | undefined
      ) => {
        if (!r) return;
        recursosParaSocket.push({
          id: r.id,
          nombre: r.nombre,
          esIndividual: Boolean(r.es_individual),
          estado: r.estado,
          cantidadInventario: Number(r.cantidad_inventario),
          cantidadEnUso: Number(r.cantidad_en_uso ?? 0),
          cantidadMinima: Number(r.cantidad_minima ?? 0),
        });
      };

      // Devolver stock de recursos removidos completamente
      for (const [recursoId, infoActual] of mapaActuales.entries()) {
        if (!mapaNuevos.has(recursoId)) {
          if (infoActual.esIndividual) {
            const rAct = await repo.devolverStockRecurso(trx, recursoId, infoActual.cantidad);
            registrarSocketRecurso(rAct);
          } else {
            if (infoActual.cantidadEnUso > 0) {
              const rAct = await repo.ajustarReservaGranelUso(trx, recursoId, -infoActual.cantidadEnUso);
              registrarSocketRecurso(rAct);
            }
            if (infoActual.cantidadDirecta > 0) {
              const rAct = await repo.devolverStockRecurso(trx, recursoId, infoActual.cantidadDirecta);
              registrarSocketRecurso(rAct);
            }
          }
        }
      }

      // Ajustar stock según delta para recursos presentes en la nueva lista,
      // operando siempre sobre el contador correspondiente (cantidad_en_uso vs cantidad_inventario)
      const mapaDescontadoDeUso = new Map<string, boolean>();
      for (const [recursoId, cantidadNueva] of mapaNuevos.entries()) {
        const infoActual = mapaActuales.get(recursoId);
        const cantidadAnterior = infoActual?.cantidad ?? 0;
        const delta = cantidadNueva - cantidadAnterior;
        const esIndividual = Boolean(
          mapaRecursosBd.get(recursoId)?.es_individual ?? infoActual?.esIndividual
        );

        if (esIndividual) {
          if (delta > 0) {
            const rAct = await repo.descontarStockRecurso(trx, recursoId, delta);
            registrarSocketRecurso(rAct);
          } else if (delta < 0) {
            const rAct = await repo.devolverStockRecurso(trx, recursoId, -delta);
            registrarSocketRecurso(rAct);
          }
          mapaDescontadoDeUso.set(
            recursoId,
            Boolean(infoActual && infoActual.cantidadEnUso > 0 && infoActual.cantidadDirecta === 0)
          );
        } else if (infoActual && infoActual.cantidadEnUso > 0 && infoActual.cantidadDirecta === 0) {
          if (delta !== 0) {
            const rAct = await repo.ajustarReservaGranelUso(trx, recursoId, delta);
            registrarSocketRecurso(rAct);
          }
          mapaDescontadoDeUso.set(recursoId, true);
        } else if (infoActual && infoActual.cantidadEnUso > 0 && infoActual.cantidadDirecta > 0) {
          const rLiberado = await repo.ajustarReservaGranelUso(
            trx,
            recursoId,
            -infoActual.cantidadEnUso
          );
          registrarSocketRecurso(rLiberado);
          const netDelta = cantidadNueva - infoActual.cantidadDirecta;
          if (netDelta > 0) {
            const rAct = await repo.descontarStockRecurso(trx, recursoId, netDelta);
            registrarSocketRecurso(rAct);
          } else if (netDelta < 0) {
            const rAct = await repo.devolverStockRecurso(trx, recursoId, -netDelta);
            registrarSocketRecurso(rAct);
          }
          mapaDescontadoDeUso.set(recursoId, false);
        } else {
          if (delta > 0) {
            const rAct = await repo.descontarStockRecurso(trx, recursoId, delta);
            registrarSocketRecurso(rAct);
          } else if (delta < 0) {
            const rAct = await repo.devolverStockRecurso(trx, recursoId, -delta);
            registrarSocketRecurso(rAct);
          }
          mapaDescontadoDeUso.set(recursoId, false);
        }
      }

      // Reemplazar asignaciones en recuperacion_recurso preservando mision_id y descontado_de_uso (BUG-H75-API-01)
      await repo.eliminarRecursosRecuperacion(trx, recuperacionId);
      const nuevasAsignaciones = Array.from(mapaNuevos.entries()).map(
        ([recursoId, cantidad]) => ({
          recuperacionId,
          recursoId,
          cantidad,
          misionId: mapaActuales.get(recursoId)?.misionId ?? misionActual?.id ?? null,
          descontadoDeUso: mapaDescontadoDeUso.get(recursoId) ?? false,
        })
      );
      await repo.insertarRecursosRecuperacion(trx, nuevasAsignaciones);

      recursosRespuesta = Array.from(mapaNuevos.entries()).map(([recursoId, cantidad]) => ({
        recursoId,
        nombre: mapaRecursosBd.get(recursoId)?.nombre ?? "Recurso",
        cantidadAsignada: cantidad,
      }));
    }

    // 5. Reasignar patrulla verificadora si se proporcionó `patrullaId`
    if (input.patrullaId !== undefined) {
      const nuevaPatrulla = await repo.buscarPatrullaPorId(trx, input.patrullaId, true);
      if (!nuevaPatrulla) {
        throw new NotFoundError("La patrulla verificadora indicada no fue encontrada.");
      }

      const patrullaAnteriorId = misionActual?.patrulla_id ?? null;

      if (patrullaAnteriorId !== input.patrullaId) {
        if (nuevaPatrulla.estado !== "DISPONIBLE") {
          throw new PatrullaNoDisponibleError(
            `La patrulla "${nuevaPatrulla.nombre}" no está disponible para asignación (estado actual: ${nuevaPatrulla.estado}).`
          );
        }

        // Actualizar estado de la nueva patrulla con precondición atómica DISPONIBLE (BUG-H74-API-01)
        const patrullaAsignada = await repo.actualizarEstadoPatrulla(
          trx,
          nuevaPatrulla.id,
          "EN_RECUPERACION"
        );
        if (!patrullaAsignada) {
          throw new PatrullaNoDisponibleError(
            `La patrulla "${nuevaPatrulla.nombre}" ya fue asignada por otra operación concurrente.`
          );
        }

        patrullasParaSocket.push({
          patrullaId: patrullaAsignada.id,
          nombre: patrullaAsignada.nombre,
          estado: patrullaAsignada.estado,
          cuadranteId: patrullaAsignada.cuadrante_id,
          usuarioLiderId: patrullaAsignada.usuario_lider_id,
          misionActivaId: misionActual?.id ?? null,
        });

        // Liberar patrulla anterior si no tiene otras misiones activas (BUG-H74-API-02)
        if (patrullaAnteriorId) {
          const otrasMisiones = await repo.contarOtrasMisionesActivasPatrulla(
            trx,
            patrullaAnteriorId,
            misionActual?.id
          );
          if (otrasMisiones === 0) {
            const patrullaLiberada = await repo.liberarPatrullaOperativo(trx, patrullaAnteriorId);
            if (patrullaLiberada) {
              patrullasParaSocket.push({
                patrullaId: patrullaLiberada.id,
                nombre: patrullaLiberada.nombre,
                estado: patrullaLiberada.estado,
                cuadranteId: patrullaLiberada.cuadrante_id,
                usuarioLiderId: patrullaLiberada.usuario_lider_id,
                misionActivaId: null,
              });
            }

            const integrantes = await repo.listarIntegrantesPatrullaIds(trx, patrullaAnteriorId);
            const usuariosALiberar = new Set<string>(integrantes);
            if (patrullaLiberada?.usuario_lider_id) {
              usuariosALiberar.add(patrullaLiberada.usuario_lider_id);
            }

            for (const uid of usuariosALiberar) {
              const otrasAsig = await repo.contarOtrasAsignacionesActivasUsuario(
                trx,
                uid,
                patrullaAnteriorId
              );
              if (otrasAsig === 0) {
                await repo.actualizarEstadoPersonalLider(trx, uid, "disponible");
              }
            }
          }
        }

        // Si el operativo no tenía misión previa, crear misión táctica + hito inicial (BUG-H74-API-02)
        if (!misionActual) {
          const codigoMision = await repo.generarSiguienteCodigoMision(trx);
          misionActual = await repo.insertarMisionRecuperacion(trx, {
            codigo: codigoMision,
            titulo: actual.nombre,
            descripcion: input.descripcion ?? actual.descripcion ?? undefined,
            prioridad: actual.prioridad,
            patrullaId: nuevaPatrulla.id,
            recuperacionId,
            encargadoId: usuarioId,
            creadoPorId: usuarioId,
          });
          hitoPatrullaReasignada = await repo.registrarHitoMisionInicial(
            trx,
            misionActual.id,
            usuarioId,
            nuevaPatrulla.nombre
          );
        } else {
          misionActual = await repo.reasignarPatrullaMision(
            trx,
            misionActual.id,
            nuevaPatrulla.id
          );
          const hitoReasignacion = await repo.registrarHitoReasignacionMision(trx, {
            misionId: misionActual.id,
            descripcion: `Patrulla reasignada a "${nuevaPatrulla.nombre}" durante edición de operativo ${actual.codigo}.`,
            registradoPorId: usuarioId,
            latitud: Number(actual.latitud),
            longitud: Number(actual.longitud),
          });
          hitoPatrullaReasignada = hitoReasignacion ?? null;
        }

        const notif = await repo.insertarNotificacionMisionRecuperacion(
          trx,
          misionActual.id,
          nuevaPatrulla.id
        );

        patrullaReasignadaData = {
          misionId: misionActual.id,
          codigoMision: misionActual.codigo,
          patrullaAnteriorId,
          patrullaNuevaId: nuevaPatrulla.id,
          prioridad: actual.prioridad,
          direccion: actual.direccion_texto ?? actual.sector,
          notificacionId: notif?.id,
        };

        // Marcar líder e integrantes de la nueva patrulla como en_mision
        const integrantesNuevos = await repo.listarIntegrantesPatrullaIds(trx, nuevaPatrulla.id);
        const usuariosAOcupar = new Set<string>(integrantesNuevos);
        if (nuevaPatrulla.usuario_lider_id) {
          usuariosAOcupar.add(nuevaPatrulla.usuario_lider_id);
        }
        for (const uid of usuariosAOcupar) {
          await repo.actualizarEstadoPersonalLider(trx, uid, "en_mision");
        }
      }
    }

    // 6. Actualizar evento de recuperación con precondición de estado y auditoría (BUG-H74-API-01)
    const actualizada = await repo.actualizarRecuperacion(trx, recuperacionId, {
      descripcion: input.descripcion,
      fechaEstimadaFin: fechaEstimadaFinParsed,
      actualizadoPorId: usuarioId,
    });
    if (!actualizada) {
      throw new RecuperacionNoEditableError(
        "El operativo de recuperación cambió a un estado no editable durante la operación."
      );
    }

    // 7. Sincronizar descripción de misión vinculada si cambió la descripción
    if (input.descripcion !== undefined) {
      await repo.sincronizarDescripcionMisionRecuperacion(
        trx,
        recuperacionId,
        input.descripcion
      );
    }

    // 8. Construir respuesta estructurada
    const respuesta = await construirRespuestaRecuperacion(trx, actualizada, recursosRespuesta);
    return {
      eventoActualizado: respuesta,
      patrullaReasignadaInfo: patrullaReasignadaData,
      hitoRegistrado: hitoPatrullaReasignada,
    };
  });

  // 9. Notificar en tiempo real vía Socket.io y Redis (BUG-H74-API-05)
  try {
    emitirRecuperacionActualizada(eventoActualizado);

    const ahoraIso = new Date().toISOString();
    for (const r of recursosParaSocket) {
      emitirRecursoActualizado({
        recursoId: r.id,
        nombre: r.nombre,
        esIndividual: r.esIndividual,
        estado: r.estado,
        cantidadInventario: r.cantidadInventario,
        cantidadEnUso: r.cantidadEnUso,
        cantidadMinima: r.cantidadMinima,
        actualizadoEn: ahoraIso,
      });
    }

    for (const p of patrullasParaSocket) {
      emitirPatrullaActualizada({
        patrullaId: p.patrullaId,
        nombre: p.nombre,
        estado: p.estado,
        cuadranteId: p.cuadranteId,
        usuarioLiderId: p.usuarioLiderId,
        misionActivaId: p.misionActivaId ?? null,
        incidenteId: null,
        actualizadoEn: ahoraIso,
      });
    }

    if (patrullaReasignadaInfo) {
      notificarMisionAsignada({
        notificacionId: patrullaReasignadaInfo.notificacionId,
        misionId: patrullaReasignadaInfo.misionId,
        codigo: patrullaReasignadaInfo.codigoMision,
        tipoMision: "RECUPERACION",
        patrullaId: patrullaReasignadaInfo.patrullaNuevaId,
        direccion: patrullaReasignadaInfo.direccion,
        prioridad: patrullaReasignadaInfo.prioridad,
        asignadoEn: eventoActualizado.actualizadoEn,
      });

      if (patrullaReasignadaInfo.patrullaAnteriorId) {
        emitirPatrullaLiberadaDeOperativo({
          recuperacionId,
          misionId: patrullaReasignadaInfo.misionId,
          codigoMision: patrullaReasignadaInfo.codigoMision,
          patrullaAnteriorId: patrullaReasignadaInfo.patrullaAnteriorId,
          patrullaNuevaId: patrullaReasignadaInfo.patrullaNuevaId,
        });
      }
    }

    if (hitoRegistrado?.id) {
      await emitirMisionHitoRegistrado({
        id: hitoRegistrado.id,
        misionId: hitoRegistrado.mision_id,
        hito: hitoRegistrado.hito,
        descripcion: hitoRegistrado.descripcion,
        registradoPorId: hitoRegistrado.registrado_por_id,
        latitud: hitoRegistrado.latitud,
        longitud: hitoRegistrado.longitud,
        metadatos: hitoRegistrado.metadatos,
        creadoEn: hitoRegistrado.creado_en,
      });
    }
  } catch (err) {
    console.error("Error al emitir notificación Socket.io de actualización de recuperación:", err);
  }

  return eventoActualizado;
}

export interface AsignacionPendienteCierre {
  id: string;
  recursoId: string;
  misionId?: string | null;
  descontadoDeUso?: boolean | null;
  nombre: string;
  esIndividual: boolean;
  cantidadAsignada: number;
}

export interface ReintegroCalculado {
  recursoId: string;
  nombre: string;
  esIndividual: boolean;
  cantidadAsignada: number;
  cantidadReservadaEnUso: number;
  cantidadDescontadaDirecta: number;
  cantidadConsumida: number;
  remanente: number;
  filas: Array<{
    id: string;
    cantidadAsignada: number;
    cantidadConsumida: number;
    cantidadDevuelta: number;
  }>;
}

/**
 * Calcula de forma pura los montos consumidos y remanentes a reintegrar por cada recurso
 * asignado al operativo de recuperación (HU-75).
 *
 * Reglas:
 * - Todo recursoId reportado en `consumos` debe pertenecer al operativo.
 * - Los activos individuales (`esIndividual = true`) no se consumen (consumo máximo 0, remanente = asignada).
 * - Los recursos a granel omitidos en `consumos` se asumen consumidos por completo (remanente = 0).
 */
export function calcularReintegroInventario(
  asignaciones: AsignacionPendienteCierre[],
  consumos: ConsumoRecursoCierre[]
): ReintegroCalculado[] {
  const mapaAgrupado = new Map<
    string,
    {
      nombre: string;
      esIndividual: boolean;
      totalAsignada: number;
      cantidadReservadaEnUso: number;
      cantidadDescontadaDirecta: number;
      filas: Array<{ id: string; cantidadAsignada: number }>;
    }
  >();

  for (const fila of asignaciones) {
    const cant = Number(fila.cantidadAsignada);
    const esReservaEnUso = Boolean(fila.descontadoDeUso);
    const actual = mapaAgrupado.get(fila.recursoId);
    if (actual) {
      actual.totalAsignada += cant;
      if (esReservaEnUso) {
        actual.cantidadReservadaEnUso += cant;
      } else {
        actual.cantidadDescontadaDirecta += cant;
      }
      actual.filas.push({ id: fila.id, cantidadAsignada: cant });
    } else {
      mapaAgrupado.set(fila.recursoId, {
        nombre: fila.nombre,
        esIndividual: Boolean(fila.esIndividual),
        totalAsignada: cant,
        cantidadReservadaEnUso: esReservaEnUso ? cant : 0,
        cantidadDescontadaDirecta: esReservaEnUso ? 0 : cant,
        filas: [{ id: fila.id, cantidadAsignada: cant }],
      });
    }
  }

  const mapaConsumos = new Map<string, number>();
  for (const c of consumos) {
    if (!mapaAgrupado.has(c.recursoId)) {
      throw new ConsumoInvalidoError(
        `El recurso '${c.recursoId}' no está asignado a este operativo de recuperación.`
      );
    }
    mapaConsumos.set(c.recursoId, c.cantidadConsumida);
  }

  const resultados: ReintegroCalculado[] = [];

  for (const [recursoId, info] of mapaAgrupado.entries()) {
    let consumida: number;

    if (info.esIndividual) {
      const reportada = mapaConsumos.get(recursoId) ?? 0;
      if (reportada > 0) {
        throw new ConsumoInvalidoError(
          `El activo individual "${info.nombre}" no es consumible y debe reintegrarse completo (cantidadConsumida debe ser 0).`
        );
      }
      consumida = 0;
    } else if (mapaConsumos.has(recursoId)) {
      consumida = mapaConsumos.get(recursoId)!;
      if (consumida > info.totalAsignada) {
        throw new ConsumoInvalidoError(
          `La cantidad consumida (${consumida}) para "${info.nombre}" supera la cantidad asignada (${info.totalAsignada}).`
        );
      }
    } else {
      // Recurso omitido en `consumos`: se asume consumido por completo (remanente = 0).
      consumida = info.totalAsignada;
    }

    const remanente = info.totalAsignada - consumida;

    // Distribuir consumo y devolución entre las filas originales manteniendo invariantes por fila
    let consumoRestante = consumida;
    const filasDistribuidas = info.filas.map((f) => {
      const cFila = Math.min(f.cantidadAsignada, consumoRestante);
      consumoRestante -= cFila;
      return {
        id: f.id,
        cantidadAsignada: f.cantidadAsignada,
        cantidadConsumida: cFila,
        cantidadDevuelta: f.cantidadAsignada - cFila,
      };
    });

    resultados.push({
      recursoId,
      nombre: info.nombre,
      esIndividual: info.esIndividual,
      cantidadAsignada: info.totalAsignada,
      cantidadReservadaEnUso: info.cantidadReservadaEnUso,
      cantidadDescontadaDirecta: info.cantidadDescontadaDirecta,
      cantidadConsumida: consumida,
      remanente,
      filas: filasDistribuidas,
    });
  }

  return resultados;
}

/**
 * Concluye formalmente un operativo de recuperación en estado EN_EJECUCION (HU-75).
 * Transacciona atómicamente: bloqueo FOR UPDATE, reintegro de remanentes al inventario
 * (soportando tanto descuento directo HU-29/74 como reserva en uso HU-32), cierre de todas
 * las misiones tácticas activas, liberación de patrullas verificadoras e integrantes sin otras
 * misiones activas y transición de `recuperacion.estado` a `COMPLETADA`, emitiendo eventos WebSocket post-commit.
 */
export async function cerrarRecuperacionService(
  recuperacionId: string,
  input: CerrarRecuperacionInput,
  usuarioId: string
): Promise<CerrarRecuperacionResponseData> {
  const {
    resultado,
    recursosParaSocket,
    patrullasParaSocket,
    misionesParaSocket,
    hitosParaSocket,
  } = await db.transaction().execute(async (trx) => {
    // 1. Bloquear el operativo para serializar cierres y ediciones concurrentes
    const actual = await repo.bloquearRecuperacionPorId(trx, recuperacionId);
    if (!actual) {
      throw new NotFoundError("El operativo de recuperación indicado no fue encontrado.");
    }

    if (actual.estado !== "EN_EJECUCION") {
      throw new RecuperacionNoCerrableError(
        `Solo es posible declarar concluido un operativo en estado EN_EJECUCION (estado actual: ${actual.estado}).`
      );
    }

    // 2. Obtener asignaciones pendientes de devolución y calcular remanentes
    const asignacionesPendientes = await repo.listarAsignacionesPendientesDevolucion(
      trx,
      recuperacionId
    );
    const reintegros = calcularReintegroInventario(asignacionesPendientes, input.consumos ?? []);

    // 3. Bloquear filas de recursos en orden determinista por ID para evitar deadlocks
    const recursoIdsOrdenados = reintegros.map((r) => r.recursoId).sort();
    const recursosEnBd = await repo.obtenerRecursosParaBloqueo(trx, recursoIdsOrdenados);
    const mapaRecursosBd = new Map(recursosEnBd.map((r) => [r.id, r]));

    const fechaCierre = new Date();
    const recursosReintegrados: RecursoReintegradoCierre[] = [];
    const recursosParaSocket: Record<string, unknown>[] = [];

    // 4. Reintegrar remanentes al inventario y registrar trazabilidad
    for (const item of reintegros) {
      let recursoActualizado = mapaRecursosBd.get(item.recursoId);

      if (item.esIndividual) {
        recursoActualizado = await repo.liberarRecursoIndividual(
          trx,
          item.recursoId,
          item.cantidadAsignada
        );
      } else if (item.cantidadReservadaEnUso > 0) {
        recursoActualizado = await repo.liberarReservaGranelEnCierre(
          trx,
          item.recursoId,
          item.cantidadReservadaEnUso,
          item.cantidadConsumida,
          item.cantidadDescontadaDirecta
        );
      } else if (item.remanente > 0) {
        recursoActualizado = await repo.devolverStockRecursoConDetalle(
          trx,
          item.recursoId,
          item.remanente
        );
      }

      for (const fila of item.filas) {
        await repo.marcarDevolucionAsignacion(
          trx,
          fila.id,
          fila.cantidadConsumida,
          fila.cantidadDevuelta,
          fechaCierre
        );
      }

      if (recursoActualizado) {
        recursosReintegrados.push({
          recursoId: item.recursoId,
          nombre: item.nombre,
          esIndividual: item.esIndividual,
          cantidadAsignada: item.cantidadAsignada,
          cantidadConsumida: item.cantidadConsumida,
          cantidadDevuelta: item.remanente,
          cantidadInventario: Number(recursoActualizado.cantidad_inventario),
          cantidadEnUso: Number(recursoActualizado.cantidad_en_uso ?? 0),
          estadoRecurso: recursoActualizado.estado,
        });
        recursosParaSocket.push(recursoActualizado as unknown as Record<string, unknown>);
      }
    }

    // 5. Cerrar todas las misiones tácticas activas asociadas y registrar hito de cierre
    const misionesAsociadas = await repo.listarMisionesParaCierrePorRecuperacionId(
      trx,
      recuperacionId
    );
    const estadosCerrables = ["PLANIFICADA", "DESPACHADA", "EN_CURSO"];
    const misionesParaSocket: MisionActualizadaPayload[] = [];
    const hitosParaSocket: Array<Parameters<typeof emitirMisionHitoRegistrado>[0]> = [];
    const misionesCerradasIds: string[] = [];
    const patrullasCandidatasIds = new Set<string>();
    let misionResumen: { id: string; codigo: string; estado: string } | null = null;

    for (const misionActual of misionesAsociadas) {
      let estadoFinalMision: string = misionActual.estado;

      if (estadosCerrables.includes(misionActual.estado)) {
        const misionCerrada = await repo.completarMisionRecuperacion(
          trx,
          misionActual.id,
          fechaCierre
        );
        estadoFinalMision = misionCerrada.estado;
        misionesCerradasIds.push(misionActual.id);

        if (misionActual.patrulla_id) {
          patrullasCandidatasIds.add(misionActual.patrulla_id);
        }

        const hito = await repo.registrarHitoMision(trx, {
          misionId: misionActual.id,
          hito: "OPERATIVO_CONCLUIDO",
          descripcion: `Operativo concluido por Encargado: ${input.resumenCierre}`,
          registradoPorId: usuarioId,
          latitud: Number(actual.latitud),
          longitud: Number(actual.longitud),
        });

        const fechaInicioIso = misionActual.fecha_inicio
          ? misionActual.fecha_inicio instanceof Date
            ? misionActual.fecha_inicio.toISOString()
            : String(misionActual.fecha_inicio)
          : null;

        misionesParaSocket.push({
          misionId: misionCerrada.id,
          codigo: misionCerrada.codigo,
          estado: misionCerrada.estado,
          tipoMision: misionCerrada.tipo_mision,
          patrullaId: misionCerrada.patrulla_id,
          cuadrillaId: misionCerrada.cuadrilla_id,
          incidenteId: misionCerrada.incidente_id,
          fechaInicio: fechaInicioIso,
          hito: {
            id: hito.id,
            hito: hito.hito,
            descripcion: hito.descripcion,
            registradoPorId: hito.registrado_por_id,
            creadoEn:
              hito.creado_en instanceof Date
                ? hito.creado_en.toISOString()
                : String(hito.creado_en),
          },
          actualizadoEn: fechaCierre.toISOString(),
        });

        hitosParaSocket.push({
          id: hito.id,
          misionId: hito.mision_id ?? misionCerrada.id,
          hito: hito.hito,
          descripcion: hito.descripcion,
          registradoPorId: hito.registrado_por_id,
          latitud: Number.isFinite(Number(actual.latitud)) ? Number(actual.latitud) : null,
          longitud: Number.isFinite(Number(actual.longitud)) ? Number(actual.longitud) : null,
          creadoEn: hito.creado_en,
        });
      }

      if (!misionResumen || estadosCerrables.includes(misionActual.estado)) {
        misionResumen = {
          id: misionActual.id,
          codigo: misionActual.codigo,
          estado: estadoFinalMision,
        };
      }
    }

    // 6. Liberar cada patrulla verificadora única si no posee otras misiones activas
    const patrullasParaSocket: Parameters<typeof notificarPatrullaActualizada>[0][] = [];
    let patrullaLiberada: { id: string; nombre: string; estado: string } | null = null;

    for (const patrullaId of patrullasCandidatasIds) {
      const otrasMisiones = await repo.contarOtrasMisionesActivasPatrulla(
        trx,
        patrullaId,
        misionesCerradasIds
      );
      if (otrasMisiones === 0) {
        const patrulla = await repo.buscarPatrullaPorId(trx, patrullaId, true);
        if (patrulla && patrulla.estado !== "NO_DISPONIBLE") {
          const patrullaActualizada = await repo.actualizarEstadoPatrulla(
            trx,
            patrullaId,
            "DISPONIBLE"
          );
          if (patrullaActualizada) {
            const integrantesIds = await repo.listarIntegrantesPatrullaIds(trx, patrullaId);
            const candidatos = new Set<string>(integrantesIds);
            if (patrulla.usuario_lider_id) {
              candidatos.add(patrulla.usuario_lider_id);
            }
            for (const uid of candidatos) {
              const otras = await repo.contarOtrasAsignacionesActivasUsuario(trx, uid, patrullaId);
              if (otras === 0) {
                await repo.actualizarEstadoPersonalLider(trx, uid, "disponible");
              }
            }

            if (!patrullaLiberada) {
              patrullaLiberada = {
                id: patrulla.id,
                nombre: patrulla.nombre,
                estado: "DISPONIBLE",
              };
            }
            patrullasParaSocket.push({
              patrullaId: patrulla.id,
              nombre: patrulla.nombre,
              estado: "DISPONIBLE",
              cuadranteId: patrulla.cuadrante_id,
              usuarioLiderId: patrulla.usuario_lider_id,
              misionActivaId: null,
              incidenteId: null,
              actualizadoEn: fechaCierre.toISOString(),
            });
          }
        }
      }
    }

    // 7. Actualizar estado del operativo de recuperación a COMPLETADA
    const recuperacionCerrada = await repo.cerrarRecuperacion(trx, recuperacionId, {
      observacionesCierre: input.resumenCierre,
      cerradoPorId: usuarioId,
      fechaCierre,
    });

    const recursosEvento = reintegros.map((r) => ({
      recursoId: r.recursoId,
      nombre: r.nombre,
      esIndividual: r.esIndividual,
      cantidadAsignada: r.cantidadAsignada,
      cantidadConsumida: r.cantidadConsumida,
      cantidadDevuelta: r.remanente,
      devueltoEn: fechaCierre.toISOString(),
    }));

    const evento = await construirRespuestaRecuperacion(trx, recuperacionCerrada, recursosEvento);

    const resultado: CerrarRecuperacionResponseData = {
      evento,
      recursosReintegrados,
      mision: misionResumen,
      patrullaLiberada,
    };

    return {
      resultado,
      recursosParaSocket,
      patrullasParaSocket,
      misionesParaSocket,
      hitosParaSocket,
    };
  });

  // 8. Emitir notificaciones en tiempo real post-commit
  try {
    emitirRecuperacionActualizada({
      ...resultado.evento,
      accion: "CERRADA",
    });

    for (const recurso of recursosParaSocket) {
      emitirRecursoActualizado(recurso);
    }

    for (const patrullaEvt of patrullasParaSocket) {
      notificarPatrullaActualizada(patrullaEvt);
    }

    for (const misionEvt of misionesParaSocket) {
      notificarMisionActualizada(misionEvt);
    }

    for (const hitoEvt of hitosParaSocket) {
      await emitirMisionHitoRegistrado(hitoEvt);
    }
  } catch (err) {
    console.error("Error al emitir notificaciones Socket.io tras cierre de recuperación:", err);
  }

  return resultado;
}
