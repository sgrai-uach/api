import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { DatosGrupoFamiliarSchema } from "@/modules/incidentes/aviso-incidente.schema";
import { calcularPrioridadBaseGrupoFamiliar } from "@/modules/incidentes/prioridad-base.utils";
import { exigirUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import {
  PERMISO_CREAR_INCIDENTE_MANUAL,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LISTAR_AVISOS,
} from "@/modules/seguridad/permisos.constants";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";

/**
 * POST /api/incidentes/prioridad/base
 * Calcula el puntaje y prioridad base automática en Call Center según grupo familiar.
 */
export async function POST(request: NextRequest) {
  try {
    const usuarioId = await exigirUsuarioId(request);
    await verificarAlgunPermiso(usuarioId, [
      PERMISO_CREAR_INCIDENTE_MANUAL,
      PERMISO_LISTAR_AVISOS,
      PERMISO_KANBAN_INCIDENTES,
    ]);

    const ip = obtenerIpCliente(request);
    const rl = await verificarRateLimit({
      clave: `prioridad-base:${usuarioId}:${ip}`,
      limite: 60,
      ventanaSegundos: 60,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { error: "Demasiadas solicitudes. Intente nuevamente en unos segundos." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
    }

    const body = await request.json();
    const datos = DatosGrupoFamiliarSchema.parse(body);
    const resultado = calcularPrioridadBaseGrupoFamiliar(datos);
    return NextResponse.json(resultado);
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Datos de grupo familiar inválidos", detalles: error.issues }, { status: 400 });
    }
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
