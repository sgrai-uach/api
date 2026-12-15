import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockObtenerEventoAtpPorIdRepo,
  mockObtenerDelegacionPorIdRepo,
  mockObtenerDatosCrudosAlfa37gRepo,
  mockObtenerPerfilEmisorPorIdRepo,
  mockObtenerSiguienteCorrelativoAnualRepo,
  mockRegistrarAuditoriaExportacionRepo,
} = vi.hoisted(() => ({
  mockObtenerEventoAtpPorIdRepo: vi.fn(),
  mockObtenerDelegacionPorIdRepo: vi.fn(),
  mockObtenerDatosCrudosAlfa37gRepo: vi.fn(),
  mockObtenerPerfilEmisorPorIdRepo: vi.fn(),
  mockObtenerSiguienteCorrelativoAnualRepo: vi.fn(),
  mockRegistrarAuditoriaExportacionRepo: vi.fn(),
}));

vi.mock("../senapred-alfa37g.repository", () => ({
  obtenerEventoAtpPorIdRepo: mockObtenerEventoAtpPorIdRepo,
  obtenerDelegacionPorIdRepo: mockObtenerDelegacionPorIdRepo,
  obtenerDatosCrudosAlfa37gRepo: mockObtenerDatosCrudosAlfa37gRepo,
  obtenerPerfilEmisorPorIdRepo: mockObtenerPerfilEmisorPorIdRepo,
  obtenerSiguienteCorrelativoAnualRepo: mockObtenerSiguienteCorrelativoAnualRepo,
  registrarAuditoriaExportacionRepo: mockRegistrarAuditoriaExportacionRepo,
}));

import { NotFoundError } from "@/modules/seguridad/errors";
import {
  emitirInformeAlfaSenapredService,
  exportarInformeAlfa37gService,
  obtenerBorradorInformeAlfaService,
} from "../senapred-alfa37g.service";
import { crearMatrizAfectacionVacia } from "../senapred-alfa37g.utils";

const USUARIO_SUP = {
  id: "00000000-0000-4000-8000-000000000010",
  nombre: "Supervisor DGRD",
  rol: "SUPERVISOR",
};

const EVENTO_ATP_MOCK = {
  id: "50000000-0000-4000-8000-000000000001",
  codigo: "ATP-2026-0001",
  nombre: "Sistema Frontal Julio",
  descripcion: "Lluvias intensas",
  tipo_amenaza: "METEOROLOGICA",
  nivel_alerta: "AMARILLA",
  estado: "ACTIVO",
  fecha_inicio: new Date("2026-07-07T09:00:00Z"),
  fecha_termino: new Date("2026-07-09T20:00:00Z"),
};

const CRUDOS_VACIOS = {
  incidentes: [],
  reportesTerrenoPorIncidente: [],
  casosAsistenciaSocial: [],
  operativosPrevencion: 0,
  operativosRecuperacion: 0,
  detalleOperativosPrevencion: [],
  detalleOperativosRecuperacion: [],
  misiones: [],
  recursosCuadrillas: [],
  recursosRecuperacion: [],
  recursosPrevencion: [],
  catalogoRecursos: [],
};

describe("senapred-alfa37g.service (Informe ALFA oficial)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockObtenerEventoAtpPorIdRepo.mockResolvedValue(EVENTO_ATP_MOCK);
    mockObtenerDelegacionPorIdRepo.mockResolvedValue(null);
    mockObtenerDatosCrudosAlfa37gRepo.mockResolvedValue(CRUDOS_VACIOS);
    mockObtenerPerfilEmisorPorIdRepo.mockResolvedValue({
      id: USUARIO_SUP.id,
      nombre: "Rodrigo Gutiérrez Reyes",
      rut: "11.111.111-1",
      email: "rgutierrez@valdivia.cl",
      telefono: "63288600",
      rol_nombre: "SUPERVISOR",
      delegacion_nombre: null,
    });
    mockObtenerSiguienteCorrelativoAnualRepo.mockResolvedValue(36);
    mockRegistrarAuditoriaExportacionRepo.mockResolvedValue({
      id: "99999999-0000-4000-8000-000000000001",
      creado_en: new Date("2026-07-09T16:43:00Z"),
    });
  });

  it("lanza NotFoundError si el Evento ATP no existe", async () => {
    mockObtenerEventoAtpPorIdRepo.mockResolvedValue(null);

    await expect(
      obtenerBorradorInformeAlfaService(
        { eventoAtpId: EVENTO_ATP_MOCK.id },
        USUARIO_SUP
      )
    ).rejects.toThrow(NotFoundError);
  });

  it("construye borrador con correlativo anual, contacto con teléfono y tipo METEOROLOGICO", async () => {
    const borrador = await obtenerBorradorInformeAlfaService(
      { eventoAtpId: EVENTO_ATP_MOCK.id },
      USUARIO_SUP
    );

    expect(borrador.numeroInformeSugerido).toBe("36 A/2026");
    expect(borrador.identificacion.contacto).toBe("Rodrigo Gutiérrez Reyes - 63288600");
    expect(borrador.tipoEvento).toBe("METEOROLOGICO");
    expect(borrador.ocurrencia).toEqual({ fecha: "7/7/2026", hora: "5:00 AM" });
  });

  it("emite PDF oficial con auditoría persistente y recalcula totales en servidor", async () => {
    const matriz = crearMatrizAfectacionVacia();
    matriz.AFECTADAS = { adultasH: 10, adultasM: 12, nnaH: 3, nnaM: 4, total: 0 };

    const res = await emitirInformeAlfaSenapredService(
      {
        eventoAtpId: EVENTO_ATP_MOCK.id,
        formato: "pdf",
        numeroInforme: "36 A/2026",
        contacto: "Rodrigo Gutiérrez Reyes - 63288600",
        fechaOcurrencia: "7/7/2026",
        horaOcurrencia: "5:00 AM",
        tipoEvento: "METEOROLOGICO",
        afectacionPersonas: matriz,
        danoViviendas: { danoMenor: 10, danoMayor: 2, destruida: 0 },
        decisiones: "Despliegue equipos",
        recursosInvolucrados: "Cuadrillas y motobombas",
        evaluacionNecesidades: "12 kits de aseo",
        observaciones: "Alerta Amarilla",
        responsableNombre: "Rodrigo Gutiérrez Reyes",
      },
      USUARIO_SUP
    );

    expect(res.contentType).toBe("application/pdf");
    expect(res.numeroInforme).toBe("36 A/2026");
    expect(res.resumenMetricas.totalPersonasAfectadas).toBe(29);
    expect(res.resumenMetricas.totalNnaAfectados).toBe(7);
    expect(res.resumenMetricas.totalViviendasAfectadas).toBe(12);
    expect(mockRegistrarAuditoriaExportacionRepo).toHaveBeenCalledWith(
      expect.objectContaining({
        numeroInforme: "36 A/2026",
        anioInforme: 2026,
        correlativoAnual: 36,
        eventoAtpId: EVENTO_ATP_MOCK.id,
      })
    );
  });

  it("exportarInformeAlfa37gService delega al flujo oficial en CSV", async () => {
    const res = await exportarInformeAlfa37gService(
      { eventoAtpId: EVENTO_ATP_MOCK.id, formato: "csv" },
      USUARIO_SUP
    );

    expect(res.contentType).toBe("text/csv; charset=utf-8");
    expect(res.buffer.toString("utf8")).toContain("INFORME ALFA");
  });
});
