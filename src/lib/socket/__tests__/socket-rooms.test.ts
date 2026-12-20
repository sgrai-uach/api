/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
  setSocketServer,
  setRedisPublisherForTest,
  notificarMisionAsignada,
  notificarIncidenteCreado,
  notificarMisionActualizada,
  notificarIncidenteActualizado,
  emitirAvisoVerificado,
  emitirCuadrillaActualizada,
  notificarTrazabilidadActualizada,
  tieneConexionEnSala,
  registrarSocketEnSala,
  removerSocketDeSala,
  REDIS_SOCKET_ROOM_PREFIX,
  emitirAsistenciaSocialCreada,
  emitirAsistenciaSocialActualizada,
  emitirRecursoActualizado,
  emitirRecursoEliminado,
  emitirPuntoCriticoCreado,
  emitirPuntoCriticoActualizado,
  emitirPuntoCriticoEliminado,
  emitirEventoPrevencionActualizado,
  notificarPatrullaActualizada,
  SALAS_ASISTENCIA_SOCIAL,
  REDIS_SOCKET_CHANNEL,
} from "../index";
import {
  esSalaRestringida,
  procesarMensajeRedisSocket,
  verificarAutorizacionSala,
} from "../telemetria.handler";

const publishSpy = vi.fn().mockResolvedValue(1);

vi.mock("ioredis", () => {
  return {
    default: vi.fn(function () {
      return {
        on: vi.fn(),
        publish: publishSpy,
      };
    }),
  };
});

describe("Socket.io Salas Destino - mision:actualizada, incidente:actualizado y cuadrilla:actualizada (HU-68)", () => {
  const originalRedisUrl = process.env.REDIS_URL;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    setSocketServer(null as any);
    if (originalRedisUrl === undefined) {
      delete process.env.REDIS_URL;
    } else {
      process.env.REDIS_URL = originalRedisUrl;
    }
  });

  it("debe emitir mision:actualizada hacia las salas encargado y mapa (además de sala:encargados, supervisor y cuadrilla)", () => {
    const roomsEmitidos: string[] = [];
    const emitMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitMock };
      }),
    };

    setSocketServer(ioMock);

    notificarMisionActualizada({
      misionId: "70000000-0000-4000-8000-000000000001",
      codigo: "MIS-2026-0005",
      estado: "COMPLETADA",
      tipoMision: "ATENCION_CUADRILLA",
      cuadrillaId: "50000000-0000-4000-8000-000000000001",
      incidenteId: "30000000-0000-4000-8000-000000000001",
      fechaInicio: "2026-11-18T14:00:00.000Z",
      fechaCierre: "2026-11-18T19:00:00.000Z",
      hito: {
        id: "hito-001",
        hito: "MISION_COMPLETADA",
        descripcion: "Misión cerrada por cuadrilla.",
        registradoPorId: "d0000000-0000-4000-8000-000000000001",
        creadoEn: "2026-11-18T19:00:00.000Z",
      },
      actualizadoEn: "2026-11-18T19:00:00.000Z",
    });

    expect(roomsEmitidos).toContain("encargado");
    expect(roomsEmitidos).toContain("mapa");
    expect(roomsEmitidos).toContain("sala:encargados");
    expect(roomsEmitidos).toContain("supervisor");
    expect(roomsEmitidos).toContain("cuadrilla:50000000-0000-4000-8000-000000000001");
    expect(emitMock).toHaveBeenCalledWith(
      "mision:actualizada",
      expect.objectContaining({ estado: "COMPLETADA" })
    );
  });

  it("debe emitir incidente:actualizado y cuadrilla:actualizada incluyendo las salas encargado y mapa", () => {
    const roomsEmitidos: string[] = [];
    const emitMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitMock };
      }),
      emit: emitMock,
    };

    setSocketServer(ioMock);

    notificarIncidenteActualizado({
      id: "30000000-0000-4000-8000-000000000001",
      codigo: "INC-2026-0042",
      nuevoEstado: "EN_ATENCION",
      prioridad: "ALTA",
      actualizadoEn: "2026-11-18T19:00:00.000Z",
    });

    expect(roomsEmitidos).toContain("encargado");
    expect(roomsEmitidos).toContain("mapa");
    expect(roomsEmitidos).toContain("sala:encargados");

    roomsEmitidos.length = 0;

    emitirCuadrillaActualizada({
      id: "50000000-0000-4000-8000-000000000001",
      nombre: "Cuadrilla Vías y Canales 1",
      estado: "DISPONIBLE",
    });

    expect(roomsEmitidos).toContain("encargado");
    expect(roomsEmitidos).toContain("mapa");
    expect(roomsEmitidos).toContain("sala:encargados");
    expect(roomsEmitidos).toContain("supervisor");
  });

  it("BUG-H78-API-03: emitirCuadrillaActualizada deduplica entrega multi-sala en memoria y Redis", () => {
    const roomsDestino: unknown[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();
    const payload = {
      id: "50000000-0000-4000-8000-000000000001",
      nombre: "Cuadrilla H21 QA",
      estado: "DISPONIBLE",
      actualizadoEn: "2026-12-18T01:00:00.000Z",
    };

    const ioMock: any = {
      to: vi.fn((rooms: unknown) => {
        roomsDestino.push(rooms);
        return { emit: emitSalaMock };
      }),
      emit: emitGlobalMock,
    };
    setSocketServer(ioMock);

    emitirCuadrillaActualizada(payload);

    expect(ioMock.to).toHaveBeenCalledTimes(1);
    expect(roomsDestino).toEqual([
      ["operaciones", "encargado", "sala:encargados", "supervisor", "mapa"],
    ]);
    expect(emitSalaMock).toHaveBeenCalledTimes(1);
    expect(emitSalaMock).toHaveBeenCalledWith("cuadrilla:actualizada", payload);
    expect(emitGlobalMock).not.toHaveBeenCalled();

    // Rama Redis Pub/Sub: un único mensaje con todas las salas destino
    setSocketServer(null as any);
    process.env.REDIS_URL = "redis://localhost:6379";
    publishSpy.mockClear();

    emitirCuadrillaActualizada(payload);

    expect(publishSpy).toHaveBeenCalledTimes(1);
    const mensaje = JSON.parse(String(publishSpy.mock.calls[0]?.[1]));
    expect(mensaje.event).toBe("cuadrilla:actualizada");
    expect(mensaje.room).toEqual([
      "operaciones",
      "encargado",
      "sala:encargados",
      "supervisor",
      "mapa",
    ]);
    expect(mensaje.payload).toEqual(payload);
  });

  it("H78: emitirEventoPrevencionActualizado incluye la sala específica patrulla:{id} cuando hay patrulla asociada", () => {
    const roomsDestino: unknown[] = [];
    const emitSalaMock = vi.fn();
    setSocketServer({
      to: vi.fn((rooms: unknown) => {
        roomsDestino.push(rooms);
        return { emit: emitSalaMock };
      }),
    } as any);

    emitirEventoPrevencionActualizado({
      id: "prev-h78",
      codigo: "PREV-2026-9012",
      nombre: "Cierre con patrulla",
      estado: "COMPLETADA",
      accion: "CERRADA",
      patrulla: {
        id: "e2100000-0000-4000-8000-000000000001",
        nombre: "Patrulla Rápida H21-01",
        estado: "DISPONIBLE",
      },
    });

    expect(roomsDestino).toHaveLength(1);
    expect(roomsDestino[0]).toEqual(
      expect.arrayContaining([
        "sala:encargados",
        "encargado",
        "mapa",
        "patrulla:e2100000-0000-4000-8000-000000000001",
        "sala:patrulla:e2100000-0000-4000-8000-000000000001",
      ])
    );
    expect(emitSalaMock).toHaveBeenCalledTimes(1);
  });

  it("HU-86: debe emitir incidente:actualizado también a las salas de unidades asociadas sin duplicados", () => {
    const roomsEmitidos: string[] = [];
    const emitMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitMock };
      }),
    };

    setSocketServer(ioMock);

    notificarIncidenteActualizado(
      {
        id: "30000000-0000-4000-8000-000000000001",
        codigo: "INC-2026-0042",
        nuevoEstado: "RESUELTO",
        prioridad: "ALTA",
        fechaCierre: "2026-12-13T23:40:23.522Z",
        actualizadoEn: "2026-12-13T23:40:23.522Z",
      },
      [
        "cuadrilla:50000000-0000-4000-8000-000000000001",
        "patrulla:40000000-0000-4000-8000-000000000001",
        "cuadrilla:50000000-0000-4000-8000-000000000001",
        "sala:no-permitida",
      ]
    );

    expect(roomsEmitidos).toContain("sala:encargados");
    expect(roomsEmitidos).toContain("encargado");
    expect(roomsEmitidos).toContain("mapa");
    expect(roomsEmitidos).toContain("cuadrilla:50000000-0000-4000-8000-000000000001");
    expect(roomsEmitidos).toContain("patrulla:40000000-0000-4000-8000-000000000001");
    expect(roomsEmitidos).not.toContain("sala:no-permitida");
    expect(
      roomsEmitidos.filter((room) => room === "cuadrilla:50000000-0000-4000-8000-000000000001")
    ).toHaveLength(1);
  });

  it("comparte ioInstance vía globalThis aunque se importe getSocketServer tras setSocketServer", () => {
    const ioMock: any = { to: vi.fn(() => ({ emit: vi.fn() })) };
    setSocketServer(ioMock);
    expect((globalThis as { __sgraiSocketIo?: unknown }).__sgraiSocketIo).toBe(ioMock);

    notificarMisionActualizada({
      misionId: "70000000-0000-4000-8000-000000000002",
      codigo: "MIS-2026-0002",
      estado: "COMPLETADA",
      tipoMision: "ATENCION_CUADRILLA",
      cuadrillaId: "50000000-0000-4000-8000-000000000001",
      cuadrillaNombre: "Cuadrilla Aguas Lluvias Alfa",
      incidenteId: "a1000000-0000-4000-8000-000000000004",
      incidenteCodigo: "INC-2026-0004",
      fechaInicio: "2026-11-18T14:00:00.000Z",
      fechaCierre: "2026-11-18T19:00:00.000Z",
      hito: {
        id: "hito-002",
        hito: "MISION_COMPLETADA",
        descripcion: "Misión cerrada por cuadrilla.",
        registradoPorId: "d0000000-0000-4000-8000-000000000001",
        creadoEn: "2026-11-18T19:00:00.000Z",
      },
      actualizadoEn: "2026-11-18T19:00:00.000Z",
    });

    expect(ioMock.to).toHaveBeenCalledWith(expect.arrayContaining(["encargado", "mapa"]));
    setSocketServer(null as any);
    expect((globalThis as { __sgraiSocketIo?: unknown }).__sgraiSocketIo).toBeNull();
  });

  it("debe emitir mision:actualizada al aceptar asignación de cuadrilla (HU-40) con cuadrillaNombre, incidenteCodigo y prioridad hacia encargado, sala:encargados, supervisor, mapa y cuadrilla:{id}", () => {
    const roomsEmitidos: string[] = [];
    const emitMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitMock };
      }),
    };

    setSocketServer(ioMock);

    notificarMisionActualizada({
      misionId: "70000000-0000-4000-8000-000000000001",
      codigo: "MIS-2026-0005",
      estado: "EN_CURSO",
      tipoMision: "ATENCION_CUADRILLA",
      cuadrillaId: "50000000-0000-4000-8000-000000000001",
      cuadrillaNombre: "Cuadrilla Vías y Canales 1",
      patrullaId: null,
      patrullaNombre: null,
      incidenteId: "30000000-0000-4000-8000-000000000001",
      incidenteCodigo: "INC-2026-0001",
      prioridad: "ALTA",
      fechaInicio: "2026-11-22T14:00:00.000Z",
      hito: {
        id: "hito-aceptar-001",
        hito: "MISION_ACEPTADA",
        descripcion: "Asignación Aceptada por Cuadrilla",
        registradoPorId: "d0000000-0000-4000-8000-000000000001",
        creadoEn: "2026-11-22T14:00:00.000Z",
      },
      actualizadoEn: "2026-11-22T14:00:00.000Z",
    });

    expect(roomsEmitidos).toEqual(
      expect.arrayContaining([
        "encargado",
        "sala:encargados",
        "supervisor",
        "mapa",
        "cuadrilla:50000000-0000-4000-8000-000000000001",
      ])
    );
    expect(emitMock).toHaveBeenCalledWith(
      "mision:actualizada",
      expect.objectContaining({
        estado: "EN_CURSO",
        cuadrillaNombre: "Cuadrilla Vías y Canales 1",
        incidenteCodigo: "INC-2026-0001",
        prioridad: "ALTA",
      })
    );
  });

  it("debe emitir asistencia_social:creada y asistencia_social:actualizada solo a las salas autorizadas (sin broadcast global ni duplicación) vía Socket.io y Redis Pub/Sub (HU-25 / BUG-H25-API-01)", () => {
    const roomEmitMock = vi.fn();
    const globalEmitMock = vi.fn();
    const ioMock: any = {
      to: vi.fn(() => ({ emit: roomEmitMock })),
      emit: globalEmitMock,
    };

    setSocketServer(ioMock);
    const payload = { id: "ev-1", codigo: "AS-2026-0001", estado: "ASIGNADO" };
    emitirAsistenciaSocialCreada(payload);

    expect(ioMock.to).toHaveBeenCalledTimes(1);
    expect(ioMock.to).toHaveBeenCalledWith(
      expect.arrayContaining([...SALAS_ASISTENCIA_SOCIAL])
    );
    expect(roomEmitMock).toHaveBeenCalledTimes(1);
    expect(roomEmitMock).toHaveBeenCalledWith("asistencia_social:creada", payload);
    expect(globalEmitMock).not.toHaveBeenCalled();

    ioMock.to.mockClear();
    roomEmitMock.mockClear();
    globalEmitMock.mockClear();

    emitirAsistenciaSocialActualizada(payload);
    expect(ioMock.to).toHaveBeenCalledTimes(1);
    expect(ioMock.to).toHaveBeenCalledWith(
      expect.arrayContaining([...SALAS_ASISTENCIA_SOCIAL])
    );
    expect(roomEmitMock).toHaveBeenCalledTimes(1);
    expect(roomEmitMock).toHaveBeenCalledWith("asistencia_social:actualizada", payload);
    expect(globalEmitMock).not.toHaveBeenCalled();

    // Rama Redis Pub/Sub multi-sala sin instancia directa de Socket.io
    setSocketServer(null as any);
    const redisAnterior = process.env.REDIS_URL;
    process.env.REDIS_URL = "redis://localhost:6379";

    try {
      emitirAsistenciaSocialCreada(payload);
      const canalesPublicados = publishSpy.mock.calls.map(([canal, msg]) => ({
        canal,
        parsed: JSON.parse(msg as string),
      }));
      expect(canalesPublicados).toHaveLength(1);
      const destinos = Array.isArray(canalesPublicados[0]?.parsed.room)
        ? canalesPublicados[0].parsed.room
        : [canalesPublicados[0]?.parsed.room];
      expect(canalesPublicados[0]?.canal).toBe(REDIS_SOCKET_CHANNEL);
      expect(canalesPublicados[0]?.parsed.event).toBe("asistencia_social:creada");
      expect(destinos).toContain("asistente_social");
      expect(destinos).toContain("encargado");
    } finally {
      if (redisAnterior === undefined) {
        delete process.env.REDIS_URL;
      } else {
        process.env.REDIS_URL = redisAnterior;
      }
    }
  });

  it("no debe emitir broadcast global io.emit en notificarMisionAsignada y debe incluir incidenteId/tipoUnidad en trazabilidad", () => {
    const roomsEmitidos: string[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitSalaMock };
      }),
      emit: emitGlobalMock,
    };

    setSocketServer(ioMock);

    notificarMisionAsignada({
      notificacionId: "80000000-0000-4000-8000-000000000011",
      misionId: "70000000-0000-4000-8000-000000000011",
      codigo: "MIS-2026-0011",
      tipoMision: "ATENCION_CUADRILLA",
      tipoUnidad: "CUADRILLA",
      patrullaId: null,
      cuadrillaId: "50000000-0000-4000-8000-000000000001",
      incidenteId: "30000000-0000-4000-8000-000000000001",
      asignadoEn: "2026-11-24T12:00:00.000Z",
    });

    expect(emitGlobalMock).not.toHaveBeenCalled();
    expect(roomsEmitidos).toContain("cuadrilla:50000000-0000-4000-8000-000000000001");
    expect(roomsEmitidos).toContain("encargado");

    notificarTrazabilidadActualizada({
      notificacionId: "80000000-0000-4000-8000-000000000011",
      misionId: "70000000-0000-4000-8000-000000000011",
      incidenteId: "30000000-0000-4000-8000-000000000001",
      patrullaId: null,
      cuadrillaId: "50000000-0000-4000-8000-000000000001",
      tipoUnidad: "CUADRILLA",
      estado: "LEIDA",
      intentosEnvio: 1,
      creadaAt: "2026-11-24T12:00:00.000Z",
      enviadaAt: "2026-11-24T12:00:01.000Z",
      recibidaAt: "2026-11-24T12:00:02.000Z",
      leidaAt: "2026-11-24T12:00:03.000Z",
      actualizadoEn: "2026-11-24T12:00:03.000Z",
    });

    expect(emitSalaMock).toHaveBeenCalledWith(
      "notificacion:trazabilidad_actualizada",
      expect.objectContaining({
        incidenteId: "30000000-0000-4000-8000-000000000001",
        cuadrillaId: "50000000-0000-4000-8000-000000000001",
        tipoUnidad: "CUADRILLA",
        estado: "LEIDA",
      })
    );
  });

  it("usa Redis como fallback en tieneConexionEnSala cuando getSocketServer() es null (Route Handlers aislados)", async () => {
    setSocketServer(null as any);
    const redisMock = {
      sadd: vi.fn().mockResolvedValue(1),
      expire: vi.fn().mockResolvedValue(1),
      srem: vi.fn().mockResolvedValue(1),
      scard: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0),
    };
    setRedisPublisherForTest(redisMock as any);

    try {
      const room = "cuadrilla:50000000-0000-4000-8000-000000000099";
      await registrarSocketEnSala(room, "sock-cuad-1");
      expect(redisMock.sadd).toHaveBeenCalledWith(
        `${REDIS_SOCKET_ROOM_PREFIX}${room}`,
        "sock-cuad-1"
      );

      expect(await tieneConexionEnSala(room)).toBe(true);
      await removerSocketDeSala(room, "sock-cuad-1");
      expect(redisMock.srem).toHaveBeenCalledWith(
        `${REDIS_SOCKET_ROOM_PREFIX}${room}`,
        "sock-cuad-1"
      );
      expect(await tieneConexionEnSala(room)).toBe(false);
    } finally {
      setRedisPublisherForTest(null);
    }
  });

  it("BUG-H68-API-06: notificarIncidenteActualizado y emitirRecursoActualizado no deben hacer broadcast global y deben mantener simetría memoria/Redis", () => {
    const roomsEmitidos: string[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitSalaMock };
      }),
      emit: emitGlobalMock,
    };

    setSocketServer(ioMock);

    notificarIncidenteActualizado({
      id: "30000000-0000-4000-8000-000000000001",
      codigo: "INC-2026-0042",
      nuevoEstado: "EN_ATENCION",
      prioridad: "ALTA",
      actualizadoEn: "2026-11-18T19:00:00.000Z",
    });

    expect(emitGlobalMock).not.toHaveBeenCalled();
    expect(roomsEmitidos).toEqual(["sala:encargados", "encargado", "mapa"]);

    roomsEmitidos.length = 0;

    emitirRecursoActualizado({
      id: "b0000000-0000-4000-8000-000000000010",
      nombre: "Sacos de arena",
      estado: "BAJO_STOCK",
    });

    expect(emitGlobalMock).not.toHaveBeenCalled();
    expect(roomsEmitidos).toEqual(["encargado", "sala:encargados", "supervisor", "mapa"]);

    // Modo Redis Pub/Sub (sin io en memoria)
    setSocketServer(null as any);
    process.env.REDIS_URL = "redis://localhost:6379";

    notificarIncidenteActualizado({
      id: "30000000-0000-4000-8000-000000000001",
      codigo: "INC-2026-0042",
      nuevoEstado: "EN_ATENCION",
      prioridad: "ALTA",
      actualizadoEn: "2026-11-18T19:00:00.000Z",
    });

    const mensajesIncRedis = publishSpy.mock.calls.map((c) => JSON.parse(String(c[1])));
    expect(publishSpy).toHaveBeenCalledWith(REDIS_SOCKET_CHANNEL, expect.any(String));
    expect(mensajesIncRedis).toHaveLength(1);
    expect(mensajesIncRedis[0].room).toEqual(["sala:encargados", "encargado", "mapa"]);

    publishSpy.mockClear();

    emitirRecursoActualizado({
      id: "b0000000-0000-4000-8000-000000000010",
      nombre: "Sacos de arena",
      estado: "BAJO_STOCK",
    });

    const mensajesRecRedis = publishSpy.mock.calls.map((c) => JSON.parse(String(c[1])));
    expect(mensajesRecRedis).toHaveLength(1);
    expect(mensajesRecRedis[0].room).toEqual([
      "encargado",
      "sala:encargados",
      "supervisor",
      "mapa",
    ]);
  });

  it("BUG-H31-API-03: asistencia_social:creada y actualizada NO hacen broadcast global, usan las mismas 5 salas en memoria/Redis y están restringidas", () => {
    expect(esSalaRestringida("asistente_social")).toBe(true);
    expect(esSalaRestringida("centro_mando")).toBe(true);

    const roomsTo: unknown[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((rooms: unknown) => {
        roomsTo.push(rooms);
        return { emit: emitSalaMock };
      }),
      emit: emitGlobalMock,
    };

    setSocketServer(ioMock);

    emitirAsistenciaSocialCreada({ id: "ev-1", estado: "PENDIENTE" });
    emitirAsistenciaSocialActualizada({ id: "ev-1", estado: "ASIGNADO" });

    expect(emitGlobalMock).not.toHaveBeenCalled();
    expect(roomsTo).toEqual([[...SALAS_ASISTENCIA_SOCIAL], [...SALAS_ASISTENCIA_SOCIAL]]);
    expect(emitSalaMock).toHaveBeenCalledTimes(2);

    // Modo Redis Pub/Sub
    setSocketServer(null as any);
    process.env.REDIS_URL = "redis://localhost:6379";
    publishSpy.mockClear();

    emitirAsistenciaSocialCreada({ id: "ev-2", estado: "ASIGNADO" });
    const mensajesCreadaRedis = publishSpy.mock.calls.map((c) => JSON.parse(String(c[1])));
    expect(mensajesCreadaRedis).toHaveLength(1);
    expect(mensajesCreadaRedis[0].room).toEqual([...SALAS_ASISTENCIA_SOCIAL]);

    publishSpy.mockClear();

    emitirAsistenciaSocialActualizada({ id: "ev-2", estado: "ASIGNADO" });
    const mensajesActRedis = publishSpy.mock.calls.map((c) => JSON.parse(String(c[1])));
    expect(mensajesActRedis).toHaveLength(1);
    expect(mensajesActRedis[0].room).toEqual([...SALAS_ASISTENCIA_SOCIAL]);
  });

  it("HU-49: emitirPuntoCritico* y emitirRecursoEliminado deben incluir la sala 'mapa' tanto en memoria como en Redis Pub/Sub", () => {
    const roomsEmitidos: string[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitSalaMock };
      }),
      emit: emitGlobalMock,
    };

    setSocketServer(ioMock);

    emitirPuntoCriticoCreado({ id: "pc-1", codigo: "PC-1", nombre: "Sector 1" });
    emitirPuntoCriticoActualizado({ id: "pc-1", codigo: "PC-1", nombre: "Sector 1" });
    emitirPuntoCriticoEliminado({
      id: "pc-1",
      codigo: "PC-1",
      nombre: "Sector 1",
      eliminadoPorId: "admin-1",
      eliminadoEn: "2026-12-01T15:00:00.000Z",
    });
    emitirRecursoEliminado({
      id: "rec-1",
      nombre: "Motobomba",
      eliminadoPorId: "admin-1",
      eliminadoEn: "2026-12-01T15:00:00.000Z",
    });

    expect(emitGlobalMock).not.toHaveBeenCalled();
    expect(roomsEmitidos.filter((r) => r === "mapa")).toHaveLength(4);

    // Simetría Redis Pub/Sub
    setSocketServer(null as any);
    process.env.REDIS_URL = "redis://localhost:6379";
    publishSpy.mockClear();

    emitirPuntoCriticoActualizado({ id: "pc-2", codigo: "PC-2", nombre: "Sector 2" });
    const mensajesRedis = publishSpy.mock.calls.map((c) => JSON.parse(String(c[1])));
    expect(mensajesRedis).toHaveLength(1);
    expect(mensajesRedis[0].room).toEqual([
      "sala:encargados",
      "encargado",
      "supervisor",
      "administrador",
      "mapa",
    ]);
    expect(mensajesRedis[0].room).toContain("sala:encargados");
  });

  it("BUG-H49-API-03: notificarIncidenteCreado y emitirAvisoVerificado deben emitir incidente:creado hacia sala 'mapa'", () => {
    const roomsEmitidos: string[] = [];
    const emitMock = vi.fn();
    setSocketServer({
      to: vi.fn((room: string | string[]) => {
        if (Array.isArray(room)) roomsEmitidos.push(...room);
        else roomsEmitidos.push(room);
        return { emit: emitMock };
      }),
    } as any);

    const ok = notificarIncidenteCreado({
      id: "inc-new-1",
      codigo: "INC-2026-9999",
      tipoAfectacion: "Inundación",
      direccion: "Av. Picarte 500",
      latitud: -39.82,
      longitud: -73.24,
      estado: "REPORTADO",
      prioridad: "ALTA",
      creadoEn: "2026-12-06T12:00:00.000Z",
    });
    expect(ok).toBe(true);
    expect(roomsEmitidos).toEqual(["sala:encargados", "mapa"]);

    roomsEmitidos.length = 0;
    emitirAvisoVerificado({
      avisoId: "av-1",
      incidenteId: "inc-new-1",
      folio: "FOL-2026-9999",
    });
    expect(roomsEmitidos).toEqual(["call-center", "encargado", "mapa"]);
  });

  it("H78: notificarPatrullaActualizada emite solo a salas autorizadas sin broadcast global y el handler Redis soporta múltiples salas", async () => {
    const roomsDestino: unknown[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();

    setSocketServer({
      to: vi.fn((rooms: unknown) => {
        roomsDestino.push(rooms);
        return { emit: emitSalaMock };
      }),
      emit: emitGlobalMock,
    } as any);

    notificarPatrullaActualizada({
      patrullaId: "pat-h78",
      nombre: "Patrulla Alfa",
      estado: "DISPONIBLE",
      delegacionId: null,
      usuarioLiderId: null,
      misionActivaId: null,
      incidenteId: null,
      actualizadoEn: "2026-12-18T01:00:00.000Z",
    });

    expect(emitGlobalMock).not.toHaveBeenCalled();
    expect(roomsDestino).toHaveLength(1);
    expect(roomsDestino[0]).toEqual(
      expect.arrayContaining([
        "encargado",
        "sala:encargados",
        "supervisor",
        "mapa",
        "patrulla:pat-h78",
      ])
    );
    expect(emitSalaMock).toHaveBeenCalledTimes(1);

    const emitRedisHandler = vi.fn();
    const toRedisHandler = vi.fn(() => ({ emit: emitRedisHandler }));
    const mockIo = { to: toRedisHandler } as any;
    const mensaje = JSON.stringify({
      room: ["sala:encargados", "encargado", "mapa"],
      event: "prevencion:actualizada",
      payload: { id: "prev-h78", estado: "COMPLETADA" },
      originInstanceId: "otra-instancia",
    });

    expect(procesarMensajeRedisSocket(mockIo, mensaje, "instancia-local")).toBe(true);
    expect(toRedisHandler).toHaveBeenCalledWith(["sala:encargados", "encargado", "mapa"]);
    expect(emitRedisHandler).toHaveBeenCalledWith("prevencion:actualizada", {
      id: "prev-h78",
      estado: "COMPLETADA",
    });

    const authAnonima = await verificarAutorizacionSala("sala:encargados", {
      userId: undefined,
      role: undefined,
    } as never);
    expect(authAnonima.ok).toBe(false);
  });
});
