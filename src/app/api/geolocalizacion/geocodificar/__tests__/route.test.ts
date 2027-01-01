import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as getGeocodificar } from "../route";
import { GET as getGeocodificarInversa } from "../../geocodificar-inversa/route";
import * as rateLimit from "@/lib/security/rate-limit";
import { limpiarCacheGeocodingParaTests } from "@/modules/geolocalizacion/geocoding.service";

describe("Rutas públicas de geocodificación", () => {
  beforeEach(() => {
    limpiarCacheGeocodingParaTests();
    vi.restoreAllMocks();
    vi.spyOn(rateLimit, "verificarRateLimit").mockResolvedValue({
      permitido: true,
      restantes: 29,
      reintentarEnSegundos: 0,
      fuente: "test-bypass",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("GET /api/geolocalizacion/geocodificar", () => {
    it("retorna 400 cuando la dirección tiene menos de 3 caracteres", async () => {
      const req = new NextRequest(
        "http://localhost:4001/api/geolocalizacion/geocodificar?direccion=av"
      );
      const res = await getGeocodificar(req);
      expect(res.status).toBe(400);
    });

    it("retorna 200 con coordenadas resueltas desde Nominatim", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            lat: "-39.8178",
            lon: "-73.2401",
            address: { road: "Beauchef", house_number: "600" },
          },
        ],
      } as Response);

      const req = new NextRequest(
        "http://localhost:4001/api/geolocalizacion/geocodificar?direccion=Beauchef%20600"
      );
      const res = await getGeocodificar(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.data.fuente).toBe("nominatim");
      expect(body.data.latitud).toBeCloseTo(-39.8178, 4);
      expect(body.data.longitud).toBeCloseTo(-73.2401, 4);
    });

    it("retorna 429 con Retry-After cuando excede el rate limit", async () => {
      vi.spyOn(rateLimit, "verificarRateLimit").mockResolvedValueOnce({
        permitido: false,
        restantes: 0,
        reintentarEnSegundos: 42,
        fuente: "memory",
      });

      const req = new NextRequest(
        "http://localhost:4001/api/geolocalizacion/geocodificar?direccion=Beauchef%20600"
      );
      const res = await getGeocodificar(req);
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("42");
    });
  });

  describe("GET /api/geolocalizacion/geocodificar-inversa", () => {
    it("retorna 400 cuando faltan coordenadas o vienen vacías", async () => {
      const req = new NextRequest(
        "http://localhost:4001/api/geolocalizacion/geocodificar-inversa?latitud=&longitud="
      );
      const res = await getGeocodificarInversa(req);
      expect(res.status).toBe(400);
    });

    it("retorna 200 con la dirección resuelta", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          address: { road: "Calle Arauco", house_number: "123" },
        }),
      } as Response);

      const req = new NextRequest(
        "http://localhost:4001/api/geolocalizacion/geocodificar-inversa?latitud=-39.8164&longitud=-73.2443"
      );
      const res = await getGeocodificarInversa(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.data).toEqual({
        direccion: "Calle Arauco 123",
        fuente: "nominatim",
      });
    });
  });
});
