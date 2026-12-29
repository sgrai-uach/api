import { NextRequest, NextResponse } from "next/server";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { UnauthorizedError } from "@/modules/seguridad/errors";
import { ListarNotificacionesQuerySchema } from "@/modules/notificaciones/notificacion-operativa.schema";
import { listarNotificacionesUsuarioService } from "@/modules/notificaciones/notificacion-operativa.service";

export async function GET(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    if (!usuarioId) {
      return NextResponse.json({ message: "No autenticado." }, { status: 401 });
    }

    const searchParams = req.nextUrl.searchParams;
    const raw: Record<string, string> = {};
    if (searchParams.has("soloNoLeidas")) raw.soloNoLeidas = searchParams.get("soloNoLeidas") ?? "";
    if (searchParams.has("limit")) raw.limit = searchParams.get("limit") ?? "";

    const parsed = ListarNotificacionesQuerySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Parámetros inválidos.", errors: parsed.error.issues },
        { status: 400 }
      );
    }

    const resultado = await listarNotificacionesUsuarioService(usuarioId, parsed.data);
    return NextResponse.json(resultado, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    console.error("Error en GET /api/notificaciones:", error);
    return NextResponse.json({ message: "Error interno del servidor." }, { status: 500 });
  }
}
