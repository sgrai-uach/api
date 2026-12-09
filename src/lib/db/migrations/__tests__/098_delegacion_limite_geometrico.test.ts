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
import { up, down } from "../098_delegacion_limite_geometrico";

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

describe("Migración 098 - Columna geométrica límite en delegación (HU-49)", () => {
  it("debe agregar limite geometry(MultiPolygon, 4326), índice GIST y restricción ST_IsValid", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("ALTER TABLE delegacion");
    expect(sqlEjecutado).toContain("limite geometry(MultiPolygon, 4326) DEFAULT NULL");
    expect(sqlEjecutado).toContain("idx_delegacion_limite");
    expect(sqlEjecutado).toContain("USING GIST (limite)");
    expect(sqlEjecutado).toContain("chk_delegacion_limite_valido");
    expect(sqlEjecutado).toContain("ST_IsValid(limite)");
  });

  it("debe revertir restricción, índice y columna limite en down()", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("DROP CONSTRAINT IF EXISTS chk_delegacion_limite_valido");
    expect(sqlEjecutado).toContain("DROP INDEX IF EXISTS idx_delegacion_limite");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS limite");
  });
});
