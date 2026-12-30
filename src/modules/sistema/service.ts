import { getRedisClient } from "@/lib/redis";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { notificarCuadrantesActualizados } from "@/lib/socket";
import { invalidarCacheLimitesCuadrantes } from "@/modules/geolocalizacion/cuadrante-limites.importer";
import type { UsuarioAutenticado } from "@/modules/seguridad/types";
import packageJson from "../../../package.json";
import { sistemaRepository, SistemaRepository } from "./repository";
import type {
  ActualizarCuadranteInput,
  ActualizarTipoAfectacionInput,
  CrearCuadranteInput,
  CrearTipoAfectacionInput,
  CuadranteConfigItem,
  ListarCuadrantesConfigResponse,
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
          cuadrantesActivos: dbInfo.cuadrantesActivos,
          cuadrantesTotales: dbInfo.cuadrantesTotales,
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
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ message: string; data: TipoAfectacionConfigItem }> {
    const creado = await this.repo.crearTipoAfectacion(input);

    await registrarAuditoriaSeguridad({
      evento: "TIPO_AFECTACION_CREADO",
      severidad: "INFO",
      modulo: "CONFIGURACION",
      accion: "CREAR",
      entidadTipo: "tipo_afectacion",
      entidadId: creado.id,
      entidadNombre: creado.nombre,
      resumen: `Tipo de afectación '${creado.nombre}' creado`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: "/api/sistema/tipos-afectacion",
      metodo: "POST",
      codigoHttp: 201,
      detalle: { id: creado.id, nombre: creado.nombre, activo: creado.activo },
    });

    return {
      message: "Tipo de afectación creado exitosamente.",
      data: creado,
    };
  }

  async actualizarTipoAfectacion(
    id: string,
    input: ActualizarTipoAfectacionInput,
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ message: string; data: TipoAfectacionConfigItem }> {
    const actualizado = await this.repo.actualizarTipoAfectacion(id, input);

    await registrarAuditoriaSeguridad({
      evento: "TIPO_AFECTACION_ACTUALIZADO",
      severidad: "INFO",
      modulo: "CONFIGURACION",
      accion: "ACTUALIZAR",
      entidadTipo: "tipo_afectacion",
      entidadId: actualizado.id,
      entidadNombre: actualizado.nombre,
      resumen: `Tipo de afectación '${actualizado.nombre}' actualizado`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: `/api/sistema/tipos-afectacion/${id}`,
      metodo: "PATCH",
      codigoHttp: 200,
      detalle: { id: actualizado.id, nombre: actualizado.nombre, cambios: input },
    });

    return {
      message: "Tipo de afectación actualizado exitosamente.",
      data: actualizado,
    };
  }

  async eliminarTipoAfectacion(
    id: string,
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ message: string; id: string }> {
    const eliminado = await this.repo.eliminarTipoAfectacion(id);

    await registrarAuditoriaSeguridad({
      evento: "TIPO_AFECTACION_ELIMINADO",
      severidad: "WARN",
      modulo: "CONFIGURACION",
      accion: "ELIMINAR",
      entidadTipo: "tipo_afectacion",
      entidadId: eliminado.id,
      entidadNombre: eliminado.nombre,
      resumen: `Tipo de afectación '${eliminado.nombre}' eliminado`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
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

  async listarCuadrantes(): Promise<ListarCuadrantesConfigResponse> {
    const items = await this.repo.listarCuadrantes();
    return {
      data: items,
      total: items.length,
    };
  }

  async crearCuadrante(
    input: CrearCuadranteInput,
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ message: string; data: CuadranteConfigItem }> {
    const creado = await this.repo.crearCuadrante(input);

    await invalidarCacheLimitesCuadrantes();
    notificarCuadrantesActualizados({
      accion: "CREADO",
      cuadranteId: creado.id,
      actualizadoEn: new Date().toISOString(),
    });

    await registrarAuditoriaSeguridad({
      evento: "CUADRANTE_CREADO",
      severidad: "INFO",
      modulo: "CONFIGURACION",
      accion: "CREAR",
      entidadTipo: "cuadrante",
      entidadId: creado.id,
      entidadNombre: creado.nombre,
      resumen: `Cuadrante '${creado.nombre}' (${creado.codigo}) creado`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: "/api/sistema/cuadrantes",
      metodo: "POST",
      codigoHttp: 201,
      detalle: {
        id: creado.id,
        codigo: creado.codigo,
        nombre: creado.nombre,
        totalVertices: creado.coordenadas.length,
      },
    });

    return {
      message: "Cuadrante creado exitosamente.",
      data: creado,
    };
  }

  async actualizarCuadrante(
    id: string,
    input: ActualizarCuadranteInput,
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ message: string; data: CuadranteConfigItem }> {
    const actualizado = await this.repo.actualizarCuadrante(id, input);

    await invalidarCacheLimitesCuadrantes();
    notificarCuadrantesActualizados({
      accion: "ACTUALIZADO",
      cuadranteId: actualizado.id,
      actualizadoEn: new Date().toISOString(),
    });

    await registrarAuditoriaSeguridad({
      evento: "CUADRANTE_ACTUALIZADO",
      severidad: "INFO",
      modulo: "CONFIGURACION",
      accion: "ACTUALIZAR",
      entidadTipo: "cuadrante",
      entidadId: actualizado.id,
      entidadNombre: actualizado.nombre,
      resumen: `Cuadrante '${actualizado.nombre}' (${actualizado.codigo}) actualizado`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: `/api/sistema/cuadrantes/${id}`,
      metodo: "PATCH",
      codigoHttp: 200,
      detalle: {
        id: actualizado.id,
        codigo: actualizado.codigo,
        nombre: actualizado.nombre,
        camposActualizados: Object.keys(input),
        totalVertices: actualizado.coordenadas.length,
      },
    });

    return {
      message: "Cuadrante actualizado exitosamente.",
      data: actualizado,
    };
  }

  async eliminarCuadrante(
    id: string,
    usuario: UsuarioAutenticado,
    meta?: { ip?: string | null; userAgent?: string | null }
  ): Promise<{ message: string; id: string }> {
    const eliminado = await this.repo.eliminarCuadrante(id);

    await invalidarCacheLimitesCuadrantes();
    notificarCuadrantesActualizados({
      accion: "ELIMINADO",
      cuadranteId: eliminado.id,
      actualizadoEn: new Date().toISOString(),
    });

    await registrarAuditoriaSeguridad({
      evento: "CUADRANTE_ELIMINADO",
      severidad: "WARN",
      modulo: "CONFIGURACION",
      accion: "ELIMINAR",
      entidadTipo: "cuadrante",
      entidadId: eliminado.id,
      entidadNombre: eliminado.nombre,
      resumen: `Cuadrante '${eliminado.nombre}' eliminado`,
      usuarioId: usuario.id,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: `/api/sistema/cuadrantes/${id}`,
      metodo: "DELETE",
      codigoHttp: 200,
      detalle: { id: eliminado.id, nombre: eliminado.nombre },
    });

    return {
      message: `Cuadrante '${eliminado.nombre}' eliminado exitosamente.`,
      id: eliminado.id,
    };
  }
}

export const sistemaService = new SistemaService();
