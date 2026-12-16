/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  emitirEventoAtpCreado,
  emitirEventoAtpEliminado,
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
