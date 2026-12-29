import { describe, it, expect } from "vitest";
import { tienePermisoFichaTerreno, resolverEstadoOperativo } from "../estado-operativo";
import { PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE } from "@/modules/seguridad/permisos.constants";

describe("Estado operativo - permiso asistencia_social:asignable (H31)", () => {
  it("debe considerar al perfil con asistencia_social:asignable como ficha de terreno", () => {
    expect(tienePermisoFichaTerreno([PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE])).toBe(true);
    expect(tienePermisoFichaTerreno(["incidentes:leer"])).toBe(false);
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
