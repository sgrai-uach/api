import { NextRequest, NextResponse } from "next/server";
import {
  verificarAccesoRoles,
  verificarEliminarRol,
  verificarGestionRoles,
} from "@/modules/seguridad/auth.guard";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { obtenerIpCliente } from "@/lib/security/rate-limit";
import {
  ActualizarRolInputSchema,
  RolIdParamSchema,
} from "@/modules/seguridad/schema";
import { seguridadService } from "@/modules/seguridad/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/seguridad/roles/[id]
 *
 * Retorna el detalle interactivo de un rol específico con todos sus permisos asignados.
 *
 * Criterio de seguridad: Accesible única y exclusivamente por Administradores.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    await verificarAccesoRoles(request);
    const { id } = await context.params;

    const idValidation = RolIdParamSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        {
          error: "El identificador de rol proporcionado no es un UUID válido.",
          detalles: idValidation.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await seguridadService.obtenerDetalleRol(idValidation.data);
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error en GET /api/seguridad/roles/[id]:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al consultar el detalle del perfil" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/seguridad/roles/[id]
 *
 * Elimina un rol del sistema (excepto Administrador o roles con usuarios asignados).
 * Requiere perfil Administrador o permiso `seguridad:roles:eliminar`.
 */
export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const usuario = await verificarEliminarRol(request);
    const { id } = await context.params;

    const idValidation = RolIdParamSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        {
          error: "El identificador de rol proporcionado no es un UUID válido.",
          detalles: idValidation.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await seguridadService.eliminarRol(idValidation.data, usuario, {
      ip: obtenerIpCliente(request),
      userAgent: request.headers.get("user-agent"),
    });
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error en DELETE /api/seguridad/roles/[id]:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al eliminar el perfil" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/seguridad/roles/[id]
 *
 * Actualiza el alcance territorial (`esGlobal`) de un rol personalizado existente.
 * Criterio de seguridad: Accesible únicamente por Administradores.
 */
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const usuario = await verificarGestionRoles(request);
    const { id } = await context.params;

    const idValidation = RolIdParamSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        {
          error: "El identificador de rol proporcionado no es un UUID válido.",
          detalles: idValidation.error.issues,
        },
        { status: 400 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 }
      );
    }

    const bodyValidation = ActualizarRolInputSchema.safeParse(body);
    if (!bodyValidation.success) {
      return NextResponse.json(
        {
          error: "Datos inválidos para actualizar el alcance del rol.",
          detalles: bodyValidation.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await seguridadService.actualizarAlcanceRol(
      idValidation.data,
      bodyValidation.data,
      usuario,
      {
        ip: obtenerIpCliente(request),
        userAgent: request.headers.get("user-agent"),
      }
    );

    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ConflictError) {
      return NextResponse.json(
        {
          error: error.message,
          codigo: error.codigo,
          ...(error.detalles ?? {}),
        },
        { status: 409 }
      );
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error en PATCH /api/seguridad/roles/[id]:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al actualizar el alcance del rol" },
      { status: 500 }
    );
  }
}

