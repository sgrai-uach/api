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
import type { Database } from "@/lib/db/types";
import { listarMisionesPaginadoRepo } from "../mision-listado.repository";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    if (compiledQuery.sql.includes("count(mision.id)::int")) {
      return { rows: [{ total: 7 }] };
    }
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
  const db = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (instancia: Kysely<any>) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, queries: driver.queries };
}

describe("Repositorio listarMisionesPaginadoRepo - Historial H24", () => {
  it("debe filtrar por rango de fecha de cierre en America/Santiago y ordenar por fechaCierre NULLS LAST", async () => {
    const { db, queries } = crearDbDePruebas();

    const resultado = await listarMisionesPaginadoRepo(
      {
        page: 3,
        limit: 10,
        estado: "COMPLETADA",
        fechaDesde: "2026-11-01",
        fechaHasta: "2026-11-30",
        ordenarPor: "fechaCierre",
        orden: "desc",
      },
      db
    );

    expect(resultado.total).toBe(7);
    expect(queries).toHaveLength(2);

    const consultaFilas = queries[1];
    expect(consultaFilas.sql).toContain('"mision"."estado" =');
    expect(consultaFilas.sql).toContain('"mision"."fecha_cierre" >=');
    expect(consultaFilas.sql).toContain('"mision"."fecha_cierre" <');
    expect(consultaFilas.sql).toContain("AT TIME ZONE 'America/Santiago'");
    expect(consultaFilas.sql).toContain("mision.fecha_cierre desc NULLS LAST");
    expect(consultaFilas.sql).toContain("limit");
    expect(consultaFilas.sql).toContain("offset");

    expect(consultaFilas.parameters).toContain("COMPLETADA");
    expect(consultaFilas.parameters).toContain("2026-11-01");
    expect(consultaFilas.parameters).toContain("2026-11-30");
    expect(consultaFilas.parameters).toContain(10);
    expect(consultaFilas.parameters).toContain(20); // offset = (3 - 1) * 10
  });

  it("debe proyectar el evaluador del último reporte de terreno de la misión", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarMisionesPaginadoRepo(
      { page: 1, limit: 20, ordenarPor: "creadoEn", orden: "desc" },
      db
    );

    const consultaFilas = queries[1];
    expect(consultaFilas.sql).toContain("rt_eval.mision_id = mision.id");
    expect(consultaFilas.sql).toContain("ORDER BY rt_eval.creado_en DESC, rt_eval.id DESC");
    expect(consultaFilas.sql).toContain("INNER JOIN usuario u_eval");
    expect(consultaFilas.sql).toContain('as "evaluador_nombre"');
    expect(consultaFilas.sql).toContain('as "evaluador_id"');
  });
});
