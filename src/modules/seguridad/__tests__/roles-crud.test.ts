import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as postRolHandler } from "@/app/api/seguridad/roles/route";
import {
  DELETE as deleteRolHandler,
  PATCH as patchRolHandler,
} from "@/app/api/seguridad/roles/[id]/route";
import { generarTokenPrueba } from "@/lib/test-utils/auth";
import {
  PERMISO_CREAR_ROLES,
  PERMISO_ELIMINAR_ROLES,
  PERMISO_GESTIONAR_ROLES,
} from "@/modules/seguridad/permisos.constants";
import { ConflictError, ForbiddenError, NotFoundError } from "@/modules/seguridad/errors";
import { seguridadRepository } from "@/modules/seguridad/repository";

describe("CRUD de Roles (POST /api/seguridad/roles y DELETE /api/seguridad/roles/[id])", () => {
  const adminId = "00000000-0000-4000-8000-000000000001";
  const operadorId = "00000000-0000-4000-8000-000000000002";
  const rolOperadorId = "20000000-0000-4000-8000-000000000002";
  const nuevoRolId = "20000000-0000-4000-8000-000000000099";
  const permisoId = "10000000-0000-4000-8000-000000000001";

  let adminToken = "";
  let operadorToken = "";

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockImplementation(
      async (rolId) =>
        rolId === "20000000-0000-4000-8000-000000000001"
          ? [PERMISO_CREAR_ROLES, PERMISO_ELIMINAR_ROLES, PERMISO_GESTIONAR_ROLES]
          : []
    );
    adminToken = await generarTokenPrueba(adminId, {
      rut: "11111111-1",
      email: "admin@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000001",
      rolCodigo: "ADMIN",
      rolNombre: "Administrador",
      cuadranteId: null,
    });
    operadorToken = await generarTokenPrueba(operadorId, {
      rut: "22222222-2",
      email: "operador@valdivia.cl",
      rolId: rolOperadorId,
      rolCodigo: "OPERADOR",
      rolNombre: "Operador",
      cuadranteId: null,
    });
  });

  it("POST /api/seguridad/roles debe retornar 403 si el usuario no tiene permiso seguridad:roles:crear", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: operadorId,
      rut: "22222222-2",
      nombre: "Operador",
      email: "operador@valdivia.cl",
      rolId: rolOperadorId,
      rolNombre: "Operador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([]);

    const request = new NextRequest("http://localhost:3000/api/seguridad/roles", {
      method: "POST",
      headers: {
        authorization: `Bearer ${operadorToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ nombre: "Rol Prueba" }),
    });

    const response = await postRolHandler(request);
    expect(response.status).toBe(403);
  });

  it("POST /api/seguridad/roles debe permitir crear rol si posee el permiso seguridad:roles:crear", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: operadorId,
      rut: "22222222-2",
      nombre: "Operador",
      email: "operador@valdivia.cl",
      rolId: rolOperadorId,
      rolNombre: "Operador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol")
      .mockResolvedValueOnce([PERMISO_CREAR_ROLES])
      .mockResolvedValueOnce([PERMISO_CREAR_ROLES]);

    const crearSpy = vi.spyOn(seguridadRepository, "crearRol").mockResolvedValueOnce(nuevoRolId);
    vi.spyOn(seguridadRepository, "obtenerRolPorId").mockResolvedValueOnce({
      id: nuevoRolId,
      nombre: "Coordinador Logístico",
      descripcion: "Gestiona bodega",
      activo: true,
      esSistema: false,
      esGlobal: false,
      cantidadPermisos: 1,
      permisos: [
        {
          id: permisoId,
          codigo: "recursos:crear",
          nombre: "Crear Recursos",
          descripcion: null,
          modulo: "Recursos y Personal",
          asignadoEn: new Date().toISOString(),
          asignadoPorId: operadorId,
        },
      ],
      creadoEn: new Date().toISOString(),
      actualizadoEn: new Date().toISOString(),
    });

    const request = new NextRequest("http://localhost:3000/api/seguridad/roles", {
      method: "POST",
      headers: {
        authorization: `Bearer ${operadorToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        nombre: "Coordinador Logístico",
        descripcion: "Gestiona bodega",
        permisoIds: [permisoId],
      }),
    });

    const response = await postRolHandler(request);
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.data.id).toBe(nuevoRolId);
    expect(crearSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: "COORDINADOR_LOGISTICO",
        nombre: "Coordinador Logístico",
        permisoIds: [permisoId],
      })
    );
  });

  it("POST /api/seguridad/roles debe retornar 409 si el rol ya existe", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: adminId,
      rut: "11111111-1",
      nombre: "Admin",
      email: "admin@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000001",
      rolNombre: "Administrador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "crearRol").mockRejectedValueOnce(
      new ConflictError("Ya existe un rol con el nombre 'Supervisor'.")
    );

    const request = new NextRequest("http://localhost:3000/api/seguridad/roles", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ nombre: "Supervisor" }),
    });

    const response = await postRolHandler(request);
    expect(response.status).toBe(409);
  });

  it("DELETE /api/seguridad/roles/[id] debe retornar 403 si no tiene permiso seguridad:roles:eliminar", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: operadorId,
      rut: "22222222-2",
      nombre: "Operador",
      email: "operador@valdivia.cl",
      rolId: rolOperadorId,
      rolNombre: "Operador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([]);

    const request = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${operadorToken}` },
    });

    const response = await deleteRolHandler(request, {
      params: Promise.resolve({ id: nuevoRolId }),
    });
    expect(response.status).toBe(403);
  });

  it("DELETE /api/seguridad/roles/[id] debe retornar 403 al intentar eliminar el rol Administrador", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: adminId,
      rut: "11111111-1",
      nombre: "Admin",
      email: "admin@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000001",
      rolNombre: "Administrador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "eliminarRol").mockRejectedValueOnce(
      new ForbiddenError("No se puede eliminar el perfil de Administrador del sistema.")
    );

    const request = new NextRequest(
      "http://localhost:3000/api/seguridad/roles/20000000-0000-4000-8000-000000000001",
      {
        method: "DELETE",
        headers: { authorization: `Bearer ${adminToken}` },
      }
    );

    const response = await deleteRolHandler(request, {
      params: Promise.resolve({ id: "20000000-0000-4000-8000-000000000001" }),
    });
    expect(response.status).toBe(403);
  });

  it("DELETE /api/seguridad/roles/[id] debe eliminar un rol (aunque sea es_sistema si no es Administrador) con permiso", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: operadorId,
      rut: "22222222-2",
      nombre: "Operador",
      email: "operador@valdivia.cl",
      rolId: rolOperadorId,
      rolNombre: "Operador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol")
      .mockResolvedValueOnce([PERMISO_ELIMINAR_ROLES])
      .mockResolvedValueOnce([PERMISO_ELIMINAR_ROLES]);
    vi.spyOn(seguridadRepository, "eliminarRol").mockResolvedValueOnce({
      id: nuevoRolId,
      nombre: "Rol Eliminable",
    });

    const request = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${operadorToken}` },
    });

    const response = await deleteRolHandler(request, {
      params: Promise.resolve({ id: nuevoRolId }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.id).toBe(nuevoRolId);
  });

  it("DELETE /api/seguridad/roles/[id] debe retornar 404 si el rol no existe y 409 si tiene usuarios", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValue({
      id: adminId,
      rut: "11111111-1",
      nombre: "Admin",
      email: "admin@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000001",
      rolNombre: "Administrador",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "eliminarRol")
      .mockRejectedValueOnce(new NotFoundError("Perfil no encontrado"))
      .mockRejectedValueOnce(new ConflictError("Tiene usuarios asignados"));

    const req1 = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const res1 = await deleteRolHandler(req1, { params: Promise.resolve({ id: nuevoRolId }) });
    expect(res1.status).toBe(404);

    const req2 = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const res2 = await deleteRolHandler(req2, { params: Promise.resolve({ id: nuevoRolId }) });
    expect(res2.status).toBe(409);
  });

  it("PATCH /api/seguridad/roles/[id] debe actualizar esGlobal en roles personalizados y retornar 409 si falta cuadranteIdPorDefecto", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValue({
      id: adminId,
      rut: "11111111-1",
      nombre: "Admin",
      email: "admin@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000001",
      rolNombre: "Administrador",
      activo: true,
    });

    vi.spyOn(seguridadRepository, "actualizarAlcanceRol")
      .mockRejectedValueOnce(new ForbiddenError("Rol del sistema"))
      .mockRejectedValueOnce(
        new ConflictError("Usuarios sin cuadrante", "USUARIOS_SIN_CUADRANTE", {
          usuariosSinCuadrante: 3,
        })
      )
      .mockResolvedValueOnce({
        id: nuevoRolId,
        nombre: "Coordinador Logístico",
        usuariosActualizados: 3,
      });

    vi.spyOn(seguridadRepository, "obtenerRolPorId").mockResolvedValueOnce({
      id: nuevoRolId,
      nombre: "Coordinador Logístico",
      descripcion: null,
      activo: true,
      esSistema: false,
      esGlobal: false,
      cantidadPermisos: 0,
      permisos: [],
      creadoEn: new Date().toISOString(),
      actualizadoEn: new Date().toISOString(),
    });

    const reqSistema = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${adminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ esGlobal: false }),
    });
    const resSistema = await patchRolHandler(reqSistema, {
      params: Promise.resolve({ id: nuevoRolId }),
    });
    expect(resSistema.status).toBe(403);

    const reqSinCuadrante = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${adminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ esGlobal: false }),
    });
    const resSinCuadrante = await patchRolHandler(reqSinCuadrante, {
      params: Promise.resolve({ id: nuevoRolId }),
    });
    expect(resSinCuadrante.status).toBe(409);
    const json409 = await resSinCuadrante.json();
    expect(json409.usuariosSinCuadrante).toBe(3);

    const reqOk = new NextRequest(`http://localhost:3000/api/seguridad/roles/${nuevoRolId}`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${adminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        esGlobal: false,
        cuadranteIdPorDefecto: "30000000-0000-4000-8000-000000000001",
      }),
    });
    const resOk = await patchRolHandler(reqOk, {
      params: Promise.resolve({ id: nuevoRolId }),
    });
    expect(resOk.status).toBe(200);
    const jsonOk = await resOk.json();
    expect(jsonOk.usuariosActualizados).toBe(3);
    expect(jsonOk.data.esGlobal).toBe(false);
  });
});
