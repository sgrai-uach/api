import { NextRequest, NextResponse } from "next/server";
import { EmitirInformeAlfaBodySchema } from "@/modules/reporteria-y-analitica/senapred-alfa37g.schema";
import {
  emitirInformeAlfaSenapredService,
  type ResultadoExportacionAlfa37g,
} from "@/modules/reporteria-y-analitica/senapred-alfa37g.service";
import { extraerUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { PERMISO_REPORTES_SENAPRED_EXPORTAR } from "@/modules/seguridad/permisos.constants";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";

function construirRespuestaArchivo(resultado: ResultadoExportacionAlfa37g) {
  return new NextResponse(new Uint8Array(resultado.buffer), {
    status: 200,
    headers: {
      "Content-Type": resultado.contentType,
      "Content-Disposition": `attachment; filename="${resultado.nombreArchivo}"`,
      "Content-Length": String(resultado.buffer.byteLength),
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Reporte-Auditoria-Id": resultado.auditoriaId,
      "X-Reporte-Numero-Informe": resultado.numeroInforme,
      "Access-Control-Expose-Headers":
        "Content-Disposition, X-Reporte-Auditoria-Id, X-Reporte-Numero-Informe",
    },
  });
}

function manejarErrorRuta(error: unknown, metodo: string) {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ message: error.message }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ message: error.message }, { status: 403 });
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ message: error.message }, { status: 404 });
  }

  console.error(`Error en ${metodo} /api/reportes/senapred/alfa37g:`, error);
  return NextResponse.json(
    { message: "Error interno del servidor al generar el Informe ALFA oficial." },
    { status: 500 }
  );
}

/**
 * GET /api/reportes/senapred/alfa37g
 *
 * Deshabilitado (PCG-05): no se permiten mutaciones de correlativo oficial vía GET.
 * Utilice GET /api/reportes/senapred/alfa37g/borrador para lectura y POST para emitir.
 */
export async function GET() {
  return NextResponse.json(
    {
      message:
        "Método GET no permitido para emisión oficial. Utilice GET /api/reportes/senapred/alfa37g/borrador para vista previa y POST /api/reportes/senapred/alfa37g para emitir.",
    },
    { status: 405, headers: { Allow: "POST" } }
  );
}

/**
 * POST /api/reportes/senapred/alfa37g
 *
 * Emite y descarga el Informe ALFA oficial SENAPRED (PDF 1 página Landscape o CSV)
 * con los datos revisados/completados por el Supervisor y registra auditoría.
 * Requiere permiso RBAC `reportes:senapred:exportar`.
 */
export async function POST(request: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(request);
    if (!usuarioId) {
      return NextResponse.json(
        { message: "Se requiere cabecera de autenticación Authorization: Bearer <token>." },
        { status: 401 }
      );
    }

    const usuario = await verificarPermiso(
      usuarioId,
      PERMISO_REPORTES_SENAPRED_EXPORTAR
    );

    const ip = obtenerIpCliente(request);
    const rl = await verificarRateLimit({
      clave: `alfa37g:${usuario.id}:${ip}`,
      limite: 10,
      ventanaSegundos: 300,
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { message: "Límite de emisión de informes ALFA excedido. Intente más tarde." },
        { status: 429, headers: { "Retry-After": String(rl.reintentarEnSegundos) } }
      );
    }

    let bodyRaw: unknown;
    try {
      bodyRaw = await request.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 }
      );
    }

    const validacion = EmitirInformeAlfaBodySchema.safeParse(bodyRaw);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Los datos del Informe ALFA son inválidos.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const resultado = await emitirInformeAlfaSenapredService(validacion.data, usuario, {
      ip,
      userAgent: request.headers.get("user-agent"),
    });
    return construirRespuestaArchivo(resultado);
  } catch (error: unknown) {
    return manejarErrorRuta(error, "POST");
  }
}
