import { describe, it, expect, vi, afterEach } from "vitest";
import {
  emitirRecuperacionActualizada,
  setSocketServer,
  setRedisPublisherForTesting,
  REDIS_SOCKET_CHANNEL,
} from "../index";

describe("Socket.io - emitirRecuperacionActualizada (BUG-H75-API-07)", () => {
  afterEach(() => {
    setSocketServer(null);
    setRedisPublisherForTesting(null);
    vi.restoreAllMocks();
  });

  it("emite una sola vez a las 3 salas operativas usando getSocketServer()", () => {
    const emitMock = vi.fn();
    const toMock = vi.fn(() => ({ emit: emitMock }));
    setSocketServer({ to: toMock } as never);

    const payload = { id: "rec-1", estado: "COMPLETADA", accion: "CERRADA" };
    emitirRecuperacionActualizada(payload);

    expect(toMock).toHaveBeenCalledTimes(1);
    expect(toMock).toHaveBeenCalledWith(["sala:encargados", "encargado", "mapa"]);
    expect(emitMock).toHaveBeenCalledTimes(1);
    expect(emitMock).toHaveBeenCalledWith("recuperacion:actualizada", payload);
  });

  it("publica un único mensaje en Redis Pub/Sub con room como arreglo de salas cuando no hay io en el proceso", () => {
    const publishMock = vi.fn().mockResolvedValue(1);
    setSocketServer(null);
    setRedisPublisherForTesting({ publish: publishMock } as never);

    const payload = { id: "rec-2", estado: "COMPLETADA", accion: "CERRADA" };
    emitirRecuperacionActualizada(payload);

    expect(publishMock).toHaveBeenCalledTimes(1);
    const [canal, rawMensaje] = publishMock.mock.calls[0];
    expect(canal).toBe(REDIS_SOCKET_CHANNEL);
    expect(JSON.parse(rawMensaje)).toEqual({
      room: ["sala:encargados", "encargado", "mapa"],
      event: "recuperacion:actualizada",
      payload,
    });
  });
});
