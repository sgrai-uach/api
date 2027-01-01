import { NextRequest, NextResponse } from "next/server";
import { verificarDuplicadoInputSchemaConCatalogo } from "@/modules/incidentes/aviso-incidente.schema";
import { verificarDuplicadosManual } from "@/modules/incidentes/aviso-incidente.service";
import { tipologiaService } from "@/modules/incidentes/tipologia.service";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { PERMISO_CREAR_INCIDENTE_MANUAL } from "@/modules/seguridad/permisos.constants";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import {
  UnauthorizedError as SeguridadUnauthorizedError,
  ForbiddenError as SeguridadForbiddenError,
} from "@/modules/seguridad/errors";

export async function POST(req: NextRequest) {
  try {
    // 1. Validar autenticación y permiso de Call Center
    let usuarioId: string | null = null;
    try {
      usuarioId = await extraerUsuarioId(req);
      await verificarPermiso(usuarioId, PERMISO_CREAR_INCIDENTE_MANUAL);
    } catch (authError) {
      if (
        authError instanceof UnauthorizedError ||
        authError instanceof SeguridadUnauthorizedError
      ) {
        return NextResponse.json(
          { message: authError.message, error: authError.message },
          { status: 401 }
        );
      }
      if (
        authError instanceof ForbiddenError ||
        authError instanceof SeguridadForbiddenError
      ) {
        return NextResponse.json(
          { message: authError.message, error: authError.message },
          { status: 403 }
        );
      }
      throw authError;
    }

    const ip = obtenerIpCliente(req);
    const rl = await verificarRateLimit({
      clave: `dup-check:${usuarioId ?? ip}:${ip}`,
      limite: 60,
      ventanaSegundos: 60,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { message: "Límite de verificaciones de duplicados excedido." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
    }

    // 2. Parsear el cuerpo de la solicitud JSON
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud debe ser un JSON válido." },
        { status: 400 }
      );
    }

    // 3. Validar esquema Zod con tipologías activas del catálogo
    let nombresActivos: string[] = [];
    try {
      const tipos = await tipologiaService.listarTipos();
      nombresActivos = tipos.map((t) => t.nombre);
    } catch {
      // Fallback al catálogo base
    }
    const schema = verificarDuplicadoInputSchemaConCatalogo(nombresActivos);
    const resultadoValidacion = schema.safeParse(body);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros inválidos para la verificación de duplicados.",
          errors: resultadoValidacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 4. Consultar servicio de verificación espacial
    const resultado = await verificarDuplicadosManual(resultadoValidacion.data);

    return NextResponse.json(
      {
        message: resultado.hayDuplicados
          ? `Se encontraron ${resultado.coincidencias.length} posible(s) reporte(s) o incidente(s) cercano(s).`
          : "No se registran incidentes duplicados cercanos en la ventana reciente.",
        data: resultado,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error al verificar duplicados de incidente:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al consultar duplicados." },
      { status: 500 }
    );
  }
}
