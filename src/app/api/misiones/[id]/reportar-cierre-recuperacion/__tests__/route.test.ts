import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: vi.fn(),
}));

vi.mock("@/modules/misiones/mision.service", () => ({
  reportarCierreRecuperacionService: vi.fn(),
}));

import { POST } from "../route";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { reportarCierreRecuperacionService } from "@/modules/misiones/mision.service";
import { PERMISO_CREAR_REPORTE } from "@/modules/seguridad/permisos.constants";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/modules/seguridad/errors";

describe("POST /api/misiones/[id]/reportar-cierre-recuperacion (HU-75)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";
  const usuarioId = "00000000-0000-4000-8000-000000000005";
  const recursoA = "00000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(extraerUsuarioId).mockResolvedValue(usuarioId);
    vi.mocked(verificarPermiso).mockResolvedValue({
      id: usuarioId,
      rol: "PATRULLA_VERIFICADORA",
    } as never);
  });

  function crearRequest(body: unknown) {
    return new NextRequest(
      `http://localhost:3001/api/misiones/${misionId}/reportar-cierre-recuperacion`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
  }

  it("retorna 200 OK cuando el payload es válido", async () => {
    vi.mocked(reportarCierreRecuperacionService).mockResolvedValueOnce({
      message: "Reporte de cierre enviado al Centro de Mando.",
      data: { misionId },
    } as never);

    const res = await POST(
      crearRequest({
        resumenCierre: "Se entregaron 5 kits en sector Niebla.",
        consumos: [{ recursoId: recursoA, cantidadConsumida: 5 }],
      }),
      { params: Promise.resolve({ id: misionId }) }
    );

    expect(res.status).toBe(200);
    expect(verificarPermiso).toHaveBeenCalledWith(usuarioId, PERMISO_CREAR_REPORTE);
    expect(reportarCierreRecuperacionService).toHaveBeenCalledWith(
      misionId,
      usuarioId,
      false,
      expect.objectContaining({ resumenCierre: "Se entregaron 5 kits en sector Niebla." })
    );
  });

  it("retorna 400 si hay recursoId duplicado o latitud sin longitud", async () => {
    const res = await POST(
      crearRequest({
        resumenCierre: "Se entregaron 5 kits en sector Niebla.",
        consumos: [
          { recursoId: recursoA, cantidadConsumida: 1 },
          { recursoId: recursoA, cantidadConsumida: 2 },
        ],
        latitud: -39.81,
      }),
      { params: Promise.resolve({ id: misionId }) }
    );

    expect(res.status).toBe(400);
    expect(reportarCierreRecuperacionService).not.toHaveBeenCalled();
  });

  it("propaga 403, 404, 409 y 400 de negocio", async () => {
    vi.mocked(reportarCierreRecuperacionService).mockRejectedValueOnce(
      new ForbiddenError("Sin permiso")
    );
    expect(
      (
        await POST(
          crearRequest({ resumenCierre: "Resumen válido de terreno." }),
          { params: Promise.resolve({ id: misionId }) }
        )
      ).status
    ).toBe(403);

    vi.mocked(reportarCierreRecuperacionService).mockRejectedValueOnce(
      new NotFoundError("No encontrado")
    );
    expect(
      (
        await POST(
          crearRequest({ resumenCierre: "Resumen válido de terreno." }),
          { params: Promise.resolve({ id: misionId }) }
        )
      ).status
    ).toBe(404);

    vi.mocked(reportarCierreRecuperacionService).mockRejectedValueOnce(
      new ConflictError("Estado inválido")
    );
    expect(
      (
        await POST(
          crearRequest({ resumenCierre: "Resumen válido de terreno." }),
          { params: Promise.resolve({ id: misionId }) }
        )
      ).status
    ).toBe(409);

    vi.mocked(reportarCierreRecuperacionService).mockRejectedValueOnce(
      new BadRequestError("Activo individual no consumible")
    );
    expect(
      (
        await POST(
          crearRequest({ resumenCierre: "Resumen válido de terreno." }),
          { params: Promise.resolve({ id: misionId }) }
        )
      ).status
    ).toBe(400);
  });

  it("retorna 403 si el usuario no posee el permiso reportes:crear (BUG-H75-API-05)", async () => {
    vi.mocked(verificarPermiso).mockRejectedValueOnce(
      new ForbiddenError(`No cuenta con el permiso requerido: ${PERMISO_CREAR_REPORTE}`)
    );

    const res = await POST(
      crearRequest({ resumenCierre: "Resumen válido de terreno." }),
      { params: Promise.resolve({ id: misionId }) }
    );

    expect(res.status).toBe(403);
    expect(verificarPermiso).toHaveBeenCalledWith(usuarioId, PERMISO_CREAR_REPORTE);
    expect(reportarCierreRecuperacionService).not.toHaveBeenCalled();
  });
});
