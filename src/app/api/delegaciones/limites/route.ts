import type { NextRequest } from "next/server";
import { manejarGetCapaMapa } from "@/modules/geolocalizacion/mapa.route-helper";
import { ListarLimitesDelegacionesQuerySchema } from "@/modules/geolocalizacion/delegacion.schema";
import { listarLimitesDelegacionesService } from "@/modules/geolocalizacion/delegacion.service";
import { PERMISO_VER_MAPA } from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/delegaciones/limites
 *
 * Retorna los polígonos límite (GeoJSON EPSG:4326) de las cuatro Delegaciones
 * Municipales de Valdivia, o `geometry: null` si no se ha cargado cartografía oficial.
 */
export async function GET(req: NextRequest) {
  return manejarGetCapaMapa({
    req,
    querySchema: ListarLimitesDelegacionesQuerySchema,
    permisosAceptados: [PERMISO_VER_MAPA],
    logContext: "GET /api/delegaciones/limites",
    mensajeErrorInterno:
      "Error interno al obtener los límites territoriales de delegaciones.",
    handler: (query) => listarLimitesDelegacionesService(query),
  });
}
