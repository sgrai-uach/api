import { NextRequest, NextResponse } from "next/server";
import { verificarEditarConfiguracionSistema } from "@/modules/seguridad/auth.guard";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { obtenerIpCliente } from "@/lib/security/rate-limit";
import {
  ActualizarCuadranteInputSchema,
  CuadranteIdParamSchema,
} from "@/modules/sistema/schema";
import { sistemaService } from "@/modules/sistema/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PATCH /api/sistema/cuadrantes/[id]
 * Actualiza metadatos, color, textura, estado o coordenadas de un cuadrante.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const usuario = await verificarEditarConfiguracionSistema(request);
    const { id } = await context.params;

    const idValidation = CuadranteIdParamSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        {
          error: "El identificador del cuadrante no es un UUID válido.",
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
        { error: "El cuerpo de la solicitud debe ser un JSON válido." },
        { status: 400 }
      );
    }

    const parsed = ActualizarCuadranteInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Datos inválidos para actualizar el cuadrante.",
          detalles: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await sistemaService.actualizarCuadrante(
      idValidation.data,
      parsed.data,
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
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error en PATCH /api/sistema/cuadrantes/[id]:", error);
    return NextResponse.json(
      { error: "Error interno al actualizar el cuadrante." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/sistema/cuadrantes/[id]
 * Elimina un cuadrante si no está referenciado por otros registros del sistema.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const usuario = await verificarEditarConfiguracionSistema(request);
    const { id } = await context.params;

    const idValidation = CuadranteIdParamSchema.safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        {
          error: "El identificador del cuadrante no es un UUID válido.",
          detalles: idValidation.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await sistemaService.eliminarCuadrante(
      idValidation.data,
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
      return NextResponse.json({ error: error.message }, { status: 409 });
    }

    console.error("Error en DELETE /api/sistema/cuadrantes/[id]:", error);
    return NextResponse.json(
      { error: "Error interno al eliminar el cuadrante." },
      { status: 500 }
    );
  }
}
