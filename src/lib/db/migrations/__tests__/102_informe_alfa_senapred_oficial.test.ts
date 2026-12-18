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
import { up, down } from "../102_informe_alfa_senapred_oficial";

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

describe("Migración 102 - Formato oficial Informe ALFA SENAPRED (H46)", () => {
  it("up() debe agregar numero_informe, anio_informe, correlativo_anual y payload_informe y permitir fechas nulas", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("add column if not exists numero_informe");
    expect(sqlEjecutado).toContain("add column if not exists anio_informe");
    expect(sqlEjecutado).toContain("add column if not exists correlativo_anual");
    expect(sqlEjecutado).toContain("add column if not exists payload_informe");
    expect(sqlEjecutado).toContain("alter column fecha_desde drop not null");
    expect(sqlEjecutado).toContain("alter column fecha_hasta drop not null");
    expect(sqlEjecutado).toContain("idx_auditoria_exportacion_reporte_anio_correlativo");
    expect(sqlEjecutado).toContain("idx_auditoria_exportacion_reporte_evento_atp");
  });

  it("down() debe eliminar los índices y columnas agregadas restaurando NOT NULL en fechas de forma segura", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("drop index if exists idx_auditoria_exportacion_reporte_evento_atp");
    expect(sqlEjecutado).toContain("drop index if exists idx_auditoria_exportacion_reporte_anio_correlativo");
    expect(sqlEjecutado).toContain("coalesce(fecha_desde, creado_en::date)");
    expect(sqlEjecutado).toContain("alter column fecha_desde set not null");
    expect(sqlEjecutado).toContain("drop column if exists payload_informe");
    expect(sqlEjecutado).toContain("drop column if exists numero_informe");
  });
});
