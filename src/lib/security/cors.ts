const DEFAULT_DEV_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:7001",
  "https://localhost:3000",
  "https://localhost:3001",
  "https://localhost:7001",
];

/**
 * Cabeceras de seguridad HTTP globales aplicadas a respuestas de la API (PCG-05).
 */
export const CABECERAS_SEGURIDAD_HTTP: Record<string, string> = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

/**
 * Obtiene la lista blanca explícita de orígenes CORS permitidos.
 * Nunca utiliza wildcard '*'.
 */
export function obtenerOrigenesPermitidos(): string[] {
  const raw = process.env.ALLOWED_ORIGINS?.trim();
  if (raw) {
    return raw
      .split(",")
      .map((o) => o.trim().replace(/\/+$/, ""))
      .filter((o) => o.length > 0 && o !== "*");
  }

  if (process.env.NODE_ENV === "production") {
    return [];
  }

  return DEFAULT_DEV_ORIGINS;
}

/**
 * Verifica si un origen HTTP está explícitamente autorizado.
 */
export function esOrigenPermitido(origin: string | null | undefined): boolean {
  if (!origin) return false;
  const normalizado = origin.trim().replace(/\/+$/, "");
  const permitidos = obtenerOrigenesPermitidos();
  return permitidos.includes(normalizado);
}

/**
 * Construye las cabeceras CORS estrictas sin wildcard '*' ni X-User-Id.
 * Si el origen no está en la lista blanca, no incluye Access-Control-Allow-Origin.
 */
export function construirCabecerasCors(
  origin: string | null | undefined,
  extraHeaders: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: "Origin",
    ...CABECERAS_SEGURIDAD_HTTP,
    ...extraHeaders,
  };

  if (origin && esOrigenPermitido(origin)) {
    headers["Access-Control-Allow-Origin"] = origin.trim().replace(/\/+$/, "");
    headers["Access-Control-Allow-Credentials"] = "true";
    headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
    headers["Access-Control-Allow-Headers"] =
      "Content-Type, Authorization, X-CSRF-Token, X-Requested-With, X-Auth-Client, Accept, Range";
  }

  return headers;
}
