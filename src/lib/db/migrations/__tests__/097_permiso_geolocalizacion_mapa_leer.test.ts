import { describe, it, expect } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
  type QueryResult,
} from "kysely";
import { up, down } from "../097_permiso_geolocalizacion_mapa_leer";
import { PERMISO_VER_MAPA } from "@/modules/seguridad/permisos.constants";

function crearDbDePruebas() {
  const queries: CompiledQuery[] = [];

  class CapturingDriver extends DummyDriver {
    override async acquireConnection(): Promise<DatabaseConnection> {
      const conn = await super.acquireConnection();
      return {
        executeQuery: async <R>(compiledQuery: CompiledQuery): Promise<QueryResult<R>> => {
          queries.push(compiledQuery);
          return conn.executeQuery<R>(compiledQuery);
        },
        streamQuery: conn.streamQuery.bind(conn),
      };
    }
  }

  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new CapturingDriver(),
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, sql: () => queries.map((q) => q.sql).join("\n") };
}

describe("Migración 097 - Permiso RBAC geolocalizacion:mapa:leer (HU-49)", () => {
  it("debe registrar el permiso geolocalizacion:mapa:leer y asignarlo a ADMIN, ENCARGADO y SUPERVISOR", async () => {
    expect(PERMISO_VER_MAPA).toBe("geolocalizacion:mapa:leer");
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("geolocalizacion:mapa:leer");
    expect(sqlEjecutado).toContain("20000000-0000-4000-8000-000000000001");
    expect(sqlEjecutado).toContain("20000000-0000-4000-8000-000000000003");
    expect(sqlEjecutado).toContain("20000000-0000-4000-8000-000000000010");
    expect(sqlEjecutado).toContain("ON CONFLICT DO NOTHING");
  });

  it("debe revertir rol_permiso y permiso geolocalizacion:mapa:leer en down()", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("DELETE FROM rol_permiso");
    expect(sqlEjecutado).toContain("DELETE FROM permiso");
    expect(sqlEjecutado).toContain("geolocalizacion:mapa:leer");
  });
});
