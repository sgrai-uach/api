import { describe, it, expect, vi } from "vitest";
import type { Kysely } from "kysely";
import { up, down } from "../089_estandarizacion_integral_cuadrantes";

function crearMockDb() {
  const queries: string[] = [];
  const mockDb = {
    getExecutor: () => ({
      transformQuery: (node: unknown) => node,
      compileQuery: (node: unknown) => {
        const sqlText =
          typeof node === "object" && node !== null && "sql" in node
            ? String((node as { sql: string }).sql)
            : JSON.stringify(node);
        queries.push(sqlText);
        return { sql: sqlText, parameters: [], query: node };
      },
      executeQuery: vi.fn().mockResolvedValue({ rows: [] }),
    }),
  } as unknown as Kysely<unknown>;

  return { mockDb, queries };
}

describe("Migración 089 - Estandarización integral a cuadrante", () => {
  it("debe dropear vistas antes de renombrar, añadir color/textura y recrear vistas", async () => {
    const { mockDb, queries } = crearMockDb();
    await up(mockDb);

    const unido = queries.join("\n");
    expect(unido).toContain("DROP VIEW IF EXISTS delegaciones");
    expect(unido).toContain("ALTER TABLE delegacion RENAME TO cuadrante");
    expect(unido).toContain("ADD COLUMN IF NOT EXISTS color VARCHAR(7)");
    expect(unido).toContain("ADD COLUMN IF NOT EXISTS textura VARCHAR(30)");
    expect(unido).toContain("CREATE OR REPLACE VIEW cuadrantes AS SELECT * FROM cuadrante");
    expect(unido).toContain("Líder de Cuadrante");
  });

  it("debe revertir constraints y columnas de color/textura en down()", async () => {
    const { mockDb, queries } = crearMockDb();
    await down(mockDb);

    const unido = queries.join("\n");
    expect(unido).toContain("DROP CONSTRAINT IF EXISTS chk_cuadrante_textura_valida");
    expect(unido).toContain("DROP COLUMN IF EXISTS color");
  });
});
