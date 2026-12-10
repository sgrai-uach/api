import { describe, it, expect, vi, beforeEach } from "vitest";
import { reportarLlegadaCuadrillaRepo } from "../mision.repository";
import { db } from "@/lib/db";
import { ConflictError, ForbiddenError, NotFoundError } from "@/modules/seguridad/errors";

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
  },
}));

describe("Mision Repository - reportarLlegadaCuadrillaRepo (HU-42)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";
  const usuarioId = "00000000-0000-4000-8000-000000000010";
  const cuadrillaId = "c0000000-0000-4000-8000-000000000001";
  const incidenteId = "70000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function crearMockTrx(config: {
    mision?: Record<string, unknown> | undefined;
    hitoPrevio?: Record<string, unknown> | undefined;
    hitoInsertado?: Record<string, unknown>;
    integrantes?: Array<{ personal_id: string }>;
    numUpdatedRows?: bigint;
    usuario?: { id: string; nombre: string } | undefined;
  }) {
    const misionChain = {
      leftJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      forUpdate: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(async () => config.mision),
    };

    const cuadrillaPersonalChain = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn(async () => config.integrantes ?? []),
    };

    const updateChains: Record<
      string,
      { set: ReturnType<typeof vi.fn>; where: ReturnType<typeof vi.fn>; execute: ReturnType<typeof vi.fn> }
    > = {};

    const trx = {
      selectFrom: vi.fn((table: string) => {
        if (table === "mision") {
          return misionChain;
        }
        if (table === "mision_hito") {
          return {
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            executeTakeFirst: vi.fn(async () => config.hitoPrevio),
          };
        }
        if (table === "cuadrilla_personal") {
          return cuadrillaPersonalChain;
        }
        if (table === "usuario") {
          return {
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            executeTakeFirst: vi.fn(async () => config.usuario),
          };
        }
        return {};
      }),
      insertInto: vi.fn(() => ({
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockReturnThis(),
        executeTakeFirstOrThrow: vi.fn(async () => config.hitoInsertado),
      })),
      updateTable: vi.fn((table: string) => {
        const chain = {
          set: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          execute: vi.fn(async () => []),
          executeTakeFirst: vi.fn(async () => ({
            numUpdatedRows: table === "personal" ? (config.numUpdatedRows ?? BigInt(1)) : BigInt(1),
          })),
        };
        updateChains[table] = chain;
        return chain;
      }),
    };

    vi.mocked(db.transaction).mockReturnValue({
      execute: async <T>(cb: (t: unknown) => Promise<T>) => cb(trx),
    } as never);

    return { trx, misionChain, cuadrillaPersonalChain, updateChains };
  }

  it("debe bloquear solo la tabla 'mision', sincronizar cuadrilla/incidente desde DESPACHADA y filtrar integrantes activos", async () => {
    const now = new Date("2026-11-22T23:00:00.000Z");
    const { misionChain, cuadrillaPersonalChain, updateChains } = crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "DESPACHADA",
        tipo_mision: "ATENCION_CUADRILLA",
        prioridad: "ALTA",
        cuadrilla_id: cuadrillaId,
        incidente_id: incidenteId,
        fecha_inicio: null,
        usuario_delegado_id: usuarioId,
        cuadrilla_nombre: "Cuadrilla Sur 1",
        cuadrilla_estado: "DISPONIBLE",
        cuadrilla_activo: true,
        cuadrilla_eliminado_en: null,
        incidente_codigo: "INC-2026-0042",
        incidente_estado: "EN_ATENCION",
        incidente_prioridad: "CRITICA",
      },
      hitoPrevio: undefined,
      hitoInsertado: {
        id: "hito-1",
        mision_id: misionId,
        hito: "LLEGADA_TERRENO",
        descripcion: "Llegada a terreno reportada. En punto.",
        latitud: -39.8142,
        longitud: -73.2459,
        registrado_por_id: usuarioId,
        creado_en: now,
      },
      integrantes: [{ personal_id: "pers-1" }],
      numUpdatedRows: BigInt(2),
      usuario: { id: usuarioId, nombre: "Carlos Muñoz" },
    });

    const resultado = await reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
      latitud: -39.8142,
      longitud: -73.2459,
      observaciones: "En punto.",
    });

    expect(misionChain.forUpdate).toHaveBeenCalledWith("mision");
    expect(cuadrillaPersonalChain.where).toHaveBeenCalledWith("cuadrilla_id", "=", cuadrillaId);
    expect(cuadrillaPersonalChain.where).toHaveBeenCalledWith("activo", "=", true);
    expect(cuadrillaPersonalChain.where).toHaveBeenCalledWith("desvinculado_en", "is", null);

    expect(updateChains.cuadrilla?.set).toHaveBeenCalledWith(
      expect.objectContaining({ estado: "EN_MISION" })
    );
    expect(updateChains.incidente?.set).toHaveBeenCalledWith(
      expect.objectContaining({ estado: "EN_ATENCION" })
    );
    expect(updateChains.personal?.where).toHaveBeenCalledWith(
      "usuario_id",
      "in",
      expect.anything()
    );

    expect(resultado.hito.hito).toBe("LLEGADA_TERRENO");
    expect(resultado.hito.estadoMision).toBe("EN_CURSO");
    expect(resultado.hito.miembrosActualizados).toBe(2);
    expect(resultado.mision).toEqual({
      id: misionId,
      codigo: "MIS-2026-0042",
      estado: "EN_CURSO",
      tipoMision: "ATENCION_CUADRILLA",
      cuadrillaId,
      cuadrillaNombre: "Cuadrilla Sur 1",
      incidenteId,
      incidenteCodigo: "INC-2026-0042",
      prioridad: "CRITICA",
      fechaInicio: now.toISOString(),
    });
  });

  it("debe lanzar NotFoundError si la misión no existe", async () => {
    crearMockTrx({ mision: undefined });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("debe lanzar ForbiddenError si el usuario no es el delegado ni administrador", async () => {
    crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "DESPACHADA",
        tipo_mision: "ATENCION_CUADRILLA",
        cuadrilla_id: cuadrillaId,
        fecha_inicio: null,
        usuario_delegado_id: "otro-usuario-id",
        cuadrilla_nombre: "Cuadrilla Sur 1",
      },
    });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("debe lanzar ConflictError si la cuadrilla fue dada de baja o está desactivada (ICS)", async () => {
    crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "DESPACHADA",
        tipo_mision: "ATENCION_CUADRILLA",
        cuadrilla_id: cuadrillaId,
        fecha_inicio: null,
        usuario_delegado_id: usuarioId,
        cuadrilla_nombre: "Cuadrilla Sur 1",
        cuadrilla_activo: false,
        cuadrilla_eliminado_en: new Date(),
      },
    });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(ConflictError);
  });

  it("debe lanzar ConflictError si la cuadrilla está NO_DISPONIBLE (ICS)", async () => {
    crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "DESPACHADA",
        tipo_mision: "ATENCION_CUADRILLA",
        cuadrilla_id: cuadrillaId,
        fecha_inicio: null,
        usuario_delegado_id: usuarioId,
        cuadrilla_nombre: "Cuadrilla Sur 1",
        cuadrilla_activo: true,
        cuadrilla_eliminado_en: null,
        cuadrilla_estado: "NO_DISPONIBLE",
      },
    });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(ConflictError);
  });

  it("debe lanzar ConflictError si el incidente asociado está en estado terminal RESUELTO o NO_ABORDABLE (ICS)", async () => {
    crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "DESPACHADA",
        tipo_mision: "ATENCION_CUADRILLA",
        cuadrilla_id: cuadrillaId,
        incidente_id: incidenteId,
        fecha_inicio: null,
        usuario_delegado_id: usuarioId,
        cuadrilla_nombre: "Cuadrilla Sur 1",
        cuadrilla_activo: true,
        cuadrilla_eliminado_en: null,
        cuadrilla_estado: "DISPONIBLE",
        incidente_estado: "RESUELTO",
      },
    });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(ConflictError);
  });

  it("debe lanzar ConflictError si la misión está en estado PLANIFICADA", async () => {
    crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "PLANIFICADA",
        tipo_mision: "ATENCION_CUADRILLA",
        cuadrilla_id: cuadrillaId,
        fecha_inicio: null,
        usuario_delegado_id: usuarioId,
        cuadrilla_nombre: "Cuadrilla Sur 1",
        cuadrilla_activo: true,
        cuadrilla_eliminado_en: null,
        cuadrilla_estado: "DISPONIBLE",
      },
    });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(ConflictError);
  });

  it("debe lanzar ConflictError si la llegada a terreno ya fue reportada previamente", async () => {
    crearMockTrx({
      mision: {
        id: misionId,
        codigo: "MIS-2026-0042",
        estado: "EN_CURSO",
        tipo_mision: "ATENCION_CUADRILLA",
        cuadrilla_id: cuadrillaId,
        fecha_inicio: new Date(),
        usuario_delegado_id: usuarioId,
        cuadrilla_nombre: "Cuadrilla Sur 1",
        cuadrilla_activo: true,
        cuadrilla_eliminado_en: null,
        cuadrilla_estado: "EN_MISION",
      },
      hitoPrevio: { id: "hito-existente" },
    });

    await expect(
      reportarLlegadaCuadrillaRepo(misionId, usuarioId, false, {
        latitud: -39.8142,
        longitud: -73.2459,
      })
    ).rejects.toThrow(ConflictError);
  });
});
