import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { ForbiddenError } from "./errors";
import {
  PERMISO_DERIVAR_CUADRANTE,
  evaluarCapacidadesTerreno,
} from "./permisos.constants";

export interface ActorAlcanceTerritorial {
  id: string;
  esAdmin?: boolean;
  esGlobal?: boolean;
  cuadranteId?: string | null;
  permisos?: string[];
  rolId?: string;
  rolCodigo?: string;
  rol?: string;
  rolNombre?: string;
}

/**
 * Determina si el actor está estrictamente restringido a un único cuadrante territorial.
 *
 * Regla basada en metadatos de rol y permisos (sin nombres de rol hardcodeados):
 * - Administradores y roles con `es_global = true` tienen alcance comunal.
 * - Usuarios exclusivamente de terreno (`soloTerreno = true`) se rigen por `terreno-scope.service.ts`.
 * - Cualquier otro rol Web no global queda restringido a su `usuario.cuadrante_id`.
 */
export function esActorRestringidoACuadrante(
  actor: ActorAlcanceTerritorial | null | undefined
): boolean {
  if (!actor) return false;
  if (actor.esAdmin || actor.esGlobal !== false) return false;
  const { soloTerreno } = evaluarCapacidadesTerreno(actor.permisos ?? [], false);
  if (soloTerreno) return false;
  return true;
}

/**
 * Indica si el actor debe excluir incidentes en estado `REPORTADO` (pendientes de derivación
 * por el Encargado de Operaciones).
 */
export function debeExcluirIncidentesReportados(
  actor: ActorAlcanceTerritorial | null | undefined
): boolean {
  if (!esActorRestringidoACuadrante(actor)) return false;
  return !(actor?.permisos ?? []).includes(PERMISO_DERIVAR_CUADRANTE);
}

/**
 * Impone el filtro territorial obligatorio para consultas de listado/mapa/KPIs.
 * - Si el actor es global/admin o solo terreno, respeta `cuadranteIdSolicitado`.
 * - Si el actor es restringido a cuadrante:
 *   - Si no tiene `cuadranteId` asignado -> 403.
 *   - Si intentó solicitar un cuadrante distinto -> audita `ACCESO_DENEGADO_RBAC` y lanza 403.
 *   - Caso contrario, retorna obligatoriamente `actor.cuadranteId`.
 */
export async function resolverCuadranteObligatorio(
  actor: ActorAlcanceTerritorial,
  cuadranteIdSolicitado?: string | null,
  contexto?: { ruta?: string; metodo?: string }
): Promise<string | undefined> {
  const solicitado =
    typeof cuadranteIdSolicitado === "string" && cuadranteIdSolicitado.trim() !== ""
      ? cuadranteIdSolicitado.trim()
      : undefined;

  if (!esActorRestringidoACuadrante(actor)) {
    return solicitado;
  }

  if (!actor.cuadranteId) {
    await registrarAuditoriaSeguridad({
      evento: "ACCESO_DENEGADO_RBAC",
      severidad: "WARN",
      usuarioId: actor.id,
      ruta: contexto?.ruta,
      metodo: contexto?.metodo,
      codigoHttp: 403,
      resumen: "Usuario de alcance territorial sin cuadrante asignado",
      detalle: { motivo: "SIN_CUADRANTE_ASIGNADO" },
    }).catch(() => {});
    throw new ForbiddenError(
      "Su cuenta no tiene un cuadrante territorial asignado para operar."
    );
  }

  if (solicitado && solicitado !== actor.cuadranteId) {
    await registrarAuditoriaSeguridad({
      evento: "ACCESO_DENEGADO_RBAC",
      severidad: "WARN",
      usuarioId: actor.id,
      ruta: contexto?.ruta,
      metodo: contexto?.metodo,
      codigoHttp: 403,
      resumen: "Intento de consulta fuera del cuadrante territorial asignado",
      detalle: {
        cuadranteSolicitado: solicitado,
        cuadranteAsignado: actor.cuadranteId,
      },
    }).catch(() => {});
    throw new ForbiddenError(
      "No tiene autorización para consultar o gestionar información de otro cuadrante."
    );
  }

  return actor.cuadranteId;
}

/**
 * Valida que una entidad concreta pertenezca al cuadrante del actor restringido.
 */
export async function validarPertenenciaCuadrante(
  actor: ActorAlcanceTerritorial,
  entidadCuadranteId: string | null | undefined,
  nombreEntidad = "el registro solicitado",
  contexto?: { ruta?: string; metodo?: string; entidadId?: string }
): Promise<void> {
  if (!esActorRestringidoACuadrante(actor)) return;

  if (!actor.cuadranteId) {
    throw new ForbiddenError(
      "Su cuenta no tiene un cuadrante territorial asignado para operar."
    );
  }

  if (!entidadCuadranteId || entidadCuadranteId !== actor.cuadranteId) {
    await registrarAuditoriaSeguridad({
      evento: "ACCESO_DENEGADO_RBAC",
      severidad: "WARN",
      usuarioId: actor.id,
      ruta: contexto?.ruta,
      metodo: contexto?.metodo,
      codigoHttp: 403,
      entidadId: contexto?.entidadId,
      resumen: `Intento de acceso a ${nombreEntidad} de otro cuadrante`,
      detalle: {
        entidadCuadranteId: entidadCuadranteId ?? null,
        cuadranteAsignado: actor.cuadranteId,
      },
    }).catch(() => {});
    throw new ForbiddenError(
      `No tiene autorización para acceder a ${nombreEntidad} fuera de su cuadrante asignado.`
    );
  }
}
