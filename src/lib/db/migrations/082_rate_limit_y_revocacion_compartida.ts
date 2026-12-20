import { sql, type Kysely } from "kysely";

/**
 * Migración 082 — Tablas compartidas en PostgreSQL para rate-limit y revocación JWT (PCG-CIB-001).
 *
 * Respaldo compartido multi-instancia ante caída o indisponibilidad de Redis:
 * 1. `rate_limit_buckets`: contadores por clave con ventana de expiración atómica.
 * 2. `jwt_revocados`: lista de revocación por `jti` con fecha de expiración.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS rate_limit_buckets (
      clave VARCHAR(160) PRIMARY KEY,
      contador INTEGER NOT NULL,
      expira_en TIMESTAMPTZ NOT NULL
    );
  `.execute(db);

  await db.schema
    .createIndex("idx_rate_limit_buckets_expira_en")
    .ifNotExists()
    .on("rate_limit_buckets")
    .column("expira_en")
    .execute();

  await sql`
    CREATE TABLE IF NOT EXISTS jwt_revocados (
      jti VARCHAR(64) PRIMARY KEY,
      expira_en TIMESTAMPTZ NOT NULL
    );
  `.execute(db);

  await db.schema
    .createIndex("idx_jwt_revocados_expira_en")
    .ifNotExists()
    .on("jwt_revocados")
    .column("expira_en")
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex("idx_jwt_revocados_expira_en").ifExists().execute();
  await db.schema.dropTable("jwt_revocados").ifExists().execute();
  await db.schema.dropIndex("idx_rate_limit_buckets_expira_en").ifExists().execute();
  await db.schema.dropTable("rate_limit_buckets").ifExists().execute();
}
