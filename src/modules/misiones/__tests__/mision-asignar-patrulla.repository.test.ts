/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { crearMisionVerificacionRepo } from "../mision.repository";
import { db } from "@/lib/db";
import { ConflictError } from "@/modules/seguridad/errors";

const mockTrx: any = {
  selectFrom: vi.fn(),
  select: vi.fn(),
  where: vi.fn(),
  forUpdate: vi.fn(),
  updateTable: vi.fn(),
  set: vi.fn(),
  returning: vi.fn(),
  insertInto: vi.fn(),
  values: vi.fn(),
  returningAll: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  executeTakeFirst: vi.fn(),
  executeTakeFirstOrThrow: vi.fn(),
  getExecutor: () => ({
    executeQuery: vi.fn().mockResolvedValue({ rows: [] }),
    transformQuery: (q: any) => q,
    compileQuery: (q: any) => ({ sql: "", parameters: [] }),
    adapter: { supportsTransactionalDdl: false, supportsReturning: true },
  }),
};

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
  },
}));

function resetMockTrx() {
  mockTrx.selectFrom.mockReturnValue(mockTrx);
  mockTrx.select.mockReturnValue(mockTrx);
  mockTrx.where.mockReturnValue(mockTrx);
  mockTrx.forUpdate.mockReturnValue(mockTrx);
  mockTrx.updateTable.mockReturnValue(mockTrx);
  mockTrx.set.mockReturnValue(mockTrx);
  mockTrx.returning.mockReturnValue(mockTrx);
  mockTrx.insertInto.mockReturnValue(mockTrx);
  mockTrx.values.mockReturnValue(mockTrx);
  mockTrx.returningAll.mockReturnValue(mockTrx);
  mockTrx.orderBy.mockReturnValue(mockTrx);
  mockTrx.limit.mockReturnValue(mockTrx);

  vi.mocked(db.transaction).mockReturnValue({
    execute: (cb: (trx: typeof mockTrx) => Promise<unknown>) => cb(mockTrx),
  } as any);
}

describe("mision.repository - crearMisionVerificacionRepo (solo DERIVADO_CUADRANTE)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMockTrx();
  });

  it("debe rechazar con ConflictError cuando el incidente está en estado REPORTADO (sin derivar a cuadrante)", async () => {
    mockTrx.executeTakeFirst.mockResolvedValueOnce({
      id: "50000000-0000-4000-8000-000000000001",
      codigo: "INC-2026-0001",
      folio: "INC-2026-0001",
      tipo_afectacion: "Inundación",
      direccion_texto: "Valdivia",
      estado: "REPORTADO",
      prioridad: "MEDIA",
    });

    await expect(
      crearMisionVerificacionRepo(
        {
          incidenteId: "50000000-0000-4000-8000-000000000001",
          patrullaId: "f1000000-0000-4000-8000-000000000001",
          titulo: "Verificación en terreno",
        },
        "00000000-0000-4000-8000-000000000003"
      )
    ).rejects.toThrow(ConflictError);
  });

  it("debe permitir crear la misión de verificación cuando el incidente está en DERIVADO_CUADRANTE", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({
        id: "50000000-0000-4000-8000-000000000001",
        codigo: "INC-2026-0001",
        folio: "INC-2026-0001",
        tipo_afectacion: "Inundación",
        direccion_texto: "Valdivia",
        estado: "DERIVADO_CUADRANTE",
        prioridad: "ALTA",
      })
      .mockResolvedValueOnce(undefined) // sin misión activa
      .mockResolvedValueOnce({
        id: "f1000000-0000-4000-8000-000000000001",
        nombre: "Patrulla Norte 1",
        estado: "EN_VERIFICACION",
        cuadrante_id: "30000000-0000-4000-8000-000000000001",
        usuario_lider_id: "00000000-0000-4000-8000-000000000010",
      })
      .mockResolvedValueOnce({ codigo: "MIS-2026-0000" }) // MAX(codigo)
      .mockResolvedValueOnce({
        id: "50000000-0000-4000-8000-000000000001",
        codigo: "INC-2026-0001",
        estado: "VERIFICANDO",
        prioridad: "ALTA",
      });

    mockTrx.executeTakeFirstOrThrow
      .mockResolvedValueOnce({
        id: "60000000-0000-4000-8000-000000000001",
        codigo: "MIS-2026-0001",
        titulo: "Verificación en terreno",
        descripcion: null,
        tipo_mision: "VERIFICACION",
        estado: "DESPACHADA",
        prioridad: "ALTA",
        incidente_id: "50000000-0000-4000-8000-000000000001",
        patrulla_id: "f1000000-0000-4000-8000-000000000001",
        encargado_id: "00000000-0000-4000-8000-000000000003",
        fecha_inicio: null,
        creado_en: new Date("2026-12-22T12:00:00Z"),
      })
      .mockResolvedValueOnce({
        id: "70000000-0000-4000-8000-000000000001",
        hito: "DESPACHADA",
        descripcion: "Misión asignada",
        creado_en: new Date("2026-12-22T12:00:00Z"),
      })
      .mockResolvedValueOnce({
        id: "80000000-0000-4000-8000-000000000001",
        mision_id: "60000000-0000-4000-8000-000000000001",
        patrulla_id: "f1000000-0000-4000-8000-000000000001",
        estado: "PENDIENTE_ENVIO",
        intentos_envio: 0,
        creada_at: new Date("2026-12-22T12:00:00Z"),
        enviada_at: null,
        recibida_at: null,
        leida_at: null,
      });

    const res = await crearMisionVerificacionRepo(
      {
        incidenteId: "50000000-0000-4000-8000-000000000001",
        patrullaId: "f1000000-0000-4000-8000-000000000001",
        titulo: "Verificación en terreno",
      },
      "00000000-0000-4000-8000-000000000003"
    );

    expect(res.mision.estado).toBe("DESPACHADA");
    expect(res.incidente.estado).toBe("VERIFICANDO");
  });
});
