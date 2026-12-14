import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import * as eventoAtpService from "@/modules/eventos-atp/evento-atp.service";
import * as authGuard from "@/modules/seguridad/auth.guard";
import { ForbiddenError } from "@/modules/seguridad/errors";

const EVENTO_ID = "50000000-0000-4000-8000-000000000001";
const USUARIO_ID = "00000000-0000-4000-8000-000000000001";

function crearContexto(id = EVENTO_ID) {
  return { params: Promise.resolve({ id }) };
}

describe("GET /api/eventos-atp/{id}/resumen (H62)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("responde 401 si no hay usuario autenticado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(null);

    const res = await GET(
      new NextRequest(`http://localhost:3000/api/eventos-atp/${EVENTO_ID}/resumen`),
      crearContexto()
    );

    expect(res.status).toBe(401);
  });

  it("responde 400 si el id no es un UUID válido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);

    const res = await GET(
      new NextRequest("http://localhost:3000/api/eventos-atp/no-uuid/resumen"),
      crearContexto("no-uuid")
    );

    expect(res.status).toBe(400);
  });

  it("responde 403 cuando falta el permiso eventos_atp:leer", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);
    vi.spyOn(
      eventoAtpService,
      "obtenerResumenEventoAtpService"
    ).mockRejectedValueOnce(new ForbiddenError());

    const res = await GET(
      new NextRequest(`http://localhost:3000/api/eventos-atp/${EVENTO_ID}/resumen`),
      crearContexto()
    );

    expect(res.status).toBe(403);
  });

  it("responde 200 con los contadores agregados", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);
    vi.spyOn(
      eventoAtpService,
      "obtenerResumenEventoAtpService"
    ).mockResolvedValueOnce({
      id: EVENTO_ID,
      codigo: "ATP-2026-0001",
      nombre: "Sistema Frontal Mayo 2026",
      descripcion: "Sistema frontal con precipitaciones intensas.",
      tipoAmenaza: "METEOROLOGICA",
      nivelAlerta: "AMARILLA",
      fechaInicio: "2026-05-01T10:00:00.000Z",
      fechaTermino: "2026-05-03T18:00:00.000Z",
      estado: "ACTIVO",
      delegaciones: [],
      creadoPorId: USUARIO_ID,
      creadoEn: "2026-05-01T09:55:00.000Z",
      actualizadoEn: "2026-05-01T09:55:00.000Z",
      contadores: {
        incidentes: 8,
        eventosPrevencion: 3,
        recuperaciones: 2,
        eventosAsistenciaSocial: 1,
        total: 14,
      },
    });

    const res = await GET(
      new NextRequest(`http://localhost:3000/api/eventos-atp/${EVENTO_ID}/resumen`),
      crearContexto()
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.contadores).toEqual({
      incidentes: 8,
      eventosPrevencion: 3,
      recuperaciones: 2,
      eventosAsistenciaSocial: 1,
      total: 14,
    });
    expect(
      eventoAtpService.obtenerResumenEventoAtpService
    ).toHaveBeenCalledWith(EVENTO_ID, USUARIO_ID);
  });
});
