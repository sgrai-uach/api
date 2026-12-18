import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  actualizarEventoAtpService,
  eliminarEventoAtpService,
  obtenerEventoAtpDetalleService,
} from "@/modules/eventos-atp/evento-atp.service";
import { ActualizarEventoAtpInputSchema } from "@/modules/eventos-atp/evento-atp.schema";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";

const UuidParamSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/eventos-atp/{id}
 * Detalle de un Evento ATP con sus entidades vinculadas (H60).
 */
export async function GET(req: NextRequest, props: RouteContext) {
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

    const { id } = await props.params;
    const validacion = UuidParamSchema.safeParse(id);

    if (!validacion.success) {
      return NextResponse.json(
        {
          message:
            "El identificador del Evento ATP proporcionado no es un UUID válido.",
        },
        { status: 400 }
      );
    }

    const detalle = await obtenerEventoAtpDetalleService(validacion.data, usuarioId);

    return NextResponse.json(
      {
        message: "Evento ATP obtenido exitosamente.",
        data: detalle,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    console.error("Error al obtener Evento ATP:", error);
    return NextResponse.json(
      {
        message:
          "Error interno del servidor al procesar el detalle del Evento ATP.",
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/eventos-atp/{id}
 * Edita un Evento ATP y permite decretar su cierre oficial (H64).
 *
 * - Requiere el permiso eventos_atp:editar o rol Administrador.
 * - Acepta una actualización parcial de datos, delegaciones y estado.
 * - Solo permite la transición ACTIVO -> FINALIZADO.
 * - Al finalizar exige la fecha real de término.
 */
export async function PATCH(req: NextRequest, props: RouteContext) {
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

    const { id } = await props.params;
    const validacionId = UuidParamSchema.safeParse(id);

    if (!validacionId.success) {
      return NextResponse.json(
        {
          message:
            "El identificador del Evento ATP proporcionado no es un UUID válido.",
          errors: validacionId.error.issues.map((issue) => ({
            campo: "id",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          message: "El cuerpo de la solicitud (payload JSON) es requerido.",
        },
        { status: 400 }
      );
    }

    const validacion = ActualizarEventoAtpInputSchema.safeParse(body);

    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Datos de entrada inválidos para editar el Evento ATP.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const eventoActualizado = await actualizarEventoAtpService(
      validacionId.data,
      validacion.data,
      usuarioId
    );

    return NextResponse.json(
      {
        message: "Evento ATP actualizado exitosamente.",
        data: eventoActualizado,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    if (error instanceof BadRequestError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    if (error instanceof ConflictError) {
      return NextResponse.json(
        {
          statusCode: 409,
          error: "Conflict",
          codigo: error.codigo,
          message: error.message,
          detalles: error.detalles,
        },
        { status: 409 }
      );
    }

    console.error("Error al editar el Evento ATP:", error);
    return NextResponse.json(
      {
        message:
          "Error interno del servidor al procesar la edición del Evento ATP.",
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/eventos-atp/{id}
 * Aplica la baja lógica de un Evento ATP (H63).
 *
 * - Requiere rol Administrador o el permiso eventos_atp:eliminar.
 * - Rechaza con 409 Conflict si existen incidentes, prevenciones,
 *   recuperaciones o misiones activas vinculadas.
 * - Preserva los registros históricos y sus vínculos al Evento ATP.
 */
export async function DELETE(req: NextRequest, props: RouteContext) {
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

    const { id } = await props.params;
    const validacion = UuidParamSchema.safeParse(id);

    if (!validacion.success) {
      return NextResponse.json(
        {
          message:
            "El identificador del Evento ATP proporcionado no es un UUID válido.",
        },
        { status: 400 }
      );
    }

    const resultado = await eliminarEventoAtpService(validacion.data, usuarioId);

    return NextResponse.json(resultado, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    if (error instanceof ConflictError) {
      return NextResponse.json(
        {
          statusCode: 409,
          error: "Conflict",
          codigo: error.codigo,
          message: error.message,
          detalles: error.detalles,
        },
        { status: 409 }
      );
    }

    console.error("Error al dar de baja el Evento ATP:", error);
    return NextResponse.json(
      {
        message:
          "Error interno del servidor al procesar la baja del Evento ATP.",
      },
      { status: 500 }
    );
  }
}
