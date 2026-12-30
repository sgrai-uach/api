import { describe, it, expect } from "vitest";
import {
  CasoSocialIdParamSchema,
  FinalizarCasoSocialInputSchema,
} from "../asistencia-social.schema";

describe("asistencia-social.schema - Cierre de caso social (H72)", () => {
  it("debe aceptar un cierre con estado FINALIZADO y sin observaciones", () => {
    const parsed = FinalizarCasoSocialInputSchema.safeParse({
      estado: "FINALIZADO",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.observacionesCierre).toBeUndefined();
    }
  });

  it("debe recortar los espacios del resumen de dictamen final", () => {
    const parsed = FinalizarCasoSocialInputSchema.safeParse({
      estado: "FINALIZADO",
      observacionesCierre: "  Se entrega kit de emergencia.  ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.observacionesCierre).toBe("Se entrega kit de emergencia.");
    }
  });

  it("debe rechazar un estado distinto de FINALIZADO", () => {
    const parsed = FinalizarCasoSocialInputSchema.safeParse({
      estado: "DESCARTADO",
    });

    expect(parsed.success).toBe(false);
  });

  it("debe rechazar un resumen de dictamen superior a 2000 caracteres", () => {
    const parsed = FinalizarCasoSocialInputSchema.safeParse({
      estado: "FINALIZADO",
      observacionesCierre: "a".repeat(2001),
    });

    expect(parsed.success).toBe(false);
  });

  it("debe validar el identificador de ruta como UUID", () => {
    expect(CasoSocialIdParamSchema.safeParse("no-es-uuid").success).toBe(false);
    expect(
      CasoSocialIdParamSchema.safeParse(
        "70000000-0000-4000-8000-000000000001"
      ).success
    ).toBe(true);
  });
});
