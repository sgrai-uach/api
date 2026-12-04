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
import { up, down } from "../077_evento_atp_baja_logica";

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
      createIntrospector: (instancia: Kysely<any>) =>
        new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, sql: () => driver.queries.map((q) => q.sql).join("\n") };
}

describe("Migración 077 - Baja lógica de Eventos ATP (H63)", () => {
  it("agrega columnas de baja lógica, índice y permiso eventos_atp:eliminar", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();

    expect(sqlEjecutado).toContain("ALTER TABLE evento_atp");
    expect(sqlEjecutado).toContain(
      "ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true"
    );
    expect(sqlEjecutado).toContain(
      "ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ DEFAULT NULL"
    );
    expect(sqlEjecutado).toContain(
      "ADD COLUMN IF NOT EXISTS eliminado_por_id UUID REFERENCES usuario(id) ON DELETE SET NULL"
    );
    expect(sqlEjecutado).toContain("idx_evento_atp_eliminado_en");
    expect(sqlEjecutado).toContain("eventos_atp:eliminar");
    expect(sqlEjecutado).toContain("INSERT INTO rol_permiso");
    expect(sqlEjecutado).toContain("20000000-0000-4000-8000-000000000001");
  });

  it("down elimina asignaciones, permiso, índice y columnas", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();

    expect(sqlEjecutado).toContain("DELETE FROM rol_permiso");
    expect(sqlEjecutado).toContain("DELETE FROM permiso");
    expect(sqlEjecutado).toContain("eventos_atp:eliminar");
    expect(sqlEjecutado).toContain("DROP INDEX IF EXISTS idx_evento_atp_eliminado_en");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS eliminado_por_id");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS eliminado_en");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS activo");
  });
});
