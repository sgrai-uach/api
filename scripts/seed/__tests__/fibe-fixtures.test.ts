import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DatosFichaFibeSchema } from "../../../src/modules/eventos-atp/fibe.schema";
import { construirDatosFibeSeed } from "../fibe-fixtures";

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

  it("todos los archivos de seed cumplen formato canónico sin RUTs con puntos ni teléfonos con espacios", () => {
    const apiRoot = path.resolve(__dirname, "../../..");
    const seedFiles = [
      "scripts/seed/callcenter-avisos.ts",
      "scripts/seed/h25.ts",
      "scripts/seed/h38.ts",
      "scripts/seed/h41.ts",
      "scripts/seed/h46.ts",
      "scripts/seed/h72.ts",
      "scripts/seed/lideres-cuadrante.ts",
      "scripts/seed-estados-incidentes.ts",
      "scripts/seed-h21.ts",
      "scripts/seed-h71.ts",
      "scripts/seed-patrullas.ts",
      "src/lib/db/seed-kanban.ts",
    ];

    for (const rel of seedFiles) {
      const content = fs.readFileSync(path.join(apiRoot, rel), "utf8");
      expect(content, `${rel} no debe contener RUTs con puntos`).not.toMatch(
        /['"]\d{1,2}\.\d{3}\.\d{3}-[\dkK]['"]/
      );
      expect(content, `${rel} no debe contener teléfonos '+56 '` ).not.toMatch(
        /['"]\+56\s/
      );
    }
  });
});
