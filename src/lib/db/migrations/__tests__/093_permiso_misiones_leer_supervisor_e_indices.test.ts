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
import { up, down } from "../093_permiso_misiones_leer_supervisor_e_indices";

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

describe("Migración 093 - Permiso misiones:leer para Supervisor e índices (H48)", () => {
  it("up() debe asegurar misiones:leer y asignarlo al rol SUPERVISOR de forma idempotente", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("misiones:leer");
    expect(sqlEjecutado).toContain("supervisor");
    expect(sqlEjecutado).toContain("rol_permiso");
    expect(sqlEjecutado).toContain("on conflict");
  });

  it("up() debe crear los 5 índices de optimización para el listado de misiones", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("idx_mision_estado_tipo_creado_en");
    expect(sqlEjecutado).toContain("idx_mision_tipo_creado_en");
    expect(sqlEjecutado).toContain("idx_mision_creado_en_desc");
    expect(sqlEjecutado).toContain("idx_mision_evento_prevencion_id");
    expect(sqlEjecutado).toContain("idx_mision_recuperacion_id");
  });

  it("down() debe eliminar únicamente los 5 índices sin borrar permiso ni rol_permiso", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("drop index if exists idx_mision_recuperacion_id");
    expect(sqlEjecutado).toContain("drop index if exists idx_mision_evento_prevencion_id");
    expect(sqlEjecutado).toContain("drop index if exists idx_mision_creado_en_desc");
    expect(sqlEjecutado).toContain("drop index if exists idx_mision_tipo_creado_en");
    expect(sqlEjecutado).toContain("drop index if exists idx_mision_estado_tipo_creado_en");
    expect(sqlEjecutado).not.toContain("delete from permiso");
    expect(sqlEjecutado).not.toContain("delete from rol_permiso");
  });
});
