import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consultarAvisoPorSeguimiento } from "@/modules/incidentes/aviso-incidente.service";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";

const CodigoSeguimientoSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9-]{6,20}$/i, "Formato de código de seguimiento inválido.");

interface RouteContext {
  params: Promise<{ codigo: string }>;
}

export async function GET(req: NextRequest, props: RouteContext) {
  const ip = obtenerIpCliente(req);
  const rateLimit = await verificarRateLimit({
    clave: `seguimiento:ip:${ip}`,
    limite: 30,
    ventanaSegundos: 60,
  });
  if (!rateLimit.permitido) {
    return NextResponse.json(
      { message: "Demasiadas consultas de seguimiento. Intente nuevamente en un minuto." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.reintentarEnSegundos) },
      }
    );
  }

  try {
    const { codigo } = await props.params;
    if (!codigo || typeof codigo !== "string" || codigo.trim() === "") {
      return NextResponse.json(
        { message: "El código de seguimiento es obligatorio." },
        { status: 400 }
      );
    }
    const validacion = CodigoSeguimientoSchema.safeParse(codigo);
    if (!validacion.success) {
      return NextResponse.json(
        { message: "El código de seguimiento es inválido." },
        { status: 400 }
      );
    }

    const aviso = await consultarAvisoPorSeguimiento(validacion.data);

    if (!aviso) {
      return NextResponse.json(
        { message: "No se encontró ningún reporte asociado al código de seguimiento proporcionado." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        message: "Reporte encontrado exitosamente.",
        data: aviso,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error al consultar aviso por código:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al consultar el reporte de incidente." },
      { status: 500 }
    );
  }
}
