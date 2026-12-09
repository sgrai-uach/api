/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  emitirEventoAtpActualizado,
  emitirEventoAtpCreado,
  emitirEventoAtpVinculado,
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
  });

  afterEach(() => {
    setSocketServer(null as any);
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
});
