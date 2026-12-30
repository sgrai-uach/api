import { NextRequest, NextResponse } from "next/server";
import { verificarLeerAuditoriaSistema } from "@/modules/seguridad/auth.guard";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { auditoriaService } from "@/modules/sistema/auditoria.service";

/**
 * GET /api/sistema/auditoria/filtros
 *
 * Retorna opciones de módulos, acciones, severidades, eventos y usuarios para filtros.
 * Requiere perfil Administrador o permiso `sistema:auditoria:leer`.
 */
export async function GET(request: NextRequest) {
  try {
    await verificarLeerAuditoriaSistema(request);
    const resultado = await auditoriaService.obtenerOpcionesFiltros();
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/sistema/auditoria/filtros:", error);
    return NextResponse.json(
      { error: "Error interno al consultar los filtros de auditoría." },
      { status: 500 }
    );
  }
}
