import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST, GET } from "../route";
import * as eventoAtpService from "@/modules/eventos-atp/evento-atp.service";
import * as authGuard from "@/modules/seguridad/auth.guard";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
} from "@/modules/seguridad/errors";
import type {
  EventoAtpResponse,
  ListarEventosAtpResponse,
} from "@/modules/eventos-atp/evento-atp.schema";

describe("Route Handler POST /api/eventos-atp (H61)", () => {
  const adminId = "00000000-0000-4000-8000-000000000001";

  const payloadValido = {
    nombre: "Sistema Frontal Mayo 2026",
    descripcion:
      "Sistema frontal con precipitaciones intensas y vientos moderados a fuertes durante 48 horas.",
    tipoAmenaza: "METEOROLOGICA",
    nivelAlerta: "AMARILLA",
    fechaInicio: "2026-05-01T10:00",
    fechaTermino: "2026-05-03T18:00",
    delegacionIds: ["30000000-0000-4000-8000-000000000001"],
  };

  const respuestaEvento: EventoAtpResponse = {
    id: "50000000-0000-4000-8000-000000000001",
    codigo: "ATP-2026-0001",
    nombre: payloadValido.nombre,
    descripcion: payloadValido.descripcion,
    tipoAmenaza: "METEOROLOGICA",
    nivelAlerta: "AMARILLA",
    fechaInicio: "2026-05-01T10:00:00.000Z",
    fechaTermino: "2026-05-03T18:00:00.000Z",
    estado: "ACTIVO",
    delegaciones: [
      {
        id: "30000000-0000-4000-8000-000000000001",
        codigo: "DEL_NORTE",
        nombre: "Delegación Municipal Norte",
      },
    ],
    creadoPorId: adminId,
    creadoEn: "2026-05-01T09:55:00.000Z",
    actualizadoEn: "2026-05-01T09:55:00.000Z",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe responder 401 si no se proporciona usuario autenticado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(null);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);

    expect(res.status).toBe(401);
  });

  it("debe responder 400 si el cuerpo no es JSON válido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: "{no-es-json",
    });

    const res = await POST(req);

    expect(res.status).toBe(400);
  });

  it("debe responder 400 si la validación Zod falla", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify({
        ...payloadValido,
        nombre: "",
        fechaTermino: "2026-04-01T10:00",
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.errors.length).toBeGreaterThan(0);
  });

  it("debe responder 403 si el usuario carece del permiso eventos_atp:crear", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);
    vi.spyOn(eventoAtpService, "crearEventoAtpService").mockRejectedValueOnce(
      new ForbiddenError("No cuenta con el permiso requerido")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);

    expect(res.status).toBe(403);
  });

  it("debe responder 201 y devolver el Evento ATP creado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);
    vi.spyOn(eventoAtpService, "crearEventoAtpService").mockResolvedValueOnce(
      respuestaEvento
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.message).toContain("exitosamente");
    expect(json.data).toMatchObject({
      codigo: "ATP-2026-0001",
      estado: "ACTIVO",
    });
  });

  it("debe responder 409 cuando el código del Evento ATP ya existe", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);
    vi.spyOn(eventoAtpService, "crearEventoAtpService").mockRejectedValueOnce(
      new ConflictError(
        "Ya existe un Evento ATP registrado con el código 'ATP-2026-0001'."
      )
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.message).toContain("Ya existe un Evento ATP");
  });

  it("debe responder 400 cuando las delegaciones no existen o están inactivas", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);
    vi.spyOn(eventoAtpService, "crearEventoAtpService").mockRejectedValueOnce(
      new BadRequestError(
        "Las siguientes delegaciones no existen en el sistema: 30000000-0000-4000-8000-999999999999."
      )
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.message).toContain("no existen en el sistema");
  });

  it("debe responder 400 cuando las fechas no cumplen el formato ISO-8601 estricto", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify({
        ...payloadValido,
        fechaInicio: "2026-02-30T10:00",
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.errors.length).toBeGreaterThan(0);
  });

  it("debe aceptar un código vacío y delegar la autogeneración del correlativo", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(adminId);
    const spy = vi
      .spyOn(eventoAtpService, "crearEventoAtpService")
      .mockResolvedValueOnce(respuestaEvento);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "POST",
      body: JSON.stringify({ ...payloadValido, codigo: "" }),
    });

    const res = await POST(req);

    expect(res.status).toBe(201);
    expect(spy.mock.calls[0][0].codigo).toBeUndefined();
  });
});

describe("Route Handler GET /api/eventos-atp (H60)", () => {
  const encargadoId = "00000000-0000-4000-8000-000000000003";

  const respuestaListado: ListarEventosAtpResponse = {
    message: "Listado de Eventos ATP obtenido exitosamente.",
    data: [
      {
        id: "50000000-0000-4000-8000-000000000001",
        codigo: "ATP-2026-0001",
        nombre: "Sistema Frontal Mayo 2026",
        descripcion: "Sistema frontal con precipitaciones intensas.",
        tipoAmenaza: "METEOROLOGICA",
        nivelAlerta: "AMARILLA",
        fechaInicio: "2026-05-01T10:00:00.000Z",
        fechaTermino: "2026-05-03T18:00:00.000Z",
        estado: "ACTIVO",
        delegaciones: [],
        creadoPorId: encargadoId,
        creadoEn: "2026-05-01T09:55:00.000Z",
        actualizadoEn: "2026-05-01T09:55:00.000Z",
        totalVinculados: 3,
      },
    ],
    meta: {
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    },
    total: 1,
    totalPages: 1,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe responder 401 si no hay usuario autenticado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(null);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "GET",
    });

    const res = await GET(req);

    expect(res.status).toBe(401);
  });

  it("debe responder 400 ante parámetros de consulta inválidos", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(encargadoId);

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp?estado=DESCONOCIDO",
      { method: "GET" }
    );

    const res = await GET(req);

    expect(res.status).toBe(400);
  });

  it("debe responder 200 con el listado de Eventos ATP", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(encargadoId);
    vi.spyOn(eventoAtpService, "listarEventosAtpService").mockResolvedValueOnce(
      respuestaListado
    );

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp?estado=ACTIVO",
      { method: "GET" }
    );

    const res = await GET(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].totalVinculados).toBe(3);
    expect(eventoAtpService.listarEventosAtpService).toHaveBeenCalledWith(
      expect.objectContaining({ estado: "ACTIVO" }),
      encargadoId
    );
  });

  it("debe responder 403 si el control RBAC lo rechaza", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(encargadoId);
    vi.spyOn(eventoAtpService, "listarEventosAtpService").mockRejectedValueOnce(
      new ForbiddenError()
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp", {
      method: "GET",
    });

    const res = await GET(req);

    expect(res.status).toBe(403);
  });

  it("debe tratar estado, tipoAmenaza y delegacionId vacíos como filtros omitidos", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(encargadoId);
    vi.spyOn(eventoAtpService, "listarEventosAtpService").mockResolvedValueOnce({
      message: "Listado de Eventos ATP obtenido exitosamente.",
      data: [],
      meta: {
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
      total: 0,
      totalPages: 0,
    });

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp?estado=&tipoAmenaza=&delegacionId=",
      { method: "GET" }
    );

    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(eventoAtpService.listarEventosAtpService).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: undefined,
        tipoAmenaza: undefined,
        delegacionId: undefined,
      }),
      encargadoId
    );
  });

  it("debe responder 200 con data vacío y total 0 cuando no hay registros", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(encargadoId);
    vi.spyOn(eventoAtpService, "listarEventosAtpService").mockResolvedValueOnce({
      message: "Listado de Eventos ATP obtenido exitosamente.",
      data: [],
      meta: {
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
      total: 0,
      totalPages: 0,
    });

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp?estado=TODOS&tipoAmenaza=METEOROLOGICA&fechaDesde=2026-05-01&fechaHasta=2026-05-31",
      { method: "GET" }
    );

    const res = await GET(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data).toEqual([]);
    expect(json.total).toBe(0);
    expect(json.meta.total).toBe(0);
    expect(eventoAtpService.listarEventosAtpService).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: "TODOS",
        tipoAmenaza: "METEOROLOGICA",
        fechaDesde: "2026-05-01",
        fechaHasta: "2026-05-31",
      }),
      encargadoId
    );
  });
});
