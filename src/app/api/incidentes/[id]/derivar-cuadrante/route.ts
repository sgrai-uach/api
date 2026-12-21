import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { sql } from "kysely";
import { db } from "@/lib/db";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { PERMISO_DERIVAR_CUADRANTE } from "@/modules/seguridad/permisos.constants";
import { notificarIncidenteActualizado } from "@/lib/socket";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const DerivarCuadranteSchema = z.object({
  delegacionId: z
    .string()
    .uuid("El ID del polígono debe ser un UUID válido")
    .optional(),
});

/**
 * POST /api/incidentes/[id]/derivar-cuadrante
 * Permite al Encargado de Operaciones revisar a qué polígono/cuadrante corresponde
 * un incidente REPORTADO y derivarlo al Líder de Cuadrante / Polígono.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const usuarioId = await extraerUsuarioId(request);
    const usuario = await verificarPermiso(usuarioId, PERMISO_DERIVAR_CUADRANTE);

    const body = await request.json().catch(() => ({}));
    const parsed = DerivarCuadranteSchema.parse(body);

    const resultado = await db.transaction().execute(async (trx) => {
      const incidente = await trx
        .selectFrom("incidente")
        .select(["id", "codigo", "estado", "delegacion_id", "ubicacion"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!incidente) {
        throw new Error("INCIDENTE_NOT_FOUND");
      }

      if (incidente.estado !== "REPORTADO") {
        throw new Error("ESTADO_INVALIDO");
      }

      let delegacionId = parsed.delegacionId ?? null;

      // Si no se envió polígono explícito, intentar detección espacial por límite PostGIS
      if (!delegacionId) {
        const poligonoDetectado = await trx
          .selectFrom("delegacion")
          .select(["id"])
          .where("activo", "=", true)
          .where(sql<boolean>`limite IS NOT NULL AND ST_Contains(limite, ${incidente.ubicacion})`)
          .limit(1)
          .executeTakeFirst();

        delegacionId = poligonoDetectado?.id ?? incidente.delegacion_id ?? null;
      }

      if (!delegacionId) {
        throw new Error("POLIGONO_REQUERIDO");
      }

      const delegacion = await trx
        .selectFrom("delegacion")
        .select(["id", "nombre"])
        .where("id", "=", delegacionId)
        .where("activo", "=", true)
        .executeTakeFirst();

      if (!delegacion) {
        throw new Error("POLIGONO_NOT_FOUND");
      }

      const actualizado = await trx
        .updateTable("incidente")
        .set({
          delegacion_id: delegacion.id,
          estado: "DERIVADO_CUADRANTE",
          derivado_cuadrante_en: new Date(),
          derivado_por_id: usuario.id,
          encargado_id: usuario.id,
          actualizado_en: new Date(),
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      return { incidente: actualizado, poligono: delegacion };
    });

    notificarIncidenteActualizado({
      id: resultado.incidente.id,
      codigo: resultado.incidente.codigo,
      nuevoEstado: resultado.incidente.estado,
      prioridad: resultado.incidente.prioridad,
      actualizadoEn: new Date().toISOString(),
    });

    return NextResponse.json({
      mensaje: `Incidente derivado al ${resultado.poligono.nombre} exitosamente.`,
      incidente: {
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        estado: resultado.incidente.estado,
        delegacionId: resultado.poligono.id,
        poligonoNombre: resultado.poligono.nombre,
      },
    });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Datos inválidos", detalles: error.issues }, { status: 400 });
    }
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof Error) {
      if (error.message === "INCIDENTE_NOT_FOUND") {
        return NextResponse.json({ error: "Incidente no encontrado" }, { status: 404 });
      }
      if (error.message === "POLIGONO_NOT_FOUND") {
        return NextResponse.json({ error: "Polígono no encontrado o inactivo" }, { status: 404 });
      }
      if (error.message === "POLIGONO_REQUERIDO") {
        return NextResponse.json({ error: "Debe seleccionar un polígono para derivar el incidente" }, { status: 400 });
      }
      if (error.message === "ESTADO_INVALIDO") {
        return NextResponse.json({ error: "Solo se pueden derivar a polígono incidentes en estado REPORTADO" }, { status: 409 });
      }
    }
    console.error("Error en POST /api/incidentes/[id]/derivar-cuadrante:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
