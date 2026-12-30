import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import type { UsuarioAutenticado } from "@/modules/seguridad/types";
import {
  auditoriaRepository,
  AuditoriaRepository,
} from "./auditoria.repository";
import type {
  ExportarAuditoriaQuery,
  FiltrosAuditoriaResponse,
  ListarAuditoriaQuery,
  ListarAuditoriaResponse,
} from "./auditoria.schema";

const FORMULA_INJECTION_PREFIX_REGEX = /^[=+\-@\t\r]/;

function sanitizarCeldaCsv(valor: unknown): string {
  if (valor === null || valor === undefined) {
    return "";
  }
  let texto = String(valor);
  if (FORMULA_INJECTION_PREFIX_REGEX.test(texto)) {
    texto = `'${texto}`;
  }
  const necesitaComillas = /[",\n\r;]/.test(texto);
  const escapado = texto.replace(/"/g, '""');
  return necesitaComillas ? `"${escapado}"` : escapado;
}

function formatearFechaChile(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(fecha);
}

export class AuditoriaService {
  constructor(private repo: AuditoriaRepository = auditoriaRepository) {}

  async listarAuditoria(
    query: ListarAuditoriaQuery
  ): Promise<ListarAuditoriaResponse> {
    const { items, total, resumen } = await this.repo.listarEventos(query);

    return {
      data: items,
      meta: buildPaginationMeta(total, query.page, query.limit),
      resumen,
    };
  }

  async obtenerOpcionesFiltros(): Promise<FiltrosAuditoriaResponse> {
    const data = await this.repo.obtenerOpcionesFiltros();
    return { data };
  }

  async exportarAuditoriaCsv(
    filtros: ExportarAuditoriaQuery,
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ buffer: Buffer; filename: string; totalRegistros: number }> {
    const registros = await this.repo.listarParaExportacion(filtros, 5000);

    const encabezados = [
      "Fecha/Hora (Chile)",
      "Severidad",
      "Módulo",
      "Acción",
      "Evento",
      "Responsable",
      "Rol",
      "Entidad",
      "Resumen",
      "IP",
      "Método",
      "Ruta",
      "Código HTTP",
    ];

    const lineas: string[] = [encabezados.map(sanitizarCeldaCsv).join(",")];

    for (const item of registros) {
      const entidad = item.entidadNombre
        ? `${item.entidadTipo ? `${item.entidadTipo}: ` : ""}${item.entidadNombre}`
        : item.entidadTipo ?? "";
      const fila = [
        formatearFechaChile(item.creadoEn),
        item.severidad,
        item.modulo,
        item.accion,
        item.evento,
        item.usuario?.nombre ?? "Sistema / Anónimo",
        item.usuario?.rolNombre ?? "",
        entidad,
        item.resumen ?? "",
        item.ip ?? "",
        item.metodo ?? "",
        item.ruta ?? "",
        item.codigoHttp ?? "",
      ];
      lineas.push(fila.map(sanitizarCeldaCsv).join(","));
    }

    const contenido = `\uFEFF${lineas.join("\r\n")}`;
    const fechaStamp = new Date().toISOString().slice(0, 10);
    const filename = `auditoria-sgrai-${fechaStamp}.csv`;

    await registrarAuditoriaSeguridad({
      evento: "AUDITORIA_EXPORTADA",
      severidad: "INFO",
      modulo: "REPORTES",
      accion: "EXPORTAR",
      entidadTipo: "auditoria_seguridad",
      entidadNombre: filename,
      resumen: `Exportación CSV de auditoría (${registros.length} registros)`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: "/api/sistema/auditoria/exportar",
      metodo: "GET",
      codigoHttp: 200,
      detalle: {
        filename,
        totalRegistros: registros.length,
        filtrosAplicados: filtros,
      },
    });

    return {
      buffer: Buffer.from(contenido, "utf-8"),
      filename,
      totalRegistros: registros.length,
    };
  }
}

export const auditoriaService = new AuditoriaService();
