import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import {
  obtenerDatabaseUrl,
  obtenerJwtSecret,
  validarConfiguracionSeguridad,
} from "@/lib/config/env";
import { construirCabecerasCors, esOrigenPermitido } from "@/lib/security/cors";
import {
  generarTokenJwt,
  obtenerOpcionesCookieSesion,
  verificarTokenJwt,
} from "@/modules/seguridad/jwt";
import {
  estaTokenRevocado,
  revocarTokenJti,
} from "@/modules/seguridad/session-revocation.service";
import {
  escanearBufferAntivirus,
  MalwareDetectedError,
  setClamavScannerForTest,
} from "@/modules/evidencia/antivirus.service";
import {
  PoliticaPasswordSchema,
} from "@/modules/seguridad/schema";
import { RegistrarEmpleadoSchema } from "@/modules/recursos-y-personal/schemas/registrar-empleado.schema";
import {
  esSalaRestringida,
  verificarAutorizacionSala,
} from "@/lib/socket/telemetria.handler";

describe("Regresión Ciberseguridad PCG-CIB-001 (api)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    setClamavScannerForTest(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    setClamavScannerForTest(null);
  });

  it("H-01: falla explícitamente si falta JWT_SECRET o usa el secreto heredado", () => {
    delete process.env.JWT_SECRET;
    expect(() => obtenerJwtSecret()).toThrow(/JWT_SECRET/);

    process.env.JWT_SECRET = "corto";
    expect(() => obtenerJwtSecret()).toThrow(/32 caracteres/);

    process.env.JWT_SECRET = "super-secreto-seguridad-sgrai-valdivia-2026-min-32-chars";
    expect(() => obtenerJwtSecret()).toThrow(/predeterminado/);
  });

  it("H-04: falla explícitamente si falta DATABASE_URL (sin credenciales por defecto)", () => {
    delete process.env.DATABASE_URL;
    expect(() => obtenerDatabaseUrl()).toThrow(/DATABASE_URL/);
  });

  it("PCG-01/05/06: validarConfiguracionSeguridad exige ALLOWED_ORIGINS, REDIS_URL con password y SMTP en producción", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.COOKIE_SECURE;
    delete process.env.ANTIVIRUS_FAIL_OPEN;
    process.env.JWT_SECRET = "secreto-produccion-valdivia-muy-largo-y-seguro-2026";
    process.env.DATABASE_URL = "postgresql://app:pass@pg:5432/sgrai";
    process.env.ALLOWED_ORIGINS = "*";
    expect(() => validarConfiguracionSeguridad()).toThrow(/ALLOWED_ORIGINS/);

    process.env.ALLOWED_ORIGINS = "https://sgrai.valdiviadigital.cl";
    process.env.REDIS_URL = "redis://grupo1_redis:6379";
    expect(() => validarConfiguracionSeguridad()).toThrow(/REDIS_URL/);

    process.env.REDIS_URL = "redis://:redispass@grupo1_redis:6379";
    process.env.MAIL_TRANSPORT = "console";
    expect(() => validarConfiguracionSeguridad()).toThrow(/MAIL_TRANSPORT/);

    process.env.MAIL_TRANSPORT = "smtp";
    expect(() => validarConfiguracionSeguridad()).not.toThrow();
  });

  it("H-05: CORS rechaza orígenes no autorizados y nunca emite '*' con credenciales", () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.ALLOWED_ORIGINS = "https://sgrai.valdiviadigital.cl";

    expect(esOrigenPermitido("https://sgrai.valdiviadigital.cl")).toBe(true);
    expect(esOrigenPermitido("https://evil.example.com")).toBe(false);

    const headersEvil = construirCabecerasCors("https://evil.example.com");
    expect(headersEvil["Access-Control-Allow-Origin"]).toBeUndefined();

    const headersOk = construirCabecerasCors("https://sgrai.valdiviadigital.cl");
    expect(headersOk["Access-Control-Allow-Origin"]).toBe("https://sgrai.valdiviadigital.cl");
    expect(headersOk["Access-Control-Allow-Credentials"]).toBe("true");
    expect(headersOk["Access-Control-Allow-Headers"]).not.toContain("X-User-Id");
    expect(headersOk["X-Frame-Options"]).toBe("DENY");
  });

  it("PCG-02: obtenerOpcionesCookieSesion exige Secure en producción aunque COOKIE_SECURE=false", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.COOKIE_SECURE;
    expect(obtenerOpcionesCookieSesion(3600).secure).toBe(true);

    process.env.COOKIE_SECURE = "false";
    expect(obtenerOpcionesCookieSesion(3600).secure).toBe(true);

    vi.stubEnv("NODE_ENV", "development");
    process.env.COOKIE_SECURE = "true";
    expect(obtenerOpcionesCookieSesion(3600).secure).toBe(true);
  });

  it("PCG-02: revocación por JTI invalida tokens tras logout", async () => {
    const { token, jti } = await generarTokenJwt({
      sub: "00000000-0000-4000-8000-000000000010",
      rolId: "20000000-0000-4000-8000-000000000001",
      rolCodigo: "ENCARGADO",
      rolNombre: "Encargado",
      cuadranteId: null,
    });

    const decoded = await verificarTokenJwt(token);
    expect(decoded.jti).toBe(jti);
    expect(await estaTokenRevocado(decoded.jti)).toBe(false);

    await revocarTokenJti(decoded.jti, decoded.exp);
    expect(await estaTokenRevocado(decoded.jti)).toBe(true);
  });

  it("PCG-02: política de contraseñas unificada exige 10-72 bytes y carácter especial", () => {
    expect(PoliticaPasswordSchema.safeParse("Abcd1234").success).toBe(false);
    expect(PoliticaPasswordSchema.safeParse("Abcd123456").success).toBe(false);
    expect(PoliticaPasswordSchema.safeParse("Abcd12345!").success).toBe(true);
    expect(PoliticaPasswordSchema.safeParse("A".repeat(70) + "a1!").success).toBe(false);

    const empPass = RegistrarEmpleadoSchema.shape.password;
    expect(empPass.safeParse("valdivia123").success).toBe(false);
    expect(empPass.safeParse("Valdivia2026!").success).toBe(true);
  });

  it("PCG-04 / N-11: antivirus ClamAV rechaza buffer infectado (EICAR) con MalwareDetectedError", async () => {
    process.env.ANTIVIRUS_ENABLED = "true";
    setClamavScannerForTest(async () => "stream: Eicar-Signature FOUND");

    await expect(
      escanearBufferAntivirus(Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR"), "test.pdf", "u1")
    ).rejects.toThrow(MalwareDetectedError);

    setClamavScannerForTest(async () => "stream: OK");
    const ok = await escanearBufferAntivirus(Buffer.from("%PDF-1.4"), "ok.pdf", "u1");
    expect(ok.limpio).toBe(true);
  });

  it("N-09: Socket.IO salas seguimiento públicas vs. salas patrulla/cuadrilla/desconocidas restringidas", async () => {
    expect(esSalaRestringida("seguimiento:12345678")).toBe(false);
    expect(esSalaRestringida("sala:seguimiento:12345678")).toBe(false);
    expect(esSalaRestringida("patrulla:11111111-1111-4111-8111-111111111111")).toBe(true);

    const resAnon = await verificarAutorizacionSala(
      "patrulla:11111111-1111-4111-8111-111111111111",
      {}
    );
    expect(resAnon.ok).toBe(false);

    const resDesconocida = await verificarAutorizacionSala("sala:desconocida", {
      userId: "00000000-0000-4000-8000-000000000010",
      role: "PATRULLA_VERIFICADORA",
    });
    expect(resDesconocida.ok).toBe(false);
  });

  it("H-02 / N-01: PATCH /api/personal/[id] rechaza 401 sin JWT aunque envíe x-user-id", async () => {
    const { PATCH } = await import("@/app/api/personal/[id]/route");
    const req = new NextRequest("http://localhost:4001/api/personal/11111111-1111-4111-8111-111111111111", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "00000000-0000-4000-8000-000000000001",
      },
      body: JSON.stringify({ nombre: "Intruso" }),
    });
    const res = await PATCH(req, {
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
    });
    expect(res.status).toBe(401);
  });

  it("H-03: GET /uploads/evidencia/[filename] rechaza 401 sin autenticación", async () => {
    const { GET } = await import("@/app/uploads/evidencia/[filename]/route");
    const req = new NextRequest("http://localhost:4001/uploads/evidencia/foto.jpg");
    const res = await GET(req, {
      params: Promise.resolve({ filename: "foto.jpg" }),
    });
    expect(res.status).toBe(401);
  });
});
