import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { NotFoundError, UnauthorizedError } from "@/modules/seguridad/errors";
import { marcarNotificacionLeidaService } from "@/modules/notificaciones/notificacion-operativa.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    if (!usuarioId) {
      return NextResponse.json({ message: "No autenticado." }, { status: 401 });
    }

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ message: "ID de notificación inválido." }, { status: 400 });
    }

    const data = await marcarNotificacionLeidaService(id, usuarioId);
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }
    console.error("Error en PATCH /api/notificaciones/[id]/leer:", error);
    return NextResponse.json({ message: "Error interno del servidor." }, { status: 500 });
  }
}
