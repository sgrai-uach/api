import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  registrarEmpleado,
  CuadranteReglaRolError,
} from "../services/registrar-empleado.service";
import { actualizarEmpleado } from "../services/actualizar-empleado.service";

vi.mock("@/lib/logging/security-logger", () => ({
  registrarAuditoriaSeguridad: vi.fn().mockResolvedValue(undefined),
}));

function crearTrxMock(respuestas: Array<{ executeTakeFirst?: unknown; execute?: unknown[] }>) {
  let idx = 0;
  const builder = (): Record<string, unknown> => {
    const actual = respuestas[idx] ?? {};
    const chain: Record<string, unknown> = {
      selectFrom: vi.fn(() => {
        idx += 1;
        return crearChain(respuestas[idx - 1] ?? {});
      }),
      insertInto: vi.fn(() => {
        idx += 1;
        return crearChain(respuestas[idx - 1] ?? {});
      }),
      updateTable: vi.fn(() => {
        idx += 1;
        return crearChain(respuestas[idx - 1] ?? {});
      }),
      deleteFrom: vi.fn(() => {
        idx += 1;
        return crearChain(respuestas[idx - 1] ?? {});
      }),
    };
    void actual;
    return chain;
  };

  function crearChain(resp: { executeTakeFirst?: unknown; execute?: unknown[] }) {
    const chain: Record<string, unknown> = {
      select: vi.fn(() => chain),
      selectAll: vi.fn(() => chain),
      innerJoin: vi.fn(() => chain),
      leftJoin: vi.fn(() => chain),
      where: vi.fn(() => chain),
      values: vi.fn(() => chain),
      set: vi.fn(() => chain),
      returning: vi.fn(() => chain),
      executeTakeFirst: vi.fn(async () => resp.executeTakeFirst),
      executeTakeFirstOrThrow: vi.fn(async () => resp.executeTakeFirst),
      execute: vi.fn(async () => resp.execute ?? []),
    };
    return chain;
  }

  return builder();
}

describe("Reglas territoriales de roles globales (es_global) en empleados", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rechaza registrar un funcionario con rol global si se intenta asignar un cuadrante", async () => {
    const trxMock = crearTrxMock([
      { executeTakeFirst: undefined }, // rut no existe
      { executeTakeFirst: undefined }, // email no existe
      { executeTakeFirst: { id: "rol-enc", codigo: "ENCARGADO", nombre: "Encargado", es_global: true } }, // rol global
    ]);

    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (fn: (trx: unknown) => Promise<unknown>) => fn(trxMock),
    } as never);

    await expect(
      registrarEmpleado(
        {
          rut: "12345678-5",
          nombres: "Juan",
          apellidos: "Pérez",
          email: "juan.perez@valdivia.cl",
          telefono: "+56912345678",
          password: "PasswordSegura1!",
          rol_id: "20000000-0000-4000-8000-000000000003",
          cuadrante_id: "30000000-0000-4000-8000-000000000001",
          activo: true,
        },
        "00000000-0000-4000-8000-000000000001"
      )
    ).rejects.toThrow(CuadranteReglaRolError);
  });

  it("exige cuadrante al actualizar un funcionario pasando de un rol global a uno no global", async () => {
    const trxMock = crearTrxMock([
      { executeTakeFirst: undefined }, // personal por id no existe
      { executeTakeFirst: { id: "usr-1" } }, // usuario existe
      { executeTakeFirst: undefined }, // personal por usuario_id no existe
      {
        executeTakeFirst: {
          id: "usr-1",
          activo: true,
          estado_operativo: "disponible",
          fecha_salida: null,
          cuadrante_id: null,
          rol_id: "20000000-0000-4000-8000-000000000003",
        },
      }, // estado actual sin cuadrante
      { executeTakeFirst: { id: "rol-lider", codigo: "LIDER_CUADRANTE", es_global: false } }, // rol destino no global
    ]);

    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (fn: (trx: unknown) => Promise<unknown>) => fn(trxMock),
    } as never);

    await expect(
      actualizarEmpleado(
        "usr-1",
        {
          rol_id: "20000000-0000-4000-8000-000000000006",
          cuadrante_id: null,
        },
        "00000000-0000-4000-8000-000000000001"
      )
    ).rejects.toThrow(CuadranteReglaRolError);
  });
});
