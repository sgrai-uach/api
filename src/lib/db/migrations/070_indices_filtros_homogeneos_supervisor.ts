import { sql, type Kysely } from "kysely";

/**
 * Migración 094 — H51: Índices compuestos para filtros homogéneos de Supervisión.
 *
 * Optimiza consultas multicriterio (delegacionId, estado, eventoAtpId y rango fechaDesde/fechaHasta)
 * sobre las tablas `incidente` y `mision`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE INDEX IF NOT EXISTS idx_incidente_delegacion_estado_creado_en
    ON incidente (delegacion_id, estado, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_incidente_evento_atp_creado_en
    ON incidente (evento_atp_id, creado_en DESC)
    WHERE evento_atp_id IS NOT NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_estado_creado_en
    ON mision (estado, creado_en DESC);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_mision_estado_creado_en;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_incidente_evento_atp_creado_en;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_incidente_delegacion_estado_creado_en;`.execute(db);
}
