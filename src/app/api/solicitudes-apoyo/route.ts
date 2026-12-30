import { NextRequest, NextResponse } from "next/server";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import {
  PERMISO_SOLICITUDES_APOYO_CREAR,
  PERMISO_SOLICITUDES_APOYO_LEER,
} from "@/modules/seguridad/permisos.constants";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import {
  CrearSolicitudApoyoSchema,
  ListarSolicitudesApoyoQuerySchema,
} from "@/modules/solicitudes-apoyo/solicitud-apoyo.schema";
import {
  crearSolicitudApoyoService,
  listarSolicitudesApoyoService,
} from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";

export async function GET(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarPermiso(usuarioId, PERMISO_SOLICITUDES_APOYO_LEER);

    const searchParams = req.nextUrl.searchParams;
    const raw: Record<string, string> = {};
    searchParams.forEach((v, k) => {
      if (v !== "") raw[k] = v;
    });

    const parsed = ListarSolicitudesApoyoQuerySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos.",
          errors: parsed.error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const resultado = await listarSolicitudesApoyoService(parsed.data, actor);
    return NextResponse.json(resultado, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    console.error("Error en GET /api/solicitudes-apoyo:", error);
    return NextResponse.json(
      { message: "Error interno al listar solicitudes de apoyo." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarPermiso(usuarioId, PERMISO_SOLICITUDES_APOYO_CREAR);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 }
      );
    }

    const parsed = CrearSolicitudApoyoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Datos inválidos para generar la solicitud de apoyo.",
          errors: parsed.error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const solicitud = await crearSolicitudApoyoService(parsed.data, actor);
    return NextResponse.json(
      {
        message: "Solicitud de apoyo enviada exitosamente.",
        data: solicitud,
      },
      { status: 201 }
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
    console.error("Error en POST /api/solicitudes-apoyo:", error);
    return NextResponse.json(
      { message: "Error interno al crear solicitud de apoyo." },
      { status: 500 }
    );
  }
}
