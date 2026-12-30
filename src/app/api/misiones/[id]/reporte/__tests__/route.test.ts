import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../route";
import { exigirUsuarioId } from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import * as misionService from "@/modules/misiones/mision.service";
import {
  UnauthorizedError,
  NotFoundError,
  ConflictError,
  BadRequestError,
} from "@/modules/seguridad/errors";

vi.mock("@/modules/seguridad/auth.guard", () => ({
  exigirUsuarioId: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: vi.fn(),
}));

vi.mock("@/modules/misiones/mision.service", () => ({
  enviarReporteVerificacionService: vi.fn(),
}));

describe("POST /api/misiones/[id]/reporte — Autenticación JWT estricta (BUG-H39-API-02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("debe rechazar con 401 si no existe token Bearer JWT aunque se envíe cabecera x-user-id", async () => {
    vi.mocked(exigirUsuarioId).mockRejectedValueOnce(
      new UnauthorizedError("Se requiere un token JWT válido en la cabecera Authorization.")
    );

    const request = new NextRequest(
      "http://localhost:3001/api/misiones/60000000-0000-4000-8000-000000000001/reporte",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-user-id": "00000000-0000-4000-8000-000000000001",
        },
        body: JSON.stringify({
          dictamen: "REQUIERE_CUADRILLA",
          resumen_tecnico: "Resumen técnico de verificación en terreno.",
        }),
      }
    );

    const response = await POST(request, {
      params: Promise.resolve({ id: "60000000-0000-4000-8000-000000000001" }),
    });

    expect(response.status).toBe(401);
    expect(exigirUsuarioId).toHaveBeenCalledTimes(1);
  });

  const misionId = "60000000-0000-4000-8000-000000000001";
  const patrullaUserId = "00000000-0000-4000-8000-000000000004";

  it("debe registrar informe técnico con familias y retornar 201 (H39)", async () => {
    vi.mocked(exigirUsuarioId).mockResolvedValueOnce(patrullaUserId);
    vi.mocked(authService.verificarPermiso).mockResolvedValueOnce({
      id: patrullaUserId,
      nombre: "Patrullero",
      rol: "Patrulla Verificadora",
    });

    vi.mocked(
      misionService.enviarReporteVerificacionService
    ).mockResolvedValueOnce({
      message:
        "Informe técnico de verificación registrado y misión cerrada exitosamente.",
      data: {
        reporteTerreno: {
          id: "e0000000-0000-4000-8000-000000000010",
          misionId,
          tipoReporte: "VERIFICACION_CIERRE",
          dictamen: "REQUIERE_CUADRILLA",
          motivoNoAbordable: null,
          requiereAsistenciaSocial: true,
          versionReporte: 2,
          esRectificacion: false,
          etiquetaReporte:
            "Informe Técnico de Verificación (Cierre — Requiere Cuadrilla)",
          evaluador: {
            id: patrullaUserId,
            nombre: "Patrullero",
            email: "patrulla@valdivia.cl",
            rut: null,
          },
          resumenTecnico:
            "Se constata colapso de colector de aguas lluvias en pasaje interior.",
          accionesRealizadas: null,
          requiereApoyoAdicional: true,
          danosEstimados: "Anegamiento de patio y primer piso.",
          observaciones: null,
          personasAfectadas: 4,
          estadoTerreno: "CRITICO",
          adjuntos: [],
          creadoEn: "2026-11-16T00:30:00.000Z",
          actualizadoEn: "2026-11-16T00:30:00.000Z",
        },
        mision: {
          id: misionId,
          codigo: "MIS-2026-0001",
          titulo: "Verificación de Incidente",
          tipoMision: "VERIFICACION",
          estado: "COMPLETADA",
          prioridad: "ALTA",
          incidenteId: "a0000000-0000-4000-8000-000000000001",
          patrullaId: "f1000000-0000-4000-8000-000000000001",
          fechaInicio: "2026-11-15T23:50:00.000Z",
          fechaCierre: "2026-11-16T00:30:00.000Z",
          actualizadoEn: "2026-11-16T00:30:00.000Z",
        },
        patrulla: {
          id: "f1000000-0000-4000-8000-000000000001",
          nombre: "Patrulla Costa-1",
          estado: "DISPONIBLE",
        },
        incidente: {
          id: "a0000000-0000-4000-8000-000000000001",
          codigo: "INC-2026-0001",
          estado: "VERIFICANDO",
          prioridad: "ALTA",
          requiereAsistenciaSocial: true,
          fechaCierre: null,
          motivoNoAbordable: null,
        },
        hito: {
          id: "70000000-0000-4000-8000-000000000010",
          misionId,
          hito: "VERIFICACION_COMPLETADA",
          descripcion: "Informe técnico enviado y misión cerrada.",
          registradoPorId: patrullaUserId,
          latitud: null,
          longitud: null,
          metadatos: { dictamen: "REQUIERE_CUADRILLA" },
          creadoEn: "2026-11-16T00:30:00.000Z",
        },
      },
    });

    const req = new NextRequest(
      `http://localhost:3000/api/misiones/${misionId}/reporte`,
      {
        method: "POST",
        headers: {
          authorization: "Bearer token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          dictamen: "REQUIERE_CUADRILLA",
          resumen_tecnico:
            "Se constata colapso de colector de aguas lluvias en pasaje interior.",
          estado_terreno: "CRITICO",
          personas_afectadas: 4,
          danos_estimados: "Anegamiento de patio y primer piso.",
          requiere_asistencia_social: true,
          familias: [
            {
              referencia: "Casa 1",
              nucleoFamiliarTotal: 4,
              cantidadNinos: 1,
              contactoNombre: "María González",
              contactoTelefono: "+56912345678",
            },
          ],
        }),
      }
    );

    const res = await POST(req, { params: Promise.resolve({ id: misionId }) });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data.mision.estado).toBe("COMPLETADA");
    expect(json.data.patrulla.estado).toBe("DISPONIBLE");
    expect(json.data.incidente.requiereAsistenciaSocial).toBe(true);
    expect(json.data.hito.hito).toBe("VERIFICACION_COMPLETADA");
  });

  it("debe propagar errores 404, 409 y 400 desde el servicio", async () => {
    vi.mocked(exigirUsuarioId).mockResolvedValue(patrullaUserId);
    vi.mocked(authService.verificarPermiso).mockResolvedValue({
      id: patrullaUserId,
      nombre: "Patrullero",
      rol: "Patrulla Verificadora",
    });

    const bodyValido = JSON.stringify({
      dictamen: "REQUIERE_CUADRILLA",
      resumenTecnico: "Resumen técnico válido para pruebas de errores.",
    });

    vi.mocked(
      misionService.enviarReporteVerificacionService
    ).mockRejectedValueOnce(new NotFoundError("Misión no encontrada."));
    const res404 = await POST(
      new NextRequest(`http://localhost:3000/api/misiones/${misionId}/reporte`, {
        method: "POST",
        body: bodyValido,
      }),
      { params: Promise.resolve({ id: misionId }) }
    );
    expect(res404.status).toBe(404);

    vi.mocked(
      misionService.enviarReporteVerificacionService
    ).mockRejectedValueOnce(new ConflictError("La misión ya fue completada."));
    const res409 = await POST(
      new NextRequest(`http://localhost:3000/api/misiones/${misionId}/reporte`, {
        method: "POST",
        body: bodyValido,
      }),
      { params: Promise.resolve({ id: misionId }) }
    );
    expect(res409.status).toBe(409);

    vi.mocked(
      misionService.enviarReporteVerificacionService
    ).mockRejectedValueOnce(new BadRequestError("Motivo inválido."));
    const res400 = await POST(
      new NextRequest(`http://localhost:3000/api/misiones/${misionId}/reporte`, {
        method: "POST",
        body: bodyValido,
      }),
      { params: Promise.resolve({ id: misionId }) }
    );
    expect(res400.status).toBe(400);
  });
});
