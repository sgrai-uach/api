import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import { NextRequest } from "next/server";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import * as authService from "@/modules/seguridad/auth.service";
import * as kanbanService from "@/modules/incidentes/incidente-kanban.service";

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarAlgunPermiso: vi.fn(),
}));

vi.mock("@/modules/incidentes/incidente-kanban.service", () => ({
  listarIncidentesKanbanService: vi.fn(),
}));

describe("Route Handler GET /api/incidentes (Tablero Kanban y Supervisión H47)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe retornar 401 Unauthorized si falta la cabecera de autenticación", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockRejectedValueOnce(
      new UnauthorizedError("Se requiere cabecera de autenticación X-User-Id.")
    );

    const req = new NextRequest("http://localhost:3001/api/incidentes");
    const res = await GET(req);

    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.message).toContain("X-User-Id");
  });

  it("debe retornar 403 Forbidden si el usuario no tiene permisos incidentes:kanban ni incidentes:leer", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockRejectedValueOnce(
      new ForbiddenError("No cuenta con ninguno de los permisos requeridos: incidentes:kanban, incidentes:leer")
    );

    const req = new NextRequest("http://localhost:3001/api/incidentes", {
      headers: { "x-user-id": "00000000-0000-4000-8000-000000000002" },
    });
    const res = await GET(req);

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.message).toContain("incidentes:kanban");
    expect(json.message).toContain("incidentes:leer");
  });

  it("debe retornar 400 Bad Request si los parámetros de paginación o filtro son inválidos", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000003",
      nombre: "Encargado",
      rol: "Encargado",
      permisos: ["incidentes:kanban"],
      esAdmin: false,
    });

    const req = new NextRequest("http://localhost:3001/api/incidentes?limit=500", {
      headers: { "x-user-id": "00000000-0000-4000-8000-000000000003" },
    });
    const res = await GET(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.message).toContain("Parámetros de consulta inválidos");
  });

  it("debe retornar 200 OK con la lista paginada de incidentes para Encargado (incidentes:kanban)", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000003",
      nombre: "Encargado",
      rol: "Encargado",
      permisos: ["incidentes:kanban"],
      esAdmin: false,
    });

    vi.mocked(kanbanService.listarIncidentesKanbanService).mockResolvedValueOnce({
      message: "Listado de incidentes obtenido exitosamente",
      data: [
        {
          id: "a0000000-0000-4000-8000-000000000001",
          codigo: "INC-58291045",
          codigoSeguimiento: "58291045",
          tipoAfectacion: "Inundación",
          descripcion: "Anégose calzada",
          direccion: "Av. Picarte",
          latitud: -39.81,
          longitud: -73.24,
          estado: "REPORTADO",
          prioridad: "ALTA",
          requiereAsistenciaSocial: false,
          verificado: false,
          fuenteOrigen: "CHATBOT",
          informanteNombre: "Vecino",
          delegacionNombre: "Sur",
          totalMisiones: 0,
          eventoAtpId: null,
          creadoEn: "2026-09-22T10:00:00.000Z",
          actualizadoEn: "2026-09-22T10:00:00.000Z",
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
      paginacion: {
        total: 1,
        pagina: 1,
        limite: 20,
        totalPaginas: 1,
        tieneSiguiente: false,
        tieneAnterior: false,
      },
    });

    const req = new NextRequest("http://localhost:3001/api/incidentes?page=1&limit=20&estado=REPORTADO", {
      headers: { "x-user-id": "00000000-0000-4000-8000-000000000003" },
    });
    const res = await GET(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toHaveLength(1);
    expect(json.meta.total).toBe(1);
    expect(json.paginacion.total).toBe(1);
    expect(json.data[0].codigo).toBe("INC-58291045");
  });

  it("debe propagar filtros homogéneos H51 (delegacionId, estado, fechaDesde, fechaHasta, eventoAtpId, busqueda) al servicio", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });
    vi.mocked(kanbanService.listarIncidentesKanbanService).mockResolvedValueOnce({
      message: "Listado de incidentes obtenido exitosamente",
      data: [],
      meta: {
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
      paginacion: {
        total: 0,
        pagina: 1,
        limite: 20,
        totalPaginas: 0,
        tieneSiguiente: false,
        tieneAnterior: false,
      },
    });

    const req = new NextRequest(
      "http://localhost:3001/api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-10-01&fechaHasta=2026-10-31&eventoAtpId=50000000-0000-4000-8000-000000000001&busqueda=Picarte",
      { headers: { "x-user-id": "00000000-0000-4000-8000-000000000003" } }
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(kanbanService.listarIncidentesKanbanService).toHaveBeenCalledWith(
      expect.objectContaining({
        delegacionId: "30000000-0000-4000-8000-000000000001",
        estado: "EN_ATENCION",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
        busqueda: "Picarte",
      }),
      { enmascararPii: true }
    );
  });

  it("debe retornar 200 OK para Supervisor (incidentes:leer) con vista=supervision y rango de fechas (H47)", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor Estratégico",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });
    vi.mocked(kanbanService.listarIncidentesKanbanService).mockResolvedValueOnce({
      message: "Listado de incidentes obtenido exitosamente",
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
      "http://localhost:3001/api/incidentes?vista=supervision&fechaDesde=2026-10-01&fechaHasta=2026-10-31&page=1&limit=20",
      { headers: { "x-user-id": "00000000-0000-4000-8000-000000000010" } }
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(vi.mocked(authService.verificarAlgunPermiso).mock.calls[0]?.[1]).toEqual([
      "incidentes:kanban",
      "incidentes:leer",
    ]);
    expect(kanbanService.listarIncidentesKanbanService).toHaveBeenCalledWith(
      expect.objectContaining({
        vista: "supervision",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        page: 1,
        limit: 20,
      }),
      { enmascararPii: true }
    );
  });

  it("debe responder 400 cuando fechaDesde > fechaHasta en GET /api/incidentes (H51 / H47)", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor Estratégico",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });
    const req = new NextRequest(
      "http://localhost:3001/api/incidentes?vista=supervision&fechaDesde=2026-11-15&fechaHasta=2026-11-01",
      { headers: { "x-user-id": "00000000-0000-4000-8000-000000000010" } }
    );
    const res = await GET(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.message).toContain("Parámetros de consulta inválidos");
  });

  it("BUG-H51-API-01: permite acceso 200 OK a SUPERVISOR con incidentes:leer", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor Estratégico",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });
    vi.mocked(kanbanService.listarIncidentesKanbanService).mockResolvedValueOnce({
      message: "Listado de incidentes obtenido exitosamente",
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrev: false },
    });

    const req = new NextRequest("http://localhost:3001/api/incidentes?estado=EN_ATENCION", {
      headers: { "x-user-id": "00000000-0000-4000-8000-000000000010" },
    });
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(authService.verificarAlgunPermiso).toHaveBeenCalledWith(null, [
      "incidentes:kanban",
      "incidentes:leer",
    ]);
  });

  it("BUG-H51-API-03 / BUG-H47-API-02: ignora query params vacíos o con espacios y retorna 200 OK", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });
    vi.mocked(kanbanService.listarIncidentesKanbanService).mockResolvedValueOnce({
      message: "Listado de incidentes obtenido exitosamente",
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrev: false },
    });

    const req = new NextRequest(
      "http://localhost:3001/api/incidentes?vista=supervision&delegacionId=&estado=&prioridad=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20",
      { headers: { "x-user-id": "00000000-0000-4000-8000-000000000010" } }
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(kanbanService.listarIncidentesKanbanService).toHaveBeenCalledWith(
      {
        vista: "supervision",
        page: 1,
        limit: 20,
      },
      { enmascararPii: true }
    );
  });

  it("BUG-H51-API-05: rechaza busqueda mayor a 120 caracteres con 400 Bad Request", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });

    const larga = "a".repeat(121);
    const req = new NextRequest(`http://localhost:3001/api/incidentes?busqueda=${larga}`, {
      headers: { "x-user-id": "00000000-0000-4000-8000-000000000010" },
    });
    const res = await GET(req);

    expect(res.status).toBe(400);
  });

  it("BUG-H51-API-06: rechaza fecha inexistente (2026-02-30) con 400 Bad Request en lugar de 500", async () => {
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: ["incidentes:leer"],
      esAdmin: false,
    });

    const req = new NextRequest("http://localhost:3001/api/incidentes?fecha=2026-02-30", {
      headers: { "x-user-id": "00000000-0000-4000-8000-000000000010" },
    });
    const res = await GET(req);

    expect(res.status).toBe(400);
  });
});
