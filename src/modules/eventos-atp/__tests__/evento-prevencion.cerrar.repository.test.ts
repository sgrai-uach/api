/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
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

const { mockState, crearDbMock } = vi.hoisted(() => {
  const state = {
    queries: [] as CompiledQuery[],
    responses: [] as any[][],
  };

  class MockConnection implements DatabaseConnection {
    async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
      state.queries.push(compiledQuery);
      const rows = state.responses.shift() ?? [];
      return { rows };
    }
    async *streamQuery(): AsyncIterableIterator<never> {}
  }

  class MockDriver implements Driver {
    async init(): Promise<void> {}
    async acquireConnection(): Promise<DatabaseConnection> {
      return new MockConnection();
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

  return {
    mockState: state,
    crearDbMock: () =>
      new Kysely<Database>({
        dialect: {
          createAdapter: () => new PostgresAdapter(),
          createDriver: () => new MockDriver(),
          createIntrospector: (inst: Kysely<any>) => new PostgresIntrospector(inst),
          createQueryCompiler: () => new PostgresQueryCompiler(),
        },
      }),
  };
});

vi.mock("@/lib/db", () => ({
  db: crearDbMock(),
}));

import * as repo from "../evento-prevencion.repository";

describe("Repositorio EventoPrevencion - cierre de evento preventivo (H78)", () => {
  let trx: repo.Trx;

  beforeEach(() => {
    mockState.queries = [];
    mockState.responses = [];
    trx = crearDbMock() as unknown as repo.Trx;
  });

  it("debe bloquear recursos activos en orden determinista con FOR UPDATE", async () => {
    await repo.obtenerRecursosParaBloqueo(trx, ["rec-b", "rec-a"]);

    expect(mockState.queries).toHaveLength(1);
    const sql = mockState.queries[0].sql.toLowerCase();
    expect(sql).toContain("from \"recurso\"");
    expect(sql).toContain("eliminado_en\" is null");
    expect(sql).toContain("order by \"id\" asc");
    expect(sql).toContain("for update");
  });

  it("debe bloquear patrulla con FOR UPDATE para evitar carreras en el cierre", async () => {
    mockState.responses.push([
      {
        id: "pat-1",
        nombre: "Patrulla Alfa",
        estado: "EN_PREVENCION",
        delegacion_id: null,
        usuario_lider_id: null,
      },
    ]);

    const res = await repo.buscarPatrullaParaBloqueo(trx, "pat-1");

    expect(res?.id).toBe("pat-1");
    const sql = mockState.queries[0].sql.toLowerCase();
    expect(sql).toContain("from \"patrulla_verificadora\"");
    expect(sql).toContain("for update");
  });

  it("debe liberar personal solo desde estado en_mision y sin tocar personal.disponible_terreno", async () => {
    await repo.actualizarEstadoPersonalLider(trx, "usr-1", "disponible");

    expect(mockState.queries).toHaveLength(1);
    const query = mockState.queries[0];
    expect(query.sql.toLowerCase()).toContain("update \"usuario\"");
    expect(query.sql.toLowerCase()).not.toContain("update \"personal\"");
    expect(query.parameters).toContain("en_mision");
    expect(query.parameters).toContain("disponible");
  });

  it("debe marcar personal en_mision sin modificar personal.disponible_terreno", async () => {
    await repo.actualizarEstadoPersonalLider(trx, "usr-1", "en_mision");

    expect(mockState.queries).toHaveLength(1);
    const query = mockState.queries[0];
    expect(query.sql.toLowerCase()).toContain("update \"usuario\"");
    expect(query.sql.toLowerCase()).not.toContain("update \"personal\"");
    expect(query.parameters).toContain("disponible");
    expect(query.parameters).toContain("en_mision");
  });

  it("debe restituir activo individual a DISPONIBLE aunque cantidad_minima sea 1", async () => {
    mockState.responses.push(
      [
        {
          id: "rec-ind",
          nombre: "Camioneta Municipal",
          es_individual: true,
          estado: "ASIGNADO",
          cantidad_inventario: 1,
          cantidad_en_uso: 1,
          cantidad_minima: 1,
        },
      ],
      [
        {
          id: "rec-ind",
          nombre: "Camioneta Municipal",
          es_individual: true,
          estado: "DISPONIBLE",
          cantidad_inventario: 1,
          cantidad_en_uso: 0,
          cantidad_minima: 1,
        },
      ]
    );

    const res = await repo.liberarRecursoIndividualPrevencion(trx, "rec-ind", 1);

    expect(res?.estado).toBe("DISPONIBLE");
    expect(mockState.queries).toHaveLength(2);
    const updateQuery = mockState.queries[1];
    expect(updateQuery.sql.toLowerCase()).toContain("update \"recurso\"");
    expect(updateQuery.sql.toLowerCase()).toContain("eliminado_en\" is null");
    expect(updateQuery.parameters).toContain("DISPONIBLE");
    expect(updateQuery.parameters).toContain(0);
  });

  it("no debe mutar un recurso individual con baja lógica (eliminado_en no nulo)", async () => {
    mockState.responses.push([]);

    const res = await repo.liberarRecursoIndividualPrevencion(trx, "rec-deleted", 1);

    expect(res).toBeUndefined();
    expect(mockState.queries).toHaveLength(1);
    const sql = mockState.queries[0].sql.toLowerCase();
    expect(sql).toContain("eliminado_en\" is null");
  });

  it("debe filtrar recursos eliminados lógicamente al liberar reserva a granel", async () => {
    mockState.responses.push(
      [
        {
          id: "rec-granel",
          nombre: "Sacos de Arena",
          es_individual: false,
          estado: "DISPONIBLE",
          cantidad_inventario: 50,
          cantidad_en_uso: 10,
          cantidad_minima: 5,
        },
      ],
      [
        {
          id: "rec-granel",
          nombre: "Sacos de Arena",
          es_individual: false,
          estado: "DISPONIBLE",
          cantidad_inventario: 43,
          cantidad_en_uso: 0,
          cantidad_minima: 5,
        },
      ]
    );

    const res = await repo.liberarReservaGranelPrevencion(trx, "rec-granel", 10, 7);

    expect(res?.cantidad_inventario).toBe(43);
    expect(mockState.queries).toHaveLength(2);
    const selectSql = mockState.queries[0].sql.toLowerCase();
    const updateSql = mockState.queries[1].sql.toLowerCase();
    expect(selectSql).toContain("eliminado_en\" is null");
    expect(updateSql).toContain("eliminado_en\" is null");
  });

  it("BUG-H78-API-06: debe obtener misión y patrulla cerrada sin filtrar por estados activos", async () => {
    mockState.responses.push([
      {
        m_id: "mis-1",
        m_codigo: "MIS-2026-9106",
        m_titulo: "ReTest CURL HU-30 HU-36 HU-78",
        m_estado: "COMPLETADA",
        m_tipo_mision: "PREVENCION",
        pv_id: "pat-1",
        pv_nombre: "Patrulla Rápida H21-01",
        pv_estado: "DISPONIBLE",
      },
    ]);

    const res = await repo.obtenerMisionYPatrullaDeEventoPrevencionParaCierre(trx, "ev-1");

    expect(res).toMatchObject({
      m_id: "mis-1",
      m_estado: "COMPLETADA",
      pv_id: "pat-1",
      pv_estado: "DISPONIBLE",
    });
    expect(mockState.queries).toHaveLength(1);
    const sql = mockState.queries[0].sql.toLowerCase();
    expect(sql).toContain('left join "patrulla_verificadora"');
    expect(sql).toContain('"m"."evento_prevencion_id" =');
    expect(sql).not.toContain('"m"."estado" in');
    expect(sql).toContain('order by "m"."creado_en" desc, "m"."id" desc');
  });

  it("debe cerrar el evento solo si está EN_EJECUCION y registrar auditoría", async () => {
    const fechaCierre = new Date("2026-12-18T01:00:00.000Z");
    mockState.responses.push([
      {
        id: "ev-1",
        estado: "COMPLETADA",
        observaciones_cierre: "Mitigación concluida.",
        cerrado_por_id: "usr-1",
        fecha_cierre: fechaCierre,
      },
    ]);

    const res = await repo.cerrarEventoPrevencion(trx, "ev-1", {
      observacionesCierre: "Mitigación concluida.",
      cerradoPorId: "usr-1",
      fechaCierre,
    });

    expect(res.estado).toBe("COMPLETADA");
    const query = mockState.queries[0];
    expect(query.sql.toLowerCase()).toContain("update \"evento_prevencion\"");
    expect(query.parameters).toContain("COMPLETADA");
    expect(query.parameters).toContain("EN_EJECUCION");
    expect(query.parameters).toContain("Mitigación concluida.");
    expect(query.parameters).toContain("usr-1");
  });
});
