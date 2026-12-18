import { describe, it, expect, vi, beforeEach } from "vitest";
import { obtenerDashboardEstadisticasService } from "../dashboard-estadisticas.service";
import { obtenerDatosDashboardEstadisticasRepo } from "../dashboard-estadisticas.repository";

vi.mock("../dashboard-estadisticas.repository", () => ({
  obtenerDatosDashboardEstadisticasRepo: vi.fn(),
}));

const mockRepo = vi.mocked(obtenerDatosDashboardEstadisticasRepo);

describe("obtenerDashboardEstadisticasService (H45)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe consolidar inventario BAJO_STOCK, incidentes mensuales por estado/tipología y tiempos por delegación", async () => {
    mockRepo.mockResolvedValueOnce({
      recursos: [
        {
          id: "rec-1",
          nombre: "Sacos de Arena",
          es_individual: false,
          estado: "DISPONIBLE",
          cantidad_inventario: 40,
          cantidad_en_uso: 32,
          cantidad_minima: 10,
          delegacion_id: "30000000-0000-4000-8000-000000000001",
          delegacion_nombre: "Delegación Norte",
        },
        {
          id: "rec-2",
          nombre: "Motobomba 4HP",
          es_individual: true,
          estado: "DISPONIBLE",
          cantidad_inventario: 10,
          cantidad_en_uso: 2,
          cantidad_minima: 2,
          delegacion_id: "30000000-0000-4000-8000-000000000002",
          delegacion_nombre: "Delegación Sur",
        },
      ],
      incidentesMensualesEstado: [
        {
          mes: "2026-10",
          total: 5,
          reportado: 0,
          verificando: 1,
          en_atencion: 1,
          resuelto: 3,
          no_abordable: 0,
        },
        {
          mes: "2026-12",
          total: 3,
          reportado: 1,
          verificando: 0,
          en_atencion: 1,
          resuelto: 1,
          no_abordable: 0,
        },
      ],
      incidentesMensualesTipologia: [
        {
          mes: "2026-10",
          tipo_incidente_id: "tipo-1",
          tipologia: "Inundación",
          cantidad: 4,
        },
        {
          mes: "2026-10",
          tipo_incidente_id: "tipo-2",
          tipologia: "Caída de árbol",
          cantidad: 1,
        },
        {
          mes: "2026-12",
          tipo_incidente_id: "tipo-1",
          tipologia: "Inundación",
          cantidad: 3,
        },
      ],
      tiemposDelegacion: [
        {
          delegacion_id: "30000000-0000-4000-8000-000000000001",
          delegacion_codigo: "DEL_NORTE",
          delegacion_nombre: "Delegación Norte",
          total_incidentes: 6,
          incidentes_con_respuesta: 6,
          incidentes_resueltos: 3,
          promedio_respuesta_min: 18.0,
          promedio_resolucion_min: 120.0,
        },
        {
          delegacion_id: "30000000-0000-4000-8000-000000000002",
          delegacion_codigo: "DEL_SUR",
          delegacion_nombre: "Delegación Sur",
          total_incidentes: 2,
          incidentes_con_respuesta: 2,
          incidentes_resueltos: 1,
          promedio_respuesta_min: 30.0,
          promedio_resolucion_min: 200.0,
        },
      ],
      conteoMisiones: {
        misiones_totales: 12,
        misiones_completadas: 9,
      },
    });

    const inicio = performance.now();
    const res = await obtenerDashboardEstadisticasService(
      { periodo: "trimestre" },
      new Date("2026-12-07T15:00:00.000Z")
    );
    const duracionMs = performance.now() - inicio;

    expect(duracionMs).toBeLessThan(500);
    expect(res.data.filtrosAplicados).toMatchObject({
      periodo: "trimestre",
      fechaDesde: "2026-10-01",
      fechaHasta: "2026-12-07",
      zonaHoraria: "America/Santiago",
    });

    // Inventario: 50 total, 34 en uso => 68%
    expect(res.data.inventario.totalRecursos).toBe(2);
    expect(res.data.inventario.porcentajeConsumo).toBe(68);
    expect(res.data.inventario.alertasBajoStock).toHaveLength(1);
    expect(res.data.inventario.alertasBajoStock[0]?.nombre).toBe("Sacos de Arena");

    // Incidentes mensuales: incluye Noviembre vacío (2026-10, 2026-11, 2026-12)
    expect(res.data.incidentesMensuales).toHaveLength(3);
    expect(res.data.incidentesMensuales[1]).toMatchObject({
      mes: "2026-11",
      total: 0,
    });

    // KPIs y promedios ponderados: (18*6 + 30*2)/8 = 21.0; (120*3 + 200*1)/4 = 140.0
    expect(res.data.kpis.totalIncidentes).toBe(8);
    expect(res.data.kpis.incidentesResueltos).toBe(4);
    expect(res.data.kpis.tasaResolucionPorcentaje).toBe(50);
    expect(res.data.kpis.tiempoPromedioRespuestaMin).toBe(21);
    expect(res.data.kpis.tiempoPromedioResolucionMin).toBe(140);
    expect(res.data.kpis.recursosBajoStockTotal).toBe(1);

    // Tipologías globales ordenadas desc
    expect(res.data.incidentesPorTipologia[0]).toMatchObject({
      tipologia: "Inundación",
      total: 7,
      porcentaje: 87.5,
    });
  });

  it("debe manejar escenarios sin datos retornando arreglos vacíos y promedios en null", async () => {
    mockRepo.mockResolvedValueOnce({
      recursos: [],
      incidentesMensualesEstado: [],
      incidentesMensualesTipologia: [],
      tiemposDelegacion: [],
      conteoMisiones: { misiones_totales: 0, misiones_completadas: 0 },
    });

    const res = await obtenerDashboardEstadisticasService(
      { periodo: "mes_actual" },
      new Date("2026-12-07T15:00:00.000Z")
    );

    expect(res.data.kpis.totalIncidentes).toBe(0);
    expect(res.data.kpis.tiempoPromedioRespuestaMin).toBeNull();
    expect(res.data.kpis.tiempoPromedioResolucionMin).toBeNull();
    expect(res.data.kpis.consumoInventarioPorcentaje).toBe(0);
    expect(res.data.inventario.alertasBajoStock).toEqual([]);
    expect(res.data.incidentesPorTipologia).toEqual([]);
    expect(res.data.tiemposPorDelegacion).toEqual([]);
  });

  it("BUG-H45-API-02: consolida tipologías duplicadas entre incidentes catalogados y tipo_incidente_id null", async () => {
    mockRepo.mockResolvedValueOnce({
      recursos: [],
      incidentesMensualesEstado: [
        {
          mes: "2026-09",
          total: 13,
          reportado: 2,
          verificando: 2,
          en_atencion: 3,
          resuelto: 6,
          no_abordable: 0,
        },
      ],
      incidentesMensualesTipologia: [
        {
          mes: "2026-09",
          tipo_incidente_id: "40000000-0000-4000-8000-000000000001",
          tipologia: "Anegamiento",
          cantidad: 5,
        },
        {
          mes: "2026-09",
          tipo_incidente_id: null,
          tipologia: "Anegamiento",
          cantidad: 1,
        },
        {
          mes: "2026-09",
          tipo_incidente_id: null,
          tipologia: "inundación",
          cantidad: 3,
        },
        {
          mes: "2026-09",
          tipo_incidente_id: "40000000-0000-4000-8000-000000000002",
          tipologia: "Inundación",
          cantidad: 3,
        },
        {
          mes: "2026-09",
          tipo_incidente_id: null,
          tipologia: "Caída de árbol",
          cantidad: 1,
        },
      ],
      tiemposDelegacion: [],
      conteoMisiones: { misiones_totales: 0, misiones_completadas: 0 },
    });

    const res = await obtenerDashboardEstadisticasService(
      { fechaDesde: "2026-09-01", fechaHasta: "2026-09-30" },
      new Date("2026-12-14T15:00:00.000Z")
    );

    expect(res.data.incidentesMensuales[0]?.porTipologia).toEqual([
      { tipologia: "Anegamiento", cantidad: 6 },
      { tipologia: "Inundación", cantidad: 6 },
      { tipologia: "Caída de árbol", cantidad: 1 },
    ]);

    expect(res.data.incidentesPorTipologia).toEqual([
      {
        tipoIncidenteId: "40000000-0000-4000-8000-000000000001",
        tipologia: "Anegamiento",
        total: 6,
        porcentaje: 46.2,
      },
      {
        tipoIncidenteId: "40000000-0000-4000-8000-000000000002",
        tipologia: "Inundación",
        total: 6,
        porcentaje: 46.2,
      },
      {
        tipoIncidenteId: null,
        tipologia: "Caída de árbol",
        total: 1,
        porcentaje: 7.7,
      },
    ]);
  });
});
