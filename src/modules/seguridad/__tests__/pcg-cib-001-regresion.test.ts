import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  obtenerJwtSecretsVerificacion,
  validarConfiguracionSeguridad,
  validarUrlWebhookSegura,
} from "@/lib/config/env";
import {
  cifrarJsonSensible,
  descifrarJsonSensible,
  esSobreCifrado,
} from "@/lib/security/data-encryption";
import {
  generarTokenJwt,
  obtenerOpcionesCookieSesion,
  verificarTokenJwt,
} from "@/modules/seguridad/jwt";
import { generarEmailRecuperacion } from "@/lib/mail/templates/recuperacion-contrasena";
import {
  PERMISO_LEER_MISION,
  PERMISO_LEER_RECURSO,
  PERMISO_TERRENO_APP_ACCEDER,
  evaluarCapacidadesTerreno,
} from "@/modules/seguridad/permisos.constants";
import {
  redactarValoresSensiblesTexto,
  sanitizarObjetoLog,
} from "@/lib/logging/security-logger";
import {
  registrarEventoAnomalia,
  resetAnomalyDetectorForTesting,
} from "@/lib/logging/anomaly-detector";
import { setRedisClientForTesting } from "@/lib/redis";
import { proxy } from "@/proxy";
import {
  esSalaRestringida,
  verificarAutorizacionSala,
} from "@/lib/socket/telemetria.handler";

describe("Regresión de Ciberseguridad PCG-CIB-001", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.JWT_SECRET = "secreto-jwt-actual-sgrai-valdivia-2026-largo-valido";
    process.env.DATABASE_URL = "postgresql://sgrai_app:clave_segura@127.0.0.1:5432/sgrai";
    resetAnomalyDetectorForTesting();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("PCG-01: env.ts fail-closed y rotación JWT / cifrado AES-256-GCM", () => {
    it("rechaza COOKIE_SECURE=false, ANTIVIRUS_FAIL_OPEN=true y URL de webhook HTTP/privada en producción", () => {
      vi.stubEnv("NODE_ENV", "production");
      process.env.ALLOWED_ORIGINS = "https://sgrai.valdivia.cl";
      process.env.REDIS_URL = "redis://:redispass@127.0.0.1:6379";
      process.env.MAIL_TRANSPORT = "smtp";
      process.env.DATA_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

      process.env.COOKIE_SECURE = "false";
      expect(() => validarConfiguracionSeguridad()).toThrow(/COOKIE_SECURE/);
      delete process.env.COOKIE_SECURE;

      process.env.ANTIVIRUS_FAIL_OPEN = "true";
      expect(() => validarConfiguracionSeguridad()).toThrow(/ANTIVIRUS_FAIL_OPEN/);
      delete process.env.ANTIVIRUS_FAIL_OPEN;

      expect(() => validarUrlWebhookSegura("http://alerts.valdivia.cl/hook")).toThrow(/HTTPS/);
      expect(() => validarUrlWebhookSegura("https://127.0.0.1/hook")).toThrow(/locales o redes privadas/);
      expect(() => validarUrlWebhookSegura("https://169.254.169.254/latest")).toThrow(/locales o redes privadas/);
    });

    it("fuerza secure=true en cookies bajo NODE_ENV=production aunque COOKIE_SECURE=false", () => {
      vi.stubEnv("NODE_ENV", "production");
      process.env.COOKIE_SECURE = "false";
      const opts = obtenerOpcionesCookieSesion(3600);
      expect(opts.secure).toBe(true);
      expect(opts.httpOnly).toBe(true);
      expect(opts.sameSite).toBe("lax");
    });

    it("permite verificar JWT firmado con clave anterior durante rotación (JWT_SECRET_PREVIOUS)", async () => {
      const claveVieja = "secreto-jwt-anterior-sgrai-valdivia-2025-largo";
      const claveNueva = "secreto-jwt-nuevo-sgrai-valdivia-2026-largo-123";

      process.env.JWT_SECRET = claveVieja;
      const { token } = await generarTokenJwt({
        sub: "11111111-1111-4111-8111-111111111111",
        rolId: "22222222-2222-4222-8222-222222222222",
        rolCodigo: "ENCARGADO",
        rolNombre: "Encargado",
        cuadranteId: null,
      });

      process.env.JWT_SECRET = claveNueva;
      process.env.JWT_SECRET_PREVIOUS = claveVieja;
      expect(obtenerJwtSecretsVerificacion()).toEqual([claveNueva, claveVieja]);

      const verificado = await verificarTokenJwt(token);
      expect(verificado.sub).toBe("11111111-1111-4111-8111-111111111111");
    });

    it("cifra y descifra datos_fibe con AES-256-GCM, soporta rotación y es retrocompatible con JSON plano", () => {
      const clave1 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
      const clave2 = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
      process.env.DATA_ENCRYPTION_KEY = clave1;

      const original = { folio: "FIBE-001", rut: "12345678-5", vulnerabilidad: true };
      const cifrado = cifrarJsonSensible(original, "evento_asistencia_social:datos_fibe");
      expect(esSobreCifrado(cifrado)).toBe(true);
      expect(JSON.stringify(cifrado)).not.toContain("12345678-5");

      // Rotación de clave manteniendo clave1 en DATA_ENCRYPTION_KEY_PREVIOUS
      process.env.DATA_ENCRYPTION_KEY = clave2;
      process.env.DATA_ENCRYPTION_KEY_PREVIOUS = clave1;
      const descifrado = descifrarJsonSensible<typeof original>(
        cifrado,
        "evento_asistencia_social:datos_fibe"
      );
      expect(descifrado).toEqual(original);

      // Integridad GCM: alterar ciphertext debe lanzar error
      const manipulado = { ...(cifrado as Record<string, string>), ct: "AAAA" };
      expect(() =>
        descifrarJsonSensible(manipulado, "evento_asistencia_social:datos_fibe")
      ).toThrow();

      // Retrocompatibilidad con filas en claro
      expect(descifrarJsonSensible(original, "evento_asistencia_social:datos_fibe")).toEqual(
        original
      );
    });
  });

  describe("PCG-02 / PCG-04: Escape HTML en correo de recuperación y CSRF fail-closed", () => {
    it("escapa HTML malicioso en nombreUsuario en plantilla de recuperación", () => {
      const res = generarEmailRecuperacion({
        nombreUsuario: '<img src=x onerror="alert(1)">',
        enlaceRecuperacion: "https://sgrai.valdivia.cl/restablecer?token=abc",
        minutosExpiracion: 30,
      });
      expect(res.html).not.toContain("<img src=x");
      expect(res.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    });

    it("bloquea mutación con cookie cuando faltan Origin y Referer (CSRF fail-closed)", () => {
      const req = new NextRequest("http://localhost:3001/api/incidentes/123", {
        method: "PATCH",
        headers: {
          cookie: "sgrai_auth_token=jwt-simulado",
        },
      });
      const res = proxy(req);
      expect(res.status).toBe(403);
    });

    it("rechaza X-Forwarded-Host falsificado en producción", () => {
      vi.stubEnv("NODE_ENV", "production");
      process.env.ALLOWED_ORIGINS = "https://sgrai.valdivia.cl";
      const req = new NextRequest("http://localhost:3001/api/incidentes/123", {
        method: "POST",
        headers: {
          cookie: "sgrai_auth_token=jwt-simulado",
          origin: "https://evil.example.com",
          "x-forwarded-host": "evil.example.com",
        },
      });
      const res = proxy(req);
      expect(res.status).toBe(403);
    });
  });

  describe("PCG-03 / PCG-05: Aislamiento soloTerreno CAPATAZ_CUADRILLA y Socket.IO allowlist", () => {
    it("clasifica CAPATAZ_CUADRILLA (con recursos:leer) como soloTerreno=true", () => {
      const cap = evaluarCapacidadesTerreno([
        PERMISO_TERRENO_APP_ACCEDER,
        PERMISO_LEER_MISION,
        PERMISO_LEER_RECURSO,
      ]);
      expect(cap.puedeAccederTerreno).toBe(true);
      expect(cap.soloTerreno).toBe(true);
    });

    it("aplica política allowlist (default-deny) en esSalaRestringida", () => {
      expect(esSalaRestringida("seguimiento:12345678")).toBe(false);
      expect(esSalaRestringida("sala:seguimiento:12345678")).toBe(false);
      expect(esSalaRestringida("sala_nueva_desconocida:99")).toBe(true);
      expect(esSalaRestringida("encargado")).toBe(true);
    });

    it("rechaza UUID inválido en sala mision:* y sala desconocida en verificarAutorizacionSala", async () => {
      const resMision = await verificarAutorizacionSala("mision:no-uuid", {
        userId: "11111111-1111-4111-8111-111111111111",
      });
      expect(resMision.ok).toBe(false);

      const resDesconocida = await verificarAutorizacionSala("canal_interno:123", {
        userId: "11111111-1111-4111-8111-111111111111",
      });
      expect(resDesconocida.ok).toBe(false);
    });
  });

  describe("PCG-07 / PCG-09: Redacción de logs y detección de anomalías", () => {
    it("preserva la clave 'ruta' mientras redacta contacto_rut, informante_rut y valores PII en strings", () => {
      const saneado = sanitizarObjetoLog({
        ruta: "/api/incidentes/123",
        contacto_rut: "12345678-5",
        informanteRut: "9876543-K",
        mensaje: "Error duplicado Key (rut)=(12.345.678-5) email usuario@valdivia.cl",
      }) as Record<string, unknown>;

      expect(saneado.ruta).toBe("/api/incidentes/123");
      expect(saneado.contacto_rut).toBe("[REDACTED]");
      expect(saneado.informanteRut).toBe("[REDACTED]");
      expect(String(saneado.mensaje)).not.toContain("12.345.678-5");
      expect(String(saneado.mensaje)).not.toContain("usuario@valdivia.cl");
      expect(redactarValoresSensiblesTexto("Bearer abc.def.ghi")).toBe("Bearer [REDACTED]");
    });

    it("emite evento crítico ANOMALIA_ACCESOS_DENEGADOS al superar 10 denegaciones en 5 min", async () => {
      delete process.env.REDIS_URL;
      setRedisClientForTesting(null);
      process.env.ANOMALY_TEST_ENABLED = "true";
      const spyErr = vi.spyOn(console, "error").mockImplementation(() => {});
      const claveUnica = `ip-atacante-${Date.now()}`;

      for (let i = 0; i < 10; i++) {
        await registrarEventoAnomalia({ tipo: "auth_denied", clave: claveUnica });
      }

      const llamadas = spyErr.mock.calls.map((c) => String(c[0]));
      expect(
        llamadas.some((line) => line.includes("SECURITY_ALERT:ANOMALIA_ACCESOS_DENEGADOS"))
      ).toBe(true);
    });
  });
});
