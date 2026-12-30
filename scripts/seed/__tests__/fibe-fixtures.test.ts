import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DatosFichaFibeSchema } from "../../../src/modules/eventos-atp/fibe.schema";
import {
  validarRutChileno,
  validarTelefonoChileno,
} from "../../../src/lib/shared/chilean-formats";
import { construirDatosFibeSeed } from "../fibe-fixtures";

function listarArchivosTsSeeds(dir: string): string[] {
  const resultado: string[] = [];
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const completa = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      if (entrada.name === "__tests__") continue;
      resultado.push(...listarArchivosTsSeeds(completa));
    } else if (entrada.isFile() && entrada.name.endsWith(".ts")) {
      resultado.push(completa);
    }
  }
  return resultado;
}

describe("seed/fibe-fixtures & formato canónico en seeds", () => {
  it("construirDatosFibeSeed genera payloads válidos para DatosFichaFibeSchema en todos los niveles", () => {
    for (const nivel of [
      "NO_AFECTADA",
      "POCO_AFECTADA",
      "MEDIANAMENTE_AFECTADA",
      "MUY_AFECTADA",
      "DESTRUIDA",
    ] as const) {
      const datos = construirDatosFibeSeed({
        nombreEmergencia: "Emergencia Test",
        calle: "Av. Simpson",
        numero: "450",
        encuestadoNombre: "Luis Hernández",
        encuestadoRut: "16222333-K",
        encuestadorNombre: "Claudia Rojas",
        encuestadorRut: "17444555-9",
        afectacionVivienda: nivel,
        cantidadIntegrantes: 3,
      });

      expect(() => DatosFichaFibeSchema.parse(datos)).not.toThrow();
    }
  });

  it("construirDatosFibeSeed genera fechas dinámicas e integrantes coherentes para tamaños 1 a 6", () => {
    for (let cantidad = 1; cantidad <= 6; cantidad++) {
      const datos = construirDatosFibeSeed({
        nombreEmergencia: "Emergencia Dinámica",
        calle: "Av. Alemania",
        numero: "120",
        encuestadoNombre: "Rosa Cárcamo Muñoz",
        encuestadoRut: "14555111-0",
        encuestadorNombre: "Claudia Rojas",
        encuestadorRut: "17444555-9",
        afectacionVivienda: "MEDIANAMENTE_AFECTADA",
        cantidadIntegrantes: cantidad,
      });

      expect(() => DatosFichaFibeSchema.parse(datos)).not.toThrow();
      expect(datos.composicionHogar.integrantes).toHaveLength(cantidad);
      expect(datos.encabezado.fechaEvento).not.toBe("2026-10-05");
      expect(datos.encabezado.fechaEncuestaje).not.toBe("2026-10-06");
      expect(datos.encabezado.fechaDigitacion).not.toBe("2026-10-06");

      const conyuges = datos.composicionHogar.integrantes.filter(
        (i) => i.parentesco === "Cónyuge / Pareja"
      );
      expect(conyuges.length).toBeLessThanOrEqual(1);
    }
  });

  it("todos los archivos de seed cumplen formato canónico, Módulo 11 y E.164", () => {
    const apiRoot = path.resolve(__dirname, "../../..");
    const seedFiles = [
      ...listarArchivosTsSeeds(path.join(apiRoot, "scripts")),
      path.join(apiRoot, "src/lib/db/seed-kanban.ts"),
    ];

    for (const fullPath of seedFiles) {
      const rel = path.relative(apiRoot, fullPath);
      const content = fs.readFileSync(fullPath, "utf8");

      expect(content, `${rel} no debe contener RUTs con puntos`).not.toMatch(
        /['"]\d{1,2}\.\d{3}\.\d{3}-[\dkK]['"]/
      );
      expect(content, `${rel} no debe contener teléfonos '+56 '`).not.toMatch(
        /['"]\+56\s/
      );

      for (const match of content.matchAll(/['"](\d{7,8}-[\dkK])['"]/g)) {
        const rut = match[1];
        expect(validarRutChileno(rut), `${rel}: RUT inválido '${rut}'`).toBe(true);
      }

      for (const match of content.matchAll(/['"](\+56\d{8,10})['"]/g)) {
        const telefono = match[1];
        expect(
          validarTelefonoChileno(telefono),
          `${rel}: teléfono inválido '${telefono}'`
        ).toBe(true);
      }
    }
  });
});
