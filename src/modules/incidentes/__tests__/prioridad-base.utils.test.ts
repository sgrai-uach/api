import { describe, it, expect } from "vitest";
import { calcularPrioridadBaseGrupoFamiliar } from "../prioridad-base.utils";

describe("calcularPrioridadBaseGrupoFamiliar", () => {
  it("asigna prioridad BAJA para grupo pequeño sin factores de riesgo", () => {
    const res = calcularPrioridadBaseGrupoFamiliar({
      tamanoGrupoFamiliar: 2,
      adultosMayores: 0,
      ninos: 0,
      personasConDiscapacidad: 0,
      personasPostradas: false,
      viviendaAfectada: false,
    });
    expect(res.puntaje).toBe(1);
    expect(res.prioridadBase).toBe("BAJA");
  });

  it("asigna prioridad MEDIA cuando hay niños y grupo mediano", () => {
    const res = calcularPrioridadBaseGrupoFamiliar({
      tamanoGrupoFamiliar: 4,
      adultosMayores: 0,
      ninos: 2,
      personasConDiscapacidad: 0,
      personasPostradas: false,
      viviendaAfectada: false,
    });
    expect(res.puntaje).toBe(3);
    expect(res.prioridadBase).toBe("MEDIA");
  });

  it("asigna prioridad ALTA con adultos mayores, discapacidad y vivienda afectada", () => {
    const res = calcularPrioridadBaseGrupoFamiliar({
      tamanoGrupoFamiliar: 3,
      adultosMayores: 1,
      ninos: 0,
      personasConDiscapacidad: 1,
      personasPostradas: false,
      viviendaAfectada: false,
    });
    expect(res.puntaje).toBe(7);
    expect(res.prioridadBase).toBe("ALTA");
  });

  it("asigna prioridad CRITICA cuando hay persona postrada + discapacidad + vivienda afectada", () => {
    const res = calcularPrioridadBaseGrupoFamiliar({
      tamanoGrupoFamiliar: 6,
      adultosMayores: 2,
      ninos: 1,
      personasConDiscapacidad: 1,
      personasPostradas: true,
      viviendaAfectada: true,
    });
    expect(res.puntaje).toBeGreaterThanOrEqual(10);
    expect(res.prioridadBase).toBe("CRITICA");
  });
});
