import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_SOLICITUDES_APOYO_GESTIONAR } from "@/modules/seguridad/permisos.constants";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { AprobarSolicitudApoyoSchema } from "@/modules/solicitudes-apoyo/solicitud-apoyo.schema";
import { aprobarSolicitudApoyoService } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";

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

    const parsed = AprobarSolicitudApoyoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Datos inválidos para aprobar la solicitud.",
          errors: parsed.error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = await aprobarSolicitudApoyoService(id, parsed.data, actor);
    return NextResponse.json(
      {
        message: "Solicitud aprobada y asignación temporal registrada exitosamente.",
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
    console.error("Error en POST /api/solicitudes-apoyo/[id]/aprobar:", error);
    return NextResponse.json(
      { message: "Error interno al aprobar solicitud de apoyo." },
      { status: 500 }
    );
  }
}
