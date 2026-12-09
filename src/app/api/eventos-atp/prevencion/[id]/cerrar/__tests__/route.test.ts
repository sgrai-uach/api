import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../route";
import * as eventoPrevencionService from "@/modules/eventos-atp/evento-prevencion.service";
import * as recuperacionService from "@/modules/eventos-atp/recuperacion.service";
import type { CerrarEventoPrevencionResponseData } from "@/modules/eventos-atp/evento-prevencion.schema";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import type { UsuarioAutenticado } from "@/modules/seguridad/auth.service";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import { PERMISO_CERRAR_EVENTO_PREVENCION } from "@/modules/seguridad/permisos.constants";

describe("Route Handler POST /api/eventos-atp/prevencion/[id]/cerrar (H78)", () => {
  const usuarioId = "00000000-0000-4000-8000-000000000003";
  const eventoId = "80000000-0000-4000-8000-000000000001";
  const recursoId = "00000000-0000-4000-8000-000000000001";

  const usuarioMock: UsuarioAutenticado = {
    id: usuarioId,
    nombre: "Encargado Operaciones",
    rol: "ENCARGADO",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function crearRequest(id: string, body: unknown) {
    return new NextRequest(
      `http://localhost:3000/api/eventos-atp/prevencion/${id}/cerrar`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    );
  }

  it("debe responder 401 si no hay usuario autenticado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockRejectedValueOnce(
      new UnauthorizedError("No autenticado.")
    );

    const req = crearRequest(eventoId, { resumenCierre: "Mitigación finalizada." });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(401);
  });

  it("debe responder 403 si carece del permiso prevencion:eventos:cerrar", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    const spyPermiso = vi
      .spyOn(authService, "verificarPermiso")
      .mockRejectedValueOnce(new ForbiddenError("Permiso insuficiente"));

    const req = crearRequest(eventoId, { resumenCierre: "Mitigación finalizada." });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(403);
    expect(spyPermiso).toHaveBeenCalledWith(usuarioId, PERMISO_CERRAR_EVENTO_PREVENCION);
  });

  it("debe responder 400 si el UUID de ruta es inválido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);

    const req = crearRequest("no-es-uuid", { resumenCierre: "Mitigación finalizada." });
    const res = await POST(req, { params: Promise.resolve({ id: "no-es-uuid" }) });

    expect(res.status).toBe(400);
  });

  it("debe responder 400 si el body es inválido (resumen muy corto)", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);

    const req = crearRequest(eventoId, { resumenCierre: "Corto" });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(400);
  });

  it("debe responder 400 si el body no es un objeto JSON", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);

    const req = new NextRequest(
      `http://localhost:3000/api/eventos-atp/prevencion/${eventoId}/cerrar`,
      { method: "POST", body: JSON.stringify([1, 2, 3]) }
    );
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(400);
  });

  it("debe responder 400 si el servicio lanza ConsumoInvalidoError", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);
    vi.spyOn(eventoPrevencionService, "cerrarEventoPrevencionService").mockRejectedValueOnce(
      new recuperacionService.ConsumoInvalidoError("Cantidad consumida supera lo asignado.")
    );

    const req = crearRequest(eventoId, {
      resumenCierre: "Resumen válido de cierre de mitigación.",
      consumos: [{ recursoId, cantidadConsumida: 99 }],
    });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(400);
  });

  it("debe responder 404 si el evento de prevención no existe", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);
    vi.spyOn(eventoPrevencionService, "cerrarEventoPrevencionService").mockRejectedValueOnce(
      new eventoPrevencionService.NotFoundError("No encontrado.")
    );

    const req = crearRequest(eventoId, { resumenCierre: "Resumen válido de cierre." });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(404);
  });

  it("debe responder 409 si el evento no está en estado EN_EJECUCION", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);
    vi.spyOn(eventoPrevencionService, "cerrarEventoPrevencionService").mockRejectedValueOnce(
      new eventoPrevencionService.EventoPrevencionNoCerrableError(
        "Estado actual: PLANIFICADA."
      )
    );

    const req = crearRequest(eventoId, { resumenCierre: "Resumen válido de cierre." });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(409);
  });

  it("debe responder 200 con el detalle del cierre exitoso", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);

    const dataMock = {
      evento: {
        id: eventoId,
        codigo: "PREV-2026-0001",
        estado: "COMPLETADA",
      },
      recursosRestituidos: [],
      misionesCerradas: [],
      patrullaLiberada: null,
      cuadrillasLiberadas: [],
    } as unknown as CerrarEventoPrevencionResponseData;

    vi.spyOn(eventoPrevencionService, "cerrarEventoPrevencionService").mockResolvedValueOnce(
      dataMock
    );

    const req = crearRequest(eventoId, {
      resumenCierre: "Se completó la limpieza de sumideros y el dragado del canal.",
      consumos: [{ recursoId, cantidadConsumida: 7 }],
    });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.evento.estado).toBe("COMPLETADA");
  });

  it("debe responder 500 ante un error inesperado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(usuarioId);
    vi.spyOn(authService, "verificarPermiso").mockResolvedValueOnce(usuarioMock);
    vi.spyOn(eventoPrevencionService, "cerrarEventoPrevencionService").mockRejectedValueOnce(
      new Error("Fallo inesperado")
    );

    const req = crearRequest(eventoId, { resumenCierre: "Resumen válido de cierre." });
    const res = await POST(req, { params: Promise.resolve({ id: eventoId }) });

    expect(res.status).toBe(500);
  });
});
