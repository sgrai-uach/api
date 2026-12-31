import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { crearAvisoIncidenteInputSchemaConCatalogo } from "@/modules/incidentes/aviso-incidente.schema";
import { registrarAvisoDesdeChatbot } from "@/modules/incidentes/aviso-incidente.service";
import { tipologiaService } from "@/modules/incidentes/tipologia.service";
import {
  CrearAvisoInputSchema,
  ListarAvisosQuerySchema,
} from "@/modules/incidentes/schema";
import { incidentesService } from "@/modules/incidentes/service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import { PERMISO_LISTAR_AVISOS } from "@/modules/seguridad/permisos.constants";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/errors";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import { esOrigenPermitido } from "@/lib/security/cors";

/**
 * GET /api/incidentes/avisos
 * Consulta paginada de avisos para el Call Center. Requiere permiso incidentes:avisos:leer.
 */
export async function GET(request: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(request);
    await verificarPermiso(usuarioId, PERMISO_LISTAR_AVISOS);

    const searchParams = Object.fromEntries(request.nextUrl.searchParams);
    const parsedQuery = ListarAvisosQuerySchema.parse(searchParams);

    const resultado = await incidentesService.listarAvisos(parsedQuery);
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json(
        { message: error.message, error: error.message },
        { status: 401 }
      );
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json(
        { message: error.message, error: error.message },
        { status: 403 }
      );
    }
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos",
          error: "Parámetros de consulta inválidos",
          detalles: error.issues,
          errors: error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }
    console.error("Error en GET /api/incidentes/avisos:", error);
    return NextResponse.json(
      {
        message: "Error interno del servidor al consultar avisos",
        error: "Error interno del servidor al consultar avisos",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/incidentes/avisos
 * Registro de reporte guiado del chatbot o aviso preliminar.
 */
export async function POST(req: NextRequest) {
  const ip = obtenerIpCliente(req);
  const rateLimit = await verificarRateLimit({
    clave: `avisos:post:ip:${ip}`,
    limite: 10,
    ventanaSegundos: 600,
  });
  if (!rateLimit.permitido) {
    return NextResponse.json(
      { message: "Demasiados reportes enviados en poco tiempo. Intente más tarde." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.reintentarEnSegundos) },
      }
    );
  }

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud debe ser un JSON válido." },
        { status: 400 }
      );
    }

    // 1. Probar validación de Chatbot / Informante ciudadano (ERD alignment y reporte guiado)
    let nombresActivos: string[] = [];
    try {
      const tipos = await tipologiaService.listarTipos();
      nombresActivos = tipos.map((t) => t.nombre);
    } catch {
      // Fallback al catálogo base si la BD no está disponible (ej. tests unitarios aislados)
    }
    const validacionChatbot = crearAvisoIncidenteInputSchemaConCatalogo(nombresActivos).safeParse(body);
    if (validacionChatbot.success) {
      const aviso = await registrarAvisoDesdeChatbot(validacionChatbot.data);
      const statusCode = aviso.esDuplicado ? 200 : 201;
      return NextResponse.json(
        {
          message: aviso.mensaje,
          data: aviso,
        },
        { status: statusCode }
      );
    }

    // 2. Probar validación alternativa (aviso general para Call Center con JWT autorizado)
    const validacionGeneral = CrearAvisoInputSchema.safeParse(body);
    if (validacionGeneral.success) {
      try {
        const usuarioId = await extraerUsuarioId(req);
        if (!usuarioId) {
          return NextResponse.json(
            { message: "Se requiere autenticación para el ingreso directo de avisos Call Center." },
            { status: 401 }
          );
        }
        const tieneBearer = Boolean(
          req.headers.get("authorization")?.toLowerCase().startsWith("bearer ")
        );
        if (!tieneBearer) {
          const origin = req.headers.get("origin");
          const referer = req.headers.get("referer");
          let origenRef: string | null = null;
          if (referer) {
            try {
              origenRef = new URL(referer).origin;
            } catch {
              origenRef = null;
            }
          }
          const origenVal = origin ?? origenRef;
          if (!origenVal || (!esOrigenPermitido(origenVal) && process.env.NODE_ENV === "production")) {
            return NextResponse.json(
              { message: "Origen de solicitud no autorizado por política CSRF." },
              { status: 403 }
            );
          }
        }
        await verificarPermiso(usuarioId, PERMISO_LISTAR_AVISOS);
      } catch (authError: unknown) {
        if (authError instanceof UnauthorizedError) {
          return NextResponse.json(
            { message: authError.message, error: authError.message },
            { status: 401 }
          );
        }
        if (authError instanceof ForbiddenError) {
          return NextResponse.json(
            { message: authError.message, error: authError.message },
            { status: 403 }
          );
        }
        throw authError;
      }
      const avisoCreado = await incidentesService.crearAviso(validacionGeneral.data);
      return NextResponse.json(
        {
          mensaje: "Aviso preliminar registrado exitosamente",
          data: avisoCreado,
        },
        { status: 201 }
      );
    }

    // Si ninguna validación pasó, retornar errores detallados del esquema principal
    return NextResponse.json(
      {
        message: "Datos de entrada inválidos.",
        errors: validacionChatbot.error.issues.map((issue) => ({
          campo: issue.path.join("."),
          mensaje: issue.message,
        })),
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("Error al registrar aviso de incidente:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al procesar el reporte de incidente." },
      { status: 500 }
    );
  }
}
