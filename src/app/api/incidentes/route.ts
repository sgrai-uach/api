import { NextRequest, NextResponse } from "next/server";
import { ListarIncidentesQuerySchema } from "@/modules/incidentes/incidente-kanban.schema";
import { listarIncidentesKanbanService } from "@/modules/incidentes/incidente-kanban.service";
import { normalizarQueryParams } from "@/lib/shared/supervisor-filters.schema";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
} from "@/modules/seguridad/permisos.constants";
import {
  debeExcluirIncidentesReportados,
  resolverCuadranteObligatorio,
} from "@/modules/seguridad/alcance-territorial.service";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";

const QUERY_KEYS_INCIDENTES = [
  "page",
  "limit",
  "vista",
  "estado",
  "prioridad",
  "tipoAfectacion",
  "busqueda",
  "cuadranteId",
  "fuenteOrigen",
  "fecha",
  "fechaDesde",
  "fechaHasta",
  "soloHoy",
  "eventoAtpId",
  "ordenarPor",
  "orden",
] as const;

export async function GET(req: NextRequest) {
  try {
    // 1. Extraer cabecera de autenticación y verificar permiso RBAC (gestión Kanban o lectura supervisión H47)
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarAlgunPermiso(usuarioId, [
      PERMISO_KANBAN_INCIDENTES,
      PERMISO_LEER_INCIDENTES,
    ]);
    const enmascararPii =
      !actor.esAdmin && !actor.permisos.includes(PERMISO_KANBAN_INCIDENTES);

    // 2. Extraer parámetros de búsqueda de la URL ignorando cadenas vacías
    const { searchParams } = new URL(req.url);
    const queryRaw = normalizarQueryParams(searchParams, QUERY_KEYS_INCIDENTES);

    // 3. Validar con Zod
    const resultadoValidacion = ListarIncidentesQuerySchema.safeParse(queryRaw);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos.",
          errors: resultadoValidacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 4. Imponer alcance territorial estricto para roles por cuadrante (Anti-IDOR)
    const cuadranteEfectivo = await resolverCuadranteObligatorio(
      actor,
      resultadoValidacion.data.cuadranteId,
      { ruta: "/api/incidentes", metodo: "GET" }
    );
    const excluirReportados = debeExcluirIncidentesReportados(actor);

    // 5. Invocar servicio de negocio
    const respuesta = await listarIncidentesKanbanService(
      {
        ...resultadoValidacion.data,
        ...(cuadranteEfectivo ? { cuadranteId: cuadranteEfectivo } : {}),
      },
      {
        enmascararPii,
        ...(excluirReportados ? { excluirReportados: true } : {}),
      }
    );

    return NextResponse.json(respuesta, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    console.error("Error al listar incidentes para tablero kanban:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al procesar el listado de incidentes." },
      { status: 500 }
    );
  }
}
