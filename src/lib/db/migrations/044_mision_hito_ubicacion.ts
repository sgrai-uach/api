import { sql, type Kysely } from "kysely";

/**
 * Migración 044: Columna PostGIS mision_hito.ubicacion e índice GIST (HU-42)
 *
 * Agrega de forma incremental la columna espacial `ubicacion` (GEOMETRY(Point, 4326))
 * y su índice GIST sobre la tabla `mision_hito` (creada en 028), sin alterar
 * permisos gestionados en migraciones previas (057).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE mision_hito ADD COLUMN IF NOT EXISTS ubicacion GEOMETRY(Point, 4326);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_hito_ubicacion ON mision_hito USING GIST (ubicacion);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP INDEX IF EXISTS idx_mision_hito_ubicacion;
  `.execute(db);

  await sql`
    ALTER TABLE mision_hito DROP COLUMN IF EXISTS ubicacion;
  `.execute(db);
}
