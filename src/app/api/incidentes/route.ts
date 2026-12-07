import { NextRequest, NextResponse } from "next/server";
import { ListarIncidentesQuerySchema } from "@/modules/incidentes/incidente-kanban.schema";
import { listarIncidentesKanbanService } from "@/modules/incidentes/incidente-kanban.service";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import {
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
} from "@/modules/seguridad/permisos.constants";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";

const QUERY_KEYS_INCIDENTES = [
  "page",
  "limit",
  "vista",
  "estado",
  "prioridad",
  "tipoAfectacion",
  "busqueda",
  "delegacionId",
  "fuenteOrigen",
  "fecha",
  "fechaDesde",
  "fechaHasta",
  "soloHoy",
  "eventoAtpId",
] as const;

function extraerQueryIncidentes(searchParams: URLSearchParams): Record<string, string> {
  const queryRaw: Record<string, string> = {};
  for (const key of QUERY_KEYS_INCIDENTES) {
    const valor = searchParams.get(key)?.trim();
    if (valor && valor.length > 0) {
      queryRaw[key] = valor;
    }
  }
  return queryRaw;
}

export async function GET(req: NextRequest) {
  try {
    // 1. Extraer cabecera de autenticación y verificar permiso RBAC (gestión Kanban o lectura supervisión H47)
    const usuarioId = await extraerUsuarioId(req);
    await verificarAlgunPermiso(usuarioId, [
      PERMISO_KANBAN_INCIDENTES,
      PERMISO_LEER_INCIDENTES,
    ]);

    // 2. Extraer parámetros de búsqueda de la URL ignorando cadenas vacías
    const { searchParams } = new URL(req.url);
    const queryRaw = extraerQueryIncidentes(searchParams);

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

    // 4. Invocar servicio de negocio
    const respuesta = await listarIncidentesKanbanService(resultadoValidacion.data);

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
