import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import {
  crearRelacionIncidente,
  eliminarRelacionIncidente,
  listarIncidentesRelacionados,
} from "@/modules/incidentes/relacion.repository";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const RelacionarInputSchema = z.object({
  incidenteDestinoId: z.string().uuid("El ID del incidente destino debe ser un UUID válido"),
  tipoRelacion: z.enum(["DUPLICADO", "RELACIONADO"]).default("RELACIONADO"),
  observacion: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const usuarioId = await extraerUsuarioId(request);
    await verificarPermiso(usuarioId, "incidentes:leer");

    const relaciones = await listarIncidentesRelacionados(id);
    return NextResponse.json({ data: relaciones });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error en GET /api/incidentes/[id]/relacionar:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const usuarioId = await extraerUsuarioId(request);
    const usuario = await verificarPermiso(usuarioId, "incidentes:leer");

    const body = await request.json();
    const parsed = RelacionarInputSchema.parse(body);

    const relacion = await crearRelacionIncidente({
      incidenteOrigenId: id,
      incidenteDestinoId: parsed.incidenteDestinoId,
      tipoRelacion: parsed.tipoRelacion,
      observacion: parsed.observacion,
      creadoPorId: usuario.id,
    });

    return NextResponse.json({ mensaje: "Incidentes relacionados correctamente", data: relacion }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Datos inválidos", detalles: error.issues }, { status: 400 });
    }
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof Error && error.message === "NO_MISMO_INCIDENTE") {
      return NextResponse.json({ error: "No es posible relacionar un incidente consigo mismo" }, { status: 400 });
    }
    if (error instanceof Error && error.message === "INCIDENTE_NOT_FOUND") {
      return NextResponse.json({ error: "Uno o ambos incidentes no existen" }, { status: 404 });
    }
    console.error("Error en POST /api/incidentes/[id]/relacionar:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const usuarioId = await extraerUsuarioId(request);
    await verificarPermiso(usuarioId, "incidentes:leer");

    const destinoId = request.nextUrl.searchParams.get("destinoId");
    if (!destinoId) {
      return NextResponse.json({ error: "Debe indicar destinoId" }, { status: 400 });
    }

    const eliminado = await eliminarRelacionIncidente(id, destinoId);
    if (!eliminado) {
      return NextResponse.json({ error: "Relación no encontrada" }, { status: 404 });
    }

    return NextResponse.json({ mensaje: "Relación eliminada correctamente" });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error en DELETE /api/incidentes/[id]/relacionar:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
