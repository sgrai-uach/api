import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import * as incidenteMapaService from "@/modules/incidentes/incidente-mapa.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

describe("GET /api/incidentes/mapa (HU-49 / H19)", () => {
  const supervisorId = "00000000-0000-4000-8000-000000000010";
  const encargadoId = "00000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe retornar 401 si falta token de autenticación", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(null);
    vi.spyOn(authService, "verificarAlgunPermiso").mockRejectedValueOnce(
      new UnauthorizedError("Se requiere cabecera de autenticación")
    );

    const req = new NextRequest("http://localhost:3001/api/incidentes/mapa");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("debe retornar 403 si el rol carece de geolocalizacion:mapa:leer o incidentes:kanban", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000002"
    );
    vi.spyOn(authService, "verificarAlgunPermiso").mockRejectedValueOnce(
      new ForbiddenError("No cuenta con ninguno de los permisos requeridos")
    );

    const req = new NextRequest("http://localhost:3001/api/incidentes/mapa");
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it("debe retornar 400 si bbox (incluyendo segmentos vacíos) o estado son inválidos", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValue({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });

    const req1 = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?bbox=invalido&estado=RESUELTO"
    );
    const res1 = await GET(req1);
    expect(res1.status).toBe(400);
    const json1 = await res1.json();
    expect(json1.errors.length).toBeGreaterThanOrEqual(2);

    const req2 = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?bbox=-73.30,,-73.18,10"
    );
    const res2 = await GET(req2);
    expect(res2.status).toBe(400);
  });

  it("debe retornar 200 con la capa estándar de incidentes para Supervisor con permiso geolocalizacion:mapa:leer", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    const spyAuth = vi
      .spyOn(authService, "verificarAlgunPermiso")
      .mockResolvedValueOnce({
        id: supervisorId,
        nombre: "Supervisor Estratégico",
        rol: "Supervisor Estratégico",
        permisos: [PERMISO_VER_MAPA],
      });
    const spyListar = vi
      .spyOn(incidenteMapaService, "listarIncidentesMapaService")
      .mockResolvedValueOnce({
        message: "Capa de incidentes activos obtenida exitosamente.",
        data: [],
        meta: { total: 0, devueltos: 0, limite: 2000, truncado: false },
      });

    const req = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?bbox=-73.45,-39.90,-73.15,-39.75"
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(spyAuth).toHaveBeenCalledWith(supervisorId, [
      PERMISO_VER_MAPA,
      PERMISO_KANBAN_INCIDENTES,
    ]);
    expect(spyListar).toHaveBeenCalledWith({
      bbox: "-73.45,-39.90,-73.15,-39.75",
    });
  });

  it("debe retornar 200 en formato GeoJSON cuando se solicita formato=geojson y filtro FIBE", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(encargadoId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: encargadoId,
      nombre: "Encargado",
      rol: "Encargado",
      permisos: [PERMISO_KANBAN_INCIDENTES],
    });
    const spyListar = vi
      .spyOn(incidenteMapaService, "listarIncidentesMapaService")
      .mockResolvedValueOnce({
        type: "FeatureCollection",
        features: [],
        metadata: { total: 0, srid: 4326 },
      });

    const req = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?requiereAsistenciaSocial=true&formato=geojson"
    );
    const res = await GET(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.type).toBe("FeatureCollection");
    expect(spyListar).toHaveBeenCalledWith({
      requiereAsistenciaSocial: true,
      formato: "geojson",
    });
  });

  it("debe retornar 500 si ocurre un error inesperado", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });
    vi.spyOn(incidenteMapaService, "listarIncidentesMapaService").mockRejectedValueOnce(
      new Error("Fallo DB")
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const req = new NextRequest("http://localhost:3001/api/incidentes/mapa");
    const res = await GET(req);
    expect(res.status).toBe(500);
  });

  it("BUG-H51-WEB-01: normaliza parámetros vacíos de URLSearchParams a 200 OK y propaga los 6 filtros H51", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValue({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });
    const spyListar = vi
      .spyOn(incidenteMapaService, "listarIncidentesMapaService")
      .mockResolvedValue({
        message: "Capa de incidentes activos obtenida exitosamente.",
        data: [],
        meta: { total: 0, devueltos: 0, limite: 2000, truncado: false },
      });

    const reqVacios = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20"
    );
    const resVacios = await GET(reqVacios);
    expect(resVacios.status).toBe(200);
    expect(spyListar).toHaveBeenNthCalledWith(1, {});

    const reqConFiltros = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-10-01&fechaHasta=2026-10-31&eventoAtpId=50000000-0000-4000-8000-000000000001&busqueda=%20Picarte%20"
    );
    const resConFiltros = await GET(reqConFiltros);
    expect(resConFiltros.status).toBe(200);
    expect(spyListar).toHaveBeenNthCalledWith(2, {
      delegacionId: "30000000-0000-4000-8000-000000000001",
      estado: "EN_ATENCION",
      fechaDesde: "2026-10-01",
      fechaHasta: "2026-10-31",
      eventoAtpId: "50000000-0000-4000-8000-000000000001",
      busqueda: "Picarte",
    });
  });

  it("BUG-H51-WEB-01: retorna 400 si el rango de fechas en /api/incidentes/mapa está invertido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });

    const req = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?fechaDesde=2026-11-10&fechaHasta=2026-11-01"
    );
    const res = await GET(req);
    expect(res.status).toBe(400);
  });
});
