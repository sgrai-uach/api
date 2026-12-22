import { NextRequest, NextResponse } from "next/server";
import { ListarLimitesCuadrantesQuerySchema } from "@/modules/geolocalizacion/cuadrante.schema";
import { listarLimitesCuadrantesService } from "@/modules/geolocalizacion/cuadrante.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/cuadrantes/limites
 *
 * Retorna los cuadrantes límite (GeoJSON EPSG:4326), color y textura de los cuadrantes
 * activos. Accesible para todos los mapas del sistema (incluyendo portal ciudadano y terreno).
 *
 * El conteo `incidentesActivosCount` solo se calcula y expone cuando `incluirConteoIncidentes=true`
 * y el solicitante posee un JWT válido con permiso operativo (`geolocalizacion:mapa:leer`,
 * `incidentes:kanban`, `incidentes:leer` o rol Administrador).
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const queryRaw: Record<string, string> = {};
    const cuadranteId = searchParams.get("cuadranteId");
    const incluirConteoParam = searchParams.get("incluirConteoIncidentes");

    if (cuadranteId && cuadranteId.trim() !== "") {
      queryRaw.cuadranteId = cuadranteId.trim();
    }
    if (incluirConteoParam === "true" || incluirConteoParam === "false") {
      queryRaw.incluirConteoIncidentes = incluirConteoParam;
    }

    const parsed = ListarLimitesCuadrantesQuerySchema.safeParse(queryRaw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos.",
          errors: parsed.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    let puedeVerConteo = false;
    if (parsed.data.incluirConteoIncidentes) {
      try {
        const usuarioId = await extraerUsuarioId(req);
        await verificarAlgunPermiso(usuarioId, [
          PERMISO_VER_MAPA,
          PERMISO_KANBAN_INCIDENTES,
          PERMISO_LEER_INCIDENTES,
        ]);
        puedeVerConteo = true;
      } catch {
        puedeVerConteo = false;
      }
    }

    const respuesta = await listarLimitesCuadrantesService(parsed.data, {
      incluirConteoIncidentes: puedeVerConteo,
    });

    return NextResponse.json(respuesta, { status: 200 });
  } catch (error) {
    console.error("Error en GET /api/cuadrantes/limites:", error);
    return NextResponse.json(
      { message: "Error interno al obtener los límites territoriales de cuadrantes." },
      { status: 500 }
    );
  }
}
