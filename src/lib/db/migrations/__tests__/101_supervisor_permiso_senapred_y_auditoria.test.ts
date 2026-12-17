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
import { up, down } from "../101_supervisor_permiso_senapred_y_auditoria";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    return { rows: [] };
  }

  async *streamQuery(): AsyncIterableIterator<never> {
    // No se emiten filas en pruebas de migración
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
      createIntrospector: (instancia: Kysely<any>) =>
        new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, sql: () => driver.queries.map((q) => q.sql).join("\n") };
}

describe("Migración 101 - Permiso reportes:senapred:exportar y auditoría (H46)", () => {
  it("up() debe asegurar reportes:senapred:exportar y asignarlo a SUPERVISOR y ADMIN de forma idempotente", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("reportes:senapred:exportar");
    expect(sqlEjecutado).toContain("supervisor");
    expect(sqlEjecutado).toContain("admin");
    expect(sqlEjecutado).toContain("rol_permiso");
    expect(sqlEjecutado).toContain("on conflict");
  });

  it("up() debe crear la tabla auditoria_exportacion_reporte y sus 2 índices", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("create table if not exists auditoria_exportacion_reporte");
    expect(sqlEjecutado).toContain("idx_auditoria_exportacion_reporte_creado_en");
    expect(sqlEjecutado).toContain("idx_auditoria_exportacion_reporte_usuario");
  });

  it("down() debe eliminar únicamente los índices y tabla de auditoría sin borrar permiso ni rol_permiso", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("drop index if exists idx_auditoria_exportacion_reporte_usuario");
    expect(sqlEjecutado).toContain("drop index if exists idx_auditoria_exportacion_reporte_creado_en");
    expect(sqlEjecutado).toContain("drop table if exists auditoria_exportacion_reporte");
    expect(sqlEjecutado).not.toContain("delete from permiso");
    expect(sqlEjecutado).not.toContain("delete from rol_permiso");
  });
});
