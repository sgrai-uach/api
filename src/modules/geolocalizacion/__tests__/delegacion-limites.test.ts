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
import * as repo from "../delegacion.repository";
import {
  listarLimitesDelegacionesService,
  TTL_CACHE_LIMITES_SEGUNDOS,
} from "../delegacion.service";
import { ListarLimitesDelegacionesQuerySchema } from "../delegacion.schema";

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

describe("Capa Cartográfica de Límites de Delegaciones (HU-49)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setRedisClientForTesting(null);
  });

  afterEach(() => {
    setRedisClientForTesting(null);
  });

  it("debe validar delegacionId opcional en ListarLimitesDelegacionesQuerySchema", () => {
    expect(ListarLimitesDelegacionesQuerySchema.safeParse({}).success).toBe(true);
    expect(
      ListarLimitesDelegacionesQuerySchema.safeParse({
        delegacionId: "30000000-0000-4000-8000-000000000001",
      }).success
    ).toBe(true);
    expect(
      ListarLimitesDelegacionesQuerySchema.safeParse({
        delegacionId: "invalido",
      }).success
    ).toBe(false);
  });

  it("debe generar SQL con ST_AsGeoJSON(ST_SimplifyPreserveTopology(...)) y delegacion.activo = true", async () => {
    const { db, queries } = crearDbCaptura();

    await repo.listarLimitesDelegacionesRepo(
      { delegacionId: "30000000-0000-4000-8000-000000000001" },
      db
    );

    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain("ST_AsGeoJSON(ST_SimplifyPreserveTopology(delegacion.limite");
    expect(queries[0].sql).toContain('"delegacion"."activo" = $');
    expect(queries[0].sql).toContain('"delegacion"."id" = $');
  });

  it("debe retornar geometry: null cuando no hay polígono y cachear respuesta en Redis", async () => {
    const getMock = vi.fn().mockResolvedValueOnce(null);
    const setMock = vi.fn().mockResolvedValueOnce("OK");
    setRedisClientForTesting({
      status: "ready",
      get: getMock,
      set: setMock,
    } as unknown as Redis);

    const spyRepo = vi
      .spyOn(repo, "listarLimitesDelegacionesRepo")
      .mockResolvedValueOnce([
        {
          id: "30000000-0000-4000-8000-000000000001",
          codigo: "DEL_NORTE",
          nombre: "Delegación Municipal Norte",
          direccion: "Las Ánimas",
          descripcion: "Sector Norte",
          geometry_geojson: null,
        },
        {
          id: "30000000-0000-4000-8000-000000000002",
          codigo: "DEL_SUR",
          nombre: "Delegación Municipal Sur",
          direccion: "Angachilla",
          descripcion: "Sector Sur",
          geometry_geojson: JSON.stringify({
            type: "MultiPolygon",
            coordinates: [
              [[[-73.3, -39.89], [-73.18, -39.89], [-73.18, -39.835], [-73.3, -39.835], [-73.3, -39.89]]],
            ],
          }),
        },
      ]);

    const res1 = await listarLimitesDelegacionesService({});
    expect(res1.data).toHaveLength(2);
    expect(res1.data[0].geometry).toBeNull();
    expect(res1.data[1].geometry?.type).toBe("MultiPolygon");
    expect(setMock).toHaveBeenCalledWith(
      "mapa:delegaciones:limites:todas",
      expect.any(String),
      "EX",
      TTL_CACHE_LIMITES_SEGUNDOS
    );

    // Segunda llamada debe servir desde caché Redis sin consultar repo
    getMock.mockResolvedValueOnce(JSON.stringify(res1));
    const res2 = await listarLimitesDelegacionesService({});
    expect(res2).toEqual(res1);
    expect(spyRepo).toHaveBeenCalledTimes(1);
  });
});
