import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import * as hitoService from "@/modules/misiones/mision-hito.service";
import type { MisionHitoTimelineItem } from "@/modules/misiones/mision-hito.schema";

vi.mock("@/modules/seguridad/auth.guard", () => ({
  exigirUsuarioId: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: vi.fn(),
}));

vi.mock("@/modules/misiones/mision-hito.service", () => ({
  listarHitosMisionService: vi.fn(),
}));

describe("Route Handler GET /api/misiones/[id]/hitos (HU-23)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";
  const encargadoId = "00000000-0000-4000-8000-000000000003";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe retornar 401 si falta token Bearer válido", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockRejectedValueOnce(
      new UnauthorizedError("Se requiere cabecera de autenticación Authorization: Bearer <token>.")
    );

    const req = new NextRequest(`http://localhost:3000/api/misiones/${misionId}/hitos`);
    const res = await GET(req, { params: Promise.resolve({ id: misionId }) });

    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.message).toContain("Authorization");
  });

  it("debe retornar 403 si el usuario carece del permiso RBAC misiones:leer", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockResolvedValueOnce(
      "22222222-2222-4222-8222-222222222222"
    );
    vi.mocked(authService.verificarPermiso).mockRejectedValueOnce(
      new ForbiddenError("No cuenta con el permiso requerido: misiones:leer")
    );

    const req = new NextRequest(`http://localhost:3000/api/misiones/${misionId}/hitos`, {
      headers: { authorization: "Bearer token-valido" },
    });
    const res = await GET(req, { params: Promise.resolve({ id: misionId }) });

    expect(res.status).toBe(403);
    expect(authService.verificarPermiso).toHaveBeenCalledWith(
      "22222222-2222-4222-8222-222222222222",
      "misiones:leer"
    );
    const json = await res.json();
    expect(json.message).toContain("misiones:leer");
  });

  it("debe retornar 400 si el parámetro id no es un UUID válido", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockResolvedValueOnce(encargadoId);
    vi.mocked(authService.verificarPermiso).mockResolvedValueOnce({
      id: encargadoId,
      nombre: "Encargado Operaciones",
      rol: "Encargado",
    });

    const req = new NextRequest("http://localhost:3000/api/misiones/no-es-uuid/hitos", {
      headers: { authorization: "Bearer token-valido" },
    });
    const res = await GET(req, { params: Promise.resolve({ id: "no-es-uuid" }) });

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.message).toContain("no es un UUID válido");
  });

  it("debe retornar 404 si la misión no existe", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockResolvedValueOnce(encargadoId);
    vi.mocked(authService.verificarPermiso).mockResolvedValueOnce({
      id: encargadoId,
      nombre: "Encargado Operaciones",
      rol: "Encargado",
    });
    vi.mocked(hitoService.listarHitosMisionService).mockResolvedValueOnce(null);

    const req = new NextRequest(`http://localhost:3000/api/misiones/${misionId}/hitos`, {
      headers: { authorization: "Bearer token-valido" },
    });
    const res = await GET(req, { params: Promise.resolve({ id: misionId }) });

    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.message).toContain("No se encontró ninguna misión");
  });

  it("debe retornar 200 con lista vacía cuando la misión existe sin hitos", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockResolvedValueOnce(encargadoId);
    vi.mocked(authService.verificarPermiso).mockResolvedValueOnce({
      id: encargadoId,
      nombre: "Encargado Operaciones",
      rol: "Encargado",
    });
    vi.mocked(hitoService.listarHitosMisionService).mockResolvedValueOnce([]);

    const req = new NextRequest(`http://localhost:3000/api/misiones/${misionId}/hitos`, {
      headers: { authorization: "Bearer token-valido" },
    });
    const res = await GET(req, { params: Promise.resolve({ id: misionId }) });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toEqual([]);
  });

  it("debe retornar 200 con los hitos cronológicos formateados en hora chilena y coordenadas", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockResolvedValueOnce(encargadoId);
    vi.mocked(authService.verificarPermiso).mockResolvedValueOnce({
      id: encargadoId,
      nombre: "Encargado Operaciones",
      rol: "Encargado",
    });

    const hitosMock: MisionHitoTimelineItem[] = [
      {
        id: "70000000-0000-4000-8000-000000000001",
        misionId,
        hito: "DESPACHADA",
        etiqueta: "Despacho",
        descripcion: "Misión asignada a patrulla.",
        registradoPorId: encargadoId,
        registradoPor: {
          id: encargadoId,
          nombre: "Encargado Operaciones",
          email: "encargado@valdivia.cl",
          rolNombre: "Encargado",
        },
        latitud: null,
        longitud: null,
        tieneCoordenadas: false,
        metadatos: null,
        creadoEn: "2026-11-30T15:00:00.000Z",
        fechaLocal: "30-11-2026",
        horaLocal: "12:00:00",
        fechaHoraChile: "30-11-2026 12:00:00",
        zonaHoraria: "America/Santiago",
      },
      {
        id: "70000000-0000-4000-8000-000000000002",
        misionId,
        hito: "LLEGADA_TERRENO",
        etiqueta: "Llegada a Terreno",
        descripcion: "Unidad llegó al lugar.",
        registradoPorId: "00000000-0000-4000-8000-000000000005",
        registradoPor: {
          id: "00000000-0000-4000-8000-000000000005",
          nombre: "Carlos Gómez",
          email: "carlos@valdivia.cl",
          rolNombre: "Delegado de Cuadrilla",
        },
        latitud: -39.819588,
        longitud: -73.245209,
        tieneCoordenadas: true,
        metadatos: null,
        creadoEn: "2026-11-30T15:18:22.000Z",
        fechaLocal: "30-11-2026",
        horaLocal: "12:18:22",
        fechaHoraChile: "30-11-2026 12:18:22",
        zonaHoraria: "America/Santiago",
      },
    ];

    vi.mocked(hitoService.listarHitosMisionService).mockResolvedValueOnce(hitosMock);

    const req = new NextRequest(`http://localhost:3000/api/misiones/${misionId}/hitos`, {
      headers: { authorization: "Bearer token-valido" },
    });
    const res = await GET(req, { params: Promise.resolve({ id: misionId }) });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.message).toBe("Hitos cronológicos de la misión obtenidos exitosamente.");
    expect(json.data).toHaveLength(2);
    expect(json.data[0].etiqueta).toBe("Despacho");
    expect(json.data[1].tieneCoordenadas).toBe(true);
    expect(json.data[1].fechaHoraChile).toBe("30-11-2026 12:18:22");
  });

  it("debe retornar 500 ante un error inesperado", async () => {
    vi.mocked(authGuard.exigirUsuarioId).mockResolvedValueOnce(encargadoId);
    vi.mocked(authService.verificarPermiso).mockRejectedValueOnce(new Error("DB caída"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const req = new NextRequest(`http://localhost:3000/api/misiones/${misionId}/hitos`, {
      headers: { authorization: "Bearer token-valido" },
    });
    const res = await GET(req, { params: Promise.resolve({ id: misionId }) });

    expect(res.status).toBe(500);
  });
});
