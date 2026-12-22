import { NextRequest, NextResponse } from "next/server";
import {
  verificarEditarConfiguracionSistema,
  verificarLeerConfiguracionSistema,
} from "@/modules/seguridad/auth.guard";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { obtenerIpCliente } from "@/lib/security/rate-limit";
import { CrearTipoAfectacionInputSchema } from "@/modules/sistema/schema";
import { sistemaService } from "@/modules/sistema/service";

/**
 * GET /api/sistema/tipos-afectacion
 *
 * Lista todos los tipos de afectación (activos e inactivos) para su administración.
 */
export async function GET(request: NextRequest) {
  try {
    await verificarLeerConfiguracionSistema(request);
    const resultado = await sistemaService.listarTiposAfectacion();
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/sistema/tipos-afectacion:", error);
    return NextResponse.json(
      { error: "Error interno al consultar los tipos de afectación." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/sistema/tipos-afectacion
 *
 * Crea un nuevo tipo de afectación en el catálogo oficial.
 */
export async function POST(request: NextRequest) {
  try {
    const usuario = await verificarEditarConfiguracionSistema(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser un JSON válido." },
        { status: 400 }
      );
    }

    const parsed = CrearTipoAfectacionInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos inválidos para crear el tipo de afectación.",
          detalles: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await sistemaService.crearTipoAfectacion(parsed.data, usuario, {
      ip: obtenerIpCliente(request),
      userAgent: request.headers.get("user-agent"),
    });
    return NextResponse.json(resultado, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof ConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error en POST /api/sistema/tipos-afectacion:", error);
    return NextResponse.json(
      { error: "Error interno al crear el tipo de afectación." },
      { status: 500 }
    );
  }
}
