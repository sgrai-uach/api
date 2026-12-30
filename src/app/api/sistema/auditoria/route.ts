import { NextRequest, NextResponse } from "next/server";
import { normalizarQueryParams } from "@/lib/shared/supervisor-filters.schema";
import { verificarLeerAuditoriaSistema } from "@/modules/seguridad/auth.guard";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { ListarAuditoriaQuerySchema } from "@/modules/sistema/auditoria.schema";
import { auditoriaService } from "@/modules/sistema/auditoria.service";

/**
 * GET /api/sistema/auditoria
 *
 * Lista los eventos de auditoría del sistema de forma paginada y filtrable.
 * Requiere perfil Administrador o permiso `sistema:auditoria:leer`.
 */
export async function GET(request: NextRequest) {
  try {
    await verificarLeerAuditoriaSistema(request);

    const queryRaw = normalizarQueryParams(request.nextUrl.searchParams);
    const validacion = ListarAuditoriaQuerySchema.safeParse(queryRaw);

    if (!validacion.success) {
      return NextResponse.json(
        {
          error:
            validacion.error.issues[0]?.message ||
            "Parámetros de consulta inválidos para auditoría.",
          detalles: validacion.error.issues,
        },
        { status: 400 }
      );
    }

    const resultado = await auditoriaService.listarAuditoria(validacion.data);
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/sistema/auditoria:", error);
    return NextResponse.json(
      { error: "Error interno al consultar el registro de auditoría." },
      { status: 500 }
    );
  }
}
