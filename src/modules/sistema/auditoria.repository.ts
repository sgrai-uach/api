import { sql } from "kysely";
import { db } from "@/lib/db";
import {
  ACCIONES_AUDITORIA,
  MODULOS_AUDITORIA,
  SEVERIDADES_AUDITORIA,
} from "@/lib/logging/security-logger";
import { sanitizarPatronBusquedaIlike } from "@/lib/shared/supervisor-filters.schema";
import type {
  AuditoriaEventoItem,
  AuditoriaResumen,
  ExportarAuditoriaQuery,
  FiltrosAuditoriaResponse,
  ListarAuditoriaQuery,
} from "./auditoria.schema";

const ETIQUETAS_MODULO: Record<string, string> = {
  AUTENTICACION: "Autenticación y Sesiones",
  ROLES_PERMISOS: "Roles y Permisos",
  CONFIGURACION: "Configuración del Sistema",
  PERSONAL: "Personal y Usuarios",
  RECURSOS: "Recursos Logísticos",
  UNIDADES: "Cuadrillas y Patrullas",
  OPERACIONES: "Operaciones y Puntos Críticos",
  REPORTES: "Reportes y Exportaciones",
  SEGURIDAD: "Seguridad Técnica",
};

const ETIQUETAS_ACCION: Record<string, string> = {
  LOGIN: "Inicio de sesión",
  LOGOUT: "Cierre de sesión",
  CREAR: "Creación",
  ACTUALIZAR: "Actualización",
  ELIMINAR: "Eliminación",
  DESACTIVAR: "Desactivación",
  CAMBIAR_PERMISOS: "Cambio de permisos",
  BLOQUEO: "Bloqueo",
  DENEGADO: "Acceso denegado",
  RESTABLECER_PASSWORD: "Restablecimiento de contraseña",
  EXPORTAR: "Exportación",
  ALERTA: "Alerta de seguridad",
  EVENTO: "Evento general",
};

const ETIQUETAS_SEVERIDAD: Record<string, string> = {
  INFO: "Informativo",
  WARN: "Advertencia",
  HIGH: "Alta",
  CRITICAL: "Crítica",
};

interface FilaAuditoriaRaw {
  id: string;
  evento: string;
  modulo: string;
  accion: string;
  severidad: string;
  entidad_tipo: string | null;
  entidad_id: string | null;
  entidad_nombre: string | null;
  resumen: string | null;
  usuario_id: string | null;
  usuario_nombre: string | null;
  usuario_email: string | null;
  rol_nombre: string | null;
  ip: string | null;
  user_agent: string | null;
  ruta: string | null;
  metodo: string | null;
  codigo_http: number | null;
  detalle_json: unknown | null;
  creado_en: Date | string;
}

function parsearDetalleJson(raw: unknown): Record<string, unknown> | null {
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
    return raw as Record<string, unknown>;
  }
  return null;
}

function mapearFilaAuditoria(row: FilaAuditoriaRaw): AuditoriaEventoItem {
  return {
    id: row.id,
    evento: row.evento,
    modulo: row.modulo || "SEGURIDAD",
    accion: row.accion || "EVENTO",
    severidad: row.severidad || "INFO",
    entidadTipo: row.entidad_tipo ?? null,
    entidadId: row.entidad_id ?? null,
    entidadNombre: row.entidad_nombre ?? null,
    resumen: row.resumen ?? null,
    usuario:
      row.usuario_id && row.usuario_nombre
        ? {
            id: row.usuario_id,
            nombre: row.usuario_nombre,
            email: row.usuario_email ?? "",
            rolNombre: row.rol_nombre ?? null,
          }
        : null,
    ip: row.ip ?? null,
    userAgent: row.user_agent ?? null,
    ruta: row.ruta ?? null,
    metodo: row.metodo ?? null,
    codigoHttp: row.codigo_http !== null && row.codigo_http !== undefined ? Number(row.codigo_http) : null,
    detalle: parsearDetalleJson(row.detalle_json),
    creadoEn:
      row.creado_en instanceof Date
        ? row.creado_en.toISOString()
        : String(row.creado_en),
  };
}

export class AuditoriaRepository {
  private construirBaseQuery(filtros: ExportarAuditoriaQuery) {
    let query = db
      .selectFrom("auditoria_seguridad")
      .leftJoin("usuario", "usuario.id", "auditoria_seguridad.usuario_id")
      .leftJoin("rol", "rol.id", "usuario.rol_id");

    if (filtros.modulo) {
      query = query.where("auditoria_seguridad.modulo", "=", filtros.modulo);
    }
    if (filtros.accion) {
      query = query.where("auditoria_seguridad.accion", "=", filtros.accion);
    }
    if (filtros.severidad) {
      query = query.where("auditoria_seguridad.severidad", "=", filtros.severidad);
    }
    if (filtros.evento) {
      query = query.where("auditoria_seguridad.evento", "=", filtros.evento);
    }
    if (filtros.usuarioId) {
      query = query.where("auditoria_seguridad.usuario_id", "=", filtros.usuarioId);
    }
    if (filtros.fechaDesde) {
      query = query.where(
        sql<boolean>`auditoria_seguridad.creado_en >= (${filtros.fechaDesde}::date AT TIME ZONE 'America/Santiago')`
      );
    }
    if (filtros.fechaHasta) {
      query = query.where(
        sql<boolean>`auditoria_seguridad.creado_en < ((${filtros.fechaHasta}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`
      );
    }
    if (filtros.busqueda) {
      const patron = `%${sanitizarPatronBusquedaIlike(filtros.busqueda)}%`;
      query = query.where((eb) =>
        eb.or([
          sql<boolean>`auditoria_seguridad.resumen ILIKE ${patron} ESCAPE '\\'`,
          sql<boolean>`auditoria_seguridad.evento ILIKE ${patron} ESCAPE '\\'`,
          sql<boolean>`auditoria_seguridad.entidad_nombre ILIKE ${patron} ESCAPE '\\'`,
          sql<boolean>`auditoria_seguridad.ruta ILIKE ${patron} ESCAPE '\\'`,
          sql<boolean>`auditoria_seguridad.ip ILIKE ${patron} ESCAPE '\\'`,
          sql<boolean>`usuario.nombre ILIKE ${patron} ESCAPE '\\'`,
          sql<boolean>`usuario.email ILIKE ${patron} ESCAPE '\\'`,
        ])
      );
    }

    return query;
  }

  async listarEventos(filtros: ListarAuditoriaQuery): Promise<{
    items: AuditoriaEventoItem[];
    total: number;
    resumen: AuditoriaResumen;
  }> {
    const offset = (filtros.page - 1) * filtros.limit;
    const base = this.construirBaseQuery(filtros);

    const [filas, conteos] = await Promise.all([
      (() => {
        let queryOrdenada = base.select([
          "auditoria_seguridad.id",
          "auditoria_seguridad.evento",
          "auditoria_seguridad.modulo",
          "auditoria_seguridad.accion",
          "auditoria_seguridad.severidad",
          "auditoria_seguridad.entidad_tipo",
          "auditoria_seguridad.entidad_id",
          "auditoria_seguridad.entidad_nombre",
          "auditoria_seguridad.resumen",
          "auditoria_seguridad.usuario_id",
          "usuario.nombre as usuario_nombre",
          "usuario.email as usuario_email",
          "rol.nombre as rol_nombre",
          "auditoria_seguridad.ip",
          "auditoria_seguridad.user_agent",
          "auditoria_seguridad.ruta",
          "auditoria_seguridad.metodo",
          "auditoria_seguridad.codigo_http",
          "auditoria_seguridad.detalle_json",
          "auditoria_seguridad.creado_en",
        ]);

        const dir = filtros.orden ?? "desc";
        switch (filtros.ordenarPor) {
          case "severidad":
            queryOrdenada = queryOrdenada.orderBy(
              sql`CASE upper(auditoria_seguridad.severidad)
                WHEN 'CRITICAL' THEN 4
                WHEN 'HIGH' THEN 3
                WHEN 'WARN' THEN 2
                ELSE 1
              END`,
              dir
            );
            break;
          case "modulo":
            queryOrdenada = queryOrdenada.orderBy("auditoria_seguridad.modulo", dir);
            break;
          case "evento":
            queryOrdenada = queryOrdenada.orderBy("auditoria_seguridad.evento", dir);
            break;
          case "creadoEn":
            queryOrdenada = queryOrdenada.orderBy("auditoria_seguridad.creado_en", dir);
            break;
          default:
            queryOrdenada = queryOrdenada.orderBy("auditoria_seguridad.creado_en", "desc");
            break;
        }

        return queryOrdenada
          .orderBy("auditoria_seguridad.id", "desc")
          .limit(filtros.limit)
          .offset(offset)
          .execute();
      })(),
      base
        .select([
          sql<number>`COUNT(*)::int`.as("total"),
          sql<number>`COUNT(*) FILTER (WHERE auditoria_seguridad.severidad IN ('HIGH', 'CRITICAL'))::int`.as(
            "criticos_o_altos"
          ),
          sql<number>`COUNT(*) FILTER (WHERE auditoria_seguridad.severidad = 'WARN')::int`.as(
            "advertencias"
          ),
          sql<number>`COUNT(*) FILTER (WHERE auditoria_seguridad.creado_en >= NOW() - INTERVAL '24 hours')::int`.as(
            "ultimas_24h"
          ),
        ])
        .executeTakeFirst(),
    ]);

    const total = Number(conteos?.total ?? 0);
    return {
      items: (filas as unknown as FilaAuditoriaRaw[]).map(mapearFilaAuditoria),
      total,
      resumen: {
        totalEventos: total,
        eventosCriticosOAltos: Number(conteos?.criticos_o_altos ?? 0),
        eventosAdvertencia: Number(conteos?.advertencias ?? 0),
        eventosUltimas24h: Number(conteos?.ultimas_24h ?? 0),
      },
    };
  }

  async listarParaExportacion(
    filtros: ExportarAuditoriaQuery,
    limiteMax = 5000
  ): Promise<AuditoriaEventoItem[]> {
    const filas = await this.construirBaseQuery(filtros)
      .select([
        "auditoria_seguridad.id",
        "auditoria_seguridad.evento",
        "auditoria_seguridad.modulo",
        "auditoria_seguridad.accion",
        "auditoria_seguridad.severidad",
        "auditoria_seguridad.entidad_tipo",
        "auditoria_seguridad.entidad_id",
        "auditoria_seguridad.entidad_nombre",
        "auditoria_seguridad.resumen",
        "auditoria_seguridad.usuario_id",
        "usuario.nombre as usuario_nombre",
        "usuario.email as usuario_email",
        "rol.nombre as rol_nombre",
        "auditoria_seguridad.ip",
        "auditoria_seguridad.user_agent",
        "auditoria_seguridad.ruta",
        "auditoria_seguridad.metodo",
        "auditoria_seguridad.codigo_http",
        "auditoria_seguridad.detalle_json",
        "auditoria_seguridad.creado_en",
      ])
      .orderBy("auditoria_seguridad.creado_en", "desc")
      .orderBy("auditoria_seguridad.id", "desc")
      .limit(limiteMax)
      .execute();

    return (filas as unknown as FilaAuditoriaRaw[]).map(mapearFilaAuditoria);
  }

  async obtenerOpcionesFiltros(): Promise<FiltrosAuditoriaResponse["data"]> {
    const [eventosDistintos, usuariosConEventos] = await Promise.all([
      db
        .selectFrom("auditoria_seguridad")
        .select("evento")
        .distinct()
        .orderBy("evento", "asc")
        .execute(),
      db
        .selectFrom("usuario")
        .leftJoin("rol", "rol.id", "usuario.rol_id")
        .select([
          "usuario.id",
          "usuario.nombre",
          "usuario.email",
          "rol.nombre as rol_nombre",
        ])
        .orderBy("usuario.nombre", "asc")
        .execute(),
    ]);

    return {
      modulos: MODULOS_AUDITORIA.map((valor) => ({
        valor,
        etiqueta: ETIQUETAS_MODULO[valor] ?? valor,
      })),
      acciones: ACCIONES_AUDITORIA.map((valor) => ({
        valor,
        etiqueta: ETIQUETAS_ACCION[valor] ?? valor,
      })),
      severidades: SEVERIDADES_AUDITORIA.map((valor) => ({
        valor,
        etiqueta: ETIQUETAS_SEVERIDAD[valor] ?? valor,
      })),
      eventos: eventosDistintos.map((r) => r.evento),
      usuarios: usuariosConEventos.map((u) => ({
        id: u.id,
        nombre: u.nombre,
        email: u.email,
        rolNombre: u.rol_nombre ?? null,
      })),
    };
  }
}

export const auditoriaRepository = new AuditoriaRepository();
