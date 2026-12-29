import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import {
  PERMISO_SOLICITUDES_APOYO_CREAR,
  PERMISO_SOLICITUDES_APOYO_GESTIONAR,
} from "@/modules/seguridad/permisos.constants";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { CerrarSolicitudApoyoSchema } from "@/modules/solicitudes-apoyo/solicitud-apoyo.schema";
import { cerrarSolicitudApoyoService } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarAlgunPermiso(usuarioId, [
      PERMISO_SOLICITUDES_APOYO_GESTIONAR,
      PERMISO_SOLICITUDES_APOYO_CREAR,
    ]);

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ message: "ID de solicitud inválido." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = CerrarSolicitudApoyoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Datos inválidos para cerrar la solicitud de apoyo.",
          errors: parsed.error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = await cerrarSolicitudApoyoService(id, parsed.data, actor);
    return NextResponse.json(
      {
        message: "Solicitud de apoyo cerrada y retorno de recursos procesado.",
        data,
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
    if (error instanceof ConflictError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    console.error("Error en POST /api/solicitudes-apoyo/[id]/cerrar:", error);
    return NextResponse.json(
      { message: "Error interno al cerrar solicitud de apoyo." },
      { status: 500 }
    );
  }
}
