import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  CABECERAS_SEGURIDAD_HTTP,
  construirCabecerasCors,
  esOrigenPermitido,
} from "@/lib/security/cors";
import { AUTH_COOKIE_NAME, TERRENO_AUTH_COOKIE_NAME } from "@/modules/seguridad/jwt";
import { logSeguridad, registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { registrarEventoAnomalia } from "@/lib/logging/anomaly-detector";

const METODOS_MUTABLES = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RUTAS_PUBLICAS_SIN_CSRF_COOKIE = new Set([
  "/api/seguridad/login",
  "/api/seguridad/recuperar-contrasena",
  "/api/seguridad/restablecer-contrasena",
  "/api/incidentes/avisos",
]);

function extraerOrigenDesdeReferer(referer: string | null): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

function esOrigenMismoHost(origen: string, request: NextRequest): boolean {
  if (process.env.NODE_ENV === "production") {
    return false;
  }
  const hostHeader = request.headers.get("host")?.trim().toLowerCase();
  try {
    const parsed = new URL(origen);
    const originHost = parsed.host.toLowerCase();
    return Boolean(hostHeader && originHost === hostHeader);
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

  // Guarda CSRF explícita (fail-closed) para peticiones mutables
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    METODOS_MUTABLES.has(request.method)
  ) {
    if (RUTAS_PUBLICAS_SIN_CSRF_COOKIE.has(request.nextUrl.pathname)) {
      if (
        origin &&
        !esOrigenPermitido(origin) &&
        !esOrigenMismoHost(origin, request)
      ) {
        logSeguridad("WARN", "CSRF_RECHAZADO", {
          ruta: request.nextUrl.pathname,
          metodo: request.method,
          motivo: "origen_no_autorizado_ruta_publica",
          origin,
        });
        void registrarAuditoriaSeguridad({
          evento: "CSRF_RECHAZADO",
          severidad: "WARN",
          ruta: request.nextUrl.pathname,
          metodo: request.method,
          codigoHttp: 403,
          detalle: { motivo: "origen_no_autorizado_ruta_publica", origin },
        });
        void registrarEventoAnomalia({
          tipo: "auth_denied",
          clave: request.headers.get("x-real-ip") ?? "csrf",
        });
        return NextResponse.json(
          { error: "Origen de solicitud no autorizado por política CSRF." },
          { status: 403, headers: construirCabecerasCors(origin) }
        );
      }
    } else {
      const tieneCookieSesion = Boolean(
        request.cookies?.get(AUTH_COOKIE_NAME)?.value?.trim() ||
          request.cookies?.get(TERRENO_AUTH_COOKIE_NAME)?.value?.trim()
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
          void registrarAuditoriaSeguridad({
            evento: "CSRF_RECHAZADO",
            severidad: "WARN",
            ruta: request.nextUrl.pathname,
            metodo: request.method,
            codigoHttp: 403,
            detalle: { motivo: "sec-fetch-site cross-site", origin: origin ?? null },
          });
          void registrarEventoAnomalia({
            tipo: "auth_denied",
            clave: request.headers.get("x-real-ip") ?? "csrf",
          });
          return NextResponse.json(
            { error: "Solicitud bloqueada por política CSRF (cross-site)." },
            { status: 403, headers: construirCabecerasCors(origin) }
          );
        }

        const origenValidar =
          origin ?? extraerOrigenDesdeReferer(request.headers.get("referer"));
        if (
          !origenValidar ||
          (!esOrigenPermitido(origenValidar) && !esOrigenMismoHost(origenValidar, request))
        ) {
          logSeguridad("WARN", "CSRF_RECHAZADO", {
            ruta: request.nextUrl.pathname,
            metodo: request.method,
            motivo: origenValidar ? "origen_no_autorizado" : "sin_origin_ni_referer",
            origin: origenValidar ?? null,
          });
          void registrarAuditoriaSeguridad({
            evento: "CSRF_RECHAZADO",
            severidad: "WARN",
            ruta: request.nextUrl.pathname,
            metodo: request.method,
            codigoHttp: 403,
            detalle: {
              motivo: origenValidar ? "origen_no_autorizado" : "sin_origin_ni_referer",
              origin: origenValidar ?? null,
            },
          });
          void registrarEventoAnomalia({
            tipo: "auth_denied",
            clave: request.headers.get("x-real-ip") ?? "csrf",
          });
          return NextResponse.json(
            { error: "Origen de solicitud no autorizado o ausente por política CSRF." },
            { status: 403, headers: construirCabecerasCors(origin) }
          );
        }
      }
    }
  }

  const response = NextResponse.next();
  const headers = construirCabecerasCors(origin);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    !response.headers.has("Cache-Control")
  ) {
    response.headers.set("Cache-Control", "no-store");
  }

  return response;
}

export default proxy;

export const config = {
  matcher: ["/api/:path*", "/openapi.json", "/uploads/:path*"],
};
