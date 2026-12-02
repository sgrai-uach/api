/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { PATCH } from "../route";
import * as asistenciaSocialService from "@/modules/eventos-atp/asistencia-social.service";
import * as authGuard from "@/modules/seguridad/auth.guard";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/modules/seguridad/errors";
import type { EventoAsistenciaSocialResponse } from "@/modules/eventos-atp/asistencia-social.schema";

const CASO_ID = "70000000-0000-4000-8000-000000000001";
const USUARIO_ID = "00000000-0000-4000-8000-000000000006";

const casoFinalizado: EventoAsistenciaSocialResponse = {
  id: CASO_ID,
  codigo: "AS-2026-0001",
  descripcion: "Vivienda anegada con requerimiento FIBE.",
  tipoAfectacion: "VIVIENDA_ANEGADA",
  personasAfectadas: 4,
  familiasAfectadas: 1,
  direccionTexto: "Calle Los Alerces 1420",
  latitud: -39.8234,
  longitud: -73.2189,
  prioridad: "ALTA",
  estado: "FINALIZADO",
  fechaCierre: "2026-11-20T15:30:00.000Z",
  observacionesCierre: "Se entrega kit de emergencia.",
  contactoNombre: null,
  contactoTelefono: null,
  contactoRut: null,
  delegacionId: null,
  delegacionNombre: null,
  incidenteId: null,
  eventoAtpId: null,
  asistenteSocialId: null,
  asistenteSocialNombre: null,
  creadoPor: {
    id: "00000000-0000-4000-8000-000000000003",
    nombre: "Encargado de Operaciones",
  },
  creadoEn: "2026-11-01T10:00:00.000Z",
  actualizadoEn: "2026-11-20T15:30:00.000Z",
};

function crearRequest(body: unknown): NextRequest {
  return new NextRequest(
    `http://localhost:3000/api/eventos-atp/asistencia-social/${CASO_ID}`,
    {
      method: "PATCH",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }
  );
}

function crearContexto(id = CASO_ID) {
  return { params: Promise.resolve({ id }) };
}

describe("PATCH /api/eventos-atp/asistencia-social/{id} (H72)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe responder 401 si no hay usuario autenticado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(null);

    const res = await PATCH(
      crearRequest({ estado: "FINALIZADO" }),
      crearContexto()
    );

    expect(res.status).toBe(401);
  });

  it("debe responder 400 si el id no es un UUID válido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);

    const res = await PATCH(
      crearRequest({ estado: "FINALIZADO" }),
      crearContexto("no-es-uuid")
    );

    expect(res.status).toBe(400);
  });

  it("debe responder 400 si el cuerpo no es JSON válido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);

    const res = await PATCH(crearRequest("{invalido"), crearContexto());

    expect(res.status).toBe(400);
  });

  it("debe responder 400 si el estado solicitado no es FINALIZADO", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);

    const res = await PATCH(
      crearRequest({ estado: "DESCARTADO" }),
      crearContexto()
    );

    expect(res.status).toBe(400);
  });

  it("debe responder 403 si el usuario carece del permiso", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);
    vi.spyOn(
      asistenciaSocialService,
      "finalizarCasoSocialService"
    ).mockRejectedValueOnce(
      new ForbiddenError(
        "No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"
      )
    );

    const res = await PATCH(
      crearRequest({ estado: "FINALIZADO" }),
      crearContexto()
    );

    expect(res.status).toBe(403);
  });

  it("debe responder 404 si el caso no existe", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);
    vi.spyOn(
      asistenciaSocialService,
      "finalizarCasoSocialService"
    ).mockRejectedValueOnce(new NotFoundError("Caso no encontrado."));

    const res = await PATCH(
      crearRequest({ estado: "FINALIZADO" }),
      crearContexto()
    );

    expect(res.status).toBe(404);
  });

  it("debe responder 409 con codigo ESTADO_NO_FINALIZABLE si el estado es distinto", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);
    vi.spyOn(
      asistenciaSocialService,
      "finalizarCasoSocialService"
    ).mockRejectedValueOnce(
      new ConflictError("Estado no finalizable.", "ESTADO_NO_FINALIZABLE", {
        estadoActual: "PENDIENTE",
      })
    );

    const res = await PATCH(
      crearRequest({ estado: "FINALIZADO" }),
      crearContexto()
    );
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.codigo).toBe("ESTADO_NO_FINALIZABLE");
    expect(body.detalles).toEqual({ estadoActual: "PENDIENTE" });
  });

  it("debe responder 200 con el caso finalizado y el dictamen persistido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(USUARIO_ID);
    const spy = vi
      .spyOn(asistenciaSocialService, "finalizarCasoSocialService")
      .mockResolvedValueOnce(casoFinalizado);

    const res = await PATCH(
      crearRequest({
        estado: "FINALIZADO",
        observacionesCierre: "Se entrega kit de emergencia.",
      }),
      crearContexto()
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.estado).toBe("FINALIZADO");
    expect(body.data.fechaCierre).toBe("2026-11-20T15:30:00.000Z");
    expect(spy).toHaveBeenCalledWith(
      CASO_ID,
      {
        estado: "FINALIZADO",
        observacionesCierre: "Se entrega kit de emergencia.",
      },
      USUARIO_ID
    );
  });
});
