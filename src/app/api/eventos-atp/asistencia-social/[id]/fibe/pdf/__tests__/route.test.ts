import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockExtraerUsuarioId = vi.fn();
const mockExportarFichaFibePdfService = vi.fn();

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: (...args: unknown[]) => mockExtraerUsuarioId(...args),
}));

vi.mock("@/modules/eventos-atp/asistencia-social.service", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/modules/eventos-atp/asistencia-social.service")
  >();
  return {
    ...actual,
    exportarFichaFibePdfService: (...args: unknown[]) =>
      mockExportarFichaFibePdfService(...args),
  };
});

import { GET } from "../route";
import {
  EventoAsistenciaSocialNotFoundError,
  FichaFibeNoRegistradaError,
} from "@/modules/eventos-atp/asistencia-social.service";
import { ForbiddenError } from "@/modules/seguridad/auth.errors";

const EVENTO_ID = "70000000-0000-4000-8000-000000000001";
const USUARIO_ID = "00000000-0000-4000-8000-000000000019";

function crearRequest(id = EVENTO_ID) {
  return new NextRequest(
    `http://localhost:3001/api/eventos-atp/asistencia-social/${id}/fibe/pdf`,
    { method: "GET" }
  );
}

describe("GET /api/eventos-atp/asistencia-social/[id]/fibe/pdf", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna 401 si no hay usuario autenticado", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(null);
    const res = await GET(crearRequest(), { params: Promise.resolve({ id: EVENTO_ID }) });
    expect(res.status).toBe(401);
  });

  it("retorna 400 si el ID no es UUID válido", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(USUARIO_ID);
    const res = await GET(crearRequest("invalido"), {
      params: Promise.resolve({ id: "invalido" }),
    });
    expect(res.status).toBe(400);
  });

  it("retorna 403 si carece de permiso o es caso de otro Asistente Social", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(USUARIO_ID);
    mockExportarFichaFibePdfService.mockRejectedValueOnce(
      new ForbiddenError("Sin autorización")
    );
    const res = await GET(crearRequest(), { params: Promise.resolve({ id: EVENTO_ID }) });
    expect(res.status).toBe(403);
  });

  it("retorna 404 si el evento no existe", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(USUARIO_ID);
    mockExportarFichaFibePdfService.mockRejectedValueOnce(
      new EventoAsistenciaSocialNotFoundError()
    );
    const res = await GET(crearRequest(), { params: Promise.resolve({ id: EVENTO_ID }) });
    expect(res.status).toBe(404);
  });

  it("retorna 409 si el caso aún no tiene Ficha FIBE registrada", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(USUARIO_ID);
    mockExportarFichaFibePdfService.mockRejectedValueOnce(
      new FichaFibeNoRegistradaError()
    );
    const res = await GET(crearRequest(), { params: Promise.resolve({ id: EVENTO_ID }) });
    expect(res.status).toBe(409);
  });

  it("retorna 200 con binario application/pdf y cabeceras de descarga seguras", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(USUARIO_ID);
    mockExportarFichaFibePdfService.mockResolvedValueOnce({
      buffer: Buffer.from("%PDF-1.4\n%%EOF\n", "latin1"),
      nombreArchivo: "ficha-fibe-01.05.000001-as-2026-0001.pdf",
      folioFibe: "01.05.000001",
      codigo: "AS-2026-0001",
    });

    const res = await GET(crearRequest(), { params: Promise.resolve({ id: EVENTO_ID }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="ficha-fibe-01.05.000001-as-2026-0001.pdf"'
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.toString("latin1")).toContain("%PDF-1.4");
  });
});
