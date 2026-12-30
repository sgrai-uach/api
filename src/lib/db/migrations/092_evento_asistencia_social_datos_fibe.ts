import { sql, type Kysely } from "kysely";

/**
 * Migración 092: Agrega la columna `datos_fibe` (JSONB) a `evento_asistencia_social`
 * para persistir la Ficha Básica de Emergencia (FIBE) completa alineada al formulario oficial.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_asistencia_social
      ADD COLUMN IF NOT EXISTS datos_fibe JSONB;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_asistencia_social
      DROP COLUMN IF EXISTS datos_fibe;
  `.execute(db);
}
