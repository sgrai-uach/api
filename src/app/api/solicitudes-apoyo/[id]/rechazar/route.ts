import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_SOLICITUDES_APOYO_GESTIONAR } from "@/modules/seguridad/permisos.constants";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { RechazarSolicitudApoyoSchema } from "@/modules/solicitudes-apoyo/solicitud-apoyo.schema";
import { rechazarSolicitudApoyoService } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarPermiso(usuarioId, PERMISO_SOLICITUDES_APOYO_GESTIONAR);

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ message: "ID de solicitud inválido." }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 }
      );
    }

    const parsed = RechazarSolicitudApoyoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Debe indicar un motivo de rechazo válido (mínimo 10 caracteres).",
          errors: parsed.error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = await rechazarSolicitudApoyoService(id, parsed.data, actor);
    return NextResponse.json(
      {
        message: "Solicitud rechazada y motivo registrado.",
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
    console.error("Error en POST /api/solicitudes-apoyo/[id]/rechazar:", error);
    return NextResponse.json(
      { message: "Error interno al rechazar solicitud de apoyo." },
      { status: 500 }
    );
  }
}
