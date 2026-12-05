import { NextRequest, NextResponse } from "next/server";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/errors";
import { ActualizarUbicacionPersonalSchema } from "@/modules/geolocalizacion/telemetria.schema";
import { actualizarUbicacionPersonalService } from "@/modules/geolocalizacion/telemetria.service";

/**
 * PATCH /api/personal/ubicacion
 *
 * Actualiza `personal.ultima_ubicacion` (PostGIS EPSG:4326) para el funcionario
 * autenticado en terreno (ej. Asistente Social) y retransmite a la sala WebSocket `mapa`.
 */
export async function PATCH(request: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(request);
    if (!usuarioId) {
      return NextResponse.json(
        { message: "Se requiere cabecera de autenticación Authorization: Bearer <token>." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const validacion = ActualizarUbicacionPersonalSchema.safeParse(body);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Coordenadas inválidas para actualizar ubicación personal.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join(".") || "body",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = await actualizarUbicacionPersonalService(usuarioId, validacion.data);
    if (!data) {
      return NextResponse.json(
        { message: "El usuario autenticado no posee una ficha operativa en personal." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        message: "Ubicación personal actualizada exitosamente.",
        data,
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
    console.error("[PATCH /api/personal/ubicacion] Error:", error);
    return NextResponse.json(
      { message: "Error interno al actualizar la ubicación del personal." },
      { status: 500 }
    );
  }
}
