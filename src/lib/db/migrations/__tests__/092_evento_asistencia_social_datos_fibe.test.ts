import { describe, it, expect, vi } from "vitest";
import { up, down } from "../092_evento_asistencia_social_datos_fibe";

describe("Migración 092 - datos_fibe en evento_asistencia_social", () => {
  it("agrega columna datos_fibe JSONB en up() y la revierte en down()", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [] });
    const dbMock = {
      executeQuery: execute,
      getExecutor: () => ({
        executeQuery: execute,
        transformQuery: (node: unknown) => node,
        compileQuery: (node: unknown) => ({ sql: String(node), parameters: [], query: node }),
        withPlugin: () => dbMock,
      }),
    };

    await up(dbMock as never);
    expect(execute).toHaveBeenCalledTimes(1);
    const sqlUp = JSON.stringify(execute.mock.calls[0]);
    expect(sqlUp).toContain("datos_fibe");
    expect(sqlUp).toContain("JSONB");

    await down(dbMock as never);
    expect(execute).toHaveBeenCalledTimes(2);
    const sqlDown = JSON.stringify(execute.mock.calls[1]);
    expect(sqlDown).toContain("DROP COLUMN IF EXISTS datos_fibe");
  });
});
