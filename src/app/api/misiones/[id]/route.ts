import { NextRequest, NextResponse } from "next/server";
import { obtenerDetalleMisionService } from "@/modules/misiones/mision.service";
import { MisionIdParamSchema } from "@/modules/misiones/mision.schema";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import {
  esUsuarioSoloTerreno,
  usuarioAutorizadoEnMision,
} from "@/modules/seguridad/terreno-scope.service";
import {
  PERMISO_LEER_MISION,
  PERMISO_VERIFICAR_MISION_TERRENO,
  PERMISO_EJECUTAR_MISION_TERRENO,
  PERMISO_CREAR_REPORTE,
} from "@/modules/seguridad/permisos.constants";
import {
  esActorRestringidoACuadrante,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  UnauthorizedError,
  ForbiddenError,
} from "@/modules/seguridad/auth.errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/misiones/[id]
 * Consulta el detalle estructurado de una misión específica mediante su ID.
 * Permite el acceso a Centro de Mando/Supervisión (`misiones:leer`) y al personal de terreno
 * de la patrulla o cuadrilla (`misiones:terreno:verificar`, `misiones:terreno:ejecutar` o `reportes:crear`).
 */
export async function GET(req: NextRequest, props: RouteContext) {
  try {
    // 1. Extraer cabecera y validar autorización RBAC
    const usuarioId = await extraerUsuarioId(req);
    let actorMando = null as Awaited<ReturnType<typeof verificarPermiso>> | null;
    try {
      actorMando = await verificarPermiso(usuarioId, PERMISO_LEER_MISION);
    } catch (errorPermiso) {
      if (!(errorPermiso instanceof ForbiddenError)) {
        throw errorPermiso;
      }

      let autorizadoTerreno = false;
      for (const permisoAlt of [
        PERMISO_VERIFICAR_MISION_TERRENO,
        PERMISO_EJECUTAR_MISION_TERRENO,
        PERMISO_CREAR_REPORTE,
      ]) {
        try {
          const usuarioAlt = await verificarPermiso(usuarioId, permisoAlt);
          if (usuarioAlt && typeof usuarioAlt.id === "string") {
            autorizadoTerreno = true;
            break;
          }
        } catch (errAlt) {
          if (!(errAlt instanceof ForbiddenError)) {
            throw errAlt;
          }
        }
      }

      if (!autorizadoTerreno) {
        throw errorPermiso;
      }
    }

    // 2. Extraer y validar parámetro de ruta UUID
    const { id } = await props.params;
    const resultadoValidacion = MisionIdParamSchema.safeParse(id);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        {
          message: "El identificador de la misión proporcionado no es un UUID válido.",
          errors: resultadoValidacion.error.issues.map((issue) => ({
            campo: "id",
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 3. Consultar servicio de detalle de misión
    const detalle = await obtenerDetalleMisionService(resultadoValidacion.data);
    if (!detalle) {
      return NextResponse.json(
        { message: "No se encontró ninguna misión con el identificador proporcionado." },
        { status: 404 }
      );
    }

    // 4. Control horizontal IDOR para perfiles de terreno o por cuadrante
    if (usuarioId) {
      const { soloTerreno } = await esUsuarioSoloTerreno(usuarioId);
      if (soloTerreno) {
        const autorizado = await usuarioAutorizadoEnMision(
          usuarioId,
          resultadoValidacion.data
        );
        if (!autorizado) {
          throw new ForbiddenError(
            "No tiene autorización para consultar el detalle de una misión asignada a otra unidad."
          );
        }
      } else if (actorMando && esActorRestringidoACuadrante(actorMando)) {
        const { db } = await import("@/lib/db");
        const misionRow = await db
          .selectFrom("mision")
          .leftJoin("incidente", "incidente.id", "mision.incidente_id")
          .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
          .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
          .select([
            "incidente.cuadrante_id as inc_cid",
            "cuadrilla.cuadrante_id as cua_cid",
            "patrulla_verificadora.cuadrante_id as pat_cid",
          ])
          .where("mision.id", "=", resultadoValidacion.data)
          .executeTakeFirst();
        const cuadEfectivo =
          misionRow?.inc_cid ?? misionRow?.cua_cid ?? misionRow?.pat_cid ?? null;
        await validarPertenenciaCuadrante(actorMando, cuadEfectivo, "la misión", {
          ruta: `/api/misiones/${id}`,
          metodo: "GET",
          entidadId: id,
        });
      }
    }

    return NextResponse.json(
      {
        message: "Detalle de misión obtenido exitosamente.",
        data: detalle,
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

    console.error("Error al obtener detalle de misión:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al procesar el detalle de la misión." },
      { status: 500 }
    );
  }
}
