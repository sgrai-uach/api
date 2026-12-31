import { NextRequest, NextResponse } from "next/server";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import { normalizarQueryParams } from "@/lib/shared/supervisor-filters.schema";
import { verificarLeerAuditoriaSistema } from "@/modules/seguridad/auth.guard";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { ExportarAuditoriaQuerySchema } from "@/modules/sistema/auditoria.schema";
import { auditoriaService } from "@/modules/sistema/auditoria.service";

/**
 * GET /api/sistema/auditoria/exportar
 *
 * Exporta en CSV (máximo 5.000 registros) los eventos de auditoría filtrados.
 * Requiere perfil Administrador o permiso `sistema:auditoria:leer`.
 */
export async function GET(request: NextRequest) {
  try {
    const usuario = await verificarLeerAuditoriaSistema(request);
    const ip = obtenerIpCliente(request);
    const rl = await verificarRateLimit({
      clave: `audit-export:${usuario.id}:${ip}`,
      limite: 5,
      ventanaSegundos: 300,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { error: "Límite de exportaciones de auditoría excedido. Intente más tarde." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
    }

    const queryRaw = normalizarQueryParams(request.nextUrl.searchParams);
    const validacion = ExportarAuditoriaQuerySchema.safeParse(queryRaw);

    if (!validacion.success) {
      return NextResponse.json(
        {
          error:
            validacion.error.issues[0]?.message ||
            "Parámetros de exportación inválidos para auditoría.",
          detalles: validacion.error.issues,
        },
        { status: 400 }
      );
    }

    const { buffer, filename } = await auditoriaService.exportarAuditoriaCsv(
      validacion.data,
      usuario,
      {
        ip: obtenerIpCliente(request),
        userAgent: request.headers.get("user-agent"),
      }
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/sistema/auditoria/exportar:", error);
    return NextResponse.json(
      { error: "Error interno al exportar la auditoría." },
      { status: 500 }
    );
  }
}
