/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { finalizarCasoSocialRepo } from "../asistencia-social.repository";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";
import type { FilaEventoAsistenciaSocialConRelaciones } from "../asistencia-social.repository";

const mockTrx: any = {
  selectFrom: vi.fn(),
  leftJoin: vi.fn(),
  innerJoin: vi.fn(),
  select: vi.fn(),
  where: vi.fn(),
  forUpdate: vi.fn(),
  updateTable: vi.fn(),
  set: vi.fn(),
  executeTakeFirst: vi.fn(),
  execute: vi.fn(),
};

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
  },
}));

describe("asistencia-social.repository - finalizarCasoSocialRepo (H72)", () => {
  const casoId = "70000000-0000-4000-8000-000000000001";

  const casoEnEvaluacion = {
    id: casoId,
    codigo: "AS-2026-0001",
    estado: "EN_EVALUACION_FIBE",
    eliminado_en: null,
  };

  const filaFinalizada: FilaEventoAsistenciaSocialConRelaciones = {
    id: casoId,
    codigo: "AS-2026-0001",
    descripcion: "Vivienda anegada con requerimiento FIBE.",
    tipo_afectacion: "VIVIENDA_ANEGADA",
    personas_afectadas: 4,
    familias_afectadas: 1,
    direccion_texto: "Calle Los Alerces 1420",
    latitud: -39.8234,
    longitud: -73.2189,
    prioridad: "ALTA",
    estado: "FINALIZADO",
    fecha_cierre: new Date("2026-11-20T15:30:00.000Z"),
    observaciones_cierre: "Se entrega kit de emergencia.",
    contacto_nombre: null,
    contacto_telefono: null,
    contacto_rut: null,
    delegacion_id: null,
    delegacion_nombre: null,
    incidente_id: null,
    evento_atp_id: null,
    asistente_social_id: null,
    asistente_social_nombre: null,
    creado_por_id: "00000000-0000-4000-8000-000000000003",
    creado_por_nombre: "Encargado de Operaciones",
    asignado_por_id: null,
    asignado_por_nombre: null,
    asignado_en: null,
    actualizado_por_id: null,
    creado_en: new Date("2026-11-01T10:00:00.000Z"),
    actualizado_en: new Date("2026-11-20T15:30:00.000Z"),
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockTrx.selectFrom.mockReturnValue(mockTrx);
    mockTrx.leftJoin.mockReturnValue(mockTrx);
    mockTrx.innerJoin.mockReturnValue(mockTrx);
    mockTrx.select.mockReturnValue(mockTrx);
    mockTrx.where.mockReturnValue(mockTrx);
    mockTrx.forUpdate.mockReturnValue(mockTrx);
    mockTrx.updateTable.mockReturnValue(mockTrx);
    mockTrx.set.mockReturnValue(mockTrx);
    mockTrx.execute.mockResolvedValue([]);

    vi.mocked(db.transaction).mockReturnValue({
      execute: (cb: (trx: typeof mockTrx) => Promise<unknown>) => cb(mockTrx),
    } as any);
  });

  it("debe lanzar NotFoundError cuando el caso no existe", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(undefined);

    await expect(finalizarCasoSocialRepo(casoId, null)).rejects.toBeInstanceOf(
      NotFoundError
    );

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe lanzar NotFoundError cuando el caso está eliminado lógicamente", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...casoEnEvaluacion,
      eliminado_en: new Date("2026-11-10T10:00:00.000Z"),
    });

    await expect(finalizarCasoSocialRepo(casoId, null)).rejects.toBeInstanceOf(
      NotFoundError
    );

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe rechazar con 409 ESTADO_NO_FINALIZABLE si el caso no está en EN_EVALUACION_FIBE", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...casoEnEvaluacion,
      estado: "PENDIENTE",
    });

    try {
      await finalizarCasoSocialRepo(casoId, null);
      expect.fail("Debería haber lanzado ConflictError");
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictError);
      const conflicto = error as ConflictError;
      expect(conflicto.codigo).toBe("ESTADO_NO_FINALIZABLE");
      expect(conflicto.detalles).toEqual({ estadoActual: "PENDIENTE" });
    }

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("debe bloquear la fila con FOR UPDATE antes de validar el estado", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(casoEnEvaluacion)
      .mockResolvedValueOnce(filaFinalizada);

    await finalizarCasoSocialRepo(casoId, null);

    expect(mockTrx.forUpdate).toHaveBeenCalled();
  });

  it("debe actualizar estado, fecha de cierre, observaciones y actualizado_en", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(casoEnEvaluacion)
      .mockResolvedValueOnce(filaFinalizada);

    const resultado = await finalizarCasoSocialRepo(
      casoId,
      "Se entrega kit de emergencia."
    );

    expect(mockTrx.updateTable).toHaveBeenCalledWith("evento_asistencia_social");
    expect(mockTrx.set).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: "FINALIZADO",
        observaciones_cierre: "Se entrega kit de emergencia.",
      })
    );
    expect(resultado.estado).toBe("FINALIZADO");
    expect(resultado.fecha_cierre).toEqual(
      new Date("2026-11-20T15:30:00.000Z")
    );
  });
});
