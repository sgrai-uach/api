import { describe, it, expect } from "vitest";
import { esRolTerreno, resolverEstadoOperativo } from "../estado-operativo";

describe("Estado operativo - rol ASISTENTE_SOCIAL (H31)", () => {
  it("debe considerar al asistente social como perfil de terreno", () => {
    expect(esRolTerreno("ASISTENTE_SOCIAL")).toBe(true);
    expect(esRolTerreno("asistente_social")).toBe(true);
  });

  it("debe permitir el estado en_mision para un asistente social activo", () => {
    expect(
      resolverEstadoOperativo({
        estadoSolicitado: "en_mision",
        esRolTerreno: true,
        disponibleTerreno: null,
        activo: true,
        estadoActual: "disponible",
      })
    ).toBe("en_mision");
  });
});
