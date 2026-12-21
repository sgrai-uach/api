import { describe, expect, it } from "vitest";
import { parseSeedArgs, verificarEntornoSeedPermitido } from "../core";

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
});
