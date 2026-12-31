import { NextRequest, NextResponse } from "next/server";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { UnauthorizedError } from "@/modules/seguridad/errors";
import {
  CrearNotificacionUsuarioSchema,
  ListarNotificacionesQuerySchema,
} from "@/modules/notificaciones/notificacion-operativa.schema";
import {
  crearNotificacionUsuarioService,
  listarNotificacionesUsuarioService,
} from "@/modules/notificaciones/notificacion-operativa.service";

export async function GET(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    if (!usuarioId) {
      return NextResponse.json({ message: "No autenticado." }, { status: 401 });
    }

    const ip = obtenerIpCliente(req);
    const rl = await verificarRateLimit({
      clave: `notif-create:${usuarioId}:${ip}`,
      limite: 30,
      ventanaSegundos: 60,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { message: "Límite de creación de notificaciones excedido." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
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

export async function POST(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    if (!usuarioId) {
      return NextResponse.json({ message: "No autenticado." }, { status: 401 });
    }

    const ip = obtenerIpCliente(req);
    const rl = await verificarRateLimit({
      clave: `notif-create:${usuarioId}:${ip}`,
      limite: 30,
      ventanaSegundos: 60,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { message: "Límite de creación de notificaciones excedido." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ message: "Cuerpo JSON inválido." }, { status: 400 });
    }

    const parsed = CrearNotificacionUsuarioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Datos de notificación inválidos.", errors: parsed.error.issues },
        { status: 400 }
      );
    }

    const resultado = await crearNotificacionUsuarioService(usuarioId, parsed.data);
    return NextResponse.json(resultado, { status: resultado.duplicada ? 200 : 201 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    console.error("Error en POST /api/notificaciones:", error);
    return NextResponse.json({ message: "Error interno del servidor." }, { status: 500 });
  }
}
