/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const publishMock = vi.fn().mockResolvedValue(1);

vi.mock("ioredis", () => ({
  default: class RedisMock {
    on = vi.fn();
    publish = publishMock;
  },
}));

import {
  setSocketServer,
  notificarMisionActualizada,
  notificarIncidenteActualizado,
  emitirCuadrillaActualizada,
  emitirRecursoActualizado,
  emitirAsistenciaSocialCreada,
  emitirAsistenciaSocialActualizada,
  SALAS_ASISTENCIA_SOCIAL,
  REDIS_SOCKET_CHANNEL,
} from "../index";
import { esSalaRestringida } from "../telemetria.handler";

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
      to: vi.fn((room: string) => {
        roomsEmitidos.push(room);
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
      to: vi.fn((room: string) => {
        roomsEmitidos.push(room);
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

    expect(ioMock.to).toHaveBeenCalledWith("encargado");
    setSocketServer(null as any);
    expect((globalThis as { __sgraiSocketIo?: unknown }).__sgraiSocketIo).toBeNull();
  });

  it("BUG-H68-API-06: notificarIncidenteActualizado y emitirRecursoActualizado no deben hacer broadcast global y deben mantener simetría memoria/Redis", () => {
    const roomsEmitidos: string[] = [];
    const emitSalaMock = vi.fn();
    const emitGlobalMock = vi.fn();

    const ioMock: any = {
      to: vi.fn((room: string) => {
        roomsEmitidos.push(room);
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
    expect(roomsEmitidos).toEqual(["encargado", "supervisor"]);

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

    const roomsIncRedis = publishMock.mock.calls.map(
      (c) => JSON.parse(String(c[1])).room
    );
    expect(publishMock).toHaveBeenCalledWith(REDIS_SOCKET_CHANNEL, expect.any(String));
    expect(roomsIncRedis).toEqual(["sala:encargados", "encargado", "mapa"]);

    publishMock.mockClear();

    emitirRecursoActualizado({
      id: "b0000000-0000-4000-8000-000000000010",
      nombre: "Sacos de arena",
      estado: "BAJO_STOCK",
    });

    const roomsRecRedis = publishMock.mock.calls.map(
      (c) => JSON.parse(String(c[1])).room
    );
    expect(roomsRecRedis).toEqual(["encargado", "supervisor"]);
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
    publishMock.mockClear();

    emitirAsistenciaSocialCreada({ id: "ev-2", estado: "ASIGNADO" });
    const roomsCreadaRedis = publishMock.mock.calls.map(
      (c) => JSON.parse(String(c[1])).room
    );
    expect(roomsCreadaRedis).toEqual([...SALAS_ASISTENCIA_SOCIAL]);

    publishMock.mockClear();

    emitirAsistenciaSocialActualizada({ id: "ev-2", estado: "ASIGNADO" });
    const roomsActRedis = publishMock.mock.calls.map(
      (c) => JSON.parse(String(c[1])).room
    );
    expect(roomsActRedis).toEqual([...SALAS_ASISTENCIA_SOCIAL]);
  });
});
