import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
} from "kysely";
import type Redis from "ioredis";
import type { Database } from "@/lib/db";
import { setRedisClientForTesting } from "@/lib/redis";
import * as repo from "../cuadrante.repository";
import {
  listarLimitesCuadrantesService,
  TTL_CACHE_LIMITES_SEGUNDOS,
} from "../cuadrante.service";
import { ListarLimitesCuadrantesQuerySchema } from "../cuadrante.schema";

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

describe("Capa Cartográfica de Límites de Cuadrantes (HU-49)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setRedisClientForTesting(null);
  });

  afterEach(() => {
    setRedisClientForTesting(null);
  });

  it("debe validar cuadranteId opcional en ListarLimitesCuadrantesQuerySchema", () => {
    expect(ListarLimitesCuadrantesQuerySchema.safeParse({}).success).toBe(true);
    expect(
      ListarLimitesCuadrantesQuerySchema.safeParse({
        cuadranteId: "30000000-0000-4000-8000-000000000001",
      }).success
    ).toBe(true);
    expect(
      ListarLimitesCuadrantesQuerySchema.safeParse({
        cuadranteId: "invalido",
      }).success
    ).toBe(false);
  });

  it("debe generar SQL con ST_AsGeoJSON(ST_SimplifyPreserveTopology(...)) y cuadrante.activo = true", async () => {
    const { db, queries } = crearDbCaptura();

    await repo.listarLimitesCuadrantesRepo(
      { cuadranteId: "30000000-0000-4000-8000-000000000001" },
      {},
      db
    );

    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain("ST_AsGeoJSON(ST_SimplifyPreserveTopology(cuadrante.limite");
    expect(queries[0].sql).toContain('"cuadrante"."activo" = $');
    expect(queries[0].sql).toContain('"cuadrante"."id" = $');
  });

  it("debe retornar geometry: null cuando no hay cuadrante y cachear respuesta en Redis", async () => {
    const getMock = vi.fn().mockResolvedValueOnce(null);
    const setMock = vi.fn().mockResolvedValueOnce("OK");
    setRedisClientForTesting({
      status: "ready",
      get: getMock,
      set: setMock,
    } as unknown as Redis);

    const spyRepo = vi
      .spyOn(repo, "listarLimitesCuadrantesRepo")
      .mockResolvedValueOnce([
        {
          id: "30000000-0000-4000-8000-000000000001",
          codigo: "CUA_NORTE",
          nombre: "Cuadrante Norte",
          direccion: "Las Ánimas",
          descripcion: "Sector Norte",
          color: "#1B6F7D",
          textura: "DIAGONAL_DER",
          incidentes_activos_count: null,
          geometry_geojson: null,
        },
        {
          id: "30000000-0000-4000-8000-000000000002",
          codigo: "CUA_SUR",
          nombre: "Cuadrante Sur",
          direccion: "Angachilla",
          descripcion: "Sector Sur",
          color: "#2E7D32",
          textura: "CUADRICULA",
          incidentes_activos_count: null,
          geometry_geojson: JSON.stringify({
            type: "MultiPolygon",
            coordinates: [
              [[[-73.3, -39.89], [-73.18, -39.89], [-73.18, -39.835], [-73.3, -39.835], [-73.3, -39.89]]],
            ],
          }),
        },
      ]);

    const res1 = await listarLimitesCuadrantesService({});
    expect(res1.data).toHaveLength(2);
    expect(res1.data[0].geometry).toBeNull();
    expect(res1.data[1].geometry?.type).toBe("MultiPolygon");
    expect(setMock).toHaveBeenCalledWith(
      "mapa:cuadrantes:limites:todos:publico",
      expect.any(String),
      "EX",
      TTL_CACHE_LIMITES_SEGUNDOS
    );

    // Segunda llamada debe servir desde caché Redis sin consultar repo
    getMock.mockResolvedValueOnce(JSON.stringify(res1));
    const res2 = await listarLimitesCuadrantesService({});
    expect(res2).toEqual(res1);
    expect(spyRepo).toHaveBeenCalledTimes(1);
  });
});
