import { NextRequest, NextResponse } from "next/server";
import {
  CrearEventoRecuperacionInputSchema,
  ListarRecuperacionesQuerySchema,
} from "@/modules/eventos-atp/recuperacion.schema";
import {
  crearEventoRecuperacionService,
  listarRecuperacionesService,
  PatrullaNoDisponibleError,
  StockInsuficienteError,
  NotFoundError,
  EventoAtpNoActivoError,
} from "@/modules/eventos-atp/recuperacion.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_CREAR_RECUPERACION } from "@/modules/seguridad/permisos.constants";
import { resolverCuadranteObligatorio } from "@/modules/seguridad/alcance-territorial.service";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";

/**
 * GET /api/eventos-atp/recuperacion
 * Lista operativos de recuperación territoriales con soporte de filtros,
 * paginación H34 (HU-73) y filtro por Evento ATP (H60).
 */
export async function GET(req: NextRequest) {
  try {
    // 1. Extraer usuario autenticado mediante JWT Bearer obligatorio
    const usuarioId = await extraerUsuarioId(req);

    // 2. Extraer y validar parámetros de consulta con Zod
    const searchParams = req.nextUrl.searchParams;
    const queryObj: Record<string, string> = {};
    searchParams.forEach((val, key) => {
      if (val.trim() !== "") {
        queryObj[key] = val;
      }
    });

    const validacion = ListarRecuperacionesQuerySchema.safeParse(queryObj);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message:
            "Parámetros de consulta inválidos para el listado de operativos de recuperación.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 3. Ejecutar servicio de negocio (valida permisos de lectura de recuperación o Eventos ATP)
    const resultado = await listarRecuperacionesService(validacion.data, usuarioId);

    return NextResponse.json(
      {
        message: resultado.message ?? "Operativos de recuperación obtenidos exitosamente.",
        total: resultado.total,
        data: resultado.data,
        meta: resultado.meta,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    console.error("Error al listar operativos de recuperación:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al consultar operativos de recuperación." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/eventos-atp/recuperacion
 * Endpoint operativo para que el Encargado registre eventos de recuperación directos
 * y despache patrullas verificadoras con recursos logísticos a terreno sin incidente previo (HU-29).
 */
export async function POST(req: NextRequest) {
  try {
    // 1. Extraer usuario autenticado y verificar permiso RBAC
    const usuarioId = await extraerUsuarioId(req);
    const usuarioAutenticado = await verificarPermiso(usuarioId, PERMISO_CREAR_RECUPERACION);

    // 2. Extraer y validar cuerpo de la petición con Zod
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud (payload JSON) es requerido." },
        { status: 400 }
      );
    }

    const resultadoValidacion = CrearEventoRecuperacionInputSchema.safeParse(body);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        {
          message: "Datos de entrada inválidos para el evento de recuperación.",
          errors: resultadoValidacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    await resolverCuadranteObligatorio(
      usuarioAutenticado,
      resultadoValidacion.data.cuadranteId,
      { ruta: "/api/eventos-atp/recuperacion", metodo: "POST" }
    );

    // 3. Ejecutar servicio de negocio
    const eventoCreado = await crearEventoRecuperacionService(
      resultadoValidacion.data,
      usuarioAutenticado.id
    );

    return NextResponse.json(
      {
        message: "Evento de recuperación registrado y patrulla despachada exitosamente.",
        data: eventoCreado,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    if (
      error instanceof PatrullaNoDisponibleError ||
      error instanceof StockInsuficienteError ||
      error instanceof EventoAtpNoActivoError
    ) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }

    console.error("Error al registrar evento de recuperación:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al procesar la creación del evento de recuperación." },
      { status: 500 }
    );
  }
}
