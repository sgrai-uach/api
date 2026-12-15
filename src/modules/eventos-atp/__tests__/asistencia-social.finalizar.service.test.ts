/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { finalizarCasoSocialService } from "../asistencia-social.service";
import * as authService from "@/modules/seguridad/auth.service";
import * as repository from "../asistencia-social.repository";
import * as socket from "@/lib/socket";
import { ConflictError, ForbiddenError } from "@/modules/seguridad/errors";
import { PERMISO_GESTIONAR_FIBE } from "@/modules/seguridad/permisos.constants";
import type { FilaEventoAsistenciaSocialConRelaciones } from "../asistencia-social.repository";

vi.mock("@/modules/seguridad/auth.service");
vi.mock("../asistencia-social.repository");
vi.mock("@/lib/socket", () => ({
  emitirAsistenciaSocialCreada: vi.fn(),
  emitirAsistenciaSocialActualizada: vi.fn(),
}));

describe("asistencia-social.service - Cierre de caso social (H72)", () => {
  const usuarioAsistenteId = "00000000-0000-4000-8000-000000000006";
  const casoId = "70000000-0000-4000-8000-000000000001";

  const filaFinalizada: FilaEventoAsistenciaSocialConRelaciones = {
    id: casoId,
    codigo: "AS-2026-0001",
    descripcion: "Familia con vivienda anegada requiere seguimiento social.",
    tipo_afectacion: "VIVIENDA_ANEGADA",
    personas_afectadas: 4,
    familias_afectadas: 1,
    direccion_texto: "Calle Los Alerces 1420, Sector Collico",
    latitud: -39.8234,
    longitud: -73.2189,
    prioridad: "ALTA",
    estado: "FINALIZADO",
    fecha_cierre: new Date("2026-11-20T15:30:00.000Z"),
    observaciones_cierre: "Se entrega kit de emergencia y se deriva a DIDECO.",
    contacto_nombre: "María González",
    contacto_telefono: "+56912345678",
    contacto_rut: "12.345.678-9",
    delegacion_id: "30000000-0000-4000-8000-000000000001",
    delegacion_nombre: "Delegación Municipal Costa",
    incidente_id: null,
    evento_atp_id: null,
    asistente_social_id: usuarioAsistenteId,
    asistente_social_nombre: "Asistente Social",
    creado_por_id: "00000000-0000-4000-8000-000000000003",
    creado_por_nombre: "Encargado de Operaciones",
    asignado_por_id: null,
    asignado_por_nombre: null,
    asignado_en: null,
    actualizado_por_id: null,
    creado_en: new Date("2026-11-01T10:00:00.000Z"),
    actualizado_en: new Date("2026-11-20T15:30:00.000Z"),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.verificarPermiso).mockResolvedValue({
      id: usuarioAsistenteId,
      nombre: "Asistente Social",
      rol: "Asistente Social",
    });
  });

  it("debe exigir el permiso asistencia_social:fibe:gestionar", async () => {
    vi.mocked(repository.finalizarCasoSocialRepo).mockResolvedValueOnce(filaFinalizada);

    await finalizarCasoSocialService(
      casoId,
      { estado: "FINALIZADO" },
      usuarioAsistenteId
    );

    expect(authService.verificarPermiso).toHaveBeenCalledWith(
      usuarioAsistenteId,
      PERMISO_GESTIONAR_FIBE
    );
  });

  it("debe propagar ForbiddenError cuando el usuario no tiene el permiso", async () => {
    vi.mocked(authService.verificarPermiso).mockRejectedValueOnce(
      new ForbiddenError("No cuenta con el permiso requerido")
    );

    await expect(
      finalizarCasoSocialService(casoId, { estado: "FINALIZADO" }, "otro-usuario")
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(repository.finalizarCasoSocialRepo).not.toHaveBeenCalled();
  });

  it("debe persistir el resumen de dictamen y emitir asistencia_social:actualizada", async () => {
    vi.mocked(repository.finalizarCasoSocialRepo).mockResolvedValueOnce(filaFinalizada);

    const resultado = await finalizarCasoSocialService(
      casoId,
      {
        estado: "FINALIZADO",
        observacionesCierre: "  Se entrega kit de emergencia y se deriva a DIDECO.  ",
      },
      usuarioAsistenteId
    );

    expect(repository.finalizarCasoSocialRepo).toHaveBeenCalledWith(
      casoId,
      "Se entrega kit de emergencia y se deriva a DIDECO."
    );
    expect(resultado.estado).toBe("FINALIZADO");
    expect(resultado.fechaCierre).toBe("2026-11-20T15:30:00.000Z");
    expect(resultado.observacionesCierre).toBe(
      "Se entrega kit de emergencia y se deriva a DIDECO."
    );
    expect(socket.emitirAsistenciaSocialActualizada).toHaveBeenCalledWith(resultado);
  });

  it("debe normalizar un resumen vacío a null", async () => {
    vi.mocked(repository.finalizarCasoSocialRepo).mockResolvedValueOnce({
      ...filaFinalizada,
      observaciones_cierre: null,
    });

    await finalizarCasoSocialService(
      casoId,
      { estado: "FINALIZADO", observacionesCierre: "   " },
      usuarioAsistenteId
    );

    expect(repository.finalizarCasoSocialRepo).toHaveBeenCalledWith(casoId, null);
  });

  it("debe propagar el conflicto de estado devuelto por el repositorio", async () => {
    vi.mocked(repository.finalizarCasoSocialRepo).mockRejectedValueOnce(
      new ConflictError(
        "El caso social no puede finalizarse.",
        "ESTADO_NO_FINALIZABLE",
        { estadoActual: "PENDIENTE" }
      )
    );

    await expect(
      finalizarCasoSocialService(casoId, { estado: "FINALIZADO" }, usuarioAsistenteId)
    ).rejects.toBeInstanceOf(ConflictError);

    expect(socket.emitirAsistenciaSocialActualizada).not.toHaveBeenCalled();
  });
});
