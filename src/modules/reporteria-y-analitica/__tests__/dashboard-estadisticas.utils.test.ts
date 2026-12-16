import { describe, it, expect } from "vitest";
import {
  calcularPorcentaje,
  calcularPromedioPonderado,
  calcularRangoPorPeriodo,
  determinarEstadoOperativoRecursoDashboard,
  generarMesesEnRango,
  resolverRangoTemporalDashboard,
} from "../dashboard-estadisticas.utils";

describe("dashboard-estadisticas.utils (H45)", () => {
  describe("calcularRangoPorPeriodo", () => {
    it("debe calcular mes_actual desde el día 01 hasta la fecha de referencia", () => {
      expect(calcularRangoPorPeriodo("mes_actual", "2026-12-07")).toEqual({
        fechaDesde: "2026-12-01",
        fechaHasta: "2026-12-07",
      });
    });

    it("debe calcular trimestre manejando correctamente el cruce de año", () => {
      expect(calcularRangoPorPeriodo("trimestre", "2026-01-15")).toEqual({
        fechaDesde: "2025-11-01",
        fechaHasta: "2026-01-15",
      });

      expect(calcularRangoPorPeriodo("trimestre", "2026-12-07")).toEqual({
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-12-07",
      });
    });

    it("debe calcular anio desde el 1 de enero del año en curso", () => {
      expect(calcularRangoPorPeriodo("anio", "2026-12-07")).toEqual({
        fechaDesde: "2026-01-01",
        fechaHasta: "2026-12-07",
      });
    });
  });

  describe("resolverRangoTemporalDashboard", () => {
    const fechaFija = new Date("2026-12-07T15:00:00.000Z");

    it("debe usar mes_actual por defecto cuando no se envían parámetros", () => {
      expect(resolverRangoTemporalDashboard({}, fechaFija)).toEqual({
        periodo: "mes_actual",
        fechaDesde: "2026-12-01",
        fechaHasta: "2026-12-07",
      });
    });

    it("debe respetar periodo='trimestre' cuando no hay fechas explícitas", () => {
      expect(
        resolverRangoTemporalDashboard({ periodo: "trimestre" }, fechaFija)
      ).toEqual({
        periodo: "trimestre",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-12-07",
      });
    });

    it("debe marcar como personalizado cuando las fechas no coinciden con un preset", () => {
      expect(
        resolverRangoTemporalDashboard(
          { fechaDesde: "2026-09-10", fechaHasta: "2026-10-20" },
          fechaFija
        )
      ).toEqual({
        periodo: "personalizado",
        fechaDesde: "2026-09-10",
        fechaHasta: "2026-10-20",
      });
    });
  });

  describe("generarMesesEnRango", () => {
    it("debe generar todos los meses consecutivos incluyendo cruce de año", () => {
      expect(generarMesesEnRango("2025-11-15", "2026-02-03")).toEqual([
        { mes: "2025-11", etiqueta: "Nov 2025" },
        { mes: "2025-12", etiqueta: "Dic 2025" },
        { mes: "2026-01", etiqueta: "Ene 2026" },
        { mes: "2026-02", etiqueta: "Feb 2026" },
      ]);
    });
  });

  describe("calcularPorcentaje y calcularPromedioPonderado", () => {
    it("debe evitar división por cero en calcularPorcentaje", () => {
      expect(calcularPorcentaje(5, 0)).toBe(0);
      expect(calcularPorcentaje(2, 3, 1)).toBe(66.7);
    });

    it("debe calcular promedio ponderado por tamaño de muestra e ignorar nulos", () => {
      const promedio = calcularPromedioPonderado([
        { promedio: 20, cantidad: 10 },
        { promedio: 50, cantidad: 2 },
        { promedio: null, cantidad: 5 },
      ]);
      // (20*10 + 50*2) / 12 = 300 / 12 = 25
      expect(promedio).toBe(25);
      expect(calcularPromedioPonderado([{ promedio: null, cantidad: 0 }])).toBeNull();
    });
  });

  describe("determinarEstadoOperativoRecursoDashboard", () => {
    it("debe detectar BAJO_STOCK cuando el disponible es menor o igual al mínimo", () => {
      expect(determinarEstadoOperativoRecursoDashboard("DISPONIBLE", 40, 32, 10)).toBe(
        "BAJO_STOCK"
      );
      expect(determinarEstadoOperativoRecursoDashboard("DISPONIBLE", 40, 10, 10)).toBe(
        "DISPONIBLE"
      );
    });
  });
});
