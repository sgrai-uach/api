import { describe, expect, it } from "vitest";
import {
  normalizarRutSeed,
  parseSeedArgs,
  recalcularEstadoRecursoSeed,
  verificarEntornoSeedPermitido,
} from "../core";
import { validarRutChileno } from "../../../src/lib/shared/chilean-formats";

describe("seed/core CLI & environment guard", () => {
  it("parsea opciones por defecto correctamente", () => {
    expect(parseSeedArgs([])).toEqual({
      profile: "all",
      forceProduction: false,
      only: null,
      skip: [],
      clean: false,
      random: false,
      help: false,
    });
  });

  it("parsea --profile=base, --only, --skip, --clean y --force-production", () => {
    expect(
      parseSeedArgs([
        "--profile=base",
        "--only=patrullas,lideres-cuadrante",
        "--skip=estados",
        "--clean",
        "--force-production",
      ])
    ).toEqual({
      profile: "base",
      forceProduction: true,
      only: ["patrullas", "lideres-cuadrante"],
      skip: ["estados"],
      clean: true,
      random: false,
      help: false,
    });
  });

  it("bloquea ejecución en NODE_ENV=production sin --force-production", () => {
    expect(() => verificarEntornoSeedPermitido(false, "production")).toThrow(
      /NODE_ENV=production/
    );
  });

  it("permite ejecución en development/test o con --force-production", () => {
    expect(() => verificarEntornoSeedPermitido(false, "development")).not.toThrow();
    expect(() => verificarEntornoSeedPermitido(false, undefined)).not.toThrow();
    expect(() => verificarEntornoSeedPermitido(true, "production")).not.toThrow();
  });

  it("normalizarRutSeed entrega formato canónico sin puntos, DV mayúscula y Módulo 11 válido", () => {
    expect(normalizarRutSeed("17.444.555-6")).toBe("17444555-9");
    expect(normalizarRutSeed("16.100.202-k")).toBe("16100202-K");
    expect(normalizarRutSeed("12.345.678-5")).toBe("12345678-5");
    expect(normalizarRutSeed("09.876.543-0")).toBe("9876543-3");
    expect(normalizarRutSeed("007.654.321-k")).toBe("7654321-6");
    expect(validarRutChileno(normalizarRutSeed("17.444.555-6"))).toBe(true);
    expect(validarRutChileno(normalizarRutSeed("16.100.202-k"))).toBe(true);
    expect(validarRutChileno(normalizarRutSeed("09.876.543-0"))).toBe(true);
    expect(validarRutChileno(normalizarRutSeed("007.654.321-k"))).toBe(true);
  });

  it("recalcularEstadoRecursoSeed mantiene coherencia con inventario, uso y stock mínimo", () => {
    expect(recalcularEstadoRecursoSeed(true, 0, 0, 0)).toBe("NO_DISPONIBLE");
    expect(recalcularEstadoRecursoSeed(true, 1, 0, 0)).toBe("DISPONIBLE");
    expect(recalcularEstadoRecursoSeed(true, 1, 1, 0)).toBe("ASIGNADO");
    expect(recalcularEstadoRecursoSeed(false, 10, 10, 2)).toBe("ASIGNADO");
    expect(recalcularEstadoRecursoSeed(false, 10, 8, 2)).toBe("BAJO_STOCK");
    expect(recalcularEstadoRecursoSeed(false, 10, 3, 2)).toBe("DISPONIBLE");
    expect(recalcularEstadoRecursoSeed(false, 10, 0, 0)).toBe("DISPONIBLE");
  });
});
