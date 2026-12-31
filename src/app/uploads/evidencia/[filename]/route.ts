import { createReadStream, promises as fs } from "fs";
import path from "path";
import { Readable } from "stream";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getEvidenciaDir } from "@/modules/evidencia/evidencia.storage";
import { exigirUsuarioId } from "@/modules/seguridad/auth.guard";
import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";
import {
  PERMISO_CREAR_REPORTES,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_ASISTENCIA_SOCIAL,
  PERMISO_LEER_INCIDENTES,
  PERMISO_LEER_MISION,
} from "@/modules/seguridad/permisos.constants";
import {
  autorizarAccesoAdjunto,
} from "@/modules/seguridad/expediente-auth.service";
import { obtenerIpCliente, verificarRateLimit } from "@/lib/security/rate-limit";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  CABECERAS_SEGURIDAD_HTTP,
  construirCabecerasCors,
  esOrigenPermitido,
} from "@/lib/security/cors";

interface RouteContext {
  params: Promise<{ filename: string }>;
}

const MIME_POR_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".pdf": "application/pdf",
};

const NOMBRE_ARCHIVO_SEGURO_REGEX = /^[a-zA-Z0-9._-]+$/;

/**
 * Construye cabeceras CORS estrictas (sin wildcard ni reflejo arbitrario) y de seguridad privada.
 */
function buildMediaHeaders(
  request: NextRequest,
  extra: Record<string, string> = {}
): Record<string, string> {
  const origin = request.headers.get("origin");
  return {
    ...construirCabecerasCors(origin, {
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Range, Content-Type, Authorization",
      "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
      "Cache-Control": "private, no-store, max-age=0",
      Pragma: "no-cache",
      "X-Download-Options": "noopen",
      ...extra,
    }),
  };
}

/**
 * OPTIONS /uploads/evidencia/[filename]
 */
export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && !esOrigenPermitido(origin)) {
    return new NextResponse(null, {
      status: 403,
      headers: { Vary: "Origin", ...CABECERAS_SEGURIDAD_HTTP },
    });
  }

  return new NextResponse(null, {
    status: 204,
    headers: buildMediaHeaders(request, {
      "Access-Control-Max-Age": "86400",
    }),
  });
}

/**
 * GET /uploads/evidencia/[filename]
 *
 * Sirve evidencia multimedia de forma privada:
 * 1. Exige JWT válido (Bearer o cookie HttpOnly) y revocación vigente.
 * 2. Verifica permisos RBAC y autorización horizontal por unidad/caso.
 * 3. Sirve PDFs como attachment con CSP sandbox y usa streaming sin cargar todo en RAM.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const usuarioId = await exigirUsuarioId(request);
    const actor = await verificarAlgunPermiso(usuarioId, [
      PERMISO_CREAR_REPORTES,
      PERMISO_LEER_MISION,
      PERMISO_KANBAN_INCIDENTES,
      PERMISO_LEER_INCIDENTES,
      PERMISO_LEER_ASISTENCIA_SOCIAL,
    ]);

    const { filename } = await context.params;
    const ip = obtenerIpCliente(request);

    const rl = await verificarRateLimit({
      clave: `download:user:${actor.id}:ip:${ip}`,
      limite: Number(process.env.DOWNLOAD_RATE_LIMIT_MAX || "120"),
      ventanaSegundos: Number(process.env.DOWNLOAD_RATE_LIMIT_WINDOW_SEC || "60"),
    });
    if (!rl.permitido) {
      return NextResponse.json(
        { message: "Límite de descargas excedido. Intente nuevamente en unos segundos." },
        {
          status: 429,
          headers: buildMediaHeaders(request, {
            "Retry-After": String(rl.reintentarEnSegundos),
          }),
        }
      );
    }

    if (!filename || !NOMBRE_ARCHIVO_SEGURO_REGEX.test(filename) || filename.includes("..")) {
      return NextResponse.json(
        { message: "Nombre de archivo inválido." },
        { status: 400, headers: buildMediaHeaders(request) }
      );
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_POR_EXTENSION[ext];
    if (!contentType) {
      return NextResponse.json(
        { message: "Tipo de archivo no soportado." },
        { status: 404, headers: buildMediaHeaders(request) }
      );
    }

    // Verificar existencia en BD y autorización horizontal por unidad (coincidencia exacta, compatible con dedup SHA-256)
    const urlEsperada = `/uploads/evidencia/${filename}`;
    const registros = await db
      .selectFrom("adjunto")
      .select(["id", "incidente_id", "reporte_terreno_id", "nombre_archivo"])
      .where((eb) =>
        eb.or([
          eb("nombre_archivo", "=", filename),
          eb("url", "=", urlEsperada),
        ])
      )
      .execute();

    if (!registros || registros.length === 0) {
      return NextResponse.json(
        { message: "Evidencia no encontrada." },
        { status: 404, headers: buildMediaHeaders(request) }
      );
    }

    if (!actor.esAdmin) {
      let autorizadoAlguno = false;
      let ultimoError: unknown = null;
      for (const reg of registros) {
        try {
          await autorizarAccesoAdjunto(
            actor,
            {
              adjuntoId: reg.id,
              incidenteId: reg.incidente_id,
              reporteTerrenoId: reg.reporte_terreno_id,
            },
            { ruta: urlEsperada, metodo: "GET" }
          );
          autorizadoAlguno = true;
          break;
        } catch (err) {
          ultimoError = err;
        }
      }
      if (!autorizadoAlguno) {
        if (ultimoError instanceof ForbiddenError) {
          throw ultimoError;
        }
        throw new ForbiddenError(
          "No tiene autorización para acceder a evidencias de un expediente ajeno."
        );
      }
    }

    const evidenciaDir = path.resolve(getEvidenciaDir());
    const filePath = path.resolve(evidenciaDir, filename);
    if (!filePath.startsWith(evidenciaDir + path.sep)) {
      return NextResponse.json(
        { message: "Ruta de archivo inválida." },
        { status: 400, headers: buildMediaHeaders(request) }
      );
    }

    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return NextResponse.json(
        { message: "Archivo no encontrado." },
        { status: 404, headers: buildMediaHeaders(request) }
      );
    }

    const extraPdfHeaders: Record<string, string> =
      contentType === "application/pdf"
        ? {
            "Content-Disposition": `attachment; filename="${filename}"`,
            "Content-Security-Policy": "sandbox; default-src 'none'",
          }
        : {};

    const totalSize = stat.size;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        return new NextResponse(null, {
          status: 416,
          headers: buildMediaHeaders(request, {
            "Content-Range": `bytes */${totalSize}`,
          }),
        });
      }

      const start = parseInt(match[1], 10);
      const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

      if (start >= totalSize || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: buildMediaHeaders(request, {
            "Content-Range": `bytes */${totalSize}`,
          }),
        });
      }

      const chunkSize = end - start + 1;
      await registrarAuditoriaSeguridad({
        evento: "ADJUNTO_DESCARGADO",
        severidad: "INFO",
        modulo: "OPERACIONES",
        accion: "EVENTO",
        entidadTipo: "adjunto",
        entidadId: registros[0]?.id ?? null,
        entidadNombre: registros[0]?.nombre_archivo ?? filename,
        usuarioId: actor.id,
        ip,
        userAgent: request.headers.get("user-agent"),
        ruta: urlEsperada,
        metodo: "GET",
        codigoHttp: 206,
      });
      const stream = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream;
      return new NextResponse(stream, {
        status: 206,
        headers: buildMediaHeaders(request, {
          "Content-Type": contentType,
          "Content-Length": String(chunkSize),
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
          "Accept-Ranges": "bytes",
          ...extraPdfHeaders,
        }),
      });
    }

    await registrarAuditoriaSeguridad({
      evento: "ADJUNTO_DESCARGADO",
      severidad: "INFO",
      modulo: "OPERACIONES",
      accion: "EVENTO",
      entidadTipo: "adjunto",
      entidadId: registros[0]?.id ?? null,
      entidadNombre: registros[0]?.nombre_archivo ?? filename,
      usuarioId: actor.id,
      ip,
      userAgent: request.headers.get("user-agent"),
      ruta: urlEsperada,
      metodo: "GET",
      codigoHttp: 200,
    });
    const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
    return new NextResponse(stream, {
      status: 200,
      headers: buildMediaHeaders(request, {
        "Content-Type": contentType,
        "Content-Length": String(totalSize),
        "Accept-Ranges": "bytes",
        ...extraPdfHeaders,
      }),
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json(
        { message: error.message },
        { status: 401, headers: buildMediaHeaders(request) }
      );
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json(
        { message: error.message },
        { status: 403, headers: buildMediaHeaders(request) }
      );
    }
    return NextResponse.json(
      { message: "Archivo no encontrado." },
      { status: 404, headers: buildMediaHeaders(request) }
    );
  }
}
