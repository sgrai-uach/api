import { NextRequest, NextResponse } from "next/server";
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from "@/modules/seguridad/errors";
import { LoginRequestSchema } from "@/modules/seguridad/schema";
import { seguridadService } from "@/modules/seguridad/service";
import {
  AUTH_COOKIE_NAME,
  obtenerOpcionesCookieSesion,
} from "@/modules/seguridad/jwt";
import {
  obtenerIpCliente,
  verificarRateLimit,
} from "@/lib/security/rate-limit";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";

/**
 * POST /api/seguridad/login
 *
 * Inicia sesión con credenciales institucionales (correo o RUT y contraseña).
 * Aplica rate-limiting por IP, emite cookie HttpOnly de sesión y retorna JWT + perfil.
 */
export async function POST(request: NextRequest) {
  const ip = obtenerIpCliente(request);
  const userAgent = request.headers.get("user-agent");

  const rateLimit = await verificarRateLimit({
    clave: `login:ip:${ip}`,
    limite: Number(process.env.AUTH_RATE_LIMIT_MAX || "15"),
    ventanaSegundos: Number(process.env.AUTH_RATE_LIMIT_WINDOW_SEC || "60"),
  });

  if (!rateLimit.permitido) {
    await registrarAuditoriaSeguridad({
      evento: "LOGIN_RATE_LIMIT_EXCEDIDO",
      severidad: "HIGH",
      ip,
      userAgent,
      ruta: "/api/seguridad/login",
      metodo: "POST",
      codigoHttp: 429,
    });
    return NextResponse.json(
      {
        error: "Demasiados intentos de inicio de sesión. Intente nuevamente más tarde.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.reintentarEnSegundos),
        },
      }
    );
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Cuerpo de solicitud inválido o JSON mal formado" },
        { status: 400 }
      );
    }

    const parseResult = LoginRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: "Datos de autenticación inválidos",
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const response = await seguridadService.login(parseResult.data, {
      ip,
      userAgent,
    });

    const expMs = Date.parse(response.data.expiraEn);
    const maxAgeSeconds = Number.isFinite(expMs)
      ? Math.max(60, Math.floor((expMs - Date.now()) / 1000))
      : 8 * 3600;

    const nextResponse = NextResponse.json(response, { status: 200 });
    nextResponse.cookies.set(
      AUTH_COOKIE_NAME,
      response.data.token,
      obtenerOpcionesCookieSesion(maxAgeSeconds)
    );
    return nextResponse;
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    if (error instanceof BadRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error en POST /api/seguridad/login:", error);
    return NextResponse.json(
      { error: "Error interno al procesar el inicio de sesión" },
      { status: 500 }
    );
  }
}
