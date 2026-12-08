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
      if (compiledQuery.sql.includes("count(incidente.id)")) {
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

import { listarIncidentesPaginadosRepo } from "../incidente-kanban.repository";

describe("incidente-kanban.repository (BUG-H51-API-02, 05 y 06)", () => {
  beforeEach(() => {
    compiledQueries.length = 0;
  });

  it("BUG-H51-API-02: fechaDesde, fecha y soloHoy usan ::timestamp AT TIME ZONE 'America/Santiago'", async () => {
    await listarIncidentesPaginadosRepo({
      page: 1,
      limit: 20,
      fechaDesde: "2026-11-11",
      fechaHasta: "2026-11-11",
    });

    const queryRango = compiledQueries[1];
    expect(queryRango.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(queryRango.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");

    compiledQueries.length = 0;
    await listarIncidentesPaginadosRepo({
      page: 1,
      limit: 20,
      fecha: "2026-11-11",
    });

    const queryFecha = compiledQueries[1];
    expect(queryFecha.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(queryFecha.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");

    compiledQueries.length = 0;
    await listarIncidentesPaginadosRepo({
      page: 1,
      limit: 20,
      soloHoy: true,
    });

    const queryHoy = compiledQueries[1];
    expect(queryHoy.sql).toContain(
      "(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date::timestamp AT TIME ZONE 'America/Santiago'"
    );
    expect(queryHoy.sql).not.toContain("CURRENT_DATE AT TIME ZONE");
  });

  it("BUG-H51-API-05: busqueda incluye incidente.folio e incidente.tipo_afectacion en ILIKE", async () => {
    await listarIncidentesPaginadosRepo({
      page: 1,
      limit: 20,
      busqueda: "FOL-H41-0001",
    });

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain('"incidente"."folio" ilike');
    expect(selectQuery.sql).toContain('"incidente"."tipo_afectacion" ilike');
    expect(selectQuery.parameters).toContain("%FOL-H41-0001%");
  });

  it("BUG-H51-API-06: filtro estado compara directamente incidente.estado sin upper() para aprovechar índice 094", async () => {
    await listarIncidentesPaginadosRepo({
      page: 1,
      limit: 20,
      estado: "EN_ATENCION",
    });

    const selectQuery = compiledQueries[1];
    expect(selectQuery.sql).toContain('"incidente"."estado" = $1');
    expect(selectQuery.sql).not.toContain("upper(incidente.estado) = $");
    expect(selectQuery.parameters).toContain("EN_ATENCION");
  });
});
