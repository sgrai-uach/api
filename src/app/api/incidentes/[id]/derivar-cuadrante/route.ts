import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { sql } from "kysely";
import { db } from "@/lib/db";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { PERMISO_DERIVAR_CUADRANTE, PERMISO_KANBAN_INCIDENTES } from "@/modules/seguridad/permisos.constants";
import { notificarIncidenteActualizado } from "@/lib/socket";
import { emitirActualizacionSeguimientoCiudadano } from "@/modules/incidentes/aviso-incidente.service";
import { crearNotificacionesPorPermisoEnCuadranteTx } from "@/modules/notificaciones/notificacion-operativa.repository";
import { despacharNotificacionesSocket } from "@/modules/notificaciones/notificacion-operativa.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const DerivarCuadranteSchema = z.object({
  cuadranteId: z
    .string()
    .uuid("El ID del cuadrante debe ser un UUID válido")
    .optional(),
});

/**
 * POST /api/incidentes/[id]/derivar-cuadrante
 * Permite al Encargado de Operaciones revisar a qué cuadrante/cuadrante corresponde
 * un incidente REPORTADO y derivarlo al Líder de Cuadrante / Cuadrante.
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
        .select(["id", "codigo", "estado", "cuadrante_id", "ubicacion"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!incidente) {
        throw new Error("INCIDENTE_NOT_FOUND");
      }

      if (incidente.estado !== "REPORTADO") {
        throw new Error("ESTADO_INVALIDO");
      }

      let cuadranteId = parsed.cuadranteId ?? null;

      // Si no se envió cuadrante explícito, intentar detección espacial por límite PostGIS
      if (!cuadranteId) {
        const cuadranteDetectado = await trx
          .selectFrom("cuadrante")
          .select(["id"])
          .where("activo", "=", true)
          .where(sql<boolean>`limite IS NOT NULL AND ST_Contains(limite, ${incidente.ubicacion})`)
          .orderBy(sql`ST_Area(limite) ASC`)
          .limit(1)
          .executeTakeFirst();

        cuadranteId = cuadranteDetectado?.id ?? incidente.cuadrante_id ?? null;
      }

      if (!cuadranteId) {
        throw new Error("CUADRANTE_REQUERIDO");
      }

      const cuadrante = await trx
        .selectFrom("cuadrante")
        .select(["id", "nombre"])
        .where("id", "=", cuadranteId)
        .where("activo", "=", true)
        .executeTakeFirst();

      if (!cuadrante) {
        throw new Error("CUADRANTE_NOT_FOUND");
      }

      const actualizado = await trx
        .updateTable("incidente")
        .set({
          cuadrante_id: cuadrante.id,
          estado: "DERIVADO_CUADRANTE",
          derivado_cuadrante_en: new Date(),
          derivado_por_id: usuario.id,
          encargado_id: usuario.id,
          actualizado_en: new Date(),
        })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();

      const notificaciones = await crearNotificacionesPorPermisoEnCuadranteTx(trx, {
        cuadranteId: cuadrante.id,
        permisoCodigo: PERMISO_KANBAN_INCIDENTES,
        tipo: "INCIDENTE_DERIVADO",
        titulo: `Incidente derivado: ${actualizado.codigo}`,
        mensaje: `El Encargado de Operaciones derivó el incidente ${actualizado.codigo} a ${cuadrante.nombre}.`,
        entidadTipo: "incidente",
        entidadId: actualizado.id,
        metadatos: {
          incidenteId: actualizado.id,
          codigo: actualizado.codigo,
          cuadranteId: cuadrante.id,
          cuadranteNombre: cuadrante.nombre,
        },
      });

      return { incidente: actualizado, cuadrante: cuadrante, notificaciones };
    });

    const actualizadoEn = new Date().toISOString();
    notificarIncidenteActualizado(
      {
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        nuevoEstado: resultado.incidente.estado,
        prioridad: resultado.incidente.prioridad,
        actualizadoEn,
      },
      [`cuadrante:${resultado.cuadrante.id}`]
    );

    despacharNotificacionesSocket(resultado.notificaciones);

    emitirActualizacionSeguimientoCiudadano({
      codigoSeguimiento: resultado.incidente.codigo_seguimiento,
      estado: "DERIVADO_CUADRANTE",
      actualizadoEn,
    });

    return NextResponse.json({
      mensaje: `Incidente derivado al ${resultado.cuadrante.nombre} exitosamente.`,
      incidente: {
        id: resultado.incidente.id,
        codigo: resultado.incidente.codigo,
        estado: resultado.incidente.estado,
        cuadranteId: resultado.cuadrante.id,
        cuadranteNombre: resultado.cuadrante.nombre,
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
      if (error.message === "CUADRANTE_NOT_FOUND") {
        return NextResponse.json({ error: "Cuadrante no encontrado o inactivo" }, { status: 404 });
      }
      if (error.message === "CUADRANTE_REQUERIDO") {
        return NextResponse.json({ error: "Debe seleccionar un cuadrante para derivar el incidente" }, { status: 400 });
      }
      if (error.message === "ESTADO_INVALIDO") {
        return NextResponse.json({ error: "Solo se pueden derivar a cuadrante incidentes en estado REPORTADO" }, { status: 409 });
      }
    }
    console.error("Error en POST /api/incidentes/[id]/derivar-cuadrante:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
