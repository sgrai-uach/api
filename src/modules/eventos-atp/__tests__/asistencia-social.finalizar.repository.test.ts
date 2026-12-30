/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { finalizarCasoSocialRepo } from "../asistencia-social.repository";
import { db } from "@/lib/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/modules/seguridad/errors";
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

describe("HU-72 asistencia-social.repository - finalizarCasoSocialRepo", () => {
  const casoId = "70000000-0000-4000-8000-000000000001";
  const asistenteId = "00000000-0000-4000-8000-000000000006";
  const actorAsistente = {
    id: asistenteId,
    rol: "Asistente Social",
    esAlcanceGlobal: false,
  };
  const actorAdmin = {
    id: "00000000-0000-4000-8000-000000000001",
    rol: "Administrador",
    esAlcanceGlobal: true,
  };

  const casoEnEvaluacion = {
    id: casoId,
    codigo: "AS-2026-0001",
    estado: "EN_EVALUACION_FIBE",
    eliminado_en: null,
    asistente_social_id: asistenteId,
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
    observaciones_cierre: "Evaluación FIBE completada en terreno.",
    contacto_nombre: null,
    contacto_telefono: null,
    contacto_rut: null,
    cuadrante_id: null,
    cuadrante_nombre: null,
    incidente_id: null,
    evento_atp_id: null,
    asistente_social_id: asistenteId,
    asistente_social_nombre: null,
    creado_por_id: "00000000-0000-4000-8000-000000000003",
    creado_por_nombre: "Encargado de Operaciones",
    asignado_por_id: null,
    asignado_por_nombre: null,
    asignado_en: null,
    actualizado_por_id: asistenteId,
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

  it("lanza NotFoundError cuando el caso no existe", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce(undefined);

    await expect(
      finalizarCasoSocialRepo(casoId, null, actorAsistente)
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("lanza NotFoundError cuando el caso está eliminado lógicamente", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...casoEnEvaluacion,
      eliminado_en: new Date("2026-11-10T10:00:00.000Z"),
    });

    await expect(
      finalizarCasoSocialRepo(casoId, null, actorAsistente)
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("rechaza con ForbiddenError a un Asistente Social sobre un caso ajeno (IDOR)", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...casoEnEvaluacion,
      asistente_social_id: "00000000-0000-4000-8000-000000000099",
    });

    await expect(
      finalizarCasoSocialRepo(casoId, null, actorAsistente)
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("rechaza con 409 ESTADO_NO_FINALIZABLE si el caso no está en EN_EVALUACION_FIBE", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      ...casoEnEvaluacion,
      estado: "PENDIENTE",
    });

    try {
      await finalizarCasoSocialRepo(casoId, null, actorAsistente);
      expect.fail("Debería haber lanzado ConflictError");
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictError);
      const conflicto = error as ConflictError;
      expect(conflicto.codigo).toBe("ESTADO_NO_FINALIZABLE");
      expect(conflicto.detalles).toEqual({ estadoActual: "PENDIENTE" });
    }

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });

  it("actualiza estado, auditoría y libera al titular cuando no conserva casos activos", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(casoEnEvaluacion) // caso bloqueado
      .mockResolvedValueOnce({ id: asistenteId }) // usuario bloqueado por helper
      .mockResolvedValueOnce(undefined) // sin otros casos activos
      .mockResolvedValueOnce(filaFinalizada); // fila final

    const resultado = await finalizarCasoSocialRepo(
      casoId,
      "Evaluación FIBE completada en terreno.",
      actorAsistente
    );

    expect(mockTrx.forUpdate).toHaveBeenCalled();
    expect(mockTrx.set).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        estado: "FINALIZADO",
        observaciones_cierre: "Evaluación FIBE completada en terreno.",
        actualizado_por_id: actorAsistente.id,
      })
    );
    expect(mockTrx.set).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ estado_operativo: "disponible" })
    );
    expect(resultado.estado).toBe("FINALIZADO");
    expect(resultado.actualizado_por_id).toBe(actorAsistente.id);
  });

  it("un Administrador puede cerrar un caso ajeno y libera al asistente titular", async () => {
    const otroAsistenteId = "00000000-0000-4000-8000-000000000099";
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({
        ...casoEnEvaluacion,
        asistente_social_id: otroAsistenteId,
      })
      .mockResolvedValueOnce({ id: otroAsistenteId })
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({
        ...filaFinalizada,
        asistente_social_id: otroAsistenteId,
        actualizado_por_id: actorAdmin.id,
      });

    const resultado = await finalizarCasoSocialRepo(casoId, null, actorAdmin);

    expect(mockTrx.set).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ actualizado_por_id: actorAdmin.id })
    );
    expect(mockTrx.set).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ estado_operativo: "disponible" })
    );
    expect(resultado.actualizado_por_id).toBe(actorAdmin.id);
  });

  it("no libera al asistente si conserva otro caso activo", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(casoEnEvaluacion)
      .mockResolvedValueOnce({ id: asistenteId })
      .mockResolvedValueOnce({ id: "70000000-0000-4000-8000-000000000002" })
      .mockResolvedValueOnce(filaFinalizada);

    await finalizarCasoSocialRepo(casoId, null, actorAsistente);

    const actualizacionesUsuario = mockTrx.set.mock.calls.filter(
      (call: any[]) => call[0]?.estado_operativo === "disponible"
    );
    expect(actualizacionesUsuario).toHaveLength(0);
  });
});
