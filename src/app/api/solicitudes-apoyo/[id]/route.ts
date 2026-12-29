import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_SOLICITUDES_APOYO_LEER } from "@/modules/seguridad/permisos.constants";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { obtenerSolicitudApoyoDetalleService } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarPermiso(usuarioId, PERMISO_SOLICITUDES_APOYO_LEER);

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ message: "ID de solicitud inválido." }, { status: 400 });
    }

    const data = await obtenerSolicitudApoyoDetalleService(id, actor);
    return NextResponse.json({ data }, { status: 200 });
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
    console.error("Error en GET /api/solicitudes-apoyo/[id]:", error);
    return NextResponse.json(
      { message: "Error interno al obtener solicitud de apoyo." },
      { status: 500 }
    );
  }
}
