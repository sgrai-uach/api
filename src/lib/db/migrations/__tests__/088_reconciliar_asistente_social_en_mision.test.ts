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
import { up, down } from "../088_reconciliar_asistente_social_en_mision";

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

describe("Migración 088 - Reconciliación de disponibilidad de asistentes sociales (H31)", () => {
  it("debe marcar en_mision a los asistentes disponibles con casos activos", async () => {
    const { db, sql } = createDb();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("UPDATE usuario u");
    expect(sqlEjecutado).toContain("SET estado_operativo = 'en_mision'");
    expect(sqlEjecutado).toContain("r.codigo = 'ASISTENTE_SOCIAL'");
    expect(sqlEjecutado).toContain("u.estado_operativo = 'disponible'");
    expect(sqlEjecutado).toContain("eas.estado IN ('ASIGNADO', 'EN_EVALUACION_FIBE')");
    expect(sqlEjecutado).toContain("eas.eliminado_en IS NULL");
  });

  it("down no debe reintroducir el estado inconsistente", async () => {
    const { sql } = createDb();

    await down();

    expect(sql()).toBe("");
  });
});

function createDb() {
  return crearDbDePruebas();
}
