import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  hashearIdentificadorRateLimit,
  obtenerIpCliente,
  verificarRateLimit,
  setRateLimitDbExecutorForTesting,
  resetRateLimitMemoryForTesting,
} from "@/lib/security/rate-limit";
import { setRedisClientForTesting } from "@/lib/redis";
import { proxy } from "@/proxy";
import { sanitizarObjetoLog } from "@/lib/logging/security-logger";
import { enmascararNombreInformante } from "@/modules/incidentes/incidente-kanban.service";
import { validarConfiguracionSeguridad } from "@/lib/config/env";
import { POST as loginHandler } from "@/app/api/seguridad/login/route";
import { seguridadService } from "@/modules/seguridad/service";

describe("Regresión PCG Informe 2 y Controles PCG-01..PCG-09", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.REDIS_URL;
    resetRateLimitMemoryForTesting();
    setRateLimitDbExecutorForTesting(null);
    setRedisClientForTesting(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    setRateLimitDbExecutorForTesting(null);
    setRedisClientForTesting(null);
  });

  it("Obs 03: ante caída de Redis usa fallback compartido en PostgreSQL y bloquea con 429 en /login por cuenta y origen", async () => {
    process.env.RATE_LIMIT_TEST_ENABLED = "true";
    process.env.AUTH_RATE_LIMIT_MAX = "100";
    process.env.AUTH_ACCOUNT_RATE_LIMIT_MAX = "100";
    process.env.AUTH_PAIR_RATE_LIMIT_MAX = "2";

    const contadoresCompartidos = new Map<string, number>();
    setRateLimitDbExecutorForTesting(async (clave) => {
      const next = (contadoresCompartidos.get(clave) ?? 0) + 1;
      contadoresCompartidos.set(clave, next);
      return { count: next, reintentarEnSegundos: 120 };
    });

    vi.spyOn(seguridadService, "login").mockResolvedValue({
      data: {
        token: "jwt-test",
        tipoToken: "Bearer",
        expiraEn: new Date(Date.now() + 3600_000).toISOString(),
        usuario: {
          id: "00000000-0000-4000-8000-000000000001",
          rut: "11111111-1",
          nombre: "Test",
          email: "test@valdivia.cl",
          rolId: "20000000-0000-4000-8000-000000000001",
          rolNombre: "Administrador",
          rolCodigo: "ADMIN",
          rolEsGlobal: true,
          cuadranteId: null,
          permisos: [],
          puedeAccederTerreno: false,
          soloTerreno: false,
        },
      },
    });

    const makeReq = () =>
      new NextRequest("http://localhost:3001/api/seguridad/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "198.51.100.25",
        },
        body: JSON.stringify({
          identificador: "test@valdivia.cl",
          password: "Valdivia2026!",
        }),
      });

    const r1 = await loginHandler(makeReq());
    const r2 = await loginHandler(makeReq());
    const r3 = await loginHandler(makeReq());

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.headers.get("Retry-After")).toBe("120");
  });

  it("Obs 03: hashearIdentificadorRateLimit normaliza variantes de RUT y comparte bucket en /login", async () => {
    const h1 = hashearIdentificadorRateLimit("11.111.111-K");
    const h2 = hashearIdentificadorRateLimit("11111111-k");
    const h3 = hashearIdentificadorRateLimit(" 11.111.111-k ");
    expect(h1).toBe(h2);
    expect(h2).toBe(h3);

    process.env.RATE_LIMIT_TEST_ENABLED = "true";
    process.env.AUTH_RATE_LIMIT_MAX = "100";
    process.env.AUTH_ACCOUNT_RATE_LIMIT_MAX = "100";
    process.env.AUTH_PAIR_RATE_LIMIT_MAX = "2";

    const contadoresCompartidos = new Map<string, number>();
    setRateLimitDbExecutorForTesting(async (clave) => {
      const next = (contadoresCompartidos.get(clave) ?? 0) + 1;
      contadoresCompartidos.set(clave, next);
      return { count: next, reintentarEnSegundos: 90 };
    });

    vi.spyOn(seguridadService, "login").mockResolvedValue({
      data: {
        token: "jwt-test",
        tipoToken: "Bearer",
        expiraEn: new Date(Date.now() + 3600_000).toISOString(),
        usuario: {
          id: "00000000-0000-4000-8000-000000000001",
          rut: "11111111-K",
          nombre: "Test",
          email: "test@valdivia.cl",
          rolId: "20000000-0000-4000-8000-000000000001",
          rolNombre: "Administrador",
          rolCodigo: "ADMIN",
          rolEsGlobal: true,
          cuadranteId: null,
          permisos: [],
          puedeAccederTerreno: false,
          soloTerreno: false,
        },
      },
    });

    const makeReq = (identificador: string) =>
      new NextRequest("http://localhost:3001/api/seguridad/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "198.51.100.30",
        },
        body: JSON.stringify({
          identificador,
          password: "Valdivia2026!",
        }),
      });

    const r1 = await loginHandler(makeReq("11.111.111-k"));
    const r2 = await loginHandler(makeReq("11111111-K"));
    const r3 = await loginHandler(makeReq(" 11.111.111-K "));

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.headers.get("Retry-After")).toBe("90");
  });

  it("Obs 03: falla en modo fail-closed en producción cuando Redis y PostgreSQL están caídos", async () => {
    vi.stubEnv("RATE_LIMIT_TEST_ENABLED", "true");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");

    setRateLimitDbExecutorForTesting(async () => {
      throw new Error("PostgreSQL connection refused");
    });

    const res = await verificarRateLimit({
      clave: "login:ip:203.0.113.10",
      limite: 15,
      ventanaSegundos: 300,
    });

    expect(res.permitido).toBe(false);
    expect(res.fuente).toBe("fail-closed");
    expect(res.reintentarEnSegundos).toBe(300);
  });

  it("Obs 03: obtenerIpCliente resiste spoofing en el extremo izquierdo de X-Forwarded-For", () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    const req = new NextRequest("http://localhost:3001/api/seguridad/login", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 198.51.100.77",
      },
    });
    expect(obtenerIpCliente(req)).toBe("198.51.100.77");

    const reqRealIp = new NextRequest("http://localhost:3001/api/seguridad/login", {
      headers: {
        "x-forwarded-for": "1.2.3.4",
        "x-real-ip": "203.0.113.55",
      },
    });
    expect(obtenerIpCliente(reqRealIp)).toBe("203.0.113.55");
  });

  it("PCG-04: proxy.ts bloquea peticiones mutables con cookie HttpOnly desde origen cross-site (CSRF)", () => {
    process.env.ALLOWED_ORIGINS = "https://mando.valdivia.cl";
    const req = new NextRequest("https://api.valdivia.cl/api/incidentes", {
      method: "POST",
      headers: {
        cookie: "sgrai_auth_token=jwt.simulado.aqui",
        origin: "https://atacante.example.com",
        "sec-fetch-site": "cross-site",
      },
    });

    const res = proxy(req);
    expect(res.status).toBe(403);
  });

  it("PCG-07/PCG-09: sanitizarObjetoLog redacta PII y secretos recursivamente", () => {
    const limpio = sanitizarObjetoLog({
      rut: "12.345.678-9",
      telefono: "+56911223344",
      email: "vecino@valdivia.cl",
      direccion: "Av. Alemania 123",
      password: "secreto",
      evento: "OK",
    }) as Record<string, unknown>;

    expect(limpio.rut).toBe("[REDACTED]");
    expect(limpio.telefono).toBe("[REDACTED]");
    expect(limpio.email).toBe("[REDACTED]");
    expect(limpio.direccion).toBe("[REDACTED]");
    expect(limpio.password).toBe("[REDACTED]");
    expect(limpio.evento).toBe("OK");
  });

  it("PCG-07: enmascararNombreInformante protege identidad para perfiles de solo lectura", () => {
    expect(enmascararNombreInformante("María Pérez González")).toBe("M*** P*** G***");
    expect(enmascararNombreInformante(null)).toBeNull();
  });

  it("PCG-01/PCG-04: validarConfiguracionSeguridad exige ANTIVIRUS_ENABLED activo en producción", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");
    delete process.env.COOKIE_SECURE;
    delete process.env.ANTIVIRUS_FAIL_OPEN;
    process.env.JWT_SECRET = "secreto-largo-valido-de-mas-de-32-caracteres-2026";
    process.env.DATABASE_URL = "postgresql://sgrai_app:clave@postgres:5432/sgrai";
    process.env.DATA_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    process.env.ALLOWED_ORIGINS = "https://mando.valdivia.cl";
    process.env.REDIS_URL = "redis://:clave_segura@redis:6379";
    process.env.MAIL_TRANSPORT = "smtp";
    process.env.ANTIVIRUS_ENABLED = "false";

    expect(() => validarConfiguracionSeguridad()).toThrow(/ANTIVIRUS_ENABLED/);
  });
});
