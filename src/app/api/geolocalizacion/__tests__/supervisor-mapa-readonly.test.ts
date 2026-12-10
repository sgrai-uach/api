import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { setRedisClientForTesting } from "@/lib/redis";
import { generarTokenJwt } from "@/modules/seguridad/jwt";
import { seguridadRepository } from "@/modules/seguridad/repository";
import {
  PERMISO_LEER_EVENTOS_PREVENCION,
  PERMISO_LEER_MISION,
  PERMISO_LEER_RECUPERACION,
  PERMISO_LEER_RECURSO,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";
import * as incidenteMapaRepo from "@/modules/incidentes/incidente-mapa.repository";
import * as puntoCriticoMapaRepo from "@/modules/eventos-atp/punto-critico-mapa.repository";
import * as recursoMapaRepo from "@/modules/recursos-y-personal/recurso-mapa.repository";
import * as delegacionRepo from "@/modules/geolocalizacion/delegacion.repository";
import * as telemetriaRepo from "@/modules/geolocalizacion/telemetria.repository";
import { GET as getIncidentesMapa } from "@/app/api/incidentes/mapa/route";
import { GET as getPuntosCriticosMapa } from "@/app/api/puntos-criticos/mapa/route";
import { GET as getRecursosMapa } from "@/app/api/recursos/mapa/route";
import { GET as getDelegacionesLimites } from "@/app/api/delegaciones/limites/route";
import { GET as getPosicionesMapa } from "@/app/api/geolocalizacion/posiciones/route";
import { POST as postMisiones } from "@/app/api/misiones/route";
import { POST as postAceptarMision } from "@/app/api/misiones/[id]/aceptar/route";
import { POST as postRechazarMision } from "@/app/api/misiones/[id]/rechazar/route";
import { POST as postCerrarMision } from "@/app/api/misiones/[id]/cerrar/route";
import {
  PUT as putPuntoCritico,
  DELETE as deletePuntoCritico,
} from "@/app/api/puntos-criticos/[id]/route";
import {
  PUT as putRecurso,
  DELETE as deleteRecurso,
} from "@/app/api/recursos/[id]/route";
import { POST as postAsignarRecuperacion } from "@/app/api/eventos-atp/recuperacion/[id]/asignar/route";

describe("HU-49: Garantía Backend de Solo Lectura y RBAC para SUPERVISOR", () => {
  const supervisorId = "00000000-0000-4000-8000-000000000010";
  const supervisorRolId = "20000000-0000-4000-8000-000000000010";
  const permisosSupervisor = [
    PERMISO_LEER_RECURSO,
    PERMISO_LEER_MISION,
    PERMISO_LEER_RECUPERACION,
    PERMISO_LEER_EVENTOS_PREVENCION,
    PERMISO_VER_MAPA,
  ];
  const uuidEjemplo = "70000000-0000-4000-8000-000000000001";
  let tokenSupervisor: string;

  beforeEach(async () => {
    vi.restoreAllMocks();
    delete process.env.REDIS_URL;
    setRedisClientForTesting(null);
    tokenSupervisor = (
      await generarTokenJwt({
        sub: supervisorId,
        rut: "44444444-4",
        email: "supervisor@valdivia.cl",
        rolId: supervisorRolId,
        rolCodigo: "SUPERVISOR",
        rolNombre: "Supervisor Estratégico",
        delegacionId: "30000000-0000-4000-8000-000000000001",
      })
    ).token;

    // Simular BD para auth.service.ts (db.selectFrom)
    vi.spyOn(db, "selectFrom").mockImplementation(((tabla: string) => {
      if (tabla === "usuario") {
        return {
          innerJoin: () => ({
            select: () => ({
              where: () => ({
                executeTakeFirst: async () => ({
                  id: supervisorId,
                  nombre: "Supervisor Estratégico",
                  activo: true,
                  rol_nombre: "Supervisor Estratégico",
                  rol_id: supervisorRolId,
                }),
              }),
            }),
          }),
        };
      }
      if (tabla === "rol_permiso") {
        return {
          innerJoin: () => ({
            select: () => ({
              where: () => ({
                execute: async () =>
                  permisosSupervisor.map((codigo) => ({ codigo })),
              }),
            }),
          }),
        };
      }
      throw new Error(`Tabla inesperada en mock RBAC: ${tabla}`);
    }) as never);

    // Simular seguridadRepository para seguridadService (puntos-criticos y recursos)
    vi.spyOn(seguridadRepository, "obtenerUsuarioConRolPorId").mockResolvedValue({
      id: supervisorId,
      rut: "44444444-4",
      nombre: "Supervisor Estratégico",
      email: "supervisor@valdivia.cl",
      rolId: supervisorRolId,
      rolNombre: "Supervisor Estratégico",
      activo: true,
    });
    vi.spyOn(seguridadRepository, "obtenerPermisosDeRol").mockResolvedValue(
      permisosSupervisor
    );
  });

  function crearReq(url: string, method = "GET", body?: unknown): NextRequest {
    return new NextRequest(url, {
      method,
      headers: {
        authorization: `Bearer ${tokenSupervisor}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  it("debe permitir al SUPERVISOR consultar las 5 capas cartográficas (200 OK)", async () => {
    vi.spyOn(incidenteMapaRepo, "listarIncidentesMapaRepo").mockResolvedValueOnce({
      filas: [],
      total: 0,
    });
    vi.spyOn(puntoCriticoMapaRepo, "listarPuntosCriticosMapaRepo").mockResolvedValueOnce({
      filas: [],
      total: 0,
    });
    vi.spyOn(recursoMapaRepo, "listarRecursosMapaRepo").mockResolvedValueOnce({
      filas: [],
      total: 0,
    });
    vi.spyOn(delegacionRepo, "listarLimitesDelegacionesRepo").mockResolvedValueOnce([]);
    vi.spyOn(telemetriaRepo, "listarUnidadesEnTerrenoMapaRepo").mockResolvedValueOnce([]);

    const r1 = await getIncidentesMapa(crearReq("http://localhost:3001/api/incidentes/mapa"));
    const r2 = await getPuntosCriticosMapa(
      crearReq("http://localhost:3001/api/puntos-criticos/mapa")
    );
    const r3 = await getRecursosMapa(crearReq("http://localhost:3001/api/recursos/mapa"));
    const r4 = await getDelegacionesLimites(
      crearReq("http://localhost:3001/api/delegaciones/limites")
    );
    const r5 = await getPosicionesMapa(
      crearReq("http://localhost:3001/api/geolocalizacion/posiciones?incluirUltimaPersistida=true")
    );

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(200);
    expect(r5.status).toBe(200);
  });

  it("debe bloquear con 403 Forbidden cualquier acción táctica o mutación ejecutada por el SUPERVISOR", async () => {
    const ctx = { params: Promise.resolve({ id: uuidEjemplo }) };

    const resAsignarMision = await postMisiones(
      crearReq("http://localhost:3001/api/misiones", "POST", {})
    );
    expect(resAsignarMision.status).toBe(403);

    const resAceptarMision = await postAceptarMision(
      crearReq(`http://localhost:3001/api/misiones/${uuidEjemplo}/aceptar`, "POST", {}),
      ctx
    );
    expect(resAceptarMision.status).toBe(403);

    const resRechazarMision = await postRechazarMision(
      crearReq(`http://localhost:3001/api/misiones/${uuidEjemplo}/rechazar`, "POST", {}),
      ctx
    );
    expect(resRechazarMision.status).toBe(403);

    const resCerrarMision = await postCerrarMision(
      crearReq(`http://localhost:3001/api/misiones/${uuidEjemplo}/cerrar`, "POST", {}),
      ctx
    );
    expect(resCerrarMision.status).toBe(403);

    const resPutPc = await putPuntoCritico(
      crearReq(`http://localhost:3001/api/puntos-criticos/${uuidEjemplo}`, "PUT", {
        nombre: "Sector Prueba Modificado",
        prioridad: "ALTA",
        latitud: -39.82,
        longitud: -73.24,
      }),
      ctx
    );
    expect(resPutPc.status).toBe(403);

    const resDeletePc = await deletePuntoCritico(
      crearReq(`http://localhost:3001/api/puntos-criticos/${uuidEjemplo}`, "DELETE"),
      ctx
    );
    expect(resDeletePc.status).toBe(403);

    const resPutRec = await putRecurso(
      crearReq(`http://localhost:3001/api/recursos/${uuidEjemplo}`, "PUT", {
        nombre: "Motobomba Modificada",
        cantidadInventario: 2,
        cantidadMinima: 1,
        latitud: -39.82,
        longitud: -73.24,
      }),
      ctx
    );
    expect(resPutRec.status).toBe(403);

    const resDeleteRec = await deleteRecurso(
      crearReq(`http://localhost:3001/api/recursos/${uuidEjemplo}`, "DELETE"),
      ctx
    );
    expect(resDeleteRec.status).toBe(403);

    const resAsignarRecup = await postAsignarRecuperacion(
      crearReq(
        `http://localhost:3001/api/eventos-atp/recuperacion/${uuidEjemplo}/asignar`,
        "POST",
        {}
      ),
      ctx
    );
    expect(resAsignarRecup.status).toBe(403);
  });
});
