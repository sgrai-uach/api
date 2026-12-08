import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotFoundError } from "@/modules/seguridad/errors";

const {
  mockObtenerDelegacionPorIdRepo,
  mockObtenerEventoAtpPorIdRepo,
  mockObtenerDatosCrudosAlfa37gRepo,
  mockObtenerPerfilEmisorPorIdRepo,
  mockRegistrarAuditoriaExportacionRepo,
} = vi.hoisted(() => ({
  mockObtenerDelegacionPorIdRepo: vi.fn(),
  mockObtenerEventoAtpPorIdRepo: vi.fn(),
  mockObtenerDatosCrudosAlfa37gRepo: vi.fn(),
  mockObtenerPerfilEmisorPorIdRepo: vi.fn(),
  mockRegistrarAuditoriaExportacionRepo: vi.fn(),
}));

vi.mock("../senapred-alfa37g.repository", () => ({
  obtenerDelegacionPorIdRepo: mockObtenerDelegacionPorIdRepo,
  obtenerEventoAtpPorIdRepo: mockObtenerEventoAtpPorIdRepo,
  obtenerDatosCrudosAlfa37gRepo: mockObtenerDatosCrudosAlfa37gRepo,
  obtenerPerfilEmisorPorIdRepo: mockObtenerPerfilEmisorPorIdRepo,
  registrarAuditoriaExportacionRepo: mockRegistrarAuditoriaExportacionRepo,
}));

import { exportarInformeAlfa37gService } from "../senapred-alfa37g.service";

describe("senapred-alfa37g.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockObtenerDatosCrudosAlfa37gRepo.mockResolvedValue({
      incidentes: [],
      reportesTerrenoPorIncidente: [],
      casosAsistenciaSocial: [],
      operativosPrevencion: 0,
      operativosRecuperacion: 0,
      misiones: [],
      recursosCuadrillas: [],
      recursosRecuperacion: [],
      recursosPrevencion: [],
      catalogoRecursos: [],
    });
    mockRegistrarAuditoriaExportacionRepo.mockResolvedValue({
      id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      creado_en: new Date("2026-10-31T14:00:00Z"),
    });
    mockObtenerPerfilEmisorPorIdRepo.mockResolvedValue({
      id: "usr-1",
      nombre: "María José Ñanco",
      rut: "12345678-9",
      email: "maria@valdivia.cl",
      rol_nombre: "Supervisor Estratégico",
      delegacion_nombre: "Delegación Sur",
    });
  });

  it("lanza NotFoundError si delegacionId no existe", async () => {
    mockObtenerDelegacionPorIdRepo.mockResolvedValue(null);

    await expect(
      exportarInformeAlfa37gService(
        {
          fechaDesde: "2026-10-01",
          fechaHasta: "2026-10-31",
          delegacionId: "30000000-0000-4000-8000-000000000099",
          formato: "pdf",
        },
        { id: "usr-1", nombre: "Sup", rol: "Supervisor Estratégico" }
      )
    ).rejects.toThrow(NotFoundError);
  });

  it("lanza NotFoundError si eventoAtpId no existe", async () => {
    mockObtenerEventoAtpPorIdRepo.mockResolvedValue(null);

    await expect(
      exportarInformeAlfa37gService(
        {
          fechaDesde: "2026-10-01",
          fechaHasta: "2026-10-31",
          eventoAtpId: "50000000-0000-4000-8000-000000000099",
          formato: "pdf",
        },
        { id: "usr-1", nombre: "Sup", rol: "Supervisor Estratégico" }
      )
    ).rejects.toThrow(NotFoundError);
  });

  it("registra auditoría y genera PDF por defecto", async () => {
    const res = await exportarInformeAlfa37gService(
      {
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        formato: "pdf",
      },
      { id: "usr-1", nombre: "Sup", rol: "Supervisor Estratégico" }
    );

    expect(mockRegistrarAuditoriaExportacionRepo).toHaveBeenCalledWith(
      expect.objectContaining({
        formato: "PDF",
        usuarioId: "usr-1",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
      })
    );
    expect(res.contentType).toBe("application/pdf");
    expect(res.auditoriaId).toBe("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    expect(res.buffer.toString("latin1").startsWith("%PDF-1.4")).toBe(true);
  });

  it("genera CSV con BOM cuando formato='csv'", async () => {
    const res = await exportarInformeAlfa37gService(
      {
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        formato: "csv",
      },
      { id: "usr-1", nombre: "Sup", rol: "Supervisor Estratégico" }
    );

    expect(mockRegistrarAuditoriaExportacionRepo).toHaveBeenCalledWith(
      expect.objectContaining({ formato: "CSV" })
    );
    expect(res.contentType).toBe("text/csv; charset=utf-8");
    expect(res.nombreArchivo.endsWith(".csv")).toBe(true);
    expect(res.buffer.toString("utf8").startsWith("\uFEFF")).toBe(true);
  });
});
