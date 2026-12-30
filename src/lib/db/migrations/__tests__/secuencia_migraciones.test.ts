import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Secuencia contigua de migraciones Kysely", () => {
  const migrationsDir = path.resolve(__dirname, "..");

  it("mantiene numeración estrictamente contigua 001..N sin saltos ni sufijos duplicados", () => {
    const archivos = fs
      .readdirSync(migrationsDir)
      .filter((archivo) => archivo.endsWith(".ts"))
      .sort();

    expect(archivos.length).toBeGreaterThanOrEqual(81);

    const sufijosVistos = new Set<string>();

    archivos.forEach((archivo, indice) => {
      const match = /^(\d{3})_([a-z0-9_]+)\.ts$/.exec(archivo);
      expect(match, `Nombre de migración inválido: ${archivo}`).not.toBeNull();

      const numeroEsperado = String(indice + 1).padStart(3, "0");
      expect(match![1]).toBe(numeroEsperado);

      const sufijo = match![2];
      expect(sufijosVistos.has(sufijo), `Sufijo duplicado: ${sufijo}`).toBe(false);
      sufijosVistos.add(sufijo);
    });
  });
});
