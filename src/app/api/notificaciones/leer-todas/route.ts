import { NextRequest, NextResponse } from "next/server";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { UnauthorizedError } from "@/modules/seguridad/errors";
import { marcarTodasNotificacionesLeidasService } from "@/modules/notificaciones/notificacion-operativa.service";

export async function POST(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    if (!usuarioId) {
      return NextResponse.json({ message: "No autenticado." }, { status: 401 });
    }

    const resultado = await marcarTodasNotificacionesLeidasService(usuarioId);
    return NextResponse.json(resultado, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    console.error("Error en POST /api/notificaciones/leer-todas:", error);
    return NextResponse.json({ message: "Error interno del servidor." }, { status: 500 });
  }
}
