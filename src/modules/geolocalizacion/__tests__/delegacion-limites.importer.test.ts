import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { setRedisClientForTesting } from "@/lib/redis";
import {
  GeoJsonLimitesFeatureCollectionSchema,
  importarLimitesDelegacionesGeoJson,
} from "../delegacion-limites.importer";
import {
  LIMITES_DELEGACIONES_APROXIMADOS_DEV,
  sembrarLimitesDelegacionesAproximados,
} from "@/../scripts/seed/limites-delegaciones-dev";

describe("Importador de límites de delegaciones (HU-49)", () => {
  const polygonValido = {
    type: "Polygon" as const,
    coordinates: [
      [
        [-73.28, -39.81],
        [-73.2, -39.81],
        [-73.2, -39.77],
        [-73.28, -39.77],
        [-73.28, -39.81],
      ],
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    setRedisClientForTesting(null);
  });

  it("debe rechazar códigos de delegación desconocidos y geometrías no poligonales", () => {
    const codigoDesconocido = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "DEL_INVENTADA" },
          geometry: polygonValido,
        },
      ],
    });
    expect(codigoDesconocido.success).toBe(false);

    const geometriaPoint = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "DEL_NORTE" },
          geometry: { type: "Point", coordinates: [-73.24, -39.81] },
        },
      ],
    });
    expect(geometriaPoint.success).toBe(false);
  });

  it("debe rechazar CRS distinto de EPSG:4326/CRS84 y códigos duplicados", () => {
    const crsInvalido = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      crs: { type: "name", properties: { name: "EPSG:32718" } },
      features: [
        {
          type: "Feature",
          properties: { codigo: "DEL_NORTE" },
          geometry: polygonValido,
        },
      ],
    });
    expect(crsInvalido.success).toBe(false);

    const duplicados = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { codigo: "DEL_NORTE" }, geometry: polygonValido },
        { type: "Feature", properties: { codigo: "DEL_NORTE" }, geometry: polygonValido },
      ],
    });
    expect(duplicados.success).toBe(false);

    const fueraRangoWgs84 = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "DEL_NORTE" },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [-999, 999],
                [-998, 999],
                [-998, 998],
                [-999, 998],
                [-999, 999],
              ],
            ],
          },
        },
      ],
    });
    expect(fueraRangoWgs84.success).toBe(false);
  });

  it("debe abortar la transacción si PostGIS reporta ST_IsValid = false", async () => {
    const executeSpy = vi.fn().mockResolvedValue({
      rows: [{ es_valida: false, razon: "Self-intersection" }],
    });

    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (cb: (trx: unknown) => Promise<unknown>) =>
        cb({
          getExecutor: () => ({
            executeQuery: executeSpy,
            transformQuery: (node: unknown) => node,
            compileQuery: () => ({ sql: "", parameters: [] }),
          }),
        }),
    } as never);

    await expect(
      importarLimitesDelegacionesGeoJson({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { codigo: "DEL_NORTE" },
            geometry: polygonValido,
          },
        ],
      })
    ).rejects.toThrow("Self-intersection");
  });

  it("debe actualizar delegaciones válidas dentro de una transacción e invalidar caché Redis", async () => {
    const keysMock = vi.fn().mockResolvedValue(["mapa:delegaciones:limites:todas"]);
    const delMock = vi.fn().mockResolvedValue(1);
    setRedisClientForTesting({
      status: "ready",
      keys: keysMock,
      del: delMock,
    } as never);

    const executeQueryMock = vi
      .fn()
      .mockResolvedValueOnce({ rows: [{ es_valida: true, razon: "Valid Geometry" }] })
      .mockResolvedValueOnce({ rows: [], numAffectedRows: BigInt(1) });

    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (cb: (trx: unknown) => Promise<unknown>) =>
        cb({
          getExecutor: () => ({
            executeQuery: executeQueryMock,
            transformQuery: (node: unknown) => node,
            compileQuery: () => ({ sql: "MOCK", parameters: [] }),
          }),
        }),
    } as never);

    const resultado = await importarLimitesDelegacionesGeoJson({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "DEL_NORTE" },
          geometry: polygonValido,
        },
      ],
    });

    expect(resultado).toEqual({
      actualizadas: 1,
      omitidas: 0,
      codigosActualizados: ["DEL_NORTE"],
    });
    expect(executeQueryMock).toHaveBeenCalledTimes(2);
    expect(keysMock).toHaveBeenCalledWith("mapa:delegaciones:limites:*");
    expect(delMock).toHaveBeenCalledWith("mapa:delegaciones:limites:todas");
  });

  it("el seed local de límites aproximados debe ser válido y bloquearse en producción", async () => {
    const validacionSeed = GeoJsonLimitesFeatureCollectionSchema.safeParse(
      LIMITES_DELEGACIONES_APROXIMADOS_DEV
    );
    expect(validacionSeed.success).toBe(true);
    expect(LIMITES_DELEGACIONES_APROXIMADOS_DEV.features).toHaveLength(4);

    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const resProd = await sembrarLimitesDelegacionesAproximados();
    expect(resProd.omitidoPorProduccion).toBe(true);
    expect(resProd.actualizadas).toBe(0);
    vi.unstubAllEnvs();
  });
});
