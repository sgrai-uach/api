import { describe, it, expect } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
} from "kysely";
import { up, down } from "../082_rate_limit_y_revocacion_compartida";

function crearDbDePruebas() {
  const queries: CompiledQuery[] = [];
  class TestDriver extends DummyDriver {
    override async acquireConnection(): Promise<DatabaseConnection> {
      const conn = await super.acquireConnection();
      const orig = conn.executeQuery.bind(conn);
      conn.executeQuery = (q) => {
        queries.push(q);
        return orig(q);
      };
      return conn;
    }
  }
  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new TestDriver(),
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, sql: () => queries.map((q) => q.sql).join("\n") };
}

describe("Migración 082 - Rate-limit y revocación JWT compartida", () => {
  it("crea las tablas rate_limit_buckets y jwt_revocados con sus índices", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("CREATE TABLE IF NOT EXISTS rate_limit_buckets");
    expect(sqlEjecutado).toContain("clave VARCHAR(160) PRIMARY KEY");
    expect(sqlEjecutado).toContain("idx_rate_limit_buckets_expira_en");
    expect(sqlEjecutado).toContain("CREATE TABLE IF NOT EXISTS jwt_revocados");
    expect(sqlEjecutado).toContain("jti VARCHAR(64) PRIMARY KEY");
    expect(sqlEjecutado).toContain("idx_jwt_revocados_expira_en");
  });

  it("revierte índices y tablas en down()", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("idx_jwt_revocados_expira_en");
    expect(sqlEjecutado).toContain("jwt_revocados");
    expect(sqlEjecutado).toContain("idx_rate_limit_buckets_expira_en");
    expect(sqlEjecutado).toContain("rate_limit_buckets");
  });
});
