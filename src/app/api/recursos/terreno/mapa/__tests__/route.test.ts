import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/errors";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import * as terrenoMapaRepo from "@/modules/recursos-y-personal/terreno-mapa.repository";
import * as telemetriaCache from "@/modules/geolocalizacion/telemetria-cache.service";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

vi.mock("@/modules/seguridad/auth.guard");
vi.mock("@/modules/seguridad/auth.service");
vi.mock("@/modules/recursos-y-personal/terreno-mapa.repository");
vi.mock("@/modules/geolocalizacion/telemetria-cache.service");

describe("GET /api/recursos/terreno/mapa", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna 401 si el usuario no está autenticado", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(null);
    vi.mocked(authService.verificarAlgunPermiso).mockRejectedValue(
      new UnauthorizedError("No autenticado.")
    );

    const req = new NextRequest("http://localhost:3000/api/recursos/terreno/mapa");
    const res = await GET(req);

    expect(res.status).toBe(401);
  });

  it("retorna 403 si carece de geolocalizacion:mapa:leer o incidentes:kanban", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000002"
    );
    vi.mocked(authService.verificarAlgunPermiso).mockRejectedValue(
      new ForbiddenError("Acceso denegado.")
    );

    const req = new NextRequest("http://localhost:3000/api/recursos/terreno/mapa");
    const res = await GET(req);

    expect(res.status).toBe(403);
    expect(authService.verificarAlgunPermiso).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000002",
      [PERMISO_VER_MAPA, PERMISO_KANBAN_INCIDENTES]
    );
  });

  it("retorna 400 si tipoUnidad o bbox es inválido", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000001",
      nombre: "Encargado",
      rol: "ENCARGADO",
      permisos: [PERMISO_KANBAN_INCIDENTES],
    });

    const req = new NextRequest(
      "http://localhost:3000/api/recursos/terreno/mapa?tipoUnidad=DRON&bbox=-73.30,,-73.18,10"
    );
    const res = await GET(req);

    expect(res.status).toBe(400);
  });

  it("retorna 200 con GeoJSON unificando patrullas, cuadrillas y asistentes sociales e incluye unidades solo en Redis con bbox (BUG-H19-API-04)", async () => {
    const ahoraIso = new Date().toISOString();

    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(authService.verificarAlgunPermiso).mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000001",
      nombre: "Encargado",
      rol: "ENCARGADO",
      permisos: [PERMISO_KANBAN_INCIDENTES],
    });

    vi.mocked(terrenoMapaRepo.listarPatrullasTerrenoMapaRepo).mockResolvedValue([
      {
        id: "f1000000-0000-4000-8000-000000000001",
        personal_id: "p1000000-0000-4000-8000-000000000001",
        usuario_id: "u1000000-0000-4000-8000-000000000001",
        tipo_unidad: "PATRULLA",
        nombre: "Patrulla Alfa",
        codigo: "PAT-01",
        estado: "EN_VERIFICACION",
        delegacion_id: "30000000-0000-4000-8000-000000000001",
        delegacion_nombre: "Norte",
        mision_activa_id: "m1000000-0000-4000-8000-000000000001",
        lng: -73.24,
        lat: -39.81,
        ultima_actualizacion_ubicacion: new Date(ahoraIso),
      },
    ]);

    // Cuadrilla con ubicación NULL en BD, pero activa en Redis dentro del bbox
    vi.mocked(terrenoMapaRepo.listarCuadrillasTerrenoMapaRepo).mockResolvedValue([
      {
        id: "c1000000-0000-4000-8000-000000000001",
        personal_id: "p2000000-0000-4000-8000-000000000001",
        usuario_id: "u2000000-0000-4000-8000-000000000001",
        tipo_unidad: "CUADRILLA",
        nombre: "Cuadrilla Sur",
        codigo: null,
        estado: "EN_MISION",
        delegacion_id: "30000000-0000-4000-8000-000000000002",
        delegacion_nombre: "Sur",
        mision_activa_id: null,
        lng: null,
        lat: null,
        ultima_actualizacion_ubicacion: null,
      },
    ]);

    vi.mocked(terrenoMapaRepo.listarAsistentesSocialesTerrenoMapaRepo).mockResolvedValue([
      {
        id: "p3000000-0000-4000-8000-000000000001",
        personal_id: "p3000000-0000-4000-8000-000000000001",
        usuario_id: "u3000000-0000-4000-8000-000000000001",
        tipo_unidad: "ASISTENTE_SOCIAL",
        nombre: "María Pérez",
        codigo: null,
        estado: "en_mision",
        delegacion_id: "30000000-0000-4000-8000-000000000003",
        delegacion_nombre: "Costa",
        mision_activa_id: "a1000000-0000-4000-8000-000000000001",
        lng: -73.26,
        lat: -39.83,
        ultima_actualizacion_ubicacion: new Date(ahoraIso),
      },
    ]);

    vi.mocked(telemetriaCache.obtenerTodasLasPosicionesActivas).mockResolvedValue([
      {
        unidadId: "f1000000-0000-4000-8000-000000000001",
        tipoUnidad: "PATRULLA",
        lat: -39.8111,
        lng: -73.2444,
        timestamp: new Date(Date.now() + 5000).toISOString(),
        recibidoEn: new Date(Date.now() + 5000).toISOString(),
      },
      {
        unidadId: "c1000000-0000-4000-8000-000000000001",
        tipoUnidad: "CUADRILLA",
        lat: -39.8192,
        lng: -73.2412,
        timestamp: new Date(Date.now() + 5000).toISOString(),
        recibidoEn: new Date(Date.now() + 5000).toISOString(),
      },
    ]);

    const req = new NextRequest(
      "http://localhost:3000/api/recursos/terreno/mapa?bbox=-73.30,-39.88,-73.18,-39.76"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.type).toBe("FeatureCollection");
    expect(body.metadata).toEqual({ total: 3, srid: 4326 });
    expect(body.features[0].geometry.coordinates).toEqual([-73.2444, -39.8111]);
    expect(body.features[1].geometry.coordinates).toEqual([-73.2412, -39.8192]);
    expect(body.features[1].properties.tipoUnidad).toBe("CUADRILLA");
    expect(body.features[2].properties.tipoUnidad).toBe("ASISTENTE_SOCIAL");
    expect(body.features[2].properties.ubicacionReciente).toBe(true);
  });
});
