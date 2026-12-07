import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";

const {
  mockExtraerUsuarioId,
  mockVerificarPermiso,
  mockExportarInformeAlfa37gService,
} = vi.hoisted(() => ({
  mockExtraerUsuarioId: vi.fn(),
  mockVerificarPermiso: vi.fn(),
  mockExportarInformeAlfa37gService: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: mockExtraerUsuarioId,
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: mockVerificarPermiso,
}));

vi.mock("@/modules/reporteria-y-analitica/senapred-alfa37g.service", () => ({
  exportarInformeAlfa37gService: mockExportarInformeAlfa37gService,
}));

import { GET } from "../route";

describe("GET /api/reportes/senapred/alfa37g", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExtraerUsuarioId.mockResolvedValue("00000000-0000-4000-8000-000000000010");
    mockVerificarPermiso.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor Estratégico",
      rol: "Supervisor Estratégico",
    });
  });

  it("retorna 401 si no hay usuario autenticado", async () => {
    mockExtraerUsuarioId.mockResolvedValue(null);
    const req = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31"
    );

    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("retorna 401 si verificarPermiso lanza UnauthorizedError", async () => {
    mockVerificarPermiso.mockRejectedValue(new UnauthorizedError("Token expirado."));
    const req = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31"
    );

    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("retorna 403 si el usuario carece de reportes:senapred:exportar", async () => {
    mockVerificarPermiso.mockRejectedValue(
      new ForbiddenError("No cuenta con el permiso requerido: reportes:senapred:exportar")
    );
    const req = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31"
    );

    const res = await GET(req);
    expect(res.status).toBe(403);
    expect(mockVerificarPermiso).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000010",
      "reportes:senapred:exportar"
    );
  });

  it("retorna 400 si faltan fechas obligatorias, hay fecha inválida o rango > 366 días", async () => {
    const reqSinFechas = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g"
    );
    expect((await GET(reqSinFechas)).status).toBe(400);

    const reqInexistente = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-02-30&fechaHasta=2026-03-01"
    );
    expect((await GET(reqInexistente)).status).toBe(400);

    const reqLargo = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2025-01-01&fechaHasta=2026-06-01"
    );
    expect((await GET(reqLargo)).status).toBe(400);

    const reqFormato = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31&formato=xlsx"
    );
    expect((await GET(reqFormato)).status).toBe(400);
  });

  it("retorna 404 cuando delegación o evento ATP no existe", async () => {
    mockExportarInformeAlfa37gService.mockRejectedValue(
      new NotFoundError("Delegación no encontrada.")
    );

    const req = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31&delegacionId=30000000-0000-4000-8000-000000000099"
    );

    const res = await GET(req);
    expect(res.status).toBe(404);
  });

  it("retorna 200 con cabeceras de descarga PDF y X-Reporte-Auditoria-Id", async () => {
    const pdfBuffer = Buffer.from("%PDF-1.4\n%%EOF", "latin1");
    mockExportarInformeAlfa37gService.mockResolvedValue({
      buffer: pdfBuffer,
      contentType: "application/pdf",
      nombreArchivo: "informe-alfa-37g-comuna-valdivia-2026-10-01_a_2026-10-31.pdf",
      auditoriaId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      formato: "pdf",
      resumenMetricas: {},
    });

    const req = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31"
    );

    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="informe-alfa-37g-comuna-valdivia-2026-10-01_a_2026-10-31.pdf"'
    );
    expect(res.headers.get("x-reporte-auditoria-id")).toBe(
      "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    );
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
  });

  it("retorna 500 ante error inesperado", async () => {
    mockExportarInformeAlfa37gService.mockRejectedValue(new Error("DB caída"));

    const req = new NextRequest(
      "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31"
    );

    const res = await GET(req);
    expect(res.status).toBe(500);
  });
});
