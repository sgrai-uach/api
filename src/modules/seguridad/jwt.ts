import { createHash, randomUUID } from "crypto";
import type { NextRequest } from "next/server";
import { SignJWT, decodeProtectedHeader, jwtVerify } from "jose";
import { obtenerJwtSecret, obtenerJwtSecretsVerificacion } from "@/lib/config/env";

export const AUTH_COOKIE_NAME = "sgrai_auth_token";
export const TERRENO_AUTH_COOKIE_NAME = "sgrai_terreno_auth_token";
export const JWT_ISSUER = "sgrai-api";
export const JWT_AUDIENCE = "sgrai-clients";

export type AmbitoCliente = "web" | "terreno";

/**
 * Resuelve el ámbito de cliente desde la cabecera `X-Auth-Client`.
 */
export function resolverAmbitoCliente(request: NextRequest): AmbitoCliente | null {
  const raw = request.headers.get("x-auth-client")?.trim().toLowerCase();
  if (raw === "terreno") return "terreno";
  if (raw === "web") return "web";
  return null;
}

export interface TokenPayload {
  sub: string;
  rut?: string;
  email?: string;
  rolId: string;
  rolCodigo: string;
  rolNombre: string;
  cuadranteId: string | null;
  puedeAccederTerreno?: boolean;
  soloTerreno?: boolean;
  jti?: string;
  ver?: number;
  exp?: number;
  [key: string]: unknown;
}

function obtenerClaveSecreta(): Uint8Array {
  return new TextEncoder().encode(obtenerJwtSecret());
}

function derivarKidJwt(secret: string): string {
  return createHash("sha256").update(secret).digest("hex").slice(0, 12);
}

function obtenerTiempoExpiracion(): string {
  return process.env.JWT_EXPIRES_IN || "8h";
}

/**
 * Extrae el token JWT desde la cabecera 'Authorization: Bearer <token>' o desde la cookie HttpOnly
 * correspondiente al ámbito del cliente (`sgrai_auth_token` para web, `sgrai_terreno_auth_token` para terreno).
 */
export function extraerTokenDesdeRequest(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.substring(7).trim();
      if (token) return token;
    }
    return null;
  }

  const ambito = resolverAmbitoCliente(request);
  if (ambito === "terreno") {
    return request.cookies?.get(TERRENO_AUTH_COOKIE_NAME)?.value?.trim() || null;
  }
  if (ambito === "web") {
    return request.cookies?.get(AUTH_COOKIE_NAME)?.value?.trim() || null;
  }

  // Sin X-Auth-Client (ej. <img>, descargas directas o tests sin cabecera):
  // inferir preferencia desde Referer pero mantener fallback compatible.
  let prefiereTerreno = false;
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      prefiereTerreno = new URL(referer).pathname.startsWith("/terreno");
    } catch {
      prefiereTerreno = false;
    }
  }

  const orden = prefiereTerreno
    ? [TERRENO_AUTH_COOKIE_NAME, AUTH_COOKIE_NAME]
    : [AUTH_COOKIE_NAME, TERRENO_AUTH_COOKIE_NAME];

  for (const cookieName of orden) {
    const val = request.cookies?.get(cookieName)?.value?.trim();
    if (val) return val;
  }
  return null;
}

/**
 * Construye opciones estándar de cookie de sesión HttpOnly para NextResponse.cookies.set.
 */
export function obtenerOpcionesCookieSesion(maxAgeSeconds: number) {
  const isProd = process.env.NODE_ENV === "production";
  const secure = isProd
    ? true
    : process.env.COOKIE_SECURE === "false"
      ? false
      : process.env.COOKIE_SECURE === "true";
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.max(0, maxAgeSeconds),
  };
}

/**
 * Genera un token JWT firmado criptográficamente (HS256) con kid, JTI único y versión de token.
 */
export async function generarTokenJwt(
  payload: TokenPayload,
  expiresIn?: string
): Promise<{ token: string; expiraEn: string; jti: string; maxAgeSeconds: number }> {
  const rawSecret = obtenerJwtSecret();
  const secretKey = new TextEncoder().encode(rawSecret);
  const kid = derivarKidJwt(rawSecret);
  const duracion = expiresIn || obtenerTiempoExpiracion();
  const jti = payload.jti || randomUUID();

  const claimsLimpios = {
    sub: payload.sub,
    rolId: payload.rolId,
    rolCodigo: payload.rolCodigo,
    rolNombre: payload.rolNombre,
    cuadranteId: payload.cuadranteId,
    puedeAccederTerreno: Boolean(payload.puedeAccederTerreno),
    soloTerreno: Boolean(payload.soloTerreno),
    ver: typeof payload.ver === "number" ? payload.ver : 1,
  };

  const jwt = await new SignJWT(claimsLimpios)
    .setProtectedHeader({ alg: "HS256", kid })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(duracion)
    .sign(secretKey);

  const { payload: verified } = await jwtVerify(jwt, secretKey, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  const expSeconds = verified.exp ?? Math.floor(Date.now() / 1000) + 8 * 3600;
  const maxAgeSeconds = Math.max(1, expSeconds - Math.floor(Date.now() / 1000));
  const expiraEn = new Date(expSeconds * 1000).toISOString();

  return { token: jwt, expiraEn, jti, maxAgeSeconds };
}

/**
 * Verifica la firma, vigencia y claims del token JWT.
 * Lanza error si el token es inválido, manipulado o ha expirado.
 */
export async function verificarTokenJwt(token: string): Promise<TokenPayload> {
  const secretos = obtenerJwtSecretsVerificacion();
  let kidToken: string | undefined;
  try {
    const header = decodeProtectedHeader(token);
    if (typeof header.kid === "string") {
      kidToken = header.kid;
    }
  } catch {
    // Dejar que jwtVerify falle con el error estándar
  }

  const ordenados = kidToken
    ? [...secretos].sort((a, b) =>
        derivarKidJwt(a) === kidToken ? -1 : derivarKidJwt(b) === kidToken ? 1 : 0
      )
    : secretos;

  let payload: Record<string, unknown> | null = null;
  let ultimoError: unknown = null;
  for (const secreto of ordenados) {
    try {
      const secretKey = new TextEncoder().encode(secreto);
      const res = await jwtVerify(token, secretKey, {
        algorithms: ["HS256"],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      payload = res.payload as Record<string, unknown>;
      break;
    } catch (err) {
      ultimoError = err;
    }
  }

  if (!payload) {
    throw ultimoError instanceof Error ? ultimoError : new Error("Token inválido.");
  }

  if (payload.iss && payload.iss !== JWT_ISSUER) {
    throw new Error("Emisor de token inválido.");
  }
  if (payload.aud && payload.aud !== JWT_AUDIENCE) {
    throw new Error("Audiencia de token inválida.");
  }

  return {
    sub: payload.sub as string,
    rut: (payload.rut as string) ?? "",
    email: (payload.email as string) ?? "",
    rolId: (payload.rolId as string) ?? "",
    rolCodigo: (payload.rolCodigo as string) ?? "",
    rolNombre: (payload.rolNombre as string) ?? "",
    cuadranteId: (payload.cuadranteId as string | null) ?? null,
    puedeAccederTerreno: Boolean(payload.puedeAccederTerreno),
    soloTerreno: Boolean(payload.soloTerreno),
    jti: typeof payload.jti === "string" ? payload.jti : undefined,
    ver: typeof payload.ver === "number" ? payload.ver : undefined,
    exp: typeof payload.exp === "number" ? payload.exp : undefined,
  };
}
