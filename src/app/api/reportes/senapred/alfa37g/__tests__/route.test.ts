import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockExtraerUsuarioId,
  mockVerificarPermiso,
  mockObtenerBorradorService,
  mockEmitirInformeService,
  mockExportarService,
} = vi.hoisted(() => ({
  mockExtraerUsuarioId: vi.fn(),
  mockVerificarPermiso: vi.fn(),
  mockObtenerBorradorService: vi.fn(),
  mockEmitirInformeService: vi.fn(),
  mockExportarService: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: mockExtraerUsuarioId,
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: mockVerificarPermiso,
}));

vi.mock("@/modules/reporteria-y-analitica/senapred-alfa37g.service", () => ({
  obtenerBorradorInformeAlfaService: mockObtenerBorradorService,
  emitirInformeAlfaSenapredService: mockEmitirInformeService,
  exportarInformeAlfa37gService: mockExportarService,
}));

import { ForbiddenError, NotFoundError } from "@/modules/seguridad/errors";
import { GET, POST } from "../route";
import { GET as GET_BORRADOR } from "../borrador/route";

const ATP_ID = "50000000-0000-4000-8000-000000000001";

describe("Rutas /api/reportes/senapred/alfa37g y /borrador (H46)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExtraerUsuarioId.mockResolvedValue("00000000-0000-4000-8000-000000000010");
    mockVerificarPermiso.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor DGRD",
      rol: "SUPERVISOR",
    });
  });

  it("GET /borrador responde 401 sin token, 403 sin permiso, 400 sin eventoAtpId y 200 OK", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(null);
    const res401 = await GET_BORRADOR(
      new NextRequest(`http://localhost:3001/api/reportes/senapred/alfa37g/borrador?eventoAtpId=${ATP_ID}`)
    );
    expect(res401.status).toBe(401);

    mockVerificarPermiso.mockRejectedValueOnce(new ForbiddenError("Sin permiso"));
    const res403 = await GET_BORRADOR(
      new NextRequest(`http://localhost:3001/api/reportes/senapred/alfa37g/borrador?eventoAtpId=${ATP_ID}`)
    );
    expect(res403.status).toBe(403);

    const res400 = await GET_BORRADOR(
      new NextRequest("http://localhost:3001/api/reportes/senapred/alfa37g/borrador")
    );
    expect(res400.status).toBe(400);

    mockObtenerBorradorService.mockResolvedValueOnce({ numeroInformeSugerido: "36 A/2026" });
    const res200 = await GET_BORRADOR(
      new NextRequest(`http://localhost:3001/api/reportes/senapred/alfa37g/borrador?eventoAtpId=${ATP_ID}`)
    );
    expect(res200.status).toBe(200);
    const body = await res200.json();
    expect(body.data.numeroInformeSugerido).toBe("36 A/2026");
  });

  it("GET /alfa37g exige eventoAtpId y retorna 200 con cabeceras oficiales", async () => {
    const res400 = await GET(
      new NextRequest("http://localhost:3001/api/reportes/senapred/alfa37g")
    );
    expect(res400.status).toBe(400);

    mockExportarService.mockResolvedValueOnce({
      buffer: Buffer.from("%PDF-1.4\n", "latin1"),
      contentType: "application/pdf",
      nombreArchivo: "informe-alfa-36-a-2026-atp-2026-0001.pdf",
      auditoriaId: "99999999-0000-4000-8000-000000000001",
      numeroInforme: "36 A/2026",
      formato: "pdf",
    });

    const res200 = await GET(
      new NextRequest(`http://localhost:3001/api/reportes/senapred/alfa37g?eventoAtpId=${ATP_ID}`)
    );
    expect(res200.status).toBe(200);
    expect(res200.headers.get("X-Reporte-Numero-Informe")).toBe("36 A/2026");
    expect(res200.headers.get("X-Reporte-Auditoria-Id")).toBe(
      "99999999-0000-4000-8000-000000000001"
    );
  });

  it("POST /alfa37g valida body (400 si OTRO sin texto), propaga 404 y retorna 200 PDF", async () => {
    const filaCero = { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 };
    const matrizBase = {
      AFECTADAS: filaCero,
      AISLADAS: filaCero,
      ALBERGADAS: filaCero,
      DAMNIFICADAS: filaCero,
      DAMNIFICADAS_LABORALES: filaCero,
      DESAPARECIDAS: filaCero,
      EVACUADAS: filaCero,
      EXTRAVIADAS: filaCero,
      FALLECIDAS: filaCero,
      LESIONADAS: filaCero,
    };

    const res400 = await POST(
      new NextRequest("http://localhost:3001/api/reportes/senapred/alfa37g", {
        method: "POST",
        body: JSON.stringify({
          eventoAtpId: ATP_ID,
          numeroInforme: "36 A/2026",
          fechaOcurrencia: "7/7/2026",
          horaOcurrencia: "5:00 AM",
          tipoEvento: "OTRO",
          tipoEventoOtro: "",
          afectacionPersonas: matrizBase,
          danoViviendas: { danoMenor: 1, danoMayor: 0, destruida: 0 },
          responsableNombre: "Rodrigo Gutiérrez",
        }),
      })
    );
    expect(res400.status).toBe(400);

    mockEmitirInformeService.mockRejectedValueOnce(new NotFoundError("ATP no existe"));
    const res404 = await POST(
      new NextRequest("http://localhost:3001/api/reportes/senapred/alfa37g", {
        method: "POST",
        body: JSON.stringify({
          eventoAtpId: ATP_ID,
          numeroInforme: "36 A/2026",
          fechaOcurrencia: "7/7/2026",
          horaOcurrencia: "5:00 AM",
          tipoEvento: "METEOROLOGICO",
          afectacionPersonas: matrizBase,
          danoViviendas: { danoMenor: 1, danoMayor: 0, destruida: 0 },
          responsableNombre: "Rodrigo Gutiérrez",
        }),
      })
    );
    expect(res404.status).toBe(404);

    mockEmitirInformeService.mockResolvedValueOnce({
      buffer: Buffer.from("%PDF-1.4\n", "latin1"),
      contentType: "application/pdf",
      nombreArchivo: "informe-alfa-36-a-2026-atp-2026-0001.pdf",
      auditoriaId: "99999999-0000-4000-8000-000000000001",
      numeroInforme: "36 A/2026",
      formato: "pdf",
    });

    const res200 = await POST(
      new NextRequest("http://localhost:3001/api/reportes/senapred/alfa37g", {
        method: "POST",
        body: JSON.stringify({
          eventoAtpId: ATP_ID,
          numeroInforme: "36 A/2026",
          fechaOcurrencia: "7/7/2026",
          horaOcurrencia: "5:00 AM",
          tipoEvento: "METEOROLOGICO",
          afectacionPersonas: matrizBase,
          danoViviendas: { danoMenor: 1, danoMayor: 0, destruida: 0 },
          responsableNombre: "Rodrigo Gutiérrez",
        }),
      })
    );
    expect(res200.status).toBe(200);
    expect(res200.headers.get("X-Reporte-Numero-Informe")).toBe("36 A/2026");
  });

  it("retorna HTTP 400 cuando se envía una sola fecha inválida (fechaDesde o fechaHasta) (BUG-H46-API-06)", async () => {
    mockVerificarPermiso.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor",
    });

    const resGet = await GET(
      new NextRequest(
        `http://localhost:3001/api/reportes/senapred/alfa37g?eventoAtpId=${ATP_ID}&fechaDesde=2026-02-30`
      )
    );
    expect(resGet.status).toBe(400);

    const resPost = await POST(
      new NextRequest("http://localhost:3001/api/reportes/senapred/alfa37g", {
        method: "POST",
        body: JSON.stringify({
          eventoAtpId: ATP_ID,
          fechaHasta: "2026-02-30",
          numeroInforme: "36 A/2026",
          fechaOcurrencia: "7/7/2026",
          horaOcurrencia: "5:00 AM",
          tipoEvento: "METEOROLOGICO",
          afectacionPersonas: {},
          danoViviendas: { danoMenor: 0, danoMayor: 0, destruida: 0 },
          responsableNombre: "Rodrigo Gutiérrez",
        }),
      })
    );
    expect(resPost.status).toBe(400);
  });
});
