import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  esRolAdministrador,
  evaluarCapacidadesTerreno,
  expandirCierreTransitivoPermisos,
  PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD,
  PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE,
  PERMISO_TERRENO_CUADRILLA_ASIGNABLE,
  PERMISO_TERRENO_CUADRILLA_DELEGABLE,
  PERMISO_GESTIONAR_ROLES,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_MISION,
  PERMISO_LEER_ROLES,
  PERMISO_TERRENO_PATRULLA_ASIGNABLE,
  PERMISO_TERRENO_APP_ACCEDER,
} from "../permisos.constants";
import { POST as loginHandler } from "@/app/api/seguridad/login/route";
import { GET as getRolesHandler } from "@/app/api/seguridad/roles/route";
import { GET as getPermisosHandler } from "@/app/api/seguridad/permisos/route";
import { seguridadService } from "../service";
import { seguridadRepository } from "../repository";
import { generarTokenPrueba } from "@/lib/test-utils/auth";

describe("Regresión RBAC: Permisos de terreno, cierre transitivo y cero hardcodes de rol", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("expandirCierreTransitivoPermisos", () => {
    it("expande subpermisos en múltiples niveles y es idempotente ante ciclos", () => {
      const grafo = new Map<string, string[]>([
        ["p-delegable", ["p-asignable", "p-ejecutar", "p-reportes", "p-telemetria"]],
        ["p-asignable", ["p-acceder", "p-misiones-leer"]],
        ["p-ejecutar", ["p-misiones-leer"]],
        ["p-misiones-leer", ["p-delegable"]], // ciclo intencional para validar protección
      ]);

      const resultado = expandirCierreTransitivoPermisos(["p-delegable"], grafo);

      expect(new Set(resultado)).toEqual(
        new Set([
          "p-delegable",
          "p-asignable",
          "p-ejecutar",
          "p-reportes",
          "p-telemetria",
          "p-acceder",
          "p-misiones-leer",
        ])
      );
      expect(resultado).toHaveLength(7);
    });
  });

  describe("evaluarCapacidadesTerreno", () => {
    it("distingue correctamente entre rol solo terreno, híbrido, solo web y admin", () => {
      const soloTerreno = evaluarCapacidadesTerreno([
        PERMISO_TERRENO_APP_ACCEDER,
        PERMISO_TERRENO_CUADRILLA_ASIGNABLE,
        PERMISO_LEER_MISION,
      ]);
      expect(soloTerreno.puedeAccederTerreno).toBe(true);
      expect(soloTerreno.puedeAccederWeb).toBe(false);
      expect(soloTerreno.soloTerreno).toBe(true);
      expect(soloTerreno.esFichaTerreno).toBe(true);

      const hibrido = evaluarCapacidadesTerreno([
        PERMISO_TERRENO_APP_ACCEDER,
        PERMISO_TERRENO_PATRULLA_ASIGNABLE,
        PERMISO_KANBAN_INCIDENTES,
      ]);
      expect(hibrido.puedeAccederTerreno).toBe(true);
      expect(hibrido.puedeAccederWeb).toBe(true);
      expect(hibrido.soloTerreno).toBe(false);
      expect(hibrido.esFichaTerreno).toBe(true);

      const soloWeb = evaluarCapacidadesTerreno([PERMISO_KANBAN_INCIDENTES]);
      expect(soloWeb.puedeAccederTerreno).toBe(false);
      expect(soloWeb.puedeAccederWeb).toBe(true);
      expect(soloWeb.soloTerreno).toBe(false);
      expect(soloWeb.esFichaTerreno).toBe(false);

      const admin = evaluarCapacidadesTerreno([PERMISO_KANBAN_INCIDENTES]);
      expect(admin.puedeAccederTerreno).toBe(false);
      expect(admin.puedeAccederWeb).toBe(true);
      expect(admin.soloTerreno).toBe(false);
    });
  });

  describe("esRolAdministrador y exclusión de permisos exclusivos de terreno", () => {
    it("reconoce variaciones canónicas del rol administrador", () => {
      expect(esRolAdministrador("ADMIN", "Administrador")).toBe(true);
      expect(esRolAdministrador("ADMINISTRADOR", "Otro")).toBe(true);
      expect(esRolAdministrador("CUSTOM_ROLE", "Administrador")).toBe(true);
      expect(esRolAdministrador("SUPERVISOR_TERRENO", "Supervisor de Terreno")).toBe(false);
    });

    it("mantiene excluidos los permisos exclusivos de terreno/elegibilidad del comodín de ADMIN", () => {
      expect(PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD.has(PERMISO_TERRENO_APP_ACCEDER)).toBe(true);
      expect(PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD.has(PERMISO_TERRENO_PATRULLA_ASIGNABLE)).toBe(true);
      expect(PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD.has(PERMISO_TERRENO_CUADRILLA_ASIGNABLE)).toBe(true);
      expect(PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD.has(PERMISO_TERRENO_CUADRILLA_DELEGABLE)).toBe(true);
      expect(
        PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD.has(PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE)
      ).toBe(true);
      expect(PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD.has(PERMISO_GESTIONAR_ROLES)).toBe(false);
    });
  });

  describe("Login de terreno por permiso (sin roles hardcodeados)", () => {
    it("permite login en X-Auth-Client=terreno a cualquier rol (ej. BRIGADISTA o custom) si puedeAccederTerreno=true", async () => {
      vi.spyOn(seguridadService, "login").mockResolvedValueOnce({
        data: {
          token: "jwt-brigadista",
          tipoToken: "Bearer",
          expiraEn: new Date(Date.now() + 3600_000).toISOString(),
          usuario: {
            id: "00000000-0000-4000-8000-000000000010",
            rut: "12345678-9",
            nombre: "Brigadista Terreno",
            email: "brigadista@valdivia.cl",
            rolId: "20000000-0000-4000-8000-000000000010",
            rolNombre: "Brigadista Custom",
            rolCodigo: "ROL_CUSTOM_TERRENO",
            rolEsGlobal: false,
            cuadranteId: null,
            permisos: [PERMISO_TERRENO_APP_ACCEDER, PERMISO_TERRENO_CUADRILLA_ASIGNABLE, PERMISO_LEER_MISION],
            puedeAccederTerreno: true,
            soloTerreno: true,
            unidadTipo: "CUADRILLA",
          },
        },
      });

      const req = new NextRequest("http://localhost:4001/api/seguridad/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Auth-Client": "terreno",
        },
        body: JSON.stringify({
          identificador: "brigadista@valdivia.cl",
          password: "Valdivia2026!",
        }),
      });

      const res = await loginHandler(req);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.usuario.puedeAccederTerreno).toBe(true);
      expect(body.data.usuario.soloTerreno).toBe(true);
    });

    it("rechaza con 403 en X-Auth-Client=terreno cuando puedeAccederTerreno=false aunque sea rol operativo", async () => {
      vi.spyOn(seguridadService, "login").mockResolvedValueOnce({
        data: {
          token: "jwt-sin-terreno",
          tipoToken: "Bearer",
          expiraEn: new Date(Date.now() + 3600_000).toISOString(),
          usuario: {
            id: "00000000-0000-4000-8000-000000000011",
            rut: "12345678-0",
            nombre: "Operador Web",
            email: "web@valdivia.cl",
            rolId: "20000000-0000-4000-8000-000000000011",
            rolNombre: "Operador Web",
            rolCodigo: "OPERADOR_WEB",
            rolEsGlobal: true,
            cuadranteId: null,
            permisos: [PERMISO_KANBAN_INCIDENTES],
            puedeAccederTerreno: false,
            soloTerreno: false,
          },
        },
      });

      const req = new NextRequest("http://localhost:4001/api/seguridad/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Auth-Client": "terreno",
        },
        body: JSON.stringify({
          identificador: "web@valdivia.cl",
          password: "Valdivia2026!",
        }),
      });

      const res = await loginHandler(req);
      expect(res.status).toBe(403);
    });
  });

  describe("Acceso a /api/seguridad/roles y /api/seguridad/permisos por permiso RBAC", () => {
    it("permite leer roles y permisos a un rol no-admin que posea seguridad:roles:leer", async () => {
      const token = await generarTokenPrueba("00000000-0000-4000-8000-000000000055", {
        rolId: "20000000-0000-4000-8000-000000000055",
        rolNombre: "Auditor Seguridad",
        rolCodigo: "AUDITOR_SEGURIDAD",
      });

      vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValue({
        id: "00000000-0000-4000-8000-000000000055",
        rut: "99999999-9",
        nombre: "Auditor",
        email: "auditor@valdivia.cl",
        rolId: "20000000-0000-4000-8000-000000000055",
        rolNombre: "Auditor Seguridad",
        activo: true,
      });
      vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValue([PERMISO_LEER_ROLES]);
      vi.spyOn(seguridadRepository, "obtenerTodosLosRolesConPermisos").mockResolvedValueOnce([]);
      vi.spyOn(seguridadRepository, "obtenerTodosLosPermisos").mockResolvedValueOnce([]);

      const reqRoles = new NextRequest("http://localhost:3000/api/seguridad/roles", {
        headers: { authorization: `Bearer ${token}` },
      });
      const resRoles = await getRolesHandler(reqRoles);
      expect(resRoles.status).toBe(200);

      const reqPermisos = new NextRequest("http://localhost:3000/api/seguridad/permisos", {
        headers: { authorization: `Bearer ${token}` },
      });
      const resPermisos = await getPermisosHandler(reqPermisos);
      expect(resPermisos.status).toBe(200);
    });
  });
});
