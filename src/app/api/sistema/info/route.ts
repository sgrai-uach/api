import { NextRequest, NextResponse } from "next/server";
import { verificarLeerConfiguracionSistema } from "@/modules/seguridad/auth.guard";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { sistemaService } from "@/modules/sistema/service";

/**
 * GET /api/sistema/info
 *
 * Retorna información técnica y estado de servicios del sistema SGRAI.
 * Requiere perfil Administrador o permiso `sistema:configuracion:leer`.
 */
export async function GET(request: NextRequest) {
  try {
    await verificarLeerConfiguracionSistema(request);
    const info = await sistemaService.obtenerInformacionSistema();
    return NextResponse.json(info, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error en GET /api/sistema/info:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al consultar la información del sistema." },
      { status: 500 }
    );
  }
}
