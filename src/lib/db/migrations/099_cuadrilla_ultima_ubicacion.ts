import { sql, type Kysely } from "kysely";

/**
 * HU-49: Agrega columnas de última ubicación persistida e índice GIST a `cuadrilla`,
 * homologando el soporte geoespacial ya existente en `patrulla_verificadora` (026).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE cuadrilla
    ADD COLUMN IF NOT EXISTS latitud DECIMAL(10, 7) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS longitud DECIMAL(10, 7) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS ubicacion GEOMETRY(Point, 4326) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS ultima_actualizacion_ubicacion TIMESTAMPTZ DEFAULT NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_cuadrilla_ubicacion
    ON cuadrilla USING GIST (ubicacion);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP INDEX IF EXISTS idx_cuadrilla_ubicacion;
  `.execute(db);

  await sql`
    ALTER TABLE cuadrilla
    DROP COLUMN IF EXISTS ultima_actualizacion_ubicacion,
    DROP COLUMN IF EXISTS ubicacion,
    DROP COLUMN IF EXISTS longitud,
    DROP COLUMN IF EXISTS latitud;
  `.execute(db);
}
