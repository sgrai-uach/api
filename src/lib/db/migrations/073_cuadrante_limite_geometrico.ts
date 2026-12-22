import { sql, type Kysely } from "kysely";

/**
 * HU-49: Agrega columna geométrica opcional `limite` (MultiPolygon, EPSG:4326)
 * e índice espacial GIST a la tabla `cuadrante`.
 * Permanece NULL hasta que se cargue la cartografía oficial de la comuna.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE cuadrante
    ADD COLUMN IF NOT EXISTS limite geometry(MultiPolygon, 4326) DEFAULT NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_cuadrante_limite
    ON cuadrante USING GIST (limite);
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_cuadrante_limite_valido'
      ) THEN
        ALTER TABLE cuadrante
        ADD CONSTRAINT chk_cuadrante_limite_valido
        CHECK (limite IS NULL OR ST_IsValid(limite));
      END IF;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE cuadrante
    DROP CONSTRAINT IF EXISTS chk_cuadrante_limite_valido;
  `.execute(db);

  await sql`
    DROP INDEX IF EXISTS idx_cuadrante_limite;
  `.execute(db);

  await sql`
    ALTER TABLE cuadrante
    DROP COLUMN IF EXISTS limite;
  `.execute(db);
}
