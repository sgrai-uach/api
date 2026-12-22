import { describe, it, expect, vi } from "vitest";
import type { InformeAlfaOficialConsolidado } from "../senapred-alfa37g.schema";
import { crearMatrizAfectacionVacia } from "../senapred-alfa37g.utils";
import { generarPdfInformeAlfaOficial } from "../senapred-alfa37g.pdf";
import { escaparCeldaCsv, generarCsvInformeAlfaOficial } from "../senapred-alfa37g.csv";

function crearInformeEjemplo(): InformeAlfaOficialConsolidado {
  const matriz = crearMatrizAfectacionVacia();
  matriz.AFECTADAS = {
    adultasH: 32,
    adultasM: 43,
    nnaH: 12,
    nnaM: 16,
    total: 103,
  };
  matriz.DAMNIFICADAS = {
    adultasH: 4,
    adultasM: 5,
    nnaH: 0,
    nnaM: 0,
    total: 9,
  };

  return {
    auditoriaId: "99999999-0000-4000-8000-000000000001",
    formato: "pdf",
    nombreArchivo: "informe-alfa-36-a-2026-atp-2026-0001.pdf",
    emitidoEnIso: "2026-07-09T16:43:00.000Z",
    emitidoEnTextoChile: "09-07-2026 12:43",
    numeroInforme: "36 A/2026",
    anioInforme: 2026,
    correlativoAnual: 36,
    eventoAtp: {
      id: "50000000-0000-4000-8000-000000000001",
      codigo: "ATP-2026-0001",
      nombre: "Lluvias intensas y vientos moderados",
      tipoAmenaza: "METEOROLOGICA",
      nivelAlerta: "AMARILLA",
    },
    identificacion: {
      region: "De Los Ríos",
      provincia: "Valdivia",
      comuna: "Valdivia",
      fuente: "Dirección de Gestión de Riesgos de Desastres - Municipalidad de Valdivia",
      contacto: "Rodrigo Gutiérrez Reyes - 63288600",
    },
    ocurrencia: {
      fecha: "7/7/2026",
      hora: "5:00 AM",
    },
    tipoEvento: "METEOROLOGICO",
    tipoEventoOtro: null,
    afectacionPersonas: matriz,
    danoViviendas: {
      danoMenor: 36,
      danoMayor: 4,
      destruida: 1,
    },
    decisiones:
      "Despliegue de equipos en terreno atendiendo puntos críticos viales por anegamiento, acciones de evacuación de aguas lluvias de viviendas afectadas, coordinación, despliegue de trabajadoras sociales para levantamiento de ficha FIBE.",
    recursosInvolucrados:
      "Cuadrillas de funcionarios/as municipales operarios en terreno, asistentes sociales, equipamiento motobombas, maquinaria pesada (Retroexcavadora), camiones, camionetas municipales, dependencias municipales.",
    evaluacionNecesidades:
      "41 kit de aseo y desinfección - 41 cajas de alimento - 36 kit hombre - 48 kit mujer - 28 kit infantil - 5 Kit de habitabilidad",
    observaciones:
      "Alerta Amarilla lluvias intensas y vientos moderados en la comuna de Valdivia viviendas afectadas 41, el presente informe ALFA es conforme a información FIBE días 08/07/26 al 09/07/26, quedando FIBE pendiente del día 9/7/26.",
    responsable: {
      identificacion: "Rodrigo A. Gutiérrez Reyes",
      fecha: "7/9/2026",
      hora: "12:43 hr",
    },
    filtros: {
      fechaDesde: null,
      fechaHasta: null,
      cuadranteId: null,
      cuadranteNombre: "Todas las cuadrantes comunales",
    },
    resumenMetricas: {
      numeroInforme: "36 A/2026",
      totalPersonasAfectadas: 112,
      totalNnaAfectados: 28,
      viviendasDanoMenor: 36,
      viviendasDanoMayor: 4,
      viviendasDestruidas: 1,
      totalViviendasAfectadas: 41,
      tipoEvento: "METEOROLOGICO",
    },
  };
}

describe("senapred-alfa37g generators (PDF Landscape + CSV oficial)", () => {
  it("genera PDF oficial A4 Landscape de 1 página con logo SENAPRED e imagen DCTDecode", () => {
    const informe = crearInformeEjemplo();
    const pdfBuf = generarPdfInformeAlfaOficial(informe);
    const pdfStr = pdfBuf.toString("latin1");

    expect(pdfBuf.subarray(0, 8).toString("latin1")).toContain("%PDF-1.4");
    expect(pdfStr).toContain("/MediaBox [0 0 842 595]");
    expect(pdfStr).toContain("/Count 1");
    expect(pdfStr).toContain("/Subtype /Image");
    expect(pdfStr).toContain("/Filter /DCTDecode");
    expect(pdfStr).toContain("INFORME ALFA");
    expect(pdfStr).toContain("36 A/2026");
    expect(pdfStr).toContain("103");
    expect(pdfStr).toContain("36");
    expect(pdfStr).toContain("12:43 hr");
    expect(pdfStr).not.toContain("SGRAI Valdivia");
    expect(pdfStr).not.toContain("Folio Auditor");
    expect(pdfStr).toContain("%%EOF");
  });

  it("tolera fallback sin archivo de logo cuando no está en disco", () => {
    const spy = vi.spyOn(process, "cwd").mockReturnValue("/tmp/inexistente-sgrai");
    const pdfBuf = generarPdfInformeAlfaOficial(crearInformeEjemplo());
    spy.mockRestore();

    expect(pdfBuf.toString("latin1")).toContain("/MediaBox [0 0 842 595]");
    expect(pdfBuf.toString("latin1")).toContain("SENAPRED");
  });

  it("genera CSV UTF-8 con BOM, las 10 secciones y protección CSV Formula Injection", () => {
    const informe = crearInformeEjemplo();
    informe.decisiones = "=CMD('calc')";

    const csvBuf = generarCsvInformeAlfaOficial(informe);
    const texto = csvBuf.toString("utf8");

    expect(texto.startsWith("\uFEFF")).toBe(true);
    expect(texto).toContain("INFORME ALFA - SISTEMA DE EVALUACION DE DANOS Y NECESIDADES");
    expect(texto).toContain("N Informe;36 A/2026");
    expect(texto).toContain("METEOROLOGICO;X");
    expect(texto).toContain("AFECTADAS;32;43;12;16;103");
    expect(texto).toContain("DAMNIFICADAS;4;5;0;0;9");
    expect(texto).toContain("Dano Menor;36");
    expect(texto).toContain("'=CMD('calc')");
    expect(escaparCeldaCsv("+SUM(A1)")).toBe("'+SUM(A1)");
  });
});
