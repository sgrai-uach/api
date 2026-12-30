import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError } from "@/modules/seguridad/errors";
import {
  PERMISO_SOLICITUDES_APOYO_CREAR,
  PERMISO_SOLICITUDES_APOYO_GESTIONAR,
  PERMISO_SOLICITUDES_APOYO_LEER,
} from "@/modules/seguridad/permisos.constants";
import type { ActorAlcanceTerritorial } from "@/modules/seguridad/alcance-territorial.service";
import type {
  ResultadoDevolucionTemporales,
  SolicitudApoyoDTO,
} from "../solicitud-apoyo.repository";

const mockRepo = vi.hoisted(() => ({
  aprobarSolicitudApoyoRepo: vi.fn(),
  cerrarSolicitudApoyoRepo: vi.fn(),
  crearSolicitudApoyoRepo: vi.fn(),
  listarSolicitudesApoyoRepo: vi.fn(),
  obtenerCandidatosSolicitudRepo: vi.fn(),
  obtenerCatalogoClaseTipoRepo: vi.fn(),
  obtenerSolicitudApoyoPorIdRepo: vi.fn(),
  rechazarSolicitudApoyoRepo: vi.fn(),
}));

const mockSocket = vi.hoisted(() => ({
  emitirRecursoActualizado: vi.fn(),
  emitirSolicitudApoyoActualizada: vi.fn(),
  emitirSolicitudApoyoCreada: vi.fn(),
}));

const mockNotif = vi.hoisted(() => ({
  despacharNotificacionesSocket: vi.fn(),
}));

const mockAuditoria = vi.hoisted(() => ({
  registrarAuditoriaSeguridad: vi.fn(async () => undefined),
}));

vi.mock("../solicitud-apoyo.repository", () => mockRepo);
vi.mock("@/lib/socket", () => mockSocket);
vi.mock("@/modules/notificaciones/notificacion-operativa.service", () => mockNotif);
vi.mock("@/lib/logging/security-logger", () => mockAuditoria);

import {
  aprobarSolicitudApoyoService,
  cerrarSolicitudApoyoService,
  crearSolicitudApoyoService,
  emitirPostDevolucionTemporales,
  listarSolicitudesApoyoService,
  obtenerSolicitudApoyoDetalleService,
  rechazarSolicitudApoyoService,
} from "../solicitud-apoyo.service";

const CUAD_NORTE = "30000000-0000-4000-8000-000000000001";
const CUAD_SUR = "30000000-0000-4000-8000-000000000002";
const CUAD_COSTA = "30000000-0000-4000-8000-000000000003";
const INC_ID = "40000000-0000-4000-8000-000000000001";
const SOL_ID = "50000000-0000-4000-8000-000000000001";
const REC_ID = "60000000-0000-4000-8000-000000000001";

const actorLiderNorte: ActorAlcanceTerritorial = {
  id: "10000000-0000-4000-8000-000000000001",
  esAdmin: false,
  esGlobal: false,
  cuadranteId: CUAD_NORTE,
  permisos: [PERMISO_SOLICITUDES_APOYO_LEER, PERMISO_SOLICITUDES_APOYO_CREAR],
};

const actorLiderSur: ActorAlcanceTerritorial = {
  id: "10000000-0000-4000-8000-000000000002",
  esAdmin: false,
  esGlobal: false,
  cuadranteId: CUAD_SUR,
  permisos: [PERMISO_SOLICITUDES_APOYO_LEER, PERMISO_SOLICITUDES_APOYO_CREAR],
};

const actorLiderCosta: ActorAlcanceTerritorial = {
  id: "10000000-0000-4000-8000-000000000003",
  esAdmin: false,
  esGlobal: false,
  cuadranteId: CUAD_COSTA,
  permisos: [PERMISO_SOLICITUDES_APOYO_LEER, PERMISO_SOLICITUDES_APOYO_CREAR],
};

const actorEncargado: ActorAlcanceTerritorial = {
  id: "10000000-0000-4000-8000-000000000099",
  esAdmin: false,
  esGlobal: true,
  cuadranteId: null,
  permisos: [PERMISO_SOLICITUDES_APOYO_LEER, PERMISO_SOLICITUDES_APOYO_GESTIONAR],
};

function makeSolicitud(overrides: Partial<SolicitudApoyoDTO> = {}): SolicitudApoyoDTO {
  return {
    id: SOL_ID,
    codigo: "SAP-2026-0001",
    incidenteId: INC_ID,
    incidenteCodigo: "INC-2026-0001",
    incidenteEstado: "EN_ATENCION",
    incidenteTipoAfectacion: "Inundación",
    incidenteDireccion: "Av. Picarte 1234",
    cuadranteSolicitanteId: CUAD_NORTE,
    cuadranteSolicitanteNombre: "Cuadrante Norte",
    solicitadoPorId: actorLiderNorte.id,
    solicitadoPorNombre: "Líder Norte",
    claseRecurso: "Maquinaria",
    tipoRecurso: "Motobomba",
    cantidadSolicitada: 1,
    urgencia: "CRITICA",
    duracionEstimadaHoras: 6,
    justificacion: "Anegamiento severo",
    estado: "APROBADA",
    resueltoPorId: actorEncargado.id,
    resueltoPorNombre: "Encargado Operaciones",
    resueltoEn: "2026-12-29T18:00:00.000Z",
    motivoRechazo: null,
    cerradoPorId: null,
    cerradoEn: null,
    motivoCierre: null,
    creadoEn: "2026-12-29T17:50:00.000Z",
    actualizadoEn: "2026-12-29T18:00:00.000Z",
    asignaciones: [
      {
        id: "70000000-0000-4000-8000-000000000001",
        solicitudApoyoId: SOL_ID,
        recursoId: REC_ID,
        recursoNombre: "Motobomba 01",
        recursoClase: "Maquinaria",
        recursoTipo: "Motobomba",
        esIndividual: true,
        esConsumible: false,
        incidenteId: INC_ID,
        cuadranteOrigenId: CUAD_SUR,
        cuadranteOrigenNombre: "Cuadrante Sur",
        cuadranteDestinoId: CUAD_NORTE,
        cuadranteDestinoNombre: "Cuadrante Norte",
        cantidadAsignada: 1,
        cantidadEnCuadrilla: 0,
        cantidadConsumida: 0,
        cantidadDevuelta: 0,
        saldoPendiente: 1,
        cuadrillaId: null,
        cuadrillaNombre: null,
        misionId: null,
        estado: "ACTIVA",
        asignadoPorId: actorEncargado.id,
        asignadoPorNombre: "Encargado Operaciones",
        asignadoEn: "2026-12-29T18:00:00.000Z",
        fechaEstimadaRetorno: "2026-12-30T00:00:00.000Z",
        devueltoEn: null,
        observacionRetorno: null,
      },
    ],
    ...overrides,
  };
}

describe("solicitud-apoyo.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("restringe el listado al cuadrante del actor territorial y permite vista global al Encargado", async () => {
    mockRepo.listarSolicitudesApoyoRepo.mockResolvedValue({ data: [], total: 0 });

    await listarSolicitudesApoyoService(
      { page: 1, limit: 20, rolCuadrante: "TODOS" },
      actorLiderNorte
    );
    expect(mockRepo.listarSolicitudesApoyoRepo).toHaveBeenLastCalledWith(
      { page: 1, limit: 20, rolCuadrante: "TODOS" },
      CUAD_NORTE
    );

    await listarSolicitudesApoyoService(
      { page: 1, limit: 20, rolCuadrante: "TODOS" },
      actorEncargado
    );
    expect(mockRepo.listarSolicitudesApoyoRepo).toHaveBeenLastCalledWith(
      { page: 1, limit: 20, rolCuadrante: "TODOS" },
      undefined
    );
  });

  it("permite ver detalle al cuadrante solicitante y al cedente, y bloquea con 403 a un tercero", async () => {
    mockRepo.obtenerSolicitudApoyoPorIdRepo.mockResolvedValue(makeSolicitud());

    const solNorte = await obtenerSolicitudApoyoDetalleService(SOL_ID, actorLiderNorte);
    expect(solNorte.id).toBe(SOL_ID);

    const solSur = await obtenerSolicitudApoyoDetalleService(SOL_ID, actorLiderSur);
    expect(solSur.id).toBe(SOL_ID);

    await expect(
      obtenerSolicitudApoyoDetalleService(SOL_ID, actorLiderCosta)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lanza NotFoundError si la solicitud no existe al consultar detalle", async () => {
    mockRepo.obtenerSolicitudApoyoPorIdRepo.mockResolvedValue(null);
    await expect(
      obtenerSolicitudApoyoDetalleService(SOL_ID, actorEncargado)
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("crea solicitud con auditoría, evento Socket.IO y notificaciones a gestores", async () => {
    const creada = makeSolicitud({ estado: "PENDIENTE", asignaciones: [] });
    const notifs = [{ id: "notif-1" }];
    mockRepo.crearSolicitudApoyoRepo.mockResolvedValue({
      solicitud: creada,
      notificaciones: notifs,
    });

    const res = await crearSolicitudApoyoService(
      {
        incidenteId: INC_ID,
        claseRecurso: "Maquinaria",
        tipoRecurso: "Motobomba",
        cantidadSolicitada: 1,
        urgencia: "CRITICA",
        duracionEstimadaHoras: 6,
      },
      actorLiderNorte
    );

    expect(res.codigo).toBe("SAP-2026-0001");
    expect(mockRepo.crearSolicitudApoyoRepo).toHaveBeenCalledWith(
      expect.objectContaining({ incidenteId: INC_ID }),
      actorLiderNorte.id,
      CUAD_NORTE
    );
    expect(mockSocket.emitirSolicitudApoyoCreada).toHaveBeenCalledWith(creada, CUAD_NORTE);
    expect(mockNotif.despacharNotificacionesSocket).toHaveBeenCalledWith(notifs);
    expect(mockAuditoria.registrarAuditoriaSeguridad).toHaveBeenCalled();
  });

  it("aprueba solicitud y notifica a cuadrante solicitante y cuadrante origen", async () => {
    const aprobada = makeSolicitud({ estado: "APROBADA" });
    const recMod = {
      id: REC_ID,
      nombre: "Motobomba 01",
      estado: "ASIGNADO",
      cantidadInventario: 1,
      cantidadEnUso: 1,
      cantidadDisponible: 0,
      cuadranteId: CUAD_SUR,
    };
    const notifs = [{ id: "notif-norte" }, { id: "notif-sur" }];
    mockRepo.aprobarSolicitudApoyoRepo.mockResolvedValue({
      solicitud: aprobada,
      recursosModificados: [recMod],
      cuadranteOrigenIds: [CUAD_SUR],
      notificaciones: notifs,
    });

    const res = await aprobarSolicitudApoyoService(
      SOL_ID,
      { asignaciones: [{ recursoId: REC_ID, cantidad: 1 }] },
      actorEncargado
    );

    expect(res.estado).toBe("APROBADA");
    expect(mockSocket.emitirRecursoActualizado).toHaveBeenCalledWith(recMod, [
      CUAD_NORTE,
      CUAD_SUR,
    ]);
    expect(mockSocket.emitirSolicitudApoyoActualizada).toHaveBeenCalledWith(aprobada, [
      CUAD_NORTE,
      CUAD_SUR,
    ]);
    expect(mockNotif.despacharNotificacionesSocket).toHaveBeenCalledWith(notifs);
  });

  it("rechaza solicitud y emite actualización al cuadrante solicitante", async () => {
    const rechazada = makeSolicitud({
      estado: "RECHAZADA",
      motivoRechazo: "Sin disponibilidad operativa en sectores vecinos",
    });
    mockRepo.rechazarSolicitudApoyoRepo.mockResolvedValue({
      solicitud: rechazada,
      notificaciones: [{ id: "notif-rej" }],
    });

    const res = await rechazarSolicitudApoyoService(
      SOL_ID,
      { motivoRechazo: "Sin disponibilidad operativa en sectores vecinos" },
      actorEncargado
    );

    expect(res.estado).toBe("RECHAZADA");
    expect(mockSocket.emitirSolicitudApoyoActualizada).toHaveBeenCalledWith(rechazada, [
      CUAD_NORTE,
    ]);
    expect(mockNotif.despacharNotificacionesSocket).toHaveBeenCalledWith([
      { id: "notif-rej" },
    ]);
  });

  it("impide cerrar una solicitud al cuadrante cedente no gestor y permite al solicitante/gestor", async () => {
    mockRepo.obtenerSolicitudApoyoPorIdRepo.mockResolvedValue(makeSolicitud());

    await expect(
      cerrarSolicitudApoyoService(SOL_ID, { forzar: false, devoluciones: [] }, actorLiderSur)
    ).rejects.toBeInstanceOf(ForbiddenError);

    const devolucion: ResultadoDevolucionTemporales = {
      asignacionesActualizadas: [],
      recursosModificados: [
        {
          id: REC_ID,
          nombre: "Motobomba 01",
          estado: "DISPONIBLE",
          cantidadInventario: 1,
          cantidadEnUso: 0,
          cantidadDisponible: 1,
          cuadranteId: CUAD_SUR,
        },
      ],
      solicitudesCerradasIds: [SOL_ID],
      cuadranteIdsAfectados: [CUAD_NORTE, CUAD_SUR],
      notificaciones: [],
    };
    mockRepo.cerrarSolicitudApoyoRepo.mockResolvedValue({
      solicitud: makeSolicitud({ estado: "COMPLETADA" }),
      resultadoDevolucion: devolucion,
    });

    const res = await cerrarSolicitudApoyoService(
      SOL_ID,
      { forzar: false, devoluciones: [] },
      actorLiderNorte
    );
    expect(res.estado).toBe("COMPLETADA");
    expect(mockSocket.emitirRecursoActualizado).toHaveBeenCalledWith(
      devolucion.recursosModificados[0],
      [CUAD_NORTE, CUAD_SUR]
    );
    expect(mockSocket.emitirSolicitudApoyoActualizada).toHaveBeenCalledWith(
      { id: SOL_ID, evento: "solicitud_apoyo:actualizada", estado: "COMPLETADA" },
      [CUAD_NORTE, CUAD_SUR]
    );
  });

  it("emitirPostDevolucionTemporales propaga recursos, solicitudes cerradas y notificaciones", () => {
    emitirPostDevolucionTemporales({
      asignacionesActualizadas: [],
      recursosModificados: [
        {
          id: REC_ID,
          nombre: "Motobomba 01",
          estado: "DISPONIBLE",
          cantidadInventario: 1,
          cantidadEnUso: 0,
          cantidadDisponible: 1,
          cuadranteId: CUAD_SUR,
        },
      ],
      solicitudesCerradasIds: [SOL_ID],
      cuadranteIdsAfectados: [CUAD_NORTE, CUAD_SUR],
      notificaciones: [],
    });

    expect(mockSocket.emitirRecursoActualizado).toHaveBeenCalledTimes(1);
    expect(mockSocket.emitirSolicitudApoyoActualizada).toHaveBeenCalledTimes(1);
    expect(mockNotif.despacharNotificacionesSocket).toHaveBeenCalledTimes(1);
  });
});

