import { describe, it, expect, vi } from "vitest";
import { crearDatosFibeValidos } from "./fibe.schema.test";
import {
  construirDatosFibeFallbackParaPdf,
  construirNombreArchivoFichaFibePdf,
  generarPdfFichaFibeOficial,
} from "../fibe.pdf";

describe("fibe.pdf - Generador PDF oficial Ficha Básica de Emergencia (FIBE)", () => {
  it("genera PDF A4 Landscape de 1 página con logo MDSF, todas las secciones y sin trazabilidad SGRAI", () => {
    const datos = crearDatosFibeValidos();
    datos.necesidadesEspeciales.necesidadesBasicasPrioritarias = [
      { prioridad: 1, categoria: "ALIMENTOS" },
      { prioridad: 2, categoria: "AGUA" },
      { prioridad: 3, categoria: "PANALES", tipoPanales: "AMBOS" },
    ];

    const pdfBuf = generarPdfFichaFibeOficial({
      folioFibe: "01.05.000001",
      datosFibe: datos,
    });
    const pdfStr = pdfBuf.toString("latin1");

    expect(pdfBuf.subarray(0, 8).toString("latin1")).toContain("%PDF-1.4");
    expect(pdfStr).toContain("/MediaBox [0 0 842 595]");
    expect(pdfStr).toContain("/Count 1");
    expect(pdfStr).toContain("/Subtype /Image");
    expect(pdfStr).toContain("/Filter /DCTDecode");
    expect(pdfStr).toContain("Folio 01.05.000001");
    expect(pdfStr).toContain("1. DIRECCI");
    expect(pdfStr).toContain("2. COMPOSICI");
    expect(pdfStr).toContain("3. NECESIDADES ESPECIALES");
    expect(pdfStr).toContain("4. INFORMACI");
    expect(pdfStr).toContain("5. APRECIACI");
    expect(pdfStr).toContain("6. REDES Y PARTICIPACI");
    expect(pdfStr).toContain("ORIGINAL - MUNICIPIO");
    expect(pdfStr).not.toContain("SGRAI Valdivia");
    expect(pdfStr).not.toContain("Folio Auditor");
    expect(pdfStr).toContain("%%EOF");
  });

  it("genera 2 páginas automáticamente cuando el hogar tiene más de 10 integrantes", () => {
    const datos = crearDatosFibeValidos();
    const baseInt = datos.composicionHogar.integrantes[0]!;
    datos.composicionHogar.integrantes = Array.from({ length: 12 }, (_, idx) => ({
      ...baseInt,
      numero: idx + 1,
      nombres: `Persona ${idx + 1}`,
      parentesco: idx === 0 ? "Jefatura hogar" : "Hijo/a",
    }));

    const pdfBuf = generarPdfFichaFibeOficial({
      folioFibe: "01.05.000099",
      datosFibe: datos,
    });
    const pdfStr = pdfBuf.toString("latin1");

    expect(pdfStr).toContain("/Count 2");
    expect(pdfStr).toContain("CONTINUACI");
    expect(pdfStr).toContain("Persona 12");
  });

  it("tolera fallback sin archivo de logo y construye fallback para expedientes legacy sin datos_fibe", () => {
    const spy = vi.spyOn(process, "cwd").mockReturnValue("/tmp/inexistente-sgrai");
    const fallback = construirDatosFibeFallbackParaPdf({
      codigo: "AS-2026-0001",
      descripcion: "Anegamiento por lluvias",
      direccionTexto: "Calle Los Alerces 1420",
      personasAfectadas: 2,
      contactoNombre: "Juan Pérez Soto",
      contactoRut: "12345678-5",
      nivelDanoVivienda: "MODERADO",
    });
    const pdfBuf = generarPdfFichaFibeOficial({
      folioFibe: "FIBE-2026-0001",
      datosFibe: fallback,
    });
    spy.mockRestore();

    const pdfStr = pdfBuf.toString("latin1");
    expect(pdfStr).toContain("MDSF");
    expect(pdfStr).toContain("Folio FIBE-2026-0001");
    expect(
      construirNombreArchivoFichaFibePdf("01.05.000001", "AS-2026-0001")
    ).toBe("ficha-fibe-01.05.000001-as-2026-0001.pdf");
  });
});
