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
import { up, down } from "../081_evento_prevencion_edicion_auditoria";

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

describe("Migración 081_evento_prevencion_edicion_auditoria", () => {
  it("up() agrega columnas fecha_estimada_fin y actualizado_por_id e índice de auditoría en evento_prevencion", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const generado = sql();
    expect(generado).toContain("ALTER TABLE evento_prevencion");
    expect(generado).toContain("ADD COLUMN IF NOT EXISTS fecha_estimada_fin TIMESTAMPTZ DEFAULT NULL");
    expect(generado).toContain(
      "ADD COLUMN IF NOT EXISTS actualizado_por_id UUID REFERENCES usuario(id) ON DELETE SET NULL"
    );
    expect(generado).toContain("idx_evento_prevencion_actualizado_por");
    expect(generado).toContain('on "evento_prevencion"');
    expect(generado).toContain('("actualizado_por_id")');
  });

  it("down() elimina el índice y las columnas de auditoría de evento_prevencion", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const generado = sql();
    expect(generado).toContain('drop index if exists "idx_evento_prevencion_actualizado_por"');
    expect(generado).toContain("ALTER TABLE evento_prevencion");
    expect(generado).toContain("DROP COLUMN IF EXISTS actualizado_por_id");
    expect(generado).toContain("DROP COLUMN IF EXISTS fecha_estimada_fin");
  });
});
