import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * Sintaxis tolerante para RUT chileno:
 * - Solo dígitos + DV (con o sin guion): 1-9, 19, 12345678-5, 123456785
 * - Con puntos de miles + guion + DV: 1.234-3, 12.345.678-5, 11.111.112-K
 * Rechaza prefijos/caracteres basura ("RUT: 12.345.678-5") o puntos mal ubicados ("12.34.567-8").
 */
const RUT_SYNTAX_REGEX = /^(?:\d{1,8}|\d{1,3}(?:\.\d{3})+)-?[\dkK]$/;

/**
 * Calcula el dígito verificador chileno (Módulo 11) para un cuerpo numérico entero >= 1.
 */
export function calcularDvRut(cuerpoNumerico: string): string {
  let suma = 0;
  let multiplicador = 2;
  for (let i = cuerpoNumerico.length - 1; i >= 0; i--) {
    suma += Number(cuerpoNumerico[i]) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

/**
 * Valida un RUT chileno mediante Módulo 11.
 * Acepta cuerpos de 1 a 8 dígitos (>= 1, ej. desde 1-9 hasta 99.999.999-X),
 * con o sin puntos y con o sin guion. Rechaza 0-0 y prefijos basura.
 */
export function validarRutChileno(rut: string): boolean {
  if (!rut || typeof rut !== "string") return false;
  const trimmed = rut.trim();
  if (!RUT_SYNTAX_REGEX.test(trimmed)) return false;

  const limpio = trimmed.replace(/[.-]/g, "").toUpperCase();
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);

  if (cuerpo.length < 1 || cuerpo.length > 8 || !/^\d+$/.test(cuerpo)) {
    return false;
  }

  const cuerpoSinCeros = cuerpo.replace(/^0+/, "");
  if (cuerpoSinCeros.length === 0) {
    return false;
  }

  return dv === calcularDvRut(cuerpoSinCeros);
}

/**
 * Normaliza un RUT chileno al formato canónico BD/API: 'XXXXXXXX-Y'
 * (sin puntos, sin ceros a la izquierda, con guion y DV en mayúscula).
 */
export function normalizarRutChileno(rut: string): string {
  const limpio = rut.trim().replace(/[.-]/g, "").toUpperCase();
  if (limpio.length < 2) return limpio;
  const cuerpo = limpio.slice(0, -1).replace(/^0+/, "") || "0";
  const dv = limpio.slice(-1);
  return `${cuerpo}-${dv}`;
}

/**
 * Normaliza el RUT si es válido según Módulo 11; en caso contrario retorna el texto recortado.
 */
export function normalizarRutSiValido(rut: string): string {
  if (!rut || typeof rut !== "string") return "";
  return validarRutChileno(rut) ? normalizarRutChileno(rut) : rut.trim();
}

/**
 * Formatea un RUT chileno con puntos de miles y guion para visualización ('12.345.678-5', '1-9').
 * Preserva valores enmascarados PII que contengan '*'.
 */
export function formatearRutConPuntos(rut: string | null | undefined): string {
  if (!rut) return "";
  const trimmed = rut.trim();
  if (!trimmed || trimmed.includes("*")) return trimmed;

  const limpio = trimmed.replace(/[^0-9kK]/g, "").toUpperCase();
  if (limpio.length < 2) return limpio;

  const cuerpoRaw = limpio.slice(0, -1);
  const cuerpo = cuerpoRaw.replace(/^0+/, "") || "0";
  const dv = limpio.slice(-1);

  let formateado = "";
  let contador = 0;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    formateado = cuerpo[i] + formateado;
    contador++;
    if (contador === 3 && i !== 0) {
      formateado = `.${formateado}`;
      contador = 0;
    }
  }

  return `${formateado}-${dv}`;
}

/**
 * Elimina espacios, guiones y paréntesis de un número telefónico.
 */
export function limpiarTelefonoChileno(telefono: string): string {
  if (!telefono || typeof telefono !== "string") return "";
  return telefono.replace(/[\s\-()]/g, "").trim();
}

/**
 * Valida un número telefónico chileno bajo el plan de numeración SUBTEL (9 dígitos nacionales [2-9]XXXXXXXX).
 * Acepta móviles (9...), fijo RM (2...), fijos regionales (ej. Valdivia 63...) y VoIP (44...),
 * con o sin prefijo +56 / 56.
 */
export function validarTelefonoChileno(telefono: string): boolean {
  const limpio = limpiarTelefonoChileno(telefono);
  if (!limpio) return false;
  return /^(?:\+?56)?[2-9]\d{8}$/.test(limpio);
}

/**
 * Normaliza un número telefónico chileno al formato canónico E.164 '+56XXXXXXXXX'.
 */
export function normalizarTelefonoChileno(telefono: string): string {
  const limpio = limpiarTelefonoChileno(telefono);
  const match = limpio.match(/^(?:\+?56)?([2-9]\d{8})$/);
  return match ? `+56${match[1]}` : telefono.trim();
}

/**
 * Normaliza el teléfono a E.164 si es un número chileno válido; si no (p.ej. anexo interno Asterisk),
 * retorna el texto recortado sin corromperlo.
 */
export function normalizarTelefonoSiValido(telefono: string): string {
  if (!telefono || typeof telefono !== "string") return "";
  return validarTelefonoChileno(telefono)
    ? normalizarTelefonoChileno(telefono)
    : telefono.trim();
}

/**
 * Formatea un teléfono chileno para visualización humana:
 * - Móvil (9) y fijo RM (2): '+56 9 1234 5678' / '+56 2 2123 4567'
 * - Fijos regionales (ej. Valdivia 63): '+56 63 228 8600'
 * Preserva valores enmascarados PII que contengan '*'.
 */
export function formatearTelefonoVisual(telefono: string | null | undefined): string {
  if (!telefono) return "";
  const trimmed = telefono.trim();
  if (!trimmed || trimmed.includes("*")) return trimmed;
  if (!validarTelefonoChileno(trimmed)) return trimmed;

  const e164 = normalizarTelefonoChileno(trimmed);
  const nacional = e164.slice(3);

  if (nacional.startsWith("9") || nacional.startsWith("2")) {
    return `+56 ${nacional[0]} ${nacional.slice(1, 5)} ${nacional.slice(5)}`;
  }

  return `+56 ${nacional.slice(0, 2)} ${nacional.slice(2, 5)} ${nacional.slice(5)}`;
}

/**
 * Schema Zod reutilizable para RUT chileno obligatorio (valida Módulo 11 y normaliza a 'XXXXXXXX-Y').
 */
export const RutChilenoSchema = z
  .string()
  .trim()
  .min(2, "El RUT es obligatorio.")
  .refine(validarRutChileno, {
    message: "El RUT ingresado no es válido (verifique cuerpo y dígito verificador Módulo 11).",
  })
  .transform(normalizarRutChileno)
  .openapi({
    description: "RUT chileno validado con Módulo 11 y normalizado (XXXXXXXX-Y)",
    example: "12345678-5",
  });

/**
 * Schema Zod reutilizable para RUT chileno opcional/nullable.
 * Strings vacíos se normalizan a undefined (o null si entró null).
 */
export const RutChilenoOpcionalSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null) return null;
    if (val === undefined) return undefined;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  })
  .refine((val) => val === undefined || val === null || validarRutChileno(val), {
    message: "El RUT ingresado no es válido (verifique cuerpo y dígito verificador Módulo 11).",
  })
  .transform((val) => (typeof val === "string" ? normalizarRutChileno(val) : val));

/**
 * Schema Zod reutilizable para teléfono chileno obligatorio (normaliza a '+56XXXXXXXXX').
 */
export const TelefonoChilenoSchema = z
  .string()
  .trim()
  .min(1, "El número de teléfono es obligatorio.")
  .refine(validarTelefonoChileno, {
    message: "El teléfono debe ser un número chileno válido (ej. +56912345678 o +56632288600).",
  })
  .transform(normalizarTelefonoChileno)
  .openapi({
    description: "Número telefónico chileno normalizado en formato E.164 (+56XXXXXXXXX)",
    example: "+56912345678",
  });

/**
 * Schema Zod reutilizable para teléfono chileno opcional/nullable.
 * Strings vacíos se normalizan a undefined (o null si entró null).
 */
export const TelefonoChilenoOpcionalSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null) return null;
    if (val === undefined) return undefined;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  })
  .refine((val) => val === undefined || val === null || validarTelefonoChileno(val), {
    message: "El teléfono debe ser un número chileno válido (ej. +56912345678 o +56632288600).",
  })
  .transform((val) => (typeof val === "string" ? normalizarTelefonoChileno(val) : val));
