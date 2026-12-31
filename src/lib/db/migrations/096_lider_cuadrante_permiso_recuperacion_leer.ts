import { sql, type Kysely } from "kysely";

/**
 * Migración 096 — Asigna explícitamente el permiso `recuperacion:leer`
 * al rol `LIDER_CUADRANTE` para acceso a la pestaña de Recuperación
 * (acotado territorialmente a su cuadrante vía alcance territorial).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'LIDER_CUADRANTE'
      AND p.codigo = 'recuperacion:leer'
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE rol_id IN (SELECT id FROM rol WHERE codigo = 'LIDER_CUADRANTE')
      AND permiso_id IN (SELECT id FROM permiso WHERE codigo = 'recuperacion:leer');
  `.execute(db);
}
