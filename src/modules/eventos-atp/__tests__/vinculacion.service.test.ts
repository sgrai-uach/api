import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  vincularEntidadesEventoAtpService,
  desvincularEntidadesEventoAtpService,
} from "../vinculacion.service";
import { seguridadService } from "@/modules/seguridad/service";
import * as repo from "../vinculacion.repository";
import * as socket from "@/lib/socket";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";
import { PERMISO_VINCULAR_EVENTO_ATP } from "@/modules/seguridad/permisos.constants";
import type { FilaEntidadVinculable } from "../vinculacion.repository";

vi.mock("@/modules/seguridad/service", () => ({
  seguridadService: {
    validarAccesoRoles: vi.fn(),
  },
}));

vi.mock("../vinculacion.repository", () => ({
  buscarEventoAtpParaVinculacion: vi.fn(),
  obtenerEntidadesExistentes: vi.fn(),
  actualizarEventoAtpDeEntidades: vi.fn(),
  desvincularEntidadesDelEvento: vi.fn(),
  ejecutarTransaccionVinculacion: vi.fn(),
}));

vi.mock("@/lib/socket", () => ({
  emitirEventoAtpVinculado: vi.fn(),
}));

const usuario = {
  id: "00000000-0000-4000-8000-000000000003",
  rut: "33333333-3",
  nombre: "Encargado Operativo",
  email: "encargado@valdivia.cl",
  rolId: "20000000-0000-4000-8000-000000000003",
  rolNombre: "Encargado",
  activo: true,
};

const eventoAtpId = "50000000-0000-4000-8000-000000000001";
const otroEventoAtpId = "50000000-0000-4000-8000-000000000002";
const incidenteId = "a0000000-0000-4000-8000-000000000001";
const prevencionId = "b0000000-0000-4000-8000-000000000001";

const eventoCreado = {
  id: eventoAtpId,
  codigo: "ATP-2026-0001",
  estado: "ACTIVO",
};

function fila(
  tipo: FilaEntidadVinculable["tipo"],
  id: string,
  eventoAtpIdActual: string | null
): FilaEntidadVinculable {
  return {
    tipo,
    id,
    codigo: `COD-${id.slice(0, 4)}`,
    nombre: `Entidad ${id.slice(0, 4)}`,
    evento_atp_id: eventoAtpIdActual,
  };
}

describe("vinculacion.service - Vinculación de entidades (H60)", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(seguridadService.validarAccesoRoles).mockResolvedValue(
      usuario as never
    );
    vi.mocked(repo.ejecutarTransaccionVinculacion).mockImplementation(
      async (callback) => callback({} as never)
    );
    vi.mocked(repo.buscarEventoAtpParaVinculacion).mockResolvedValue(
      eventoCreado as never
    );
    vi.mocked(repo.actualizarEventoAtpDeEntidades).mockResolvedValue([]);
    vi.mocked(repo.desvincularEntidadesDelEvento).mockResolvedValue([]);
  });

  it("vincula una entidad y emite evento_atp:vinculado", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, null),
    ]);
    vi.mocked(repo.actualizarEventoAtpDeEntidades).mockResolvedValueOnce([
      fila("INCIDENTE", incidenteId, eventoAtpId),
    ]);

    const resultado = await vincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId] } as never,
      usuario.id
    );

    expect(repo.actualizarEventoAtpDeEntidades).toHaveBeenCalledWith(
      expect.anything(),
      eventoAtpId,
      expect.objectContaining({ incidenteIds: [incidenteId] })
    );
    expect(resultado.accion).toBe("VINCULADO");
    expect(resultado.entidades.incidentes).toHaveLength(1);
    expect(resultado.reasignadas).toHaveLength(0);
    expect(socket.emitirEventoAtpVinculado).toHaveBeenCalledWith(resultado);
  });

  it("reporta como reasignadas las entidades que pertenecían a otro Evento ATP", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, otroEventoAtpId),
      fila("EVENTO_PREVENCION", prevencionId, null),
    ]);
    vi.mocked(repo.actualizarEventoAtpDeEntidades).mockResolvedValueOnce([
      fila("INCIDENTE", incidenteId, eventoAtpId),
      fila("EVENTO_PREVENCION", prevencionId, eventoAtpId),
    ]);

    const resultado = await vincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId], eventoPrevencionIds: [prevencionId] } as never,
      usuario.id
    );

    expect(resultado.reasignadas).toHaveLength(1);
    expect(resultado.reasignadas[0].id).toBe(incidenteId);
    expect(resultado.reasignadas[0].eventoAtpIdAnterior).toBe(otroEventoAtpId);
    expect(resultado.entidades.eventosPrevencion).toHaveLength(1);
  });

  it("deduplica identificadores repetidos antes de actualizar", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, null),
    ]);

    await vincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId, incidenteId] } as never,
      usuario.id
    );

    expect(repo.actualizarEventoAtpDeEntidades).toHaveBeenCalledWith(
      expect.anything(),
      eventoAtpId,
      expect.objectContaining({ incidenteIds: [incidenteId] })
    );
  });

  it("lanza NotFoundError si el Evento ATP no existe", async () => {
    vi.mocked(repo.buscarEventoAtpParaVinculacion).mockResolvedValue(undefined);

    await expect(
      vincularEntidadesEventoAtpService(
        eventoAtpId,
        { incidenteIds: [incidenteId] } as never,
        usuario.id
      )
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(repo.actualizarEventoAtpDeEntidades).not.toHaveBeenCalled();
    expect(socket.emitirEventoAtpVinculado).not.toHaveBeenCalled();
  });

  it("lanza ConflictError si el Evento ATP no está ACTIVO", async () => {
    vi.mocked(repo.buscarEventoAtpParaVinculacion).mockResolvedValue({
      ...eventoCreado,
      estado: "FINALIZADO",
    } as never);

    await expect(
      vincularEntidadesEventoAtpService(
        eventoAtpId,
        { incidenteIds: [incidenteId] } as never,
        usuario.id
      )
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("propaga el ForbiddenError del control RBAC", async () => {
    const error = new Error("Acceso denegado");
    vi.mocked(seguridadService.validarAccesoRoles).mockRejectedValue(error);

    await expect(
      vincularEntidadesEventoAtpService(
        eventoAtpId,
        { incidenteIds: [incidenteId] } as never,
        usuario.id
      )
    ).rejects.toBe(error);

    expect(seguridadService.validarAccesoRoles).toHaveBeenCalledWith(
      usuario.id,
      [PERMISO_VINCULAR_EVENTO_ATP],
      expect.stringContaining("eventos_atp:vincular")
    );
  });

  it("no falla si la emisión WebSocket lanza un error después del commit", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, null),
    ]);
    vi.mocked(repo.actualizarEventoAtpDeEntidades).mockResolvedValueOnce([
      fila("INCIDENTE", incidenteId, eventoAtpId),
    ]);
    vi.mocked(socket.emitirEventoAtpVinculado).mockImplementationOnce(() => {
      throw new Error("Redis caído");
    });

    const resultado = await vincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId] } as never,
      usuario.id
    );

    expect(resultado.entidades.incidentes).toHaveLength(1);
  });
});

describe("vinculacion.service - Desvinculación de entidades (H60)", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(seguridadService.validarAccesoRoles).mockResolvedValue(
      usuario as never
    );
    vi.mocked(repo.ejecutarTransaccionVinculacion).mockImplementation(
      async (callback) => callback({} as never)
    );
    vi.mocked(repo.buscarEventoAtpParaVinculacion).mockResolvedValue(
      eventoCreado as never
    );
    vi.mocked(repo.actualizarEventoAtpDeEntidades).mockResolvedValue([]);
    vi.mocked(repo.desvincularEntidadesDelEvento).mockResolvedValue([]);
  });

  it("rechaza con ConflictError vincular un caso social FINALIZADO (archivo de lectura)", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      {
        ...fila("EVENTO_ASISTENCIA_SOCIAL", "d0000000-0000-4000-8000-000000000001", null),
        estado: "FINALIZADO",
      },
    ]);

    await expect(
      vincularEntidadesEventoAtpService(
        eventoAtpId,
        { eventoAsistenciaSocialIds: ["d0000000-0000-4000-8000-000000000001"] } as never,
        usuario.id
      )
    ).rejects.toBeInstanceOf(ConflictError);

    expect(repo.actualizarEventoAtpDeEntidades).not.toHaveBeenCalled();
  });

  it("desvincula solo las entidades del Evento ATP indicado", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, eventoAtpId),
      fila("EVENTO_PREVENCION", prevencionId, otroEventoAtpId),
    ]);
    vi.mocked(repo.desvincularEntidadesDelEvento).mockResolvedValueOnce([
      fila("INCIDENTE", incidenteId, null),
    ]);

    const resultado = await desvincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId], eventoPrevencionIds: [prevencionId] } as never,
      usuario.id
    );

    expect(repo.desvincularEntidadesDelEvento).toHaveBeenCalledWith(
      expect.anything(),
      eventoAtpId,
      expect.objectContaining({
        incidenteIds: [incidenteId],
        eventoPrevencionIds: [prevencionId],
      })
    );
    expect(resultado.accion).toBe("DESVINCULADO");
    expect(resultado.entidades.incidentes).toHaveLength(1);
    expect(resultado.noDesvinculadas).toHaveLength(1);
    expect(resultado.noDesvinculadas[0].id).toBe(prevencionId);
    expect(socket.emitirEventoAtpVinculado).toHaveBeenCalledWith(resultado);
  });

  it("reporta entidades inexistentes en noEncontradas", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([]);

    const resultado = await desvincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId] } as never,
      usuario.id
    );

    expect(resultado.noEncontradas).toEqual([
      { tipo: "INCIDENTE", id: incidenteId },
    ]);
    expect(resultado.entidades.incidentes).toHaveLength(0);
  });

  it("clasifica noEncontradas por tipo sin enmascarar cruces entre tablas", async () => {
    const recuperacionId = "c0000000-0000-4000-8000-000000000001";
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, null),
    ]);

    const resultado = await desvincularEntidadesEventoAtpService(
      eventoAtpId,
      {
        eventoPrevencionIds: [prevencionId],
        recuperacionIds: [recuperacionId],
      } as never,
      usuario.id
    );

    expect(resultado.noEncontradas).toEqual([
      { tipo: "EVENTO_PREVENCION", id: prevencionId },
      { tipo: "RECUPERACION", id: recuperacionId },
    ]);
  });

  it("no emite evento_atp:vinculado cuando no hay filas actualizadas", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([]);
    vi.mocked(repo.desvincularEntidadesDelEvento).mockResolvedValueOnce([]);

    const resultado = await desvincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId] } as never,
      usuario.id
    );

    expect(resultado.entidades.incidentes).toHaveLength(0);
    expect(socket.emitirEventoAtpVinculado).not.toHaveBeenCalled();
  });

  it("permite desvincular de un Evento ATP finalizado", async () => {
    vi.mocked(repo.buscarEventoAtpParaVinculacion).mockResolvedValue({
      ...eventoCreado,
      estado: "FINALIZADO",
    } as never);
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      fila("INCIDENTE", incidenteId, eventoAtpId),
    ]);
    vi.mocked(repo.desvincularEntidadesDelEvento).mockResolvedValueOnce([
      fila("INCIDENTE", incidenteId, null),
    ]);

    const resultado = await desvincularEntidadesEventoAtpService(
      eventoAtpId,
      { incidenteIds: [incidenteId] } as never,
      usuario.id
    );

    expect(resultado.accion).toBe("DESVINCULADO");
  });

  it("rechaza con ConflictError desvincular un caso social DESCARTADO", async () => {
    vi.mocked(repo.obtenerEntidadesExistentes).mockResolvedValue([
      {
        ...fila("EVENTO_ASISTENCIA_SOCIAL", "d0000000-0000-4000-8000-000000000002", eventoAtpId),
        estado: "DESCARTADO",
      },
    ]);

    await expect(
      desvincularEntidadesEventoAtpService(
        eventoAtpId,
        { eventoAsistenciaSocialIds: ["d0000000-0000-4000-8000-000000000002"] } as never,
        usuario.id
      )
    ).rejects.toBeInstanceOf(ConflictError);

    expect(repo.desvincularEntidadesDelEvento).not.toHaveBeenCalled();
  });

  it("lanza NotFoundError si el Evento ATP no existe", async () => {
    vi.mocked(repo.buscarEventoAtpParaVinculacion).mockResolvedValue(undefined);

    await expect(
      desvincularEntidadesEventoAtpService(
        eventoAtpId,
        { incidenteIds: [incidenteId] } as never,
        usuario.id
      )
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
