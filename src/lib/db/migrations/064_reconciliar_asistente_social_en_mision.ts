import { sql, type Kysely } from "kysely";

/**
 * Migración 088: reconcilia la disponibilidad de los asistentes sociales.
 *
 * Corrige los registros históricos que quedaron en `disponible` después de
 * recibir un caso activo (H31). A partir de esta migración, la asignación
 * reserva al profesional con `estado_operativo = 'en_mision'`.
 *
 * No se modifican estados no operativos (`descanso`, `licencia`, `inactivo`)
 * ni se resuelven automáticamente duplicidades históricas de un mismo
 * asistente con más de un caso activo; esos casos deben revisarse manualmente.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    UPDATE usuario u
    SET estado_operativo = 'en_mision',
        actualizado_en = CURRENT_TIMESTAMP
    FROM rol r
    WHERE u.rol_id = r.id
      AND r.codigo = 'ASISTENTE_SOCIAL'
      AND u.activo = TRUE
      AND u.estado_operativo = 'disponible'
      AND EXISTS (
        SELECT 1
        FROM evento_asistencia_social eas
        WHERE eas.asistente_social_id = u.id
          AND eas.estado IN ('ASIGNADO', 'EN_EVALUACION_FIBE')
          AND eas.eliminado_en IS NULL
      )
  `.execute(db);
}

export async function down(): Promise<void> {
  // Migración de reconciliación de datos: no se revierte para no reintroducir
  // el estado inconsistente que motivó la corrección.
}
