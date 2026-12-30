/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BadRequestError } from "@/modules/seguridad/errors";
import {
  obtenerHitosPorMisionIdRepo,
  registrarHitoMisionEnTrx,
} from "../mision-hito.repository";

function crearMockExecutor(config: {
  misionExiste?: boolean;
  filasHitos?: any[];
  hitoInsertado?: any;
  usuarioRegistrador?: any;
}) {
  const orderByMock = vi.fn();

  const selectFromMock = vi.fn((tabla: string) => {
    if (tabla === "mision") {
      return {
        select: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            executeTakeFirst: vi
              .fn()
              .mockResolvedValue(
                config.misionExiste ? { id: "60000000-0000-4000-8000-000000000001" } : undefined
              ),
          }),
        }),
      };
    }

    if (tabla === "mision_hito") {
      const chain: any = {
        leftJoin: vi.fn(() => chain),
        select: vi.fn(() => chain),
        where: vi.fn(() => chain),
        orderBy: orderByMock.mockImplementation(() => chain),
        execute: vi.fn().mockResolvedValue(config.filasHitos ?? []),
      };
      return chain;
    }

    if (tabla === "usuario") {
      const chain: any = {
        leftJoin: vi.fn(() => chain),
        select: vi.fn(() => chain),
        where: vi.fn(() => chain),
        executeTakeFirst: vi.fn().mockResolvedValue(config.usuarioRegistrador),
      };
      return chain;
    }

    return {};
  });

  const valuesMock = vi.fn().mockReturnValue({
    returningAll: vi.fn().mockReturnValue({
      executeTakeFirstOrThrow: vi.fn().mockResolvedValue(config.hitoInsertado),
    }),
  });

  const insertIntoMock = vi.fn().mockReturnValue({
    values: valuesMock,
  });

  return {
    executor: {
      selectFrom: selectFromMock,
      insertInto: insertIntoMock,
    } as any,
    orderByMock,
    valuesMock,
    insertIntoMock,
  };
}

describe("MisionHito Repository (HU-23)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";
  const usuarioId = "00000000-0000-4000-8000-000000000003";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe retornar null si la misión no existe", async () => {
    const { executor } = crearMockExecutor({ misionExiste: false });
    const resultado = await obtenerHitosPorMisionIdRepo(misionId, executor);
    expect(resultado).toBeNull();
  });

  it("debe retornar array vacío si la misión existe pero no tiene hitos", async () => {
    const { executor, orderByMock } = crearMockExecutor({
      misionExiste: true,
      filasHitos: [],
    });

    const resultado = await obtenerHitosPorMisionIdRepo(misionId, executor);

    expect(resultado).toEqual([]);
    expect(orderByMock).toHaveBeenNthCalledWith(1, "mision_hito.creado_en", "asc");
    expect(orderByMock).toHaveBeenNthCalledWith(2, "mision_hito.id", "asc");
  });

  it("debe consultar hitos ordenados cronológicamente por (creado_en ASC, id ASC)", async () => {
    const filas = [
      {
        id: "70000000-0000-4000-8000-000000000001",
        mision_id: misionId,
        hito: "DESPACHADA",
        descripcion: "Misión despachada",
        registrado_por_id: usuarioId,
        latitud: null,
        longitud: null,
        metadatos: null,
        creado_en: new Date("2026-11-30T15:00:00.000Z"),
        registrador_nombre: "Encargado Central",
        registrador_email: "encargado@valdivia.cl",
        registrador_rol_nombre: "Encargado",
      },
      {
        id: "70000000-0000-4000-8000-000000000002",
        mision_id: misionId,
        hito: "MISION_ACEPTADA",
        descripcion: "Misión aceptada",
        registrado_por_id: usuarioId,
        latitud: "-39.8195880",
        longitud: "-73.2452090",
        metadatos: null,
        creado_en: new Date("2026-11-30T15:00:00.000Z"),
        registrador_nombre: "Patrullero Jefe",
        registrador_email: "patrulla@valdivia.cl",
        registrador_rol_nombre: "Patrulla Verificadora",
      },
    ];

    const { executor, orderByMock } = crearMockExecutor({
      misionExiste: true,
      filasHitos: filas,
    });

    const resultado = await obtenerHitosPorMisionIdRepo(misionId, executor);

    expect(resultado).toHaveLength(2);
    expect(resultado?.[0].hito).toBe("DESPACHADA");
    expect(resultado?.[1].latitud).toBe("-39.8195880");
    expect(orderByMock).toHaveBeenNthCalledWith(1, "mision_hito.creado_en", "asc");
    expect(orderByMock).toHaveBeenNthCalledWith(2, "mision_hito.id", "asc");
  });

  it("debe insertar hito en UPPER_SNAKE_CASE y resolver datos del registrador dentro de trx", async () => {
    const fecha = new Date("2026-11-30T18:00:00.000Z");
    const { executor, insertIntoMock, valuesMock } = crearMockExecutor({
      hitoInsertado: {
        id: "70000000-0000-4000-8000-000000000010",
        mision_id: misionId,
        hito: "LLEGADA_TERRENO",
        descripcion: "Cuadrilla arriba al punto de emergencia",
        registrado_por_id: usuarioId,
        latitud: "-39.81422",
        longitud: "-73.24589",
        metadatos: { precision: 8 },
        creado_en: fecha,
      },
      usuarioRegistrador: {
        nombre: "Carlos Gómez",
        email: "carlos.gomez@valdivia.cl",
        rol_nombre: "Delegado de Cuadrilla",
      },
    });

    const fila = await registrarHitoMisionEnTrx(executor, {
      misionId,
      hito: "llegada_terreno",
      descripcion: "  Cuadrilla arriba al punto de emergencia  ",
      registradoPorId: usuarioId,
      latitud: -39.81422,
      longitud: -73.24589,
      metadatos: { precision: 8 },
    });

    expect(insertIntoMock).toHaveBeenCalledWith("mision_hito");
    expect(valuesMock).toHaveBeenCalledWith({
      mision_id: misionId,
      hito: "LLEGADA_TERRENO",
      descripcion: "Cuadrilla arriba al punto de emergencia",
      registrado_por_id: usuarioId,
      latitud: -39.81422,
      longitud: -73.24589,
      metadatos: JSON.stringify({ precision: 8 }),
    });
    expect(fila.registrador_nombre).toBe("Carlos Gómez");
    expect(fila.registrador_rol_nombre).toBe("Delegado de Cuadrilla");
  });

  it("debe lanzar BadRequestError si se proporciona latitud sin longitud", async () => {
    const { executor } = crearMockExecutor({});

    await expect(
      registrarHitoMisionEnTrx(executor, {
        misionId,
        hito: "LLEGADA_TERRENO",
        descripcion: "Llegada con coordenadas incompletas",
        latitud: -39.81422,
      })
    ).rejects.toThrow(BadRequestError);
  });
});
