import { NextRequest, NextResponse } from "next/server";
import { generarOpenAPISpec } from "@/lib/openapi";
import { exigirUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_LEER_CONFIGURACION_SISTEMA } from "@/modules/seguridad/permisos.constants";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";

/**
 * GET /openapi.json
 *
 * Expone la especificación OpenAPI generada desde esquemas Zod.
 * En producción requiere sesión autenticada con permiso 'sistema:configuracion:leer'.
 */
export async function GET(request?: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    if (!request) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    try {
      const usuarioId = await exigirUsuarioId(request);
      await verificarPermiso(usuarioId, PERMISO_LEER_CONFIGURACION_SISTEMA);
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      if (error instanceof ForbiddenError) {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
  }

  const spec = generarOpenAPISpec();
  return NextResponse.json(spec, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, max-age=60",
    },
  });
}
