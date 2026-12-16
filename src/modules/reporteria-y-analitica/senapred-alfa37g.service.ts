import { NotFoundError } from "@/modules/seguridad/errors";
import {
  obtenerDatosCrudosAlfa37gRepo,
  obtenerDelegacionPorIdRepo,
  obtenerEventoAtpPorIdRepo,
  obtenerPerfilEmisorPorIdRepo,
  obtenerSiguienteCorrelativoAnualRepo,
  registrarAuditoriaExportacionRepo,
} from "./senapred-alfa37g.repository";
import { generarCsvInformeAlfaOficial } from "./senapred-alfa37g.csv";
import { generarPdfInformeAlfaOficial } from "./senapred-alfa37g.pdf";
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
  delegacionNombre?: string | null;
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

  const delegacion = query.delegacionId
    ? await obtenerDelegacionPorIdRepo(query.delegacionId)
    : null;
  if (query.delegacionId && !delegacion) {
    throw new NotFoundError(
      `La delegación municipal '${query.delegacionId}' no existe en el sistema.`
    );
  }

  const ahora = new Date();
  const anioActual = obtenerAnioChile(ahora);

  const [crudos, perfilEmisor, correlativoSugerido] = await Promise.all([
    obtenerDatosCrudosAlfa37gRepo({
      eventoAtpId: eventoAtp.id,
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      delegacionId: query.delegacionId,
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
    delegacion,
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
  usuario: UsuarioSolicitanteAlfa37g
): Promise<ResultadoExportacionAlfa37g> {
  const eventoAtp = await obtenerEventoAtpPorIdRepo(body.eventoAtpId);
  if (!eventoAtp) {
    throw new NotFoundError(
      `El Evento ATP '${body.eventoAtpId}' no existe en el sistema.`
    );
  }

  const delegacion = body.delegacionId
    ? await obtenerDelegacionPorIdRepo(body.delegacionId)
    : null;
  if (body.delegacionId && !delegacion) {
    throw new NotFoundError(
      `La delegación municipal '${body.delegacionId}' no existe en el sistema.`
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
    delegacionId: delegacion?.id ?? null,
    eventoAtpId: eventoAtp.id,
    numeroInforme: body.numeroInforme.trim(),
    anioInforme,
    correlativoAnual,
    payloadInforme: payloadSnapshot,
    filtrosAplicados: {
      eventoAtpId: eventoAtp.id,
      eventoAtpCodigo: eventoAtp.codigo,
      delegacionId: delegacion?.id ?? null,
      delegacionNombre: delegacion?.nombre ?? null,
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
      delegacionId: delegacion?.id ?? null,
      delegacionNombre: delegacion?.nombre ?? "Todas las delegaciones comunales",
    },
    resumenMetricas,
  };

  const buffer =
    formato === "csv"
      ? generarCsvInformeAlfaOficial(informeFinal)
      : generarPdfInformeAlfaOficial(informeFinal);

  const contentType =
    formato === "csv" ? "text/csv; charset=utf-8" : "application/pdf";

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
      delegacionId: query.delegacionId,
    },
    usuario
  );

  return emitirInformeAlfaSenapredService(
    {
      eventoAtpId: query.eventoAtpId,
      formato: query.formato ?? "pdf",
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      delegacionId: query.delegacionId,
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
