/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
} from "kysely";
import { up, down } from "../093_rol_es_global_y_limpieza_cuadrante";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    return { rows: [] };
  }

  async *streamQuery(): AsyncIterableIterator<never> {
    // No se emiten filas en las pruebas de migración
  }
}

class CapturingDriver implements Driver {
  public queries: CompiledQuery[] = [];

  async init(): Promise<void> {}
  async acquireConnection(): Promise<DatabaseConnection> {
    return new CapturingConnection(this.queries);
  }
  async beginTransaction(): Promise<void> {}
  async commitTransaction(): Promise<void> {}
  async rollbackTransaction(): Promise<void> {}
  async releaseConnection(): Promise<void> {}
  async destroy(): Promise<void> {}
  async releaseSavepoint(): Promise<void> {}
  async rollbackToSavepoint(): Promise<void> {}
  async savepoint(): Promise<void> {}
}

function crearDbDePruebas() {
  const driver = new CapturingDriver();
  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (instancia: Kysely<any>) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, sql: () => driver.queries.map((q) => q.sql).join("\n") };
}

describe("Migración 093 - Roles globales (es_global) y limpieza de cuadrante", () => {
  it("agrega es_global, marca roles globales, permite NULL en personal.cuadrante_id y recrea la vista roles", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("ADD COLUMN IF NOT EXISTS es_global BOOLEAN NOT NULL DEFAULT false");
    expect(sqlEjecutado).toContain("WHERE codigo IN ('ADMIN', 'SUPERVISOR', 'CALL_CENTER', 'ENCARGADO')");
    expect(sqlEjecutado).toContain("ALTER COLUMN cuadrante_id DROP NOT NULL");
    expect(sqlEjecutado).toContain("SET cuadrante_id = NULL");
    expect(sqlEjecutado).toContain("DROP VIEW IF EXISTS roles");
    expect(sqlEjecutado).toContain("CREATE VIEW roles AS SELECT * FROM rol");
  });

  it("revierte la columna es_global y recrea la vista roles en down", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("DROP VIEW IF EXISTS roles");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS es_global");
    expect(sqlEjecutado).toContain("CREATE VIEW roles AS SELECT * FROM rol");
  });
});
