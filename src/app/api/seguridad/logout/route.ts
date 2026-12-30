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

/**
 * POST /api/seguridad/logout
 *
 * Cierra la sesión actual revocando el JTI del token activo en Redis/memoria,
 * registrando el evento de auditoría y eliminando la cookie HttpOnly de sesión.
 */
export async function POST(request: NextRequest) {
  const token = extraerTokenDesdeRequest(request);
  let usuarioId: string | null = null;

  if (token) {
    try {
      const payload = await verificarTokenJwt(token);
      usuarioId = payload.sub;
      await revocarTokenJti(payload.jti, payload.exp);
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
  });

  const ambito = resolverAmbitoCliente(request);
  const cookieObjetivo =
    ambito === "terreno" ? TERRENO_AUTH_COOKIE_NAME : AUTH_COOKIE_NAME;

  const res = NextResponse.json(
    { ok: true, message: "Sesión cerrada correctamente." },
    { status: 200 }
  );
  res.cookies.set(cookieObjetivo, "", obtenerOpcionesCookieSesion(0));
  return res;
}
