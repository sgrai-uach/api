import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getSistemaInfo } from "@/app/api/sistema/info/route";
import {
  GET as getTiposAfectacion,
  POST as postTipoAfectacion,
} from "@/app/api/sistema/tipos-afectacion/route";
import {
  PATCH as patchTipoAfectacion,
  DELETE as deleteTipoAfectacion,
} from "@/app/api/sistema/tipos-afectacion/[id]/route";
import { generarTokenPrueba } from "@/lib/test-utils/auth";
import {
  PERMISO_EDITAR_CONFIGURACION_SISTEMA,
  PERMISO_LEER_CONFIGURACION_SISTEMA,
} from "@/modules/seguridad/permisos.constants";
import { ConflictError } from "@/modules/seguridad/errors";
import { seguridadRepository } from "@/modules/seguridad/repository";
import { sistemaRepository } from "@/modules/sistema/repository";

describe("Módulo Sistema: Información del Sistema y Tipos de Afectación", () => {
  const usuarioId = "00000000-0000-4000-8000-000000000005";
  const rolId = "20000000-0000-4000-8000-000000000005";
  const tipoId = "40000000-0000-4000-8000-000000000010";

  let token = "";

  beforeEach(async () => {
    vi.restoreAllMocks();
    token = await generarTokenPrueba(usuarioId, {
      rut: "55555555-5",
      email: "soporte@valdivia.cl",
      rolId,
      rolCodigo: "SOPORTE",
      rolNombre: "Soporte",
      cuadranteId: null,
    });
  });

  it("GET /api/sistema/info retorna 403 sin permiso sistema:configuracion:leer", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "55555555-5",
      nombre: "Soporte",
      email: "soporte@valdivia.cl",
      rolId,
      rolNombre: "Soporte",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([]);

    const request = new NextRequest("http://localhost:3000/api/sistema/info", {
      headers: { authorization: `Bearer ${token}` },
    });

    const response = await getSistemaInfo(request);
    expect(response.status).toBe(403);
  });

  it("GET /api/sistema/info retorna 200 con datos de sistema y servicios cuando posee permiso de lectura", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "55555555-5",
      nombre: "Soporte",
      email: "soporte@valdivia.cl",
      rolId,
      rolNombre: "Soporte",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_CONFIGURACION_SISTEMA,
    ]);
    vi.spyOn(sistemaRepository, "obtenerEstadoBaseDatosYResumen").mockResolvedValueOnce({
      baseDatosOk: true,
      motor: "PostgreSQL 16.4",
      totalRoles: 8,
      totalPermisos: 42,
      tiposAfectacionActivos: 11,
      tiposAfectacionTotales: 12,
      cuadrantesActivos: 4,
      cuadrantesTotales: 4,
    });

    const request = new NextRequest("http://localhost:3000/api/sistema/info", {
      headers: { authorization: `Bearer ${token}` },
    });

    const response = await getSistemaInfo(request);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.servicios.baseDatos.estado).toBe("OK");
    expect(body.data.resumen.totalRoles).toBe(8);
  });

  it("GET /api/sistema/tipos-afectacion retorna el listado con permiso de lectura", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "55555555-5",
      nombre: "Soporte",
      email: "soporte@valdivia.cl",
      rolId,
      rolNombre: "Soporte",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_CONFIGURACION_SISTEMA,
    ]);
    vi.spyOn(sistemaRepository, "listarTiposAfectacion").mockResolvedValueOnce([
      {
        id: tipoId,
        nombre: "Marejada",
        descripcion: "Oleaje costero",
        activo: true,
        creadoEn: new Date().toISOString(),
      },
    ]);

    const request = new NextRequest("http://localhost:3000/api/sistema/tipos-afectacion", {
      headers: { authorization: `Bearer ${token}` },
    });

    const response = await getTiposAfectacion(request);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(1);
    expect(body.data[0].nombre).toBe("Marejada");
  });

  it("POST /api/sistema/tipos-afectacion retorna 403 si solo tiene permiso de lectura", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "55555555-5",
      nombre: "Soporte",
      email: "soporte@valdivia.cl",
      rolId,
      rolNombre: "Soporte",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_CONFIGURACION_SISTEMA,
    ]);

    const request = new NextRequest("http://localhost:3000/api/sistema/tipos-afectacion", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ nombre: "Marejada" }),
    });

    const response = await postTipoAfectacion(request);
    expect(response.status).toBe(403);
  });

  it("POST, PATCH y DELETE /api/sistema/tipos-afectacion funcionan con permiso sistema:configuracion:editar", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValue({
      id: usuarioId,
      rut: "55555555-5",
      nombre: "Soporte",
      email: "soporte@valdivia.cl",
      rolId,
      rolNombre: "Soporte",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValue([
      PERMISO_EDITAR_CONFIGURACION_SISTEMA,
    ]);

    vi.spyOn(sistemaRepository, "crearTipoAfectacion").mockResolvedValueOnce({
      id: tipoId,
      nombre: "Marejada",
      descripcion: "Oleaje",
      activo: true,
      creadoEn: new Date().toISOString(),
    });

    const postReq = new NextRequest("http://localhost:3000/api/sistema/tipos-afectacion", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ nombre: "Marejada", descripcion: "Oleaje" }),
    });
    const postRes = await postTipoAfectacion(postReq);
    expect(postRes.status).toBe(201);

    vi.spyOn(sistemaRepository, "actualizarTipoAfectacion").mockResolvedValueOnce({
      id: tipoId,
      nombre: "Marejada",
      descripcion: "Oleaje",
      activo: false,
      creadoEn: new Date().toISOString(),
    });

    const patchReq = new NextRequest(
      `http://localhost:3000/api/sistema/tipos-afectacion/${tipoId}`,
      {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ activo: false }),
      }
    );
    const patchRes = await patchTipoAfectacion(patchReq, {
      params: Promise.resolve({ id: tipoId }),
    });
    expect(patchRes.status).toBe(200);

    vi.spyOn(sistemaRepository, "eliminarTipoAfectacion").mockRejectedValueOnce(
      new ConflictError("Tipo de afectación en uso por incidentes.")
    );
    const delReq = new NextRequest(
      `http://localhost:3000/api/sistema/tipos-afectacion/${tipoId}`,
      {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      }
    );
    const delRes = await deleteTipoAfectacion(delReq, {
      params: Promise.resolve({ id: tipoId }),
    });
    expect(delRes.status).toBe(409);
  });
});
