import { z } from "zod";
import { db } from "@/lib/db";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { registrarEventoAnomalia } from "@/lib/logging/anomaly-detector";
import { UnauthorizedError, ForbiddenError } from "./auth.errors";
import {
  PERMISO_TERRENO_UNIDADES_SUPERVISAR,
  puedeSupervisarTerreno,
} from "./permisos.constants";

export interface UsuarioAutenticado {
  id: string;
  nombre: string;
  rol: string;
  rolCodigo?: string;
  esAdmin?: boolean;
  esGlobal?: boolean;
  cuadranteId?: string | null;
  permisos?: string[];
}

export interface UsuarioAutenticadoConPermisos extends UsuarioAutenticado {
  permisos: string[];
  esAdmin?: boolean;
}

export async function obtenerUsuarioActivoYPermisos(
  usuarioId: string | null | undefined
): Promise<{
  id: string;
  nombre: string;
  rol: string;
  rolCodigo: string;
  esAdmin: boolean;
  esGlobal: boolean;
  cuadranteId: string | null;
  permisos: string[];
}> {
  if (!usuarioId || usuarioId.trim() === "") {
    throw new UnauthorizedError("Se requiere cabecera de autenticación Authorization: Bearer <token>.");
  }

  if (!z.string().uuid().safeParse(usuarioId.trim()).success) {
    throw new UnauthorizedError("Token o identificador de sesión no válido.");
  }

  const usuario = await db
    .selectFrom("usuario")
    .innerJoin("rol", "rol.id", "usuario.rol_id")
    .select([
      "usuario.id",
      "usuario.nombre",
      "usuario.activo",
      "usuario.cuadrante_id",
      "rol.codigo as rol_codigo",
      "rol.nombre as rol_nombre",
      "rol.id as rol_id",
      "rol.es_global as rol_es_global",
    ])
    .where("usuario.id", "=", usuarioId)
    .executeTakeFirst();

  if (!usuario) {
    throw new UnauthorizedError("Usuario no existe o no está autorizado.");
  }

  if (!usuario.activo) {
    throw new UnauthorizedError("El usuario especificado se encuentra inactivo en la institución.");
  }

  const permisos = await db
    .selectFrom("rol_permiso")
    .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
    .select("permiso.codigo")
    .where("rol_permiso.rol_id", "=", usuario.rol_id)
    .execute();

  const permisosSet = new Set(permisos.map((p) => p.codigo));
  const permisosList = Array.from(permisosSet);
  const puedeSupervisar = permisosSet.has(PERMISO_TERRENO_UNIDADES_SUPERVISAR);

  return {
    id: usuario.id,
    nombre: usuario.nombre,
    rol: usuario.rol_nombre,
    rolCodigo: usuario.rol_codigo ?? "",
    esAdmin: puedeSupervisar,
    esGlobal:
      usuario.rol_es_global !== undefined ? Boolean(usuario.rol_es_global) : true,
    cuadranteId: usuario.cuadrante_id ?? null,
    permisos: permisosList,
  };
}

export async function verificarPermiso(
  usuarioId: string | null | undefined,
  permisoRequerido: string
): Promise<UsuarioAutenticado> {
  const usuario = await obtenerUsuarioActivoYPermisos(usuarioId);

  if (!usuario.permisos.includes(permisoRequerido)) {
    void registrarAuditoriaSeguridad({
      evento: "ACCESO_DENEGADO_RBAC",
      severidad: "WARN",
      usuarioId: usuario.id,
      codigoHttp: 403,
      detalle: { permisosRequeridos: [permisoRequerido] },
    });
    void registrarEventoAnomalia({ tipo: "auth_denied", clave: usuario.id });
    throw new ForbiddenError(`No cuenta con el permiso requerido: ${permisoRequerido}`);
  }

  return {
    id: usuario.id,
    nombre: usuario.nombre,
    rol: usuario.rol,
    rolCodigo: usuario.rolCodigo,
    esAdmin: puedeSupervisarTerreno(usuario.permisos),
    esGlobal: usuario.esGlobal,
    cuadranteId: usuario.cuadranteId,
    permisos: usuario.permisos,
  };
}

export async function verificarAlgunPermiso(
  usuarioId: string | null | undefined,
  permisosRequeridos: string[]
): Promise<UsuarioAutenticadoConPermisos> {
  const usuario = await obtenerUsuarioActivoYPermisos(usuarioId);

  const tieneAlguno = permisosRequeridos.some((p) => usuario.permisos.includes(p));
  if (!tieneAlguno) {
    void registrarAuditoriaSeguridad({
      evento: "ACCESO_DENEGADO_RBAC",
      severidad: "WARN",
      usuarioId: usuario.id,
      codigoHttp: 403,
      detalle: { permisosRequeridos },
    });
    void registrarEventoAnomalia({ tipo: "auth_denied", clave: usuario.id });
    throw new ForbiddenError(
      `No cuenta con ninguno de los permisos requeridos: ${permisosRequeridos.join(", ")}`
    );
  }

  return {
    id: usuario.id,
    nombre: usuario.nombre,
    rol: usuario.rol,
    rolCodigo: usuario.rolCodigo,
    permisos: usuario.permisos,
    esAdmin: puedeSupervisarTerreno(usuario.permisos),
    esGlobal: usuario.esGlobal,
    cuadranteId: usuario.cuadranteId,
  };
}
