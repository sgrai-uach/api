import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import { loadEnvConfig } from "@next/env";
import type { Database } from "./types";

loadEnvConfig(process.cwd());

/**
 * Configuración de Kysely (query builder) para PostgreSQL + PostGIS.
 * Gestiona el pool de conexiones contra la base de datos relacional del SGRAI.
 */
// Fallback alineado con el PostgreSQL publicado por docker-compose.yml (host:5001).
// Para una instalación nativa en 5432, definir DATABASE_URL en .env.local.
const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://sgrai:sgrai_dev@localhost:5001/sgrai";

const globalForDb = globalThis as unknown as {
  dbPool?: Pool;
  kyselyDb?: Kysely<Database>;
};

export const pool =
  globalForDb.dbPool ??
  new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.dbPool = pool;
}

export const db =
  globalForDb.kyselyDb ??
  new Kysely<Database>({
    dialect: new PostgresDialect({
      pool,
    }),
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.kyselyDb = db;
}

export * from "./types";
