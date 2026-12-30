import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import { loadEnvConfig } from "@next/env";
import { obtenerDatabaseUrl } from "@/lib/config/env";
import type { Database } from "./types";

loadEnvConfig(process.cwd());

const globalForDb = globalThis as unknown as {
  dbPool?: Pool;
  kyselyDb?: Kysely<Database>;
};

function crearPool(): Pool {
  const connectionString = obtenerDatabaseUrl();
  const sslEnabled = process.env.DATABASE_SSL === "true";
  const rejectUnauthorized =
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false";
  const statementTimeoutMs = Number(
    process.env.DATABASE_STATEMENT_TIMEOUT_MS || "15000"
  );

  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    statement_timeout: Number.isFinite(statementTimeoutMs)
      ? statementTimeoutMs
      : 15000,
    ...(sslEnabled ? { ssl: { rejectUnauthorized } } : {}),
  });
}

function obtenerPool(): Pool {
  if (!globalForDb.dbPool) {
    globalForDb.dbPool = crearPool();
  }
  return globalForDb.dbPool;
}

export const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const p = obtenerPool();
    const value = Reflect.get(p, prop, p);
    return typeof value === "function" ? value.bind(p) : value;
  },
});

export const db: Kysely<Database> =
  globalForDb.kyselyDb ??
  new Kysely<Database>({
    dialect: new PostgresDialect({
      pool: async () => obtenerPool(),
    }),
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.kyselyDb = db;
}

export * from "./types";
