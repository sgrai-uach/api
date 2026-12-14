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

describe("mision-listado.repository (BUG-H48-API-02 y BUG-H48-API-05)", () => {
  beforeEach(() => {
    compiledQueries.length = 0;
  });

  it("BUG-H48-API-02: filtra delegacionId sobre delegacion.id efectivo sin OR de 6 columnas", async () => {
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

  it("BUG-H48-API-05: ordenarPor=prioridad aplica jerarquía operativa CRITICA > ALTA > MEDIA > BAJA", async () => {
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

    const selectAsc = compiledQueries[1];
    expect(selectAsc.sql).toMatch(/END\s+asc/i);
  });

  it("BUG-H51-API-02: fechaDesde usa ::timestamp AT TIME ZONE 'America/Santiago' (sin desfase de ::date)", async () => {
    await listarMisionesPaginadoRepo({
      page: 1,
      limit: 20,
      fechaDesde: "2026-10-05",
      fechaHasta: "2026-10-05",
      ordenarPor: "creadoEn",
      orden: "desc",
    });

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(selectQuery.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");
    expect(selectQuery.parameters).toContain("2026-10-05");
  });
});
