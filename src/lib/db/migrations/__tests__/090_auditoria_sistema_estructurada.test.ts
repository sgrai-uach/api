/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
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
import { down, up } from "../090_auditoria_sistema_estructurada";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    return { rows: [] };
  }

  async *streamQuery(): AsyncIterableIterator<never> {
    // Sin filas en pruebas unitarias de migración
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

describe("Migración 090 - Auditoría estructurada, permiso sistema:auditoria:leer y dashboard para Administrador", () => {
  it("up() agrega columnas estructuradas, backfill, índices y asigna sistema:auditoria:leer + dashboard:estadisticas:leer a ADMIN", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("alter table auditoria_seguridad");
    expect(sqlEjecutado).toContain("add column if not exists modulo");
    expect(sqlEjecutado).toContain("add column if not exists accion");
    expect(sqlEjecutado).toContain("add column if not exists entidad_tipo");
    expect(sqlEjecutado).toContain("add column if not exists entidad_id");
    expect(sqlEjecutado).toContain("add column if not exists entidad_nombre");
    expect(sqlEjecutado).toContain("add column if not exists resumen");
    expect(sqlEjecutado).toContain("update auditoria_seguridad");
    expect(sqlEjecutado).toContain("idx_auditoria_seguridad_creado_en_desc");
    expect(sqlEjecutado).toContain("idx_auditoria_seguridad_modulo_creado_en");
    expect(sqlEjecutado).toContain("idx_auditoria_seguridad_severidad_creado_en");
    expect(sqlEjecutado).toContain("idx_auditoria_seguridad_accion_creado_en");
    expect(sqlEjecutado).toContain("idx_auditoria_seguridad_entidad");
    expect(sqlEjecutado).toContain("sistema:auditoria:leer");
    expect(sqlEjecutado).toContain("dashboard:estadisticas:leer");
    expect(sqlEjecutado).toContain("rol_permiso");
  });

  it("down() revierte índices, columnas y permisos asignados por la migración", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql().toLowerCase();

    expect(sqlEjecutado).toContain("delete from rol_permiso");
    expect(sqlEjecutado).toContain("sistema:auditoria:leer");
    expect(sqlEjecutado).toContain("dashboard:estadisticas:leer");
    expect(sqlEjecutado).toContain("drop index if exists idx_auditoria_seguridad_entidad");
    expect(sqlEjecutado).toContain("drop column if exists modulo");
  });
});
