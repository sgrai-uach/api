import { sql } from "kysely";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";
import type { MisionResolucionEstado } from "./resolucion-incidente.schema";

export interface ResolverIncidenteRepoResult {
  id: string;
  codigo: string;
  estado: "RESUELTO";
  prioridad: string;
  fechaCierre: string;
  actualizadoEn: string;
}

function normalizarEstado(estado: string | null | undefined): string {
  return (estado ?? "").trim().toUpperCase();
}

function misionEstaCerrada(estado: string | null | undefined): boolean {
  const estadoNormalizado = normalizarEstado(estado);
  return estadoNormalizado === "COMPLETADA" || estadoNormalizado === "CANCELADA";
}

function aIso(fecha: Date | string | null | undefined): string {
  if (!fecha) return new Date().toISOString();
  return typeof fecha === "string" ? fecha : fecha.toISOString();
}

/**
 * HU-86 - Resolución formal de un incidente en estado EN_ATENCION.
 *
 * Ejecuta una transacción atómica que:
 * 1. Bloquea la fila del incidente (`FOR UPDATE`) para evitar resoluciones concurrentes.
 * 2. Valida que el incidente exista y se encuentre en `EN_ATENCION`.
 * 3. Verifica que todas las misiones tácticas asignadas estén en
 *    `COMPLETADA` o `CANCELADA`; si existe alguna abierta, lanza `409 Conflict`.
 * 4. Persiste `estado = 'RESUELTO'` y `fecha_cierre = CURRENT_TIMESTAMP`.
 *
 * Nota de concurrencia: no se bloquean las misiones con `FOR UPDATE` para no
 * invertir el orden de locks utilizado por el cierre de misión de cuadrilla
 * (misión -> incidente) y evitar un posible deadlock.
 */
export async function resolverIncidenteRepo(
  incidenteId: string
): Promise<ResolverIncidenteRepoResult> {
  return await db.transaction().execute(async (trx) => {
    const incidente = await trx
      .selectFrom("incidente")
      .select(["id", "codigo", "estado", "prioridad"])
      .where("id", "=", incidenteId)
      .forUpdate()
      .executeTakeFirst();

    if (!incidente) {
      throw new NotFoundError(
        "No se encontró ningún incidente con el identificador proporcionado."
      );
    }

    const estadoActual = normalizarEstado(incidente.estado);

    if (estadoActual === "RESUELTO") {
      throw new ConflictError(
        "El incidente ya se encuentra en estado RESUELTO.",
        "INCIDENTE_YA_RESUELTO"
      );
    }

    if (estadoActual === "NO_ABORDABLE") {
      throw new ConflictError(
        "El incidente ya se encuentra cerrado como NO_ABORDABLE y no puede declararse RESUELTO.",
        "INCIDENTE_CERRADO_NO_ABORDABLE"
      );
    }

    if (estadoActual !== "EN_ATENCION") {
      throw new ConflictError(
        `El incidente se encuentra en estado '${incidente.estado}'. Solo puede declararse RESUELTO desde EN_ATENCION.`,
        "TRANSICION_INVALIDA"
      );
    }

    const misiones = await trx
      .selectFrom("mision")
      .select(["id", "codigo", "estado", "tipo_mision"])
      .where("incidente_id", "=", incidenteId)
      .execute();

    // Un incidente sin misiones tácticas no ha sido atendido y no puede resolverse.
    // Evita que la validación de "misiones abiertas" pase por vacuidad.
    if (misiones.length === 0) {
      throw new ConflictError(
        "No es posible declarar el incidente como RESUELTO: no tiene misiones tácticas asignadas.",
        "INCIDENTE_SIN_MISIONES"
      );
    }

    const misionesAbiertas: MisionResolucionEstado[] = misiones
      .filter((mision) => !misionEstaCerrada(mision.estado))
      .map((mision) => ({
        id: mision.id,
        codigo: mision.codigo,
        estado: normalizarEstado(mision.estado),
        tipoMision: mision.tipo_mision,
      }));

    if (misionesAbiertas.length > 0) {
      const detalleMisiones = misionesAbiertas
        .map((mision) => `${mision.codigo} (${mision.estado})`)
        .join(", ");

      throw new ConflictError(
        `No es posible declarar el incidente como RESUELTO: existen misiones tácticas abiertas (${detalleMisiones}). Todas las misiones deben estar COMPLETADA o CANCELADA.`,
        "MISIONES_ABIERTAS",
        { misionesAbiertas }
      );
    }

    const incidenteActualizado = await trx
      .updateTable("incidente")
      .set({
        estado: "RESUELTO",
        fecha_cierre: sql`CURRENT_TIMESTAMP`,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", incidenteId)
      .where("estado", "=", incidente.estado)
      .returning(["id", "codigo", "estado", "fecha_cierre", "actualizado_en"])
      .executeTakeFirst();

    if (!incidenteActualizado) {
      throw new ConflictError(
        "El incidente fue modificado o cerrado concurrentemente por otro proceso.",
        "RESOLUCION_CONCURRENTE"
      );
    }

    return {
      id: incidenteActualizado.id,
      codigo: incidenteActualizado.codigo,
      estado: "RESUELTO",
      prioridad: incidente.prioridad,
      fechaCierre: aIso(incidenteActualizado.fecha_cierre),
      actualizadoEn: aIso(incidenteActualizado.actualizado_en),
    };
  });
}
