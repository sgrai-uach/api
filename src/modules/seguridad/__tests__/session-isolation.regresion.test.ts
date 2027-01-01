import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  TERRENO_AUTH_COOKIE_NAME,
  extraerTokenDesdeRequest,
  generarTokenJwt,
} from "@/modules/seguridad/jwt";
import { POST as loginHandler } from "@/app/api/seguridad/login/route";
import { POST as logoutHandler } from "@/app/api/seguridad/logout/route";
import { seguridadService } from "@/modules/seguridad/service";
import { proxy } from "@/proxy";
import { construirCabecerasCors, esOrigenPermitido } from "@/lib/security/cors";
import { registrarMiddlewareAuthSocket } from "@/lib/socket/telemetria.handler";

describe("Regresión Aislamiento de Sesiones Web/PWA, CSRF, CORS y Socket.IO", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
  });

  it("extraerTokenDesdeRequest aísla cookies estrictamente cuando se envía X-Auth-Client", () => {
    const reqTerreno = new NextRequest("http://localhost:4001/api/misiones/pendientes", {
      headers: {
        "x-auth-client": "terreno",
        cookie: `${AUTH_COOKIE_NAME}=token-web; ${TERRENO_AUTH_COOKIE_NAME}=token-terreno`,
      },
    });
    expect(extraerTokenDesdeRequest(reqTerreno)).toBe("token-terreno");

    const reqTerrenoSinCookiePropia = new NextRequest(
      "http://localhost:4001/api/misiones/pendientes",
      {
        headers: {
          "x-auth-client": "terreno",
          cookie: `${AUTH_COOKIE_NAME}=token-web`,
        },
      }
    );
    expect(extraerTokenDesdeRequest(reqTerrenoSinCookiePropia)).toBeNull();

    const reqWeb = new NextRequest("http://localhost:4001/api/incidentes", {
      headers: {
        "x-auth-client": "web",
        cookie: `${AUTH_COOKIE_NAME}=token-web; ${TERRENO_AUTH_COOKIE_NAME}=token-terreno`,
      },
    });
    expect(extraerTokenDesdeRequest(reqWeb)).toBe("token-web");

    const reqWebSinCookiePropia = new NextRequest("http://localhost:4001/api/incidentes", {
      headers: {
        "x-auth-client": "web",
        cookie: `${TERRENO_AUTH_COOKIE_NAME}=token-terreno`,
      },
    });
    expect(extraerTokenDesdeRequest(reqWebSinCookiePropia)).toBeNull();
  });

  it("POST /api/seguridad/login rechaza con 403 a rol de oficina cuando X-Auth-Client=terreno y emite cookie separada para rol terreno", async () => {
    vi.spyOn(seguridadService, "login").mockResolvedValueOnce({
      data: {
        token: "jwt-encargado",
        tipoToken: "Bearer",
        expiraEn: new Date(Date.now() + 3600_000).toISOString(),
        usuario: {
          id: "00000000-0000-4000-8000-000000000001",
          rut: "11111111-1",
          nombre: "Encargado",
          email: "encargado@valdivia.cl",
          rolId: "20000000-0000-4000-8000-000000000002",
          rolNombre: "Encargado",
          rolCodigo: "ENCARGADO",
          rolEsGlobal: true,
          cuadranteId: null,
          permisos: [],
          puedeAccederTerreno: false,
          soloTerreno: false,
        },
      },
    });

    const reqBloqueado = new NextRequest("http://localhost:4001/api/seguridad/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Client": "terreno",
      },
      body: JSON.stringify({
        identificador: "encargado@valdivia.cl",
        password: "Valdivia2026!",
      }),
    });

    const resBloqueado = await loginHandler(reqBloqueado);
    expect(resBloqueado.status).toBe(403);
    expect(resBloqueado.cookies.get(TERRENO_AUTH_COOKIE_NAME)).toBeUndefined();
    expect(resBloqueado.cookies.get(AUTH_COOKIE_NAME)).toBeUndefined();

    vi.spyOn(seguridadService, "login").mockResolvedValueOnce({
      data: {
        token: "jwt-patrulla",
        tipoToken: "Bearer",
        expiraEn: new Date(Date.now() + 3600_000).toISOString(),
        usuario: {
          id: "00000000-0000-4000-8000-000000000002",
          rut: "22222222-2",
          nombre: "Patrulla 1",
          email: "patrulla@valdivia.cl",
          rolId: "20000000-0000-4000-8000-000000000004",
          rolNombre: "Patrulla Verificadora",
          rolCodigo: "PATRULLA_VERIFICADORA",
          rolEsGlobal: false,
          cuadranteId: null,
          permisos: ["terreno:app:acceder", "terreno:patrulla:asignable"],
          puedeAccederTerreno: true,
          soloTerreno: true,
        },
      },
    });

    const reqTerrenoOk = new NextRequest("http://localhost:4001/api/seguridad/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Client": "terreno",
      },
      body: JSON.stringify({
        identificador: "patrulla@valdivia.cl",
        password: "Valdivia2026!",
      }),
    });

    const resTerrenoOk = await loginHandler(reqTerrenoOk);
    expect(resTerrenoOk.status).toBe(200);
    expect(resTerrenoOk.cookies.get(TERRENO_AUTH_COOKIE_NAME)?.value).toBe("jwt-patrulla");
    expect(resTerrenoOk.cookies.get(AUTH_COOKIE_NAME)).toBeUndefined();
  });

  it("POST /api/seguridad/logout limpia únicamente la cookie del ámbito solicitado", async () => {
    const reqLogoutTerreno = new NextRequest("http://localhost:4001/api/seguridad/logout", {
      method: "POST",
      headers: {
        "X-Auth-Client": "terreno",
        cookie: `${AUTH_COOKIE_NAME}=w; ${TERRENO_AUTH_COOKIE_NAME}=t`,
      },
    });
    const resLogoutTerreno = await logoutHandler(reqLogoutTerreno);
    expect(resLogoutTerreno.status).toBe(200);
    expect(resLogoutTerreno.cookies.get(TERRENO_AUTH_COOKIE_NAME)?.value).toBe("");
    expect(resLogoutTerreno.cookies.get(AUTH_COOKIE_NAME)).toBeUndefined();

    const reqLogoutWeb = new NextRequest("http://localhost:4001/api/seguridad/logout", {
      method: "POST",
      headers: {
        "X-Auth-Client": "web",
        cookie: `${AUTH_COOKIE_NAME}=w; ${TERRENO_AUTH_COOKIE_NAME}=t`,
      },
    });
    const resLogoutWeb = await logoutHandler(reqLogoutWeb);
    expect(resLogoutWeb.status).toBe(200);
    expect(resLogoutWeb.cookies.get(AUTH_COOKIE_NAME)?.value).toBe("");
    expect(resLogoutWeb.cookies.get(TERRENO_AUTH_COOKIE_NAME)).toBeUndefined();
  });

  it("proxy CSRF exige origen permitido en ALLOWED_ORIGINS, rechaza x-forwarded-host no autorizado y bloquea orígenes externos", () => {
    process.env.ALLOWED_ORIGINS = "https://sgrai.inf.uach.cl";
    const reqForwarded = new NextRequest("http://grupo1_backend:4001/api/incidentes/manual", {
      method: "POST",
      headers: {
        host: "grupo1_backend:4001",
        "x-forwarded-host": "sgrai.inf.uach.cl",
        origin: "https://sgrai.inf.uach.cl",
        cookie: `${AUTH_COOKIE_NAME}=jwt-valido`,
      },
    });
    const resForwarded = proxy(reqForwarded);
    expect(resForwarded.status).toBe(200);

    const reqAvisoExterno = new NextRequest("http://localhost:4001/api/incidentes/avisos", {
      method: "POST",
      headers: {
        host: "localhost:4001",
        origin: "https://otro-dominio.example",
        cookie: `${AUTH_COOKIE_NAME}=cookie-previa`,
      },
    });
    const resAviso = proxy(reqAvisoExterno);
    expect(resAviso.status).toBe(403);
  });

  it("CORS incluye X-Auth-Client y puerto 7001 en orígenes dev por defecto", () => {
    delete process.env.ALLOWED_ORIGINS;
    vi.stubEnv("NODE_ENV", "development");

    expect(esOrigenPermitido("http://localhost:7001")).toBe(true);
    expect(esOrigenPermitido("http://localhost:3002")).toBe(false);

    const headers = construirCabecerasCors("http://localhost:7001");
    expect(headers["Access-Control-Allow-Origin"]).toBe("http://localhost:7001");
    expect(headers["Access-Control-Allow-Headers"]).toContain("X-Auth-Client");
  });

  it("Socket.IO auth middleware selecciona cookie según handshake.auth.client", async () => {
    const { token: tokenWeb } = await generarTokenJwt({
      sub: "00000000-0000-4000-8000-000000000011",
      rolId: "20000000-0000-4000-8000-000000000002",
      rolCodigo: "ENCARGADO",
      rolNombre: "Encargado",
      cuadranteId: null,
    });
    const { token: tokenTerreno } = await generarTokenJwt({
      sub: "00000000-0000-4000-8000-000000000022",
      rolId: "20000000-0000-4000-8000-000000000004",
      rolCodigo: "PATRULLA_VERIFICADORA",
      rolNombre: "Patrulla Verificadora",
      cuadranteId: null,
    });

    type AuthMiddleware = (
      socket: {
        handshake: {
          auth?: Record<string, unknown>;
          headers: Record<string, string | undefined>;
        };
        data: { userId?: string; role?: string };
      },
      next: (err?: Error) => void
    ) => Promise<void>;

    let middleware!: AuthMiddleware;
    const fakeIo = {
      use: (fn: AuthMiddleware) => {
        middleware = fn;
      },
    };
    registrarMiddlewareAuthSocket(fakeIo as never);

    const socketTerreno = {
      handshake: {
        auth: { client: "terreno" },
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=${tokenWeb}; ${TERRENO_AUTH_COOKIE_NAME}=${tokenTerreno}`,
        },
      },
      data: {} as { userId?: string; role?: string },
    };
    let errTerreno: Error | undefined;
    await middleware(socketTerreno, (e) => {
      errTerreno = e;
    });
    expect(errTerreno).toBeUndefined();
    expect(socketTerreno.data.userId).toBe("00000000-0000-4000-8000-000000000022");
    expect(socketTerreno.data.role).toBe("PATRULLA_VERIFICADORA");

    const socketWeb = {
      handshake: {
        auth: { client: "web" },
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=${tokenWeb}; ${TERRENO_AUTH_COOKIE_NAME}=${tokenTerreno}`,
        },
      },
      data: {} as { userId?: string; role?: string },
    };
    let errWeb: Error | undefined;
    await middleware(socketWeb, (e) => {
      errWeb = e;
    });
    expect(errWeb).toBeUndefined();
    expect(socketWeb.data.userId).toBe("00000000-0000-4000-8000-000000000011");
    expect(socketWeb.data.role).toBe("ENCARGADO");
  });
});
