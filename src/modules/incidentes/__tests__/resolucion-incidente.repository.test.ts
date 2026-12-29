/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { resolverIncidenteRepo } from "../resolucion-incidente.repository";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";

const mockTrx: any = {
  selectFrom: vi.fn(),
  innerJoin: vi.fn(),
  leftJoin: vi.fn(),
  select: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  forUpdate: vi.fn(),
  updateTable: vi.fn(),
  set: vi.fn(),
  returning: vi.fn(),
  executeTakeFirst: vi.fn(),
  execute: vi.fn(),
};

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
  },
}));

describe("HU-86: resolucion-incidente.repository - resolverIncidenteRepo", () => {
  const incidenteId = "a1e10000-0000-4000-8000-000000000004";

  const incidenteBase = {
    id: incidenteId,
    codigo: "INC-EST-0004",
    estado: "EN_ATENCION",
    prioridad: "ALTA",
  };

  const misionesCerradas = [
    {
      id: "d1e10000-0000-4000-8000-000000000002",
      codigo: "MIS-EST-0002",
      estado: "COMPLETADA",
      tipo_mision: "ATENCION_CUADRILLA",
      patrulla_id: null,
      cuadrilla_id: "50000000-0000-4000-8000-000000000001",
    },
    {
      id: "d1e10000-0000-4000-8000-000000000001",
      codigo: "MIS-EST-0001",
      estado: "CANCELADA",
      tipo_mision: "VERIFICACION",
      patrulla_id: "40000000-0000-4000-8000-000000000001",
      cuadrilla_id: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    mockTrx.selectFrom.mockReturnValue(mockTrx);
    mockTrx.innerJoin.mockReturnValue(mockTrx);
    mockTrx.leftJoin.mockReturnValue(mockTrx);
    mockTrx.select.mockReturnValue(mockTrx);
    mockTrx.where.mockReturnValue(mockTrx);
    mockTrx.orderBy.mockReturnValue(mockTrx);
    mockTrx.forUpdate.mockReturnValue(mockTrx);
    mockTrx.updateTable.mockReturnValue(mockTrx);
    mockTrx.set.mockReturnValue(mockTrx);
    mockTrx.returning.mockReturnValue(mockTrx);
    mockTrx.execute.mockResolvedValue([]);

    vi.mocked(db.transaction).mockReturnValue({
      execute: (cb: (trx: typeof mockTrx) => Promise<unknown>) => cb(mockTrx),
    } as any);
  });

  it("debe lanzar NotFoundError si el incidente no existe", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(undefined);

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toThrow(NotFoundError);
  });

  it("debe rechazar con 409 si el incidente ya está RESUELTO", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...incidenteBase,
      estado: "RESUELTO",
    });

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "INCIDENTE_YA_RESUELTO",
    });
  });

  it("debe rechazar con 409 si el incidente está NO_ABORDABLE", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...incidenteBase,
      estado: "NO_ABORDABLE",
    });

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "INCIDENTE_CERRADO_NO_ABORDABLE",
    });
  });

  it("debe rechazar con 409 si el incidente no está EN_ATENCION", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...incidenteBase,
      estado: "VERIFICANDO",
    });

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "TRANSICION_INVALIDA",
    });
  });

  it("debe rechazar con 409 y detallar las misiones abiertas", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(incidenteBase);
    mockTrx.execute.mockResolvedValueOnce([
      ...misionesCerradas,
      {
        id: "d1e10000-0000-4000-8000-000000000003",
        codigo: "MIS-EST-0003",
        estado: "EN_CURSO",
        tipo_mision: "ATENCION_CUADRILLA",
      },
    ]);

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "MISIONES_ABIERTAS",
      detalles: {
        misionesAbiertas: [
          expect.objectContaining({
            codigo: "MIS-EST-0003",
            estado: "EN_CURSO",
            tipoMision: "ATENCION_CUADRILLA",
          }),
        ],
      },
    });

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe rechazar misiones PLANIFICADAS y DESPACHADAS además de EN_CURSO", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(incidenteBase);
    mockTrx.execute.mockResolvedValueOnce([
      { id: "m1", codigo: "MIS-1", estado: "PLANIFICADA", tipo_mision: "ATENCION_CUADRILLA" },
      { id: "m2", codigo: "MIS-2", estado: "DESPACHADA", tipo_mision: "VERIFICACION" },
    ]);

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toBeInstanceOf(ConflictError);
    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe resolver con 200 cuando todas las misiones están COMPLETADA o CANCELADA", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(incidenteBase)
      .mockResolvedValueOnce({
        id: incidenteId,
        codigo: "INC-EST-0004",
        estado: "RESUELTO",
        fecha_cierre: new Date("2026-12-01T17:25:00.000Z"),
        actualizado_en: new Date("2026-12-01T17:25:00.000Z"),
      });
    mockTrx.execute.mockResolvedValueOnce(misionesCerradas);

    const resultado = await resolverIncidenteRepo(incidenteId);

    expect(resultado).toEqual({
      id: incidenteId,
      codigo: "INC-EST-0004",
      estado: "RESUELTO",
      prioridad: "ALTA",
      cuadranteId: null,
      fechaCierre: "2026-12-01T17:25:00.000Z",
      actualizadoEn: "2026-12-01T17:25:00.000Z",
      salasUnidad: [
        "cuadrilla:50000000-0000-4000-8000-000000000001",
        "patrulla:40000000-0000-4000-8000-000000000001",
      ],
      devolucionTemporales: {
        asignacionesActualizadas: [],
        cuadranteIdsAfectados: [],
        notificaciones: [],
        recursosModificados: [],
        solicitudesCerradasIds: [],
      },
    });

    expect(mockTrx.set).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: "RESUELTO",
      })
    );
    const setArgs = mockTrx.set.mock.calls[0][0] as Record<string, unknown>;
    expect(setArgs.fecha_cierre).toBeDefined();
    expect(setArgs.actualizado_en).toBeDefined();
  });

  it("debe rechazar con 409 si el incidente no tiene misiones tácticas asignadas", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(incidenteBase);
    mockTrx.execute.mockResolvedValueOnce([]);

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "INCIDENTE_SIN_MISIONES",
    });

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe resolver y emitir a salas de unidades cuando existen misiones RECHAZADAS históricas y una COMPLETADA", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(incidenteBase)
      .mockResolvedValueOnce({
        id: incidenteId,
        codigo: "INC-EST-0004",
        estado: "RESUELTO",
        fecha_cierre: new Date("2026-12-01T17:25:00.000Z"),
        actualizado_en: new Date("2026-12-01T17:25:00.000Z"),
      });
    mockTrx.execute.mockResolvedValueOnce([
      {
        id: "m-rechazada",
        codigo: "MIS-EST-0001",
        estado: "RECHAZADA",
        tipo_mision: "ATENCION_CUADRILLA",
        patrulla_id: null,
        cuadrilla_id: "50000000-0000-4000-8000-000000000009",
      },
      {
        id: "m-completada",
        codigo: "MIS-EST-0002",
        estado: "COMPLETADA",
        tipo_mision: "ATENCION_CUADRILLA",
        patrulla_id: null,
        cuadrilla_id: "50000000-0000-4000-8000-000000000001",
      },
    ]);

    const resultado = await resolverIncidenteRepo(incidenteId);

    expect(resultado.estado).toBe("RESUELTO");
    expect(resultado.salasUnidad).toEqual([
      "cuadrilla:50000000-0000-4000-8000-000000000009",
      "cuadrilla:50000000-0000-4000-8000-000000000001",
    ]);
  });

  it("debe rechazar con 409 cuando todas las misiones son RECHAZADAS sin misión efectiva", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(incidenteBase);
    mockTrx.execute.mockResolvedValueOnce([
      {
        id: "m-rechazada-1",
        codigo: "MIS-EST-0001",
        estado: "RECHAZADA",
        tipo_mision: "ATENCION_CUADRILLA",
        patrulla_id: null,
        cuadrilla_id: "50000000-0000-4000-8000-000000000009",
      },
    ]);

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "INCIDENTE_SIN_MISIONES_EFECTIVAS",
    });

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe listar solo misiones abiertas cuando coexisten con RECHAZADAS y no incluir las rechazadas", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(incidenteBase);
    mockTrx.execute.mockResolvedValueOnce([
      {
        id: "m-rechazada",
        codigo: "MIS-EST-0001",
        estado: "RECHAZADA",
        tipo_mision: "ATENCION_CUADRILLA",
        patrulla_id: null,
        cuadrilla_id: null,
      },
      {
        id: "m-abierta",
        codigo: "MIS-EST-0003",
        estado: "DESPACHADA",
        tipo_mision: "ATENCION_CUADRILLA",
        patrulla_id: null,
        cuadrilla_id: "50000000-0000-4000-8000-000000000001",
      },
    ]);

    const error = await resolverIncidenteRepo(incidenteId).catch((e) => e);

    expect(error).toMatchObject({
      name: "ConflictError",
      codigo: "MISIONES_ABIERTAS",
      detalles: {
        misionesAbiertas: [
          expect.objectContaining({
            codigo: "MIS-EST-0003",
            estado: "DESPACHADA",
          }),
        ],
      },
    });
    expect(error.detalles.misionesAbiertas).toHaveLength(1);
  });

  it("debe rechazar con 409 si otro proceso resolvió el incidente concurrentemente", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(incidenteBase)
      .mockResolvedValueOnce(undefined);
    mockTrx.execute.mockResolvedValueOnce(misionesCerradas);

    await expect(resolverIncidenteRepo(incidenteId)).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "RESOLUCION_CONCURRENTE",
    });
  });
});
