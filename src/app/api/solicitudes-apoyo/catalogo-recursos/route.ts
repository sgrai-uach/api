import { NextRequest, NextResponse } from "next/server";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_SOLICITUDES_APOYO_LEER } from "@/modules/seguridad/permisos.constants";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import { obtenerCatalogoClaseTipoService } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";

export async function GET(req: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(req);
    await verificarPermiso(usuarioId, PERMISO_SOLICITUDES_APOYO_LEER);

    const data = await obtenerCatalogoClaseTipoService();
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    console.error("Error en GET /api/solicitudes-apoyo/catalogo-recursos:", error);
    return NextResponse.json(
      { message: "Error interno al consultar catálogo de recursos." },
      { status: 500 }
    );
  }
}
