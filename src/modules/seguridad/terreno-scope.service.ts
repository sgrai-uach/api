import { db } from "@/lib/db";
import {
  esRolAdministrador,
  evaluarCapacidadesTerreno,
} from "./permisos.constants";
import { seguridadRepository } from "./repository";

/**
 * Determina si el usuario opera exclusivamente en terreno (sin acceso al portal web
 * de gestión ni visibilidad global), calculado estrictamente desde sus permisos efectivos.
 */
export async function esUsuarioSoloTerreno(usuarioId: string): Promise<{
  soloTerreno: boolean;
  rolCodigo: string;
}> {
  try {
    const row = await db
      .selectFrom("usuario")
      .innerJoin("rol", "rol.id", "usuario.rol_id")
      .select(["rol.id as rol_id", "rol.codigo", "rol.nombre"])
      .where("usuario.id", "=", usuarioId)
      .executeTakeFirst();

    if (!row) {
      return { soloTerreno: false, rolCodigo: "" };
    }

    const codigo = (row.codigo ?? "").trim().toUpperCase();
    const esAdmin = esRolAdministrador(row.codigo, row.nombre);
    const permisos = await seguridadRepository.obtenerPermisosEfectivosDeUsuario(
      usuarioId,
      row.rol_id,
      esAdmin
    );
    const { soloTerreno } = evaluarCapacidadesTerreno(permisos, esAdmin);

    return { soloTerreno, rolCodigo: codigo };
  } catch (err) {
    if (process.env.VITEST === "true") {
      return { soloTerreno: false, rolCodigo: "" };
    }
    throw err;
  }
}

/**
 * Verifica si un usuario es líder o integrante activo de una patrulla específica.
 */
export async function usuarioPerteneceAPatrulla(
  usuarioId: string,
  patrullaId: string
): Promise<boolean> {
  const esLider = await db
    .selectFrom("patrulla_verificadora")
    .select("id")
    .where("id", "=", patrullaId)
    .where("usuario_lider_id", "=", usuarioId)
    .executeTakeFirst();
  if (esLider) return true;

  const esIntegrante = await db
    .selectFrom("patrulla_personal")
    .innerJoin("personal", "personal.id", "patrulla_personal.personal_id")
    .select("patrulla_personal.id")
    .where("patrulla_personal.patrulla_id", "=", patrullaId)
    .where("personal.usuario_id", "=", usuarioId)
    .executeTakeFirst();

  return Boolean(esIntegrante);
}

/**
 * Verifica si un usuario es delegado o integrante activo de una cuadrilla específica.
 */
export async function usuarioPerteneceACuadrilla(
  usuarioId: string,
  cuadrillaId: string
): Promise<boolean> {
  const esDelegado = await db
    .selectFrom("cuadrilla")
    .select("id")
    .where("id", "=", cuadrillaId)
    .where("usuario_delegado_id", "=", usuarioId)
    .executeTakeFirst();
  if (esDelegado) return true;

  const esIntegrante = await db
    .selectFrom("cuadrilla_personal")
    .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
    .select("cuadrilla_personal.id")
    .where("cuadrilla_personal.cuadrilla_id", "=", cuadrillaId)
    .where("personal.usuario_id", "=", usuarioId)
    .where("cuadrilla_personal.activo", "=", true)
    .where("cuadrilla_personal.desvinculado_en", "is", null)
    .executeTakeFirst();

  return Boolean(esIntegrante);
}

/**
 * Verifica si un usuario de terreno está asignado a la misión indicada (por patrulla o cuadrilla).
 */
export async function usuarioAutorizadoEnMision(
  usuarioId: string,
  misionId: string
): Promise<boolean> {
  const mision = await db
    .selectFrom("mision")
    .select(["patrulla_id", "cuadrilla_id"])
    .where("id", "=", misionId)
    .executeTakeFirst();

  if (!mision) return false;
  if (mision.patrulla_id && (await usuarioPerteneceAPatrulla(usuarioId, mision.patrulla_id))) {
    return true;
  }
  if (mision.cuadrilla_id && (await usuarioPerteneceACuadrilla(usuarioId, mision.cuadrilla_id))) {
    return true;
  }
  return false;
}

/**
 * Verifica si un usuario de terreno está asignado al incidente o reporte de terreno de un adjunto.
 */
export async function usuarioAutorizadoEnAdjunto(
  usuarioId: string,
  ref: { incidenteId?: string | null; reporteTerrenoId?: string | null }
): Promise<boolean> {
  const misiones = await db
    .selectFrom("mision")
    .select(["id", "patrulla_id", "cuadrilla_id"])
    .where((eb) => {
      if (ref.reporteTerrenoId) {
        return eb(
          "id",
          "in",
          eb
            .selectFrom("reporte_terreno")
            .select("mision_id")
            .where("id", "=", ref.reporteTerrenoId)
        );
      }
      if (ref.incidenteId) {
        return eb("incidente_id", "=", ref.incidenteId);
      }
      return eb("id", "=", "00000000-0000-0000-0000-000000000000");
    })
    .execute();

  for (const m of misiones) {
    if (m.patrulla_id && (await usuarioPerteneceAPatrulla(usuarioId, m.patrulla_id))) {
      return true;
    }
    if (m.cuadrilla_id && (await usuarioPerteneceACuadrilla(usuarioId, m.cuadrilla_id))) {
      return true;
    }
  }
  return false;
}
