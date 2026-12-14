import type { NextRequest } from "next/server";
import { manejarGetCapaMapa } from "@/modules/geolocalizacion/mapa.route-helper";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";
import { ListarRecursosTerrenoMapaQuerySchema } from "@/modules/recursos-y-personal/terreno-mapa.schema";
import { listarRecursosTerrenoMapaService } from "@/modules/recursos-y-personal/terreno-mapa.service";

/**
 * GET /api/recursos/terreno/mapa
 *
 * Retorna patrullas verificadoras, cuadrillas operativas y asistentes sociales en terreno
 * en formato GeoJSON FeatureCollection (EPSG:4326) fusionando `personal.ultima_ubicacion`,
 * tablas de unidad y telemetría activa en Redis.
 * Accesible con permiso `incidentes:kanban` o `geolocalizacion:mapa:leer` (o rol Administrador).
 */
export async function GET(req: NextRequest) {
  return manejarGetCapaMapa({
    req,
    querySchema: ListarRecursosTerrenoMapaQuerySchema,
    permisosAceptados: [PERMISO_VER_MAPA, PERMISO_KANBAN_INCIDENTES],
    logContext: "GET /api/recursos/terreno/mapa",
    mensajeErrorInterno:
      "Error interno al obtener la capa cartográfica de unidades en terreno.",
    handler: (query) => listarRecursosTerrenoMapaService(query),
  });
}
