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

describe("GET /api/incidentes/mapa (HU-49)", () => {
  const supervisorId = "00000000-0000-4000-8000-000000000010";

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

  it("debe retornar 400 si bbox o estado son inválidos", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });

    const req = new NextRequest(
      "http://localhost:3001/api/incidentes/mapa?bbox=invalido&estado=RESUELTO"
    );
    const res = await GET(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("debe retornar 200 con la capa de incidentes para Supervisor con permiso geolocalizacion:mapa:leer", async () => {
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
});
