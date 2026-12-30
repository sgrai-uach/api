import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import {
  listarIncidentesPaginadosRepo,
  obtenerIncidenteDetallePorIdRepo,
} from "./incidente-kanban.repository";
import type {
  ListarIncidentesQuery,
  ListarIncidentesResponse,
  IncidenteDetalle,
  IncidenteResumen,
  MisionDetalle,
} from "./incidente-kanban.schema";
import type { EstadoNotificacionMision } from "@/modules/misiones/notificacion-mision.schema";
import type {
  EventoAsistenciaSocialResumen,
  EstadoEventoAsistenciaSocial,
  PrioridadEventoAsistenciaSocial,
} from "@/modules/eventos-atp/asistencia-social.schema";

function parsearEventoAsistenciaSocialResumen(
  raw: Record<string, unknown> | string | null | undefined
): EventoAsistenciaSocialResumen | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return null;
  }
  const data = obj as Record<string, unknown>;
  if (typeof data.id !== "string" || typeof data.codigo !== "string") {
    return null;
  }
  const actualizadoRaw = data.actualizadoEn;
  const actualizadoEn =
    actualizadoRaw instanceof Date
      ? actualizadoRaw.toISOString()
      : typeof actualizadoRaw === "string" && actualizadoRaw.trim() !== ""
        ? new Date(actualizadoRaw).toISOString()
        : new Date().toISOString();

  return {
    id: data.id,
    codigo: data.codigo,
    estado: String(data.estado ?? "PENDIENTE") as EstadoEventoAsistenciaSocial,
    asistenteSocialId:
      typeof data.asistenteSocialId === "string" ? data.asistenteSocialId : null,
    asistenteSocialNombre:
      typeof data.asistenteSocialNombre === "string" ? data.asistenteSocialNombre : null,
    personasAfectadas: Number(data.personasAfectadas ?? 0),
    familiasAfectadas: Number(data.familiasAfectadas ?? 0),
    prioridad: String(data.prioridad ?? "MEDIA") as PrioridadEventoAsistenciaSocial,
    actualizadoEn,
  };
}

function parsearMetadatosHitoIncidente(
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

export function enmascararNombreInformante(nombre: string | null): string | null {
  if (!nombre) return null;
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return null;
  return partes.map((p) => `${p[0]}***`).join(" ");
}

/**
 * Obtiene la lista paginada de incidentes para el tablero Kanban con sus metadatos de paginación.
 */
export async function listarIncidentesKanbanService(
  filtros: ListarIncidentesQuery,
  opciones: ObtenerDetalleIncidenteOpciones = {}
): Promise<ListarIncidentesResponse> {
  const { filas, total } = opciones.excluirReportados
    ? await listarIncidentesPaginadosRepo(filtros, undefined, {
        excluirReportados: true,
      })
    : await listarIncidentesPaginadosRepo(filtros);
  const meta = buildPaginationMeta(total, filtros.page, filtros.limit);
  const enmascarar = opciones.enmascararPii === true;

  const data: IncidenteResumen[] = filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    codigoSeguimiento: fila.codigo_seguimiento,
    tipoAfectacion: fila.tipo_afectacion,
    descripcion: fila.descripcion,
    direccion: fila.direccion_texto,
    latitud: Number(fila.latitud),
    longitud: Number(fila.longitud),
    estado: (fila.estado?.toUpperCase() || "REPORTADO") as IncidenteResumen["estado"],
    prioridad: fila.prioridad as IncidenteResumen["prioridad"],
    prioridadSugerida: (fila.prioridad_sugerida as IncidenteResumen["prioridadSugerida"]) ?? null,
    justificacionPrioridad: fila.justificacion_prioridad ?? null,
    totalReportesTerreno: Number(fila.total_reportes_terreno ?? 0),
    requiereAsistenciaSocial: Boolean(fila.requiere_asistencia_social),
    personasAfectadas: Number(fila.personas_afectadas ?? 0),
    eventoAsistenciaSocial: parsearEventoAsistenciaSocialResumen(
      fila.evento_asistencia_social_resumen
    ),
    fechaCierre: fila.fecha_cierre
      ? typeof fila.fecha_cierre === "string"
        ? fila.fecha_cierre
        : new Date(fila.fecha_cierre).toISOString()
      : null,
    motivoNoAbordable: fila.motivo_no_abordable ?? null,
    dictamenTerreno:
      (fila.dictamen_terreno as IncidenteResumen["dictamenTerreno"]) ?? null,
    fuenteOrigen: fila.fuente_origen,
    informanteNombre: enmascarar
      ? enmascararNombreInformante(fila.informante_nombre)
      : fila.informante_nombre,
    cuadranteNombre: fila.cuadrante_nombre,
    totalMisiones: Number(fila.total_misiones ?? 0),
    eventoAtpId: fila.evento_atp_id ?? null,
    tieneMisionDespachada: Boolean(fila.tiene_mision_despachada),
    tieneMisionEnCurso: Boolean(fila.tiene_mision_en_curso),
    cuadrillaAceptada: Boolean(fila.cuadrilla_aceptada),
    cuadrillaEnTerreno: Boolean(fila.cuadrilla_en_terreno),
    ...(fila.trazabilidad_notificacion
      ? {
          trazabilidadNotificacion:
            fila.trazabilidad_notificacion as EstadoNotificacionMision,
        }
      : {}),
    trazabilidadMisionId: fila.trazabilidad_mision_id ?? null,
    trazabilidadTipoUnidad:
      fila.trazabilidad_tipo_unidad === "CUADRILLA" ||
      fila.trazabilidad_tipo_unidad === "PATRULLA"
        ? fila.trazabilidad_tipo_unidad
        : null,
    verificado: Boolean(fila.verificado),
    faenasCuadrillaCompletadas: Boolean(fila.faenas_cuadrilla_completadas),
    estadoTerrenoFinal: fila.estado_terreno_final ?? null,
    horasHombreRegistradas:
      fila.horas_hombre_registradas !== null &&
      fila.horas_hombre_registradas !== undefined
        ? Number(fila.horas_hombre_registradas)
        : null,
    reclasificadoEnTerreno: Boolean(fila.reclasificado_en_terreno),
    justificacionReclasificacion: fila.justificacion_reclasificacion ?? null,
    apoyoSolicitado: Boolean(fila.apoyo_solicitado),
    requiereCuadrillaAdicional: Boolean(
      fila.apoyo_solicitado && fila.requiere_cuadrilla_adicional
    ),
    detalleApoyoRequerido: fila.detalle_apoyo_requerido ?? null,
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
    message: "Listado de incidentes obtenido exitosamente",
    data,
    meta,
    paginacion: {
      total,
      pagina: filtros.page,
      limite: filtros.limit,
      totalPaginas: meta.totalPages,
      tieneSiguiente: meta.hasNext,
      tieneAnterior: meta.hasPrev,
    },
  };
}

export interface ObtenerDetalleIncidenteOpciones {
  /**
   * Cuando es true (ej. perfiles de solo lectura con `incidentes:leer` sin `incidentes:kanban`),
   * enmascara el RUT y teléfono del informante y omite metadatos telefónicos de Asterisk (H47).
   */
  enmascararPii?: boolean;
  /**
   * Cuando es true (roles restringidos por cuadrante sin permiso de derivación),
   * excluye los incidentes en estado REPORTADO pendientes de derivación.
   */
  excluirReportados?: boolean;
}

/**
 * Enmascara un RUT chileno preservando los dígitos iniciales y el dígito verificador.
 * Ej.: "12.345.678-9" -> "12.***.***-9", "9876543-k" -> "9.***.***-K".
 */
export function enmascararRutInformante(rut: string): string {
  const limpio = rut.trim();
  if (!limpio) return "";

  const sinPuntos = limpio.replace(/\./g, "").replace(/\s+/g, "");
  const partes = sinPuntos.split("-");
  let cuerpo: string;
  let dv: string;

  if (partes.length === 2 && partes[0].length > 0 && partes[1].length > 0) {
    cuerpo = partes[0];
    dv = partes[1].toUpperCase();
  } else if (sinPuntos.length >= 2) {
    cuerpo = sinPuntos.slice(0, -1);
    dv = sinPuntos.slice(-1).toUpperCase();
  } else {
    return "***";
  }

  if (cuerpo.length < 3) {
    return `***-${dv}`;
  }

  if (cuerpo.length <= 6) {
    return `${cuerpo.slice(0, 1)}.***-${dv}`;
  }

  const prefijo = cuerpo.length >= 8 ? cuerpo.slice(0, 2) : cuerpo.slice(0, 1);
  return `${prefijo}.***.***-${dv}`;
}

/**
 * Enmascara un teléfono chileno preservando el prefijo internacional (si aplica) y los últimos 4 dígitos.
 * Ej.: "+56911223344" -> "+56 9 **** 3344", "911223344" -> "**** 3344".
 */
export function enmascararTelefonoInformante(telefono: string | null): string | null {
  if (!telefono) return null;
  const limpio = telefono.trim();
  if (!limpio) return null;

  const digitos = limpio.replace(/\D/g, "");
  if (digitos.length < 4) {
    return "****";
  }

  const ultimosCuatro = digitos.slice(-4);
  if (digitos.startsWith("569") && digitos.length >= 11) {
    return `+56 9 **** ${ultimosCuatro}`;
  }
  if (digitos.startsWith("56") && digitos.length >= 10) {
    return `+56 **** ${ultimosCuatro}`;
  }
  return `**** ${ultimosCuatro}`;
}

/**
 * Obtiene la información exhaustiva de un incidente incluyendo informante, misiones, patrulla, cuadrilla y recursos.
 */
export async function obtenerDetalleIncidenteService(
  id: string,
  opciones?: ObtenerDetalleIncidenteOpciones
): Promise<IncidenteDetalle | null> {
  const resultado = await obtenerIncidenteDetallePorIdRepo(id);
  if (!resultado) {
    return null;
  }

  const {
    incidente,
    misiones,
    recursosAsociados,
    reportesEvaluacionTerreno: reportesRaw = [],
    adjuntosIncidente = [],
    justificacionReclasificacion,
    reclasificacionTipologiaRaw = null,
    eventoAsistenciaSocialRaw = null,
    bitacoraHitosRaw = [],
  } = resultado;

  const tieneVerificacionCompletada = misiones.some(
    (m) => m.tipo_mision === "VERIFICACION" && m.estado === "COMPLETADA"
  );
  const esVerificado = Boolean(
    tieneVerificacionCompletada ||
      justificacionReclasificacion ||
      reportesRaw.length > 0 ||
      incidente.justificacion_prioridad
  );

  const reportesMapeados: NonNullable<IncidenteDetalle["reportesEvaluacionTerreno"]> =
    reportesRaw.map((rep) => {
      const versionReporte = Number(rep.version_reporte ?? 1);
      const esRectificacion = Boolean(rep.es_rectificacion ?? versionReporte > 1);
      const tipoReporte = rep.tipo_reporte ?? undefined;
      const dictamen =
        (rep.dictamen as "REQUIERE_CUADRILLA" | "NO_ABORDABLE" | null | undefined) ??
        null;
      let evaluacionObj: Record<string, unknown> = {};
      if (typeof rep.detalles_evaluacion === "string") {
        try {
          evaluacionObj = JSON.parse(rep.detalles_evaluacion);
        } catch {
          evaluacionObj = {};
        }
      } else if (rep.detalles_evaluacion && typeof rep.detalles_evaluacion === "object") {
        evaluacionObj = rep.detalles_evaluacion;
      }

      const etiquetaReporte =
        tipoReporte === "VERIFICACION_CIERRE"
          ? dictamen === "NO_ABORDABLE"
            ? "Informe Técnico de Verificación (Cierre — No Abordable)"
            : "Informe Técnico de Verificación (Cierre — Requiere Cuadrilla)"
          : tipoReporte === "REPORTE_CUADRILLA"
            ? "Informe Técnico Final de Cuadrilla (Cierre de Misión)"
            : tipoReporte === "SOLICITUD_APOYO"
              ? "Solicitud de Apoyo Adicional en Terreno"
              : esRectificacion
                ? `Reporte de Evaluación #${versionReporte} (Rectificación)`
                : `Reporte de Evaluación #1 (Inicial)`;

      const esReporteCuadrilla = tipoReporte === "REPORTE_CUADRILLA";
      let materialesConsumidosMapeados:
        | Array<{
            recursoId: string;
            nombre: string;
            cantidad: number;
            unidad?: string | null;
            observacion?: string | null;
            stockAnterior?: number;
            stockPosterior?: number;
          }>
        | undefined;
      if (esReporteCuadrilla && rep.materiales_consumidos !== undefined) {
        let rawMat: unknown = rep.materiales_consumidos;
        if (typeof rawMat === "string") {
          try {
            rawMat = JSON.parse(rawMat);
          } catch {
            rawMat = [];
          }
        }
        materialesConsumidosMapeados = Array.isArray(rawMat) ? rawMat : [];
      }

      const evaluadorFallback =
        tipoReporte === "REPORTE_CUADRILLA"
          ? "Funcionario en Terreno"
          : "Patrullero en Terreno";

      const adjuntosMapeados = Array.isArray(rep.adjuntos)
        ? rep.adjuntos.map((adj) => {
            let urlNorm = adj.url;
            if (
              !urlNorm.startsWith("http://") &&
              !urlNorm.startsWith("https://") &&
              !urlNorm.startsWith("/")
            ) {
              urlNorm = `/${urlNorm}`;
            }
            return {
              id: adj.id,
              nombreArchivo: adj.nombre_archivo,
              url: urlNorm,
              tipoMime: adj.tipo_mime,
              tamanoBytes: Number(adj.tamano_bytes),
              creadoEn:
                typeof adj.creado_en === "string"
                  ? adj.creado_en
                  : new Date(adj.creado_en).toISOString(),
            };
          })
        : undefined;

      return {
        id: rep.id,
        misionId: rep.mision_id,
        ...(tipoReporte ? { tipoReporte } : {}),
        ...(rep.dictamen !== undefined ? { dictamen } : {}),
        ...(rep.motivo_no_abordable !== undefined
          ? { motivoNoAbordable: rep.motivo_no_abordable ?? null }
          : {}),
        ...(rep.requiere_asistencia_social !== undefined &&
        rep.requiere_asistencia_social !== null
          ? { requiereAsistenciaSocial: Boolean(rep.requiere_asistencia_social) }
          : {}),
        ...(rep.estado_terreno ? { estadoTerreno: rep.estado_terreno } : {}),
        versionReporte,
        esRectificacion,
        etiquetaReporte,
        prioridadSugerida:
          (rep.prioridad_sugerida as IncidenteDetalle["prioridadSugerida"]) ?? null,
        prioridadAsignada:
          (rep.prioridad_asignada as IncidenteDetalle["prioridadSugerida"]) ?? null,
        justificacionPrioridad: rep.justificacion_prioridad ?? null,
        resumenTecnico: rep.resumen_tecnico,
        accionesRealizadas: rep.acciones_realizadas ?? null,
        danosEstimados: rep.danos_estimados ?? null,
        observaciones: rep.observaciones ?? null,
        personasAfectadas: Number(rep.personas_afectadas ?? 0),
        requiereApoyoAdicional: Boolean(rep.requiere_apoyo_adicional),
        requiereCuadrillaAdicional: Boolean(rep.requiere_cuadrilla_adicional),
        detalleApoyoRequerido: rep.detalle_apoyo_requerido ?? null,
        ...(esReporteCuadrilla && rep.horas_hombre !== undefined
          ? {
              horasHombre:
                rep.horas_hombre !== null ? Number(rep.horas_hombre) : null,
            }
          : {}),
        ...(esReporteCuadrilla && materialesConsumidosMapeados !== undefined
          ? { materialesConsumidos: materialesConsumidosMapeados }
          : {}),
        evaluacion: evaluacionObj,
        ...(adjuntosMapeados ? { adjuntos: adjuntosMapeados } : {}),
        evaluador: {
          id: rep.evaluador_id,
          nombre: rep.evaluador_nombre ?? evaluadorFallback,
          email: opciones?.enmascararPii ? null : (rep.evaluador_email ?? null),
          rut:
            opciones?.enmascararPii && rep.evaluador_rut
              ? enmascararRutInformante(rep.evaluador_rut)
              : (rep.evaluador_rut ?? null),
        },
        creadoEn:
          typeof rep.creado_en === "string"
            ? rep.creado_en
            : new Date(rep.creado_en).toISOString(),
      };
    });

  const misionesMapeadas: MisionDetalle[] = misiones.map((m) => ({
    id: m.id,
    codigo: m.codigo,
    titulo:
      m.tipo_mision === "VERIFICACION" && incidente.tipo_afectacion && incidente.codigo
        ? `Verificación: ${incidente.tipo_afectacion} - ${incidente.codigo}`
        : m.titulo,
    descripcion: m.descripcion,
    tipoMision: m.tipo_mision,
    estado: m.estado,
    prioridad: m.prioridad,
    justificacionRechazo: m.justificacion_rechazo,
    ...(m.trazabilidad_notificacion
      ? {
          trazabilidadNotificacion:
            m.trazabilidad_notificacion as EstadoNotificacionMision,
        }
      : {}),
    notificacionId: m.notificacion_id ?? null,
    patrulla: m.patrulla_id
      ? {
          id: m.patrulla_id,
          nombre: m.patrulla_nombre ?? "Patrulla Verificadora",
          estado: m.patrulla_estado ?? "DISPONIBLE",
        }
      : null,
    cuadrilla: m.cuadrilla_id
      ? {
          id: m.cuadrilla_id,
          nombre: m.cuadrilla_nombre ?? "Cuadrilla Operativa",
          estado: m.cuadrilla_estado ?? "DISPONIBLE",
        }
      : null,
    fechaInicio: m.fecha_inicio ? new Date(m.fecha_inicio).toISOString() : null,
    fechaCierre: m.fecha_cierre ? new Date(m.fecha_cierre).toISOString() : null,
    creadoEn:
      typeof m.creado_en === "string"
        ? m.creado_en
        : new Date(m.creado_en).toISOString(),
  }));

  let reclasificacionTipologia: IncidenteDetalle["reclasificacionTipologia"] = null;
  if (reclasificacionTipologiaRaw) {
    let metaObj: Record<string, unknown> = {};
    if (typeof reclasificacionTipologiaRaw.metadatos === "string") {
      try {
        metaObj = JSON.parse(reclasificacionTipologiaRaw.metadatos);
      } catch {
        metaObj = {};
      }
    } else if (
      reclasificacionTipologiaRaw.metadatos &&
      typeof reclasificacionTipologiaRaw.metadatos === "object"
    ) {
      metaObj = reclasificacionTipologiaRaw.metadatos;
    }

    const tipoAnterior =
      typeof metaObj.tipoAnterior === "string" && metaObj.tipoAnterior.trim().length > 0
        ? metaObj.tipoAnterior.trim()
        : null;

    const matchTipo = reclasificacionTipologiaRaw.descripcion.match(
      /reclasificada en terreno a:\s*([^.]+)\./i
    );
    const tipoNuevo =
      typeof metaObj.tipoNuevo === "string" && metaObj.tipoNuevo.trim().length > 0
        ? metaObj.tipoNuevo.trim()
        : matchTipo?.[1]?.trim() || incidente.tipo_afectacion;

    const matchJustif = reclasificacionTipologiaRaw.descripcion.match(
      /Justificación:\s*(.+)$/i
    );
    const justificacionExtraida =
      typeof metaObj.justificacion === "string" && metaObj.justificacion.trim().length > 0
        ? metaObj.justificacion.trim()
        : matchJustif?.[1]?.trim() || reclasificacionTipologiaRaw.descripcion;

    reclasificacionTipologia = {
      hitoId: reclasificacionTipologiaRaw.hito_id,
      misionId: reclasificacionTipologiaRaw.mision_id,
      misionCodigo: reclasificacionTipologiaRaw.mision_codigo,
      tipoAnterior,
      tipoNuevo,
      justificacion: justificacionExtraida,
      registradoPor: reclasificacionTipologiaRaw.registrador_nombre ?? null,
      creadoEn:
        typeof reclasificacionTipologiaRaw.creado_en === "string"
          ? reclasificacionTipologiaRaw.creado_en
          : new Date(reclasificacionTipologiaRaw.creado_en).toISOString(),
    };
  }

  const truncarResumen = (texto: string, max = 140): string => {
    const limpio = texto.replace(/\s+/g, " ").trim();
    return limpio.length > max ? `${limpio.slice(0, max - 1).trimEnd()}…` : limpio;
  };

  const tieneCuadrillaActiva = misiones.some(
    (m) =>
      (m.tipo_mision === "ATENCION_CUADRILLA" || Boolean(m.cuadrilla_id)) &&
      ["PLANIFICADA", "DESPACHADA", "EN_CURSO"].includes(m.estado)
  );
  const reportesCuadrillaOrdenados = reportesMapeados
    .filter((r) => r.tipoReporte === "REPORTE_CUADRILLA")
    .sort((a, b) => new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime());
  const topReporteCuadrilla = reportesCuadrillaOrdenados[0] ?? null;
  const tieneCuadrillaCompletada =
    misiones.some(
      (m) => m.tipo_mision === "ATENCION_CUADRILLA" && m.estado === "COMPLETADA"
    ) || reportesCuadrillaOrdenados.length > 0;
  const faenasCuadrillaCompletadas = Boolean(
    tieneCuadrillaCompletada && !tieneCuadrillaActiva
  );
  const estadoTerrenoFinal = topReporteCuadrilla?.estadoTerreno ?? null;
  const horasHombreRegistradas =
    topReporteCuadrilla?.horasHombre !== undefined
      ? topReporteCuadrilla.horasHombre
      : null;
  const reporteConDictamen = [...reportesMapeados]
    .filter((r) => r.dictamen === "REQUIERE_CUADRILLA" || r.dictamen === "NO_ABORDABLE")
    .sort((a, b) => new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime())[0];
  const dictamenTerreno =
    reporteConDictamen?.dictamen ??
    (incidente.estado?.toUpperCase() === "NO_ABORDABLE" ? "NO_ABORDABLE" : null);

  let ultimoReporte: IncidenteDetalle["ultimoReporte"] = null;
  const obtenerPesoReporte = (
    rep: NonNullable<IncidenteDetalle["reportesEvaluacionTerreno"]>[number]
  ): number => {
    if (rep.tipoReporte === "REPORTE_CUADRILLA") return 2;
    if (
      rep.tipoReporte === "VERIFICACION_CIERRE" ||
      rep.dictamen === "REQUIERE_CUADRILLA" ||
      rep.dictamen === "NO_ABORDABLE"
    ) {
      return 1;
    }
    return 0;
  };
  const reportesOrdenadosFecha = [...reportesMapeados].sort((a, b) => {
    const pesoDiff = obtenerPesoReporte(b) - obtenerPesoReporte(a);
    if (pesoDiff !== 0) return pesoDiff;
    const tDiff = new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime();
    if (tDiff !== 0) return tDiff;
    return Number(b.versionReporte ?? 0) - Number(a.versionReporte ?? 0);
  });
  const topReporteTerreno = reportesOrdenadosFecha[0] ?? null;

  const tsReporte = topReporteTerreno ? new Date(topReporteTerreno.creadoEn).getTime() : -1;
  const tsReclasif = reclasificacionTipologia
    ? new Date(reclasificacionTipologia.creadoEn).getTime()
    : -1;

  if (topReporteTerreno && tsReporte >= tsReclasif) {
    const misionRef = misionesMapeadas.find((m) => m.id === topReporteTerreno.misionId);
    const textoBase =
      topReporteTerreno.tipoReporte === "REPORTE_CUADRILLA"
        ? topReporteTerreno.resumenTecnico ||
          topReporteTerreno.accionesRealizadas ||
          topReporteTerreno.observaciones ||
          ""
        : topReporteTerreno.observaciones ||
          topReporteTerreno.accionesRealizadas ||
          topReporteTerreno.resumenTecnico;
    ultimoReporte = {
      origen: "REPORTE_TERRENO",
      reporteId: topReporteTerreno.id,
      misionId: topReporteTerreno.misionId,
      misionCodigo: misionRef?.codigo ?? "",
      evaluadorNombre: topReporteTerreno.evaluador.nombre,
      creadoEn: topReporteTerreno.creadoEn,
      resumen: truncarResumen(textoBase),
      prioridadAsignada: topReporteTerreno.prioridadAsignada ?? null,
      dictamen: topReporteTerreno.dictamen ?? null,
      motivoNoAbordable: topReporteTerreno.motivoNoAbordable ?? null,
      tipoReporte: topReporteTerreno.tipoReporte ?? null,
      ...(topReporteTerreno.estadoTerreno
        ? { estadoTerreno: topReporteTerreno.estadoTerreno }
        : {}),
      ...(topReporteTerreno.etiquetaReporte
        ? { etiquetaReporte: topReporteTerreno.etiquetaReporte }
        : {}),
      ...(topReporteTerreno.tipoReporte === "REPORTE_CUADRILLA" &&
      topReporteTerreno.horasHombre !== undefined
        ? { horasHombre: topReporteTerreno.horasHombre }
        : {}),
      requiereApoyoAdicional: topReporteTerreno.requiereApoyoAdicional,
      requiereCuadrillaAdicional: Boolean(
        topReporteTerreno.requiereCuadrillaAdicional
      ),
      detalleApoyoRequerido: topReporteTerreno.detalleApoyoRequerido ?? null,
      ...(topReporteTerreno.tipoReporte === "REPORTE_CUADRILLA" &&
      topReporteTerreno.materialesConsumidos !== undefined
        ? { materialesConsumidos: topReporteTerreno.materialesConsumidos }
        : {}),
      versionReporte: topReporteTerreno.versionReporte,
      esRectificacion: topReporteTerreno.esRectificacion,
    };
  } else if (reclasificacionTipologia) {
    const misionRef = misionesMapeadas.find(
      (m) => m.id === reclasificacionTipologia.misionId
    );
    const glosaCambio = reclasificacionTipologia.tipoAnterior
      ? `Tipología cambiada de ${reclasificacionTipologia.tipoAnterior} a ${reclasificacionTipologia.tipoNuevo}.`
      : `Tipología constatada: ${reclasificacionTipologia.tipoNuevo}.`;
    ultimoReporte = {
      origen: "RECLASIFICACION",
      reporteId: `reclasificacion-${reclasificacionTipologia.hitoId}`,
      misionId: reclasificacionTipologia.misionId,
      misionCodigo: reclasificacionTipologia.misionCodigo,
      evaluadorNombre:
        reclasificacionTipologia.registradoPor ||
        (misionRef?.patrulla?.nombre ? `Patrulla ${misionRef.patrulla.nombre}` : "Patrulla Verificadora"),
      creadoEn: reclasificacionTipologia.creadoEn,
      resumen: truncarResumen(`${glosaCambio} ${reclasificacionTipologia.justificacion}`),
      prioridadAsignada: null,
      dictamen: null,
      motivoNoAbordable: null,
      tipoReporte: null,
      versionReporte: null,
      esRectificacion: false,
    };
  }

  const normalizarUrlAdjunto = (url: string): string =>
    url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/")
      ? url
      : `/${url}`;

  const mapaAdjuntosIncidente = new Map<
    string,
    {
      id: string;
      nombreArchivo: string;
      url: string;
      tipoMime: string;
      tamanoBytes: number;
      creadoEn: string;
    }
  >();

  for (const adj of adjuntosIncidente || []) {
    mapaAdjuntosIncidente.set(adj.id, {
      id: adj.id,
      nombreArchivo: adj.nombre_archivo,
      url: normalizarUrlAdjunto(adj.url),
      tipoMime: adj.tipo_mime,
      tamanoBytes: Number(adj.tamano_bytes),
      creadoEn:
        typeof adj.creado_en === "string"
          ? adj.creado_en
          : new Date(adj.creado_en).toISOString(),
    });
  }

  for (const rep of reportesMapeados) {
    for (const adj of rep.adjuntos || []) {
      if (!mapaAdjuntosIncidente.has(adj.id)) {
        mapaAdjuntosIncidente.set(adj.id, {
          ...adj,
          url: normalizarUrlAdjunto(adj.url),
        });
      }
    }
  }

  const adjuntosConsolidados = Array.from(mapaAdjuntosIncidente.values()).sort(
    (a, b) => new Date(a.creadoEn).getTime() - new Date(b.creadoEn).getTime()
  );

  const eventoAsistenciaSocialMapeado: EventoAsistenciaSocialResumen | null =
    eventoAsistenciaSocialRaw
      ? {
          id: eventoAsistenciaSocialRaw.id,
          codigo: eventoAsistenciaSocialRaw.codigo,
          estado: eventoAsistenciaSocialRaw.estado as EstadoEventoAsistenciaSocial,
          asistenteSocialId: eventoAsistenciaSocialRaw.asistente_social_id ?? null,
          asistenteSocialNombre: eventoAsistenciaSocialRaw.asistente_social_nombre ?? null,
          personasAfectadas: Number(eventoAsistenciaSocialRaw.personas_afectadas ?? 0),
          familiasAfectadas: Number(eventoAsistenciaSocialRaw.familias_afectadas ?? 0),
          prioridad: eventoAsistenciaSocialRaw.prioridad as PrioridadEventoAsistenciaSocial,
          actualizadoEn:
            typeof eventoAsistenciaSocialRaw.actualizado_en === "string"
              ? new Date(eventoAsistenciaSocialRaw.actualizado_en).toISOString()
              : new Date(eventoAsistenciaSocialRaw.actualizado_en).toISOString(),
        }
      : null;

  const personasAfectadasDesdeReportes =
    reportesOrdenadosFecha.find((r) => Number(r.personasAfectadas ?? 0) > 0)
      ?.personasAfectadas ?? 0;
  const personasAfectadasFinal =
    personasAfectadasDesdeReportes > 0
      ? personasAfectadasDesdeReportes
      : Number(eventoAsistenciaSocialMapeado?.personasAfectadas ?? 0);

  const bitacoraHitosMapeada = bitacoraHitosRaw.map((h) => ({
    id: h.id,
    misionId: h.mision_id,
    misionCodigo: h.mision_codigo,
    hito: h.hito,
    descripcion: h.descripcion,
    registradoPor: h.registrador_nombre ?? null,
    metadatos: parsearMetadatosHitoIncidente(h.metadatos),
    creadoEn:
      typeof h.creado_en === "string"
        ? h.creado_en
        : new Date(h.creado_en).toISOString(),
  }));

  const estadoIncidenteUpper = (incidente.estado ?? "").toUpperCase();
  const esIncidenteTerminal =
    estadoIncidenteUpper === "RESUELTO" || estadoIncidenteUpper === "NO_ABORDABLE";

  const misionesPorId = new Map(misiones.map((m) => [m.id, m]));
  const misionesCuadrillaValidas = misiones.filter(
    (m) =>
      Boolean(m.cuadrilla_id) &&
      m.tipo_mision !== "VERIFICACION" &&
      m.estado !== "RECHAZADA" &&
      m.estado !== "CANCELADA"
  );
  const reportesCierreApagado = reportesMapeados.filter(
    (r) =>
      (r.tipoReporte === "SOLICITUD_APOYO" || r.tipoReporte === "REPORTE_CUADRILLA") &&
      !r.requiereApoyoAdicional
  );

  const reportesConApoyo = esIncidenteTerminal
    ? []
    : [...reportesMapeados]
        .filter((r) => {
          if (!r.requiereApoyoAdicional) return false;
          if (r.tipoReporte !== "SOLICITUD_APOYO") {
            return false;
          }
          const misionAsociada = misionesPorId.get(r.misionId);
          if (misionAsociada) {
            if (
              !misionAsociada.cuadrilla_id ||
              misionAsociada.tipo_mision === "VERIFICACION" ||
              ["COMPLETADA", "CANCELADA", "RECHAZADA"].includes(misionAsociada.estado)
            ) {
              return false;
            }
          }
          const tsReporte = new Date(r.creadoEn).getTime();
          const versionR = Number(r.versionReporte ?? 1);
          const apagadoPosterior = reportesCierreApagado.some((r2) => {
            const ts2 = new Date(r2.creadoEn).getTime();
            if (ts2 > tsReporte) return true;
            return r2.misionId === r.misionId && Number(r2.versionReporte ?? 1) > versionR;
          });
          if (apagadoPosterior) return false;

          const tieneCuadrillaPosterior = misionesCuadrillaValidas.some(
            (m2) => new Date(m2.creado_en).getTime() > tsReporte
          );
          return !tieneCuadrillaPosterior;
        })
        .sort((a, b) => new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime());
  const apoyoSolicitado = reportesConApoyo.length > 0;
  const requiereCuadrillaAdicional = apoyoSolicitado
    ? Boolean(reportesConApoyo[0]?.requiereCuadrillaAdicional)
    : false;
  const detalleApoyoRequerido = apoyoSolicitado
    ? (reportesConApoyo[0]?.detalleApoyoRequerido ?? null)
    : null;

  return {
    id: incidente.id,
    codigo: incidente.codigo,
    codigoSeguimiento: incidente.codigo_seguimiento,
    tipoAfectacion: incidente.tipo_afectacion,
    descripcion: incidente.descripcion,
    direccion: incidente.direccion_texto,
    latitud: Number(incidente.latitud),
    longitud: Number(incidente.longitud),
    estado: (incidente.estado?.toUpperCase() || "REPORTADO") as IncidenteDetalle["estado"],
    prioridad: incidente.prioridad as IncidenteDetalle["prioridad"],
    prioridadSugerida:
      ((incidente as { prioridad_sugerida?: string | null }).prioridad_sugerida as IncidenteDetalle["prioridadSugerida"]) ??
      null,
    justificacionPrioridad:
      (incidente as { justificacion_prioridad?: string | null }).justificacion_prioridad ??
      null,
    requiereAsistenciaSocial: Boolean(incidente.requiere_asistencia_social),
    personasAfectadas: personasAfectadasFinal,
    eventoAsistenciaSocial: eventoAsistenciaSocialMapeado,
    fechaCierre: incidente.fecha_cierre
      ? typeof incidente.fecha_cierre === "string"
        ? incidente.fecha_cierre
        : new Date(incidente.fecha_cierre).toISOString()
      : null,
    motivoNoAbordable: incidente.motivo_no_abordable ?? null,
    fuenteOrigen: incidente.fuente_origen,
    asteriskCallId: opciones?.enmascararPii ? null : incidente.asterisk_call_id,
    asteriskCallerPhone: opciones?.enmascararPii ? null : incidente.asterisk_caller_phone,
    informante: incidente.informante_id
      ? {
          id: incidente.informante_id,
          rut: opciones?.enmascararPii
            ? enmascararRutInformante(incidente.informante_rut ?? "")
            : (incidente.informante_rut ?? ""),
          nombre: opciones?.enmascararPii
            ? "Ciudadano(a) reservado"
            : (incidente.informante_nombre ?? ""),
          telefono: opciones?.enmascararPii
            ? enmascararTelefonoInformante(incidente.informante_telefono ?? null)
            : (incidente.informante_telefono ?? null),
        }
      : null,
    cuadrante: incidente.cuadrante_id
      ? {
          id: incidente.cuadrante_id,
          nombre: incidente.cuadrante_nombre ?? "",
          descripcion: incidente.cuadrante_descripcion ?? null,
        }
      : null,
    creadoPor: incidente.creador_id
      ? {
          id: incidente.creador_id,
          nombre: incidente.creador_nombre ?? "",
          email: incidente.creador_email ?? "",
        }
      : null,
    encargado: incidente.encargado_id
      ? {
          id: incidente.encargado_id,
          nombre: incidente.encargado_nombre ?? "",
          email: incidente.encargado_email ?? "",
        }
      : null,
    misiones: misionesMapeadas,
    recursosAsociados,
    eventoAtpId: incidente.evento_atp_id ?? null,
    reportesEvaluacionTerreno: reportesMapeados,
    adjuntos: adjuntosConsolidados,
    verificado: esVerificado,
    faenasCuadrillaCompletadas,
    estadoTerrenoFinal,
    horasHombreRegistradas,
    dictamenTerreno,
    reclasificadoEnTerreno: esVerificado,
    justificacionReclasificacion: justificacionReclasificacion ?? null,
    apoyoSolicitado,
    requiereCuadrillaAdicional,
    detalleApoyoRequerido,
    reclasificacionTipologia,
    ultimoReporte,
    bitacoraHitos: bitacoraHitosMapeada,
    creadoEn:
      typeof incidente.creado_en === "string"
        ? incidente.creado_en
        : new Date(incidente.creado_en).toISOString(),
    actualizadoEn:
      typeof incidente.actualizado_en === "string"
        ? incidente.actualizado_en
        : new Date(incidente.actualizado_en).toISOString(),
  };
}
