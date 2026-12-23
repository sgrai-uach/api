import { NextRequest, NextResponse } from "next/server";
import { crearIncidenteManualInputSchemaConCatalogo } from "@/modules/incidentes/aviso-incidente.schema";
import {
  crearIncidenteManual,
  ConflictoDuplicadoError,
} from "@/modules/incidentes/aviso-incidente.service";
import { tipologiaService } from "@/modules/incidentes/tipologia.service";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { PERMISO_CREAR_INCIDENTE_MANUAL } from "@/modules/seguridad/permisos.constants";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/auth.errors";
import {
  UnauthorizedError as SeguridadUnauthorizedError,
  ForbiddenError as SeguridadForbiddenError,
} from "@/modules/seguridad/errors";

export async function POST(req: NextRequest) {
  try {
    // 1. Validar autenticación y permisos de rol (Call Center o Administrador)
    let usuarioAutenticado;
    try {
      const usuarioId = await extraerUsuarioId(req);
      usuarioAutenticado = await verificarPermiso(usuarioId, PERMISO_CREAR_INCIDENTE_MANUAL);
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
      // Fallback al catálogo base si la BD no está disponible (ej. tests unitarios aislados)
    }
    const schema = crearIncidenteManualInputSchemaConCatalogo(nombresActivos);
    const resultadoValidacion = schema.safeParse(body);
    if (!resultadoValidacion.success) {
      return NextResponse.json(
        {
          message: "Datos de entrada inválidos para el ingreso manual del incidente.",
          errors: resultadoValidacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // 4. Ejecutar servicio de negocio
    const respuesta = await crearIncidenteManual(
      resultadoValidacion.data,
      usuarioAutenticado.id
    );

    return NextResponse.json(
      {
        message: respuesta.mensaje,
        data: respuesta,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ConflictoDuplicadoError) {
      return NextResponse.json(
        {
          message: error.message,
          duplicados: error.coincidencias,
          requiereConfirmacion: true,
        },
        { status: 409 }
      );
    }

    console.error("Error al ingresar manualmente el incidente:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al procesar el ingreso manual del incidente." },
      { status: 500 }
    );
  }
}
