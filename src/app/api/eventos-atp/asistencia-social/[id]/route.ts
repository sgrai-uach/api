import { NextRequest, NextResponse } from "next/server";
import {
  AsignarAsistenteSocialInputSchema,
  EventoAsistenciaSocialIdParamSchema,
  FinalizarCasoSocialInputSchema,
} from "@/modules/eventos-atp/asistencia-social.schema";
import {
  asignarAsistenteSocialService,
  finalizarCasoSocialService,
  AsistenteSocialNoDisponibleError,
  AsistenteSocialNotFoundError,
  EstadoEventoAsistenciaSocialInvalidoError,
  EventoAsistenciaSocialNotFoundError,
} from "@/modules/eventos-atp/asistencia-social.service";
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
 *
 * Endpoint polivalente del caso social:
 * - Cuerpo `{ asistenteSocialId }`: asigna un asistente social disponible a un
 *   evento en estado PENDIENTE y lo transiciona a ASIGNADO (H31 / H25).
 * - Cuerpo `{ estado: "FINALIZADO", observacionesCierre? }`: cierra formalmente
 *   un caso en EN_EVALUACION_FIBE y lo archiva como FINALIZADO (H72).
 *
 * Ambos flujos emiten `asistencia_social:actualizada` hacia las salas del
 * Centro de Mando y Asistencia Social.
 */
export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await extraerUsuarioId(req);

    if (!usuarioId) {
      return NextResponse.json(
        { message: "Se requiere cabecera de autenticación Authorization: Bearer <token>." },
        { status: 401 }
      );
    }

    const params = await context.params;
    const validacionParams = EventoAsistenciaSocialIdParamSchema.safeParse(params);

    if (!validacionParams.success) {
      return NextResponse.json(
        {
          message: "Identificador de evento de asistencia social inválido.",
          errors: validacionParams.error.issues.map((issue) => ({
            campo: issue.path.join("."),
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

    const cuerpo =
      bodyJson !== null && typeof bodyJson === "object" && !Array.isArray(bodyJson)
        ? (bodyJson as Record<string, unknown>)
        : null;
    const tieneEstado = Boolean(cuerpo && Object.prototype.hasOwnProperty.call(cuerpo, "estado"));
    const tieneAsistenteSocial = Boolean(
      cuerpo && Object.prototype.hasOwnProperty.call(cuerpo, "asistenteSocialId")
    );

    if (tieneEstado && tieneAsistenteSocial) {
      return NextResponse.json(
        {
          message:
            "La solicitud es ambigua: indique 'estado' para cerrar el caso o 'asistenteSocialId' para asignarlo, no ambos.",
          errors: [
            {
              campo: "solicitud",
              mensaje: "No se permite combinar 'estado' y 'asistenteSocialId' en la misma petición.",
            },
          ],
        },
        { status: 400 }
      );
    }

    if (!tieneEstado && !tieneAsistenteSocial) {
      return NextResponse.json(
        {
          message:
            "Debe indicar 'estado': 'FINALIZADO' para cerrar el caso o 'asistenteSocialId' para asignar un asistente social.",
          errors: [
            {
              campo: "solicitud",
              mensaje: "Falta 'estado' (cierre) o 'asistenteSocialId' (asignación).",
            },
          ],
        },
        { status: 400 }
      );
    }

    if (tieneEstado) {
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
        validacionParams.data.id,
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
    }

    const validacionBody = AsignarAsistenteSocialInputSchema.safeParse(bodyJson);

    if (!validacionBody.success) {
      return NextResponse.json(
        {
          message: "Datos de asignación de asistente social inválidos.",
          errors: validacionBody.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const eventoActualizado = await asignarAsistenteSocialService(
      validacionParams.data.id,
      validacionBody.data,
      usuarioId
    );

    return NextResponse.json(
      {
        message:
          "Asistente social asignado exitosamente al evento de asistencia social.",
        data: eventoActualizado,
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

    if (
      error instanceof NotFoundError ||
      error instanceof EventoAsistenciaSocialNotFoundError ||
      error instanceof AsistenteSocialNotFoundError
    ) {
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

    if (
      error instanceof EstadoEventoAsistenciaSocialInvalidoError ||
      error instanceof AsistenteSocialNoDisponibleError
    ) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }

    console.error("Error al actualizar el evento de asistencia social:", error);
    return NextResponse.json(
      {
        message:
          "Error interno del servidor al actualizar el evento de asistencia social.",
      },
      { status: 500 }
    );
  }
}
