import { sql, type Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_asistencia_social
      ADD COLUMN IF NOT EXISTS asignado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS asignado_en TIMESTAMPTZ NULL,
      ADD COLUMN IF NOT EXISTS actualizado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_asistencia_social
      DROP COLUMN IF EXISTS actualizado_por_id,
      DROP COLUMN IF EXISTS asignado_en,
      DROP COLUMN IF EXISTS asignado_por_id
  `.execute(db);
}
