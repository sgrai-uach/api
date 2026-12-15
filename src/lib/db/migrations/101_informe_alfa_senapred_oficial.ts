import { sql, type Kysely } from "kysely";

/**
 * Migración 101 — H46 (Formato Oficial Informe ALFA SENAPRED):
 *
 * 1. Agrega `numero_informe`, `anio_informe`, `correlativo_anual` y `payload_informe`
 *    a `auditoria_exportacion_reporte` para trazabilidad del correlativo anual (ej. `36 A/2026`).
 * 2. Permite `fecha_desde` y `fecha_hasta` nulos cuando se exporta un Evento ATP completo sin corte.
 * 3. Crea índices por año/correlativo y por `evento_atp_id`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE auditoria_exportacion_reporte
      ADD COLUMN IF NOT EXISTS numero_informe VARCHAR(30),
      ADD COLUMN IF NOT EXISTS anio_informe SMALLINT,
      ADD COLUMN IF NOT EXISTS correlativo_anual INTEGER,
      ADD COLUMN IF NOT EXISTS payload_informe JSONB NOT NULL DEFAULT '{}'::jsonb;
  `.execute(db);

  await sql`
    ALTER TABLE auditoria_exportacion_reporte
      ALTER COLUMN fecha_desde DROP NOT NULL,
      ALTER COLUMN fecha_hasta DROP NOT NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_anio_correlativo
    ON auditoria_exportacion_reporte (anio_informe, correlativo_anual DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_evento_atp
    ON auditoria_exportacion_reporte (evento_atp_id, creado_en DESC);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_auditoria_exportacion_reporte_evento_atp;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_auditoria_exportacion_reporte_anio_correlativo;`.execute(db);

  await sql`
    UPDATE auditoria_exportacion_reporte
    SET
      fecha_desde = COALESCE(fecha_desde, creado_en::date),
      fecha_hasta = COALESCE(fecha_hasta, creado_en::date)
    WHERE fecha_desde IS NULL OR fecha_hasta IS NULL;
  `.execute(db);

  await sql`
    ALTER TABLE auditoria_exportacion_reporte
      ALTER COLUMN fecha_desde SET NOT NULL,
      ALTER COLUMN fecha_hasta SET NOT NULL;
  `.execute(db);

  await sql`
    ALTER TABLE auditoria_exportacion_reporte
      DROP COLUMN IF EXISTS payload_informe,
      DROP COLUMN IF EXISTS correlativo_anual,
      DROP COLUMN IF EXISTS anio_informe,
      DROP COLUMN IF EXISTS numero_informe;
  `.execute(db);
}
