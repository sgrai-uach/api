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
import { up, down } from "../095_supervisor_permisos_estadisticas";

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

describe("Migración 095 - Permiso dashboard:estadisticas:leer para Supervisor e índices (H45)", () => {
  it("up() debe asegurar dashboard:estadisticas:leer y asignarlo al rol SUPERVISOR de forma idempotente", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("dashboard:estadisticas:leer");
    expect(sqlEjecutado).toContain("supervisor");
    expect(sqlEjecutado).toContain("rol_permiso");
    expect(sqlEjecutado).toContain("on conflict");
  });

  it("up() debe crear los 3 índices analíticos sobre recurso, incidente y mision", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("idx_recurso_activos_delegacion_estado");
    expect(sqlEjecutado).toContain("idx_incidente_creado_en_delegacion_estado");
    expect(sqlEjecutado).toContain("idx_mision_incidente_estado_fechas");
  });

  it("down() debe eliminar únicamente los 3 índices sin borrar permiso ni rol_permiso", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("drop index if exists idx_mision_incidente_estado_fechas");
    expect(sqlEjecutado).toContain("drop index if exists idx_incidente_creado_en_delegacion_estado");
    expect(sqlEjecutado).toContain("drop index if exists idx_recurso_activos_delegacion_estado");
    expect(sqlEjecutado).not.toContain("delete from permiso");
    expect(sqlEjecutado).not.toContain("delete from rol_permiso");
  });
});
