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
import { up, down } from "../094_indices_filtros_homogeneos_supervisor";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    return { rows: [] };
  }

  async *streamQuery(): AsyncIterableIterator<never> {}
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
      createIntrospector: (instancia: Kysely<any>) =>
        new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, sql: () => driver.queries.map((q) => q.sql).join("\n") };
}

describe("Migración 094 - Índices filtros homogéneos de supervisión (H51)", () => {
  it("up() debe crear los 3 índices compuestos de incidente y mision con IF NOT EXISTS", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();
    expect(sqlEjecutado).toContain("create index if not exists idx_incidente_delegacion_estado_creado_en");
    expect(sqlEjecutado).toContain("create index if not exists idx_incidente_evento_atp_creado_en");
    expect(sqlEjecutado).toContain("create index if not exists idx_mision_estado_creado_en");
  });

  it("down() debe eliminar los 3 índices con DROP INDEX IF EXISTS", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql().toLowerCase();
    expect(sqlEjecutado).toContain("drop index if exists idx_mision_estado_creado_en");
    expect(sqlEjecutado).toContain("drop index if exists idx_incidente_evento_atp_creado_en");
    expect(sqlEjecutado).toContain("drop index if exists idx_incidente_delegacion_estado_creado_en");
  });
});
