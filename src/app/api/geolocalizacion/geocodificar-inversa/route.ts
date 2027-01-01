import { NextRequest, NextResponse } from "next/server";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import { GeocodificarInversaQuerySchema } from "@/modules/geolocalizacion/geocoding.schema";
import { geocodificarCoordenadasInversa } from "@/modules/geolocalizacion/geocoding.service";

/**
 * GET /api/geolocalizacion/geocodificar-inversa
 * Endpoint público para resolver coordenadas WGS84 a una dirección legible en Valdivia.
 */
export async function GET(request: NextRequest) {
  const ip = obtenerIpCliente(request);
  const rateLimit = await verificarRateLimit({
    clave: `geolocalizacion:geocodificar-inversa:ip:${ip}`,
    limite: 30,
    ventanaSegundos: 60,
  });

  if (!rateLimit.permitido) {
    return NextResponse.json(
      {
        message:
          "Demasiadas consultas de ubicación. Intenta nuevamente en unos segundos.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.reintentarEnSegundos) },
      }
    );
  }

  try {
    const validacion = GeocodificarInversaQuerySchema.safeParse({
      latitud: request.nextUrl.searchParams.get("latitud") ?? "",
      longitud: request.nextUrl.searchParams.get("longitud") ?? "",
    });

    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Coordenadas inválidas para geocodificación inversa.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join(".") || "query",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = await geocodificarCoordenadasInversa(
      validacion.data.latitud,
      validacion.data.longitud
    );
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    console.error(
      "[GET /api/geolocalizacion/geocodificar-inversa] Error:",
      error
    );
    return NextResponse.json(
      { message: "Error interno al resolver la dirección desde coordenadas." },
      { status: 500 }
    );
  }
}
