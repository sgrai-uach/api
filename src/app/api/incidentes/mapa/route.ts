import { NextRequest, NextResponse } from "next/server";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_KANBAN_INCIDENTES } from "@/modules/seguridad/permisos.constants";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import { ListarIncidentesMapaQuerySchema } from "@/modules/incidentes/incidente-mapa.schema";
import { listarIncidentesMapaService } from "@/modules/incidentes/incidente-mapa.service";

/**
 * GET /api/incidentes/mapa
 *
 * Retorna los incidentes activos georreferenciados en formato GeoJSON FeatureCollection (EPSG:4326)
 * para el mapa interactivo del Centro de Incidentes. Requiere permiso `incidentes:kanban`.
 */
export async function GET(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    await verificarPermiso(usuarioId, PERMISO_KANBAN_INCIDENTES);

    const queryRaw = Object.fromEntries(req.nextUrl.searchParams.entries());
    const validacion = ListarIncidentesMapaQuerySchema.safeParse(queryRaw);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos para el mapa de incidentes.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join(".") || "query",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const geojson = await listarIncidentesMapaService(validacion.data);
    return NextResponse.json(geojson, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    console.error("[GET /api/incidentes/mapa] Error:", error);
    return NextResponse.json(
      { message: "Error interno al obtener la capa cartográfica de incidentes." },
      { status: 500 }
    );
  }
}
