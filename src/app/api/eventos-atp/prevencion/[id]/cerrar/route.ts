import { NextRequest, NextResponse } from "next/server";
import {
  CerrarEventoPrevencionInputSchema,
  EventoPrevencionIdParamSchema,
} from "@/modules/eventos-atp/evento-prevencion.schema";
import {
  cerrarEventoPrevencionService,
  EventoPrevencionNoCerrableError,
  NotFoundError,
} from "@/modules/eventos-atp/evento-prevencion.service";
import { ConsumoInvalidoError } from "@/modules/eventos-atp/recuperacion.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_CERRAR_EVENTO_PREVENCION } from "@/modules/seguridad/permisos.constants";
import {
  esActorRestringidoACuadrante,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/eventos-atp/prevencion/[id]/cerrar
 *
 * Declara concluido un evento de prevención en estado EN_EJECUCION (H78):
 * restituye herramientas al inventario, libera cuadrillas/patrullas a DISPONIBLE,
 * cierra las misiones tácticas preventivas y notifica al Centro de Mando.
 */
export async function POST(req: NextRequest, context: RouteContext) {
  try {
    // 1. Extraer usuario autenticado y verificar permiso RBAC prevencion:eventos:cerrar
    const usuarioId = await extraerUsuarioId(req);
    const usuarioAutenticado = await verificarPermiso(
      usuarioId,
      PERMISO_CERRAR_EVENTO_PREVENCION
    );

    // 2. Validar parámetro de ruta [id]
    const { id } = await context.params;
    const validacionId = EventoPrevencionIdParamSchema.safeParse({ id });
    if (!validacionId.success) {
      return NextResponse.json(
        {
          message: "El identificador del evento de prevención no es un UUID válido.",
          errors: validacionId.error.issues.map((issue) => ({
            campo: "id",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 3. Extraer y validar cuerpo de la petición con Zod
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud (payload JSON) es requerido." },
        { status: 400 }
      );
    }

    const resultadoValidacion = CerrarEventoPrevencionInputSchema.safeParse(body);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        {
          message: "Datos de entrada inválidos para finalizar el evento de prevención.",
          errors: resultadoValidacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    if (esActorRestringidoACuadrante(usuarioAutenticado)) {
      const { db } = await import("@/lib/db");
      const ev = await db
        .selectFrom("evento_prevencion")
        .select("cuadrante_id")
        .where("id", "=", validacionId.data.id)
        .executeTakeFirst();
      if (ev) {
        await validarPertenenciaCuadrante(
          usuarioAutenticado,
          ev.cuadrante_id ?? null,
          "el evento de prevención",
          {
            ruta: `/api/eventos-atp/prevencion/${validacionId.data.id}/cerrar`,
            metodo: "POST",
            entidadId: validacionId.data.id,
          }
        );
      }
    }

    // 4. Ejecutar servicio transaccional de cierre
    const data = await cerrarEventoPrevencionService(
      validacionId.data.id,
      resultadoValidacion.data,
      usuarioAutenticado.id
    );

    return NextResponse.json(
      {
        message: "Evento de prevención finalizado exitosamente.",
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

    if (error instanceof ConsumoInvalidoError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }

    if (error instanceof EventoPrevencionNoCerrableError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }

    console.error("Error al finalizar el evento de prevención:", error);
    return NextResponse.json(
      {
        message:
          "Error interno del servidor al procesar el cierre del evento de prevención.",
      },
      { status: 500 }
    );
  }
}
