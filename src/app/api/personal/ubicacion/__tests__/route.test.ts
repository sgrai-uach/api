import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { PATCH } from "../route";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as telemetriaService from "@/modules/geolocalizacion/telemetria.service";

vi.mock("@/modules/seguridad/auth.guard");
vi.mock("@/modules/geolocalizacion/telemetria.service");

describe("PATCH /api/personal/ubicacion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna 401 si no hay usuario autenticado", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({ lat: -39.8142, lng: -73.2459 }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(401);
  });

  it("retorna 401 si el usuario está inactivo en BD", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(telemetriaService.actualizarUbicacionPersonalService).mockRejectedValue(
      new UnauthorizedError("Usuario inactivo")
    );

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({ lat: -39.8142, lng: -73.2459 }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(401);
  });

  it("retorna 403 si el usuario carece de rol operativo o habilitación en terreno (BUG-H19-API-02)", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(telemetriaService.actualizarUbicacionPersonalService).mockRejectedValue(
      new ForbiddenError("Sin rol operativo o disponible_terreno = false")
    );

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({ lat: -39.8142, lng: -73.2459 }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(403);
  });

  it("retorna 400 si las coordenadas están fuera de rango WGS84", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({ lat: -120, lng: -73.2459 }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(400);
  });

  it("retorna 404 si el usuario no posee ficha en personal", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(telemetriaService.actualizarUbicacionPersonalService).mockResolvedValue({
      ok: false,
      motivo: "NO_PERSONAL",
    });

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({ lat: -39.8142, lng: -73.2459 }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(404);
  });

  it("retorna 409 si la marca temporal es anterior a la última ubicación registrada (BUG-H19-API-02)", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(telemetriaService.actualizarUbicacionPersonalService).mockResolvedValue({
      ok: false,
      motivo: "TIMESTAMP_OBSOLETO",
      ultimaActualizacionUbicacion: "2026-12-14T00:00:00.000Z",
    });

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({
        lat: -39.8142,
        lng: -73.2459,
        timestamp: "2020-01-01T00:00:00.000Z",
      }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(409);
  });

  it("retorna 200 al actualizar la ubicación personal exitosamente", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(telemetriaService.actualizarUbicacionPersonalService).mockResolvedValue({
      ok: true,
      data: {
        personalId: "p1000000-0000-4000-8000-000000000001",
        usuarioId: "00000000-0000-4000-8000-000000000001",
        nombre: "María Pérez",
        rolCodigo: "ASISTENTE_SOCIAL",
        lat: -39.8142,
        lng: -73.2459,
        ultimaActualizacionUbicacion: "2026-12-04T20:00:00.000Z",
      },
    });

    const req = new NextRequest("http://localhost:3000/api/personal/ubicacion", {
      method: "PATCH",
      body: JSON.stringify({ lat: -39.8142, lng: -73.2459 }),
    });
    const res = await PATCH(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.personalId).toBe("p1000000-0000-4000-8000-000000000001");
  });
});
