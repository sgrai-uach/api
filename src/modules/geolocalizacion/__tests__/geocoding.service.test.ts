import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  geocodificarDireccion,
  geocodificarDireccionDetallada,
  geocodificarCoordenadasInversa,
  limpiarCacheGeocodingParaTests,
} from "../geocoding.service";

describe("geocoding.service", () => {
  beforeEach(() => {
    limpiarCacheGeocodingParaTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("consulta Nominatim primero y entrega coordenadas distintas para dos direcciones en la misma avenida", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            lat: "-39.812566",
            lon: "-73.244368",
            address: {
              road: "Avenida Alemania",
              house_number: "100",
              suburb: "Isla Teja",
            },
          },
        ],
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            lat: "-39.813727",
            lon: "-73.238410",
            address: {
              road: "Avenida Alemania",
              house_number: "1200",
              suburb: "Las Ánimas",
            },
          },
        ],
      } as Response);

    const res100 = await geocodificarDireccionDetallada("Av. Alemania 100");
    const res1200 = await geocodificarDireccionDetallada("Av. Alemania 1200");

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res100.fuente).toBe("nominatim");
    expect(res100.esAproximada).toBe(false);
    expect(res100.latitud).toBeCloseTo(-39.812566, 5);
    expect(res100.longitud).toBeCloseTo(-73.244368, 5);

    expect(res1200.fuente).toBe("nominatim");
    expect(res1200.latitud).toBeCloseTo(-39.813727, 5);
    expect(res1200.longitud).toBeCloseTo(-73.23841, 5);
    expect(res100.latitud).not.toBe(res1200.latitud);
  });

  it("rechaza coordenadas fuera del bounding box de Valdivia y degrada a sector/sin_coincidencia", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [
        {
          lat: "-33.4489",
          lon: "-70.6693",
          address: { road: "Alameda", city: "Santiago" },
        },
      ],
    } as Response);

    const resDesconocida = await geocodificarDireccionDetallada(
      "Alameda 100, Santiago"
    );
    expect(resDesconocida).toEqual({
      latitud: null,
      longitud: null,
      fuente: "sin_coincidencia",
      esAproximada: true,
      direccionResuelta: null,
    });
  });

  it("reintenta simplificando cláusulas accesorias como 'frente a' cuando la consulta completa no arroja resultados", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            lat: "-39.817799",
            lon: "-73.240099",
            address: { road: "Beauchef", suburb: "Valdivia" },
          },
        ],
      } as Response);

    const res = await geocodificarDireccionDetallada(
      "Beauchef 600 frente a supermercado"
    );

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.fuente).toBe("nominatim");
    expect(res.latitud).toBeCloseTo(-39.817799, 5);
    expect(res.longitud).toBeCloseTo(-73.240099, 5);
  });

  it("usa el sector conocido como fallback solo cuando Nominatim falla", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network error"));

    const res = await geocodificarDireccionDetallada("Pasaje Nuevo, Niebla");
    expect(res.fuente).toBe("sector");
    expect(res.esAproximada).toBe(true);
    expect(res.latitud).toBeCloseTo(-39.8667, 4);
    expect(res.longitud).toBeCloseTo(-73.3986, 4);
  });

  it("retorna null en geocodificarDireccionDetallada y centro cívico en geocodificarDireccion cuando no hay coincidencia", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [],
    } as Response);

    const detallada = await geocodificarDireccionDetallada(
      "Calle Totalmente Inexistente 9999"
    );
    expect(detallada.latitud).toBeNull();
    expect(detallada.longitud).toBeNull();
    expect(detallada.fuente).toBe("sin_coincidencia");

    const retro = await geocodificarDireccion(
      "Calle Totalmente Inexistente 9999"
    );
    expect(retro.latitud).toBeCloseTo(-39.81422, 4);
    expect(retro.longitud).toBeCloseTo(-73.24589, 4);
  });

  it("usa la caché para evitar llamadas duplicadas a Nominatim en la misma dirección", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          lat: "-39.817799",
          lon: "-73.240099",
          address: { road: "Beauchef", house_number: "600" },
        },
      ],
    } as Response);

    await geocodificarDireccionDetallada("Beauchef 600");
    await geocodificarDireccionDetallada("  beauchef 600 ");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("resuelve geocodificación inversa vía Nominatim y hace fallback a sector cercano si falla la red", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        address: {
          road: "Calle Arauco",
          house_number: "123",
          suburb: "Centro",
        },
      }),
    } as Response);

    const ok = await geocodificarCoordenadasInversa(-39.8164, -73.2443);
    expect(ok).toEqual({
      direccion: "Calle Arauco 123, Centro",
      fuente: "nominatim",
    });

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Offline"));
    const fallback = await geocodificarCoordenadasInversa(-39.8667, -73.3986);
    expect(fallback.fuente).toBe("sector");
    expect(fallback.direccion?.toLowerCase()).toContain("niebla");
  });
});
