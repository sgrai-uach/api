import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  TERRENO_AUTH_COOKIE_NAME,
  extraerTokenDesdeRequest,
  obtenerOpcionesCookieSesion,
  resolverAmbitoCliente,
  verificarTokenJwt,
} from "@/modules/seguridad/jwt";
import { revocarTokenJti } from "@/modules/seguridad/session-revocation.service";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { obtenerIpCliente } from "@/lib/security/rate-limit";
import { notificarSesionRevocadaSocket } from "@/lib/socket";

/**
 * POST /api/seguridad/logout
 *
 * Cierra la sesión actual revocando el JTI del token activo en Redis/memoria,
 * registrando el evento de auditoría y eliminando la cookie HttpOnly de sesión.
 */
export async function POST(request: NextRequest) {
  const token = extraerTokenDesdeRequest(request);
  let usuarioId: string | null = null;
  let jtiRevocado: string | undefined;

  if (token) {
    try {
      const payload = await verificarTokenJwt(token);
      usuarioId = payload.sub;
      jtiRevocado = payload.jti;
      await revocarTokenJti(payload.jti, payload.exp);
      notificarSesionRevocadaSocket({ usuarioId: payload.sub, jti: payload.jti });
    } catch {
      // Incluso con token expirado o inválido, se limpia la cookie de sesión
    }
  }

  await registrarAuditoriaSeguridad({
    evento: "LOGOUT",
    severidad: "INFO",
    usuarioId,
    ip: obtenerIpCliente(request),
    userAgent: request.headers.get("user-agent"),
    ruta: "/api/seguridad/logout",
    metodo: "POST",
    codigoHttp: 200,
    detalle: jtiRevocado ? { jtiRevocado } : null,
  });

  const ambito = resolverAmbitoCliente(request);
  const res = NextResponse.json(
    { ok: true, message: "Sesión cerrada correctamente." },
    { status: 200 }
  );
  if (ambito === "terreno") {
    res.cookies.set(TERRENO_AUTH_COOKIE_NAME, "", obtenerOpcionesCookieSesion(0));
  } else if (ambito === "web") {
    res.cookies.set(AUTH_COOKIE_NAME, "", obtenerOpcionesCookieSesion(0));
  } else {
    res.cookies.set(AUTH_COOKIE_NAME, "", obtenerOpcionesCookieSesion(0));
    res.cookies.set(TERRENO_AUTH_COOKIE_NAME, "", obtenerOpcionesCookieSesion(0));
  }
  return res;
}
