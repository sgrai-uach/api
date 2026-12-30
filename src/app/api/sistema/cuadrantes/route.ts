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
import { CrearCuadranteInputSchema } from "@/modules/sistema/schema";
import { sistemaService } from "@/modules/sistema/service";

/**
 * GET /api/sistema/cuadrantes
 * Lista todos los cuadrantes (activos e inactivos) para administración.
 */
export async function GET(request: NextRequest) {
  try {
    await verificarLeerConfiguracionSistema(request);
    const resultado = await sistemaService.listarCuadrantes();
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/sistema/cuadrantes:", error);
    return NextResponse.json(
      { error: "Error interno al consultar los cuadrantes." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/sistema/cuadrantes
 * Crea un nuevo cuadrante con su cuadrante (>= 4 coordenadas), color y textura.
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

    const parsed = CrearCuadranteInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Datos inválidos para crear el cuadrante.",
          detalles: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await sistemaService.crearCuadrante(parsed.data, usuario, {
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

    console.error("Error en POST /api/sistema/cuadrantes:", error);
    return NextResponse.json(
      { error: "Error interno al crear el cuadrante." },
      { status: 500 }
    );
  }
}
