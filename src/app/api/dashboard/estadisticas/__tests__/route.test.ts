import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { obtenerDashboardEstadisticasService } from "@/modules/reporteria-y-analitica/dashboard-estadisticas.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: vi.fn(),
}));

vi.mock("@/modules/reporteria-y-analitica/dashboard-estadisticas.service", () => ({
  obtenerDashboardEstadisticasService: vi.fn(),
}));

const mockExtraerUsuarioId = vi.mocked(extraerUsuarioId);
const mockVerificarPermiso = vi.mocked(verificarPermiso);
const mockObtenerDashboard = vi.mocked(obtenerDashboardEstadisticasService);

describe("GET /api/dashboard/estadisticas (H45)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe retornar 401 si falta cabecera Authorization", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce(null);

    const req = new NextRequest("http://localhost:3000/api/dashboard/estadisticas");
    const res = await GET(req);

    expect(res.status).toBe(401);
    expect(mockVerificarPermiso).not.toHaveBeenCalled();
  });

  it("debe retornar 401 si el token es inválido", async () => {
    mockExtraerUsuarioId.mockRejectedValueOnce(new UnauthorizedError("Token inválido"));

    const req = new NextRequest("http://localhost:3000/api/dashboard/estadisticas");
    const res = await GET(req);

    expect(res.status).toBe(401);
  });

  it("debe retornar 403 si el usuario no posee el permiso dashboard:estadisticas:leer", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce("00000000-0000-4000-8000-000000000002");
    mockVerificarPermiso.mockRejectedValueOnce(
      new ForbiddenError("No cuenta con el permiso requerido: dashboard:estadisticas:leer")
    );

    const req = new NextRequest("http://localhost:3000/api/dashboard/estadisticas");
    const res = await GET(req);

    expect(res.status).toBe(403);
    expect(mockVerificarPermiso).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000002",
      "dashboard:estadisticas:leer"
    );
  });

  it("debe retornar 400 cuando delegacionId no es un UUID válido", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce("00000000-0000-4000-8000-000000000010");
    mockVerificarPermiso.mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
    });

    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/estadisticas?delegacionId=no-uuid"
    );
    const res = await GET(req);

    expect(res.status).toBe(400);
    expect(mockObtenerDashboard).not.toHaveBeenCalled();
  });

  it("debe retornar 400 cuando fechaDesde > fechaHasta, rango > 366 días o fecha inexistente", async () => {
    mockExtraerUsuarioId.mockResolvedValue("00000000-0000-4000-8000-000000000010");
    mockVerificarPermiso.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
    });

    const reqInvertida = new NextRequest(
      "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2026-12-10&fechaHasta=2026-12-01"
    );
    expect((await GET(reqInvertida)).status).toBe(400);

    const reqExcedida = new NextRequest(
      "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2025-01-01&fechaHasta=2026-12-01"
    );
    expect((await GET(reqExcedida)).status).toBe(400);

    const reqCalendarioInvalido = new NextRequest(
      "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2026-02-30&fechaHasta=2026-03-01"
    );
    expect((await GET(reqCalendarioInvalido)).status).toBe(400);
  });

  it("debe retornar 200 con las estadísticas del dashboard para Supervisor autorizado", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce("00000000-0000-4000-8000-000000000010");
    mockVerificarPermiso.mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
    });

    const payloadMock = {
      message: "Estadísticas del dashboard obtenidas exitosamente.",
      data: {
        filtrosAplicados: {
          periodo: "trimestre" as const,
          fechaDesde: "2026-10-01",
          fechaHasta: "2026-12-07",
          zonaHoraria: "America/Santiago",
          delegacionId: "30000000-0000-4000-8000-000000000001",
          estado: null,
          eventoAtpId: null,
          busqueda: null,
        },
        kpis: {
          totalIncidentes: 10,
          incidentesActivos: 4,
          incidentesResueltos: 6,
          incidentesNoAbordables: 0,
          tasaResolucionPorcentaje: 60,
          misionesTotales: 12,
          misionesCompletadas: 8,
          tiempoPromedioRespuestaMin: 20,
          tiempoPromedioResolucionMin: 140,
          consumoInventarioPorcentaje: 45,
          recursosBajoStockTotal: 1,
        },
        inventario: {
          totalRecursos: 5,
          totalUnidadesInventario: 100,
          totalUnidadesEnUso: 45,
          totalUnidadesDisponible: 55,
          porcentajeConsumo: 45,
          porEstado: {
            DISPONIBLE: 3,
            ASIGNADO: 1,
            BAJO_STOCK: 1,
            EN_MANTENCION: 0,
            NO_DISPONIBLE: 0,
          },
          consumoPorDelegacion: [],
          alertasBajoStock: [],
        },
        incidentesMensuales: [],
        incidentesPorEstado: {
          REPORTADO: 1,
          VERIFICANDO: 1,
          EN_ATENCION: 2,
          RESUELTO: 6,
          NO_ABORDABLE: 0,
        },
        incidentesPorTipologia: [],
        tiemposPorDelegacion: [],
        actualizadoEn: "2026-12-07T18:00:00.000Z",
      },
    };
    mockObtenerDashboard.mockResolvedValueOnce(payloadMock);

    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/estadisticas?periodo=trimestre&delegacionId=30000000-0000-4000-8000-000000000001"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.kpis.totalIncidentes).toBe(10);
    expect(mockObtenerDashboard).toHaveBeenCalledWith({
      periodo: "trimestre",
      delegacionId: "30000000-0000-4000-8000-000000000001",
    });
  });

  it("H51: ignora query params vacíos o con espacios sin retornar 400", async () => {
    mockExtraerUsuarioId.mockResolvedValueOnce("20000000-0000-4000-8000-000000000010");
    mockVerificarPermiso.mockResolvedValueOnce({
      id: "20000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "SUPERVISOR",
    });
    mockObtenerDashboard.mockResolvedValueOnce({
      message: "Estadísticas obtenidas",
      data: {} as never,
    });

    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/estadisticas?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20"
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(mockObtenerDashboard).toHaveBeenCalledWith({});
  });

  it("BUG-H45-API-03: retorna 400 cuando se envía fechaDesde sin fechaHasta con fecha futura o > 366 días respecto a hoy", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-14T15:00:00.000Z"));
      mockExtraerUsuarioId.mockResolvedValue("00000000-0000-4000-8000-000000000010");
      mockVerificarPermiso.mockResolvedValue({
        id: "00000000-0000-4000-8000-000000000010",
        nombre: "Supervisor",
        rol: "Supervisor Estratégico",
      });

      const reqFutura = new NextRequest(
        "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2026-12-20"
      );
      expect((await GET(reqFutura)).status).toBe(400);

      const reqExcedida = new NextRequest(
        "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2025-01-01"
      );
      expect((await GET(reqExcedida)).status).toBe(400);

      const reqMuyAntigua = new NextRequest(
        "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2024-01-01"
      );
      expect((await GET(reqMuyAntigua)).status).toBe(400);

      mockObtenerDashboard.mockResolvedValueOnce({
        message: "Estadísticas del dashboard obtenidas exitosamente.",
        data: {} as never,
      });
      const reqValida = new NextRequest(
        "http://localhost:3000/api/dashboard/estadisticas?fechaDesde=2026-11-01"
      );
      expect((await GET(reqValida)).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});
