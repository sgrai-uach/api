import { NotFoundError } from "@/modules/seguridad/errors";
import {
  obtenerDatosCrudosAlfa37gRepo,
  obtenerDelegacionPorIdRepo,
  obtenerEventoAtpPorIdRepo,
  obtenerPerfilEmisorPorIdRepo,
  registrarAuditoriaExportacionRepo,
} from "./senapred-alfa37g.repository";
import { generarCsvInformeAlfa37g } from "./senapred-alfa37g.csv";
import { generarPdfInformeAlfa37g } from "./senapred-alfa37g.pdf";
import type {
  ExportarSenapredAlfa37gQuery,
  FormatoSenapred,
  ResumenMetricasAuditoriaAlfa37g,
} from "./senapred-alfa37g.schema";
import {
  consolidarInformeAlfa37g,
  construirNombreArchivoAlfa37g,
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
  formato: FormatoSenapred;
  resumenMetricas: ResumenMetricasAuditoriaAlfa37g;
}

export async function exportarInformeAlfa37gService(
  query: ExportarSenapredAlfa37gQuery,
  usuario: UsuarioSolicitanteAlfa37g
): Promise<ResultadoExportacionAlfa37g> {
  const delegacion = query.delegacionId
    ? await obtenerDelegacionPorIdRepo(query.delegacionId)
    : null;

  if (query.delegacionId && !delegacion) {
    throw new NotFoundError(
      `La delegación municipal '${query.delegacionId}' no existe en el sistema.`
    );
  }

  const eventoAtp = query.eventoAtpId
    ? await obtenerEventoAtpPorIdRepo(query.eventoAtpId)
    : null;

  if (query.eventoAtpId && !eventoAtp) {
    throw new NotFoundError(
      `El Evento ATP '${query.eventoAtpId}' no existe en el sistema.`
    );
  }

  const formato: FormatoSenapred = query.formato ?? "pdf";

  const [crudos, perfilEmisor] = await Promise.all([
    obtenerDatosCrudosAlfa37gRepo({
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      delegacionId: query.delegacionId,
      eventoAtpId: query.eventoAtpId,
    }),
    typeof obtenerPerfilEmisorPorIdRepo === "function"
      ? obtenerPerfilEmisorPorIdRepo(usuario.id)
      : Promise.resolve(null),
  ]);

  const solicitanteEnriquecido: UsuarioSolicitanteAlfa37g = {
    id: usuario.id,
    nombre: perfilEmisor?.nombre || usuario.nombre,
    rol: perfilEmisor?.rol_nombre || usuario.rol,
    rut: perfilEmisor?.rut ?? usuario.rut ?? null,
    email: perfilEmisor?.email ?? usuario.email ?? null,
    delegacionNombre:
      perfilEmisor?.delegacion_nombre ?? usuario.delegacionNombre ?? null,
  };

  const nombreArchivo = construirNombreArchivoAlfa37g({
    fechaDesde: query.fechaDesde,
    fechaHasta: query.fechaHasta,
    formato,
    delegacionCodigo: delegacion?.codigo ?? null,
    delegacionNombre: delegacion?.nombre ?? null,
    eventoAtpCodigo: eventoAtp?.codigo ?? null,
  });

  const prelimConsolidado = consolidarInformeAlfa37g(crudos, {
    fechaDesde: query.fechaDesde,
    fechaHasta: query.fechaHasta,
    formato,
    nombreArchivo,
    auditoriaId: "pendiente",
    emitidoEn: new Date(),
    solicitante: solicitanteEnriquecido,
    delegacion,
    eventoAtp,
  });

  const auditoria = await registrarAuditoriaExportacionRepo({
    formato: formato === "csv" ? "CSV" : "PDF",
    usuarioId: usuario.id,
    fechaDesde: query.fechaDesde,
    fechaHasta: query.fechaHasta,
    delegacionId: delegacion?.id ?? null,
    eventoAtpId: eventoAtp?.id ?? null,
    filtrosAplicados: {
      fechaDesde: query.fechaDesde,
      fechaHasta: query.fechaHasta,
      delegacionId: delegacion?.id ?? null,
      delegacionNombre: delegacion?.nombre ?? null,
      eventoAtpId: eventoAtp?.id ?? null,
      eventoAtpCodigo: eventoAtp?.codigo ?? null,
      formato,
    },
    resumenMetricas: prelimConsolidado.resumenMetricas,
    nombreArchivo,
  });

  const informeFinal = consolidarInformeAlfa37g(crudos, {
    fechaDesde: query.fechaDesde,
    fechaHasta: query.fechaHasta,
    formato,
    nombreArchivo,
    auditoriaId: auditoria.id,
    emitidoEn: auditoria.creado_en,
    solicitante: solicitanteEnriquecido,
    delegacion,
    eventoAtp,
  });

  const buffer =
    formato === "csv"
      ? generarCsvInformeAlfa37g(informeFinal)
      : generarPdfInformeAlfa37g(informeFinal);

  const contentType =
    formato === "csv" ? "text/csv; charset=utf-8" : "application/pdf";

  return {
    buffer,
    contentType,
    nombreArchivo,
    auditoriaId: auditoria.id,
    formato,
    resumenMetricas: informeFinal.resumenMetricas,
  };
}
