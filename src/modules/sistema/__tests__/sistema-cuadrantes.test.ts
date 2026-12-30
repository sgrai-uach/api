import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  CrearCuadranteInputSchema,
  ActualizarCuadranteInputSchema,
} from "../schema";
import {
  construirMultiPolygonDesdeCoordenadas,
  extraerCoordenadasDesdeGeoJson,
} from "@/modules/geolocalizacion/cuadrante-spatial";

const {
  mockVerificarLeer,
  mockVerificarEditar,
  mockListarCuadrantes,
  mockCrearCuadrante,
  mockActualizarCuadrante,
  mockEliminarCuadrante,
  mockRegistrarAuditoria,
  mockInvalidarCache,
  mockNotificarCuadrantes,
} = vi.hoisted(() => ({
  mockVerificarLeer: vi.fn(),
  mockVerificarEditar: vi.fn(),
  mockListarCuadrantes: vi.fn(),
  mockCrearCuadrante: vi.fn(),
  mockActualizarCuadrante: vi.fn(),
  mockEliminarCuadrante: vi.fn(),
  mockRegistrarAuditoria: vi.fn(),
  mockInvalidarCache: vi.fn(),
  mockNotificarCuadrantes: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.guard", () => ({
  verificarLeerConfiguracionSistema: mockVerificarLeer,
  verificarEditarConfiguracionSistema: mockVerificarEditar,
}));

vi.mock("@/lib/logging/security-logger", () => ({
  registrarAuditoriaSeguridad: mockRegistrarAuditoria,
}));

vi.mock("@/modules/geolocalizacion/cuadrante-limites.importer", () => ({
  invalidarCacheLimitesCuadrantes: mockInvalidarCache,
}));

vi.mock("@/lib/socket", () => ({
  notificarCuadrantesActualizados: mockNotificarCuadrantes,
}));

vi.mock("../repository", () => ({
  SistemaRepository: class {},
  sistemaRepository: {
    obtenerEstadoBaseDatosYResumen: vi.fn(),
    listarTiposAfectacion: vi.fn(),
    crearTipoAfectacion: vi.fn(),
    actualizarTipoAfectacion: vi.fn(),
    eliminarTipoAfectacion: vi.fn(),
    listarCuadrantes: mockListarCuadrantes,
    crearCuadrante: mockCrearCuadrante,
    actualizarCuadrante: mockActualizarCuadrante,
    eliminarCuadrante: mockEliminarCuadrante,
  },
}));

import { GET, POST } from "@/app/api/sistema/cuadrantes/route";
import { PATCH, DELETE } from "@/app/api/sistema/cuadrantes/[id]/route";
import { ConflictError, ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";

const COORDS_4 = [
  { latitud: -39.81, longitud: -73.25 },
  { latitud: -39.81, longitud: -73.24 },
  { latitud: -39.82, longitud: -73.24 },
  { latitud: -39.82, longitud: -73.25 },
];

describe("Sistema Cuadrantes CRUD y Validaciones", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerificarLeer.mockResolvedValue({ id: "00000000-0000-4000-8000-000000000001" });
    mockVerificarEditar.mockResolvedValue({ id: "00000000-0000-4000-8000-000000000001" });
  });

  it("rechaza crear cuadrante con menos de 4 coordenadas en Zod", () => {
    const res = CrearCuadranteInputSchema.safeParse({
      codigo: "CUA_TEST",
      nombre: "Cuadrante Prueba",
      color: "#1B6F7D",
      textura: "DIAGONAL_DER",
      coordenadas: COORDS_4.slice(0, 3),
    });
    expect(res.success).toBe(false);
  });

  it("acepta más de 20 coordenadas sin límite máximo y construye MultiPolygon cerrado", () => {
    const muchasCoords = Array.from({ length: 24 }, (_, idx) => {
      const ang = (idx / 24) * Math.PI * 2;
      return {
        latitud: -39.815 + Math.sin(ang) * 0.01,
        longitud: -73.245 + Math.cos(ang) * 0.01,
      };
    });

    const parsed = CrearCuadranteInputSchema.safeParse({
      codigo: "cua_amplio",
      nombre: "Cuadrante Amplio",
      color: "#0284C7",
      textura: "PUNTOS",
      coordenadas: muchasCoords,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.codigo).toBe("CUA_AMPLIO");
      const mp = construirMultiPolygonDesdeCoordenadas(parsed.data.coordenadas);
      expect(mp.type).toBe("MultiPolygon");
      expect(mp.coordinates[0][0].length).toBe(25); // cerrado automáticamente
      const extraidas = extraerCoordenadasDesdeGeoJson(mp);
      expect(extraidas.length).toBe(24);
    }
  });

  it("rechaza color hexadecimal inválido o textura desconocida", () => {
    const res = CrearCuadranteInputSchema.safeParse({
      codigo: "CUA_BAD",
      nombre: "Cuadrante Inválido",
      color: "azul",
      textura: "RAYAS_RARAS",
      coordenadas: COORDS_4,
    });
    expect(res.success).toBe(false);
  });

  it("PATCH exige al menos un campo a actualizar", () => {
    const res = ActualizarCuadranteInputSchema.safeParse({});
    expect(res.success).toBe(false);
  });

  it("GET /api/sistema/cuadrantes retorna 401/403 si falta autenticación o permiso", async () => {
    mockVerificarLeer.mockRejectedValueOnce(new UnauthorizedError("Sin token"));
    const res401 = await GET(new NextRequest("http://localhost/api/sistema/cuadrantes"));
    expect(res401.status).toBe(401);

    mockVerificarLeer.mockRejectedValueOnce(new ForbiddenError("Sin permiso"));
    const res403 = await GET(new NextRequest("http://localhost/api/sistema/cuadrantes"));
    expect(res403.status).toBe(403);
  });

  it("POST /api/sistema/cuadrantes crea el cuadrante, invalida caché y emite Socket.IO", async () => {
    const creado = {
      id: "30000000-0000-4000-8000-000000000099",
      codigo: "CUA_TEJA",
      nombre: "Cuadrante Isla Teja",
      direccion: "Isla Teja",
      descripcion: "Sector universitario",
      color: "#1B6F7D",
      textura: "CUADRICULA",
      activo: true,
      coordenadas: COORDS_4,
      geometry: null,
      totalReferencias: 0,
      incidentesActivosCount: 0,
      creadoEn: "2026-12-21T00:00:00.000Z",
      actualizadoEn: "2026-12-21T00:00:00.000Z",
    };
    mockCrearCuadrante.mockResolvedValue(creado);

    const req = new NextRequest("http://localhost/api/sistema/cuadrantes", {
      method: "POST",
      body: JSON.stringify({
        codigo: "CUA_TEJA",
        nombre: "Cuadrante Isla Teja",
        color: "#1B6F7D",
        textura: "CUADRICULA",
        coordenadas: COORDS_4,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data.codigo).toBe("CUA_TEJA");
    expect(mockInvalidarCache).toHaveBeenCalledTimes(1);
    expect(mockNotificarCuadrantes).toHaveBeenCalledWith(
      expect.objectContaining({ accion: "CREADO", cuadranteId: creado.id })
    );
  });

  it("DELETE /api/sistema/cuadrantes/[id] retorna 409 cuando tiene referencias asociadas", async () => {
    mockEliminarCuadrante.mockRejectedValue(
      new ConflictError("No se puede eliminar porque tiene registros asociados.")
    );

    const req = new NextRequest(
      "http://localhost/api/sistema/cuadrantes/30000000-0000-4000-8000-000000000001",
      { method: "DELETE" }
    );
    const res = await DELETE(req, {
      params: Promise.resolve({ id: "30000000-0000-4000-8000-000000000001" }),
    });
    expect(res.status).toBe(409);
  });

  it("PATCH /api/sistema/cuadrantes/[id] actualiza y notifica en vivo", async () => {
    mockActualizarCuadrante.mockResolvedValue({
      id: "30000000-0000-4000-8000-000000000001",
      codigo: "CUA_NORTE",
      nombre: "Cuadrante Norte Actualizado",
      direccion: null,
      descripcion: null,
      color: "#D97706",
      textura: "ROMBOS",
      activo: true,
      coordenadas: COORDS_4,
      geometry: null,
      totalReferencias: 1,
      incidentesActivosCount: 2,
      creadoEn: "2026-12-21T00:00:00.000Z",
      actualizadoEn: "2026-12-21T00:00:00.000Z",
    });

    const req = new NextRequest(
      "http://localhost/api/sistema/cuadrantes/30000000-0000-4000-8000-000000000001",
      {
        method: "PATCH",
        body: JSON.stringify({ color: "#D97706", textura: "ROMBOS" }),
      }
    );
    const res = await PATCH(req, {
      params: Promise.resolve({ id: "30000000-0000-4000-8000-000000000001" }),
    });
    expect(res.status).toBe(200);
    expect(mockNotificarCuadrantes).toHaveBeenCalledWith(
      expect.objectContaining({ accion: "ACTUALIZADO" })
    );
  });
});
