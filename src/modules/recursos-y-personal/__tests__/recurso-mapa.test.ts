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
import * as repo from "../recurso-mapa.repository";
import { listarRecursosMapaService } from "../recurso-mapa.service";
import { ListarRecursosMapaQuerySchema } from "../recurso-mapa.schema";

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

describe("Capa Cartográfica de Recursos Individuales (HU-49)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe validar query params permitiendo DISPONIBLE/EN_MANTENCION/BAJO_STOCK y rechazando NO_DISPONIBLE/ASIGNADO", () => {
    expect(
      ListarRecursosMapaQuerySchema.safeParse({
        estado: "DISPONIBLE",
        bbox: "-73.45,-39.90,-73.15,-39.75",
      }).success
    ).toBe(true);

    expect(
      ListarRecursosMapaQuerySchema.safeParse({ estado: "NO_DISPONIBLE" }).success
    ).toBe(false);
    expect(
      ListarRecursosMapaQuerySchema.safeParse({ estado: "ASIGNADO" }).success
    ).toBe(false);
  });

  it("debe filtrar solo individuales no eliminados, excluir NO_DISPONIBLE/ASIGNADO y cuadrilla_recurso activa", async () => {
    const { db, queries } = crearDbCaptura();

    await repo.listarRecursosMapaRepo(
      { bbox: "-73.45,-39.90,-73.15,-39.75" },
      db
    );

    const sqlAll = queries.map((q) => q.sql).join("\n");
    expect(sqlAll).toContain('"recurso"."eliminado_en" is null');
    expect(sqlAll).toContain('"recurso"."es_individual" = $');
    expect(sqlAll).toContain('"recurso"."estado" not in ($');
    expect(sqlAll).toContain("recurso.cantidad_en_uso < recurso.cantidad_inventario");
    expect(sqlAll).toContain("cuadrilla_recurso");
    expect(sqlAll).toContain("patrulla_verificadora");
    expect(sqlAll).toContain("ST_MakeEnvelope(");
  });

  it("debe mapear filas al DTO cartográfico recalculando disponibilidad efectiva (BUG-H49-API-01)", async () => {
    vi.spyOn(repo, "listarRecursosMapaRepo").mockResolvedValueOnce({
      total: 2,
      filas: [
        {
          id: "e1000000-0000-4000-8000-000000000001",
          nombre: 'Motobomba Caudal 4"',
          es_individual: true,
          estado: "DISPONIBLE",
          cantidad_inventario: 1,
          cantidad_en_uso: 0,
          cantidad_minima: 1,
          descripcion: "Bomba móvil",
          detalles: { marca: "Honda" },
          latitud: "-39.8142000",
          longitud: "-73.2459000",
          delegacion_id: "30000000-0000-4000-8000-000000000001",
          delegacion_codigo: "DEL_NORTE",
          delegacion_nombre: "Delegación Municipal Norte",
          actualizado_en: new Date("2026-12-01T10:00:00.000Z"),
        },
        {
          id: "e1000000-0000-4000-8000-000000000009",
          nombre: "Generador en Uso Total",
          es_individual: true,
          estado: "DISPONIBLE",
          cantidad_inventario: 1,
          cantidad_en_uso: 1,
          cantidad_minima: 0,
          descripcion: null,
          detalles: {},
          latitud: "-39.8142000",
          longitud: "-73.2459000",
          delegacion_id: null,
          delegacion_codigo: null,
          delegacion_nombre: null,
          actualizado_en: new Date("2026-12-01T10:00:00.000Z"),
        },
      ],
    });

    const res = await listarRecursosMapaService({});
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({
      nombre: 'Motobomba Caudal 4"',
      esIndividual: true,
      estado: "BAJO_STOCK",
      latitud: -39.8142,
      longitud: -73.2459,
    });
    expect(res.meta.truncado).toBe(true);
  });
});
