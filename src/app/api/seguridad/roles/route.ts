import { NextRequest, NextResponse } from "next/server";
import { verificarAdministrador, verificarCrearRol } from "@/modules/seguridad/auth.guard";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { obtenerIpCliente } from "@/lib/security/rate-limit";
import { CrearRolInputSchema } from "@/modules/seguridad/schema";
import { seguridadService } from "@/modules/seguridad/service";

/**
 * GET /api/seguridad/roles
 *
 * Retorna el listado completo de perfiles/roles registrados en el sistema
 * y las acciones/permisos a los que cada uno tiene acceso.
 *
 * Criterio de seguridad: Accesible única y exclusivamente por Administradores.
 */
export async function GET(request: NextRequest) {
  try {
    await verificarAdministrador(request);

    const resultado = await seguridadService.listarRoles();
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/seguridad/roles:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al consultar roles y permisos" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/seguridad/roles
 *
 * Crea un nuevo rol personalizado con sus permisos iniciales.
 * Requiere perfil Administrador o permiso `seguridad:roles:crear`.
 */
export async function POST(request: NextRequest) {
  try {
    const usuario = await verificarCrearRol(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser un JSON válido." },
        { status: 400 }
      );
    }

    const parsed = CrearRolInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos inválidos para crear el rol.",
          detalles: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await seguridadService.crearRol(parsed.data, usuario, {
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

    console.error("Error en POST /api/seguridad/roles:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al crear el rol" },
      { status: 500 }
    );
  }
}
