import { NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import { resolverCuadranteObligatorio } from "@/modules/seguridad/alcance-territorial.service";
import { normalizarQueryParams } from "@/lib/shared/supervisor-filters.schema";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/errors";

/**
 * Ejecuta un route handler GET de capa cartográfica estandarizando:
 * 1. Extracción y validación JWT
 * 2. Autorización RBAC por lista de permisos aceptados
 * 3. Parseo y validación Zod de query params
 * 4. Mapeo uniforme de errores 400 / 401 / 403 / 500
 */
export async function manejarGetCapaMapa<TSchema extends z.ZodTypeAny>(params: {
  req: NextRequest;
  querySchema: TSchema;
  permisosAceptados: string[];
  logContext: string;
  mensajeErrorInterno: string;
  handler: (
    query: z.infer<TSchema>,
    usuarioId: string,
    actor: Awaited<ReturnType<typeof verificarAlgunPermiso>>
  ) => Promise<unknown>;
}): Promise<NextResponse> {
  try {
    const usuarioId = await extraerUsuarioId(params.req);
    const actor = await verificarAlgunPermiso(usuarioId, params.permisosAceptados);

    const rawQuery = normalizarQueryParams(params.req.nextUrl.searchParams);
    const validacion = params.querySchema.safeParse(rawQuery);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join(".") || "query",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const dataObj = validacion.data as Record<string, unknown>;
    const cuadranteSolicitado =
      typeof dataObj?.cuadranteId === "string" ? dataObj.cuadranteId : undefined;
    const cuadranteEfectivo = await resolverCuadranteObligatorio(
      actor,
      cuadranteSolicitado,
      { ruta: params.req.nextUrl.pathname, metodo: "GET" }
    );
    const queryFinal = cuadranteEfectivo
      ? ({ ...dataObj, cuadranteId: cuadranteEfectivo } as z.infer<TSchema>)
      : validacion.data;

    const respuesta = await params.handler(queryFinal, usuarioId!, actor);
    return NextResponse.json(respuesta, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }

    console.error(`[${params.logContext}] Error:`, error);
    return NextResponse.json(
      { message: params.mensajeErrorInterno },
      { status: 500 }
    );
  }
}
