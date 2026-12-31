import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getAuditoria } from "@/app/api/sistema/auditoria/route";
import { GET as getAuditoriaFiltros } from "@/app/api/sistema/auditoria/filtros/route";
import { GET as getAuditoriaExportar } from "@/app/api/sistema/auditoria/exportar/route";
import { inferirMetadatosAuditoria } from "@/lib/logging/security-logger";
import { generarTokenPrueba } from "@/lib/test-utils/auth";
import {
  PERMISO_LEER_AUDITORIA_SISTEMA,
  PERMISO_LEER_CONFIGURACION_SISTEMA,
  PERMISO_LEER_ROLES,
} from "@/modules/seguridad/permisos.constants";
import { seguridadRepository } from "@/modules/seguridad/repository";
import { SeguridadService } from "@/modules/seguridad/service";
import { auditoriaRepository } from "@/modules/sistema/auditoria.repository";

describe("Módulo Sistema: Auditoría del Sistema", () => {
  const usuarioId = "00000000-0000-4000-8000-000000000015";
  const rolId = "20000000-0000-4000-8000-000000000015";
  let token = "";

  beforeEach(async () => {
    vi.restoreAllMocks();
    token = await generarTokenPrueba(usuarioId, {
      rut: "77777777-7",
      email: "auditor@valdivia.cl",
      rolId,
      rolCodigo: "AUDITOR",
      rolNombre: "Auditor",
      cuadranteId: null,
    });
  });

  it("GET /api/sistema/auditoria retorna 401 sin token", async () => {
    const req = new NextRequest("http://localhost:3000/api/sistema/auditoria");
    const res = await getAuditoria(req);
    expect(res.status).toBe(401);
  });

  it("GET /api/sistema/auditoria retorna 403 si solo posee sistema:configuracion:leer sin sistema:auditoria:leer", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "77777777-7",
      nombre: "Configurador",
      email: "auditor@valdivia.cl",
      rolId,
      rolNombre: "Auditor",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_CONFIGURACION_SISTEMA,
    ]);

    const req = new NextRequest("http://localhost:3000/api/sistema/auditoria", {
      headers: { authorization: `Bearer ${token}` },
    });
    const res = await getAuditoria(req);
    expect(res.status).toBe(403);
  });

  it("GET /api/sistema/auditoria valida fechas y rangos (>366 días o invertidas) con 400", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValue({
      id: usuarioId,
      rut: "77777777-7",
      nombre: "Auditor",
      email: "auditor@valdivia.cl",
      rolId,
      rolNombre: "Auditor",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValue([
      PERMISO_LEER_AUDITORIA_SISTEMA,
    ]);

    const reqInvertida = new NextRequest(
      "http://localhost:3000/api/sistema/auditoria?fechaDesde=2026-12-20&fechaHasta=2026-12-01",
      { headers: { authorization: `Bearer ${token}` } }
    );
    expect((await getAuditoria(reqInvertida)).status).toBe(400);

    const reqExcedida = new NextRequest(
      "http://localhost:3000/api/sistema/auditoria?fechaDesde=2025-01-01&fechaHasta=2026-12-31",
      { headers: { authorization: `Bearer ${token}` } }
    );
    expect((await getAuditoria(reqExcedida)).status).toBe(400);
  });

  it("GET /api/sistema/auditoria retorna listado paginado y KPIs con sistema:auditoria:leer", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "77777777-7",
      nombre: "Auditor",
      email: "auditor@valdivia.cl",
      rolId,
      rolNombre: "Auditor",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_AUDITORIA_SISTEMA,
    ]);

    const listarSpy = vi.spyOn(auditoriaRepository, "listarEventos").mockResolvedValueOnce({
      items: [
        {
          id: "80000000-0000-4000-8000-000000000001",
          evento: "PERMISOS_ROL_ACTUALIZADOS",
          modulo: "ROLES_PERMISOS",
          accion: "CAMBIAR_PERMISOS",
          severidad: "WARN",
          entidadTipo: "rol",
          entidadId: rolId,
          entidadNombre: "Encargado",
          resumen: "Permisos actualizados para el rol 'Encargado' (+1 agregados, -0 revocados)",
          usuario: {
            id: usuarioId,
            nombre: "Admin DGRD",
            email: "admin@valdivia.cl",
            rolNombre: "Administrador",
          },
          ip: "127.0.0.1",
          userAgent: "Vitest",
          ruta: `/api/seguridad/roles/${rolId}/permisos`,
          metodo: "PUT",
          codigoHttp: 200,
          detalle: {
            permisosAgregados: ["incidentes:derivar_cuadrante"],
            permisosRevocados: [],
          },
          creadoEn: "2026-12-22T01:00:00.000Z",
        },
      ],
      total: 1,
      resumen: {
        totalEventos: 1,
        eventosCriticosOAltos: 0,
        eventosAdvertencia: 1,
        eventosUltimas24h: 1,
      },
    });

    const req = new NextRequest(
      "http://localhost:3000/api/sistema/auditoria?page=1&limit=10&modulo=ROLES_PERMISOS",
      { headers: { authorization: `Bearer ${token}` } }
    );
    const res = await getAuditoria(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.meta.total).toBe(1);
    expect(body.resumen.eventosAdvertencia).toBe(1);
    expect(listarSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        limit: 10,
        modulo: "ROLES_PERMISOS",
      })
    );
  });

  it("GET /api/sistema/auditoria/filtros retorna opciones de filtro", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "77777777-7",
      nombre: "Auditor",
      email: "auditor@valdivia.cl",
      rolId,
      rolNombre: "Auditor",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_AUDITORIA_SISTEMA,
    ]);
    vi.spyOn(auditoriaRepository, "obtenerOpcionesFiltros").mockResolvedValueOnce({
      modulos: [{ valor: "ROLES_PERMISOS", etiqueta: "Roles y Permisos" }],
      acciones: [{ valor: "CAMBIAR_PERMISOS", etiqueta: "Cambio de permisos" }],
      severidades: [{ valor: "WARN", etiqueta: "Advertencia" }],
      eventos: ["PERMISOS_ROL_ACTUALIZADOS"],
      usuarios: [],
    });

    const req = new NextRequest("http://localhost:3000/api/sistema/auditoria/filtros", {
      headers: { authorization: `Bearer ${token}` },
    });
    const res = await getAuditoriaFiltros(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.modulos[0].valor).toBe("ROLES_PERMISOS");
  });

  it("GET /api/sistema/auditoria/exportar protege contra CSV Formula Injection", async () => {
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValueOnce({
      id: usuarioId,
      rut: "77777777-7",
      nombre: "Auditor",
      email: "auditor@valdivia.cl",
      rolId,
      rolNombre: "Auditor",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValueOnce([
      PERMISO_LEER_AUDITORIA_SISTEMA,
    ]);
    vi.spyOn(auditoriaRepository, "listarParaExportacion").mockResolvedValueOnce([
      {
        id: "80000000-0000-4000-8000-000000000002",
        evento: "TIPO_AFECTACION_CREADO",
        modulo: "CONFIGURACION",
        accion: "CREAR",
        severidad: "INFO",
        entidadTipo: "tipo_afectacion",
        entidadId: "40000000-0000-4000-8000-000000000001",
        entidadNombre: "=CMD('calc')",
        resumen: "+malicioso",
        usuario: {
          id: usuarioId,
          nombre: "Admin",
          email: "admin@valdivia.cl",
          rolNombre: "Administrador",
        },
        ip: "127.0.0.1",
        userAgent: "Vitest",
        ruta: "/api/sistema/tipos-afectacion",
        metodo: "POST",
        codigoHttp: 201,
        detalle: null,
        creadoEn: "2026-12-22T01:00:00.000Z",
      },
    ]);

    const req = new NextRequest("http://localhost:3000/api/sistema/auditoria/exportar", {
      headers: { authorization: `Bearer ${token}` },
    });
    const res = await getAuditoriaExportar(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");

    const csvText = await res.text();
    expect(csvText).toContain("'+malicioso");
    expect(csvText).toContain("tipo_afectacion: =CMD('calc')");
  });

  it("inferirMetadatosAuditoria clasifica correctamente eventos administrativos y de seguridad", () => {
    expect(inferirMetadatosAuditoria("LOGIN_EXITOSO")).toMatchObject({
      modulo: "AUTENTICACION",
      accion: "LOGIN",
    });
    expect(inferirMetadatosAuditoria("USUARIO_ROL_CAMBIADO")).toMatchObject({
      modulo: "PERSONAL",
      accion: "ACTUALIZAR",
    });
    expect(inferirMetadatosAuditoria("INFORME_SENAPRED_EXPORTADO")).toMatchObject({
      modulo: "REPORTES",
      accion: "EXPORTAR",
    });
  });

  it("SeguridadService.actualizarPermisosRol calcula diff de permisos agregados y revocados", async () => {
    const repoMock = {
      obtenerRolPorId: vi
        .fn()
        .mockResolvedValueOnce({
          id: rolId,
          nombre: "Encargado",
          descripcion: null,
          activo: true,
          esSistema: false,
          cantidadPermisos: 1,
          permisos: [{ id: "p1", codigo: PERMISO_LEER_ROLES, nombre: "Leer", descripcion: null, modulo: "Seguridad", asignadoEn: null, asignadoPorId: null }],
          creadoEn: "",
          actualizadoEn: "",
        })
        .mockResolvedValueOnce({
          id: rolId,
          nombre: "Encargado",
          descripcion: null,
          activo: true,
          esSistema: false,
          cantidadPermisos: 1,
          permisos: [{ id: "p2", codigo: PERMISO_LEER_AUDITORIA_SISTEMA, nombre: "Auditar", descripcion: null, modulo: "Sistema", asignadoEn: null, asignadoPorId: null }],
          creadoEn: "",
          actualizadoEn: "",
        }),
      actualizarPermisosRol: vi.fn().mockResolvedValueOnce(undefined),
    };

    const service = new SeguridadService(repoMock as never);
    const resultado = await service.actualizarPermisosRol(
      rolId,
      ["p2"],
      {
        id: usuarioId,
        rut: "1-9",
        nombre: "Admin",
        email: "admin@valdivia.cl",
        rolId: "20000000-0000-4000-8000-000000000001",
        rolNombre: "Administrador",
        activo: true,
        permisos: ["seguridad:roles:gestionar"],
      },
      { ip: "127.0.0.1", userAgent: "Vitest" }
    );

    expect(resultado.data.permisos[0].codigo).toBe(PERMISO_LEER_AUDITORIA_SISTEMA);
  });
});
