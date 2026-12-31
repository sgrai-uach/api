import { db } from "@/lib/db";
import { descifrarJsonSensible } from "@/lib/security/data-encryption";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { ForbiddenError } from "@/modules/seguridad/auth.errors";
import {
  PERMISO_CREAR_ASISTENCIA_SOCIAL,
  PERMISO_GESTIONAR_FIBE,
  PERMISO_LEER_ASISTENCIA_SOCIAL,
  puedeSupervisarTerreno,
} from "@/modules/seguridad/permisos.constants";
import {
  emitirAsistenciaSocialCreada,
  emitirAsistenciaSocialActualizada,
  notificarIncidenteActualizado,
} from "@/lib/socket";
import { emitirMisionHitoRegistrado } from "@/modules/misiones/mision-hito.service";
import {
  generarSiguienteCodigoAsistenciaSocial,
  insertarEventoAsistenciaSocial,
  listarEventosAsistenciaSocialPaginados,
  contarEventosAsistenciaSocial,
  finalizarCasoSocialRepo,
  asignarAsistenteSocialEventoRepo,
  derivarIncidenteAAsistenciaSocialRepo,
  registrarFichaFibeRepo,
  buscarEventoAsistenciaSocialPorId,
  AsistenteSocialRepoError,
  type FilaEventoAsistenciaSocialConRelaciones,
  type DatosInsertarEventoAsistenciaSocialRepo,
} from "./asistencia-social.repository";
import { obtenerEstadoEventoAtp } from "./evento-atp.repository";
import {
  CasoSocialIdParamSchema,
  CrearEventoAsistenciaSocialInputSchema,
  FinalizarCasoSocialInputSchema,
  ListarEventosAsistenciaSocialQuerySchema,
  AsignarAsistenteSocialInputSchema,
  DerivarAsistenciaSocialIncidenteInputSchema,
  RegistrarFichaFibeInputSchema,
  DetallesEvaluacionSocialSchema,
  type CrearEventoAsistenciaSocialInput,
  type FinalizarCasoSocialInput,
  type ListarEventosAsistenciaSocialQuery,
  type AsignarAsistenteSocialInput,
  type DerivarAsistenciaSocialIncidenteInput,
  type DerivarAsistenciaSocialIncidenteResponse,
  type RegistrarFichaFibeInput,
  type EventoAsistenciaSocialResponse,
  type ListarEventosAsistenciaSocialResponse,
  type PrioridadEventoAsistenciaSocial,
  type EstadoEventoAsistenciaSocial,
  type DetallesEvaluacionSocial,
  type FamiliaAfectadaSocial,
  type NivelDanoViviendaFibe,
} from "./asistencia-social.schema";
import { DatosFichaFibeSchema, type DatosFichaFibe } from "./fibe.schema";
import {
  construirDatosFibeFallbackParaPdf,
  construirNombreArchivoFichaFibePdf,
  generarPdfFichaFibeOficial,
} from "./fibe.pdf";
import {
  extraerContactoPrincipalDesdeFamilias,
  normalizarIntegrantesFamilia,
  resumirIntegrantesFamilia,
} from "@/modules/shared/familia-afectada.schema";
import {
  normalizarRutSiValido,
  normalizarTelefonoSiValido,
} from "@/lib/shared/chilean-formats";

export class EventoAsistenciaSocialNotFoundError extends Error {
  constructor(message = "El evento de asistencia social solicitado no existe.") {
    super(message);
    this.name = "EventoAsistenciaSocialNotFoundError";
  }
}

export class AsistenteSocialNotFoundError extends Error {
  constructor(message = "El asistente social especificado no existe.") {
    super(message);
    this.name = "AsistenteSocialNotFoundError";
  }
}

export class EstadoEventoAsistenciaSocialInvalidoError extends Error {
  constructor(message = "El evento de asistencia social no se encuentra en estado PENDIENTE.") {
    super(message);
    this.name = "EstadoEventoAsistenciaSocialInvalidoError";
  }
}

export class AsistenteSocialNoDisponibleError extends Error {
  constructor(message = "El usuario seleccionado no tiene rol ASISTENTE_SOCIAL o no está disponible.") {
    super(message);
    this.name = "AsistenteSocialNoDisponibleError";
  }
}

export class CuadranteNotFoundError extends Error {
  constructor(message = "El cuadrante especificado no existe.") {
    super(message);
    this.name = "CuadranteNotFoundError";
  }
}

export class IncidenteNotFoundError extends Error {
  constructor(message = "El incidente especificado no existe.") {
    super(message);
    this.name = "IncidenteNotFoundError";
  }
}

export class IncidenteNoEncontradoError extends Error {
  constructor(message = "El incidente especificado no existe.") {
    super(message);
    this.name = "IncidenteNoEncontradoError";
  }
}

export class IncidenteNoElegibleAsistenciaSocialError extends Error {
  constructor(
    message = "El incidente debe estar en estado RESUELTO y registrar afectación o marca de asistencia social."
  ) {
    super(message);
    this.name = "IncidenteNoElegibleAsistenciaSocialError";
  }
}

export class EventoAsistenciaSocialEnProcesoError extends Error {
  constructor(
    message = "El incidente ya posee un evento de asistencia social en evaluación FIBE o finalizado."
  ) {
    super(message);
    this.name = "EventoAsistenciaSocialEnProcesoError";
  }
}

export class FolioFibeDuplicadoError extends Error {
  constructor(
    message = "El folio oficial de Ficha FIBE ya se encuentra registrado en otro expediente."
  ) {
    super(message);
    this.name = "FolioFibeDuplicadoError";
  }
}

export class DatosFichaFibeInconsistentesError extends Error {
  constructor(
    message = "Los datos de la Ficha FIBE son inconsistentes con el desglose familiar."
  ) {
    super(message);
    this.name = "DatosFichaFibeInconsistentesError";
  }
}

export class FichaFibeNoRegistradaError extends Error {
  constructor(
    message = "El caso de asistencia social aún no cuenta con una Ficha FIBE registrada."
  ) {
    super(message);
    this.name = "FichaFibeNoRegistradaError";
  }
}

export class EventoAsistenciaSocialIncidenteDuplicadoError extends Error {
  constructor(
    message = "El incidente especificado ya cuenta con un evento de asistencia social activo."
  ) {
    super(message);
    this.name = "EventoAsistenciaSocialIncidenteDuplicadoError";
  }
}

function esViolacionUnicidadIncidenteAsistenciaSocial(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { code?: unknown; constraint?: unknown; message?: unknown };
  if (e.code !== "23505") return false;
  const constraint = typeof e.constraint === "string" ? e.constraint : "";
  const message = typeof e.message === "string" ? e.message : "";
  return (
    constraint.includes("uq_evento_asistencia_social_incidente_activo") ||
    message.includes("uq_evento_asistencia_social_incidente_activo")
  );
}
/**
 * Deserializa defensivamente la columna JSONB `detalles_evaluacion` desde PostgreSQL.
 * Retorna null cuando el evento fue registrado en modo aproximado o el objeto está vacío.
 */
export function parsearDetallesEvaluacionFila(
  raw: Record<string, unknown> | string | null | undefined
): DetallesEvaluacionSocial | null {
  if (!raw) return null;

  let obj: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "{}") return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return null;
  }

  if (Object.keys(obj as Record<string, unknown>).length === 0) {
    return null;
  }

  const objBase = obj as Record<string, unknown>;
  const objHidratado: Record<string, unknown> = Array.isArray(objBase.familias)
    ? {
        ...objBase,
        familias: objBase.familias.map((fam) => {
          if (!fam || typeof fam !== "object" || Array.isArray(fam)) return fam;
          const famObj = fam as Record<string, unknown>;
          const intNorm = normalizarIntegrantesFamilia(famObj.integrantes);
          if (intNorm.length === 0) return famObj;
          const resInt = resumirIntegrantesFamilia(intNorm);
          return {
            ...famObj,
            ...(famObj.nucleoFamiliarTotal === undefined || famObj.nucleoFamiliarTotal === null
              ? { nucleoFamiliarTotal: resInt.total }
              : {}),
            ...(famObj.cantidadNinos === undefined || famObj.cantidadNinos === null
              ? { cantidadNinos: resInt.ninos }
              : {}),
            ...(famObj.cantidadAdultosMayores === undefined ||
            famObj.cantidadAdultosMayores === null
              ? { cantidadAdultosMayores: resInt.adultosMayores }
              : {}),
          };
        }),
      }
    : objBase;

  const parsed = DetallesEvaluacionSocialSchema.safeParse(objHidratado);
  if (!parsed.success) {
    return null;
  }

  const data = parsed.data;
  const tieneFamilias = Array.isArray(data.familias) && data.familias.length > 0;
  const tieneContadores =
    (data.cantidadNinos ?? 0) > 0 ||
    (data.cantidadAdultosMayores ?? 0) > 0 ||
    (data.personasDiscapacitadas ?? 0) > 0 ||
    (data.personasElectrodependientes ?? 0) > 0 ||
    (data.mascotasAfectadas ?? 0) > 0;

  if (
    !tieneFamilias &&
    !tieneContadores &&
    !data.nivelCompromisoVivienda &&
    !data.danosEstimados
  ) {
    return null;
  }

  return data;
}

/**
 * Consolida los totales de personas/familias y el objeto `detallesEvaluacion` en el servidor.
 * Regla de negocio: si se ingresan familias en `familias[]`, sus totales descartan y sobrescriben
 * cualquier estimación aproximada previa en `personasAfectadas` y `familiasAfectadas`.
 */
export function consolidarEvaluacionSocialParaPersistencia(
  personasAproximadas: number,
  familiasAproximadas: number,
  detalles?: DetallesEvaluacionSocial | null
): {
  personasAfectadas: number;
  familiasAfectadas: number;
  detallesEvaluacion: DetallesEvaluacionSocial | null;
} {
  if (!detalles) {
    return {
      personasAfectadas: personasAproximadas,
      familiasAfectadas: familiasAproximadas,
      detallesEvaluacion: null,
    };
  }

  const nivelCompromiso = detalles.nivelCompromisoVivienda ?? null;
  const danos = detalles.danosEstimados?.trim() || null;
  const familiasEntrada = Array.isArray(detalles.familias) ? detalles.familias : [];

  if (familiasEntrada.length > 0) {
    const familiasLimpias: FamiliaAfectadaSocial[] = familiasEntrada.map((f) => {
      const integrantes = normalizarIntegrantesFamilia(f.integrantes);
      const resumenInt =
        integrantes.length > 0 ? resumirIntegrantesFamilia(integrantes) : null;

      return {
        ...(f.id?.trim() ? { id: f.id.trim() } : {}),
        ...(f.referencia?.trim() ? { referencia: f.referencia.trim() } : {}),
        nucleoFamiliarTotal: resumenInt ? resumenInt.total : Math.trunc(f.nucleoFamiliarTotal),
        cantidadNinos: resumenInt ? resumenInt.ninos : Math.trunc(f.cantidadNinos ?? 0),
        cantidadAdultosMayores: resumenInt
          ? resumenInt.adultosMayores
          : Math.trunc(f.cantidadAdultosMayores ?? 0),
        personasDiscapacitadas: Math.trunc(f.personasDiscapacitadas ?? 0),
        personasElectrodependientes: Math.trunc(f.personasElectrodependientes ?? 0),
        mascotasAfectadas: Math.trunc(f.mascotasAfectadas ?? 0),
        ...(f.nivelCompromisoVivienda ? { nivelCompromisoVivienda: f.nivelCompromisoVivienda } : {}),
        ...(f.contactoNombre?.trim() ? { contactoNombre: f.contactoNombre.trim() } : {}),
        ...(f.contactoTelefono?.trim()
          ? { contactoTelefono: normalizarTelefonoSiValido(f.contactoTelefono) }
          : {}),
        ...(f.contactoRut?.trim()
          ? { contactoRut: normalizarRutSiValido(f.contactoRut) }
          : {}),
        ...(integrantes.length > 0 ? { integrantes } : {}),
      };
    });

    const totales = familiasLimpias.reduce(
      (acc, fam) => ({
        nucleoFamiliarTotal: acc.nucleoFamiliarTotal + fam.nucleoFamiliarTotal,
        cantidadNinos: acc.cantidadNinos + fam.cantidadNinos,
        cantidadAdultosMayores: acc.cantidadAdultosMayores + fam.cantidadAdultosMayores,
        personasDiscapacitadas: acc.personasDiscapacitadas + fam.personasDiscapacitadas,
        personasElectrodependientes:
          acc.personasElectrodependientes + fam.personasElectrodependientes,
        mascotasAfectadas: acc.mascotasAfectadas + fam.mascotasAfectadas,
      }),
      {
        nucleoFamiliarTotal: 0,
        cantidadNinos: 0,
        cantidadAdultosMayores: 0,
        personasDiscapacitadas: 0,
        personasElectrodependientes: 0,
        mascotasAfectadas: 0,
      }
    );

    return {
      personasAfectadas: totales.nucleoFamiliarTotal,
      familiasAfectadas: familiasLimpias.length,
      detallesEvaluacion: {
        familias: familiasLimpias,
        familiasAfectadas: familiasLimpias.length,
        ...totales,
        nivelCompromisoVivienda: nivelCompromiso,
        danosEstimados: danos,
      },
    };
  }

  const tieneContadoresSueltos =
    (detalles.cantidadNinos ?? 0) > 0 ||
    (detalles.cantidadAdultosMayores ?? 0) > 0 ||
    (detalles.personasDiscapacitadas ?? 0) > 0 ||
    (detalles.personasElectrodependientes ?? 0) > 0 ||
    (detalles.mascotasAfectadas ?? 0) > 0;

  if (!nivelCompromiso && !danos && !tieneContadoresSueltos) {
    return {
      personasAfectadas: personasAproximadas,
      familiasAfectadas: familiasAproximadas,
      detallesEvaluacion: null,
    };
  }

  return {
    personasAfectadas: personasAproximadas,
    familiasAfectadas: familiasAproximadas,
    detallesEvaluacion: {
      ...(tieneContadoresSueltos
        ? {
            cantidadNinos: Math.trunc(detalles.cantidadNinos ?? 0),
            cantidadAdultosMayores: Math.trunc(detalles.cantidadAdultosMayores ?? 0),
            personasDiscapacitadas: Math.trunc(detalles.personasDiscapacitadas ?? 0),
            personasElectrodependientes: Math.trunc(detalles.personasElectrodependientes ?? 0),
            mascotasAfectadas: Math.trunc(detalles.mascotasAfectadas ?? 0),
          }
        : {}),
      nivelCompromisoVivienda: nivelCompromiso,
      danosEstimados: danos,
    },
  };
}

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
 * Deserializa defensivamente la columna JSONB `datos_fibe` desde PostgreSQL.
 */
export function parsearDatosFibeFila(
  raw: Record<string, unknown> | string | null | undefined
): DatosFichaFibe | null {
  if (!raw) return null;
  let obj: unknown;
  try {
    obj = descifrarJsonSensible<unknown>(raw, "evento_asistencia_social:datos_fibe");
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return null;
  }
  const parsed = DatosFichaFibeSchema.safeParse(obj);
  return parsed.success ? parsed.data : null;
}

/**
 * Mapea una fila de base de datos relacional al formato canónico de respuesta de la API.
 */
export function mapearFilaEventoAsistenciaSocial(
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
    cuadranteId: fila.cuadrante_id ?? null,
    cuadranteNombre: fila.cuadrante_nombre ?? null,
    incidenteId: fila.incidente_id ?? null,
    ...(fila.incidente_codigo !== undefined
      ? { incidenteCodigo: fila.incidente_codigo ?? null }
      : {}),
    eventoAtpId: fila.evento_atp_id ?? null,
    asistenteSocialId: fila.asistente_social_id ?? null,
    asistenteSocialNombre: fila.asistente_social_nombre ?? null,
    detallesEvaluacion: parsearDetallesEvaluacionFila(fila.detalles_evaluacion),
    ...(fila.datos_fibe !== undefined
      ? { datosFibe: parsearDatosFibeFila(fila.datos_fibe) }
      : {}),
    ...(fila.folio_fibe !== undefined ? { folioFibe: fila.folio_fibe ?? null } : {}),
    ...(fila.nivel_dano_vivienda !== undefined
      ? {
          nivelDanoVivienda:
            fila.nivel_dano_vivienda === "GRAVE_INHABITABLE"
              ? ("MAYOR_NO_HABITABLE" as NivelDanoViviendaFibe)
              : fila.nivel_dano_vivienda === "SIN_DANO"
                ? ("NO_AFECTADA" as NivelDanoViviendaFibe)
                : ((fila.nivel_dano_vivienda as NivelDanoViviendaFibe | null) ?? null),
        }
      : {}),
    ...(fila.observaciones_fibe !== undefined
      ? { observacionesFibe: fila.observaciones_fibe ?? null }
      : {}),
    ...(fila.fibe_registrada_en !== undefined
      ? {
          fibeRegistradaEn: fila.fibe_registrada_en
            ? fila.fibe_registrada_en instanceof Date
              ? fila.fibe_registrada_en.toISOString()
              : new Date(fila.fibe_registrada_en).toISOString()
            : null,
        }
      : {}),
    ...(fila.fibe_registrada_por_id !== undefined
      ? { fibeRegistradaPorId: fila.fibe_registrada_por_id ?? null }
      : {}),
    creadoPor: {
      id: fila.creado_por_id,
      nombre: fila.creado_por_nombre ?? "Encargado de Operaciones",
    },
    asignadoPor: fila.asignado_por_id
      ? {
          id: fila.asignado_por_id,
          nombre: fila.asignado_por_nombre ?? "Encargado de Operaciones",
        }
      : null,
    asignadoEn: fila.asignado_en
      ? fila.asignado_en instanceof Date
        ? fila.asignado_en.toISOString()
        : new Date(fila.asignado_en).toISOString()
      : null,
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
 * Servicio para registrar un evento excepcional de asistencia social (H28 / H31 Opción A).
 * - Restringido al rol Encargado (y Administrador) mediante el permiso asistencia_social:crear.
 * - Soporta la creación de eventos sin asociación obligatoria a un incidente.
 * - Soporta asignación opcional inmediata a un asistente social disponible al crear.
 * - Persiste `detallesEvaluacion` y descarta la aproximación cuando se especifican familias.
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

  // 3. Consolidar evaluación demográfica y descartar aproximación si existen familias desglosadas
  const evaluacionConsolidada = consolidarEvaluacionSocialParaPersistencia(
    datosValidados.personasAfectadas,
    datosValidados.familiasAfectadas,
    datosValidados.detallesEvaluacion
  );

  // 4. Preparar datos base (si hay familias, descartar contacto general aproximado y sincronizar raíz desde primera familia con contacto)
  const tieneFamiliasDesglosadas =
    (evaluacionConsolidada.detallesEvaluacion?.familias?.length ?? 0) > 0;
  const contactoDesdeFamilias = tieneFamiliasDesglosadas
    ? extraerContactoPrincipalDesdeFamilias(
        evaluacionConsolidada.detallesEvaluacion?.familias
      )
    : null;

  // 5. Validar Evento ATP, generar código y persistir dentro de una única transacción (H60 / H31 / HU-25)
  let respuesta: EventoAsistenciaSocialResponse;
  try {
    respuesta = await db.transaction().execute(async (trx) => {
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

      const codigo = await generarSiguienteCodigoAsistenciaSocial(trx);

      const datosParaInsertar: DatosInsertarEventoAsistenciaSocialRepo = {
        codigo,
        descripcion: datosValidados.descripcion,
        tipoAfectacion: datosValidados.tipoAfectacion,
        personasAfectadas: evaluacionConsolidada.personasAfectadas,
        familiasAfectadas: evaluacionConsolidada.familiasAfectadas,
        direccionTexto: datosValidados.direccionTexto,
        latitud: datosValidados.latitud,
        longitud: datosValidados.longitud,
        prioridad: datosValidados.prioridad,
        contactoNombre: tieneFamiliasDesglosadas
          ? contactoDesdeFamilias!.contactoNombre
          : datosValidados.contactoNombre,
        contactoTelefono: (() => {
          const tel = tieneFamiliasDesglosadas
            ? contactoDesdeFamilias!.contactoTelefono
            : datosValidados.contactoTelefono;
          return tel ? normalizarTelefonoSiValido(tel) : tel;
        })(),
        contactoRut: (() => {
          const r = tieneFamiliasDesglosadas
            ? contactoDesdeFamilias!.contactoRut
            : datosValidados.contactoRut;
          return r ? normalizarRutSiValido(r) : r;
        })(),
        cuadranteId: datosValidados.cuadranteId,
        incidenteId: datosValidados.incidenteId ?? null,
        eventoAtpId: datosValidados.eventoAtpId ?? null,
        asistenteSocialId: datosValidados.asistenteSocialId ?? null,
        detallesEvaluacion: evaluacionConsolidada.detallesEvaluacion,
        creadoPorId: usuario.id,
      };

      const filaInsertada = await insertarEventoAsistenciaSocial(datosParaInsertar, trx);
      return mapearFilaEventoAsistenciaSocial(filaInsertada);
    });
  } catch (err) {
    if (err instanceof AsistenteSocialRepoError) {
      if (err.motivo === "INCIDENTE_YA_TIENE_EVENTO_ACTIVO") {
        throw new EventoAsistenciaSocialIncidenteDuplicadoError(err.message);
      }
      if (err.motivo === "ASISTENTE_NO_ENCONTRADO") {
        throw new AsistenteSocialNotFoundError(err.message);
      }
      if (err.motivo === "CUADRANTE_NO_ENCONTRADA") {
        throw new CuadranteNotFoundError(err.message);
      }
      if (err.motivo === "INCIDENTE_NO_ENCONTRADO") {
        throw new IncidenteNotFoundError(err.message);
      }
      throw new AsistenteSocialNoDisponibleError(err.message);
    }
    const pgError = err as { code?: string; constraint?: string };
    if (pgError?.code === "23503") {
      if (pgError.constraint === "evento_asistencia_social_cuadrante_id_fkey") {
        throw new CuadranteNotFoundError();
      }
      if (pgError.constraint === "evento_asistencia_social_incidente_id_fkey") {
        throw new IncidenteNotFoundError();
      }
      if (pgError.constraint === "evento_asistencia_social_asistente_social_id_fkey") {
        throw new AsistenteSocialNotFoundError();
      }
    }

    if (esViolacionUnicidadIncidenteAsistenciaSocial(err)) {
      throw new EventoAsistenciaSocialIncidenteDuplicadoError();
    }

    throw err;
  }

  // 7. Notificar en tiempo real al panel de eventos pendientes y salas operativas (resiliente)
  try {
    emitirAsistenciaSocialCreada(respuesta);
  } catch (socketErr) {
    console.error("[AsistenciaSocial] Error al emitir asistencia_social:creada:", socketErr);
  }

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
  const actor = await verificarPermiso(usuarioId, PERMISO_LEER_ASISTENCIA_SOCIAL);

  const queryValidada = ListarEventosAsistenciaSocialQuerySchema.parse(query);
  const { pagina, limite, ...filtrosBase } = queryValidada;
  const tieneAlcanceGlobal = (actor.permisos ?? []).includes(
    PERMISO_CREAR_ASISTENCIA_SOCIAL
  );
  const filtros = !tieneAlcanceGlobal
    ? { ...filtrosBase, asistenteSocialId: actor.id }
    : filtrosBase;

  // 2. Consultar registros y totalizador en paralelo
  const [filas, total] = await Promise.all([
    listarEventosAsistenciaSocialPaginados(filtros, { pagina, limite }),
    contarEventosAsistenciaSocial(filtros),
  ]);

  const totalPaginas = Math.ceil(total / limite) || 1;

  await registrarAuditoriaSeguridad({
    evento: "FIBE_CONSULTADA",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "EVENTO",
    entidadTipo: "evento_asistencia_social",
    usuarioId: actor.id,
    ruta: "/api/eventos-atp/asistencia-social",
    metodo: "GET",
    codigoHttp: 200,
    detalle: { totalResultados: filas.length, pagina },
  });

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
  const actor = await verificarPermiso(usuarioId, PERMISO_GESTIONAR_FIBE);

  const idValidado = CasoSocialIdParamSchema.parse(id);
  const datosValidados = FinalizarCasoSocialInputSchema.parse(input);
  const observaciones =
    datosValidados.observacionesCierre && datosValidados.observacionesCierre.length > 0
      ? datosValidados.observacionesCierre
      : null;

  const tieneAlcanceGlobal = (actor.permisos ?? []).includes(
    PERMISO_CREAR_ASISTENCIA_SOCIAL
  );
  const filaActualizada = await finalizarCasoSocialRepo(idValidado, observaciones, {
    id: actor.id,
    rol: actor.rol,
    esAlcanceGlobal: tieneAlcanceGlobal,
  });
  const respuesta = mapearFilaEventoAsistenciaSocial(filaActualizada);

  await registrarAuditoriaSeguridad({
    evento: "CASO_SOCIAL_FINALIZADO",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "evento_asistencia_social",
    entidadId: respuesta.id,
    entidadNombre: respuesta.codigo,
    usuarioId: actor.id,
    ruta: `/api/eventos-atp/asistencia-social/${idValidado}/finalizar`,
    metodo: "POST",
    codigoHttp: 200,
  });

  try {
    emitirAsistenciaSocialActualizada(respuesta);
  } catch (error) {
    // El cierre ya fue confirmado por la transacción. Un fallo del transporte
    // en tiempo real no debe convertir la respuesta en un 500 ni revertirlo.
    console.error(
      `[HU-72] No fue posible emitir asistencia_social:actualizada para el caso ${respuesta.id}:`,
      error instanceof Error ? error.message : "error desconocido"
    );
  }

  return respuesta;
}

/**
 * Servicio para asignar un asistente social disponible a un evento en estado PENDIENTE (H31).
 * - Requiere permiso RBAC `asistencia_social:crear`.
 * - Transiciona atómicamente de PENDIENTE a ASIGNADO.
 * - Emite el evento WebSocket `asistencia_social:actualizada` hacia la sala `asistente_social` y Centro de Mando.
 */
export async function asignarAsistenteSocialService(
  eventoId: string,
  input: AsignarAsistenteSocialInput,
  usuarioId: string
): Promise<EventoAsistenciaSocialResponse> {
  // 1. Control de Acceso RBAC: Requiere permiso asistencia_social:crear
  const usuario = await verificarPermiso(usuarioId, PERMISO_CREAR_ASISTENCIA_SOCIAL);

  // 2. Validar entrada
  const datosValidados = AsignarAsistenteSocialInputSchema.parse(input);

  // 3. Ejecutar asignación atómica en repositorio
  const resultado = await asignarAsistenteSocialEventoRepo(
    eventoId,
    datosValidados.asistenteSocialId,
    usuario.id
  );

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case "EVENTO_NO_ENCONTRADO":
        throw new EventoAsistenciaSocialNotFoundError();
      case "ASISTENTE_NO_ENCONTRADO":
        throw new AsistenteSocialNotFoundError();
      case "ESTADO_INVALIDO":
        throw new EstadoEventoAsistenciaSocialInvalidoError(resultado.detalle);
      case "ASISTENTE_NO_ELEGIBLE":
        throw new AsistenteSocialNoDisponibleError(resultado.detalle);
    }
  }

  const respuesta = mapearFilaEventoAsistenciaSocial(resultado.evento);

  // 4. Emitir notificación WebSocket hacia sala asistente_social y Centro de Mando (resiliente)
  try {
    emitirAsistenciaSocialActualizada(respuesta);
  } catch (socketErr) {
    console.error("[AsistenciaSocial] Error al emitir asistencia_social:actualizada:", socketErr);
  }

  return respuesta;
}


function parsearMetadatosHitoDefensivo(
  raw: Record<string, unknown> | string | null | undefined
): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw;
  }
  return null;
}

/**
 * Servicio para derivar un incidente RESUELTO con afectación a personas o marca social
 * hacia Asistencia Social, creando o actualizando su registro en `evento_asistencia_social`
 * en estado `ASIGNADO` (HU-25), registrando trazabilidad en `mision_hito` y emitiendo
 * eventos en tiempo real vía Socket.io.
 */
export async function derivarIncidenteAAsistenciaSocialService(
  incidenteId: string,
  input: DerivarAsistenciaSocialIncidenteInput,
  usuarioId: string
): Promise<DerivarAsistenciaSocialIncidenteResponse> {
  // 1. Control de Acceso RBAC: Requiere permiso asistencia_social:crear
  const usuario = await verificarPermiso(usuarioId, PERMISO_CREAR_ASISTENCIA_SOCIAL);

  // 2. Validar payload de entrada
  const datosValidados = DerivarAsistenciaSocialIncidenteInputSchema.parse(input);

  // 3. Ejecutar derivación atómica en repositorio Kysely
  const resultado = await derivarIncidenteAAsistenciaSocialRepo({
    incidenteId,
    asistenteSocialId: datosValidados.asistenteSocialId,
    usuarioId: usuario.id,
    observaciones: datosValidados.observaciones ?? null,
    prioridad: datosValidados.prioridad,
  });

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case "INCIDENTE_NO_ENCONTRADO":
        throw new IncidenteNoEncontradoError(resultado.detalle);
      case "ASISTENTE_NO_ENCONTRADO":
        throw new AsistenteSocialNotFoundError(resultado.detalle);
      case "ASISTENTE_NO_ELEGIBLE":
        throw new AsistenteSocialNoDisponibleError(resultado.detalle);
      case "EVENTO_EN_PROCESO_O_FINALIZADO":
        throw new EventoAsistenciaSocialEnProcesoError(resultado.detalle);
      case "EVENTO_YA_ASIGNADO":
        throw new EventoAsistenciaSocialIncidenteDuplicadoError(resultado.detalle);
      case "INCIDENTE_NO_RESUELTO":
      case "INCIDENTE_SIN_AFECTACION_SOCIAL":
        throw new IncidenteNoElegibleAsistenciaSocialError(resultado.detalle);
    }
  }

  const eventoDto = mapearFilaEventoAsistenciaSocial(resultado.evento);

  const hitoDto = resultado.hito
    ? {
        id: resultado.hito.id,
        misionId: resultado.hito.mision_id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registrado_por_id ?? null,
        metadatos: parsearMetadatosHitoDefensivo(resultado.hito.metadatos),
        creadoEn:
          resultado.hito.creado_en instanceof Date
            ? resultado.hito.creado_en.toISOString()
            : new Date(resultado.hito.creado_en).toISOString(),
      }
    : null;

  // 4. Notificaciones en tiempo real (CA-5): sala asistente_social y encargado
  emitirAsistenciaSocialCreada(eventoDto);
  if (resultado.accion === "ACTUALIZADO") {
    emitirAsistenciaSocialActualizada(eventoDto);
  }

  const incidenteActualizadoIso =
    resultado.incidente.actualizado_en instanceof Date
      ? resultado.incidente.actualizado_en.toISOString()
      : new Date(resultado.incidente.actualizado_en).toISOString();

  notificarIncidenteActualizado({
    id: resultado.incidente.id,
    codigo: resultado.incidente.codigo,
    nuevoEstado: resultado.incidente.estado,
    prioridad: resultado.incidente.prioridad,
    requiereAsistenciaSocial: true,
    actualizadoEn: incidenteActualizadoIso,
    eventoAsistenciaSocial: {
      id: eventoDto.id,
      codigo: eventoDto.codigo,
      estado: eventoDto.estado,
      asistenteSocialId: eventoDto.asistenteSocialId,
      asistenteSocialNombre: eventoDto.asistenteSocialNombre,
      personasAfectadas: eventoDto.personasAfectadas,
      familiasAfectadas: eventoDto.familiasAfectadas,
      prioridad: eventoDto.prioridad,
      actualizadoEn: eventoDto.actualizadoEn,
    },
    hitoDerivacionSocial: hitoDto,
  });

  if (hitoDto && resultado.hito) {
    try {
      await emitirMisionHitoRegistrado({
        id: hitoDto.id,
        misionId: hitoDto.misionId,
        hito: hitoDto.hito,
        descripcion: hitoDto.descripcion,
        registradoPorId: hitoDto.registradoPorId,
        latitud: resultado.hito.latitud ?? null,
        longitud: resultado.hito.longitud ?? null,
        metadatos: hitoDto.metadatos ?? null,
        creadoEn: hitoDto.creadoEn,
      });
    } catch (socketError) {
      console.error(
        "Error no bloqueante al emitir evento WebSocket mision:hito_registrado tras derivación FIBE:",
        socketError
      );
    }
  }

  const message =
    resultado.accion === "CREADO"
      ? "Incidente derivado a Asistencia Social y profesional asignado para levantamiento de ficha FIBE."
      : "Asignación de Asistencia Social actualizada para el incidente resuelto (FIBE / DGRD).";

  return {
    message,
    accion: resultado.accion,
    data: eventoDto,
    hito: hitoDto,
  };
}

/**
 * Servicio para registrar o actualizar los datos oficiales de la Ficha Básica de Emergencia (FIBE)
 * de un caso de asistencia social (HU-71).
 * - Exige permiso RBAC `asistencia_social:fibe:gestionar`.
 * - Valida unicidad de `folio_fibe` y transiciona el estado a `EN_EVALUACION_FIBE`.
 * - Emite evento WebSocket `asistencia_social:actualizada`.
 */
export async function registrarFichaFibeService(
  eventoId: string,
  input: RegistrarFichaFibeInput,
  usuarioId: string
): Promise<EventoAsistenciaSocialResponse> {
  // 1. Control de Acceso RBAC: Requiere permiso asistencia_social:fibe:gestionar
  const usuario = await verificarPermiso(usuarioId, PERMISO_GESTIONAR_FIBE);
  const esAdmin = puedeSupervisarTerreno(usuario.permisos);

  // 2. Validar payload de entrada
  const datosValidados = RegistrarFichaFibeInputSchema.parse(input);

  // 3. Ejecutar registro atómico en repositorio Kysely
  const resultado = await registrarFichaFibeRepo({
    eventoId,
    folioFibe: datosValidados.folioFibe,
    personasAfectadas: datosValidados.personasAfectadas,
    nivelDanoVivienda: datosValidados.nivelDanoVivienda,
    observacionesSociales: datosValidados.observacionesSociales,
    integrantes: datosValidados.integrantes,
    familias: datosValidados.familias,
    datosFibe: datosValidados.datosFibe,
    usuarioId: usuario.id,
    esAdmin,
  });

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case "EVENTO_NO_ENCONTRADO":
        throw new EventoAsistenciaSocialNotFoundError(resultado.detalle);
      case "NO_ASIGNADO_AL_USUARIO":
        throw new ForbiddenError(resultado.detalle);
      case "ESTADO_INVALIDO":
        throw new EstadoEventoAsistenciaSocialInvalidoError(resultado.detalle);
      case "FOLIO_DUPLICADO":
        throw new FolioFibeDuplicadoError(resultado.detalle);
      case "DATOS_INCONSISTENTES":
        throw new DatosFichaFibeInconsistentesError(resultado.detalle);
    }
  }

  const respuesta = mapearFilaEventoAsistenciaSocial(resultado.evento);

  await registrarAuditoriaSeguridad({
    evento: "FIBE_ACTUALIZADA",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "evento_asistencia_social",
    entidadId: respuesta.id,
    entidadNombre: respuesta.codigo,
    usuarioId: usuario.id,
    ruta: `/api/eventos-atp/asistencia-social/${eventoId}/fibe`,
    metodo: "PUT",
    codigoHttp: 200,
    detalle: { folioFibe: respuesta.folioFibe ?? null },
  });

  // 4. Emitir notificación WebSocket hacia salas correspondientes (resiliente)
  try {
    emitirAsistenciaSocialActualizada(respuesta);
  } catch (socketErr) {
    console.error(
      "[AsistenciaSocial] Error al emitir asistencia_social:actualizada tras FIBE:",
      socketErr
    );
  }

  return respuesta;
}

export interface ResultadoExportacionPdfFibe {
  buffer: Buffer;
  nombreArchivo: string;
  folioFibe: string;
  codigo: string;
}

/**
 * Genera el PDF oficial de la Ficha Básica de Emergencia (FIBE) para un caso
 * de asistencia social que ya tenga folio FIBE registrado.
 * - Exige permiso RBAC `asistencia_social:leer`.
 * - Aplica aislamiento por asignación para el rol `Asistente Social`.
 */
export async function exportarFichaFibePdfService(
  eventoId: string,
  usuarioId: string,
  meta?: { ip?: string | null; userAgent?: string | null }
): Promise<ResultadoExportacionPdfFibe> {
  const actor = await verificarPermiso(usuarioId, PERMISO_LEER_ASISTENCIA_SOCIAL);

  const fila = await buscarEventoAsistenciaSocialPorId(eventoId);
  if (!fila) {
    throw new EventoAsistenciaSocialNotFoundError();
  }

  const tieneAlcanceGlobal = (actor.permisos ?? []).includes(
    PERMISO_CREAR_ASISTENCIA_SOCIAL
  );
  if (
    !tieneAlcanceGlobal &&
    fila.asistente_social_id !== actor.id
  ) {
    throw new ForbiddenError(
      "No está autorizado para descargar la Ficha FIBE de un caso asignado a otro profesional."
    );
  }

  const folioFibe = fila.folio_fibe?.trim() ?? "";
  if (!folioFibe) {
    throw new FichaFibeNoRegistradaError(
      `El caso social '${fila.codigo}' aún no tiene una Ficha FIBE registrada para descargar en PDF.`
    );
  }

  const eventoDto = mapearFilaEventoAsistenciaSocial(fila);
  const datosFibe =
    eventoDto.datosFibe ??
    construirDatosFibeFallbackParaPdf({
      codigo: eventoDto.codigo,
      descripcion: eventoDto.descripcion,
      direccionTexto: eventoDto.direccionTexto,
      personasAfectadas: eventoDto.personasAfectadas,
      contactoNombre: eventoDto.contactoNombre,
      contactoTelefono: eventoDto.contactoTelefono,
      contactoRut: eventoDto.contactoRut,
      cuadranteNombre: eventoDto.cuadranteNombre,
      nivelDanoVivienda: eventoDto.nivelDanoVivienda,
      observacionesFibe: eventoDto.observacionesFibe,
      asistenteSocialNombre: eventoDto.asistenteSocialNombre,
      creadoEn: eventoDto.creadoEn,
      fibeRegistradaEn: eventoDto.fibeRegistradaEn,
    });

  const buffer = generarPdfFichaFibeOficial({
    folioFibe,
    datosFibe,
  });
  const nombreArchivo = construirNombreArchivoFichaFibePdf(folioFibe, eventoDto.codigo);

  await registrarAuditoriaSeguridad({
    evento: "FIBE_PDF_EXPORTADA",
    severidad: "INFO",
    modulo: "REPORTES",
    accion: "EXPORTAR",
    entidadTipo: "evento_asistencia_social",
    entidadId: eventoDto.id,
    entidadNombre: eventoDto.codigo,
    resumen: `Descarga PDF oficial de Ficha FIBE (${eventoDto.codigo})`,
    usuarioId: actor.id,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
    ruta: `/api/eventos-atp/asistencia-social/${eventoId}/fibe/pdf`,
    metodo: "GET",
    codigoHttp: 200,
    detalle: { folioFibe, codigo: eventoDto.codigo },
  });

  return {
    buffer,
    nombreArchivo,
    folioFibe,
    codigo: eventoDto.codigo,
  };
}
