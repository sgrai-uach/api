/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  emitirEventoAtpActualizado,
  emitirEventoAtpCreado,
  emitirEventoAtpEliminado,
  emitirEventoAtpVinculado,
  REDIS_SOCKET_CHANNEL,
  setRedisPublisherForTesting,
  setSocketServer,
} from "@/lib/socket";

const SALAS_ESPERADAS = [
  "sala:encargados",
  "encargado",
  "supervisor",
  "mapa",
  "admin",
  "administrador",
];

describe("emitirEventoAtpCreado (H61)", () => {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  const emitGlobal = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    setSocketServer({ to, emit: emitGlobal } as any);
  });

  afterEach(() => {
    setSocketServer(null as any);
  });

  it("debe emitir el eventoATP creado solo en las salas autorizadas, sin broadcast global", () => {
    const payload = { id: "50000000-0000-4000-8000-000000000001" };

    emitirEventoAtpCreado(payload);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith(SALAS_ESPERADAS);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("evento_atp:creado", payload);
    expect(emitGlobal).not.toHaveBeenCalled();
  });
});

describe("emitirEventoAtpEliminado (H63)", () => {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  const emitGlobal = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    setSocketServer({ to, emit: emitGlobal } as any);
  });

  afterEach(() => {
    setSocketServer(null as any);
  });

  it("emite la baja lógica a las salas administrativas y operativas, sin broadcast global", () => {
    const payload = {
      id: "50000000-0000-4000-8000-000000000001",
      codigo: "ATP-2026-0001",
      nombre: "Sistema Frontal Mayo 2026",
      activo: false as const,
      eliminadoPorId: "00000000-0000-4000-8000-000000000001",
      eliminadoEn: "2026-12-04T15:30:00.000Z",
    };

    emitirEventoAtpEliminado(payload);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith([
      "admin",
      "administrador",
      "encargado",
      "sala:encargados",
      "mapa",
    ]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("evento_atp:eliminado", payload);
    expect(emitGlobal).not.toHaveBeenCalled();
  });
});

describe("emitirEventoAtpVinculado (H60)", () => {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));

  beforeEach(() => {
    vi.clearAllMocks();
    setSocketServer({ to } as any);
  });

  afterEach(() => {
    setSocketServer(null as any);
  });

  it("emite a encargado, sala:encargados, supervisor y mapa", () => {
    const payload = { eventoAtpId: "50000000-0000-4000-8000-000000000001" };

    emitirEventoAtpVinculado(payload);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith([
      "encargado",
      "sala:encargados",
      "supervisor",
      "mapa",
    ]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("evento_atp:vinculado", payload);
  });
});

describe("emitirEventoAtpActualizado (H64)", () => {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  const emitGlobal = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    setSocketServer({ to, emit: emitGlobal } as any);
    setRedisPublisherForTesting(null);
  });

  afterEach(() => {
    setSocketServer(null as any);
    setRedisPublisherForTesting(null);
  });

  it("emite a admin, encargado, supervisor y mapa, sin broadcast global", () => {
    const payload = {
      id: "50000000-0000-4000-8000-000000000001",
      codigo: "ATP-2026-0001",
      estado: "FINALIZADO",
    };

    emitirEventoAtpActualizado(payload);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith([
      "admin",
      "encargado",
      "supervisor",
      "mapa",
    ]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("evento_atp:actualizado", payload);
    expect(emitGlobal).not.toHaveBeenCalled();
  });

  it("usa globalThis.__sgraiSocketIo cuando ioInstance está vacío en el Route Handler", () => {
    const payload = {
      id: "50000000-0000-4000-8000-000000000001",
      estado: "FINALIZADO",
    };
    const emitGlobalFallback = vi.fn();
    const toGlobalFallback = vi.fn(() => ({ emit: emitGlobalFallback }));

    setSocketServer(null);
    (globalThis as any).__sgraiSocketIo = {
      to: toGlobalFallback,
      emit: emitGlobal,
    };

    emitirEventoAtpActualizado(payload);

    expect(toGlobalFallback).toHaveBeenCalledTimes(1);
    expect(toGlobalFallback).toHaveBeenCalledWith([
      "admin",
      "encargado",
      "supervisor",
      "mapa",
    ]);
    expect(emitGlobalFallback).toHaveBeenCalledWith(
      "evento_atp:actualizado",
      payload
    );
    expect(emitGlobal).not.toHaveBeenCalled();
  });

  it("publica en Redis Pub/Sub cuando no hay servidor Socket.io local", () => {
    const publish = vi.fn().mockResolvedValue(1);
    const payload = { id: "50000000-0000-4000-8000-000000000001" };

    setSocketServer(null);
    setRedisPublisherForTesting({ publish } as any);

    emitirEventoAtpActualizado(payload);

    expect(publish).toHaveBeenCalledTimes(1);
    const [canal, mensaje] = publish.mock.calls[0];
    expect(canal).toBe(REDIS_SOCKET_CHANNEL);
    expect(JSON.parse(mensaje)).toEqual({
      room: ["admin", "encargado", "supervisor", "mapa"],
      event: "evento_atp:actualizado",
      payload,
    });
  });
});
