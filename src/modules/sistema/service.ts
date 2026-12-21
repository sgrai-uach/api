import { getRedisClient } from "@/lib/redis";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import type { UsuarioAutenticado } from "@/modules/seguridad/types";
import packageJson from "../../../package.json";
import { sistemaRepository, SistemaRepository } from "./repository";
import type {
  ActualizarTipoAfectacionInput,
  CrearTipoAfectacionInput,
  ListarTiposAfectacionConfigResponse,
  SistemaInfoResponse,
  TipoAfectacionConfigItem,
} from "./schema";

export class SistemaService {
  constructor(private repo: SistemaRepository = sistemaRepository) {}

  async obtenerInformacionSistema(): Promise<SistemaInfoResponse> {
    const dbInfo = await this.repo.obtenerEstadoBaseDatosYResumen();

    let redisEstado: "OK" | "ERROR" | "NO_CONFIGURADO" = "NO_CONFIGURADO";
    const redis = getRedisClient();
    if (redis) {
      try {
        const pong = await redis.ping();
        redisEstado = pong === "PONG" ? "OK" : "ERROR";
      } catch {
        redisEstado = "ERROR";
      }
    }

    return {
      data: {
        sistema: {
          nombre: "SGRAI — Dirección de Gestión de Riesgos de Desastres (Valdivia)",
          version: packageJson.version ?? "0.14.0",
          entorno: process.env.NODE_ENV ?? "development",
          nodeVersion: process.version,
          uptimeSegundos: Math.floor(process.uptime()),
          timestamp: new Date().toISOString(),
        },
        servicios: {
          baseDatos: {
            estado: dbInfo.baseDatosOk ? "OK" : "ERROR",
            motor: dbInfo.motor,
          },
          redis: {
            estado: redisEstado,
          },
        },
        resumen: {
          totalRoles: dbInfo.totalRoles,
          totalPermisos: dbInfo.totalPermisos,
          tiposAfectacionActivos: dbInfo.tiposAfectacionActivos,
          tiposAfectacionTotales: dbInfo.tiposAfectacionTotales,
        },
      },
    };
  }

  async listarTiposAfectacion(): Promise<ListarTiposAfectacionConfigResponse> {
    const items = await this.repo.listarTiposAfectacion();
    return {
      data: items,
      total: items.length,
    };
  }

  async crearTipoAfectacion(
    input: CrearTipoAfectacionInput,
    usuario: UsuarioAutenticado
  ): Promise<{ message: string; data: TipoAfectacionConfigItem }> {
    const creado = await this.repo.crearTipoAfectacion(input);

    await registrarAuditoriaSeguridad({
      evento: "TIPO_AFECTACION_CREADO",
      severidad: "INFO",
      usuarioId: usuario.id,
      ruta: "/api/sistema/tipos-afectacion",
      metodo: "POST",
      codigoHttp: 201,
      detalle: { id: creado.id, nombre: creado.nombre },
    });

    return {
      message: "Tipo de afectación creado exitosamente.",
      data: creado,
    };
  }

  async actualizarTipoAfectacion(
    id: string,
    input: ActualizarTipoAfectacionInput,
    usuario: UsuarioAutenticado
  ): Promise<{ message: string; data: TipoAfectacionConfigItem }> {
    const actualizado = await this.repo.actualizarTipoAfectacion(id, input);

    await registrarAuditoriaSeguridad({
      evento: "TIPO_AFECTACION_ACTUALIZADO",
      severidad: "INFO",
      usuarioId: usuario.id,
      ruta: `/api/sistema/tipos-afectacion/${id}`,
      metodo: "PATCH",
      codigoHttp: 200,
      detalle: { id: actualizado.id, cambios: input },
    });

    return {
      message: "Tipo de afectación actualizado exitosamente.",
      data: actualizado,
    };
  }

  async eliminarTipoAfectacion(
    id: string,
    usuario: UsuarioAutenticado
  ): Promise<{ message: string; id: string }> {
    const eliminado = await this.repo.eliminarTipoAfectacion(id);

    await registrarAuditoriaSeguridad({
      evento: "TIPO_AFECTACION_ELIMINADO",
      severidad: "WARN",
      usuarioId: usuario.id,
      ruta: `/api/sistema/tipos-afectacion/${id}`,
      metodo: "DELETE",
      codigoHttp: 200,
      detalle: { id: eliminado.id, nombre: eliminado.nombre },
    });

    return {
      message: `Tipo de afectación '${eliminado.nombre}' eliminado exitosamente.`,
      id: eliminado.id,
    };
  }
}

export const sistemaService = new SistemaService();
