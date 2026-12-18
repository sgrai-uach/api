import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
  type QueryResult,
} from "kysely";
import type { Database } from "@/lib/db/types";

const { compiledQueries } = vi.hoisted(() => ({
  compiledQueries: [] as Array<{ sql: string; parameters: readonly unknown[] }>,
}));

vi.mock("@/lib/db", () => {
  const connection: DatabaseConnection = {
    executeQuery: async <R>(compiledQuery: CompiledQuery<unknown>): Promise<QueryResult<R>> => {
      compiledQueries.push({ sql: compiledQuery.sql, parameters: compiledQuery.parameters });
      if (compiledQuery.sql.includes("count(")) {
        return { rows: [{ total: 0 } as unknown as R] };
      }
      return { rows: [] };
    },
    streamQuery: async function* <R>(): AsyncIterableIterator<QueryResult<R>> {},
  };

  const dbTest = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => ({
        init: async () => {},
        acquireConnection: async () => connection,
        beginTransaction: async () => {},
        commitTransaction: async () => {},
        rollbackTransaction: async () => {},
        releaseConnection: async () => {},
        destroy: async () => {},
      }),
      createIntrospector: (db) => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db: dbTest };
});

import { listarMisionesPaginadoRepo } from "../mision-listado.repository";

describe("mision-listado.repository (H24 / H48 / H51)", () => {
  beforeEach(() => {
    compiledQueries.length = 0;
  });

  it("filtra delegacionId sobre delegacion.id efectivo sin OR de 6 columnas", async () => {
    const delegacionId = "30000000-0000-4000-8000-000000000001";
    await listarMisionesPaginadoRepo({
      page: 1,
      limit: 20,
      delegacionId,
      ordenarPor: "creadoEn",
      orden: "desc",
    });

    expect(compiledQueries.length).toBeGreaterThanOrEqual(2);
    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain('"delegacion"."id" = $1');
    expect(selectQuery.sql).not.toContain('"incidente"."delegacion_id" =');
    expect(selectQuery.parameters).toContain(delegacionId);
  });

  it("ordenarPor=prioridad aplica jerarquía operativa CRITICA > ALTA > MEDIA > BAJA", async () => {
    await listarMisionesPaginadoRepo({
      page: 1,
      limit: 10,
      ordenarPor: "prioridad",
      orden: "desc",
    });

    const selectDesc = compiledQueries[1];
    expect(selectDesc.sql).toContain("CASE mision.prioridad");
    expect(selectDesc.sql).toContain("WHEN 'CRITICA' THEN 4");
    expect(selectDesc.sql).toContain("WHEN 'ALTA' THEN 3");
    expect(selectDesc.sql).toContain("WHEN 'MEDIA' THEN 2");
    expect(selectDesc.sql).toContain("WHEN 'BAJA' THEN 1");
    expect(selectDesc.sql).toMatch(/END\s+desc/i);

    compiledQueries.length = 0;
    await listarMisionesPaginadoRepo({
      page: 1,
      limit: 10,
      ordenarPor: "prioridad",
      orden: "asc",
    });

    expect(compiledQueries[1].sql).toMatch(/END\s+asc/i);
  });

  it("H24: filtra por fecha_cierre con ::timestamp en America/Santiago y orden determinista NULLS LAST", async () => {
    await listarMisionesPaginadoRepo({
      page: 3,
      limit: 10,
      estado: "COMPLETADA",
      fechaDesde: "2026-11-01",
      fechaHasta: "2026-11-30",
      ordenarPor: "fechaCierre",
      orden: "desc",
    });

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain('"mision"."fecha_cierre" >=');
    expect(selectQuery.sql).toContain('"mision"."fecha_cierre" <');
    expect(selectQuery.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(selectQuery.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");
    expect(selectQuery.sql).toContain("mision.fecha_cierre desc NULLS LAST");
    expect(selectQuery.sql).toMatch(
      /"mision"\."creado_en" desc, "mision"\."id" desc/i
    );
    expect(selectQuery.parameters).toEqual(expect.arrayContaining(["COMPLETADA", "2026-11-01", "2026-11-30", 10, 20]));
  });

  it("listados activos: fechaDesde/fechaHasta usan creado_en y no fecha_cierre", async () => {
    await listarMisionesPaginadoRepo({
      page: 1,
      limit: 20,
      estado: "EN_CURSO",
      fechaDesde: "2026-12-01",
      fechaHasta: "2026-12-31",
      ordenarPor: "creadoEn",
      orden: "desc",
    });

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain('"mision"."creado_en" >=');
    expect(selectQuery.sql).toContain('"mision"."creado_en" <');
    expect(selectQuery.sql).not.toContain('"mision"."fecha_cierre" >=');
  });

  it("proyecta evaluador por mayor version_reporte y desempata por creado_en e id", async () => {
    await listarMisionesPaginadoRepo({
      page: 1,
      limit: 20,
      ordenarPor: "creadoEn",
      orden: "desc",
    });

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain("INNER JOIN usuario u_eval");
    expect(selectQuery.sql).toContain(
      "ORDER BY rt_eval.version_reporte DESC NULLS LAST, rt_eval.creado_en DESC, rt_eval.id DESC"
    );
    expect(selectQuery.sql).toContain('as "evaluador_nombre"');
    expect(selectQuery.sql).toContain('as "evaluador_id"');
  });

  it("excluirCompletada añade condición de estado distinto de COMPLETADA", async () => {
    await listarMisionesPaginadoRepo(
      {
        page: 1,
        limit: 20,
        patrullaId: "f1000000-0000-4000-8000-000000000001",
        ordenarPor: "creadoEn",
        orden: "desc",
      },
      undefined,
      { excluirCompletada: true }
    );

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain('"mision"."estado" !=');
    expect(selectQuery.parameters).toContain("COMPLETADA");
  });
});
