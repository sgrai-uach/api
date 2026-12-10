import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
} from "kysely";
import type { Database } from "@/lib/db";
import * as repo from "../punto-critico-mapa.repository";
import { listarPuntosCriticosMapaService } from "../punto-critico-mapa.service";
import { ListarPuntosCriticosMapaQuerySchema } from "../punto-critico-mapa.schema";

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
  const db = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new TestDriver(),
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, queries };
}

describe("Capa Cartográfica de Puntos Críticos (HU-49)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe validar query params de prioridad, delegacionId y bbox", () => {
    expect(
      ListarPuntosCriticosMapaQuerySchema.safeParse({
        prioridad: "CRITICA",
        bbox: "-73.45,-39.90,-73.15,-39.75",
      }).success
    ).toBe(true);

    expect(
      ListarPuntosCriticosMapaQuerySchema.safeParse({ prioridad: "EXTREMA" })
        .success
    ).toBe(false);
  });

  it("debe filtrar activos no eliminados, aplicar bbox GIST y contar misiones preventivas activas", async () => {
    const { db, queries } = crearDbCaptura();

    await repo.listarPuntosCriticosMapaRepo(
      { bbox: "-73.45,-39.90,-73.15,-39.75", prioridad: "ALTA" },
      db
    );

    const sqlAll = queries.map((q) => q.sql).join("\n");
    expect(sqlAll).toContain('"prevencion"."activo" = $');
    expect(sqlAll).toContain('"prevencion"."eliminado_en" is null');
    expect(sqlAll).toContain("ST_MakeEnvelope(");
    expect(sqlAll).toContain("evento_prevencion");
    expect(sqlAll).toContain("misiones_preventivas_activas");
  });

  it("debe mapear las filas de prevencion al DTO cartográfico con meta", async () => {
    vi.spyOn(repo, "listarPuntosCriticosMapaRepo").mockResolvedValueOnce({
      total: 1,
      filas: [
        {
          id: "40000000-0000-4000-8000-000000000001",
          codigo: "PC-SUR-001",
          nombre: "Humedal Angachilla",
          descripcion: "Sector inundable",
          tipo_riesgo: "Inundación y anegamiento",
          prioridad: "ALTA",
          latitud: "-39.8456000",
          longitud: "-73.2389000",
          delegacion_id: "30000000-0000-4000-8000-000000000002",
          delegacion_codigo: "DEL_SUR",
          delegacion_nombre: "Delegación Municipal Sur",
          misiones_preventivas_activas: 2,
          creado_en: new Date("2026-06-15T12:00:00.000Z"),
          actualizado_en: null,
        },
      ],
    });

    const res = await listarPuntosCriticosMapaService({});
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({
      codigo: "PC-SUR-001",
      prioridad: "ALTA",
      latitud: -39.8456,
      longitud: -73.2389,
      misionesPreventivasActivas: 2,
      actualizadoEn: null,
    });
    expect(res.meta.truncado).toBe(false);
  });
});
