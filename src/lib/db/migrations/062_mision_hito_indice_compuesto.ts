import { type Kysely, sql } from "kysely";

/**
 * HU-23: Índice compuesto cronológico en `mision_hito` para acelerar
 * la consulta del timeline de misiones y garantizar ordenamiento determinista
 * `(mision_id, creado_en ASC, id ASC)` ante inserciones concurrentes.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_creado_id
    ON mision_hito (mision_id, creado_en ASC, id ASC);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP INDEX IF EXISTS idx_mision_hito_mision_creado_id;
  `.execute(db);
}
