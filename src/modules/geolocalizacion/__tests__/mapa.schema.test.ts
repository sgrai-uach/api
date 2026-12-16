import { describe, it, expect } from "vitest";
import {
  BboxParamSchema,
  LIMITE_MAXIMO_MAPA,
  MapaFiltroBaseQuerySchema,
  parsearBbox,
} from "../mapa.schema";
import { construirMapaCapaMeta, estaDentroDeBbox } from "../mapa.utils";

describe("Mapa Schema y Utils (HU-49)", () => {
  it("debe validar y parsear un bbox WGS84 válido", () => {
    const raw = "-73.45,-39.90,-73.15,-39.75";
    expect(BboxParamSchema.safeParse(raw).success).toBe(true);
    expect(parsearBbox(raw)).toEqual({
      minLng: -73.45,
      minLat: -39.9,
      maxLng: -73.15,
      maxLat: -39.75,
    });
  });

  it("debe rechazar bbox mal formados, invertidos o fuera de rango WGS84", () => {
    const invalidos = [
      "solo,tres,valores",
      "a,b,c,d",
      "-73.10,-39.90,-73.45,-39.75", // minLng > maxLng
      "-73.45,-39.70,-73.15,-39.90", // minLat > maxLat
      "-181,-39.9,-73.1,-39.7",
      "-73.4,-91,-73.1,-39.7",
      "-73.4,-39.9,-73.4,-39.7", // minLng == maxLng
    ];

    for (const caso of invalidos) {
      expect(BboxParamSchema.safeParse(caso).success).toBe(false);
      expect(parsearBbox(caso)).toBeNull();
    }
  });

  it("debe validar delegacionId UUID en MapaFiltroBaseQuerySchema", () => {
    expect(
      MapaFiltroBaseQuerySchema.safeParse({
        delegacionId: "30000000-0000-4000-8000-000000000001",
      }).success
    ).toBe(true);
    expect(
      MapaFiltroBaseQuerySchema.safeParse({ delegacionId: "no-es-uuid" }).success
    ).toBe(false);
  });

  it("debe calcular meta.truncado y filtrar coordenadas dentro de bbox", () => {
    expect(construirMapaCapaMeta(2500, 2000)).toEqual({
      total: 2500,
      devueltos: 2000,
      limite: LIMITE_MAXIMO_MAPA,
      truncado: true,
    });
    expect(construirMapaCapaMeta(10, 10)).toEqual({
      total: 10,
      devueltos: 10,
      limite: LIMITE_MAXIMO_MAPA,
      truncado: false,
    });

    const bbox = parsearBbox("-73.30,-39.85,-73.20,-39.78")!;
    expect(estaDentroDeBbox(-39.81, -73.24, bbox)).toBe(true);
    expect(estaDentroDeBbox(-39.9, -73.24, bbox)).toBe(false);
  });
});
