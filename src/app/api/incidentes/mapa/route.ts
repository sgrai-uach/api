import type { NextRequest } from "next/server";
import { manejarGetCapaMapa } from "@/modules/geolocalizacion/mapa.route-helper";
import { ListarIncidentesMapaQuerySchema } from "@/modules/incidentes/incidente-mapa.schema";
import { listarIncidentesMapaService } from "@/modules/incidentes/incidente-mapa.service";
import { debeExcluirIncidentesReportados } from "@/modules/seguridad/alcance-territorial.service";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/incidentes/mapa
 *
 * Retorna la capa georreferenciada de incidentes activos (REPORTADO, VERIFICANDO, EN_ATENCION)
 * sin datos personales del informante. Accesible con permiso `geolocalizacion:mapa:leer`
 * o `incidentes:kanban` (o rol Administrador).
 * Soporta `formato=estandar` (por defecto, HU-49) y `formato=geojson` (H19), además de
 * `requiereAsistenciaSocial=true` para el filtro de Ficha FIBE.
 */
export async function GET(req: NextRequest) {
  return manejarGetCapaMapa({
    req,
    querySchema: ListarIncidentesMapaQuerySchema,
    permisosAceptados: [PERMISO_VER_MAPA, PERMISO_KANBAN_INCIDENTES],
    logContext: "GET /api/incidentes/mapa",
    mensajeErrorInterno:
      "Error interno al obtener la capa cartográfica de incidentes activos.",
    handler: (query, _usuarioId, actor) =>
      debeExcluirIncidentesReportados(actor)
        ? listarIncidentesMapaService(query, { excluirReportados: true })
        : listarIncidentesMapaService(query),
  });
}
