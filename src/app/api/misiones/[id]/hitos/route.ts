import { NextRequest, NextResponse } from "next/server";
import { MisionIdParamSchema } from "@/modules/misiones/mision.schema";
import { listarHitosMisionService } from "@/modules/misiones/mision-hito.service";
import { exigirUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import {
  esUsuarioSoloTerreno,
  usuarioAutorizadoEnMision,
} from "@/modules/seguridad/terreno-scope.service";
import { PERMISO_LEER_MISION } from "@/modules/seguridad/permisos.constants";
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/misiones/[id]/hitos (HU-23)
 *
 * Consulta la línea de tiempo cronológica de hitos registrados en `mision_hito`
 * para una misión específica, ordenados ascendentemente por `(creado_en ASC, id ASC)`.
 *
 * Reglas de negocio y seguridad:
 * 1. Requiere autenticación Bearer JWT válida (`exigirUsuarioId`).
 * 2. Requiere el permiso RBAC `misiones:leer` (o perfil Administrador).
 * 3. Retorna `404` si la misión no existe, o `200` con `data: []` si existe sin hitos.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    // 1. Validar autenticación JWT Bearer estricta y permiso RBAC `misiones:leer`
    const usuarioId = await exigirUsuarioId(request);
    await verificarPermiso(usuarioId, PERMISO_LEER_MISION);

    // 2. Validar parámetro de ruta UUID
    const { id } = await context.params;
    const validacionId = MisionIdParamSchema.safeParse(id);
    if (!validacionId.success) {
      return NextResponse.json(
        {
          message: "El identificador de la misión proporcionado no es un UUID válido.",
          errors: validacionId.error.issues.map((issue) => ({
            campo: "id",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 3. Consultar hitos cronológicos de la misión
    const hitos = await listarHitosMisionService(validacionId.data);
    if (hitos === null) {
      return NextResponse.json(
        { message: "No se encontró ninguna misión con el identificador proporcionado." },
        { status: 404 }
      );
    }

    const { soloTerreno } = await esUsuarioSoloTerreno(usuarioId);
    if (soloTerreno) {
      const autorizado = await usuarioAutorizadoEnMision(usuarioId, validacionId.data);
      if (!autorizado) {
        throw new ForbiddenError(
          "No tiene autorización para consultar hitos de una misión asignada a otra unidad."
        );
      }
    }

    return NextResponse.json(
      {
        message: "Hitos cronológicos de la misión obtenidos exitosamente.",
        data: hitos,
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
    if (error instanceof BadRequestError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    console.error("Error al consultar los hitos de la misión:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al consultar los hitos de la misión." },
      { status: 500 }
    );
  }
}
