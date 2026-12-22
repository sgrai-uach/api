import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { mockExtraerUsuarioId, mockVerificarAlgunPermiso, mockListarLimites } =
  vi.hoisted(() => ({
    mockExtraerUsuarioId: vi.fn(),
    mockVerificarAlgunPermiso: vi.fn(),
    mockListarLimites: vi.fn(),
  }));

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: mockExtraerUsuarioId,
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarAlgunPermiso: mockVerificarAlgunPermiso,
}));

vi.mock("@/modules/geolocalizacion/cuadrante.service", () => ({
  listarLimitesCuadrantesService: mockListarLimites,
}));

import { GET } from "../route";
import { UnauthorizedError } from "@/modules/seguridad/errors";

describe("GET /api/cuadrantes/limites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListarLimites.mockResolvedValue({
      message: "Límites de cuadrantes obtenidos exitosamente.",
      data: [
        {
          id: "30000000-0000-4000-8000-000000000001",
          codigo: "CUA_NORTE",
          nombre: "Cuadrante Norte",
          direccion: "Las Ánimas",
          descripcion: "Sector Norte",
          color: "#1B6F7D",
          textura: "DIAGONAL_DER",
          incidentesActivosCount: null,
          geometry: null,
        },
      ],
      meta: { total: 1, devueltos: 1, limite: 2000, truncado: false },
    });
  });

  it("permite consulta pública sin token devolviendo incidentesActivosCount en false", async () => {
    mockExtraerUsuarioId.mockRejectedValue(new UnauthorizedError("Sin token"));

    const req = new NextRequest(
      "http://localhost/api/cuadrantes/limites?incluirConteoIncidentes=true"
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(mockListarLimites).toHaveBeenCalledWith(
      { cuadranteId: undefined, incluirConteoIncidentes: true },
      { incluirConteoIncidentes: false }
    );
  });

  it("habilita incluirConteoIncidentes cuando el usuario posee permiso operativo", async () => {
    mockExtraerUsuarioId.mockResolvedValue("00000000-0000-4000-8000-000000000001");
    mockVerificarAlgunPermiso.mockResolvedValue({ id: "00000000-0000-4000-8000-000000000001" });

    const req = new NextRequest(
      "http://localhost/api/cuadrantes/limites?incluirConteoIncidentes=true"
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(mockListarLimites).toHaveBeenCalledWith(
      { cuadranteId: undefined, incluirConteoIncidentes: true },
      { incluirConteoIncidentes: true }
    );
  });
});
