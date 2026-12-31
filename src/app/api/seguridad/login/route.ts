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
  TERRENO_AUTH_COOKIE_NAME,
  extraerTokenDesdeRequest,
  obtenerOpcionesCookieSesion,
  resolverAmbitoCliente,
  verificarTokenJwt,
} from "@/modules/seguridad/jwt";
import { revocarTokenJti } from "@/modules/seguridad/session-revocation.service";
import {
  evaluarCapacidadesTerreno,
} from "@/modules/seguridad/permisos.constants";
import {
  hashearIdentificadorRateLimit,
  obtenerIpCliente,
  verificarRateLimit,
} from "@/lib/security/rate-limit";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";

/**
 * POST /api/seguridad/login
 *
 * Inicia sesión con credenciales institucionales (correo o RUT y contraseña).
 * - Aplica rate-limiting compartido (Redis + fallback PostgreSQL) por IP, cuenta y par cuenta+IP.
 * - Por defecto emite cookie HttpOnly `sgrai_auth_token` sin exponer `token` en el JSON.
 * - Solo clientes no-navegador (sin `Origin` ni `Sec-Fetch-Mode`) que envíen
 *   `X-Auth-Mode: bearer` reciben `token` en JSON sin cookie.
 */
export async function POST(request: NextRequest) {
  const ip = obtenerIpCliente(request);
  const userAgent = request.headers.get("user-agent");
  const ventanaBase = Number(process.env.AUTH_RATE_LIMIT_WINDOW_SEC || "300");

  const rateLimitIp = await verificarRateLimit({
    clave: `login:ip:${ip}`,
    limite: Number(process.env.AUTH_RATE_LIMIT_MAX || "15"),
    ventanaSegundos: ventanaBase,
  });

  if (!rateLimitIp.permitido) {
    await registrarAuditoriaSeguridad({
      evento: "LOGIN_RATE_LIMIT_EXCEDIDO",
      severidad: "HIGH",
      ip,
      userAgent,
      ruta: "/api/seguridad/login",
      metodo: "POST",
      codigoHttp: 429,
      detalle: { dimension: "ip" },
    });
    return NextResponse.json(
      {
        error: "Demasiados intentos de inicio de sesión. Intente nuevamente más tarde.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimitIp.reintentarEnSegundos),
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

    const solicitaBearer =
      request.headers.get("x-auth-mode")?.trim().toLowerCase() === "bearer";
    const esNavegador = Boolean(
      request.headers.get("origin") || request.headers.get("sec-fetch-mode")
    );

    if (solicitaBearer && esNavegador) {
      return NextResponse.json(
        {
          error:
            "El modo X-Auth-Mode: bearer solo está permitido para clientes no-navegador.",
        },
        { status: 400 }
      );
    }

    const hashCuenta = hashearIdentificadorRateLimit(
      parseResult.data.identificador
    );

    const rateLimitCuenta = await verificarRateLimit({
      clave: `login:cuenta:${hashCuenta}`,
      limite: Number(process.env.AUTH_ACCOUNT_RATE_LIMIT_MAX || "10"),
      ventanaSegundos: ventanaBase,
    });

    if (!rateLimitCuenta.permitido) {
      await registrarAuditoriaSeguridad({
        evento: "LOGIN_RATE_LIMIT_EXCEDIDO",
        severidad: "HIGH",
        ip,
        userAgent,
        ruta: "/api/seguridad/login",
        metodo: "POST",
        codigoHttp: 429,
        detalle: { dimension: "cuenta", hashCuenta },
      });
      return NextResponse.json(
        {
          error: "Demasiados intentos de inicio de sesión para esta cuenta. Intente nuevamente más tarde.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimitCuenta.reintentarEnSegundos),
          },
        }
      );
    }

    const rateLimitPar = await verificarRateLimit({
      clave: `login:par:${hashCuenta}:${ip}`,
      limite: Number(process.env.AUTH_PAIR_RATE_LIMIT_MAX || "8"),
      ventanaSegundos: ventanaBase,
    });

    if (!rateLimitPar.permitido) {
      await registrarAuditoriaSeguridad({
        evento: "LOGIN_RATE_LIMIT_EXCEDIDO",
        severidad: "HIGH",
        ip,
        userAgent,
        ruta: "/api/seguridad/login",
        metodo: "POST",
        codigoHttp: 429,
        detalle: { dimension: "cuenta_ip", hashCuenta },
      });
      return NextResponse.json(
        {
          error: "Demasiados intentos de inicio de sesión desde este origen. Intente nuevamente más tarde.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimitPar.reintentarEnSegundos),
          },
        }
      );
    }

    const ambito = resolverAmbitoCliente(request);

    // Capturar posible sesión previa en cookie para revocar su JTI tras autenticar exitosamente
    const tokenPrevio = !solicitaBearer ? extraerTokenDesdeRequest(request) : null;

    const response = await seguridadService.login(parseResult.data, {
      ip,
      userAgent,
      ambito,
    });

    if (tokenPrevio) {
      try {
        const payloadPrevio = await verificarTokenJwt(tokenPrevio);
        if (payloadPrevio.jti) {
          await revocarTokenJti(payloadPrevio.jti, payloadPrevio.exp);
        }
      } catch {
        // Ignorar token previo inválido o expirado
      }
    }

    const capacidades = evaluarCapacidadesTerreno(
      response.data.usuario.permisos ?? []
    );
    const puedeAccederTerreno =
      response.data.usuario.puedeAccederTerreno ?? capacidades.puedeAccederTerreno;
    const soloTerreno =
      response.data.usuario.soloTerreno ?? capacidades.soloTerreno;

    if (ambito === "terreno" && !puedeAccederTerreno) {
      return NextResponse.json(
        { error: "Acceso restringido a personal con permiso de acceso a terreno." },
        { status: 403 }
      );
    }

    const tokenEmitido = response.data.token!;

    if (solicitaBearer && !esNavegador) {
      return NextResponse.json(
        {
          data: {
            token: tokenEmitido,
            tipoToken: "Bearer" as const,
            tipoSesion: "bearer" as const,
            expiraEn: response.data.expiraEn,
            usuario: response.data.usuario,
          },
        },
        { status: 200 }
      );
    }

    const expMs = Date.parse(response.data.expiraEn);
    const maxAgeSeconds = Number.isFinite(expMs)
      ? Math.max(60, Math.floor((expMs - Date.now()) / 1000))
      : 8 * 3600;

    const nextResponse = NextResponse.json(
      {
        data: {
          tipoSesion: "cookie" as const,
          expiraEn: response.data.expiraEn,
          usuario: response.data.usuario,
        },
      },
      { status: 200 }
    );

    const cookieObjetivo =
      ambito === "terreno" || soloTerreno
        ? TERRENO_AUTH_COOKIE_NAME
        : AUTH_COOKIE_NAME;

    nextResponse.cookies.set(
      cookieObjetivo,
      tokenEmitido,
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
