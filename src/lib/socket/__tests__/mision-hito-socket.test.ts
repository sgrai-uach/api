/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockPublish, mockOn } = vi.hoisted(() => ({
  mockPublish: vi.fn(),
  mockOn: vi.fn(),
}));

vi.mock("ioredis", () => {
  return {
    default: vi.fn(function RedisMock() {
      return {
        publish: mockPublish,
        on: mockOn,
      };
    }),
  };
});

import { notificarHitoMisionRegistrado, setSocketServer } from "@/lib/socket";

describe("notificarHitoMisionRegistrado (HU-42)", () => {
  const payloadBase = {
    misionId: "60000000-0000-4000-8000-000000000001",
    codigoMision: "MIS-2026-0042",
    hito: "LLEGADA_TERRENO",
    descripcion: "Llegada a terreno reportada por la brigada operativa.",
    latitud: -39.81422,
    longitud: -73.24591,
    registradoPor: {
      id: "00000000-0000-4000-8000-000000000005",
      nombre: "Pedro Delegado",
    },
    registradoEn: "2026-11-22T23:00:00.000Z",
    nuevoEstadoMision: "EN_CURSO",
  };

  const salasEsperadas = [
    "encargado",
    "sala:encargados",
    "supervisor",
    `mision:${payloadBase.misionId}`,
  ];

  const originalRedisUrl = process.env.REDIS_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.REDIS_URL = "redis://localhost:6379";
  });

  afterEach(() => {
    setSocketServer(null as any);
    if (originalRedisUrl === undefined) {
      delete process.env.REDIS_URL;
    } else {
      process.env.REDIS_URL = originalRedisUrl;
    }
  });

  it("debe emitir simétricamente en las 4 salas autorizadas con ioInstance, sin broadcast global", () => {
    const emit = vi.fn();
    const to = vi.fn(() => ({ emit }));
    const emitGlobal = vi.fn();
    setSocketServer({ to, emit: emitGlobal } as any);

    notificarHitoMisionRegistrado(payloadBase);

    expect(to).toHaveBeenCalledTimes(salasEsperadas.length);
    for (const sala of salasEsperadas) {
      expect(to).toHaveBeenCalledWith(sala);
    }
    expect(emit).toHaveBeenCalledTimes(salasEsperadas.length);
    expect(emit).toHaveBeenCalledWith("mision:hito_registrado", payloadBase);
    expect(emitGlobal).not.toHaveBeenCalled();
  });

  it("debe publicar simétricamente en las 4 salas por Redis Pub/Sub cuando ioInstance no está inicializado", () => {
    mockPublish.mockResolvedValue(1);
    setSocketServer(null as any);

    notificarHitoMisionRegistrado(payloadBase);

    expect(mockPublish).toHaveBeenCalledTimes(salasEsperadas.length);
    for (const sala of salasEsperadas) {
      expect(mockPublish).toHaveBeenCalledWith(
        "sgrai:socket-events",
        JSON.stringify({
          room: sala,
          event: "mision:hito_registrado",
          payload: payloadBase,
        })
      );
    }
  });

  it("no debe propagar errores si Redis publish falla (resiliencia)", () => {
    mockPublish.mockRejectedValue(new Error("Redis unreachable"));
    setSocketServer(null as any);

    expect(() => notificarHitoMisionRegistrado(payloadBase)).not.toThrow();
    expect(mockPublish).toHaveBeenCalledTimes(salasEsperadas.length);
  });
});

