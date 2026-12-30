import {
  obtenerMisionDetallePorIdRepo,
  reportarLlegadaCuadrillaRepo,
  crearMisionVerificacionRepo,
  aceptarMisionPatrullaRepo,
  rechazarMisionRepo,
  asignarCuadrillaIncidenteRepo,
  reportarCierreRecuperacionRepo,
  crearReporteVerificacionYCerrarMisionRepo,
  cerrarMisionCuadrillaRepo,
  registrarSolicitudApoyoMisionRepo,
} from "./mision.repository";
import { obtenerRecuperacionDetallePorIdRepo } from "@/modules/eventos-atp/recuperacion.repository";
import type {
  MisionDetalleCompleto,
  MisionBitacoraHito,
  ReporteTerrenoDetalle,
  AdjuntoEvidencia,
  MaterialConsumidoDetalle,
  CrearMisionVerificacionInput,
  CrearMisionResponse,
  AceptarMisionInput,
  AceptarMisionResponse,
  AsignarCuadrillaMisionInput,
  AsignarCuadrillaMisionResponse,
  ReportarCierreRecuperacionInput,
  ReportarCierreRecuperacionResponse,
  CrearReporteVerificacionInput,
  EnviarReporteVerificacionResponse,
  CerrarMisionCuadrillaInput,
  CerrarMisionCuadrillaResponse,
  RechazarMisionInput,
  RechazarMisionResponse,
  SolicitarApoyoMisionInput,
  SolicitarApoyoMisionResponse,
} from "./mision.schema";
import type {
  ReportarLlegadaBody,
  ReportarLlegadaResponse,
} from "./mision-llegada.schema";
import {
  notificarHitoMisionRegistrado,
  notificarMisionAsignada,
  notificarIncidenteActualizado,
  notificarPatrullaActualizada,
  notificarMisionActualizada,
  notificarTrazabilidadActualizada,
  tieneConexionEnSala,
  notificarPatrullaLiberada,
  emitirCuadrillaActualizada,
  emitirRecuperacionActualizada,
  emitirRecursoActualizado,
  notificarMisionRechazada,
  notificarApoyoSolicitado,
} from "@/lib/socket";
import { marcarNotificacionEnviadaRepo } from "./notificacion-mision.repository";
import { detenerTelemetriaUnidadService } from "@/modules/geolocalizacion/telemetria.service";
import { obtenerEtiquetaHito } from "./mision-hito.schema";
import {
  formatearEstadoLegible,
  humanizarTextoConEnums,
} from "@/lib/shared/estado-legible";
import {
  emitirMisionHitoRegistrado,
  formatearFechaHoraChile,
} from "./mision-hito.service";
import { emitirActualizacionSeguimientoCiudadano } from "@/modules/incidentes/aviso-incidente.service";
import { emitirPostDevolucionTemporales } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";
import {
  DETALLE_ESTADOS_SEGUIMIENTO,
  type EstadoSeguimientoCiudadano,
} from "@/modules/incidentes/aviso-incidente.schema";

function formatearFechaIso(fecha: Date | string | null | undefined): string | null {
  if (!fecha) return null;
  return typeof fecha === "string" ? new Date(fecha).toISOString() : fecha.toISOString();
}

function parsearMaterialesConsumidos(raw: unknown): MaterialConsumidoDetalle[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed as MaterialConsumidoDetalle[];
}

function desglosarHitoTiempo(
  fecha: Date | string,
  hito: string,
  descripcion: string,
  id?: string,
  metadatosRaw?: Record<string, unknown> | string | null,
  registradoPor?: { id: string; nombre: string; email?: string } | null,
  extras?: {
    registradoPorId?: string | null;
    latitud?: number | string | null;
    longitud?: number | string | null;
  }
): MisionBitacoraHito {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  const iso = d.toISOString();
  const [fechaStr, resto] = iso.split("T");
  const horaStr = resto.split(".")[0];
  const chile = formatearFechaHoraChile(d);

  let metadatos: Record<string, unknown> | null | undefined = undefined;
  if (typeof metadatosRaw === "string") {
    try {
      metadatos = JSON.parse(metadatosRaw);
    } catch {
      metadatos = null;
    }
  } else if (metadatosRaw && typeof metadatosRaw === "object") {
    metadatos = metadatosRaw;
  } else if (metadatosRaw === null) {
    metadatos = null;
  }

  if (registradoPor && metadatos && !metadatos.evaluador) {
    metadatos = { ...metadatos, evaluador: registradoPor };
  }

  const latitud =
    extras?.latitud !== null && extras?.latitud !== undefined && extras.latitud !== ""
      ? Number(extras.latitud)
      : undefined;
  const longitud =
    extras?.longitud !== null && extras?.longitud !== undefined && extras.longitud !== ""
      ? Number(extras.longitud)
      : undefined;

  return {
    ...(id ? { id } : {}),
    hito,
    etiqueta: obtenerEtiquetaHito(hito),
    fecha: fechaStr,
    hora: horaStr,
    timestamp: iso,
    fechaHoraChile: chile.fechaHoraChile,
    zonaHoraria: chile.zonaHoraria,
    descripcion: humanizarTextoConEnums(descripcion),
    ...(extras?.registradoPorId !== undefined ? { registradoPorId: extras.registradoPorId } : {}),
    ...(registradoPor ? { registradoPor } : {}),
    ...(latitud !== undefined && Number.isFinite(latitud) ? { latitud } : {}),
    ...(longitud !== undefined && Number.isFinite(longitud) ? { longitud } : {}),
    ...(metadatos !== undefined ? { metadatos } : {}),
  };
}

/**
 * Servicio de negocio para consultar el detalle exhaustivo de una misión por su ID.
 * Transforma los registros de persistencia al contrato DTO unificado, estructurando
 * el incidente asociado, equipo a cargo, bitácora de tiempos y reportes de terreno con adjuntos.
 */
export async function obtenerDetalleMisionService(
  id: string
): Promise<MisionDetalleCompleto | null> {
  const resultado = await obtenerMisionDetallePorIdRepo(id);
  if (!resultado) {
    return null;
  }

  const {
    mision,
    recursosCuadrilla,
    recursosPatrulla = [],
    reportesTerreno: reportesRaw,
    hitos = [],
    adjuntosIncidente = [],
  } = resultado as typeof resultado & {
    adjuntosIncidente?: Array<{
      id: string;
      nombre_archivo: string;
      url: string;
      tipo_mime: string;
      tamano_bytes: number | string | bigint;
      reporte_terreno_id?: string | null;
      creado_en: Date | string;
    }>;
  };

  // 1. Bitácora de tiempos (incorporando hitos reales de mision_hito o fallback a timestamps)
  const bitacoraTiempos: MisionBitacoraHito[] = [];

  if (resultado.hitos && resultado.hitos.length > 0) {
    for (const h of resultado.hitos) {
      const registradoPor =
        h.registrado_por_id && h.registrador_nombre
          ? {
              id: h.registrado_por_id,
              nombre: h.registrador_nombre,
              ...(h.registrador_email ? { email: h.registrador_email } : {}),
            }
          : undefined;
      bitacoraTiempos.push(
        desglosarHitoTiempo(
          h.creado_en,
          h.hito,
          h.descripcion,
          h.id,
          h.metadatos,
          registradoPor,
          {
            registradoPorId: h.registrado_por_id ?? null,
            latitud: h.latitud,
            longitud: h.longitud,
          }
        )
      );
    }
  } else {
    if (mision.creado_en) {
      bitacoraTiempos.push(
        desglosarHitoTiempo(
          mision.creado_en,
          "CREACION",
          "Misión planificada y registrada en el sistema"
        )
      );
    }

    if (mision.fecha_inicio) {
      bitacoraTiempos.push(
        desglosarHitoTiempo(
          mision.fecha_inicio,
          "DESPLIEGUE_INICIO",
          "Inicio formal de operaciones y traslado a terreno"
        )
      );
    }

    if (mision.fecha_cierre) {
      bitacoraTiempos.push(
        desglosarHitoTiempo(
          mision.fecha_cierre,
          "CIERRE_MISION",
          "Cierre operacional de la misión tras repliegue"
        )
      );
    } else if (
      mision.actualizado_en &&
      new Date(mision.actualizado_en).getTime() !== new Date(mision.creado_en).getTime()
    ) {
      bitacoraTiempos.push(
        desglosarHitoTiempo(
          mision.actualizado_en,
          "ACTUALIZACION_ESTADO",
          `Última actualización de estado registrada (${formatearEstadoLegible(mision.estado)})`
        )
      );
    }
  }

  // 2. Mapeo de Reportes de Terreno y Evidencias Multimedia
  const reportesMapeados: ReporteTerrenoDetalle[] = reportesRaw.map((rep) => {
    const adjuntosMapeados: AdjuntoEvidencia[] = (rep.adjuntos || []).map((adj) => {
      // Normalizar URL asegurando ruta relativa canónica bajo Caddy
      let urlNormalizada = adj.url;
      if (!urlNormalizada.startsWith("http://") && !urlNormalizada.startsWith("https://") && !urlNormalizada.startsWith("/")) {
        urlNormalizada = `/${urlNormalizada}`;
      }

      return {
        id: adj.id,
        nombreArchivo: adj.nombre_archivo,
        url: urlNormalizada,
        tipoMime: adj.tipo_mime,
        tamanoBytes: Number(adj.tamano_bytes),
        creadoEn: formatearFechaIso(adj.creado_en) || new Date().toISOString(),
      };
    });

    const tipoReporte = rep.tipo_reporte ?? undefined;
    const dictamen =
      (rep.dictamen as ReporteTerrenoDetalle["dictamen"]) ?? null;
    const versionReporte = Number(rep.version_reporte ?? 1);
    const esRectificacion = Boolean(rep.es_rectificacion ?? versionReporte > 1);
    let detallesEvaluacionObj: Record<string, unknown> = {};
    if (typeof rep.detalles_evaluacion === "string") {
      try {
        detallesEvaluacionObj = JSON.parse(rep.detalles_evaluacion);
      } catch {
        detallesEvaluacionObj = {};
      }
    } else if (rep.detalles_evaluacion && typeof rep.detalles_evaluacion === "object") {
      detallesEvaluacionObj = rep.detalles_evaluacion;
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

    return {
      id: rep.id,
      misionId: rep.mision_id,
      ...(tipoReporte ? { tipoReporte } : {}),
      ...(rep.dictamen !== undefined ? { dictamen } : {}),
      ...(rep.motivo_no_abordable !== undefined
        ? { motivoNoAbordable: rep.motivo_no_abordable ?? null }
        : {}),
      ...(rep.requiere_asistencia_social !== undefined
        ? { requiereAsistenciaSocial: Boolean(rep.requiere_asistencia_social) }
        : {}),
      versionReporte,
      esRectificacion,
      etiquetaReporte,
      prioridadSugerida:
        (rep.prioridad_sugerida as ReporteTerrenoDetalle["prioridadSugerida"]) ?? null,
      prioridadAsignada:
        (rep.prioridad_asignada as ReporteTerrenoDetalle["prioridadAsignada"]) ?? null,
      justificacionPrioridad: rep.justificacion_prioridad ?? null,
      detallesEvaluacion: detallesEvaluacionObj,
      resumenTecnico: rep.resumen_tecnico,
      accionesRealizadas: rep.acciones_realizadas ?? null,
      requiereApoyoAdicional: Boolean(rep.requiere_apoyo_adicional),
      requiereCuadrillaAdicional: Boolean(rep.requiere_cuadrilla_adicional),
      detalleApoyoRequerido: rep.detalle_apoyo_requerido ?? null,
      danosEstimados: rep.danos_estimados ?? null,
      observaciones: rep.observaciones ?? null,
      personasAfectadas: Number(rep.personas_afectadas ?? 0),
      estadoTerreno: rep.estado_terreno || "FINALIZADO",
      ...(esReporteCuadrilla && rep.horas_hombre !== undefined
        ? {
            horasHombre:
              rep.horas_hombre !== null ? Number(rep.horas_hombre) : null,
          }
        : {}),
      ...(esReporteCuadrilla && rep.materiales_consumidos !== undefined
        ? {
            materialesConsumidos: parsearMaterialesConsumidos(
              rep.materiales_consumidos
            ),
          }
        : {}),
      evaluador: {
        id: rep.evaluador_id,
        nombre: rep.evaluador_nombre || "Funcionario en Terreno",
        email: rep.evaluador_email || "funcionario@valdivia.cl",
        rut: rep.evaluador_rut ?? null,
      },
      adjuntos: adjuntosMapeados,
      creadoEn: formatearFechaIso(rep.creado_en) || new Date().toISOString(),
      actualizadoEn: formatearFechaIso(rep.actualizado_en) || new Date().toISOString(),
    };
  });

  // 3. Mapeo de Incidente formal asociado (si aplica)
  const incidente = mision.incidente_id
    ? {
        id: mision.incidente_id,
        codigo: mision.incidente_codigo ?? "",
        codigoSeguimiento: mision.incidente_codigo_seguimiento ?? "",
        tipoAfectacion: mision.incidente_tipo_afectacion ?? "Emergencia General",
        descripcion: mision.incidente_descripcion ?? null,
        direccion: mision.incidente_direccion ?? "Valdivia, Región de Los Ríos",
        latitud: Number(mision.incidente_latitud ?? -39.819588),
        longitud: Number(mision.incidente_longitud ?? -73.245209),
        estado: mision.incidente_estado ?? "EN_ATENCION",
        prioridad: mision.incidente_prioridad ?? "MEDIA",
        prioridadSugerida: mision.incidente_prioridad_sugerida ?? null,
        justificacionPrioridad: mision.incidente_justificacion_prioridad ?? null,
        requiereAsistenciaSocial: Boolean(mision.incidente_requiere_asistencia_social),
        fechaCierre: formatearFechaIso(mision.incidente_fecha_cierre),
        motivoNoAbordable: mision.incidente_motivo_no_abordable ?? null,
        cuadranteNombre: mision.incidente_cuadrante_nombre ?? null,
      }
    : null;

  // 4. Mapeo de Punto Crítico Preventivo (si aplica para misiones sin incidente formal)
  const prevencion = mision.prevencion_id
    ? {
      id: mision.prevencion_id,
      codigo: mision.prevencion_codigo ?? "",
      nombre: mision.prevencion_nombre ?? "",
      descripcion: mision.prevencion_descripcion ?? null,
      latitud: Number(mision.prevencion_latitud ?? -39.819588),
      longitud: Number(mision.prevencion_longitud ?? -73.245209),
      cuadranteNombre: mision.prevencion_cuadrante_nombre ?? null,
    }
    : null;

  // 4.1 Mapeo de Evento de Prevención (si aplica cuando tipoMision es PREVENCION)
  const eventoPrevencion =
    mision.evento_prevencion_id &&
    (mision.evento_prevencion_codigo != null || mision.evento_prevencion_nombre != null)
      ? {
          id: mision.evento_prevencion_id,
          codigo: mision.evento_prevencion_codigo ?? "",
          nombre: mision.evento_prevencion_nombre ?? "",
          descripcion: mision.evento_prevencion_descripcion ?? null,
          sector: mision.evento_prevencion_sector ?? null,
          direccion: mision.evento_prevencion_direccion ?? null,
          estado: mision.evento_prevencion_estado ?? "PLANIFICADA",
          latitud: Number(mision.evento_prevencion_latitud ?? -39.819588),
          longitud: Number(mision.evento_prevencion_longitud ?? -73.245209),
          cuadranteNombre: mision.evento_prevencion_cuadrante_nombre ?? null,
        }
      : null;

  // 4.2 Mapeo de Evento ATP vinculado a la entidad de origen
  const eventoAtp =
    mision.evento_atp_id && mision.evento_atp_codigo != null
      ? {
          id: mision.evento_atp_id,
          codigo: mision.evento_atp_codigo,
          nombre: mision.evento_atp_nombre ?? "",
          nivelAlerta: mision.evento_atp_nivel_alerta ?? "VERDE",
          estado: mision.evento_atp_estado ?? "ACTIVO",
        }
      : null;

  // 5. Mapeo de Cuadrilla Asignada
  const cuadrilla = mision.cuadrilla_id
    ? {
      id: mision.cuadrilla_id,
      nombre: mision.cuadrilla_nombre ?? "Cuadrilla Operativa",
      estado: mision.cuadrilla_estado ?? "DISPONIBLE",
      cuadranteNombre: mision.cuadrilla_cuadrante_nombre ?? null,
      delegado: mision.delegado_id
        ? {
          id: mision.delegado_id,
          nombre: mision.delegado_nombre ?? "Delegado de Cuadrilla",
          email: mision.delegado_email ?? "",
        }
        : null,
      recursos: recursosCuadrilla,
    }
    : null;

  // 6. Mapeo de Patrulla Asignada
  const patrulla = mision.patrulla_id
    ? {
        id: mision.patrulla_id,
        nombre: mision.patrulla_nombre ?? "Patrulla Verificadora",
        estado: mision.patrulla_estado ?? "DISPONIBLE",
        cuadranteNombre: mision.patrulla_cuadrante_nombre ?? null,
        lider: mision.lider_id
          ? {
              id: mision.lider_id,
              nombre: mision.lider_nombre ?? "Líder de Patrulla",
              email: mision.lider_email ?? "",
            }
          : null,
        recursos: recursosPatrulla,
      }
    : null;

  // 7. Mapeo de Creador y Encargado
  const creadoPor = mision.creador_id
    ? {
      id: mision.creador_id,
      nombre: mision.creador_nombre ?? "Operador",
      email: mision.creador_email ?? "",
    }
    : null;

  const encargado = mision.encargado_id_res
    ? {
      id: mision.encargado_id_res,
      nombre: mision.encargado_nombre ?? "Encargado de Operaciones",
      email: mision.encargado_email ?? "",
    }
    : null;

  const hitosTipologia = (hitos || []).filter(
    (h) => h.hito === "TIPOLOGIA_RECLASIFICADA" || h.hito === "TIPOLOGIA_CONFIRMADA"
  );
  const ultimoHitoTipologia =
    hitosTipologia.length > 0 ? hitosTipologia[hitosTipologia.length - 1] : null;

  const reportesPrioridad = reportesMapeados.filter(
    (r) => !r.tipoReporte || r.tipoReporte === "EVALUACION_PRIORIDAD"
  );
  const reportesPorVersion = [...reportesPrioridad].sort((a, b) => {
    const vA = Number(a.versionReporte ?? 0);
    const vB = Number(b.versionReporte ?? 0);
    if (vA !== vB) return vB - vA;
    return new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime();
  });
  const ultimoReportePrioridad = reportesPorVersion[0] ?? null;

  const reportesCierre = reportesMapeados
    .filter((r) => r.tipoReporte === "VERIFICACION_CIERRE")
    .sort((a, b) => new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime());
  const reporteVerificacion = reportesCierre[0] ?? null;

  const reportesCuadrilla = reportesMapeados
    .filter((r) => r.tipoReporte === "REPORTE_CUADRILLA")
    .sort((a, b) => new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime());
  const ultimoReporteCuadrilla = reportesCuadrilla[0] ?? null;

  // Consolidar adjuntos directos del incidente y adjuntos de reportes de terreno (deduplicados por id)
  const normalizarUrlMisionAdjunto = (url: string): string =>
    url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/")
      ? url
      : `/${url}`;

  const mapaAdjuntosMision = new Map<string, AdjuntoEvidencia>();
  for (const adj of adjuntosIncidente) {
    mapaAdjuntosMision.set(adj.id, {
      id: adj.id,
      nombreArchivo: adj.nombre_archivo,
      url: normalizarUrlMisionAdjunto(adj.url),
      tipoMime: adj.tipo_mime,
      tamanoBytes: Number(adj.tamano_bytes),
      reporteTerrenoId: adj.reporte_terreno_id ?? null,
      creadoEn: formatearFechaIso(adj.creado_en) || new Date().toISOString(),
    });
  }
  for (const rep of reportesMapeados) {
    for (const adj of rep.adjuntos) {
      if (!mapaAdjuntosMision.has(adj.id)) {
        mapaAdjuntosMision.set(adj.id, {
          ...adj,
          reporteTerrenoId: adj.reporteTerrenoId ?? rep.id,
          url: normalizarUrlMisionAdjunto(adj.url),
        });
      }
    }
  }
  const adjuntosConsolidados = Array.from(mapaAdjuntosMision.values()).sort(
    (a, b) => new Date(a.creadoEn).getTime() - new Date(b.creadoEn).getTime()
  );

  return {
    id: mision.id,
    codigo: mision.codigo,
    titulo:
      mision.tipo_mision === "VERIFICACION" &&
        mision.incidente_tipo_afectacion &&
        mision.incidente_codigo
        ? `Verificación: ${mision.incidente_tipo_afectacion} - ${mision.incidente_codigo}`
        : mision.titulo,
    descripcion: mision.descripcion,
    tipoMision: mision.tipo_mision as MisionDetalleCompleto["tipoMision"],
    estado: mision.estado as MisionDetalleCompleto["estado"],
    prioridad: mision.prioridad as MisionDetalleCompleto["prioridad"],
    eventoPrevencionId: mision.evento_prevencion_id ?? null,
    justificacionRechazo: mision.justificacion_rechazo,
    ...(mision.notificacion_id ? { notificacionId: mision.notificacion_id } : {}),
    ...(mision.trazabilidad_notificacion
      ? {
        trazabilidadNotificacion:
          mision.trazabilidad_notificacion as MisionDetalleCompleto["trazabilidadNotificacion"],
      }
      : {}),
    fechaInicio: formatearFechaIso(mision.fecha_inicio),
    fechaCierre: formatearFechaIso(mision.fecha_cierre),
    creadoEn: formatearFechaIso(mision.creado_en) || new Date().toISOString(),
    actualizadoEn: formatearFechaIso(mision.actualizado_en) || new Date().toISOString(),
    creadoPor,
    encargado,
    incidente,
    prevencion,
    eventoPrevencion,
    eventoAtp,
    cuadrilla,
    patrulla,
    recuperacion: resultado.recuperacionDetalle ?? null,
    bitacoraTiempos,
    reportesTerreno: reportesMapeados,
    adjuntos: adjuntosConsolidados,
    evaluaciones: {
      tipologiaEvaluada: hitosTipologia.length > 0,
      tipologiaEvaluadaEn: ultimoHitoTipologia
        ? formatearFechaIso(ultimoHitoTipologia.creado_en)
        : null,
      prioridadEvaluada: reportesPrioridad.length > 0,
      prioridadEvaluadaEn: ultimoReportePrioridad?.creadoEn ?? null,
      versionReportePrioridad: ultimoReportePrioridad?.versionReporte ?? null,
      personasAfectadasPrevias: ultimoReportePrioridad
        ? Number(ultimoReportePrioridad.personasAfectadas ?? 0)
        : 0,
      reporteVerificacionEnviado: Boolean(reporteVerificacion),
      reporteVerificacionEnviadoEn: reporteVerificacion?.creadoEn ?? null,
      dictamenVerificacion: reporteVerificacion?.dictamen ?? null,
      reporteCuadrillaEnviado: Boolean(ultimoReporteCuadrilla),
      reporteCuadrillaEnviadoEn: ultimoReporteCuadrilla?.creadoEn ?? null,
    },
  };
}

/**
 * HU-42 - Servicio de negocio para reportar la llegada a terreno de una cuadrilla.
 *
 * 1. Invoca la transacción atómica en repositorio (validación de estado, pertenencia de delegado,
 *    inserción de hito LLEGADA_TERRENO, transición de misión a EN_CURSO y actualización de ubicación de personal).
 * 2. Emite eventos en tiempo real vía Socket.io / Redis:
 *    - 'mision:hito_registrado' a las salas de 'encargado', 'supervisor' y de la misión.
 *    - 'mision:actualizada' para actualizar la línea de tiempo y paneles de monitoreo.
 * 3. Retorna la respuesta conforme al contrato DTO.
 */
export async function reportarLlegadaCuadrillaService(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: ReportarLlegadaBody
): Promise<ReportarLlegadaResponse> {
  const resultado = await reportarLlegadaCuadrillaRepo(misionId, usuarioId, esAdmin, input);

  try {
    notificarHitoMisionRegistrado({
      misionId: resultado.hito.misionId,
      codigoMision: resultado.hito.codigoMision,
      hitoId: resultado.hito.hitoId,
      hito: resultado.hito.hito,
      descripcion: resultado.hito.descripcion,
      latitud: resultado.hito.latitud,
      longitud: resultado.hito.longitud,
      registradoPor: resultado.hito.registradoPor,
      registradoEn: resultado.hito.registradoEn,
      nuevoEstadoMision: resultado.hito.estadoMision,
    });

    notificarMisionActualizada({
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      estado: resultado.mision.estado,
      tipoMision: resultado.mision.tipoMision,
      cuadrillaId: resultado.mision.cuadrillaId,
      cuadrillaNombre: resultado.mision.cuadrillaNombre,
      incidenteId: resultado.mision.incidenteId,
      incidenteCodigo: resultado.mision.incidenteCodigo,
      prioridad: resultado.mision.prioridad,
      fechaInicio: resultado.mision.fechaInicio,
      hito: resultado.hito,
      actualizadoEn: resultado.hito.registradoEn,
    });
  } catch (error) {
    console.error("Error al emitir eventos WebSocket tras reportar llegada a terreno:", error);
  }

  return {
    message: "Llegada a terreno reportada exitosamente.",
    data: {
      hitoId: resultado.hito.hitoId,
      misionId: resultado.hito.misionId,
      codigoMision: resultado.hito.codigoMision,
      hito: resultado.hito.hito,
      descripcion: resultado.hito.descripcion,
      latitud: resultado.hito.latitud,
      longitud: resultado.hito.longitud,
      registradoEn: resultado.hito.registradoEn,
      registradoPor: resultado.hito.registradoPor,
      estadoMision: resultado.hito.estadoMision,
      miembrosActualizados: resultado.hito.miembrosActualizados,
    },
  };
}

// ========================================================
// HU-21: Asignar Cuadrilla a Incidente y Liberar Patrulla
// ========================================================

export async function asignarCuadrillaMisionService(
  input: AsignarCuadrillaMisionInput,
  usuarioId: string
): Promise<AsignarCuadrillaMisionResponse> {
  // 1. Ejecutar transacción atómica en repositorio
  const resultado = await asignarCuadrillaIncidenteRepo(input, usuarioId);

  let notificacionActualizada = resultado.notificacion;
  let cuadrillaConectada = false;
  if (resultado.notificacion?.id) {
    cuadrillaConectada = await tieneConexionEnSala(`cuadrilla:${resultado.cuadrilla.id}`);
    if (cuadrillaConectada) {
      const enviada = await marcarNotificacionEnviadaRepo(resultado.notificacion.id);
      if (enviada) {
        notificacionActualizada = enviada;
      }
    }
  }

  // 2. Notificaciones WebSocket reactivas
  try {
    // a) Misión asignada a la cuadrilla y al Centro de Mando
    notificarMisionAsignada({
      ...(notificacionActualizada?.id ? { notificacionId: notificacionActualizada.id } : {}),
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      tipoMision: resultado.mision.tipoMision,
      tipoUnidad: "CUADRILLA",
      patrullaId: null,
      cuadrillaId: resultado.cuadrilla.id,
      incidenteId: resultado.incidente.id,
      incidenteCodigo: resultado.incidente.codigo,
      incidenteFolio: resultado.incidente.folio ?? null,
      tipoAfectacion: resultado.incidente.tipoAfectacion ?? null,
      direccion: resultado.incidente.direccion ?? null,
      prioridad: resultado.mision.prioridad,
      asignadoEn: resultado.mision.creadoEn,
    });

    if (notificacionActualizada) {
      notificarTrazabilidadActualizada({
        notificacionId: notificacionActualizada.id,
        misionId: resultado.mision.id,
        incidenteId: resultado.incidente.id,
        patrullaId: null,
        cuadrillaId: resultado.cuadrilla.id,
        tipoUnidad: "CUADRILLA",
        estado: notificacionActualizada.estado,
        intentosEnvio: notificacionActualizada.intentosEnvio,
        creadaAt: notificacionActualizada.creadaAt,
        enviadaAt: notificacionActualizada.enviadaAt,
        recibidaAt: notificacionActualizada.recibidaAt,
        leidaAt: notificacionActualizada.leidaAt,
        actualizadoEn: new Date().toISOString(),
      });
    }

    // BUG-H21-API-05: Emisión de cuadrilla actualizada a estado EN_MISION
    emitirCuadrillaActualizada({
      id: resultado.cuadrilla.id,
      nombre: resultado.cuadrilla.nombre,
      estado: "EN_MISION",
      cuadranteId: resultado.cuadrilla.cuadranteId,
    });

    for (const rec of resultado.recursosAdicionalesAsignados ?? []) {
      emitirRecursoActualizado({
        id: rec.id,
        nombre: rec.nombre,
        cantidadEnUso: rec.cantidadEnUsoActual,
        estado: rec.estado,
        actualizadoEn: resultado.mision.creadoEn,
      });
    }

    // b) Si existía patrulla verificadora previa, notificar su liberación
    if (resultado.patrullaLiberada) {
      notificarPatrullaLiberada({
        patrullaId: resultado.patrullaLiberada.id,
        nombre: resultado.patrullaLiberada.nombre,
        misionPreviaId: resultado.patrullaLiberada.misionPreviaId,
        incidenteId: resultado.incidente.id,
        estado: "DISPONIBLE",
        liberadaEn: new Date().toISOString(),
      });

      notificarPatrullaActualizada({
        patrullaId: resultado.patrullaLiberada.id,
        nombre: resultado.patrullaLiberada.nombre,
        estado: "DISPONIBLE",
        cuadranteId: null,
        usuarioLiderId: null,
        misionActivaId: null,
        incidenteId: null,
        actualizadoEn: new Date().toISOString(),
      });

      await detenerTelemetriaUnidadService(
        "PATRULLA",
        resultado.patrullaLiberada.id,
        "UNIDAD_DISPONIBLE"
      ).catch(() => {});
    }

    // c) Notificar actualización de estado del incidente al Centro de Mando
    const estadoIncidente = resultado.estadoOperativoIncidente;
    const actualizadoEnCuadrilla = new Date().toISOString();
    notificarIncidenteActualizado({
      id: resultado.incidente.id,
      codigo: resultado.incidente.codigo,
      nuevoEstado: "EN_ATENCION",
      prioridad: resultado.incidente.prioridad,
      cuadrillaAceptada: estadoIncidente?.cuadrillaAceptada ?? false,
      tieneMisionEnCurso: estadoIncidente?.tieneMisionEnCurso ?? false,
      faenasCuadrillaCompletadas: estadoIncidente?.faenasCuadrillaCompletadas ?? false,
      apoyoSolicitado: estadoIncidente?.apoyoSolicitado ?? false,
      requiereCuadrillaAdicional: estadoIncidente?.requiereCuadrillaAdicional ?? false,
      detalleApoyoRequerido: estadoIncidente?.detalleApoyoRequerido ?? null,
      actualizadoEn: actualizadoEnCuadrilla,
    });

    emitirActualizacionSeguimientoCiudadano({
      codigoSeguimiento: resultado.incidente.codigoSeguimiento,
      estado: "EN_ATENCION",
      actualizadoEn: actualizadoEnCuadrilla,
    });

    // d) Emitir hitos cronológicos en tiempo real para timeline (HU-23)
    if (resultado.hitoCuadrilla?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hitoCuadrilla.id,
        misionId: resultado.hitoCuadrilla.misionId,
        hito: resultado.hitoCuadrilla.hito,
        descripcion: resultado.hitoCuadrilla.descripcion,
        registradoPorId: usuarioId,
        creadoEn: resultado.hitoCuadrilla.creadoEn,
      });
    }
    if (resultado.hitoPatrulla?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hitoPatrulla.id,
        misionId: resultado.hitoPatrulla.misionId,
        hito: resultado.hitoPatrulla.hito,
        descripcion: resultado.hitoPatrulla.descripcion,
        registradoPorId: usuarioId,
        creadoEn: resultado.hitoPatrulla.creadoEn,
      });
    }
  } catch (error) {
    console.error("Error al emitir eventos WebSocket tras asignar cuadrilla:", error);
  }

  // 3. Estructurar respuesta DTO
  const mensaje = resultado.patrullaLiberada
    ? `Cuadrilla '${resultado.cuadrilla.nombre}' asignada exitosamente al incidente ${resultado.incidente.codigo}. La patrulla verificadora previa ha sido liberada a estado DISPONIBLE.`
    : `Cuadrilla '${resultado.cuadrilla.nombre}' asignada exitosamente al incidente ${resultado.incidente.codigo}.`;

  return {
    message: mensaje,
    data: {
      mision: resultado.mision,
      cuadrilla: resultado.cuadrilla,
      incidente: resultado.incidente,
      patrullaLiberada: resultado.patrullaLiberada,
      hitoCuadrilla: resultado.hitoCuadrilla,
      hitoPatrulla: resultado.hitoPatrulla,
      ...(notificacionActualizada ? { notificacion: notificacionActualizada } : {}),
      ...(resultado.recursosAdicionalesAsignados
        ? { recursosAdicionalesAsignados: resultado.recursosAdicionalesAsignados }
        : {}),
    },
  };
}

/**
 * HU-20 - Servicio de negocio para asignar y despachar una patrulla verificadora disponible
 * a un incidente en estado REPORTADO.
 *
 * 1. Ejecuta la transacción atómica en persistencia.
 * 2. Emite eventos reactivos Socket.io a través del broker Redis:
 *    - 'mision:asignada' a la sala de la patrulla ('patrulla:{id}') y 'encargado'.
 *    - 'incidente:actualizado' a las salas 'encargado' y 'mapa' (mueve Kanban a 'VERIFICANDO').
 *    - 'patrulla:actualizada' para actualizar la disponibilidad en el mapa y listados.
 */
export async function asignarPatrullaVerificacionService(
  input: CrearMisionVerificacionInput,
  operadorId: string
): Promise<CrearMisionResponse> {
  const resultado = await crearMisionVerificacionRepo(input, operadorId);

  const patrullaRoom = `patrulla:${resultado.patrulla.id}`;
  const patrullaConectada = await tieneConexionEnSala(patrullaRoom);

  let notificacionActualizada = resultado.notificacion;
  if (patrullaConectada) {
    const enviada = await marcarNotificacionEnviadaRepo(resultado.notificacion.id);
    if (enviada) {
      notificacionActualizada = enviada;
    }
  }

  // Emitir eventos WebSocket en segundo plano
  try {
    notificarMisionAsignada({
      notificacionId: notificacionActualizada.id,
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      tipoMision: resultado.mision.tipoMision,
      tipoUnidad: "PATRULLA",
      patrullaId: resultado.patrulla.id,
      cuadrillaId: null,
      incidenteId: resultado.incidente.id,
      incidenteCodigo: resultado.incidente.codigo,
      incidenteFolio: resultado.incidente.folio ?? null,
      tipoAfectacion: resultado.incidente.tipoAfectacion ?? null,
      direccion: resultado.incidente.direccion ?? null,
      prioridad: resultado.mision.prioridad,
      asignadoEn: resultado.mision.creadoEn,
    });

    if (notificacionActualizada) {
      notificarTrazabilidadActualizada({
        notificacionId: notificacionActualizada.id,
        misionId: resultado.mision.id,
        incidenteId: resultado.incidente.id,
        patrullaId: resultado.patrulla.id,
        cuadrillaId: null,
        tipoUnidad: "PATRULLA",
        estado: notificacionActualizada.estado,
        intentosEnvio: notificacionActualizada.intentosEnvio,
        creadaAt: notificacionActualizada.creadaAt,
        enviadaAt: notificacionActualizada.enviadaAt,
        recibidaAt: notificacionActualizada.recibidaAt,
        leidaAt: notificacionActualizada.leidaAt,
        actualizadoEn: new Date().toISOString(),
      });
    }

    const actualizadoEnPatrulla = new Date().toISOString();
    notificarIncidenteActualizado({
      id: resultado.incidente.id,
      codigo: resultado.incidente.codigo,
      nuevoEstado: resultado.incidente.estado,
      prioridad: resultado.incidente.prioridad,
      actualizadoEn: actualizadoEnPatrulla,
    });

    emitirActualizacionSeguimientoCiudadano({
      codigoSeguimiento: resultado.incidente.codigoSeguimiento,
      estado: "VERIFICANDO",
      actualizadoEn: actualizadoEnPatrulla,
    });

    notificarPatrullaActualizada({
      patrullaId: resultado.patrulla.id,
      nombre: resultado.patrulla.nombre,
      estado: resultado.patrulla.estado,
      cuadranteId: resultado.patrulla.cuadranteId,
      usuarioLiderId: resultado.patrulla.usuarioLiderId,
      misionActivaId: resultado.mision.id,
      incidenteId: resultado.incidente.id,
      actualizadoEn: new Date().toISOString(),
    });

    if (resultado.hitoInicial?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hitoInicial.id,
        misionId: resultado.mision.id,
        hito: resultado.hitoInicial.hito,
        descripcion: resultado.hitoInicial.descripcion,
        registradoPorId: operadorId,
        creadoEn: resultado.hitoInicial.creadoEn,
      });
    }
  } catch (error) {
    console.error("Error al emitir eventos WebSocket tras asignar patrulla:", error);
  }

  return {
    message: "Misión de verificación creada y patrulla despachada exitosamente.",
    data: {
      mision: resultado.mision,
      incidente: {
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        estado: resultado.incidente.estado,
      },
      patrulla: {
        id: resultado.patrulla.id,
        nombre: resultado.patrulla.nombre,
        estado: resultado.patrulla.estado,
      },
      hitoInicial: resultado.hitoInicial,
      notificacion: notificacionActualizada,
    },
  };
}
/**
 * HU-36 / HU-40 - Servicio de negocio para confirmar y aceptar una misión asignada
 * a una patrulla verificadora (HU-36) o a una cuadrilla operativa (HU-40).
 *
 * 1. Ejecuta la transición atómica en base de datos (`DESPACHADA` -> `EN_CURSO`, `fecha_inicio = CURRENT_TIMESTAMP`,
 *    registro de hito `'MISION_ACEPTADA'` en `mision_hito`).
 * 2. Para cuadrilla (HU-40): actualiza `cuadrilla.estado = 'EN_MISION'`, `incidente.estado = 'EN_ATENCION'`,
 *    y emite `mision:actualizada`, `incidente:actualizado` y `cuadrilla:actualizada` al Centro de Mando.
 * 3. Para patrulla (HU-36): mantiene patrulla en `EN_VERIFICACION` e incidente en `VERIFICANDO`,
 *    y emite `mision:actualizada`.
 */
export async function aceptarMisionService(
  misionId: string,
  usuarioId: string,
  esAdmin = false,
  input?: AceptarMisionInput,
  opcionesPermiso?: {
    puedeEjecutarCuadrilla?: boolean;
    puedeVerificarPatrulla?: boolean;
  }
): Promise<AceptarMisionResponse> {
  const resultado = opcionesPermiso
    ? await aceptarMisionPatrullaRepo(misionId, usuarioId, esAdmin, input, opcionesPermiso)
    : await aceptarMisionPatrullaRepo(misionId, usuarioId, esAdmin, input);

  if (resultado.cuadrilla) {
    try {
      notificarMisionActualizada({
        misionId: resultado.mision.id,
        codigo: resultado.mision.codigo,
        estado: resultado.mision.estado,
        tipoMision: resultado.mision.tipoMision,
        patrullaId: resultado.mision.patrullaId,
        cuadrillaId: resultado.mision.cuadrillaId ?? resultado.cuadrilla.id,
        cuadrillaNombre: resultado.cuadrilla.nombre,
        incidenteId: resultado.mision.incidenteId,
        incidenteCodigo: resultado.incidente?.codigo ?? null,
        prioridad: resultado.incidente?.prioridad ?? resultado.mision.prioridad,
        fechaInicio: resultado.mision.fechaInicio,
        hito: {
          id: resultado.hito.id,
          hito: resultado.hito.hito,
          descripcion: resultado.hito.descripcion,
          registradoPorId: resultado.hito.registradoPorId,
          creadoEn: resultado.hito.creadoEn,
        },
        actualizadoEn: resultado.mision.actualizadoEn,
      });

      if (resultado.incidente?.id) {
        notificarIncidenteActualizado({
          id: resultado.incidente.id,
          codigo: resultado.incidente.codigo,
          nuevoEstado: resultado.incidente.estado || "EN_ATENCION",
          prioridad: resultado.incidente.prioridad ?? resultado.mision.prioridad,
          cuadrillaAceptada: true,
          actualizadoEn: resultado.mision.actualizadoEn,
        });
      }

      emitirCuadrillaActualizada({
        id: resultado.cuadrilla.id,
        nombre: resultado.cuadrilla.nombre,
        estado: resultado.cuadrilla.estado,
        cuadranteId: resultado.cuadrilla.cuadranteId ?? null,
      });
    } catch (error) {
      console.error("Error al emitir eventos WebSocket tras aceptar asignación de cuadrilla:", error);
    }

    return {
      message:
        "Asignación de misión aceptada exitosamente. La cuadrilla inicia el desplazamiento y asume la atención del incidente.",
      data: {
        mision: resultado.mision,
        cuadrilla: {
          id: resultado.cuadrilla.id,
          nombre: resultado.cuadrilla.nombre,
          estado: resultado.cuadrilla.estado,
          cuadranteId: resultado.cuadrilla.cuadranteId ?? null,
        },
        patrulla: resultado.patrulla,
        incidente: resultado.incidente,
        hito: resultado.hito,
      },
    };
  }

  try {
    notificarMisionActualizada({
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      estado: resultado.mision.estado,
      tipoMision: resultado.mision.tipoMision,
      patrullaId: resultado.mision.patrullaId,
      incidenteId: resultado.mision.incidenteId,
      fechaInicio: resultado.mision.fechaInicio,
      hito: {
        id: resultado.hito.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        creadoEn: resultado.hito.creadoEn,
      },
      actualizadoEn: resultado.mision.actualizadoEn,
    });

    if (resultado.recuperacionActualizadaId) {
      const detalleRec = await obtenerRecuperacionDetallePorIdRepo(
        resultado.recuperacionActualizadaId
      );
      if (detalleRec) {
        emitirRecuperacionActualizada({
          ...detalleRec,
          accion: "EN_EJECUCION",
        });
      }
    }

    if (resultado.hito?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hito.id,
        misionId: resultado.hito.misionId ?? resultado.mision.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        latitud: resultado.hito.latitud,
        longitud: resultado.hito.longitud,
        creadoEn: resultado.hito.creadoEn,
      });
    }
  } catch (error) {
    console.error("Error al emitir evento WebSocket mision:actualizada:", error);
  }

  return {
    message:
      resultado.mision.tipoMision === "RECUPERACION"
        ? "Misión de recuperación aceptada exitosamente. Operativo en ejecución."
        : "Misión aceptada exitosamente. La patrulla se encuentra en trayecto para iniciar la evaluación.",
    data: {
      mision: resultado.mision,
      patrulla: resultado.patrulla,
      incidente: resultado.incidente,
      hito: resultado.hito,
    },
  };
}

export async function reportarCierreRecuperacionService(
  misionId: string,
  usuarioId: string,
  esAdmin = false,
  input: ReportarCierreRecuperacionInput
): Promise<ReportarCierreRecuperacionResponse> {
  const resultado = await reportarCierreRecuperacionRepo(
    misionId,
    usuarioId,
    esAdmin,
    input
  );

  try {
    const detalleRec = await obtenerRecuperacionDetallePorIdRepo(resultado.recuperacionId);
    if (detalleRec) {
      emitirRecuperacionActualizada({
        ...detalleRec,
        accion: "REPORTE_TERRENO",
      });
    }

    notificarMisionActualizada({
      misionId: resultado.misionId,
      codigo: resultado.misionCodigo,
      estado: "EN_CURSO",
      tipoMision: "RECUPERACION",
      patrullaId: resultado.patrullaId,
      incidenteId: null,
      fechaInicio: resultado.fechaInicio,
      hito: {
        id: resultado.hito.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        creadoEn: resultado.hito.creadoEn,
      },
      actualizadoEn: resultado.reportePatrulla.reportadoEn,
    });

    if (resultado.hito?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hito.id,
        misionId: resultado.hito.misionId ?? resultado.misionId,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        latitud: resultado.hito.latitud,
        longitud: resultado.hito.longitud,
        creadoEn: resultado.hito.creadoEn,
      });
    }
  } catch (error) {
    console.error(
      "Error al emitir notificaciones Socket.io tras reporte de cierre de recuperación:",
      error
    );
  }

  return {
    message:
      "Reporte de cierre enviado al Centro de Mando. Pendiente de confirmación formal.",
    data: {
      misionId: resultado.misionId,
      recuperacionId: resultado.recuperacionId,
      reportePatrulla: resultado.reportePatrulla,
      hito: resultado.hito,
    },
  };
}

/**
 * HU-39 - Servicio de negocio para enviar el informe técnico de verificación en terreno
 * y cerrar la misión inicial de patrullaje.
 *
 * 1. Ejecuta la transacción atómica (`reporte_terreno`, `mision = COMPLETADA`,
 *    `patrulla_verificadora = DISPONIBLE`, actualización de `incidente` a `VERIFICANDO` o `NO_ABORDABLE`,
 *    derivación FIBE si corresponde y registro de hito `VERIFICACION_COMPLETADA`).
 * 2. Emite los eventos WebSocket `mision:actualizada`, `incidente:actualizado` y
 *    `patrulla:actualizada` / `patrulla:liberada` hacia la sala `encargado` vía Redis.
 */
export async function enviarReporteVerificacionService(
  misionId: string,
  usuarioId: string,
  esAdmin = false,
  input: CrearReporteVerificacionInput
): Promise<EnviarReporteVerificacionResponse> {
  const resultado = await crearReporteVerificacionYCerrarMisionRepo(
    misionId,
    usuarioId,
    esAdmin,
    input
  );

  // Normalizar URLs de adjuntos (compatibilidad Caddy /uploads/...)
  const adjuntosNormalizados: AdjuntoEvidencia[] =
    resultado.reporteTerreno.adjuntos.map((adj) => {
      let urlNorm = adj.url;
      if (
        !urlNorm.startsWith("http://") &&
        !urlNorm.startsWith("https://") &&
        !urlNorm.startsWith("/")
      ) {
        urlNorm = `/${urlNorm}`;
      }
      return { ...adj, url: urlNorm };
    });

  const reporteTerrenoDto: ReporteTerrenoDetalle = {
    ...resultado.reporteTerreno,
    adjuntos: adjuntosNormalizados,
  };

  try {
    notificarMisionActualizada({
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      estado: resultado.mision.estado,
      tipoMision: resultado.mision.tipoMision,
      patrullaId: resultado.mision.patrullaId,
      incidenteId: resultado.mision.incidenteId,
      incidenteCodigo: resultado.incidente?.codigo ?? null,
      fechaInicio: resultado.mision.fechaInicio,
      fechaCierre: resultado.mision.fechaCierre,
      hito: {
        id: resultado.hito.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        creadoEn: resultado.hito.creadoEn,
      },
      reporteTerreno: reporteTerrenoDto as unknown as Record<string, unknown>,
      actualizadoEn: resultado.mision.actualizadoEn,
    });

    if (resultado.incidente) {
      notificarIncidenteActualizado({
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        nuevoEstado: resultado.incidente.estado,
        prioridad: resultado.incidente.prioridad,
        requiereAsistenciaSocial: resultado.incidente.requiereAsistenciaSocial,
        verificado: true,
        ...(resultado.incidente.estado !== "EN_ATENCION"
          ? {
              apoyoSolicitado: false,
              requiereCuadrillaAdicional: false,
              detalleApoyoRequerido: null,
            }
          : {}),
        motivoNoAbordable: resultado.incidente.motivoNoAbordable,
        fechaCierre: resultado.incidente.fechaCierre,
        dictamen: reporteTerrenoDto.dictamen ?? null,
        justificacion: resultado.incidente.motivoNoAbordable,
        reporteTerreno: reporteTerrenoDto as unknown as Record<string, unknown>,
        actualizadoEn: resultado.mision.actualizadoEn,
      });

      if (resultado.incidente.estado === "NO_ABORDABLE") {
        emitirActualizacionSeguimientoCiudadano({
          codigoSeguimiento: resultado.incidente.codigoSeguimiento,
          estado: "NO_ABORDABLE",
          actualizadoEn: resultado.mision.actualizadoEn,
          motivoNoAbordable: resultado.incidente.motivoNoAbordable,
        });
      }
    }

    if (resultado.devolucionTemporales) {
      emitirPostDevolucionTemporales(resultado.devolucionTemporales);
    }

    if (resultado.patrulla && resultado.patrulla.estado === "DISPONIBLE") {
      notificarPatrullaActualizada({
        patrullaId: resultado.patrulla.id,
        nombre: resultado.patrulla.nombre,
        estado: resultado.patrulla.estado,
        cuadranteId: resultado.patrulla.cuadranteId,
        usuarioLiderId: resultado.patrulla.usuarioLiderId,
        misionActivaId: null,
        incidenteId: null,
        actualizadoEn: resultado.mision.actualizadoEn,
      });

      if (resultado.incidente) {
        notificarPatrullaLiberada({
          patrullaId: resultado.patrulla.id,
          nombre: resultado.patrulla.nombre,
          misionPreviaId: resultado.mision.id,
          incidenteId: resultado.incidente.id,
          estado: "DISPONIBLE",
          liberadaEn: resultado.mision.actualizadoEn,
        });
      }
    }

    if (resultado.hito?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hito.id,
        misionId: resultado.hito.misionId ?? resultado.mision.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        latitud: resultado.hito.latitud,
        longitud: resultado.hito.longitud,
        metadatos: resultado.hito.metadatos,
        creadoEn: resultado.hito.creadoEn,
      });
    }
  } catch (error) {
    console.error(
      "Error no bloqueante al emitir eventos WebSocket tras enviar reporte de verificación:",
      error
    );
  }

  const mensaje =
    reporteTerrenoDto.dictamen === "NO_ABORDABLE"
      ? "Informe técnico registrado, misión cerrada e incidente marcado como No Abordable exitosamente."
      : "Informe técnico de verificación registrado y misión cerrada exitosamente.";

  return {
    message: mensaje,
    data: {
      reporteTerreno: reporteTerrenoDto,
      mision: resultado.mision,
      patrulla: resultado.patrulla
        ? {
            id: resultado.patrulla.id,
            nombre: resultado.patrulla.nombre,
            estado: resultado.patrulla.estado,
          }
        : null,
      incidente: resultado.incidente,
      hito: resultado.hito,
    },
  };
}

/**
 * HU-41 / HU-69 - Servicio de negocio unificado para rechazar una misión asignada
 * a una cuadrilla operativa o a una patrulla verificadora.
 *
 * 1. Invoca la transacción atómica en repositorio (`mision.estado = 'RECHAZADA'`,
 *    `justificacion_rechazo`, liberación de unidad a `'DISPONIBLE'`, retorno de incidente
 *    a `'VERIFICANDO'` o `'REPORTADO'`, registro del hito `'RECHAZADA'` en `mision_hito`).
 * 2. Emite en tiempo real vía Socket.io / Redis:
 *    - `'mision:rechazada'` hacia `'encargado'`, `'sala:encargados'`, `'supervisor'` y sala de unidad.
 *    - `'incidente:actualizado'` para habilitar la reasignación inmediata en el Kanban.
 *    - `'cuadrilla:actualizada'` o `'patrulla:actualizada'` según el tipo de unidad.
 */
export async function rechazarMisionService(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: RechazarMisionInput,
  permisosUsuario?: string[]
): Promise<RechazarMisionResponse> {
  const resultado = await rechazarMisionRepo(
    misionId,
    usuarioId,
    input.justificacionRechazo,
    esAdmin,
    {
      latitud: input.latitud,
      longitud: input.longitud,
    },
    permisosUsuario
  );

  const cuadrillaRes = "cuadrilla" in resultado ? resultado.cuadrilla : undefined;
  const patrullaRes = "patrulla" in resultado ? resultado.patrulla : undefined;

  try {
    notificarMisionRechazada({
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      tipoMision: resultado.mision.tipoMision ?? (cuadrillaRes ? "ATENCION_CUADRILLA" : "VERIFICACION"),
      motivo: resultado.mision.justificacionRechazo,
      justificacionRechazo: resultado.mision.justificacionRechazo,
      cuadrillaId: cuadrillaRes ? cuadrillaRes.id : null,
      cuadrillaNombre: cuadrillaRes ? cuadrillaRes.nombre : null,
      patrullaId: patrullaRes ? patrullaRes.id : null,
      patrullaNombre: patrullaRes ? patrullaRes.nombre : null,
      incidenteId: resultado.incidente?.id ?? null,
      incidenteCodigo: resultado.incidente?.codigo ?? null,
      incidenteEstado: resultado.incidente?.estado ?? null,
      rechazadoPorId: usuarioId,
      rechazadoEn: resultado.mision.actualizadoEn,
    });

    if (resultado.incidente?.id && resultado.incidenteActualizado !== false) {
      const estadoOp = (resultado as { estadoOperativo?: { apoyoSolicitado: boolean; requiereCuadrillaAdicional: boolean; detalleApoyoRequerido: string | null } }).estadoOperativo;
      notificarIncidenteActualizado({
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        nuevoEstado: resultado.incidente.estado,
        prioridad: resultado.incidente.prioridad,
        ...(cuadrillaRes && resultado.incidente.estado === "VERIFICANDO"
          ? { verificado: true }
          : {}),
        ...(estadoOp
          ? {
              apoyoSolicitado: estadoOp.apoyoSolicitado,
              requiereCuadrillaAdicional: estadoOp.requiereCuadrillaAdicional,
              detalleApoyoRequerido: estadoOp.detalleApoyoRequerido,
            }
          : {}),
        actualizadoEn: resultado.mision.actualizadoEn,
      });

      if (resultado.incidente.estado in DETALLE_ESTADOS_SEGUIMIENTO) {
        emitirActualizacionSeguimientoCiudadano({
          codigoSeguimiento: resultado.incidente.codigoSeguimiento,
          estado: resultado.incidente.estado as EstadoSeguimientoCiudadano,
          actualizadoEn: resultado.mision.actualizadoEn,
        });
      }
    }

    if (cuadrillaRes) {
      emitirCuadrillaActualizada({
        id: cuadrillaRes.id,
        nombre: cuadrillaRes.nombre,
        estado: cuadrillaRes.estado,
        cuadranteId: cuadrillaRes.cuadranteId ?? null,
        actualizadoEn: resultado.mision.actualizadoEn,
      });
    } else if (patrullaRes?.id) {
      notificarPatrullaActualizada({
        patrullaId: patrullaRes.id,
        nombre: patrullaRes.nombre,
        estado: patrullaRes.estado,
        cuadranteId: patrullaRes.cuadranteId ?? null,
        usuarioLiderId: patrullaRes.usuarioLiderId ?? null,
        misionActivaId: null,
        incidenteId: null,
        actualizadoEn: resultado.mision.actualizadoEn,
      });

      if (patrullaRes.estado === "DISPONIBLE") {
        await detenerTelemetriaUnidadService(
          "PATRULLA",
          patrullaRes.id,
          "MISION_RECHAZADA"
        ).catch(() => {});
      }
    }

    if (resultado.hito?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hito.id,
        misionId: resultado.hito.misionId ?? resultado.mision.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId ?? usuarioId,
        latitud: resultado.hito.latitud,
        longitud: resultado.hito.longitud,
        creadoEn: resultado.hito.creadoEn,
      });
    }
  } catch (error) {
    console.error("Error al emitir eventos WebSocket tras rechazar misión:", error);
  }

  const estadoIncidenteRaw = resultado.incidente?.estado ?? "REPORTADO";
  const estadoIncidente = formatearEstadoLegible(estadoIncidenteRaw);

  if (cuadrillaRes) {
    const parteCuadrilla =
      cuadrillaRes.estado === "DISPONIBLE"
        ? "La cuadrilla ha vuelto a estado Disponible"
        : `La cuadrilla permanece en estado ${formatearEstadoLegible(cuadrillaRes.estado)}`;

    let message: string;
    if (!resultado.incidente) {
      message = `Misión rechazada exitosamente. ${parteCuadrilla}.`;
    } else if (resultado.incidenteActualizado === false) {
      message = `Misión rechazada exitosamente. ${parteCuadrilla} y el incidente mantiene su estado ${estadoIncidente} al contar con otra misión activa.`;
    } else {
      message = `Misión rechazada exitosamente. ${parteCuadrilla} y el incidente ha retornado a ${estadoIncidente} para su reasignación.`;
    }

    return {
      message,
      data: {
        mision: resultado.mision,
        cuadrilla: cuadrillaRes,
        incidente: resultado.incidente,
        hito: resultado.hito,
      },
    };
  }

  let messagePatrulla: string;
  if (resultado.incidenteActualizado === false) {
    messagePatrulla = `Misión rechazada exitosamente. El incidente mantiene su estado ${estadoIncidente} al contar con otra misión activa.`;
  } else if (patrullaRes && patrullaRes.estado !== "DISPONIBLE") {
    messagePatrulla = `Misión rechazada exitosamente. La patrulla permanece en estado ${formatearEstadoLegible(patrullaRes.estado)} y el incidente ha vuelto a estado ${estadoIncidente} para su reasignación.`;
  } else {
    messagePatrulla = `Misión rechazada exitosamente. El incidente ha vuelto a estado ${estadoIncidente} para su reasignación.`;
  }

  return {
    message: messagePatrulla,
    data: {
      mision: resultado.mision,
      patrulla: patrullaRes,
      incidente: resultado.incidente,
      hito: resultado.hito,
    },
  };
}

/**
 * HU-68 - Servicio de negocio para enviar el informe técnico final de resolución de la emergencia
 * y cerrar la misión operativa de cuadrilla.
 *
 * 1. Ejecuta la transacción atómica (`cerrarMisionCuadrillaRepo`): descuenta materiales consumidos,
 *    crea `reporte_terreno` (`REPORTE_CUADRILLA`), actualiza `mision.estado = 'COMPLETADA'`,
 *    transiciona `cuadrilla.estado = 'DISPONIBLE'` (si no posee otra misión activa) y registra
 *    el hito `MISION_COMPLETADA` en `mision_hito`. El incidente permanece abierto hasta H86.
 * 2. Emite eventos WebSocket `mision:actualizada`, `incidente:actualizado` (salas `encargado` y `mapa`),
 *    `cuadrilla:actualizada` y `recurso:actualizado`.
 */
export async function cerrarMisionCuadrillaService(
  misionId: string,
  usuarioId: string,
  esAdmin = false,
  input: CerrarMisionCuadrillaInput
): Promise<CerrarMisionCuadrillaResponse> {
  const resultado = await cerrarMisionCuadrillaRepo(
    misionId,
    usuarioId,
    esAdmin,
    input
  );

  // Normalizar URLs de adjuntos para compatibilidad con Caddy (/uploads/...)
  const adjuntosNormalizados: AdjuntoEvidencia[] =
    resultado.reporteTerreno.adjuntos.map((adj) => {
      let urlNorm = adj.url;
      if (
        !urlNorm.startsWith("http://") &&
        !urlNorm.startsWith("https://") &&
        !urlNorm.startsWith("/")
      ) {
        urlNorm = `/${urlNorm}`;
      }
      return { ...adj, url: urlNorm };
    });

  const reporteTerrenoDto: ReporteTerrenoDetalle = {
    ...resultado.reporteTerreno,
    adjuntos: adjuntosNormalizados,
  };

  try {
    notificarMisionActualizada({
      misionId: resultado.mision.id,
      codigo: resultado.mision.codigo,
      estado: resultado.mision.estado,
      tipoMision: resultado.mision.tipoMision,
      cuadrillaId: resultado.mision.cuadrillaId,
      cuadrillaNombre: resultado.cuadrilla.nombre,
      incidenteId: resultado.mision.incidenteId,
      incidenteCodigo: resultado.incidente?.codigo ?? null,
      fechaInicio: resultado.mision.fechaInicio,
      fechaCierre: resultado.mision.fechaCierre,
      hito: {
        id: resultado.hito.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        creadoEn: resultado.hito.creadoEn,
      },
      reporteTerreno: reporteTerrenoDto as unknown as Record<string, unknown>,
      actualizadoEn: resultado.mision.actualizadoEn,
    });

    if (resultado.incidente) {
      const estadoOperativo = resultado.estadoOperativoIncidente;
      notificarIncidenteActualizado({
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        nuevoEstado: resultado.incidente.estado,
        prioridad: resultado.incidente.prioridad,
        requiereAsistenciaSocial: resultado.incidente.requiereAsistenciaSocial,
        cuadrillaAceptada: estadoOperativo?.cuadrillaAceptada ?? true,
        tieneMisionEnCurso: estadoOperativo?.tieneMisionEnCurso ?? false,
        faenasCuadrillaCompletadas: estadoOperativo?.faenasCuadrillaCompletadas ?? true,
        ...(estadoOperativo
          ? {
              apoyoSolicitado: estadoOperativo.apoyoSolicitado,
              requiereCuadrillaAdicional: estadoOperativo.requiereCuadrillaAdicional,
              detalleApoyoRequerido: estadoOperativo.detalleApoyoRequerido,
            }
          : {}),
        reporteTerreno: reporteTerrenoDto as unknown as Record<string, unknown>,
        actualizadoEn: resultado.mision.actualizadoEn,
      });
    }

    if (resultado.cuadrilla.estado === "DISPONIBLE") {
      emitirCuadrillaActualizada({
        id: resultado.cuadrilla.id,
        nombre: resultado.cuadrilla.nombre,
        estado: resultado.cuadrilla.estado,
        cuadranteId: resultado.cuadrilla.cuadranteId,
      });
    }

    for (const rec of resultado.recursosActualizados) {
      emitirRecursoActualizado({
        id: rec.id,
        nombre: rec.nombre,
        cantidadInventario: rec.cantidadInventarioActual,
        cantidadEnUso: rec.cantidadEnUsoActual,
        estado: rec.estado,
        actualizadoEn: resultado.mision.actualizadoEn,
      });
    }

    if (resultado.hito?.id) {
      await emitirMisionHitoRegistrado({
        id: resultado.hito.id,
        misionId: resultado.hito.misionId ?? resultado.mision.id,
        hito: resultado.hito.hito,
        descripcion: resultado.hito.descripcion,
        registradoPorId: resultado.hito.registradoPorId,
        latitud: resultado.hito.latitud,
        longitud: resultado.hito.longitud,
        metadatos: resultado.hito.metadatos,
        creadoEn: resultado.hito.creadoEn,
      });
    }
  } catch (error) {
    console.error(
      "Error no bloqueante al emitir eventos WebSocket tras cerrar misión de cuadrilla:",
      error
    );
  }

  const mensaje =
    resultado.cuadrilla.estado === "DISPONIBLE"
      ? "Informe técnico final registrado, misión cerrada y cuadrilla disponible exitosamente."
      : "Informe técnico final registrado y misión cerrada exitosamente. La cuadrilla mantiene misiones activas pendientes.";

  return {
    message: mensaje,
    data: {
      reporteTerreno: reporteTerrenoDto,
      mision: resultado.mision,
      cuadrilla: {
        id: resultado.cuadrilla.id,
        nombre: resultado.cuadrilla.nombre,
        estado: resultado.cuadrilla.estado,
        cuadranteId: resultado.cuadrilla.cuadranteId,
      },
      incidente: resultado.incidente,
      recursosActualizados: resultado.recursosActualizados,
      hito: resultado.hito,
    },
  };
}
// HU-44: Solicitar Apoyo Adicional en Terreno
// ========================================================

/**
 * Registra la solicitud de apoyo adicional de una cuadrilla (o unidad en terreno),
 * emite una alerta visual prioritaria en tiempo real hacia la sala `encargado` del Centro
 * de Mando y notifica la actualización del incidente para mostrar el badge en Kanban.
 */
export async function solicitarApoyoMisionService(
  misionId: string,
  usuarioId: string,
  esAdmin: boolean,
  input: SolicitarApoyoMisionInput
): Promise<SolicitarApoyoMisionResponse> {
  const resultado = await registrarSolicitudApoyoMisionRepo(
    misionId,
    usuarioId,
    esAdmin,
    input
  );

  if (resultado.hito) {
    try {
      await emitirMisionHitoRegistrado({
        ...resultado.hito,
        registradoPor: resultado.evaluadorId
          ? {
              id: resultado.evaluadorId,
              nombre: resultado.evaluadorNombre ?? "",
              email: null,
              rolNombre: null,
            }
          : null,
      });
    } catch (error) {
      console.error(
        "Error no bloqueante al emitir hito APOYO_SOLICITADO en tiempo real:",
        error
      );
    }
  }

  let alertaEmitida = false;
  if (resultado.requiereApoyoAdicional && resultado.detalleApoyoRequerido) {
    try {
      notificarApoyoSolicitado({
        reporteId: resultado.reporteId,
        misionId: resultado.misionId,
        misionCodigo: resultado.misionCodigo,
        incidenteId: resultado.incidente?.id ?? null,
        incidenteCodigo: resultado.incidente?.codigo ?? null,
        cuadrillaId: resultado.cuadrillaId,
        cuadrillaNombre: resultado.cuadrillaNombre,
        evaluadorId: resultado.evaluadorId,
        evaluadorNombre: resultado.evaluadorNombre,
        requiereApoyoAdicional: true,
        requiereCuadrillaAdicional: resultado.requiereCuadrillaAdicional,
        detalleApoyoRequerido: resultado.detalleApoyoRequerido,
        prioridadAlerta: "ALTA",
        solicitadoEn: resultado.creadoEn,
      });

      if (resultado.incidente) {
        notificarIncidenteActualizado({
          id: resultado.incidente.id,
          codigo: resultado.incidente.codigo,
          nuevoEstado: resultado.incidente.estado,
          prioridad: resultado.incidente.prioridad,
          apoyoSolicitado: true,
          requiereCuadrillaAdicional: resultado.requiereCuadrillaAdicional,
          detalleApoyoRequerido: resultado.detalleApoyoRequerido,
          actualizadoEn: resultado.creadoEn,
        });
      }
      alertaEmitida = true;
    } catch (error) {
      console.error(
        "Error no bloqueante al emitir alerta WebSocket de apoyo adicional:",
        error
      );
    }
  } else if (!resultado.requiereApoyoAdicional && resultado.incidente) {
    try {
      const estadoOp = resultado.estadoOperativoIncidente;
      notificarIncidenteActualizado({
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        nuevoEstado: resultado.incidente.estado,
        prioridad: resultado.incidente.prioridad,
        apoyoSolicitado: estadoOp?.apoyoSolicitado ?? false,
        requiereCuadrillaAdicional: estadoOp?.requiereCuadrillaAdicional ?? false,
        detalleApoyoRequerido: estadoOp?.detalleApoyoRequerido ?? null,
        actualizadoEn: resultado.creadoEn,
      });
    } catch (error) {
      console.error(
        "Error no bloqueante al notificar limpieza de apoyo adicional:",
        error
      );
    }
  }

  return {
    message: resultado.requiereApoyoAdicional
      ? "Solicitud de apoyo adicional registrada y alertada al Centro de Mando exitosamente."
      : "Reporte de terreno registrado sin requerimiento de apoyo adicional.",
    data: {
      reporteId: resultado.reporteId,
      misionId: resultado.misionId,
      misionCodigo: resultado.misionCodigo,
      incidenteId: resultado.incidente?.id ?? null,
      requiereApoyoAdicional: resultado.requiereApoyoAdicional,
      requiereCuadrillaAdicional: resultado.requiereCuadrillaAdicional,
      detalleApoyoRequerido: resultado.detalleApoyoRequerido,
      hito: resultado.hito,
      alertaEmitida,
      creadoEn: resultado.creadoEn,
    },
  };
}
