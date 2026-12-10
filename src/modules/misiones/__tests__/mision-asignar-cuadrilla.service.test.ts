import { describe, it, expect, vi, beforeEach } from "vitest";
import { asignarCuadrillaMisionService } from "../mision.service";
import * as misionRepository from "../mision.repository";
import * as socketModule from "@/lib/socket";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";

vi.mock("../mision.repository", async (importOriginal) => {
  const original = await importOriginal<typeof import("../mision.repository")>();
  return {
    ...original,
    asignarCuadrillaIncidenteRepo: vi.fn(),
  };
});

vi.mock("@/lib/socket", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/socket")>();
  return {
    ...original,
    notificarMisionAsignada: vi.fn(),
    notificarTrazabilidadActualizada: vi.fn(),
    tieneConexionEnSala: vi.fn().mockResolvedValue(true),
    notificarPatrullaLiberada: vi.fn(),
    notificarPatrullaActualizada: vi.fn(),
    notificarIncidenteActualizado: vi.fn(),
    notificarMisionHitoRegistrado: vi.fn(),
    emitirRecursoActualizado: vi.fn(),
  };
});

vi.mock("../notificacion-mision.repository", async (importOriginal) => {
  const original = await importOriginal<typeof import("../notificacion-mision.repository")>();
  return {
    ...original,
    marcarNotificacionEnviadaRepo: vi.fn(),
  };
});

describe("Servicio: asignarCuadrillaMisionService (HU-21 / Regla ICS §3.2)", () => {
  const usuarioId = "10000000-0000-4000-8000-000000000002";
  const incidenteId = "30000000-0000-4000-8000-000000000001";
  const cuadrillaId = "50000000-0000-4000-8000-000000000001";
  const patrullaId = "f1000000-0000-4000-8000-000000000001";
  const misionPreviaId = "60000000-0000-4000-8000-000000000001";
  const nuevaMisionId = "70000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe asignar cuadrilla, liberar patrulla y emitir eventos socket correspondientes (Regla §3.2)", async () => {
    const inputMock = {
      tipoMision: "ATENCION_CUADRILLA" as const,
      incidenteId,
      cuadrillaId,
      titulo: "Despeje táctico de calzada",
      descripcion: "Intervención pesada",
    };

    const repoResultMock: misionRepository.AsignarCuadrillaResult = {
      mision: {
        id: nuevaMisionId,
        codigo: "MIS-2026-0005",
        titulo: "Despeje táctico de calzada",
        descripcion: "Intervención pesada",
        tipoMision: "ATENCION_CUADRILLA",
        estado: "DESPACHADA",
        prioridad: "CRITICA",
        incidenteId,
        cuadrillaId,
        encargadoId: usuarioId,
        creadoPorId: usuarioId,
        fechaInicio: null,
        creadoEn: "2026-10-04T12:30:00.000Z",
      },
      cuadrilla: {
        id: cuadrillaId,
        nombre: "Cuadrilla Vías y Canales 1",
        estado: "EN_MISION",
      },
      incidente: {
        id: incidenteId,
        codigo: "INC-2026-0001",
        estado: "EN_ATENCION",
        prioridad: "CRITICA",
      },
      patrullaLiberada: {
        id: patrullaId,
        nombre: "Patrulla Rápida Costa-1",
        estado: "DISPONIBLE",
        misionPreviaId,
      },
      hitoCuadrilla: {
        id: "80000000-0000-4000-8000-000000000001",
        misionId: nuevaMisionId,
        hito: "CUADRILLA_DESPACHADA",
        descripcion: "Cuadrilla despachada a terreno para resolución táctica del incidente",
        creadoEn: "2026-10-04T12:30:00.000Z",
      },
      hitoPatrulla: {
        id: "80000000-0000-4000-8000-000000000002",
        misionId: misionPreviaId,
        hito: "VERIFICACION_FINALIZADA",
        descripcion: "Misión de verificación concluida automáticamente por asignación y relevo de cuadrilla operativa",
        creadoEn: "2026-10-04T12:30:00.000Z",
      },
    };

    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockResolvedValueOnce(repoResultMock);

    const respuesta = await asignarCuadrillaMisionService(inputMock, usuarioId);

    // Verificaciones de retorno
    expect(respuesta.data.mision.estado).toBe("DESPACHADA");
    expect(respuesta.data.mision.fechaInicio).toBeNull();
    expect(respuesta.data.cuadrilla.estado).toBe("EN_MISION");
    expect(respuesta.data.incidente.estado).toBe("EN_ATENCION");
    expect(respuesta.data.patrullaLiberada?.estado).toBe("DISPONIBLE");
    expect(respuesta.data.hitoCuadrilla.hito).toBe("CUADRILLA_DESPACHADA");
    expect(respuesta.data.hitoPatrulla?.hito).toBe("VERIFICACION_FINALIZADA");
    expect(respuesta.message).toContain("La patrulla verificadora previa ha sido liberada a estado DISPONIBLE");

    // Verificación de llamadas WebSocket
    expect(socketModule.notificarMisionAsignada).toHaveBeenCalledWith(
      expect.objectContaining({
        misionId: nuevaMisionId,
        codigo: "MIS-2026-0005",
        tipoMision: "ATENCION_CUADRILLA",
        tipoUnidad: "CUADRILLA",
        patrullaId: null,
        cuadrillaId,
        incidenteId,
        incidenteCodigo: "INC-2026-0001",
        prioridad: "CRITICA",
        asignadoEn: "2026-10-04T12:30:00.000Z",
      })
    );

    expect(socketModule.notificarPatrullaLiberada).toHaveBeenCalledWith(
      expect.objectContaining({
        patrullaId,
        nombre: "Patrulla Rápida Costa-1",
        misionPreviaId,
        incidenteId,
        estado: "DISPONIBLE",
      })
    );

    expect(socketModule.notificarPatrullaActualizada).toHaveBeenCalledWith(
      expect.objectContaining({
        patrullaId,
        estado: "DISPONIBLE",
      })
    );

    expect(socketModule.notificarIncidenteActualizado).toHaveBeenCalledWith(
      expect.objectContaining({
        id: incidenteId,
        codigo: "INC-2026-0001",
        nuevoEstado: "EN_ATENCION",
        cuadrillaAceptada: false,
      })
    );
  });

  it("debe asignar cuadrilla correctamente a un incidente directo sin patrulla previa", async () => {
    const inputMock = {
      tipoMision: "ATENCION_CUADRILLA" as const,
      incidenteId,
      cuadrillaId,
    };

    const repoResultMock: misionRepository.AsignarCuadrillaResult = {
      mision: {
        id: nuevaMisionId,
        codigo: "MIS-2026-0006",
        titulo: "Atención táctica - Incidente INC-2026-0001",
        descripcion: null,
        tipoMision: "ATENCION_CUADRILLA",
        estado: "DESPACHADA",
        prioridad: "MEDIA",
        incidenteId,
        cuadrillaId,
        encargadoId: usuarioId,
        creadoPorId: usuarioId,
        fechaInicio: null,
        creadoEn: "2026-10-04T12:35:00.000Z",
      },
      cuadrilla: {
        id: cuadrillaId,
        nombre: "Cuadrilla Vías y Canales 1",
        estado: "EN_MISION",
      },
      incidente: {
        id: incidenteId,
        codigo: "INC-2026-0001",
        estado: "EN_ATENCION",
        prioridad: "MEDIA",
      },
      patrullaLiberada: null,
      hitoCuadrilla: {
        id: "80000000-0000-4000-8000-000000000003",
        misionId: nuevaMisionId,
        hito: "CUADRILLA_DESPACHADA",
        descripcion: "Cuadrilla despachada a terreno para resolución táctica del incidente",
        creadoEn: "2026-10-04T12:35:00.000Z",
      },
      hitoPatrulla: null,
    };

    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockResolvedValueOnce(repoResultMock);

    const respuesta = await asignarCuadrillaMisionService(inputMock, usuarioId);

    expect(respuesta.data.patrullaLiberada).toBeNull();
    expect(respuesta.data.hitoPatrulla).toBeNull();
    expect(socketModule.notificarPatrullaLiberada).not.toHaveBeenCalled();
    expect(socketModule.notificarMisionAsignada).toHaveBeenCalled();
    expect(socketModule.notificarIncidenteActualizado).toHaveBeenCalled();
  });

  it("debe propagar NotFoundError si el repositorio no encuentra la cuadrilla o incidente", async () => {
    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockRejectedValueOnce(
      new NotFoundError("No se encontró ningún incidente con el identificador proporcionado.")
    );

    await expect(
      asignarCuadrillaMisionService(
        {
          tipoMision: "ATENCION_CUADRILLA",
          incidenteId,
          cuadrillaId,
        },
        usuarioId
      )
    ).rejects.toThrow(NotFoundError);
  });


  it("debe propagar ConflictError con código 'VERIFICACION_EN_CURSO' y detalles si la patrulla no ha emitido reporte técnico", async () => {
    const errorEsperado = new ConflictError(
      "No es posible despachar una cuadrilla operativa: la patrulla verificadora asignada ('Patrulla Alfa-1') aún no ha finalizado la evaluación técnica en terreno.",
      "VERIFICACION_EN_CURSO",
      {
        incidenteId,
        misionVerificacionId: misionPreviaId,
        patrullaId,
        patrullaNombre: "Patrulla Alfa-1",
        estadoMision: "EN_CURSO",
      }
    );

    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockRejectedValueOnce(errorEsperado);

    await expect(
      asignarCuadrillaMisionService(
        {
          tipoMision: "ATENCION_CUADRILLA",
          incidenteId,
          cuadrillaId,
        },
        usuarioId
      )
    ).rejects.toMatchObject({
      name: "ConflictError",
      codigo: "VERIFICACION_EN_CURSO",
      detalles: {
        patrullaNombre: "Patrulla Alfa-1",
      },
    });
  });

  it("debe propagar ConflictError si la cuadrilla no está disponible", async () => {
    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockRejectedValueOnce(
      new ConflictError("La cuadrilla no está disponible para asignación (estado actual: 'EN_MISION').")
    );

    await expect(
      asignarCuadrillaMisionService(
        {
          tipoMision: "ATENCION_CUADRILLA",
          incidenteId,
          cuadrillaId,
        },
        usuarioId
      )
    ).rejects.toThrow(ConflictError);
  });

  it("debe emitir recurso:actualizado y estadoOperativoIncidente A3 al despachar cuadrilla adicional con recursos adicionales", async () => {
    const recursoId = "b0000000-0000-4000-8000-000000000011";
    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockResolvedValueOnce({
      mision: {
        id: nuevaMisionId,
        codigo: "MIS-2026-0099",
        titulo: "Apoyo táctico - Incidente INC-2026-0001",
        descripcion: "Segunda cuadrilla",
        tipoMision: "ATENCION_CUADRILLA",
        estado: "DESPACHADA",
        prioridad: "ALTA",
        incidenteId,
        cuadrillaId,
        encargadoId: usuarioId,
        creadoPorId: usuarioId,
        fechaInicio: null,
        creadoEn: "2026-10-04T13:00:00.000Z",
      },
      cuadrilla: {
        id: cuadrillaId,
        nombre: "Cuadrilla Sur 2",
        estado: "EN_MISION",
      },
      incidente: {
        id: incidenteId,
        codigo: "INC-2026-0001",
        estado: "EN_ATENCION",
        prioridad: "ALTA",
      },
      patrullaLiberada: null,
      recursosAdicionalesAsignados: [
        {
          id: recursoId,
          nombre: "Motobomba Honda",
          cantidadAsignada: 1,
          cantidadEnUsoActual: 2,
          estado: "DISPONIBLE",
        },
      ],
      estadoOperativoIncidente: {
        cuadrillaAceptada: true,
        tieneMisionEnCurso: true,
        faenasCuadrillaCompletadas: false,
        apoyoSolicitado: false,
        requiereCuadrillaAdicional: false,
        detalleApoyoRequerido: null,
      },
      hitoCuadrilla: {
        id: "80000000-0000-4000-8000-000000000099",
        misionId: nuevaMisionId,
        hito: "CUADRILLA_DESPACHADA",
        descripcion: "Cuadrilla adicional despachada",
        creadoEn: "2026-10-04T13:00:00.000Z",
      },
      hitoPatrulla: null,
    });

    const respuesta = await asignarCuadrillaMisionService(
      {
        tipoMision: "ATENCION_CUADRILLA",
        incidenteId,
        cuadrillaId,
        recursosAdicionales: [{ recursoId, cantidad: 1 }],
      },
      usuarioId
    );

    expect(socketModule.emitirRecursoActualizado).toHaveBeenCalledWith({
      id: recursoId,
      nombre: "Motobomba Honda",
      estado: "DISPONIBLE",
      cantidadEnUso: 2,
      actualizadoEn: "2026-10-04T13:00:00.000Z",
    });
    expect(socketModule.notificarIncidenteActualizado).toHaveBeenCalledWith(
      expect.objectContaining({
        id: incidenteId,
        nuevoEstado: "EN_ATENCION",
        apoyoSolicitado: false,
        requiereCuadrillaAdicional: false,
        detalleApoyoRequerido: null,
        cuadrillaAceptada: true,
        tieneMisionEnCurso: true,
        faenasCuadrillaCompletadas: false,
      })
    );
    expect(respuesta.data.recursosAdicionalesAsignados).toHaveLength(1);
  });

  it("debe emitir trazabilidad PENDIENTE_ENVIO si la cuadrilla está desconectada y ENVIADA si está en sala", async () => {
    const notifModule = await import("../notificacion-mision.repository");
    const notifId = "90000000-0000-4000-8000-000000000077";
    const repoBase: misionRepository.AsignarCuadrillaResult = {
      mision: {
        id: nuevaMisionId,
        codigo: "MIS-2026-0099",
        titulo: "Despacho cuadrilla",
        descripcion: null,
        tipoMision: "ATENCION_CUADRILLA",
        estado: "DESPACHADA",
        prioridad: "ALTA",
        incidenteId,
        cuadrillaId,
        encargadoId: usuarioId,
        creadoPorId: usuarioId,
        fechaInicio: null,
        creadoEn: "2026-10-04T13:10:00.000Z",
      },
      cuadrilla: { id: cuadrillaId, nombre: "Cuadrilla Sur 1", estado: "EN_MISION" },
      incidente: { id: incidenteId, codigo: "INC-2026-0001", estado: "EN_ATENCION", prioridad: "ALTA" },
      patrullaLiberada: null,
      notificacion: {
        id: notifId,
        misionId: nuevaMisionId,
        patrullaId: null,
        cuadrillaId,
        estado: "PENDIENTE_ENVIO",
        intentosEnvio: 0,
        creadaAt: "2026-10-04T13:10:00.000Z",
        enviadaAt: null,
        recibidaAt: null,
        leidaAt: null,
      },
      hitoCuadrilla: {
        id: "80000000-0000-4000-8000-000000000099",
        misionId: nuevaMisionId,
        hito: "CUADRILLA_DESPACHADA",
        descripcion: "Cuadrilla despachada",
        creadoEn: "2026-10-04T13:10:00.000Z",
      },
      hitoPatrulla: null,
    };

    // Caso 1: Cuadrilla offline -> debe emitir PENDIENTE_ENVIO
    vi.mocked(socketModule.tieneConexionEnSala).mockResolvedValueOnce(false);
    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockResolvedValueOnce(repoBase);

    await asignarCuadrillaMisionService(
      { tipoMision: "ATENCION_CUADRILLA", incidenteId, cuadrillaId },
      usuarioId
    );

    expect(notifModule.marcarNotificacionEnviadaRepo).not.toHaveBeenCalled();
    expect(socketModule.notificarTrazabilidadActualizada).toHaveBeenCalledWith(
      expect.objectContaining({
        notificacionId: notifId,
        misionId: nuevaMisionId,
        cuadrillaId,
        tipoUnidad: "CUADRILLA",
        estado: "PENDIENTE_ENVIO",
      })
    );

    // Caso 2: Cuadrilla conectada -> marca ENVIADA y emite ENVIADA
    vi.clearAllMocks();
    vi.mocked(socketModule.tieneConexionEnSala).mockResolvedValueOnce(true);
    vi.mocked(misionRepository.asignarCuadrillaIncidenteRepo).mockResolvedValueOnce(repoBase);
    vi.mocked(notifModule.marcarNotificacionEnviadaRepo).mockResolvedValueOnce({
      ...repoBase.notificacion!,
      estado: "ENVIADA",
      intentosEnvio: 1,
      enviadaAt: "2026-10-04T13:10:01.000Z",
    });

    await asignarCuadrillaMisionService(
      { tipoMision: "ATENCION_CUADRILLA", incidenteId, cuadrillaId },
      usuarioId
    );

    expect(notifModule.marcarNotificacionEnviadaRepo).toHaveBeenCalledWith(notifId);
    expect(socketModule.notificarTrazabilidadActualizada).toHaveBeenCalledWith(
      expect.objectContaining({
        notificacionId: notifId,
        misionId: nuevaMisionId,
        cuadrillaId,
        tipoUnidad: "CUADRILLA",
        estado: "ENVIADA",
      })
    );
  });
});

