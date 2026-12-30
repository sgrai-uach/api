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
import { obtenerContadoresIncidentesDiaRepo } from "../incidente-kpi.repository";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    return {
      rows: [
        {
          total: 2,
          reportado: 1,
          derivado_cuadrante: 0,
          verificando: 1,
          en_atencion: 0,
          no_abordable: 0,
          resuelto: 0,
        },
      ],
    };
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

describe("incidente-kpi.repository", () => {
  it("usa ::timestamp AT TIME ZONE 'America/Santiago' en el límite inferior de la jornada", async () => {
    const { db, queries } = crearDbDePruebas();

    const resultado = await obtenerContadoresIncidentesDiaRepo(
      "2026-12-23",
      undefined,
      db
    );

    expect(queries).toHaveLength(1);
    const consulta = queries[0];
    expect(consulta.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(consulta.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");
    expect(consulta.sql).toContain("::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago'");
    expect(resultado).toEqual({
      total: 2,
      reportado: 1,
      derivado_cuadrante: 0,
      verificando: 1,
      en_atencion: 0,
      no_abordable: 0,
      resuelto: 0,
    });
  });

  it("filtra por cuadrante_id cuando se entrega cuadranteId", async () => {
    const { db, queries } = crearDbDePruebas();
    const cuadranteId = "30000000-0000-4000-8000-000000000001";

    await obtenerContadoresIncidentesDiaRepo("2026-12-23", cuadranteId, db);

    expect(queries).toHaveLength(1);
    const consulta = queries[0];
    expect(consulta.sql).toContain('"incidente"."cuadrante_id" =');
    expect(consulta.parameters).toContain(cuadranteId);
  });
});

