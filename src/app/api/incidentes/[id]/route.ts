import { NextRequest, NextResponse } from "next/server";
import { obtenerDetalleIncidenteService } from "@/modules/incidentes/incidente-kanban.service";
import { resolucionIncidenteService } from "@/modules/incidentes/resolucion-incidente.service";
import { ResolverIncidenteInputSchema } from "@/modules/incidentes/resolucion-incidente.schema";
import { verificarAlgunPermiso, verificarPermiso } from "@/modules/seguridad/auth.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import {
  esRolAdministrador,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
} from "@/modules/seguridad/permisos.constants";
import {
  debeExcluirIncidentesReportados,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  BadRequestError,
} from "@/modules/seguridad/errors";
import { z } from "zod";

const UuidParamSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, props: RouteContext) {
  try {
    // 1. Extraer cabecera y validar autorización RBAC (gestión Kanban o lectura supervisión H47)
    const usuarioId = await extraerUsuarioId(req);
    const usuarioAutenticado = await verificarAlgunPermiso(usuarioId, [
      PERMISO_KANBAN_INCIDENTES,
      PERMISO_LEER_INCIDENTES,
    ]);

    // 2. Extraer y validar parámetro de ruta
    const { id } = await props.params;
    const resultadoValidacion = UuidParamSchema.safeParse(id);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        { message: "El identificador de incidente proporcionado no es un UUID válido." },
        { status: 400 }
      );
    }

    // 3. Determinar si el perfil es de solo lectura (sin permiso operativo incidentes:kanban ni Administrador)
    const esSoloLectura =
      !usuarioAutenticado.esAdmin &&
      !esRolAdministrador(undefined, usuarioAutenticado.rol) &&
      !usuarioAutenticado.permisos.includes(PERMISO_KANBAN_INCIDENTES);

    // 4. Consultar detalle del incidente (enmascarando PII para perfiles de solo lectura)
    const detalle = await obtenerDetalleIncidenteService(
      resultadoValidacion.data,
      esSoloLectura ? { enmascararPii: true } : undefined
    );
    if (!detalle) {
      return NextResponse.json(
        { message: "No se encontró ningún incidente con el identificador proporcionado." },
        { status: 404 }
      );
    }

    // 4.1 Aislamiento territorial estricto y exclusión de REPORTADO para roles por cuadrante
    await validarPertenenciaCuadrante(
      usuarioAutenticado,
      detalle.cuadrante?.id ?? null,
      "el incidente",
      { ruta: `/api/incidentes/${id}`, metodo: "GET", entidadId: id }
    );
    if (
      debeExcluirIncidentesReportados(usuarioAutenticado) &&
      String(detalle.estado).toUpperCase() === "REPORTADO"
    ) {
      throw new ForbiddenError(
        "No tiene autorización para consultar incidentes pendientes de derivación."
      );
    }

    return NextResponse.json(
      {
        message: "Detalle de incidente obtenido exitosamente.",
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

    console.error("Error al obtener detalle del incidente:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al obtener el detalle del incidente." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/incidentes/[id] (HU-86)
 *
 * Declara formalmente un incidente como RESUELTO.
 *
 * Reglas de negocio:
 * 1. Requiere autenticación y el permiso RBAC `incidentes:kanban`.
 * 2. El incidente debe encontrarse en estado `EN_ATENCION`.
 * 3. Todas las misiones tácticas asignadas deben estar `COMPLETADA` o `CANCELADA`.
 *    Si existe alguna misión abierta, responde `409 Conflict` con el detalle.
 * 4. Persiste atómicamente `estado = 'RESUELTO'` y `fecha_cierre = CURRENT_TIMESTAMP`.
 * 5. El servicio emite el evento WebSocket `incidente:actualizado` a las salas operativas.
 */
export async function PATCH(req: NextRequest, props: RouteContext) {
  try {
    // 1. Autenticación y permiso de tablero Kanban
    const usuarioId = await extraerUsuarioId(req);
    const actor = await verificarPermiso(usuarioId, PERMISO_KANBAN_INCIDENTES);

    // 2. Validación del UUID de ruta
    const { id } = await props.params;
    const validacionId = UuidParamSchema.safeParse(id);
    if (!validacionId.success) {
      return NextResponse.json(
        { message: "El identificador de incidente proporcionado no es un UUID válido." },
        { status: 400 }
      );
    }

    // 3. Validación del cuerpo de la petición
    let bodyRaw: unknown;
    try {
      bodyRaw = await req.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la petición no es un JSON válido." },
        { status: 400 }
      );
    }

    const validacionBody = ResolverIncidenteInputSchema.safeParse(bodyRaw);
    if (!validacionBody.success) {
      return NextResponse.json(
        {
          message: "Datos de entrada inválidos para declarar el incidente como RESUELTO.",
          errors: validacionBody.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 4. Resolución formal y emisión WebSocket (incluye liquidación de préstamos temporales)
    const resultado = await resolucionIncidenteService.resolver(validacionId.data, {
      actor,
      devolucionesRecursos: validacionBody.data.devolucionesRecursos,
    });

    return NextResponse.json(resultado, { status: 200 });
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

    if (error instanceof ConflictError) {
      return NextResponse.json(
        {
          message: error.message,
          ...(error.codigo ? { codigo: error.codigo } : {}),
          ...(error.detalles ? { details: error.detalles } : {}),
        },
        { status: 409 }
      );
    }

    if (error instanceof BadRequestError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    console.error("Error en PATCH /api/incidentes/[id]:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al declarar el incidente como RESUELTO." },
      { status: 500 }
    );
  }
}
