import { NextRequest, NextResponse } from "next/server";
import {
  CasoSocialIdParamSchema,
  FinalizarCasoSocialInputSchema,
} from "@/modules/eventos-atp/asistencia-social.schema";
import { finalizarCasoSocialService } from "@/modules/eventos-atp/asistencia-social.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PATCH /api/eventos-atp/asistencia-social/{id}
 * Cierra formalmente un caso de asistencia social en evaluación FIBE (HU-72).
 *
 * Reglas:
 * - Requiere permiso `asistencia_social:fibe:gestionar`.
 * - Solo permite la transición EN_EVALUACION_FIBE -> FINALIZADO.
 * - Persiste fecha de cierre y el resumen opcional de dictamen final.
 * - Emite `asistencia_social:actualizada` hacia el Centro de Mando.
 */
export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await extraerUsuarioId(req);

    if (!usuarioId) {
      return NextResponse.json(
        {
          message:
            "Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id.",
        },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const idValidado = CasoSocialIdParamSchema.safeParse(id);

    if (!idValidado.success) {
      return NextResponse.json(
        {
          message: "El identificador del caso social no es un UUID válido.",
          errors: idValidado.error.issues.map((issue) => ({
            campo: "id",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    let bodyJson: unknown;
    try {
      bodyJson = await req.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }

    const bodyValidado = FinalizarCasoSocialInputSchema.safeParse(bodyJson);

    if (!bodyValidado.success) {
      return NextResponse.json(
        {
          message: "Datos de cierre del caso social inválidos.",
          errors: bodyValidado.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const casoFinalizado = await finalizarCasoSocialService(
      idValidado.data,
      bodyValidado.data,
      usuarioId
    );

    return NextResponse.json(
      {
        message: "Caso de asistencia social finalizado exitosamente.",
        data: casoFinalizado,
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

    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    if (error instanceof ConflictError) {
      if (error.codigo) {
        return NextResponse.json(
          {
            statusCode: 409,
            error: "Conflict",
            codigo: error.codigo,
            message: error.message,
            detalles: error.detalles,
          },
          { status: 409 }
        );
      }

      return NextResponse.json({ message: error.message }, { status: 409 });
    }

    console.error("Error al finalizar el caso de asistencia social:", error);
    return NextResponse.json(
      {
        message:
          "Error interno del servidor al finalizar el caso de asistencia social.",
      },
      { status: 500 }
    );
  }
}
