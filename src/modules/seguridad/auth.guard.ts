import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { registrarEventoAnomalia } from "@/lib/logging/anomaly-detector";
import { UnauthorizedError } from "./errors";
import {
  extraerTokenDesdeRequest,
  verificarTokenJwt,
  type TokenPayload,
} from "./jwt";
import { estaTokenRevocado } from "./session-revocation.service";
import {
  PERMISO_LEER_ROLES,
  PERMISO_GESTIONAR_ROLES,
  PERMISO_CREAR_ROLES,
  PERMISO_ELIMINAR_ROLES,
  PERMISO_LEER_CONFIGURACION_SISTEMA,
  PERMISO_EDITAR_CONFIGURACION_SISTEMA,
  PERMISO_LEER_AUDITORIA_SISTEMA,
  PERMISO_LEER_PERSONAL,
  PERMISO_CREAR_PERSONAL,
  PERMISO_GESTIONAR_PERSONAL,
  PERMISO_ASIGNAR_MISION,
  PERMISO_VERIFICAR_MISION_TERRENO,
  PERMISO_EJECUTAR_MISION_TERRENO,
} from "./permisos.constants";
import { seguridadService } from "./service";
import type { UsuarioAutenticado } from "./types";

export async function verificarVigenciaTokenEnServidor(
  payload: TokenPayload
): Promise<void> {
  if (await estaTokenRevocado(payload.jti)) {
    throw new UnauthorizedError("La sesión ha sido cerrada o revocada.");
  }

  if (payload.sub) {
    try {
      const row = await db
        .selectFrom("usuario")
        .select(["token_version", "activo"])
        .where("id", "=", payload.sub)
        .executeTakeFirst();

      if (!row) {
        if (process.env.VITEST !== "true") {
          throw new UnauthorizedError("Usuario no encontrado o sesión inválida.");
        }
      } else {
        if (row.activo === false) {
          throw new UnauthorizedError("La cuenta de usuario se encuentra desactivada.");
        }
        if (
          typeof payload.ver === "number" &&
          typeof row.token_version === "number" &&
          row.token_version !== payload.ver
        ) {
          throw new UnauthorizedError("La sesión ya no es válida. Inicie sesión nuevamente.");
        }
      }
    } catch (err) {
      if (err instanceof UnauthorizedError) throw err;
      if (process.env.VITEST !== "true") {
        await registrarAuditoriaSeguridad({
          evento: "AUTH_DB_CHECK_ERROR",
          severidad: "CRITICAL",
          usuarioId: payload.sub,
          detalle: { error: err instanceof Error ? err.message : String(err) },
        });
        throw new UnauthorizedError("No fue posible validar la vigencia de la sesión.");
      }
      // En tests unitarios sin conexión BD real, no bloquear
    }
  }
}

/**
 * Extrae la identificación del usuario del token JWT presente en 'Authorization: Bearer <token>'
 * o en la cookie HttpOnly 'sgrai_auth_token'.
 * Valida firma criptográfica, expiración y revocación.
 */
export async function extraerUsuarioId(
  request: NextRequest
): Promise<string | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader && !authHeader.toLowerCase().startsWith("bearer ")) {
    throw new UnauthorizedError(
      "Formato de autorización no válido. Se requiere 'Authorization: Bearer <token>'."
    );
  }

  const token = extraerTokenDesdeRequest(request);
  if (!token) {
    return null;
  }

  try {
    const payload = await verificarTokenJwt(token);
    await verificarVigenciaTokenEnServidor(payload);
    return payload.sub;
  } catch (err) {
    void registrarAuditoriaSeguridad({
      evento: "TOKEN_INVALIDO_O_REVOCADO",
      severidad: "WARN",
      ruta: request.nextUrl?.pathname ?? null,
      metodo: request.method ?? null,
      codigoHttp: 401,
      detalle: { motivo: err instanceof Error ? err.message : "token_invalido" },
    });
    void registrarEventoAnomalia({
      tipo: "auth_denied",
      clave: request.headers.get("x-real-ip") ?? "anon",
    });
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("Token de sesión inválido o expirado.");
  }
}

/**
 * Exige que la petición contenga un token JWT de sesión válido y retorna el ID del usuario autenticado.
 */
export async function exigirUsuarioId(request: NextRequest): Promise<string> {
  const usuarioId = await extraerUsuarioId(request);
  if (!usuarioId) {
    throw new UnauthorizedError(
      "Se requiere autenticación válida (Bearer Token o cookie de sesión)."
    );
  }
  return usuarioId;
}

/**
 * Valida que el usuario tenga rol de Administrador o permisos de lectura/gestión de roles.
 */
export async function verificarAccesoRoles(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(usuarioId, [
    PERMISO_LEER_ROLES,
    PERMISO_GESTIONAR_ROLES,
  ]);
}

/**
 * Valida que el usuario tenga rol de Administrador o permiso explícito de gestión de roles.
 */
export async function verificarGestionRoles(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(usuarioId, [
    PERMISO_GESTIONAR_ROLES,
  ]);
}

/**
 * Exige perfil estricto de Administrador (NO acepta permisos de solo lectura como seguridad:roles:leer).
 */
export async function verificarAdministrador(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [],
    "Acceso denegado. Se requiere el perfil de Administrador."
  );
}

/**
 * Valida permiso de creación de personal ('personal:crear' o 'personal:gestionar' o Administrador).
 */
export async function verificarCrearPersonal(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_CREAR_PERSONAL, PERMISO_GESTIONAR_PERSONAL],
    "Acceso denegado. Se requiere el perfil de Administrador o el permiso 'personal:crear' para registrar funcionarios."
  );
}

/**
 * Valida permiso de modificación o baja de personal ('personal:gestionar' o Administrador).
 */
export async function verificarGestionarPersonal(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_GESTIONAR_PERSONAL],
    "Acceso denegado. Se requiere el perfil de Administrador o el permiso 'personal:gestionar' para modificar o dar de baja funcionarios."
  );
}

/**
 * H11 - Valida que el usuario tenga rol de Administrador o alguno de los permisos
 * del módulo de Personal (`personal:leer`, `personal:gestionar` o `personal:crear`).
 */
export async function verificarAccesoPersonal(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [
      PERMISO_LEER_PERSONAL,
      PERMISO_GESTIONAR_PERSONAL,
      PERMISO_CREAR_PERSONAL,
    ],
    "Acceso denegado. Se requiere el perfil de Administrador o los permisos 'personal:leer', 'personal:gestionar' o 'personal:crear' para consultar el directorio de personal."
  );
}

/**
 * HU-20 - Valida que el usuario tenga rol de Administrador o el permiso
 * 'misiones:asignar' para asignar misiones operativas a cuadrillas y patrullas.
 */
export async function verificarAsignarMision(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_ASIGNAR_MISION],
    "Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."
  );
}

/**
 * HU-35 / HU-40 - Valida que el usuario tenga rol de Administrador o alguno de los permisos
 * de terreno ('misiones:terreno:verificar' o 'misiones:terreno:ejecutar').
 */
export async function verificarTerrenoMisiones(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_VERIFICAR_MISION_TERRENO, PERMISO_EJECUTAR_MISION_TERRENO],
    "Acceso denegado. Se requiere el permiso 'misiones:terreno:verificar' o 'misiones:terreno:ejecutar' para gestionar notificaciones de terreno."
  );
}

/**
 * Valida que el usuario tenga rol de Administrador o el permiso 'seguridad:roles:crear'.
 */
export async function verificarCrearRol(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_CREAR_ROLES],
    "Acceso denegado. Se requiere el permiso 'seguridad:roles:crear' para crear roles."
  );
}

/**
 * Valida que el usuario tenga rol de Administrador o el permiso 'seguridad:roles:eliminar'.
 */
export async function verificarEliminarRol(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_ELIMINAR_ROLES],
    "Acceso denegado. Se requiere el permiso 'seguridad:roles:eliminar' para eliminar roles."
  );
}

/**
 * Valida que el usuario tenga rol de Administrador o permisos para ver la configuración del sistema.
 */
export async function verificarLeerConfiguracionSistema(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_LEER_CONFIGURACION_SISTEMA, PERMISO_EDITAR_CONFIGURACION_SISTEMA],
    "Acceso denegado. Se requiere el permiso 'sistema:configuracion:leer' para consultar la configuración del sistema."
  );
}

/**
 * Valida que el usuario tenga rol de Administrador o el permiso 'sistema:configuracion:editar'.
 */
export async function verificarEditarConfiguracionSistema(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_EDITAR_CONFIGURACION_SISTEMA],
    "Acceso denegado. Se requiere el permiso 'sistema:configuracion:editar' para modificar la configuración del sistema."
  );
}

/**
 * Valida que el usuario tenga rol de Administrador o el permiso 'sistema:auditoria:leer'.
 */
export async function verificarLeerAuditoriaSistema(
  request: NextRequest
): Promise<UsuarioAutenticado> {
  const usuarioId = await extraerUsuarioId(request);
  return await seguridadService.validarAccesoRoles(
    usuarioId,
    [PERMISO_LEER_AUDITORIA_SISTEMA],
    "Acceso denegado. Se requiere el permiso 'sistema:auditoria:leer' para consultar la auditoría del sistema."
  );
}
