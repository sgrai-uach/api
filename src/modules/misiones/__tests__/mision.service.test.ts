import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  obtenerDetalleMisionService,
  asignarPatrullaVerificacionService,
} from "../mision.service";
import * as misionRepo from "../mision.repository";
import * as socketLib from "@/lib/socket";

vi.mock("../mision.repository", () => ({
  obtenerMisionDetallePorIdRepo: vi.fn(),
  crearMisionVerificacionRepo: vi.fn(),
  cerrarMisionCuadrillaRepo: vi.fn(),
}));

vi.mock("../notificacion-mision.repository", () => ({
  marcarNotificacionEnviadaRepo: vi.fn().mockImplementation((id: string) =>
    Promise.resolve({
      id,
      misionId: "60000000-0000-4000-8000-000000000001",
      patrullaId: "f1000000-0000-4000-8000-000000000001",
      estado: "ENVIADA",
      intentosEnvio: 1,
      creadaAt: "2026-10-27T17:00:00.000Z",
      enviadaAt: "2026-10-27T17:00:01.000Z",
      recibidaAt: null,
      leidaAt: null,
    })
  ),
}));

vi.mock("@/lib/socket", () => ({
  notificarMisionAsignada: vi.fn(),
  notificarIncidenteActualizado: vi.fn(),
  notificarPatrullaActualizada: vi.fn(),
  notificarTrazabilidadActualizada: vi.fn(),
  emitirRecursoActualizado: vi.fn(),
  tieneConexionEnSala: vi.fn().mockResolvedValue(true),
  notificarMisionHitoRegistrado: vi.fn(),
}));

describe("Mision Service - obtenerDetalleMisionService (HU-17)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe retornar null si el repositorio no encuentra la misión", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce(null);

    const resultado = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000099");
    expect(resultado).toBeNull();
  });

  it("debe transformar y retornar el detalle completo con bitácora, cuadrilla y reportes", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000001",
        codigo: "MIS-2026-001",
        titulo: "Despeje de vía pública",
        descripcion: "Retirar árbol caído en calle Picarte",
        tipo_mision: "ATENCION_CUADRILLA",
        estado: "EN_CURSO",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: "a0000000-0000-4000-8000-000000000001",
        prevencion_id: null,
        cuadrilla_id: "50000000-0000-4000-8000-000000000001",
        patrulla_id: null,
        encargado_id: "00000000-0000-4000-8000-000000000003",
        creado_por_id: "00000000-0000-4000-8000-000000000002",
        fecha_inicio: new Date("2026-10-02T10:00:00Z"),
        fecha_cierre: null,
        creado_en: new Date("2026-10-02T09:30:00Z"),
        actualizado_en: new Date("2026-10-02T10:05:00Z"),

        // Incidente
        incidente_codigo: "INC-2026-001",
        incidente_codigo_seguimiento: "12345678",
        incidente_tipo_afectacion: "Caída de Árbol",
        incidente_descripcion: "Árbol sobre tendido eléctrico",
        incidente_direccion: "Picarte 1200",
        incidente_latitud: "-39.82",
        incidente_longitud: "-73.24",
        incidente_estado: "EN_ATENCION",
        incidente_prioridad: "ALTA",
        incidente_requiere_asistencia_social: false,
        incidente_delegacion_nombre: "Sur",

        // Creador
        creador_id: "00000000-0000-4000-8000-000000000002",
        creador_nombre: "Operador Call Center",
        creador_email: "callcenter@valdivia.cl",

        // Encargado
        encargado_id_res: "00000000-0000-4000-8000-000000000003",
        encargado_nombre: "Encargado Operaciones",
        encargado_email: "encargado@valdivia.cl",

        // Cuadrilla
        cuadrilla_nombre: "Cuadrilla Vías 1",
        cuadrilla_estado: "EN_MISION",
        cuadrilla_delegacion_nombre: "Sur",
        delegado_id: "d0000000-0000-4000-8000-000000000001",
        delegado_nombre: "Carlos Gómez",
        delegado_email: "carlos.gomez@valdivia.cl",
      },
      recursosCuadrilla: [
        {
          id: "rec00000-0000-4000-8000-000000000001",
          nombre: "Motosierra",
          tipo: "INDIVIDUAL",
          cantidadAsignada: 2,
        },
      ],
      reportesTerreno: [
        {
          id: "rep00000-0000-4000-8000-000000000001",
          mision_id: "60000000-0000-4000-8000-000000000001",
          evaluador_id: "d0000000-0000-4000-8000-000000000001",
          resumen_tecnico: "Troceado completado sin incidentes",
          acciones_realizadas: "Uso de motosierra y acopio en berma",
          requiere_apoyo_adicional: false,
          danos_estimados: null,
          observaciones: "Tránsito normalizado",
          personas_afectadas: 0,
          estado_terreno: "FINALIZADO",
          creado_en: new Date("2026-10-02T10:45:00Z"),
          actualizado_en: new Date("2026-10-02T10:45:00Z"),
          evaluador_nombre: "Carlos Gómez",
          evaluador_email: "carlos.gomez@valdivia.cl",
          evaluador_rut: "12345678-9",
          adjuntos: [
            {
              id: "adj00000-0000-4000-8000-000000000001",
              nombre_archivo: "evidencia1.jpg",
              url: "uploads/evidencia1.jpg", // sin slash inicial para probar normalización
              tipo_mime: "image/jpeg",
              tamano_bytes: 2048000,
              creado_en: new Date("2026-10-02T10:40:00Z"),
            },
          ],
        },
      ],
    });

    const detalle = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000001");
    expect(detalle).not.toBeNull();
    expect(detalle?.codigo).toBe("MIS-2026-001");
    expect(detalle?.incidente?.codigo).toBe("INC-2026-001");
    expect(detalle?.cuadrilla?.nombre).toBe("Cuadrilla Vías 1");
    expect(detalle?.cuadrilla?.recursos).toHaveLength(1);

    // Bitácora de tiempos
    expect(detalle?.bitacoraTiempos.length).toBeGreaterThanOrEqual(2);
    expect(detalle?.bitacoraTiempos[0].hito).toBe("CREACION");
    expect(detalle?.bitacoraTiempos[1].hito).toBe("DESPLIEGUE_INICIO");

    // Reportes de terreno y normalización de URL
    expect(detalle?.reportesTerreno).toHaveLength(1);
    expect(detalle?.reportesTerreno[0].adjuntos).toHaveLength(1);
    expect(detalle?.reportesTerreno[0].adjuntos[0].url).toBe("/uploads/evidencia1.jpg");
  });

  it("H24: debe consolidar el informe técnico final y sus adjuntos en una misión COMPLETADA", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000024",
        codigo: "MIS-2026-0024",
        titulo: "Verificación: Inundación - INC-2026-0024",
        descripcion: "Evaluar afectación en viviendas",
        tipo_mision: "VERIFICACION",
        estado: "COMPLETADA",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: "a0000000-0000-4000-8000-000000000024",
        prevencion_id: null,
        cuadrilla_id: null,
        patrulla_id: "f1000000-0000-4000-8000-000000000024",
        encargado_id: "00000000-0000-4000-8000-000000000003",
        creado_por_id: "00000000-0000-4000-8000-000000000003",
        fecha_inicio: new Date("2026-11-02T10:00:00Z"),
        fecha_cierre: new Date("2026-11-02T12:30:00Z"),
        creado_en: new Date("2026-11-02T09:00:00Z"),
        actualizado_en: new Date("2026-11-02T12:30:00Z"),
        incidente_codigo: "INC-2026-0024",
        incidente_codigo_seguimiento: "12345678",
        incidente_tipo_afectacion: "Inundación",
        incidente_descripcion: "Anegamiento de viviendas",
        incidente_direccion: "Calle Collico 100",
        incidente_latitud: -39.82,
        incidente_longitud: -73.24,
        incidente_estado: "RESUELTO",
        incidente_prioridad: "ALTA",
        incidente_requiere_asistencia_social: true,
        incidente_delegacion_nombre: "Calle Calle",
        patrulla_nombre: "Patrulla Alfa",
        patrulla_estado: "DISPONIBLE",
        patrulla_delegacion_nombre: "Calle Calle",
        lider_id: "00000000-0000-4000-8000-000000000004",
        lider_nombre: "Carlos Gómez",
        lider_email: "carlos.gomez@valdivia.cl",
      },
      recursosCuadrilla: [],
      recursosPatrulla: [],
      hitos: [],
      adjuntosIncidente: [],
      reportesTerreno: [
        {
          id: "e0000000-0000-4000-8000-000000000024",
          mision_id: "60000000-0000-4000-8000-000000000024",
          evaluador_id: "00000000-0000-4000-8000-000000000004",
          tipo_reporte: "VERIFICACION_CIERRE",
          dictamen: "REQUIERE_CUADRILLA",
          motivo_no_abordable: null,
          requiere_asistencia_social: true,
          resumen_tecnico: "Viviendas anegadas y familia con pérdida de enseres.",
          acciones_realizadas: "Evacuación preventiva y contención de aguas.",
          requiere_apoyo_adicional: true,
          requiere_cuadrilla_adicional: false,
          detalle_apoyo_requerido: "Solicitud de apoyo social para FIBE.",
          danos_estimados: "Dos viviendas con daño moderado.",
          observaciones: "Acceso restringido por calle anegada.",
          personas_afectadas: 4,
          estado_terreno: "CRITICO",
          version_reporte: 1,
          es_rectificacion: false,
          creado_en: new Date("2026-11-02T12:25:00Z"),
          actualizado_en: new Date("2026-11-02T12:25:00Z"),
          evaluador_nombre: "Carlos Gómez",
          evaluador_email: "carlos.gomez@valdivia.cl",
          evaluador_rut: "12.345.678-9",
          adjuntos: [
            {
              id: "f0000000-0000-4000-8000-000000000024",
              nombre_archivo: "informe_final.jpg",
              url: "uploads/evidencia/informe_final.jpg",
              tipo_mime: "image/jpeg",
              tamano_bytes: 512000,
              creado_en: new Date("2026-11-02T12:20:00Z"),
            },
          ],
        },
      ],
    });

    const detalle = await obtenerDetalleMisionService(
      "60000000-0000-4000-8000-000000000024"
    );

    expect(detalle?.estado).toBe("COMPLETADA");
    expect(detalle?.fechaCierre).toBe("2026-11-02T12:30:00.000Z");
    expect(detalle?.reportesTerreno).toHaveLength(1);

    const informe = detalle?.reportesTerreno[0];
    expect(informe?.tipoReporte).toBe("VERIFICACION_CIERRE");
    expect(informe?.resumenTecnico).toBe(
      "Viviendas anegadas y familia con pérdida de enseres."
    );
    expect(informe?.accionesRealizadas).toBe(
      "Evacuación preventiva y contención de aguas."
    );
    expect(informe?.personasAfectadas).toBe(4);
    expect(informe?.danosEstimados).toBe("Dos viviendas con daño moderado.");
    expect(informe?.observaciones).toBe("Acceso restringido por calle anegada.");
    expect(informe?.estadoTerreno).toBe("CRITICO");
    expect(informe?.requiereApoyoAdicional).toBe(true);
    expect(informe?.requiereAsistenciaSocial).toBe(true);
    expect(informe?.evaluador.nombre).toBe("Carlos Gómez");
    expect(informe?.adjuntos).toEqual([
      expect.objectContaining({
        nombreArchivo: "informe_final.jpg",
        url: "/uploads/evidencia/informe_final.jpg",
        tipoMime: "image/jpeg",
      }),
    ]);
  });

  it("debe retornar arrays vacíos en reportes cuando la misión aún no tiene levantamientos", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000002",
        codigo: "MIS-2026-002",
        titulo: "Monitoreo preventivo de cauce",
        descripcion: null,
        tipo_mision: "PREVENCION",
        estado: "PLANIFICADA",
        prioridad: "MEDIA",
        justificacion_rechazo: null,
        incidente_id: null,
        prevencion_id: "p0000000-0000-4000-8000-000000000001",
        cuadrilla_id: null,
        patrulla_id: "pat00000-0000-4000-8000-000000000001",
        encargado_id: null,
        creado_por_id: "00000000-0000-4000-8000-000000000001",
        fecha_inicio: null,
        fecha_cierre: null,
        creado_en: new Date("2026-10-02T11:00:00Z"),
        actualizado_en: new Date("2026-10-02T11:00:00Z"),

        // Prevención
        prevencion_codigo: "PREV-COSTA-01",
        prevencion_nombre: "Sector Niebla - Playa Grande",
        prevencion_descripcion: "Monitoreo de oleaje",
        prevencion_latitud: -39.86,
        prevencion_longitud: -73.39,
        prevencion_delegacion_nombre: "Costa",

        // Patrulla
        patrulla_nombre: "Patrulla Costa-1",
        patrulla_estado: "DISPONIBLE",
        patrulla_delegacion_nombre: "Costa",
      },
      recursosCuadrilla: [],
      reportesTerreno: [],
    });

    const detalle = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000002");
    expect(detalle).not.toBeNull();
    expect(detalle?.incidente).toBeNull();
    expect(detalle?.prevencion?.codigo).toBe("PREV-COSTA-01");
    expect(detalle?.patrulla?.nombre).toBe("Patrulla Costa-1");
    expect(detalle?.reportesTerreno).toEqual([]);
  });

  it("BUG-H48-API-03: debe incluir eventoPrevencion y eventoAtp en misión PREVENCION sin prevencion_id", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "82000000-0000-4000-8000-000000000005",
        codigo: "MIS-2026-9005",
        titulo: "Limpieza preventiva de sumideros",
        descripcion: "Despeje preventivo en sector Las Ánimas",
        tipo_mision: "PREVENCION",
        estado: "EN_CURSO",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: null,
        prevencion_id: null,
        evento_prevencion_id: "81000000-0000-4000-8000-000000000005",
        cuadrilla_id: null,
        patrulla_id: null,
        encargado_id: null,
        creado_por_id: "00000000-0000-4000-8000-000000000001",
        fecha_inicio: new Date("2026-12-01T10:00:00Z"),
        fecha_cierre: null,
        creado_en: new Date("2026-12-01T09:00:00Z"),
        actualizado_en: new Date("2026-12-01T10:00:00Z"),
        evento_prevencion_codigo: "PREV-2026-9005",
        evento_prevencion_nombre: "Limpieza Sumideros Norte",
        evento_prevencion_descripcion: "Mantención de colectores",
        evento_prevencion_sector: "Las Ánimas",
        evento_prevencion_direccion: "Av. Pedro Aguirre Cerda 400",
        evento_prevencion_estado: "EN_EJECUCION",
        evento_prevencion_latitud: "-39.805",
        evento_prevencion_longitud: "-73.235",
        evento_prevencion_delegacion_nombre: "Delegación Municipal Norte",
        evento_atp_id: "50000000-0000-4000-8000-000000000001",
        evento_atp_codigo: "ATP-2026-001",
        evento_atp_nombre: "Sistema Frontal Invierno",
        evento_atp_nivel_alerta: "AMARILLA",
        evento_atp_estado: "ACTIVO",
      },
      recursosCuadrilla: [],
      reportesTerreno: [],
    });

    const detalle = await obtenerDetalleMisionService("82000000-0000-4000-8000-000000000005");
    expect(detalle?.incidente).toBeNull();
    expect(detalle?.prevencion).toBeNull();
    expect(detalle?.eventoPrevencion).toEqual({
      id: "81000000-0000-4000-8000-000000000005",
      codigo: "PREV-2026-9005",
      nombre: "Limpieza Sumideros Norte",
      descripcion: "Mantención de colectores",
      sector: "Las Ánimas",
      direccion: "Av. Pedro Aguirre Cerda 400",
      estado: "EN_EJECUCION",
      latitud: -39.805,
      longitud: -73.235,
      delegacionNombre: "Delegación Municipal Norte",
    });
    expect(detalle?.eventoAtp).toEqual({
      id: "50000000-0000-4000-8000-000000000001",
      codigo: "ATP-2026-001",
      nombre: "Sistema Frontal Invierno",
      nivelAlerta: "AMARILLA",
      estado: "ACTIVO",
    });
  });

  it("BUG-H48-API-03: debe incluir recuperacion.nombre y eventoAtp en misión RECUPERACION", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "83000000-0000-4000-8000-000000000006",
        codigo: "MIS-2026-9006",
        titulo: "Reposición de pasarela",
        descripcion: null,
        tipo_mision: "RECUPERACION",
        estado: "EN_CURSO",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: null,
        prevencion_id: null,
        recuperacion_id: "91000000-0000-4000-8000-000000000001",
        cuadrilla_id: null,
        patrulla_id: null,
        encargado_id: null,
        creado_por_id: "00000000-0000-4000-8000-000000000001",
        fecha_inicio: new Date("2026-12-01T10:00:00Z"),
        fecha_cierre: null,
        creado_en: new Date("2026-12-01T09:00:00Z"),
        actualizado_en: new Date("2026-12-01T10:00:00Z"),
        evento_atp_id: "50000000-0000-4000-8000-000000000002",
        evento_atp_codigo: "ATP-2026-002",
        evento_atp_nombre: "Temporal Costero",
        evento_atp_nivel_alerta: "ROJA",
        evento_atp_estado: "ACTIVO",
      },
      recursosCuadrilla: [],
      recuperacionDetalle: {
        id: "91000000-0000-4000-8000-000000000001",
        codigo: "REC-2026-0001",
        nombre: "Rehabilitación Pasarela Collico",
        estado: "EN_EJECUCION",
        sector: "Collico",
        recursos: [],
        reportePatrulla: null,
      },
      reportesTerreno: [],
    });

    const detalle = await obtenerDetalleMisionService("83000000-0000-4000-8000-000000000006");
    expect(detalle?.recuperacion?.nombre).toBe("Rehabilitación Pasarela Collico");
    expect(detalle?.eventoAtp?.codigo).toBe("ATP-2026-002");
  });

  it("debe incluir hitos de trazabilidad real (ej. TIPOLOGIA_RECLASIFICADA) en bitacoraTiempos", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000003",
        codigo: "MIS-2026-7700",
        titulo: "Verificación: Anegamiento - INC-592395-562",
        descripcion: "Evaluar anegamiento",
        tipo_mision: "VERIFICACION",
        estado: "EN_CURSO",
        prioridad: "MEDIA",
        justificacion_rechazo: null,
        incidente_id: "50000000-0000-4000-8000-000000000001",
        prevencion_id: null,
        cuadrilla_id: null,
        patrulla_id: "70000000-0000-4000-8000-000000000001",
        encargado_id: "00000000-0000-4000-8000-000000000003",
        creado_por_id: "00000000-0000-4000-8000-000000000002",
        fecha_inicio: new Date("2026-11-10T05:08:54Z"),
        fecha_cierre: null,
        creado_en: new Date("2026-11-10T01:03:24Z"),
        actualizado_en: new Date("2026-11-10T05:08:54Z"),

        incidente_codigo: "INC-592395-562",
        incidente_codigo_seguimiento: "17780027",
        incidente_tipo_afectacion: "Corte de agua potable",
        incidente_descripcion: "Corte imprevisto",
        incidente_direccion: "Arauco 642, Villa Coltauco",
        incidente_latitud: "-39.82",
        incidente_longitud: "-73.24",
        incidente_estado: "VERIFICANDO",
        incidente_prioridad: "MEDIA",
        incidente_requiere_asistencia_social: false,
        incidente_delegacion_nombre: "Calle Calle",

        patrulla_nombre: "papappap",
        patrulla_estado: "EN_VERIFICACION",
        patrulla_delegacion_nombre: "Calle Calle",
      },
      recursosCuadrilla: [],
      reportesTerreno: [],
      hitos: [
        {
          id: "hito-1",
          mision_id: "60000000-0000-4000-8000-000000000003",
          hito: "TIPOLOGIA_RECLASIFICADA",
          descripcion:
            "Tipología reclasificada en terreno a: Corte de agua potable. Justificación: Se constata matriz rota y sin suministro de agua en el sector.",
          registrado_por_id: "00000000-0000-4000-8000-000000000004",
          latitud: -39.82,
          longitud: -73.24,
          creado_en: new Date("2026-11-10T05:15:00Z"),
        },
      ],
    });

    const detalle = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000003");
    expect(detalle).not.toBeNull();
    // Título actualizado dinámicamente con nueva tipología del incidente
    expect(detalle?.titulo).toBe("Verificación: Corte de agua potable - INC-592395-562");

    // Bitácora cronológica debe contener el hito de reclasificación
    const hitoReclasificacion = detalle?.bitacoraTiempos.find(
      (h) => h.hito === "TIPOLOGIA_RECLASIFICADA"
    );
    expect(hitoReclasificacion?.id).toBe("hito-1");
    expect(detalle?.evaluaciones).toEqual({
      tipologiaEvaluada: true,
      tipologiaEvaluadaEn: "2026-11-10T05:15:00.000Z",
      prioridadEvaluada: false,
      prioridadEvaluadaEn: null,
      versionReportePrioridad: null,
      personasAfectadasPrevias: 0,
      reporteVerificacionEnviado: false,
      reporteVerificacionEnviadoEn: null,
      dictamenVerificacion: null,
      reporteCuadrillaEnviado: false,
      reporteCuadrillaEnviadoEn: null,
    });
    expect(hitoReclasificacion).toBeDefined();
    expect(hitoReclasificacion?.descripcion).toContain("Corte de agua potable");
    expect(hitoReclasificacion?.descripcion).toContain("matriz rota");
  });

  it("debe incluir los hitos reales desde mision_hito en la bitácora de la misión", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000001",
        codigo: "MIS-2026-0001",
        titulo: "Verificación de anegamiento",
        descripcion: null,
        tipo_mision: "VERIFICACION",
        estado: "DESPACHADA",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: "a0000000-0000-4000-8000-000000000001",
        prevencion_id: null,
        cuadrilla_id: null,
        patrulla_id: "f1000000-0000-4000-8000-000000000001",
        encargado_id: "00000000-0000-4000-8000-000000000003",
        creado_por_id: "00000000-0000-4000-8000-000000000003",
        fecha_inicio: null,
        fecha_cierre: null,
        creado_en: new Date("2026-10-27T17:00:00Z"),
        actualizado_en: new Date("2026-10-27T17:00:00Z"),
      },
      recursosCuadrilla: [],
      reportesTerreno: [],
      hitos: [
        {
          id: "70000000-0000-4000-8000-000000000001",
          mision_id: "60000000-0000-4000-8000-000000000001",
          hito: "DESPACHADA",
          descripcion: "Misión de verificación asignada y despachada a la patrulla.",
          registrado_por_id: "00000000-0000-4000-8000-000000000003",
          latitud: null,
          longitud: null,
          creado_en: new Date("2026-10-27T17:00:00Z"),
        },
      ],
    });

    const detalle = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000001");
    expect(detalle).not.toBeNull();
    expect(detalle?.bitacoraTiempos).toHaveLength(1);
    expect(detalle?.bitacoraTiempos[0].hito).toBe("DESPACHADA");
    expect(detalle?.bitacoraTiempos[0].descripcion).toContain("despachada a la patrulla");
  });

  it("debe omitir horasHombre y materialesConsumidos en reportes EVALUACION_PRIORIDAD / VERIFICACION_CIERRE y mantenerlos en REPORTE_CUADRILLA", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "20562043-a1e7-49c0-935b-64494156353e",
        codigo: "MIS-2026-0004",
        titulo: "Verificación: Anegamiento - INC-205870-613",
        descripcion: null,
        tipo_mision: "VERIFICACION",
        estado: "EN_CURSO",
        prioridad: "CRITICA",
        justificacion_rechazo: null,
        incidente_id: "1d25bde1-7d69-4e24-9709-9e5e7f095f99",
        prevencion_id: null,
        cuadrilla_id: null,
        patrulla_id: "4c553e9b-0591-4a53-bbd0-5eadef6a026e",
        encargado_id: "00000000-0000-4000-8000-000000000001",
        creado_por_id: "00000000-0000-4000-8000-000000000001",
        fecha_inicio: new Date("2026-11-22T16:17:31Z"),
        fecha_cierre: null,
        creado_en: new Date("2026-11-22T16:16:55Z"),
        actualizado_en: new Date("2026-11-22T16:17:56Z"),
      },
      recursosCuadrilla: [],
      reportesTerreno: [
        {
          id: "rep-eval-1",
          mision_id: "20562043-a1e7-49c0-935b-64494156353e",
          evaluador_id: "cc105be3-e899-4ae8-b7c7-5ecc953952bd",
          tipo_reporte: "EVALUACION_PRIORIDAD",
          version_reporte: 1,
          es_rectificacion: false,
          resumen_tecnico: "Evaluación en Terreno #1 (Inicial)",
          acciones_realizadas: null,
          requiere_apoyo_adicional: false,
          danos_estimados: null,
          observaciones: null,
          personas_afectadas: 5,
          estado_terreno: "EN_VERIFICACION",
          horas_hombre: null,
          materiales_consumidos: [],
          creado_en: new Date("2026-11-22T16:17:56Z"),
          actualizado_en: new Date("2026-11-22T16:17:56Z"),
          evaluador_nombre: "Cristóbal Veas",
          evaluador_email: "patrulla@valdivia.cl",
          evaluador_rut: "21707611-0",
          adjuntos: [],
        },
        {
          id: "rep-cierre-verif-1",
          mision_id: "20562043-a1e7-49c0-935b-64494156353e",
          evaluador_id: "cc105be3-e899-4ae8-b7c7-5ecc953952bd",
          tipo_reporte: "VERIFICACION_CIERRE",
          dictamen: "REQUIERE_CUADRILLA",
          version_reporte: 2,
          es_rectificacion: false,
          resumen_tecnico: "Se requiere cuadrilla en terreno",
          acciones_realizadas: null,
          requiere_apoyo_adicional: true,
          danos_estimados: null,
          observaciones: null,
          personas_afectadas: 5,
          estado_terreno: "FINALIZADO",
          horas_hombre: null,
          materiales_consumidos: [],
          creado_en: new Date("2026-11-22T16:19:00Z"),
          actualizado_en: new Date("2026-11-22T16:19:00Z"),
          evaluador_nombre: "Cristóbal Veas",
          evaluador_email: "patrulla@valdivia.cl",
          evaluador_rut: "21707611-0",
          adjuntos: [],
        },
        {
          id: "rep-cuadrilla-1",
          mision_id: "20562043-a1e7-49c0-935b-64494156353e",
          evaluador_id: "d0000000-0000-4000-8000-000000000001",
          tipo_reporte: "REPORTE_CUADRILLA",
          version_reporte: 1,
          es_rectificacion: false,
          resumen_tecnico: "Despeje integral ejecutado",
          acciones_realizadas: "Despeje integral ejecutado",
          requiere_apoyo_adicional: false,
          danos_estimados: null,
          observaciones: null,
          personas_afectadas: 0,
          estado_terreno: "CONTROLADO",
          horas_hombre: "3.50",
          materiales_consumidos: [
            {
              recursoId: "10000000-0000-4000-8000-000000000010",
              nombre: "Saco de arena",
              cantidad: 12,
              unidad: "un",
            },
          ],
          creado_en: new Date("2026-11-22T17:00:00Z"),
          actualizado_en: new Date("2026-11-22T17:00:00Z"),
          evaluador_nombre: "Carlos Gómez",
          evaluador_email: "delegado@valdivia.cl",
          evaluador_rut: null,
          adjuntos: [],
        },
      ],
      hitos: [],
    });

    const detalle = await obtenerDetalleMisionService("20562043-a1e7-49c0-935b-64494156353e");
    expect(detalle?.reportesTerreno).toHaveLength(3);

    expect(detalle?.reportesTerreno[0].tipoReporte).toBe("EVALUACION_PRIORIDAD");
    expect(detalle?.reportesTerreno[0]).not.toHaveProperty("horasHombre");
    expect(detalle?.reportesTerreno[0]).not.toHaveProperty("materialesConsumidos");

    expect(detalle?.reportesTerreno[1].tipoReporte).toBe("VERIFICACION_CIERRE");
    expect(detalle?.reportesTerreno[1]).not.toHaveProperty("horasHombre");
    expect(detalle?.reportesTerreno[1]).not.toHaveProperty("materialesConsumidos");

    expect(detalle?.reportesTerreno[2].tipoReporte).toBe("REPORTE_CUADRILLA");
    expect(detalle?.reportesTerreno[2].horasHombre).toBe(3.5);
    expect(detalle?.reportesTerreno[2].materialesConsumidos).toEqual([
      {
        recursoId: "10000000-0000-4000-8000-000000000010",
        nombre: "Saco de arena",
        cantidad: 12,
        unidad: "un",
      },
    ]);
  });
});

describe("Mision Service - asignarPatrullaVerificacionService (HU-20)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe orquestar la transacción y emitir eventos socket a salas patrulla, encargado y mapa", async () => {
    const inputMock = {
      incidenteId: "50000000-0000-4000-8000-000000000001",
      patrullaId: "f1000000-0000-4000-8000-000000000001",
      titulo: "Verificación de Aniego",
      descripcion: "Evaluar anegamiento en calzada",
      prioridad: "ALTA" as const,
    };

    const operadorId = "00000000-0000-4000-8000-000000000003";

    vi.mocked(misionRepo.crearMisionVerificacionRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000001",
        codigo: "MIS-2026-1234",
        titulo: "Verificación de Aniego",
        descripcion: "Evaluar anegamiento en calzada",
        tipoMision: "VERIFICACION",
        estado: "DESPACHADA",
        prioridad: "ALTA",
        incidenteId: inputMock.incidenteId,
        patrullaId: inputMock.patrullaId,
        encargadoId: operadorId,
        fechaInicio: null,
        creadoEn: "2026-10-27T17:00:00.000Z",
      },
      incidente: {
        id: inputMock.incidenteId,
        codigo: "INC-2026-0001",
        estado: "VERIFICANDO",
        prioridad: "ALTA",
      },
      patrulla: {
        id: inputMock.patrullaId,
        nombre: "Patrulla Norte 1",
        estado: "EN_VERIFICACION",
        delegacionId: "30000000-0000-4000-8000-000000000001",
        usuarioLiderId: "00000000-0000-4000-8000-000000000010",
      },
      hitoInicial: {
        id: "70000000-0000-4000-8000-000000000001",
        hito: "DESPACHADA",
        descripcion: "Misión de verificación asignada y despachada a la patrulla Patrulla Norte 1.",
        creadoEn: "2026-10-27T17:00:00.000Z",
      },
      notificacion: {
        id: "80000000-0000-4000-8000-000000000001",
        misionId: "60000000-0000-4000-8000-000000000001",
        patrullaId: inputMock.patrullaId,
        estado: "PENDIENTE_ENVIO" as const,
        intentosEnvio: 0,
        creadaAt: "2026-10-27T17:00:00.000Z",
        enviadaAt: null,
        recibidaAt: null,
        leidaAt: null,
      },
    });

    const respuesta = await asignarPatrullaVerificacionService(inputMock, operadorId);

    expect(misionRepo.crearMisionVerificacionRepo).toHaveBeenCalledWith(inputMock, operadorId);
    expect(respuesta.data.mision.estado).toBe("DESPACHADA");
    expect(respuesta.data.incidente.estado).toBe("VERIFICANDO");
    expect(respuesta.data.patrulla.estado).toBe("EN_VERIFICACION");

    // Verificar emisión de eventos Socket.io
    expect(socketLib.notificarMisionAsignada).toHaveBeenCalledWith(
      expect.objectContaining({
        misionId: "60000000-0000-4000-8000-000000000001",
        patrullaId: inputMock.patrullaId,
        incidenteId: inputMock.incidenteId,
      })
    );

    expect(socketLib.notificarIncidenteActualizado).toHaveBeenCalledWith(
      expect.objectContaining({
        id: inputMock.incidenteId,
        nuevoEstado: "VERIFICANDO",
      })
    );

    expect(socketLib.notificarPatrullaActualizada).toHaveBeenCalledWith(
      expect.objectContaining({
        patrullaId: inputMock.patrullaId,
        estado: "EN_VERIFICACION",
      })
    );
  });

  it("debe proyectar adjuntos directos del incidente en obtenerDetalleMisionService cuando reportesTerreno está vacío (BUG-H43-API-01)", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000002",
        codigo: "MIS-2026-002",
        titulo: "Atención cuadrilla",
        descripcion: null,
        tipo_mision: "ATENCION_CUADRILLA",
        estado: "EN_CURSO",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: "a1000000-0000-4000-8000-000000000004",
        prevencion_id: null,
        cuadrilla_id: "50000000-0000-4000-8000-000000000001",
        patrulla_id: null,
        encargado_id: null,
        creado_por_id: null,
        fecha_inicio: null,
        fecha_cierre: null,
        creado_en: new Date("2026-11-10T10:00:00Z"),
        actualizado_en: new Date("2026-11-10T10:00:00Z"),
        incidente_codigo: "INC-2026-004",
        incidente_codigo_seguimiento: "00000004",
        incidente_tipo_afectacion: "Inundación",
        incidente_descripcion: null,
        incidente_direccion: "Valdivia",
        incidente_latitud: "-39.82",
        incidente_longitud: "-73.24",
        incidente_estado: "EN_ATENCION",
        incidente_prioridad: "ALTA",
        incidente_requiere_asistencia_social: false,
        incidente_delegacion_nombre: "Sur",
        creador_id: null,
        creador_nombre: null,
        creador_email: null,
        encargado_id_res: null,
        encargado_nombre: null,
        encargado_email: null,
        cuadrilla_nombre: "Cuadrilla 1",
        cuadrilla_estado: "EN_MISION",
        cuadrilla_delegacion_nombre: "Sur",
        delegado_id: null,
        delegado_nombre: null,
        delegado_email: null,
      },
      recursosCuadrilla: [],
      reportesTerreno: [],
      hitos: [],
      adjuntosIncidente: [
        {
          id: "80000000-0000-4000-8000-000000000010",
          nombre_archivo: "evidencia_cuadrilla.pdf",
          url: "/uploads/evidencia/evidencia_cuadrilla.pdf",
          tipo_mime: "application/pdf",
          tamano_bytes: 5120,
          creado_en: new Date("2026-11-10T12:00:00Z"),
        },
      ],
    } as never);

    const detalle = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000002");

    expect(detalle?.adjuntos).toEqual([
      {
        id: "80000000-0000-4000-8000-000000000010",
        nombreArchivo: "evidencia_cuadrilla.pdf",
        url: "/uploads/evidencia/evidencia_cuadrilla.pdf",
        tipoMime: "application/pdf",
        tamanoBytes: 5120,
        creadoEn: "2026-11-10T12:00:00.000Z",
      },
    ]);
  });

  it("debe exponer eventoPrevencionId y patrulla.recursos con esIndividual y estadoRecurso en misiones preventivas (BUG-H33-PWA-04)", async () => {
    vi.mocked(misionRepo.obtenerMisionDetallePorIdRepo).mockResolvedValueOnce({
      mision: {
        id: "60000000-0000-4000-8000-000000000010",
        codigo: "MIS-2026-0099",
        titulo: "Despacho preventivo Angachilla",
        descripcion: "Operativo preventivo",
        tipo_mision: "PREVENCION",
        estado: "DESPACHADA",
        prioridad: "ALTA",
        justificacion_rechazo: null,
        incidente_id: null,
        prevencion_id: "40000000-0000-4000-8000-000000000001",
        evento_prevencion_id: "80000000-0000-4000-8000-000000000010",
        cuadrilla_id: null,
        patrulla_id: "f1000000-0000-4000-8000-000000000001",
        encargado_id: "00000000-0000-4000-8000-000000000003",
        creado_por_id: "00000000-0000-4000-8000-000000000003",
        fecha_inicio: null,
        fecha_cierre: null,
        creado_en: new Date("2026-11-20T10:00:00Z"),
        actualizado_en: new Date("2026-11-20T10:00:00Z"),
        patrulla_nombre: "Patrulla Sur 1",
        patrulla_estado: "EN_PREVENCION",
        patrulla_delegacion_nombre: "Sur",
        lider_id: null,
        lider_nombre: null,
        lider_email: null,
      },
      recursosCuadrilla: [],
      recursosPatrulla: [
        {
          id: "90000000-0000-4000-8000-000000000001",
          nombre: "Sacos de Arena 25kg",
          tipo: "GRUPAL",
          cantidadAsignada: 10,
          esIndividual: false,
          estadoRecurso: "BAJO_STOCK",
        },
      ],
      reportesTerreno: [],
      hitos: [],
      adjuntosIncidente: [],
    } as never);

    const detalle = await obtenerDetalleMisionService("60000000-0000-4000-8000-000000000010");

    expect(detalle?.eventoPrevencionId).toBe("80000000-0000-4000-8000-000000000010");
    expect(detalle?.patrulla?.recursos).toEqual([
      {
        id: "90000000-0000-4000-8000-000000000001",
        nombre: "Sacos de Arena 25kg",
        tipo: "GRUPAL",
        cantidadAsignada: 10,
        esIndividual: false,
        estadoRecurso: "BAJO_STOCK",
      },
    ]);
  });
});

