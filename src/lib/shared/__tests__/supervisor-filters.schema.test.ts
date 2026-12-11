import { describe, expect, it } from "vitest";
import {
  FiltrosSupervisorQuerySchema,
  MAX_DIAS_RANGO_FECHAS_SUPERVISOR,
  esFechaCalendarioIsoValida,
  normalizarQueryParams,
  sanitizarPatronBusquedaIlike,
} from "../supervisor-filters.schema";

describe("supervisor-filters.schema (H51)", () => {
  it("valida fechas calendario ISO reales y rechaza fechas inexistentes", () => {
    expect(esFechaCalendarioIsoValida("2026-10-01")).toBe(true);
    expect(esFechaCalendarioIsoValida("2024-02-29")).toBe(true);
    expect(esFechaCalendarioIsoValida("2026-02-29")).toBe(false);
    expect(esFechaCalendarioIsoValida("2026-02-30")).toBe(false);
    expect(esFechaCalendarioIsoValida("2026-13-01")).toBe(false);
    expect(esFechaCalendarioIsoValida("01-10-2026")).toBe(false);
  });

  it("sanitiza comodines especiales de PostgreSQL ILIKE (\\, % y _)", () => {
    expect(sanitizarPatronBusquedaIlike("  100%_valdivia\\test  ")).toBe(
      "100\\%\\_valdivia\\\\test"
    );
  });

  it("acepta una combinación completa válida de filtros homogéneos", () => {
    const resultado = FiltrosSupervisorQuerySchema.safeParse({
      delegacionId: "30000000-0000-4000-8000-000000000001",
      estado: "EN_CURSO",
      fechaDesde: "2026-10-01",
      fechaHasta: "2026-10-31",
      eventoAtpId: "50000000-0000-4000-8000-000000000001",
      busqueda: "  Picarte ",
    });

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.busqueda).toBe("Picarte");
    }
  });

  it("rechaza fechaDesde posterior a fechaHasta", () => {
    const resultado = FiltrosSupervisorQuerySchema.safeParse({
      fechaDesde: "2026-11-15",
      fechaHasta: "2026-11-01",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0]?.path).toEqual(["fechaDesde"]);
      expect(resultado.error.issues[0]?.message).toContain("posterior");
    }
  });

  it(`rechaza rangos superiores a ${MAX_DIAS_RANGO_FECHAS_SUPERVISOR} días`, () => {
    const resultado = FiltrosSupervisorQuerySchema.safeParse({
      fechaDesde: "2025-01-01",
      fechaHasta: "2026-01-03",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0]?.path).toEqual(["fechaHasta"]);
      expect(resultado.error.issues[0]?.message).toContain("366");
    }
  });

  it("rechaza UUIDs inválidos en delegacionId y eventoAtpId", () => {
    const resultado = FiltrosSupervisorQuerySchema.safeParse({
      delegacionId: "no-uuid",
      eventoAtpId: "1234",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      const campos = resultado.error.issues.map((i) => i.path.join("."));
      expect(campos).toContain("delegacionId");
      expect(campos).toContain("eventoAtpId");
    }
  });

  it("BUG-H51-API-03: normalizarQueryParams omite vacíos o espacios y recorta valores", () => {
    const sp = new URLSearchParams(
      "delegacionId=&estado=%20%20&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20Picarte%20&extra=1"
    );
    expect(normalizarQueryParams(sp)).toEqual({
      busqueda: "Picarte",
      extra: "1",
    });
    expect(normalizarQueryParams(sp, ["delegacionId", "busqueda"])).toEqual({
      busqueda: "Picarte",
    });
  });
});
