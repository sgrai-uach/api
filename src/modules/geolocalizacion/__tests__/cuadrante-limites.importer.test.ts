import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { setRedisClientForTesting } from "@/lib/redis";
import {
  GeoJsonLimitesFeatureCollectionSchema,
  importarLimitesCuadrantesGeoJson,
} from "../cuadrante-limites.importer";
import {
  LIMITES_CUADRANTES_APROXIMADOS_DEV,
  sembrarLimitesCuadrantesAproximados,
} from "@/../scripts/seed/limites-cuadrantes-dev";

describe("Importador de límites de cuadrantes (HU-49)", () => {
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

  it("debe rechazar códigos vacíos y geometrías no poligonales, y aceptar códigos dinámicos", () => {
    const codigoVacio = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "" },
          geometry: polygonValido,
        },
      ],
    });
    expect(codigoVacio.success).toBe(false);

    const codigoDinamico = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "CUA_ISLA_TEJA" },
          geometry: polygonValido,
        },
      ],
    });
    expect(codigoDinamico.success).toBe(true);

    const geometriaPoint = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "CUA_NORTE" },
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
          properties: { codigo: "CUA_NORTE" },
          geometry: polygonValido,
        },
      ],
    });
    expect(crsInvalido.success).toBe(false);

    const duplicados = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: { codigo: "CUA_NORTE" }, geometry: polygonValido },
        { type: "Feature", properties: { codigo: "CUA_NORTE" }, geometry: polygonValido },
      ],
    });
    expect(duplicados.success).toBe(false);

    const fueraRangoWgs84 = GeoJsonLimitesFeatureCollectionSchema.safeParse({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "CUA_NORTE" },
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
      importarLimitesCuadrantesGeoJson({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { codigo: "CUA_NORTE" },
            geometry: polygonValido,
          },
        ],
      })
    ).rejects.toThrow("Self-intersection");
  });

  it("debe actualizar cuadrantes válidas dentro de una transacción e invalidar caché Redis", async () => {
    const keysMock = vi.fn().mockResolvedValue(["mapa:cuadrantes:limites:todas"]);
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

    const resultado = await importarLimitesCuadrantesGeoJson({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { codigo: "CUA_NORTE" },
          geometry: polygonValido,
        },
      ],
    });

    expect(resultado).toEqual({
      actualizadas: 1,
      omitidas: 0,
      codigosActualizados: ["CUA_NORTE"],
    });
    expect(executeQueryMock).toHaveBeenCalledTimes(2);
    expect(keysMock).toHaveBeenCalledWith("mapa:cuadrantes:limites:*");
    expect(delMock).toHaveBeenCalledWith("mapa:cuadrantes:limites:todas");
  });

  it("el seed local de límites aproximados debe ser válido y bloquearse en producción", async () => {
    const validacionSeed = GeoJsonLimitesFeatureCollectionSchema.safeParse(
      LIMITES_CUADRANTES_APROXIMADOS_DEV
    );
    expect(validacionSeed.success).toBe(true);
    expect(LIMITES_CUADRANTES_APROXIMADOS_DEV.features).toHaveLength(4);

    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const resProd = await sembrarLimitesCuadrantesAproximados();
    expect(resProd.omitidoPorProduccion).toBe(true);
    expect(resProd.actualizadas).toBe(0);
    vi.unstubAllEnvs();
  });
});
