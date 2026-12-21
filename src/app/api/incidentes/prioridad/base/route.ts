import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { DatosGrupoFamiliarSchema } from "@/modules/incidentes/aviso-incidente.schema";
import { calcularPrioridadBaseGrupoFamiliar } from "@/modules/incidentes/prioridad-base.utils";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { UnauthorizedError } from "@/modules/seguridad/errors";

/**
 * POST /api/incidentes/prioridad/base
 * Calcula el puntaje y prioridad base automática en Call Center según grupo familiar.
 */
export async function POST(request: NextRequest) {
  try {
    await extraerUsuarioId(request);
    const body = await request.json();
    const datos = DatosGrupoFamiliarSchema.parse(body);
    const resultado = calcularPrioridadBaseGrupoFamiliar(datos);
    return NextResponse.json(resultado);
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Datos de grupo familiar inválidos", detalles: error.issues }, { status: 400 });
    }
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
