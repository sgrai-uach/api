import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as postIncidenteManual } from "../manual/route";
import { PATCH as patchPrioridad } from "../[id]/prioridad/route";
import { PATCH as patchTipologia } from "../[id]/tipologia/route";
import { POST as postMision } from "../../misiones/route";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import { ForbiddenError as AuthForbiddenError } from "@/modules/seguridad/auth.errors";
import { ForbiddenError as SeguridadForbiddenError } from "@/modules/seguridad/errors";
import {
  PERMISO_CREAR_INCIDENTE_MANUAL,
  PERMISO_LEER_INCIDENTES,
  PERMISO_LEER_MISION,
  PERMISO_LEER_RECURSO,
  PERMISO_LEER_RECUPERACION,
  PERMISO_LEER_EVENTOS_PREVENCION,
  PERMISO_VERIFICAR_MISION_TERRENO,
} from "@/modules/seguridad/permisos.constants";

/**
 * Conjunto real de permisos otorgados al rol SUPERVISOR tras la migración 063.
 * Ninguno de estos habilita creación manual, edición de prioridad/tipología ni despacho de misiones.
 */
const PERMISOS_SUPERVISOR = new Set<string>([
  PERMISO_LEER_INCIDENTES,
  PERMISO_LEER_RECURSO,
  PERMISO_LEER_MISION,
  PERMISO_LEER_RECUPERACION,
  PERMISO_LEER_EVENTOS_PREVENCION,
]);

describe("H47: Bloqueo de operaciones de escritura/despacho para rol SUPERVISOR (Solo Lectura)", () => {
  const supervisorId = "00000000-0000-4000-8000-000000000010";
  const incidenteId = "a0000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue(supervisorId);
    vi.spyOn(authGuard, "exigirUsuarioId").mockResolvedValue(supervisorId);

    // Evaluar contra el set real de permisos de SUPERVISOR
    vi.spyOn(authService, "verificarPermiso").mockImplementation(async (_uid, permisoRequerido) => {
      if (!PERMISOS_SUPERVISOR.has(permisoRequerido)) {
        throw new AuthForbiddenError(`No cuenta con el permiso requerido: ${permisoRequerido}`);
      }
      return {
        id: supervisorId,
        nombre: "Supervisor Estratégico",
        rol: "Supervisor Estratégico",
      };
    });
  });

  it("debe rechazar POST /api/incidentes/manual con 403 Forbidden (carece de crear_incidente_manual)", async () => {
    const req = new NextRequest("http://localhost:3001/api/incidentes/manual", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: "Bearer token-supervisor",
      },
      body: JSON.stringify({
        tipoAfectacion: "Inundación",
        direccionTexto: "Av. Picarte 1200",
      }),
    });

    const res = await postIncidenteManual(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.message).toContain(PERMISO_CREAR_INCIDENTE_MANUAL);
  });

  it("debe rechazar PATCH /api/incidentes/[id]/prioridad con 403 Forbidden (carece de misiones:terreno:verificar)", async () => {
    const req = new NextRequest(
      `http://localhost:3001/api/incidentes/${incidenteId}/prioridad`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          authorization: "Bearer token-supervisor",
        },
        body: JSON.stringify({ prioridad: "CRITICA" }),
      }
    );

    const res = await patchPrioridad(req, {
      params: Promise.resolve({ id: incidenteId }),
    });

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.message).toContain(PERMISO_VERIFICAR_MISION_TERRENO);
  });

  it("debe rechazar PATCH /api/incidentes/[id]/tipologia con 403 Forbidden (carece de misiones:terreno:verificar)", async () => {
    const req = new NextRequest(
      `http://localhost:3001/api/incidentes/${incidenteId}/tipologia`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          authorization: "Bearer token-supervisor",
        },
        body: JSON.stringify({
          tipoAfectacion: "Deslizamiento",
          justificacion: "Intento de reclasificación desde supervisión",
        }),
      }
    );

    const res = await patchTipologia(req, {
      params: Promise.resolve({ id: incidenteId }),
    });

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.message).toContain(PERMISO_VERIFICAR_MISION_TERRENO);
  });

  it("debe rechazar POST /api/misiones (despacho táctico) con 403 Forbidden (carece de misiones:asignar)", async () => {
    vi.spyOn(authGuard, "verificarAsignarMision").mockRejectedValueOnce(
      new SeguridadForbiddenError("Acceso denegado. Se requiere el permiso 'misiones:asignar'.")
    );

    const req = new NextRequest("http://localhost:3001/api/misiones", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: "Bearer token-supervisor",
      },
      body: JSON.stringify({
        incidenteId,
        cuadrillaId: "d0000000-0000-4000-8000-000000000001",
      }),
    });

    const res = await postMision(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.message).toContain("misiones:asignar");
  });
});
