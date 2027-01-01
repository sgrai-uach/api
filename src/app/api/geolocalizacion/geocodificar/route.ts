import { NextRequest, NextResponse } from "next/server";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import { GeocodificarDireccionQuerySchema } from "@/modules/geolocalizacion/geocoding.schema";
import { geocodificarDireccionDetallada } from "@/modules/geolocalizacion/geocoding.service";

/**
 * GET /api/geolocalizacion/geocodificar
 * Endpoint público para resolver una dirección textual de Valdivia a coordenadas WGS84.
 */
export async function GET(request: NextRequest) {
  const ip = obtenerIpCliente(request);
  const rateLimit = await verificarRateLimit({
    clave: `geolocalizacion:geocodificar:ip:${ip}`,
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
    const validacion = GeocodificarDireccionQuerySchema.safeParse({
      direccion: request.nextUrl.searchParams.get("direccion") ?? "",
    });

    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetro de dirección inválido.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join(".") || "direccion",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = await geocodificarDireccionDetallada(validacion.data.direccion);
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/geolocalizacion/geocodificar] Error:", error);
    return NextResponse.json(
      { message: "Error interno al geocodificar la dirección." },
      { status: 500 }
    );
  }
}
