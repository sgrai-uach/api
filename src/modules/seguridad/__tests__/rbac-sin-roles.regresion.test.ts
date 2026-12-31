import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { verificarPermiso } from "../auth.service";
import { ForbiddenError } from "../auth.errors";
import {
  PERMISO_LEER_CONFIGURACION_SISTEMA,
  PERMISO_SOLICITUDES_APOYO_GESTIONAR,
  PERMISO_TERRENO_UNIDADES_SUPERVISAR,
  evaluarCapacidadesTerreno,
  puedeSupervisarTerreno,
} from "../permisos.constants";
import { crearNotificacionesPorPermisoGlobalTx } from "@/modules/notificaciones/notificacion-operativa.repository";
import * as authGuard from "@/modules/seguridad/auth.guard";
import * as authService from "@/modules/seguridad/auth.service";
import { GET as getOpenApiHandler } from "@/app/openapi.json/route";

vi.mock("@/lib/db", () => ({
  db: {
    selectFrom: vi.fn(),
  },
}));

describe("Regresión RBAC puro por permisos (cero hardcodes de rol)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("verificarPermiso rechaza con ForbiddenError incluso a ADMIN si el permiso fue revocado en rol_permiso", async () => {
    const adminActivo = {
      id: "00000000-0000-4000-8000-000000000001",
      nombre: "Administrador General",
      activo: true,
      cuadrante_id: null,
      rol_codigo: "ADMIN",
      rol_nombre: "Administrador",
      rol_id: "20000000-0000-4000-8000-000000000001",
      rol_es_global: true,
    };

    const executeTakeFirstMock = vi.fn().mockResolvedValueOnce(adminActivo);
    const whereUsuario = vi.fn().mockReturnValue({ executeTakeFirst: executeTakeFirstMock });
    const selectUsuario = vi.fn().mockReturnValue({ where: whereUsuario });
    const innerJoinUsuario = vi.fn().mockReturnValue({ select: selectUsuario });

    const executePermisosMock = vi.fn().mockResolvedValueOnce([
      { codigo: "seguridad:roles:leer" },
    ]);
    const wherePermisos = vi.fn().mockReturnValue({ execute: executePermisosMock });
    const selectPermisos = vi.fn().mockReturnValue({ where: wherePermisos });
    const innerJoinPermisos = vi.fn().mockReturnValue({ select: selectPermisos });

    vi.mocked(db.selectFrom)
      .mockReturnValueOnce({ innerJoin: innerJoinUsuario } as unknown as ReturnType<typeof db.selectFrom>)
      .mockReturnValueOnce({ innerJoin: innerJoinPermisos } as unknown as ReturnType<typeof db.selectFrom>);

    await expect(
      verificarPermiso(adminActivo.id, "dashboard:estadisticas:leer")
    ).rejects.toThrow(ForbiddenError);
  });

  it("puedeSupervisarTerreno y evaluarCapacidadesTerreno autorizan por terreno:unidades:supervisar sin requerir rol ADMIN", () => {
    expect(puedeSupervisarTerreno([])).toBe(false);
    expect(puedeSupervisarTerreno(["misiones:leer"])).toBe(false);
    expect(puedeSupervisarTerreno([PERMISO_TERRENO_UNIDADES_SUPERVISAR])).toBe(true);

    const caps = evaluarCapacidadesTerreno([PERMISO_TERRENO_UNIDADES_SUPERVISAR]);
    expect(caps.puedeAccederWeb).toBe(true);
    expect(caps.soloTerreno).toBe(false);
    expect(caps.esFichaTerreno).toBe(false);
  });

  it("crearNotificacionesPorPermisoGlobalTx filtra únicamente por permiso.codigo (innerJoin) sin bypass de rol ADMIN", async () => {
    const innerJoinMock = vi.fn().mockReturnThis();
    const whereMock = vi.fn().mockReturnThis();
    const selectMock = vi.fn().mockReturnThis();
    const distinctMock = vi.fn().mockReturnThis();
    const executeSelectMock = vi.fn().mockResolvedValueOnce([]);

    const trxMock = {
      selectFrom: vi.fn().mockReturnValue({
        innerJoin: innerJoinMock,
        select: selectMock,
        distinct: distinctMock,
        where: whereMock,
        execute: executeSelectMock,
      }),
    };

    const res = await crearNotificacionesPorPermisoGlobalTx(trxMock as never, {
      permisoCodigo: PERMISO_SOLICITUDES_APOYO_GESTIONAR,
      tipo: "SOLICITUD_APOYO_CREADA",
      titulo: "Test",
      mensaje: "Test",
    });

    expect(res).toEqual([]);
    expect(innerJoinMock).toHaveBeenCalledTimes(3);
    expect(whereMock).toHaveBeenCalledWith("permiso.codigo", "=", PERMISO_SOLICITUDES_APOYO_GESTIONAR);
  });

  it("GET /openapi.json en producción valida el permiso sistema:configuracion:leer", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const usuarioId = "00000000-0000-4000-8000-000000000055";
    vi.spyOn(authGuard, "exigirUsuarioId").mockResolvedValueOnce(usuarioId);
    const spyVerificar = vi
      .spyOn(authService, "verificarPermiso")
      .mockRejectedValueOnce(new ForbiddenError("Falta sistema:configuracion:leer"));

    const req = new NextRequest("http://localhost:3000/openapi.json", {
      headers: { authorization: "Bearer token" },
    });
    const res = await getOpenApiHandler(req);

    expect(spyVerificar).toHaveBeenCalledWith(usuarioId, PERMISO_LEER_CONFIGURACION_SISTEMA);
    expect(res.status).toBe(403);
  });
});
