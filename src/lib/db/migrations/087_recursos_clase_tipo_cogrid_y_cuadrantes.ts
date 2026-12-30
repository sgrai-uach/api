import { sql, type Kysely } from "kysely";

/**
 * Migración 087 — Clasificación de recursos (clase y tipo), compromisos COGRID
 * en eventos de prevención y estandarización de nombres de Cuadrante.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Clasificación de recursos por clase y tipo
  await sql`
    ALTER TABLE recurso
    ADD COLUMN IF NOT EXISTS clase VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS tipo_recurso VARCHAR(100) NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_recurso_clase ON recurso (clase);
  `.execute(db);

  // 2. Etiqueta y seguimiento de compromisos COGRID en eventos de prevención
  await sql`
    ALTER TABLE evento_prevencion
    ADD COLUMN IF NOT EXISTS es_compromiso_cogrid BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS estado_compromiso_cogrid VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS observacion_cogrid TEXT NULL;
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_evento_prevencion_cogrid_estado'
      ) THEN
        ALTER TABLE evento_prevencion
        ADD CONSTRAINT chk_evento_prevencion_cogrid_estado
        CHECK (
          estado_compromiso_cogrid IS NULL
          OR estado_compromiso_cogrid IN ('PENDIENTE', 'CUMPLIDO', 'NO_CUMPLIDO')
        );
      END IF;
    END $$;
  `.execute(db);

  // 3. Estandarizar nombres visibles a Cuadrante
  await sql`
    UPDATE cuadrante
    SET nombre = regexp_replace(nombre, '^(Delegaci[oó]n|Pol[ií]gono)(\\s+Municipal)?\\s+', 'Cuadrante ', 'i'),
        actualizado_en = CURRENT_TIMESTAMP
    WHERE nombre ~* '^(Delegaci[oó]n|Pol[ií]gono)(\\s+Municipal)?\\s+';
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_prevencion
    DROP CONSTRAINT IF EXISTS chk_evento_prevencion_cogrid_estado;
  `.execute(db);
  await sql`
    ALTER TABLE evento_prevencion
    DROP COLUMN IF EXISTS observacion_cogrid,
    DROP COLUMN IF EXISTS estado_compromiso_cogrid,
    DROP COLUMN IF EXISTS es_compromiso_cogrid;
  `.execute(db);
  await sql`DROP INDEX IF EXISTS idx_recurso_clase;`.execute(db);
  await sql`
    ALTER TABLE recurso
    DROP COLUMN IF EXISTS tipo_recurso,
    DROP COLUMN IF EXISTS clase;
  `.execute(db);
}
