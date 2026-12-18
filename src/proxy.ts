import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  CABECERAS_SEGURIDAD_HTTP,
  construirCabecerasCors,
  esOrigenPermitido,
} from "@/lib/security/cors";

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
