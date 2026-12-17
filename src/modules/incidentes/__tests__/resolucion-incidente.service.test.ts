import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  ResolucionIncidenteService,
  type ResolverIncidenteRepoFn,
} from "../resolucion-incidente.service";
import * as socketModule from "@/lib/socket";

vi.mock("@/lib/socket", () => ({
  notificarIncidenteActualizado: vi.fn(),
}));

describe("ResolucionIncidenteService (HU-86)", () => {
  const incidenteId = "a1e10000-0000-4000-8000-000000000004";

  const resultadoRepo = {
    id: incidenteId,
    codigo: "INC-EST-0004",
    estado: "RESUELTO" as const,
    prioridad: "ALTA",
    fechaCierre: "2026-12-01T17:25:00.000Z",
    actualizadoEn: "2026-12-01T17:25:00.000Z",
    salasUnidad: [
      "cuadrilla:50000000-0000-4000-8000-000000000001",
      "patrulla:40000000-0000-4000-8000-000000000001",
    ],
  };

  let mockRepo: ResolverIncidenteRepoFn;
  let service: ResolucionIncidenteService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRepo = vi.fn().mockResolvedValue(resultadoRepo);
    service = new ResolucionIncidenteService(mockRepo);
  });

  it("debe resolver el incidente y emitir incidente:actualizado con nuevoEstado RESUELTO", async () => {
    const resultado = await service.resolver(incidenteId);

    expect(mockRepo).toHaveBeenCalledWith(incidenteId);
    expect(socketModule.notificarIncidenteActualizado).toHaveBeenCalledOnce();
    expect(socketModule.notificarIncidenteActualizado).toHaveBeenCalledWith(
      {
        id: incidenteId,
        codigo: "INC-EST-0004",
        nuevoEstado: "RESUELTO",
        prioridad: "ALTA",
        fechaCierre: "2026-12-01T17:25:00.000Z",
        actualizadoEn: "2026-12-01T17:25:00.000Z",
      },
      resultadoRepo.salasUnidad
    );

    expect(resultado).toEqual({
      message: "Incidente declarado RESUELTO exitosamente.",
      data: {
        id: incidenteId,
        codigo: "INC-EST-0004",
        estado: "RESUELTO",
        fechaCierre: "2026-12-01T17:25:00.000Z",
        actualizadoEn: "2026-12-01T17:25:00.000Z",
      },
    });
  });

  it("no debe interrumpir la resolución si falla la emisión WebSocket", async () => {
    vi.mocked(socketModule.notificarIncidenteActualizado).mockImplementationOnce(() => {
      throw new Error("Redis connection dropped");
    });

    const resultado = await service.resolver(incidenteId);

    expect(resultado.data.estado).toBe("RESUELTO");
    expect(resultado.data.fechaCierre).toBe("2026-12-01T17:25:00.000Z");
  });

  it("debe propagar el error de conflicto del repositorio sin emitir WebSocket", async () => {
    const errorConflicto = new Error("Misiones abiertas");
    mockRepo = vi.fn().mockRejectedValue(errorConflicto);
    service = new ResolucionIncidenteService(mockRepo);

    await expect(service.resolver(incidenteId)).rejects.toThrow("Misiones abiertas");
    expect(socketModule.notificarIncidenteActualizado).not.toHaveBeenCalled();
  });
});
