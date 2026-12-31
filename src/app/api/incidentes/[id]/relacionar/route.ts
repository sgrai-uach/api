import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { db } from "@/lib/db";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { validarPertenenciaCuadrante } from "@/modules/seguridad/alcance-territorial.service";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
} from "@/modules/seguridad/permisos.constants";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import {
  crearRelacionIncidente,
  eliminarRelacionIncidente,
  listarIncidentesRelacionados,
} from "@/modules/incidentes/relacion.repository";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UuidSchema = z.string().uuid("El identificador debe ser un UUID válido");

const RelacionarInputSchema = z.object({
  incidenteDestinoId: z.string().uuid("El ID del incidente destino debe ser un UUID válido"),
  tipoRelacion: z.enum(["DUPLICADO", "RELACIONADO"]).default("RELACIONADO"),
  observacion: z.string().trim().max(500).optional(),
});

async function validarAccesoIncidenteRelacion(
  actor: Awaited<ReturnType<typeof verificarPermiso>>,
  incidenteId: string,
  metodo: string
) {
  const inc = await db
    .selectFrom("incidente")
    .select(["id", "cuadrante_id"])
    .where("id", "=", incidenteId)
    .executeTakeFirst();
  if (!inc) {
    return null;
  }
  await validarPertenenciaCuadrante(actor, inc.cuadrante_id, "el incidente solicitado", {
    ruta: `/api/incidentes/${incidenteId}/relacionar`,
    metodo,
    entidadId: incidenteId,
  });
  return inc;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idCheck = UuidSchema.safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ error: "El ID del incidente debe ser un UUID válido" }, { status: 400 });
    }

    const usuarioId = await extraerUsuarioId(request);
    const actor = await verificarPermiso(usuarioId, PERMISO_LEER_INCIDENTES);

    await validarAccesoIncidenteRelacion(actor, idCheck.data, "GET");

    const relaciones = await listarIncidentesRelacionados(idCheck.data);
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
    const idCheck = UuidSchema.safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ error: "El ID del incidente debe ser un UUID válido" }, { status: 400 });
    }

    const usuarioId = await extraerUsuarioId(request);
    const usuario = await verificarPermiso(usuarioId, PERMISO_KANBAN_INCIDENTES);

    const body = await request.json();
    const parsed = RelacionarInputSchema.parse(body);

    await validarAccesoIncidenteRelacion(usuario, idCheck.data, "POST");
    await validarAccesoIncidenteRelacion(usuario, parsed.incidenteDestinoId, "POST");

    const relacion = await crearRelacionIncidente({
      incidenteOrigenId: idCheck.data,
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
    const idCheck = UuidSchema.safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ error: "El ID del incidente debe ser un UUID válido" }, { status: 400 });
    }

    const usuarioId = await extraerUsuarioId(request);
    const usuario = await verificarPermiso(usuarioId, PERMISO_KANBAN_INCIDENTES);

    const destinoId = request.nextUrl.searchParams.get("destinoId");
    const destinoCheck = UuidSchema.safeParse(destinoId);
    if (!destinoCheck.success) {
      return NextResponse.json({ error: "Debe indicar un destinoId UUID válido" }, { status: 400 });
    }

    await validarAccesoIncidenteRelacion(usuario, idCheck.data, "DELETE");
    await validarAccesoIncidenteRelacion(usuario, destinoCheck.data, "DELETE");

    const eliminado = await eliminarRelacionIncidente(idCheck.data, destinoCheck.data);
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
