import { describe, it, expect } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
} from "kysely";
import {
  persistirUltimaPosicionUnidadRepo,
  listarUnidadesEnTerrenoMapaRepo,
} from "../telemetria.repository";
import type { Database } from "@/lib/db";

function crearDbCaptura() {
  const queries: CompiledQuery[] = [];
  class TestDriver extends DummyDriver {
    override async acquireConnection(): Promise<DatabaseConnection> {
      const conn = await super.acquireConnection();
      const orig = conn.executeQuery.bind(conn);
      conn.executeQuery = (q) => {
        queries.push(q);
        return orig(q);
      };
      return conn;
    }
  }
  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new TestDriver(),
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, queries };
}

describe("Telemetria Repository - persistirUltimaPosicionUnidadRepo (HU-49)", () => {
  it("debe actualizar patrulla_verificadora con ST_MakePoint y monotonicidad temporal", async () => {
    const { db, queries } = crearDbCaptura();

    await persistirUltimaPosicionUnidadRepo(
      {
        tipoUnidad: "PATRULLA",
        unidadId: "f1000000-0000-4000-8000-000000000001",
        lat: -39.81422,
        lng: -73.24589,
        timestamp: "2026-12-01T15:00:00.000Z",
      },
      db
    );

    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain('UPDATE "patrulla_verificadora"');
    expect(queries[0].sql).toContain("ST_SetSRID(ST_MakePoint(");
    expect(queries[0].sql).toContain("ultima_actualizacion_ubicacion <=");
    expect(queries[0].sql).toContain("eliminado_en IS NULL");
  });

  it("debe actualizar cuadrilla con ST_MakePoint y monotonicidad temporal", async () => {
    const { db, queries } = crearDbCaptura();

    await persistirUltimaPosicionUnidadRepo(
      {
        tipoUnidad: "CUADRILLA",
        unidadId: "c1000000-0000-4000-8000-000000000001",
        lat: -39.825,
        lng: -73.238,
        timestamp: "2026-12-01T15:05:00.000Z",
      },
      db
    );

    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain('UPDATE "cuadrilla"');
    expect(queries[0].sql).toContain("ST_SetSRID(ST_MakePoint(");
    expect(queries[0].sql).toContain("ultima_actualizacion_ubicacion <=");
  });

  it("listarUnidadesEnTerrenoMapaRepo debe consultar patrulla_verificadora y cuadrilla excluyendo DISPONIBLE y NO_DISPONIBLE", async () => {
    const { db, queries } = crearDbCaptura();

    await listarUnidadesEnTerrenoMapaRepo(
      { delegacionId: "30000000-0000-4000-8000-000000000001" },
      db as unknown as Kysely<Database>
    );

    expect(queries).toHaveLength(2);
    const sqlAll = queries.map((q) => q.sql).join("\n");
    expect(sqlAll).toContain("FROM \"patrulla_verificadora\" u");
    expect(sqlAll).toContain("FROM \"cuadrilla\" u");
    expect(sqlAll).toContain("u.estado NOT IN");
    expect(sqlAll).toContain("LEFT JOIN LATERAL");
  });
});
