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
import { up, down } from "../099_cuadrilla_ultima_ubicacion";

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

describe("Migración 099 - Última ubicación persistida en cuadrilla (HU-49)", () => {
  it("debe agregar columnas latitud, longitud, ubicacion (Point 4326), ultima_actualizacion_ubicacion e índice GIST", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("ALTER TABLE cuadrilla");
    expect(sqlEjecutado).toContain("latitud DECIMAL(10, 7) DEFAULT NULL");
    expect(sqlEjecutado).toContain("longitud DECIMAL(10, 7) DEFAULT NULL");
    expect(sqlEjecutado).toContain("ubicacion GEOMETRY(Point, 4326) DEFAULT NULL");
    expect(sqlEjecutado).toContain("ultima_actualizacion_ubicacion TIMESTAMPTZ DEFAULT NULL");
    expect(sqlEjecutado).toContain("idx_cuadrilla_ubicacion");
    expect(sqlEjecutado).toContain("USING GIST (ubicacion)");
  });

  it("debe revertir índice y columnas de ubicación en down()", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("DROP INDEX IF EXISTS idx_cuadrilla_ubicacion");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS ultima_actualizacion_ubicacion");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS ubicacion");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS longitud");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS latitud");
  });
});
