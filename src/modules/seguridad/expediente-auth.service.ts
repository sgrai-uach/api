import { db } from "@/lib/db";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { ForbiddenError } from "./errors";
import {
  PERMISO_CREAR_ASISTENCIA_SOCIAL,
  PERMISO_CREAR_REPORTES,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
  PERMISO_LEER_MISION,
  evaluarCapacidadesTerreno,
  puedeSupervisarTerreno,
} from "./permisos.constants";
import {
  esActorRestringidoACuadrante,
  validarPertenenciaCuadrante,
  type ActorAlcanceTerritorial,
} from "./alcance-territorial.service";
import {
  usuarioAutorizadoEnAdjunto,
  usuarioAutorizadoEnMision,
} from "./terreno-scope.service";

async function resolverCuadranteDeMision(misionId: string): Promise<string | null> {
  const mision = await db
    .selectFrom("mision")
    .leftJoin("incidente", "incidente.id", "mision.incidente_id")
    .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
    .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
    .leftJoin("evento_prevencion", "evento_prevencion.id", "mision.evento_prevencion_id")
    .leftJoin("recuperacion", "recuperacion.id", "mision.recuperacion_id")
    .select([
      "incidente.cuadrante_id as inc_cid",
      "cuadrilla.cuadrante_id as cua_cid",
      "patrulla_verificadora.cuadrante_id as pat_cid",
      "evento_prevencion.cuadrante_id as prev_cid",
      "recuperacion.cuadrante_id as rec_cid",
    ])
    .where("mision.id", "=", misionId)
    .executeTakeFirst();

  return (
    mision?.inc_cid ??
    mision?.cua_cid ??
    mision?.pat_cid ??
    mision?.prev_cid ??
    mision?.rec_cid ??
    null
  );
}

async function resolverCuadranteDeAdjunto(ref: {
  incidenteId?: string | null;
  reporteTerrenoId?: string | null;
}): Promise<{ incidenteId: string | null; cuadranteId: string | null }> {
  let incidenteId = ref.incidenteId ?? null;
  let misionId: string | null = null;

  if (ref.reporteTerrenoId) {
    const rep = await db
      .selectFrom("reporte_terreno")
      .innerJoin("mision", "mision.id", "reporte_terreno.mision_id")
      .select(["mision.id as mision_id", "mision.incidente_id as incidente_id"])
      .where("reporte_terreno.id", "=", ref.reporteTerrenoId)
      .executeTakeFirst();
    misionId = rep?.mision_id ?? null;
    if (!incidenteId && rep?.incidente_id) {
      incidenteId = rep.incidente_id;
    }
  }

  if (incidenteId) {
    const inc = await db
      .selectFrom("incidente")
      .select("cuadrante_id")
      .where("id", "=", incidenteId)
      .executeTakeFirst();
    if (inc?.cuadrante_id) {
      return { incidenteId, cuadranteId: inc.cuadrante_id };
    }
  }

  if (misionId) {
    const cid = await resolverCuadranteDeMision(misionId);
    return { incidenteId, cuadranteId: cid };
  }

  return { incidenteId, cuadranteId: null };
}

/**
 * Centraliza autorización de acceso a una misión por usuario, operación y expediente (PCG-03).
 */
export async function autorizarAccesoMision(
  actor: ActorAlcanceTerritorial,
  misionId: string,
  contexto?: { ruta?: string; metodo?: string }
): Promise<void> {
  if (actor.esAdmin || puedeSupervisarTerreno(actor.permisos)) {
    return;
  }

  const { soloTerreno } = evaluarCapacidadesTerreno(actor.permisos ?? []);
  if (soloTerreno) {
    const ok = await usuarioAutorizadoEnMision(actor.id, misionId);
    if (!ok) {
      await registrarAuditoriaSeguridad({
        evento: "ACCESO_DENEGADO_EXPEDIENTE",
        severidad: "WARN",
        usuarioId: actor.id,
        entidadTipo: "mision",
        entidadId: misionId,
        ruta: contexto?.ruta,
        metodo: contexto?.metodo,
        codigoHttp: 403,
        resumen: "Intento de acceso a misión asignada a otra unidad operativa",
      }).catch(() => {});
      throw new ForbiddenError(
        "No tiene autorización para consultar información de una misión asignada a otra unidad."
      );
    }
    return;
  }

  if (esActorRestringidoACuadrante(actor)) {
    const cuadranteId = await resolverCuadranteDeMision(misionId);
    await validarPertenenciaCuadrante(actor, cuadranteId, "la misión solicitada", {
      ruta: contexto?.ruta,
      metodo: contexto?.metodo,
      entidadId: misionId,
    });
  }
}

/**
 * Centraliza autorización de acceso a adjuntos/evidencias por usuario, operación y expediente (PCG-03).
 * Cubre perfiles soloTerreno, roles restringidos a cuadrante (Líder de Cuadrante) y Asistente Social.
 */
export async function autorizarAccesoAdjunto(
  actor: ActorAlcanceTerritorial,
  ref: { adjuntoId?: string | null; incidenteId?: string | null; reporteTerrenoId?: string | null },
  contexto?: { ruta?: string; metodo?: string }
): Promise<void> {
  if (actor.esAdmin || puedeSupervisarTerreno(actor.permisos)) {
    return;
  }

  const { soloTerreno } = evaluarCapacidadesTerreno(actor.permisos ?? []);
  if (soloTerreno) {
    const ok = await usuarioAutorizadoEnAdjunto(actor.id, {
      incidenteId: ref.incidenteId ?? null,
      reporteTerrenoId: ref.reporteTerrenoId ?? null,
    });
    if (!ok) {
      await registrarAuditoriaSeguridad({
        evento: "ACCESO_DENEGADO_EXPEDIENTE",
        severidad: "WARN",
        usuarioId: actor.id,
        entidadTipo: "adjunto",
        entidadId: ref.adjuntoId ?? ref.incidenteId ?? ref.reporteTerrenoId ?? null,
        ruta: contexto?.ruta,
        metodo: contexto?.metodo,
        codigoHttp: 403,
        resumen: "Intento de acceso a evidencia de incidente o reporte ajeno",
      }).catch(() => {});
      throw new ForbiddenError(
        "No tiene autorización para acceder a evidencias de un incidente o unidad ajena."
      );
    }
    return;
  }

  if (esActorRestringidoACuadrante(actor)) {
    const { cuadranteId } = await resolverCuadranteDeAdjunto(ref);
    await validarPertenenciaCuadrante(actor, cuadranteId, "la evidencia solicitada", {
      ruta: contexto?.ruta,
      metodo: contexto?.metodo,
      entidadId: ref.adjuntoId ?? ref.incidenteId ?? undefined,
    });
    return;
  }

  // Perfiles restringidos exclusivamente a Asistencia Social (sin permisos globales de incidentes/misiones)
  const permisosSet = new Set(actor.permisos ?? []);
  const tieneLecturaOperativa =
    permisosSet.has(PERMISO_KANBAN_INCIDENTES) ||
    permisosSet.has(PERMISO_LEER_INCIDENTES) ||
    permisosSet.has(PERMISO_LEER_MISION) ||
    permisosSet.has(PERMISO_CREAR_REPORTES);

  if (!tieneLecturaOperativa) {
    const { incidenteId } = await resolverCuadranteDeAdjunto(ref);
    if (!incidenteId) {
      throw new ForbiddenError(
        "No tiene autorización para acceder a evidencias sin vínculo a un caso social asignado."
      );
    }

    const tieneAlcanceGlobalSocial = permisosSet.has(PERMISO_CREAR_ASISTENCIA_SOCIAL);
    const casoQuery = db
      .selectFrom("evento_asistencia_social")
      .select(["id", "asistente_social_id"])
      .where("incidente_id", "=", incidenteId)
      .where("eliminado_en", "is", null);

    const caso = tieneAlcanceGlobalSocial
      ? await casoQuery.executeTakeFirst()
      : await casoQuery.where("asistente_social_id", "=", actor.id).executeTakeFirst();

    if (!caso) {
      await registrarAuditoriaSeguridad({
        evento: "ACCESO_DENEGADO_EXPEDIENTE",
        severidad: "WARN",
        usuarioId: actor.id,
        entidadTipo: "adjunto",
        entidadId: ref.adjuntoId ?? incidenteId,
        ruta: contexto?.ruta,
        metodo: contexto?.metodo,
        codigoHttp: 403,
        resumen: "Intento de descarga de evidencia de caso social no asignado",
      }).catch(() => {});
      throw new ForbiddenError(
        "No tiene autorización para acceder a evidencias de un caso social ajeno."
      );
    }
  }
}
