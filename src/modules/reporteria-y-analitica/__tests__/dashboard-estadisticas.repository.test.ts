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
      if (compiledQuery.sql.includes("misiones_totales")) {
        return { rows: [{ misiones_totales: 0, misiones_completadas: 0 } as unknown as R] };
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

import { obtenerDatosDashboardEstadisticasRepo } from "../dashboard-estadisticas.repository";

describe("dashboard-estadisticas.repository (paridad H51)", () => {
  beforeEach(() => {
    compiledQueries.length = 0;
  });

  it("usa ::timestamp AT TIME ZONE 'America/Santiago', COALESCE para delegacionId en misiones, folio en ILIKE y estado directo", async () => {
    await obtenerDatosDashboardEstadisticasRepo({
      fechaDesde: "2026-10-01",
      fechaHasta: "2026-10-31",
      delegacionId: "30000000-0000-4000-8000-000000000001",
      estado: "EN_ATENCION",
      busqueda: "FOL-100",
    });

    const sqls = compiledQueries.map((q) => q.sql);
    const queryIncidente = sqls.find((s) => s.includes('"incidente"."folio" ilike'));
    expect(queryIncidente).toBeDefined();
    expect(queryIncidente).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(queryIncidente).not.toContain("::date AT TIME ZONE 'America/Santiago'");
    expect(queryIncidente).toContain('"incidente"."estado" = $');
    expect(queryIncidente).not.toContain("UPPER(incidente.estado)");

    const queryMision = sqls.find((s) => s.includes("misiones_totales"));
    expect(queryMision).toBeDefined();
    expect(queryMision).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(queryMision).not.toContain("::date AT TIME ZONE 'America/Santiago'");
    expect(queryMision).toContain(
      "COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id) ="
    );
    expect(queryMision).toContain('"incidente"."estado" = $');
    expect(queryMision).toContain('"incidente"."folio" ilike');
    expect(queryMision).toContain('"incidente"."tipo_afectacion" ilike');
    expect(queryMision).toContain('"incidente"."descripcion" ilike');
    expect(queryMision).toContain('"incidente"."direccion_texto" ilike');
    expect(queryMision).toContain('"cuadrilla"."nombre" ilike');
    expect(queryMision).toContain('"patrulla_verificadora"."nombre" ilike');
    expect(queryMision).toContain('"evento_prevencion"."nombre" ilike');
    expect(queryMision).toContain('"recuperacion"."nombre" ilike');

    const queryTipologia = sqls.find((s) => s.includes('as "tipologia"'));
    expect(queryTipologia).toBeDefined();
    expect(queryTipologia).toContain("MAX(tipo_incidente.id::text)::uuid");
    expect(queryTipologia).not.toContain('group by to_char(incidente.creado_en AT TIME ZONE \'America/Santiago\', \'YYYY-MM\'), "tipo_incidente"."id"');

    const queryTiempos = compiledQueries.find((q) => q.sql.includes("tiempo_respuesta_min"));
    expect(queryTiempos).toBeDefined();
    expect(queryTiempos?.sql).toContain('"mision"."estado" not in');
    expect(queryTiempos?.parameters).toContain("CANCELADA");
    expect(queryTiempos?.parameters).toContain("RECHAZADA");
  });
});
