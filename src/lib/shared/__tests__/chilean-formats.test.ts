import { describe, it, expect } from "vitest";
import {
  calcularDvRut,
  validarRutChileno,
  normalizarRutChileno,
  normalizarRutSiValido,
  formatearRutConPuntos,
  limpiarTelefonoChileno,
  validarTelefonoChileno,
  normalizarTelefonoChileno,
  normalizarTelefonoSiValido,
  formatearTelefonoVisual,
  RutChilenoSchema,
  RutChilenoOpcionalSchema,
  TelefonoChilenoSchema,
  TelefonoChilenoOpcionalSchema,
} from "../chilean-formats";

describe("chilean-formats — RUT chileno (Módulo 11, 1 a 8 dígitos)", () => {
  it("calcula el DV correctamente para RUTs de 1 a 8 dígitos", () => {
    expect(calcularDvRut("1")).toBe("9");
    expect(calcularDvRut("2")).toBe("7");
    expect(calcularDvRut("3")).toBe("5");
    expect(calcularDvRut("6")).toBe("K");
    expect(calcularDvRut("10")).toBe("8");
    expect(calcularDvRut("1234")).toBe("3");
    expect(calcularDvRut("12345678")).toBe("5");
    expect(calcularDvRut("14000000")).toBe("0");
  });

  it("acepta RUTs cortos válidos (1 a 6 dígitos) con y sin puntos o guion", () => {
    expect(validarRutChileno("1-9")).toBe(true);
    expect(validarRutChileno("19")).toBe(true);
    expect(validarRutChileno("2-7")).toBe(true);
    expect(validarRutChileno("6-K")).toBe(true);
    expect(validarRutChileno("6-k")).toBe(true);
    expect(validarRutChileno("10-8")).toBe(true);
    expect(validarRutChileno("1.234-3")).toBe(true);
    expect(validarRutChileno("1234-3")).toBe(true);
    expect(validarRutChileno("12343")).toBe(true);
  });

  it("acepta RUTs de 7 y 8 dígitos válidos con y sin puntos o guion", () => {
    expect(validarRutChileno("7.654.321-6")).toBe(true);
    expect(validarRutChileno("7654321-6")).toBe(true);
    expect(validarRutChileno("12.345.678-5")).toBe(true);
    expect(validarRutChileno("12345678-5")).toBe(true);
    expect(validarRutChileno("123456785")).toBe(true);
    expect(validarRutChileno("11.111.112-K")).toBe(true);
    expect(validarRutChileno("11111112-k")).toBe(true);
    expect(validarRutChileno("14.000.000-0")).toBe(true);
  });

  it("rechaza RUT 1-7, cuerpo 0, DV incorrectos, prefijos basura y puntos mal ubicados", () => {
    expect(validarRutChileno("1-7")).toBe(false);
    expect(validarRutChileno("0-0")).toBe(false);
    expect(validarRutChileno("00000000-0")).toBe(false);
    expect(validarRutChileno("12.345.678-9")).toBe(false);
    expect(validarRutChileno("RUT: 12.345.678-5")).toBe(false);
    expect(validarRutChileno("12.34.567-8")).toBe(false);
    expect(validarRutChileno("123456789-0")).toBe(false);
    expect(validarRutChileno("1")).toBe(false);
    expect(validarRutChileno("")).toBe(false);
  });

  it("normaliza RUTs al formato canónico XXXXXXXX-Y sin puntos ni ceros iniciales", () => {
    expect(normalizarRutChileno("1-9")).toBe("1-9");
    expect(normalizarRutChileno("0001-9")).toBe("1-9");
    expect(normalizarRutChileno("1.234-3")).toBe("1234-3");
    expect(normalizarRutChileno("12.345.678-5")).toBe("12345678-5");
    expect(normalizarRutChileno("11111112-k")).toBe("11111112-K");
    expect(normalizarRutSiValido("12.345.678-5")).toBe("12345678-5");
    expect(normalizarRutSiValido("invalido")).toBe("invalido");
  });

  it("formatea RUTs con puntos para visualización preservando enmascarados PII", () => {
    expect(formatearRutConPuntos("1-9")).toBe("1-9");
    expect(formatearRutConPuntos("1234-3")).toBe("1.234-3");
    expect(formatearRutConPuntos("12345678-5")).toBe("12.345.678-5");
    expect(formatearRutConPuntos("12.***.***-5")).toBe("12.***.***-5");
    expect(formatearRutConPuntos("***-9")).toBe("***-9");
    expect(formatearRutConPuntos(null)).toBe("");
  });

  it("valida y transforma con RutChilenoSchema y RutChilenoOpcionalSchema", () => {
    expect(RutChilenoSchema.parse("1-9")).toBe("1-9");
    expect(RutChilenoSchema.parse("12.345.678-5")).toBe("12345678-5");
    expect(RutChilenoSchema.safeParse("1-7").success).toBe(false);
    expect(RutChilenoOpcionalSchema.parse("")).toBeUndefined();
    expect(RutChilenoOpcionalSchema.parse(null)).toBeNull();
    expect(RutChilenoOpcionalSchema.parse("1.234-3")).toBe("1234-3");
  });
});

describe("chilean-formats — Teléfono chileno (SUBTEL 9 dígitos / E.164)", () => {
  it("limpia espacios, guiones y paréntesis", () => {
    expect(limpiarTelefonoChileno("+56 (63) 228-8600")).toBe("+56632288600");
  });

  it("valida móviles, fijos RM, fijos regionales Valdivia y VoIP", () => {
    expect(validarTelefonoChileno("912345678")).toBe(true);
    expect(validarTelefonoChileno("+56912345678")).toBe(true);
    expect(validarTelefonoChileno("56912345678")).toBe(true);
    expect(validarTelefonoChileno("+56 9 1234 5678")).toBe(true);
    expect(validarTelefonoChileno("632288600")).toBe(true);
    expect(validarTelefonoChileno("+56 (63) 228-8600")).toBe(true);
    expect(validarTelefonoChileno("221234567")).toBe(true);
    expect(validarTelefonoChileno("442123456")).toBe(true);
  });

  it("rechaza teléfonos inválidos", () => {
    expect(validarTelefonoChileno("")).toBe(false);
    expect(validarTelefonoChileno("1234567")).toBe(false);
    expect(validarTelefonoChileno("012345678")).toBe(false);
    expect(validarTelefonoChileno("112345678")).toBe(false);
    expect(validarTelefonoChileno("+5491122334455")).toBe(false);
    expect(validarTelefonoChileno("abc123456")).toBe(false);
  });

  it("normaliza a E.164 +56XXXXXXXXX y preserva anexos con normalizarTelefonoSiValido", () => {
    expect(normalizarTelefonoChileno("912345678")).toBe("+56912345678");
    expect(normalizarTelefonoChileno("56632288600")).toBe("+56632288600");
    expect(normalizarTelefonoChileno("+56 2 2123 4567")).toBe("+56221234567");
    expect(normalizarTelefonoSiValido("4102")).toBe("4102");
    expect(normalizarTelefonoSiValido("912345678")).toBe("+56912345678");
  });

  it("formatea para visualización humana preservando enmascarados PII", () => {
    expect(formatearTelefonoVisual("+56912345678")).toBe("+56 9 1234 5678");
    expect(formatearTelefonoVisual("+56221234567")).toBe("+56 2 2123 4567");
    expect(formatearTelefonoVisual("+56632288600")).toBe("+56 63 228 8600");
    expect(formatearTelefonoVisual("+56 9 **** 3344")).toBe("+56 9 **** 3344");
    expect(formatearTelefonoVisual(null)).toBe("");
  });

  it("valida y transforma con TelefonoChilenoSchema y TelefonoChilenoOpcionalSchema", () => {
    expect(TelefonoChilenoSchema.parse("9 1234 5678")).toBe("+56912345678");
    expect(TelefonoChilenoSchema.safeParse("12345").success).toBe(false);
    expect(TelefonoChilenoOpcionalSchema.parse("")).toBeUndefined();
    expect(TelefonoChilenoOpcionalSchema.parse(null)).toBeNull();
    expect(TelefonoChilenoOpcionalSchema.parse("632288600")).toBe("+56632288600");
  });
});
