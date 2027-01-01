import { NotFoundError } from "@/modules/seguridad/errors";
import {
  obtenerDatosCrudosAlfa37gRepo,
  obtenerCuadrantePorIdRepo,
  obtenerEventoAtpPorIdRepo,
  obtenerPerfilEmisorPorIdRepo,
  obtenerSiguienteCorrelativoAnualRepo,
  registrarAuditoriaExportacionRepo,
} from "./senapred-alfa37g.repository";
import { generarCsvInformeAlfaOficial } from "./senapred-alfa37g.csv";
import { generarPdfInformeAlfaOficial } from "./senapred-alfa37g.pdf";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  CATEGORIAS_AFECTACION_PERSONAS_SENAPRED,
  type BorradorInformeAlfaData,
  type BorradorInformeAlfaQuery,
  type EmitirInformeAlfaBody,
  type ExportarSenapredAlfa37gQuery,
  type FormatoSenapred,
  type InformeAlfaOficialConsolidado,
  type ResumenMetricasAuditoriaAlfa37g,
} from "./senapred-alfa37g.schema";
import {
  construirBorradorInformeAlfa,
  construirNombreArchivoInformeAlfa,
  extraerCorrelativoDesdeNumeroInforme,
  formatearFechaCortaChile,
  formatearFechaHoraChile,
  formatearHora24hChile,
  normalizarMatrizAfectacionPersonas,
  obtenerAnioChile,
} from "./senapred-alfa37g.utils";

export interface UsuarioSolicitanteAlfa37g {
  id: string;
  nombre: string;
  rol: string;
  rut?: string | null;
  email?: string | null;
  cuadranteNombre?: string | null;
}

export interface ResultadoExportacionAlfa37g {
  buffer: Buffer;
  contentType: string;
  nombreArchivo: string;
  auditoriaId: string;
  numeroInforme: string;
  formato: FormatoSenapred;
  resumenMetricas: ResumenMetricasAuditoriaAlfa37g;
}

export async function obtenerBorradorInformeAlfaService(
  query: BorradorInformeAlfaQuery,
  usuario: UsuarioSolicitanteAlfa37g
): Promise<BorradorInformeAlfaData> {
  const eventoAtp = await obtenerEventoAtpPorIdRepo(query.eventoAtpId);
  if (!eventoAtp) {
    throw new NotFoundError(
      `El Evento ATP '${query.eventoAtpId}' no existe en el sistema.`
    );
  }

  const cuadrante = query.cuadranteId
    ? await obtenerCuadrantePorIdRepo(query.cuadranteId)
    : null;
  if (query.cuadranteId && !cuadrante) {
    throw new NotFoundError(
      `El cuadrante municipal '${query.cuadranteId}' no existe en el sistema.`
    );
  }

  const ahora = new Date();
  const anioActual = obtenerAnioChile(ahora);

  const [crudos, perfilEmisor, correlativoSugerido] = await Promise.all([
    obtenerDatosCrudosAlfa37gRepo({
      eventoAtpId: eventoAtp.id,
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      cuadranteId: query.cuadranteId,
      eventoFechaInicio: eventoAtp.fecha_inicio,
      eventoFechaTermino: eventoAtp.fecha_termino,
    }),
    typeof obtenerPerfilEmisorPorIdRepo === "function"
      ? obtenerPerfilEmisorPorIdRepo(usuario.id)
      : Promise.resolve(null),
    typeof obtenerSiguienteCorrelativoAnualRepo === "function"
      ? obtenerSiguienteCorrelativoAnualRepo(anioActual)
      : Promise.resolve(1),
  ]);

  return construirBorradorInformeAlfa(crudos, {
    eventoAtp,
    cuadrante,
    fechaDesde: query.fechaDesde ?? null,
    fechaHasta: query.fechaHasta ?? null,
    correlativoSugerido,
    ahora,
    solicitante: {
      id: usuario.id,
      nombre: perfilEmisor?.nombre || usuario.nombre,
      rol: perfilEmisor?.rol_nombre || usuario.rol,
      telefono: perfilEmisor?.telefono ?? null,
    },
  });
}

export async function emitirInformeAlfaSenapredService(
  body: EmitirInformeAlfaBody,
  usuario: UsuarioSolicitanteAlfa37g,
  meta?: { ip?: string | null; userAgent?: string | null }
): Promise<ResultadoExportacionAlfa37g> {
  const eventoAtp = await obtenerEventoAtpPorIdRepo(body.eventoAtpId);
  if (!eventoAtp) {
    throw new NotFoundError(
      `El Evento ATP '${body.eventoAtpId}' no existe en el sistema.`
    );
  }

  const cuadrante = body.cuadranteId
    ? await obtenerCuadrantePorIdRepo(body.cuadranteId)
    : null;
  if (body.cuadranteId && !cuadrante) {
    throw new NotFoundError(
      `El cuadrante municipal '${body.cuadranteId}' no existe en el sistema.`
    );
  }

  const formato: FormatoSenapred = body.formato ?? "pdf";
  const matrizNormalizada = normalizarMatrizAfectacionPersonas(body.afectacionPersonas);

  let totalPersonasAfectadas = 0;
  let totalNnaAfectados = 0;
  for (const cat of CATEGORIAS_AFECTACION_PERSONAS_SENAPRED) {
    const f = matrizNormalizada[cat];
    totalPersonasAfectadas += f.total;
    totalNnaAfectados += f.nnaH + f.nnaM;
  }

  const danoMenor = Math.max(0, Math.trunc(body.danoViviendas.danoMenor));
  const danoMayor = Math.max(0, Math.trunc(body.danoViviendas.danoMayor));
  const destruida = Math.max(0, Math.trunc(body.danoViviendas.destruida));
  const totalViviendasAfectadas = danoMenor + danoMayor + destruida;

  const ahora = new Date();
  const anioDefault = obtenerAnioChile(ahora);
  const { correlativoAnual, anioInforme } = extraerCorrelativoDesdeNumeroInforme(
    body.numeroInforme,
    anioDefault
  );

  const nombreArchivo = construirNombreArchivoInformeAlfa({
    numeroInforme: body.numeroInforme,
    eventoAtpCodigo: eventoAtp.codigo,
    formato,
  });

  const resumenMetricas: ResumenMetricasAuditoriaAlfa37g = {
    numeroInforme: body.numeroInforme.trim(),
    totalPersonasAfectadas,
    totalNnaAfectados,
    viviendasDanoMenor: danoMenor,
    viviendasDanoMayor: danoMayor,
    viviendasDestruidas: destruida,
    totalViviendasAfectadas,
    tipoEvento: body.tipoEvento,
  };

  const payloadSnapshot = {
    numeroInforme: body.numeroInforme.trim(),
    identificacion: {
      region: "De Los Ríos",
      provincia: "Valdivia",
      comuna: "Valdivia",
      fuente: "Dirección de Gestión de Riesgos de Desastres - Municipalidad de Valdivia",
      contacto: body.contacto.trim(),
    },
    ocurrencia: {
      fecha: body.fechaOcurrencia.trim(),
      hora: body.horaOcurrencia.trim(),
    },
    tipoEvento: body.tipoEvento,
    tipoEventoOtro: body.tipoEvento === "OTRO" ? body.tipoEventoOtro?.trim() || null : null,
    afectacionPersonas: matrizNormalizada,
    danoViviendas: { danoMenor, danoMayor, destruida },
    decisiones: body.decisiones.trim(),
    recursosInvolucrados: body.recursosInvolucrados.trim(),
    evaluacionNecesidades: body.evaluacionNecesidades.trim(),
    observaciones: body.observaciones.trim(),
    responsableNombre: body.responsableNombre.trim(),
  };

  const auditoria = await registrarAuditoriaExportacionRepo({
    formato: formato === "csv" ? "CSV" : "PDF",
    usuarioId: usuario.id,
    fechaDesde: body.fechaDesde ?? null,
    fechaHasta: body.fechaHasta ?? null,
    cuadranteId: cuadrante?.id ?? null,
    eventoAtpId: eventoAtp.id,
    numeroInforme: body.numeroInforme.trim(),
    anioInforme,
    correlativoAnual,
    payloadInforme: payloadSnapshot,
    filtrosAplicados: {
      eventoAtpId: eventoAtp.id,
      eventoAtpCodigo: eventoAtp.codigo,
      cuadranteId: cuadrante?.id ?? null,
      cuadranteNombre: cuadrante?.nombre ?? null,
      fechaDesde: body.fechaDesde ?? null,
      fechaHasta: body.fechaHasta ?? null,
      formato,
    },
    resumenMetricas,
    nombreArchivo,
  });

  const informeFinal: InformeAlfaOficialConsolidado = {
    auditoriaId: auditoria.id,
    formato,
    nombreArchivo,
    emitidoEnIso: auditoria.creado_en.toISOString(),
    emitidoEnTextoChile: formatearFechaHoraChile(auditoria.creado_en),
    numeroInforme: body.numeroInforme.trim(),
    anioInforme,
    correlativoAnual,
    eventoAtp: {
      id: eventoAtp.id,
      codigo: eventoAtp.codigo,
      nombre: eventoAtp.nombre,
      tipoAmenaza: eventoAtp.tipo_amenaza,
      nivelAlerta: eventoAtp.nivel_alerta,
    },
    identificacion: payloadSnapshot.identificacion,
    ocurrencia: payloadSnapshot.ocurrencia,
    tipoEvento: payloadSnapshot.tipoEvento,
    tipoEventoOtro: payloadSnapshot.tipoEventoOtro,
    afectacionPersonas: matrizNormalizada,
    danoViviendas: payloadSnapshot.danoViviendas,
    decisiones: payloadSnapshot.decisiones,
    recursosInvolucrados: payloadSnapshot.recursosInvolucrados,
    evaluacionNecesidades: payloadSnapshot.evaluacionNecesidades,
    observaciones: payloadSnapshot.observaciones,
    responsable: {
      identificacion: payloadSnapshot.responsableNombre,
      fecha: formatearFechaCortaChile(auditoria.creado_en),
      hora: formatearHora24hChile(auditoria.creado_en),
    },
    filtros: {
      fechaDesde: body.fechaDesde ?? null,
      fechaHasta: body.fechaHasta ?? null,
      cuadranteId: cuadrante?.id ?? null,
      cuadranteNombre: cuadrante?.nombre ?? "Todos los cuadrantes comunales",
    },
    resumenMetricas,
  };

  const buffer =
    formato === "csv"
      ? generarCsvInformeAlfaOficial(informeFinal)
      : generarPdfInformeAlfaOficial(informeFinal);

  const contentType =
    formato === "csv" ? "text/csv; charset=utf-8" : "application/pdf";

  await registrarAuditoriaSeguridad({
    evento: "INFORME_SENAPRED_EXPORTADO",
    severidad: "INFO",
    modulo: "REPORTES",
    accion: "EXPORTAR",
    entidadTipo: "reporte_senapred",
    entidadId: auditoria.id,
    entidadNombre: informeFinal.numeroInforme,
    resumen: `Informe Alfa 37-G '${informeFinal.numeroInforme}' exportado en formato ${formato.toUpperCase()}`,
    usuarioId: usuario.id,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
    ruta: "/api/reportes/senapred/alfa37g",
    metodo: "POST",
    codigoHttp: 200,
    detalle: {
      auditoriaExportacionId: auditoria.id,
      numeroInforme: informeFinal.numeroInforme,
      formato: formato.toUpperCase(),
      eventoAtpCodigo: eventoAtp.codigo,
      nombreArchivo,
    },
  });

  return {
    buffer,
    contentType,
    nombreArchivo,
    auditoriaId: auditoria.id,
    numeroInforme: informeFinal.numeroInforme,
    formato,
    resumenMetricas,
  };
}

/**
 * Compatibilidad para exportación directa por GET: consolida el borrador
 * del Evento ATP y lo emite inmediatamente en el formato oficial solicitado.
 */
export async function exportarInformeAlfa37gService(
  query: ExportarSenapredAlfa37gQuery,
  usuario: UsuarioSolicitanteAlfa37g
): Promise<ResultadoExportacionAlfa37g> {
  const borrador = await obtenerBorradorInformeAlfaService(
    {
      eventoAtpId: query.eventoAtpId,
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      cuadranteId: query.cuadranteId,
    },
    usuario
  );

  return emitirInformeAlfaSenapredService(
    {
      eventoAtpId: query.eventoAtpId,
      formato: query.formato ?? "pdf",
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      cuadranteId: query.cuadranteId,
      numeroInforme: borrador.numeroInformeSugerido,
      contacto: borrador.identificacion.contacto,
      fechaOcurrencia: borrador.ocurrencia.fecha,
      horaOcurrencia: borrador.ocurrencia.hora,
      tipoEvento: borrador.tipoEvento,
      tipoEventoOtro: borrador.tipoEventoOtro,
      afectacionPersonas: borrador.afectacionPersonas,
      danoViviendas: borrador.danoViviendas,
      decisiones: borrador.decisiones,
      recursosInvolucrados: borrador.recursosInvolucrados,
      evaluacionNecesidades: borrador.evaluacionNecesidades,
      observaciones: borrador.observaciones,
      responsableNombre: borrador.responsable.identificacion,
    },
    usuario
  );
}
