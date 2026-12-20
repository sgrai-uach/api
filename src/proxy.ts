import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  CABECERAS_SEGURIDAD_HTTP,
  construirCabecerasCors,
  esOrigenPermitido,
} from "@/lib/security/cors";
import { AUTH_COOKIE_NAME } from "@/modules/seguridad/jwt";
import { logSeguridad } from "@/lib/logging/security-logger";

const METODOS_MUTABLES = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extraerOrigenDesdeReferer(referer: string | null): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

function esOrigenMismoHost(origen: string, request: NextRequest): boolean {
  const host = request.headers.get("host")?.trim();
  if (!host) return false;
  try {
    const parsed = new URL(origen);
    return parsed.host === host;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");

  // Manejo de preflight CORS (OPTIONS) estricto sin wildcard ni X-User-Id
  if (request.method === "OPTIONS") {
    if (origin && !esOrigenPermitido(origin)) {
      return new NextResponse(null, {
        status: 403,
        headers: {
          Vary: "Origin",
          ...CABECERAS_SEGURIDAD_HTTP,
        },
      });
    }

    return new NextResponse(null, {
      status: 204,
      headers: construirCabecerasCors(origin, {
        "Access-Control-Max-Age": "86400",
      }),
    });
  }

  // Guarda CSRF explícita para peticiones mutables autenticadas con cookie HttpOnly
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    METODOS_MUTABLES.has(request.method)
  ) {
    const tieneCookieSesion = Boolean(
      request.cookies?.get(AUTH_COOKIE_NAME)?.value?.trim()
    );
    const tieneBearer = Boolean(
      request.headers.get("authorization")?.toLowerCase().startsWith("bearer ")
    );

    if (tieneCookieSesion && !tieneBearer) {
      const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
      if (secFetchSite === "cross-site") {
        logSeguridad("WARN", "CSRF_RECHAZADO", {
          ruta: request.nextUrl.pathname,
          metodo: request.method,
          motivo: "sec-fetch-site cross-site",
          origin: origin ?? null,
        });
        return NextResponse.json(
          { error: "Solicitud bloqueada por política CSRF (cross-site)." },
          { status: 403, headers: construirCabecerasCors(origin) }
        );
      }

      const origenValidar =
        origin ?? extraerOrigenDesdeReferer(request.headers.get("referer"));
      if (
        origenValidar &&
        !esOrigenPermitido(origenValidar) &&
        !esOrigenMismoHost(origenValidar, request)
      ) {
        logSeguridad("WARN", "CSRF_RECHAZADO", {
          ruta: request.nextUrl.pathname,
          metodo: request.method,
          motivo: "origen_no_autorizado",
          origin: origenValidar,
        });
        return NextResponse.json(
          { error: "Origen de solicitud no autorizado por política CSRF." },
          { status: 403, headers: construirCabecerasCors(origin) }
        );
      }
    }
  }

  const response = NextResponse.next();
  const headers = construirCabecerasCors(origin);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }

  return response;
}

export default proxy;

export const config = {
  matcher: ["/api/:path*", "/openapi.json", "/uploads/:path*"],
};
