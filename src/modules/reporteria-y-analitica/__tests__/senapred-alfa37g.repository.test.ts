/* eslint-disable @typescript-eslint/no-explicit-any */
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

const { capturedQueries, mockMisionesRows, mockReportesMisionRows, crearFakeDb } =
  vi.hoisted(() => {
    const capturedQueries: CompiledQuery[] = [];
    const mockMisionesRows: Array<Record<string, unknown>> = [];
    const mockReportesMisionRows: Array<Record<string, unknown>> = [];

    const connection: DatabaseConnection = {
      async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
        capturedQueries.push(compiledQuery);

        if (
          compiledQuery.sql.includes('from "mision"') &&
          compiledQuery.sql.includes('"mision"."cuadrilla_id"')
        ) {
          return { rows: mockMisionesRows };
        }

        if (
          compiledQuery.sql.includes('from "reporte_terreno"') &&
          compiledQuery.sql.includes('"mision_id" in')
        ) {
          return { rows: mockReportesMisionRows };
        }

        if (compiledQuery.sql.includes('from "usuario"')) {
      return {
        rows: [
          {
            id: "00000000-0000-4000-8000-000000000010",
            nombre: "Supervisor Estratégico",
            rut: "12345678-9",
            email: "supervisor@valdivia.cl",
            rol_nombre: "Supervisor Estratégico",
            delegacion_nombre: "Delegación Norte",
          },
        ],
      };
    }

    if (compiledQuery.sql.includes('insert into "auditoria_exportacion_reporte"')) {
          return {
            rows: [
              {
                id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
                creado_en: new Date("2026-10-31T15:00:00Z"),
              },
            ],
          };
        }

        return { rows: [] };
      },
      async *streamQuery(): AsyncIterableIterator<never> {
        // No se emiten filas en pruebas unitarias
      },
    };

    const crearFakeDb = (
      KyselyCtor: typeof Kysely,
      AdapterCtor: typeof PostgresAdapter,
      IntrospectorCtor: typeof PostgresIntrospector,
      CompilerCtor: typeof PostgresQueryCompiler
    ) =>
      new KyselyCtor<Database>({
        dialect: {
          createAdapter: () => new AdapterCtor(),
          createDriver: () => ({
            init: async () => {},
            acquireConnection: async () => connection,
            beginTransaction: async () => {},
            commitTransaction: async () => {},
            rollbackTransaction: async () => {},
            releaseConnection: async () => {},
            destroy: async () => {},
            releaseSavepoint: async () => {},
            rollbackToSavepoint: async () => {},
            savepoint: async () => {},
          }),
          createIntrospector: (instancia: Kysely<any>) =>
            new IntrospectorCtor(instancia),
          createQueryCompiler: () => new CompilerCtor(),
        },
      });

    return {
      capturedQueries,
      mockMisionesRows,
      mockReportesMisionRows,
      crearFakeDb,
    };
  });

vi.mock("@/lib/db", () => ({
  db: crearFakeDb(
    Kysely,
    PostgresAdapter,
    PostgresIntrospector,
    PostgresQueryCompiler
  ),
}));

import {
  obtenerDatosCrudosAlfa37gRepo,
  obtenerPerfilEmisorPorIdRepo,
  registrarAuditoriaExportacionRepo,
} from "../senapred-alfa37g.repository";

describe("senapred-alfa37g.repository — Regresión SQL Kysely (H46)", () => {
  beforeEach(() => {
    capturedQueries.length = 0;
    mockMisionesRows.length = 0;
    mockReportesMisionRows.length = 0;
  });

  it("compila todas las consultas sin doble alias ni LATERAL y agrega horas_hombre/materiales_consumidos por mision_id", async () => {
    mockMisionesRows.push(
      {
        id: "11111111-1111-4111-8111-111111111111",
        tipo_mision: "ATENCION_CUADRILLA",
        estado: "COMPLETADA",
        cuadrilla_id: "22222222-2222-4222-8222-222222222222",
        cuadrilla_nombre: "Cuadrilla Alfa",
        cuadrilla_delegacion_nombre: "Delegación Norte",
        patrulla_id: null,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        tipo_mision: "ATENCION_CUADRILLA",
        estado: "RECHAZADA",
        cuadrilla_id: "44444444-4444-4444-8444-444444444444",
        cuadrilla_nombre: "Cuadrilla Rechazada",
        cuadrilla_delegacion_nombre: "Delegación Sur",
        patrulla_id: null,
      }
    );

    mockReportesMisionRows.push(
      {
        mision_id: "11111111-1111-4111-8111-111111111111",
        horas_hombre: "2.5",
        materiales_consumidos: [{ recurso_id: "rec-1", cantidad: 3 }],
      },
      {
        mision_id: "11111111-1111-4111-8111-111111111111",
        horas_hombre: 1.5,
        materiales_consumidos: JSON.stringify([{ recurso_id: "rec-2", cantidad: 2 }]),
      }
    );

    const resultado = await obtenerDatosCrudosAlfa37gRepo({
      fechaDesde: "2026-10-01",
      fechaHasta: "2026-10-31",
      delegacionId: "30000000-0000-4000-8000-000000000001",
      eventoAtpId: "50000000-0000-4000-8000-000000000001",
    });

    expect(capturedQueries.length).toBeGreaterThanOrEqual(11);

    for (const q of capturedQueries) {
      // Previene regresión de código 42601 (ej. ") rt_agg as "rt_agg"")
      expect(q.sql).not.toMatch(/\)\s+\w+\s+as\s+"/i);
      expect(q.sql.toUpperCase()).not.toContain("LATERAL");
    }

    const sqlReportes = capturedQueries.find(
      (q) => q.sql.includes('from "reporte_terreno"') && q.sql.includes('inner join "mision"')
    )?.sql;
    expect(sqlReportes).toContain('order by "reporte_terreno"."creado_en" desc');

    const sqlPrev = capturedQueries.find(
      (q) => q.sql.includes('from "evento_prevencion"') && !q.sql.includes("evento_prevencion_recurso")
    );
    expect(sqlPrev?.sql).toContain('"evento_prevencion"."estado" <>');
    expect(sqlPrev?.parameters).toContain("CANCELADA");

    const sqlRecup = capturedQueries.find(
      (q) => q.sql.includes('from "recuperacion"') && !q.sql.includes("recuperacion_recurso")
    );
    expect(sqlRecup?.sql).toContain('"recuperacion"."estado" <>');
    expect(sqlRecup?.parameters).toContain("CANCELADA");

    const sqlRecRecup = capturedQueries.find((q) =>
      q.sql.includes('from "recuperacion_recurso"')
    );
    expect(sqlRecRecup?.sql).toContain("cantidad_consumida");
    expect(sqlRecRecup?.sql).toContain('"recuperacion"."estado" <>');

    const sqlMisiones = capturedQueries.find(
      (q) => q.sql.includes('from "mision"') && q.sql.includes('"mision"."cuadrilla_id"')
    );
    expect(sqlMisiones?.sql).toContain('"evento_prevencion"."eliminado_en" is null');
    expect(sqlMisiones?.sql).toContain('"recuperacion"."eliminado_en" is null');

    const sqlCuadrillaRec = capturedQueries.find((q) =>
      q.sql.includes('from "cuadrilla_recurso"')
    );
    expect(sqlCuadrillaRec?.sql).toContain('"cuadrilla_recurso"."desvinculado_en" >=');
    expect(sqlCuadrillaRec?.parameters).toContain("22222222-2222-4222-8222-222222222222");
    expect(sqlCuadrillaRec?.parameters).not.toContain("44444444-4444-4444-8444-444444444444");

    expect(resultado.misiones).toHaveLength(2);
    expect(resultado.misiones[0]).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      horas_hombre: 4,
      materiales_consumidos: [
        { recurso_id: "rec-1", cantidad: 3 },
        { recurso_id: "rec-2", cantidad: 2 },
      ],
    });
  });

  it("no ejecuta consultas IN sobre cuadrilla_recurso ni reporte_terreno cuando no hay misiones", async () => {
    const resultado = await obtenerDatosCrudosAlfa37gRepo({
      eventoAtpId: "50000000-0000-4000-8000-000000000001",
      fechaDesde: "2026-10-01",
      fechaHasta: "2026-10-31",
    });

    expect(resultado.misiones).toEqual([]);
    expect(resultado.recursosCuadrillas).toEqual([]);

    const sqls = capturedQueries.map((q) => q.sql);
    expect(sqls.some((s) => s.includes('from "cuadrilla_recurso"'))).toBe(false);
    expect(
      sqls.some((s) => s.includes('from "reporte_terreno"') && s.includes('where "mision_id" in'))
    ).toBe(false);
  });

  it("compila correctamente el INSERT de auditoría en auditoria_exportacion_reporte", async () => {
    const res = await registrarAuditoriaExportacionRepo({
      formato: "PDF",
      usuarioId: "00000000-0000-4000-8000-000000000010",
      fechaDesde: null,
      fechaHasta: null,
      delegacionId: null,
      eventoAtpId: "50000000-0000-4000-8000-000000000001",
      numeroInforme: "36 A/2026",
      anioInforme: 2026,
      correlativoAnual: 36,
      payloadInforme: { numeroInforme: "36 A/2026" },
      filtrosAplicados: { formato: "pdf" },
      resumenMetricas: {
        numeroInforme: "36 A/2026",
        totalPersonasAfectadas: 0,
        totalNnaAfectados: 0,
        viviendasDanoMenor: 0,
        viviendasDanoMayor: 0,
        viviendasDestruidas: 0,
        totalViviendasAfectadas: 0,
        tipoEvento: "METEOROLOGICO",
      },
      nombreArchivo: "informe.pdf",
    });

    expect(res.id).toBe("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    expect(capturedQueries[0]?.sql).toContain(
      'insert into "auditoria_exportacion_reporte"'
    );
  });

  it("consulta los datos completos del emisor en obtenerPerfilEmisorPorIdRepo", async () => {
    const perfil = await obtenerPerfilEmisorPorIdRepo(
      "00000000-0000-4000-8000-000000000010"
    );

    expect(perfil).toEqual({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor Estratégico",
      rut: "12345678-9",
      email: "supervisor@valdivia.cl",
      telefono: null,
      rol_nombre: "Supervisor Estratégico",
      delegacion_nombre: "Delegación Norte",
    });
    expect(capturedQueries[0]?.sql).toContain('from "usuario"');
    expect(capturedQueries[0]?.sql).toContain('left join "rol"');
    expect(capturedQueries[0]?.sql).toContain('left join "delegacion"');
  });
});
