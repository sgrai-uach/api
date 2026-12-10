/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST, GET } from "../route";
import * as eventoPrevencionService from "@/modules/eventos-atp/evento-prevencion.service";
import * as authGuard from "@/modules/seguridad/auth.guard";
import { seguridadService } from "@/modules/seguridad/service";
import {
  UnauthorizedError,
  ForbiddenError,
} from "@/modules/seguridad/errors";
import {
  BadRequestError,
  EventoAtpNoActivoError,
  PatrullaNoDisponibleError,
  NotFoundError,
  RecursoNoDisponibleError,
  StockInsuficienteError,
} from "@/modules/eventos-atp/evento-prevencion.service";

describe("Route Handlers /api/eventos-atp/prevencion (HU-30)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const payloadValido = {
    nombre: "Inspección preventiva y limpieza de cauce",
    descripcion: "Revisión técnica de colectores en sector Angachilla ante pronóstico de lluvias.",
    sector: "Humedal Angachilla",
    direccionTexto: "Pasaje Los Robles s/n con Simpson",
    prioridad: "ALTA",
    delegacionId: "30000000-0000-4000-8000-000000000001",
    puntoCriticoId: "40000000-0000-4000-8000-000000000001",
    latitud: -39.8456,
    longitud: -73.2389,
    patrullaId: "50000000-0000-4000-8000-000000000001",
    recursos: [
      {
        recursoId: "00000000-0000-4000-8000-000000000001",
        cantidad: 5,
      },
    ],
  };

  it("debe retornar 401 si no se envía cabecera de autenticación o token inválido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockRejectedValueOnce(
      new UnauthorizedError("Token de sesión inválido o expirado.")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.message).toContain("Token de sesión inválido");
  });

  it("debe retornar 403 si el usuario no tiene permisos suficientes para crear eventos de prevención", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000099"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockRejectedValueOnce(
      new ForbiddenError("Acceso denegado. Permiso insuficiente.")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.message).toContain("Acceso denegado");
  });

  it("debe retornar 400 si el cuerpo de la petición no es un JSON válido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: "json-invalido{",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.message).toContain("JSON válido");
  });

  it("debe retornar 400 si la validación de entrada falla (descripción corta o delegación ausente)", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify({
        ...payloadValido,
        descripcion: "ab", // menos de 5 caracteres
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.message).toContain("Datos de entrada inválidos");
    expect(body.errors).toBeDefined();
  });

  it("debe retornar 404 si la patrulla, delegación o punto crítico no existen", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService").mockRejectedValueOnce(
      new NotFoundError("La patrulla verificadora indicada no fue encontrada.")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.message).toContain("no fue encontrada");
  });

  it("debe retornar 409 si la patrulla verificadora no está disponible", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService").mockRejectedValueOnce(
      new PatrullaNoDisponibleError(
        'La patrulla "Patrulla Alfa" no está disponible para asignación (estado actual: EN_VERIFICACION).'
      )
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.message).toContain("no está disponible");
  });

  it("debe retornar 409 si el stock de recursos solicitados es insuficiente", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService").mockRejectedValueOnce(
      new StockInsuficienteError(
        'Stock insuficiente para el recurso "Sacos de Arena". Solicitado: 5, Disponible: 2.'
      )
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.message).toContain("Stock insuficiente");
  });

  it("debe retornar 201 y el evento creado si la solicitud es válida (flujo feliz)", async () => {
    const mockRespuesta = {
      id: "70000000-0000-4000-8000-000000000001",
      codigo: "PREV-2026-0001",
      nombre: payloadValido.nombre,
      descripcion: payloadValido.descripcion,
      sector: payloadValido.sector,
      direccionTexto: payloadValido.direccionTexto,
      prioridad: "MEDIA" as const,
      estado: "PLANIFICADA" as const,
      eventoAtpId: null,
      latitud: payloadValido.latitud,
      longitud: payloadValido.longitud,
      puntoCritico: {
        id: payloadValido.puntoCriticoId,
        codigo: "PC-ANG-01",
        nombre: "Sector Humedal Angachilla",
      },
      delegacion: {
        id: payloadValido.delegacionId,
        codigo: "DEL-SUR",
        nombre: "Delegación Municipal Sur",
      },
      mision: {
        id: "60000000-0000-4000-8000-000000000001",
        codigo: "MIS-2026-0001",
        titulo: payloadValido.nombre,
        estado: "DESPACHADA",
        tipoMision: "PREVENCION",
      },
      patrulla: {
        id: payloadValido.patrullaId,
        nombre: "Patrulla Verificadora Alfa",
        estado: "EN_PREVENCION",
      },
      recursos: [
        {
          recursoId: payloadValido.recursos[0].recursoId,
          nombre: "Sacos de Arena",
          cantidadAsignada: 5,
        },
      ],
      creadoPorId: "00000000-0000-4000-8000-000000000001",
      creadoEn: new Date().toISOString(),
      actualizadoEn: new Date().toISOString(),
    };

    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService").mockResolvedValueOnce(
      mockRespuesta
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.message).toContain("creado y patrulla despachada exitosamente");
    expect(body.data.codigo).toBe("PREV-2026-0001");
    expect(body.data.mision.estado).toBe("DESPACHADA");
    expect(body.data.patrulla.estado).toBe("EN_PREVENCION");
  });

  it("debe retornar 500 si ocurre un error inesperado no controlado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService").mockRejectedValueOnce(
      new Error("Fallo de conexión a la base de datos")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.message).toContain("Error interno del servidor");
  });

  it("debe retornar 409 cuando el servicio lanza RecursoNoDisponibleError y 400 ante BadRequestError (BUG-H33-API-01)", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue("00000000-0000-4000-8000-000000000001");
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValue({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService")
      .mockRejectedValueOnce(new RecursoNoDisponibleError("Activo en mantención."))
      .mockRejectedValueOnce(new BadRequestError("Cantidad inválida para activo individual."));

    const req409 = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });
    const res409 = await POST(req409);
    expect(res409.status).toBe(409);

    const req400 = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify(payloadValido),
    });
    const res400 = await POST(req400);
    expect(res400.status).toBe(400);
  });

  it("debe retornar 409 cuando el Evento ATP vinculado no está ACTIVO (BUG-H33-API-02)", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    vi.spyOn(eventoPrevencionService, "crearEventoPrevencionService").mockRejectedValueOnce(
      new EventoAtpNoActivoError("El Evento ATP 'ATP-2026-0001' no está ACTIVO y no admite vinculaciones.")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: JSON.stringify({
        ...payloadValido,
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.message).toContain("no está ACTIVO");
  });
});

describe("Route Handler GET /api/eventos-atp/prevencion (H76 - Estándar H34)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe retornar 401 si no se envía cabecera de autenticación", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockRejectedValueOnce(
      new UnauthorizedError("Se requiere token Bearer o cabecera X-User-Id.")
    );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("debe retornar 403 con mensaje explícito si el usuario no tiene el permiso prevencion:eventos:leer", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000099"
    );
    const spyValidar = vi
      .spyOn(seguridadService, "validarAccesoRoles")
      .mockRejectedValueOnce(
        new ForbiddenError("Acceso denegado. Se requiere el permiso 'prevencion:eventos:leer'.")
      );

    const req = new NextRequest("http://localhost:3000/api/eventos-atp/prevencion", {
      headers: { authorization: "Bearer valid-token" },
    });
    const res = await GET(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.message).toContain("prevencion:eventos:leer");
    expect(spyValidar).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000099",
      ["prevencion:eventos:leer", "eventos_atp:vincular"],
      "Acceso denegado. Se requiere el permiso 'prevencion:eventos:leer' o 'eventos_atp:vincular' para consultar eventos de prevención."
    );
  });

  it("debe ignorar query params opcionales vacíos (?delegacionId=&estado=) y retornar 200 OK", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);
    const spyListar = vi
      .spyOn(eventoPrevencionService, "listarEventosPrevencionService")
      .mockResolvedValueOnce({
        message: "Eventos de prevención obtenidos exitosamente.",
        data: [],
        meta: {
          total: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
        },
      });

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp/prevencion?delegacionId=&estado=&busqueda=%20%20",
      { headers: { authorization: "Bearer valid-token" } }
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(spyListar).toHaveBeenCalledWith(
      { page: 1, limit: 20 },
      "00000000-0000-4000-8000-000000000001"
    );
  });

  it("debe retornar 400 si delegacionId o estado son inválidos", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp/prevencion?delegacionId=invalido&estado=NO_EXISTE",
      { headers: { authorization: "Bearer valid-token" } }
    );
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.errors).toBeDefined();
    expect(body.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("debe retornar 200 con listado paginado estándar H34 y filtros aplicados", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);

    const respuestaMock = {
      message: "Eventos de prevención obtenidos exitosamente.",
      data: [
        {
          id: "80000000-0000-4000-8000-000000000001",
          codigo: "PREV-2026-0001",
          nombre: "Limpieza de sumideros en Angachilla",
          descripcion: "Despeje preventivo de rejillas",
          sector: "Humedal Angachilla",
          direccionTexto: "Av. Simpson s/n",
          prioridad: "ALTA" as const,
          estado: "EN_EJECUCION" as const,
          latitud: -39.8456,
          longitud: -73.2389,
          ubicacionGeoJson: {
            type: "Point" as const,
            coordinates: [-73.2389, -39.8456] as [number, number],
          },
          puntoCritico: {
            id: "40000000-0000-4000-8000-000000000001",
            codigo: "PC-SUR-001",
            nombre: "Colector Angachilla",
            descripcion: "Punto crítico de anegamiento",
            tipoRiesgo: "Inundación",
            prioridad: "ALTA" as const,
            latitud: -39.8456,
            longitud: -73.2389,
            ubicacionGeoJson: {
              type: "Point" as const,
              coordinates: [-73.2389, -39.8456] as [number, number],
            },
          },
          delegacion: {
            id: "30000000-0000-4000-8000-000000000002",
            codigo: "SUR",
            nombre: "Delegación Municipal Sur",
          },
          mision: {
            id: "60000000-0000-4000-8000-000000000001",
            codigo: "MIS-2026-0010",
            titulo: "Limpieza de sumideros en Angachilla",
            estado: "EN_CURSO",
            tipoMision: "PREVENCION",
            fechaInicio: "2026-11-19T01:00:00.000Z",
            fechaCierre: null,
          },
          patrulla: {
            id: "50000000-0000-4000-8000-000000000001",
            nombre: "Patrulla Sur 1",
            estado: "EN_PREVENCION",
          },
          cuadrilla: null,
          recursos: [],
          creadoPorId: "00000000-0000-4000-8000-000000000001",
          creadoEn: "2026-11-19T00:00:00.000Z",
          actualizadoEn: "2026-11-19T01:00:00.000Z",
        },
      ],
      meta: {
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    };

    const spyListar = vi
      .spyOn(eventoPrevencionService, "listarEventosPrevencionService")
      .mockResolvedValueOnce(respuestaMock);

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp/prevencion?page=1&limit=10&estado=EN_EJECUCION&delegacionId=30000000-0000-4000-8000-000000000002&busqueda=Angachilla",
      { headers: { authorization: "Bearer valid-token" } }
    );

    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.meta.total).toBe(1);
    expect(body.data[0].puntoCritico.ubicacionGeoJson).toEqual({
      type: "Point",
      coordinates: [-73.2389, -39.8456],
    });
    expect(spyListar).toHaveBeenCalledWith(
      {
        page: 1,
        limit: 10,
        estado: "EN_EJECUCION",
        delegacionId: "30000000-0000-4000-8000-000000000002",
        busqueda: "Angachilla",
      },
      "00000000-0000-4000-8000-000000000001"
    );
  });

  it("filtra por Evento ATP y entrega la respuesta estándar H34", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.spyOn(seguridadService, "validarAccesoRoles").mockResolvedValueOnce({} as any);

    const spyListar = vi
      .spyOn(eventoPrevencionService, "listarEventosPrevencionService")
      .mockResolvedValueOnce({
        message: "Eventos de prevención obtenidos exitosamente.",
        data: [],
        meta: {
          total: 0,
          page: 1,
          limit: 10,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
        },
      });

    const req = new NextRequest(
      "http://localhost:3000/api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001&page=1&limit=10",
      { headers: { authorization: "Bearer valid-token" } }
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(spyListar).toHaveBeenCalledWith(
      expect.objectContaining({
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
        page: 1,
        limit: 10,
      }),
      "00000000-0000-4000-8000-000000000001"
    );
  });
});
