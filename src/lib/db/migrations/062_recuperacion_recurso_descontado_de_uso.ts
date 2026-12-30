import { sql, type Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'recuperacion_recurso'
          AND column_name = 'descontado_de_uso'
      ) THEN
        ALTER TABLE recuperacion_recurso
        ADD COLUMN descontado_de_uso BOOLEAN NOT NULL DEFAULT FALSE;

        UPDATE recuperacion_recurso
        SET descontado_de_uso = TRUE
        WHERE mision_id IS NOT NULL;
      END IF;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE recuperacion_recurso
    DROP COLUMN IF EXISTS descontado_de_uso;
  `.execute(db);
}
