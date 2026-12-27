import { describe, expect, it } from "vitest";
import {
  formatearEstadoLegible,
  humanizarTextoConEnums,
} from "../estado-legible";

describe("estado-legible", () => {
  it("formatea estados conocidos y desconocidos sin exponer enums crudos", () => {
    expect(formatearEstadoLegible("DERIVADO_CUADRANTE")).toBe("Derivado a Cuadrante");
    expect(formatearEstadoLegible("NO_ABORDABLE")).toBe("No Abordable");
    expect(formatearEstadoLegible("DISPONIBLE")).toBe("Disponible");
    expect(formatearEstadoLegible("ESTADO_FUTURO")).toBe("Estado futuro");
    expect(formatearEstadoLegible(null)).toBe("Desconocido");
  });

  it("humaniza enums embebidos en mensajes y descripciones", () => {
    expect(
      humanizarTextoConEnums(
        "El incidente ha vuelto a estado 'DERIVADO_CUADRANTE' con prioridad ALTA y terreno INACCESIBLE."
      )
    ).toBe(
      "El incidente ha vuelto a estado Derivado a Cuadrante con prioridad Alta y terreno Inaccesible."
    );
    expect(
      humanizarTextoConEnums("Incidente marcado como NO_ABORDABLE (EN_CURSO)")
    ).toBe("Incidente marcado como No Abordable (En curso)");
  });
});
