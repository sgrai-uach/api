import { sql, type Kysely } from "kysely";

/**
 * Migración 086 — Permisos de Asistencia Social para Encargado Comunal (SUPERVISOR).
 *
 * Habilita al rol Encargado Comunal (`SUPERVISOR`) para crear y consultar
 * eventos de asistencia social cuando la patrulla solicita Ficha FIBE.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'SUPERVISOR'
      AND p.codigo IN ('asistencia_social:crear', 'asistencia_social:leer', 'incidentes:leer')
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE rol_id = (SELECT id FROM rol WHERE codigo = 'SUPERVISOR')
      AND permiso_id IN (SELECT id FROM permiso WHERE codigo IN ('asistencia_social:crear'));
  `.execute(db);
}
