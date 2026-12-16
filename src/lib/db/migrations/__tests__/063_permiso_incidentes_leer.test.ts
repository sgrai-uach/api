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
import { up, down } from "../063_permiso_incidentes_leer";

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
      createIntrospector: (instancia: Kysely<any>) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, sql: () => driver.queries.map((q) => q.sql).join("\n") };
}

describe("Migración 063 - Permiso RBAC incidentes:leer para Supervisor (H47)", () => {
  it("debe registrar el permiso incidentes:leer y asignarlo a ADMIN y SUPERVISOR de forma idempotente", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("incidentes:leer");
    expect(sqlEjecutado).toContain("10000000-0000-4000-8000-000000000063");
    expect(sqlEjecutado).toContain("20000000-0000-4000-8000-000000000001");
    expect(sqlEjecutado).toContain("20000000-0000-4000-8000-000000000010");
    expect(sqlEjecutado).toContain("ON CONFLICT DO NOTHING");
    // No debe asignar automáticamente incidentes:leer a otros roles operativos ni alterar incidentes:kanban
    expect(sqlEjecutado).not.toContain("incidentes:kanban");
  });

  it("debe revertir eliminando únicamente las asignaciones en rol_permiso y el permiso incidentes:leer en down", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("DELETE FROM rol_permiso");
    expect(sqlEjecutado).toContain("WHERE permiso_id IN (SELECT id FROM permiso WHERE codigo = 'incidentes:leer')");
    expect(sqlEjecutado).toContain("DELETE FROM permiso");
    expect(sqlEjecutado).toContain("WHERE codigo = 'incidentes:leer'");
  });
});
