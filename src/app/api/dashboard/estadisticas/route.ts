import { NextRequest, NextResponse } from "next/server";
import { DashboardEstadisticasQuerySchema } from "@/modules/reporteria-y-analitica/dashboard-estadisticas.schema";
import { normalizarQueryParams } from "@/lib/shared/supervisor-filters.schema";
import { obtenerDashboardEstadisticasService } from "@/modules/reporteria-y-analitica/dashboard-estadisticas.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_DASHBOARD_ESTADISTICAS_LEER } from "@/modules/seguridad/permisos.constants";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";

/**
 * GET /api/dashboard/estadisticas
 *
 * Retorna métricas agregadas de gestión (consumo de inventario y alertas BAJO_STOCK,
 * incidentes mensuales por estado y tipología, y tiempos promedio de respuesta/resolución
 * por delegación municipal). Requiere permiso RBAC `dashboard:estadisticas:leer`.
 */
export async function GET(request: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(request);
    if (!usuarioId) {
      return NextResponse.json(
        { message: "Se requiere cabecera de autenticación Authorization: Bearer <token>." },
        { status: 401 }
      );
    }

    await verificarPermiso(usuarioId, PERMISO_DASHBOARD_ESTADISTICAS_LEER);

    const queryRaw = normalizarQueryParams(request.nextUrl.searchParams);
    const validacion = DashboardEstadisticasQuerySchema.safeParse(queryRaw);

    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const respuesta = await obtenerDashboardEstadisticasService(validacion.data);
    return NextResponse.json(respuesta, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/dashboard/estadisticas:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al calcular estadísticas del dashboard." },
      { status: 500 }
    );
  }
}
