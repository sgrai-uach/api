import type { NextRequest } from "next/server";
import { manejarGetCapaMapa } from "@/modules/geolocalizacion/mapa.route-helper";
import { ListarPuntosCriticosMapaQuerySchema } from "@/modules/eventos-atp/punto-critico-mapa.schema";
import { listarPuntosCriticosMapaService } from "@/modules/eventos-atp/punto-critico-mapa.service";
import {
  PERMISO_LISTAR_PUNTOS_CRITICOS,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/puntos-criticos/mapa
 *
 * Retorna los puntos críticos comunales activos (`prevencion`) georreferenciados
 * con prioridad de riesgo y misiones preventivas activas.
 */
export async function GET(req: NextRequest) {
  return manejarGetCapaMapa({
    req,
    querySchema: ListarPuntosCriticosMapaQuerySchema,
    permisosAceptados: [PERMISO_VER_MAPA, PERMISO_LISTAR_PUNTOS_CRITICOS],
    logContext: "GET /api/puntos-criticos/mapa",
    mensajeErrorInterno:
      "Error interno al obtener la capa cartográfica de puntos críticos.",
    handler: (query) => listarPuntosCriticosMapaService(query),
  });
}
