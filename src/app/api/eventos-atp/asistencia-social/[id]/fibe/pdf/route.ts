import { NextRequest, NextResponse } from "next/server";
import { EventoAsistenciaSocialIdParamSchema } from "@/modules/eventos-atp/asistencia-social.schema";
import {
  exportarFichaFibePdfService,
  EventoAsistenciaSocialNotFoundError,
  FichaFibeNoRegistradaError,
} from "@/modules/eventos-atp/asistencia-social.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/auth.errors";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";

/**
 * GET /api/eventos-atp/asistencia-social/[id]/fibe/pdf
 * Descarga en formato PDF oficial la Ficha Básica de Emergencia (FIBE)
 * previamente registrada para un caso de asistencia social.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    if (!usuarioId) {
      return NextResponse.json(
        {
          message:
            "Se requiere cabecera de autenticación Authorization: Bearer <token>.",
        },
        { status: 401 }
      );
    }

    const ip = obtenerIpCliente(req);
    const rl = await verificarRateLimit({
      clave: `fibe-pdf:${usuarioId}:${ip}`,
      limite: 20,
      ventanaSegundos: 300,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { message: "Límite de descargas de Fichas FIBE excedido. Intente más tarde." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
    }

    const params = await context.params;
    const validacionParams = EventoAsistenciaSocialIdParamSchema.safeParse(params);
    if (!validacionParams.success) {
      return NextResponse.json(
        {
          message: "Identificador de evento de asistencia social inválido.",
          errors: validacionParams.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const resultado = await exportarFichaFibePdfService(
      validacionParams.data.id,
      usuarioId,
      { ip, userAgent: req.headers.get("user-agent") }
    );

    return new NextResponse(new Uint8Array(resultado.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${resultado.nombreArchivo}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    if (error instanceof EventoAsistenciaSocialNotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    if (error instanceof FichaFibeNoRegistradaError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }

    console.error("Error al exportar PDF de Ficha FIBE:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al generar el PDF de la Ficha FIBE." },
      { status: 500 }
    );
  }
}
