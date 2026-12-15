import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import * as recursoMapaService from "@/modules/recursos-y-personal/recurso-mapa.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import {
  PERMISO_LEER_RECURSO,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

describe("GET /api/recursos/mapa (HU-49)", () => {
  const supervisorId = "00000000-0000-4000-8000-000000000010";

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe retornar 401 si no existe autenticación", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(null);
    vi.spyOn(authService, "verificarAlgunPermiso").mockRejectedValueOnce(
      new UnauthorizedError("No autorizado")
    );

    const req = new NextRequest("http://localhost:3001/api/recursos/mapa");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("debe retornar 403 si carece de geolocalizacion:mapa:leer o recursos:leer", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(
      "00000000-0000-4000-8000-000000000002"
    );
    vi.spyOn(authService, "verificarAlgunPermiso").mockRejectedValueOnce(
      new ForbiddenError("Permiso requerido")
    );

    const req = new NextRequest("http://localhost:3001/api/recursos/mapa");
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it("debe retornar 400 si estado o bbox es inválido", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });

    const req = new NextRequest(
      "http://localhost:3001/api/recursos/mapa?estado=NO_DISPONIBLE"
    );
    const res = await GET(req);
    expect(res.status).toBe(400);
  });

  it("debe retornar 200 para Supervisor con permiso geolocalizacion:mapa:leer", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    const spyAuth = vi
      .spyOn(authService, "verificarAlgunPermiso")
      .mockResolvedValueOnce({
        id: supervisorId,
        nombre: "Supervisor Estratégico",
        rol: "Supervisor Estratégico",
        permisos: [PERMISO_VER_MAPA],
      });
    vi.spyOn(recursoMapaService, "listarRecursosMapaService").mockResolvedValueOnce({
      message: "Capa de recursos individuales obtenida exitosamente.",
      data: [],
      meta: { total: 0, devueltos: 0, limite: 2000, truncado: false },
    });

    const req = new NextRequest("http://localhost:3001/api/recursos/mapa");
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(spyAuth).toHaveBeenCalledWith(supervisorId, [
      PERMISO_VER_MAPA,
      PERMISO_LEER_RECURSO,
    ]);
  });

  it("debe retornar 500 ante fallos inesperados", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValueOnce(supervisorId);
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: supervisorId,
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: [PERMISO_VER_MAPA],
    });
    vi.spyOn(recursoMapaService, "listarRecursosMapaService").mockRejectedValueOnce(
      new Error("Error DB")
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const req = new NextRequest("http://localhost:3001/api/recursos/mapa");
    const res = await GET(req);
    expect(res.status).toBe(500);
  });
});
