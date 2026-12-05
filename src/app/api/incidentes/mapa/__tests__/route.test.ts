import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import * as incidenteMapaRepo from "@/modules/incidentes/incidente-mapa.repository";

vi.mock("@/modules/seguridad/auth.guard");
vi.mock("@/modules/seguridad/auth.service");
vi.mock("@/modules/incidentes/incidente-mapa.repository");

describe("GET /api/incidentes/mapa", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna 401 si no hay token de autenticación", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockRejectedValue(
      new UnauthorizedError("Se requiere cabecera de autenticación.")
    );

    const req = new NextRequest("http://localhost:3000/api/incidentes/mapa");
    const res = await GET(req);

    expect(res.status).toBe(401);
  });

  it("retorna 403 si el usuario no posee el permiso incidentes:kanban", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000002"
    );
    vi.mocked(authService.verificarPermiso).mockRejectedValue(
      new ForbiddenError("No posee el permiso incidentes:kanban.")
    );

    const req = new NextRequest("http://localhost:3000/api/incidentes/mapa");
    const res = await GET(req);

    expect(res.status).toBe(403);
    expect(authService.verificarPermiso).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000002",
      "incidentes:kanban"
    );
  });

  it("retorna 400 si el parámetro bbox o delegacionId es inválido", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(authService.verificarPermiso).mockResolvedValue(undefined as never);

    const req = new NextRequest(
      "http://localhost:3000/api/incidentes/mapa?bbox=invalido&delegacionId=no-uuid"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.errors).toBeDefined();
  });

  it("retorna 200 con FeatureCollection GeoJSON EPSG:4326 y aplica filtro FIBE", async () => {
    vi.mocked(authGuard.extraerUsuarioId).mockResolvedValue(
      "00000000-0000-4000-8000-000000000001"
    );
    vi.mocked(authService.verificarPermiso).mockResolvedValue(undefined as never);
    vi.mocked(incidenteMapaRepo.listarIncidentesMapaRepo).mockResolvedValue([
      {
        id: "10000000-0000-4000-8000-000000000001",
        folio: "F-2026-001",
        codigo: "INC-001",
        tipo_afectacion: "Inundación",
        prioridad: "ALTA",
        estado: "REPORTADO",
        direccion_texto: "Av. Picarte 1234",
        requiere_asistencia_social: true,
        delegacion_id: "30000000-0000-4000-8000-000000000001",
        delegacion_nombre: "Norte",
        mision_activa_id: null,
        lng: -73.2459,
        lat: -39.8142,
        creado_en: new Date("2026-12-04T18:00:00.000Z"),
      },
    ]);

    const req = new NextRequest(
      "http://localhost:3000/api/incidentes/mapa?requiereAsistenciaSocial=true&bbox=-73.30,-39.88,-73.18,-39.76"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.type).toBe("FeatureCollection");
    expect(body.metadata).toEqual({ total: 1, srid: 4326 });
    expect(body.features).toHaveLength(1);
    expect(body.features[0]).toMatchObject({
      type: "Feature",
      id: "10000000-0000-4000-8000-000000000001",
      geometry: {
        type: "Point",
        coordinates: [-73.2459, -39.8142],
      },
      properties: {
        folio: "F-2026-001",
        codigo: "INC-001",
        requiereAsistenciaSocial: true,
        delegacionNombre: "Norte",
      },
    });
    expect(incidenteMapaRepo.listarIncidentesMapaRepo).toHaveBeenCalledWith({
      requiereAsistenciaSocial: true,
      bbox: [-73.3, -39.88, -73.18, -39.76],
    });
  });
});
