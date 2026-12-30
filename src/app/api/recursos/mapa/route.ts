import type { NextRequest } from "next/server";
import { manejarGetCapaMapa } from "@/modules/geolocalizacion/mapa.route-helper";
import { ListarRecursosMapaQuerySchema } from "@/modules/recursos-y-personal/recurso-mapa.schema";
import { listarRecursosMapaService } from "@/modules/recursos-y-personal/recurso-mapa.service";
import {
  PERMISO_LEER_RECURSO,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/recursos/mapa
 *
 * Retorna los recursos logísticos individuales georreferenciados excluyendo los
 * no disponibles y aquellos asignados actualmente a una cuadrilla.
 */
export async function GET(req: NextRequest) {
  return manejarGetCapaMapa({
    req,
    querySchema: ListarRecursosMapaQuerySchema,
    permisosAceptados: [PERMISO_VER_MAPA, PERMISO_LEER_RECURSO],
    logContext: "GET /api/recursos/mapa",
    mensajeErrorInterno:
      "Error interno al obtener la capa cartográfica de recursos.",
    handler: (query) => listarRecursosMapaService(query),
  });
}
