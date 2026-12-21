import { sql, type Kysely } from "kysely";

/**
 * Migración 084 — Prioridad base y grupo familiar en Call Center.
 *
 * Agrega columnas `prioridad_base`, `puntaje_prioridad_base` y `datos_grupo_familiar`
 * en `incidente` y `aviso_incidente` para preservar el cálculo base de Call Center
 * separado de la prioridad final ajustada por la Patrulla Verificadora.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE aviso_incidente
    ADD COLUMN IF NOT EXISTS prioridad_base VARCHAR(20) NULL,
    ADD COLUMN IF NOT EXISTS puntaje_prioridad_base INTEGER NULL,
    ADD COLUMN IF NOT EXISTS datos_grupo_familiar JSONB NULL;
  `.execute(db);

  await sql`
    ALTER TABLE incidente
    ADD COLUMN IF NOT EXISTS prioridad_base VARCHAR(20) NULL,
    ADD COLUMN IF NOT EXISTS puntaje_prioridad_base INTEGER NULL,
    ADD COLUMN IF NOT EXISTS datos_grupo_familiar JSONB NULL;
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_incidente_prioridad_base'
      ) THEN
        ALTER TABLE incidente
        ADD CONSTRAINT chk_incidente_prioridad_base
        CHECK (prioridad_base IS NULL OR prioridad_base IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA'));
      END IF;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE incidente DROP CONSTRAINT IF EXISTS chk_incidente_prioridad_base;`.execute(db);
  await sql`
    ALTER TABLE incidente
    DROP COLUMN IF EXISTS datos_grupo_familiar,
    DROP COLUMN IF EXISTS puntaje_prioridad_base,
    DROP COLUMN IF EXISTS prioridad_base;
  `.execute(db);
  await sql`
    ALTER TABLE aviso_incidente
    DROP COLUMN IF EXISTS datos_grupo_familiar,
    DROP COLUMN IF EXISTS puntaje_prioridad_base,
    DROP COLUMN IF EXISTS prioridad_base;
  `.execute(db);
}
