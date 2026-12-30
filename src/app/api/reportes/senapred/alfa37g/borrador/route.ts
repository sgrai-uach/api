import { NextRequest, NextResponse } from "next/server";
import { BorradorInformeAlfaQuerySchema } from "@/modules/reporteria-y-analitica/senapred-alfa37g.schema";
import { obtenerBorradorInformeAlfaService } from "@/modules/reporteria-y-analitica/senapred-alfa37g.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { PERMISO_REPORTES_SENAPRED_EXPORTAR } from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/reportes/senapred/alfa37g/borrador
 *
 * Consolida un Evento ATP (incidentes, reportes de terreno, fichas FIBE y recursos)
 * y retorna el borrador prellenado de las 10 secciones del Informe ALFA oficial.
 * Requiere permiso RBAC `reportes:senapred:exportar`.
 */
export async function GET(request: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(request);
    if (!usuarioId) {
      return NextResponse.json(
        { message: "Se requiere cabecera de autenticación Authorization: Bearer <token>." },
        { status: 401 }
      );
    }

    const usuario = await verificarPermiso(
      usuarioId,
      PERMISO_REPORTES_SENAPRED_EXPORTAR
    );

    const queryRaw = Object.fromEntries(request.nextUrl.searchParams.entries());
    const validacion = BorradorInformeAlfaQuerySchema.safeParse(queryRaw);

    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos para el borrador del Informe ALFA.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const borrador = await obtenerBorradorInformeAlfaService(validacion.data, usuario);

    return NextResponse.json(
      {
        message: "Borrador del Informe ALFA consolidado exitosamente.",
        data: borrador,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    console.error("Error en GET /api/reportes/senapred/alfa37g/borrador:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al consolidar el borrador del Informe ALFA." },
      { status: 500 }
    );
  }
}
