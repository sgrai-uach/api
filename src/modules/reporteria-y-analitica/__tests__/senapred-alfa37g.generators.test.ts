import { describe, it, expect } from "vitest";
import { generarPdfInformeAlfa37g } from "../senapred-alfa37g.pdf";
import { escaparCeldaCsv, generarCsvInformeAlfa37g } from "../senapred-alfa37g.csv";
import type { InformeAlfa37gConsolidado } from "../senapred-alfa37g.schema";

function crearInformeEjemplo(): InformeAlfa37gConsolidado {
  return {
    metadatos: {
      tipoReporte: "SENAPRED_ALFA_37G",
      formato: "pdf",
      auditoriaId: "11111111-2222-4333-8444-555555555555",
      emitidoEnIso: "2026-10-31T15:00:00.000Z",
      emitidoEnTextoChile: "31/10/2026 12:00",
      nombreArchivo: "informe-alfa-37g-comuna-valdivia-2026-10-01_a_2026-10-31.pdf",
      solicitante: {
        id: "usr-sup",
        nombre: "María José Ñanco",
        rol: "Supervisor Estratégico",
      },
      jurisdiccion: {
        region: "Región de Los Ríos",
        provincia: "Provincia de Valdivia",
        comuna: "Valdivia",
        organismo: "Ilustre Municipalidad de Valdivia — DGRD",
      },
      filtros: {
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        delegacionId: null,
        delegacionNombre: "Todas las delegaciones comunales",
        eventoAtpId: null,
        eventoAtpCodigo: null,
        eventoAtpNombre: null,
        eventoAtpTipoAmenaza: null,
        eventoAtpNivelAlerta: null,
      },
    },
    resumenEventos: {
      totalIncidentes: 4,
      porEstadoIcs: {
        reportado: 1,
        verificando: 0,
        enAtencion: 1,
        resuelto: 2,
        noAbordable: 0,
      },
      porPrioridad: {
        critica: 1,
        alta: 1,
        media: 2,
        baja: 0,
      },
      porTipologia: [
        { tipologia: "=Inundación;Sector Sur", cantidad: 3 },
        { tipologia: "Caída de árbol", cantidad: 1 },
      ],
      porDelegacion: [
        {
          delegacionId: "del-1",
          delegacionNombre: "Delegación Sur",
          totalIncidentes: 4,
          resueltos: 2,
          activos: 2,
        },
      ],
      operativosPrevencion: 2,
      operativosRecuperacion: 1,
    },
    catastroPersonas: {
      personasAfectadas: 12,
      familiasAfectadas: 4,
      ninos: 3,
      adultosMayores: 2,
      personasDiscapacitadas: 1,
      personasElectrodependientes: 1,
      mascotasAfectadas: 2,
      casosAsistenciaSocialFibe: 2,
      incidentesConEvaluacionTerreno: 3,
    },
    evaluacionHabitacional: {
      viviendasSinDano: 1,
      viviendasDanoMenor: 1,
      viviendasDanoMayor: 1,
      viviendasDestruidasInhabitables: 1,
      totalViviendasEvaluadas: 4,
      totalViviendasConDano: 3,
      porDelegacion: [
        {
          delegacionNombre: "Delegación Sur",
          sinDano: 1,
          danoMenor: 1,
          danoMayor: 1,
          destruidaInhabitable: 1,
          totalEvaluadas: 4,
        },
      ],
    },
    despliegueRecursos: {
      totalMisiones: 5,
      misionesPorTipo: [{ tipoMision: "ATENCION_CUADRILLA", cantidad: 5 }],
      misionesPorEstado: [{ estado: "COMPLETADA", cantidad: 5 }],
      totalPatrullasMovilizadas: 2,
      totalCuadrillasMovilizadas: 1,
      totalHorasHombre: 14.5,
      cuadrillas: [
        {
          cuadrillaId: "cua-1",
          nombre: "Cuadrilla Sur 1",
          delegacionNombre: "Delegación Sur",
          misionesAsignadas: 5,
          horasHombre: 14.5,
        },
      ],
      recursosMovilizados: [
        {
          recursoId: "rec-1",
          nombre: "Motobomba 4 pulgadas",
          delegacionNombre: "Delegación Sur",
          cantidadMovilizada: 2,
          cantidadConsumida: 0,
          estadoActual: "DISPONIBLE",
        },
      ],
    },
    resumenMetricas: {
      totalIncidentes: 4,
      operativosPrevencion: 2,
      operativosRecuperacion: 1,
      personasAfectadas: 12,
      familiasAfectadas: 4,
      viviendasConDano: 3,
      viviendasDanoMenor: 1,
      viviendasDanoMayor: 1,
      viviendasDestruidasInhabitables: 1,
      totalMisiones: 5,
      totalCuadrillasMovilizadas: 1,
      totalPatrullasMovilizadas: 2,
      totalHorasHombre: 14.5,
    },
  };
}

describe("Generadores Informe Alfa 37G (PDF y CSV)", () => {
  it("generarPdfInformeAlfa37g produce un PDF 1.4 válido con secciones Alfa 37G y xref", () => {
    const buffer = generarPdfInformeAlfa37g(crearInformeEjemplo());
    const contenido = buffer.toString("latin1");

    expect(buffer.byteLength).toBeGreaterThan(1500);
    expect(contenido.startsWith("%PDF-1.4")).toBe(true);
    expect(contenido).toContain("xref");
    expect(contenido).toContain("%%EOF");
    expect(contenido).toContain("INFORME ALFA 37G");
    expect(contenido).toContain("SECCION I.");
    expect(contenido).toContain("SECCION II.");
    expect(contenido).toContain("SECCION III.");
    expect(contenido).toContain("SECCION IV.");
    expect(contenido).toContain("SECCION V.");
    expect(contenido).toContain("SECCION VI.");
    expect(contenido).toContain("11111111-2222-4333-8444-555555555555");
  });

  it("generarCsvInformeAlfa37g incluye BOM UTF-8, delimitador ';' y neutraliza CSV Formula Injection", () => {
    const buffer = generarCsvInformeAlfa37g(crearInformeEjemplo());
    const texto = buffer.toString("utf8");

    expect(texto.startsWith("\uFEFF")).toBe(true);
    expect(texto).toContain("SECCION I - IDENTIFICACION Y ALCANCE");
    expect(texto).toContain("SECCION IV - EVALUACION HABITACIONAL");
    expect(texto).toContain("Motobomba 4 pulgadas;Delegación Sur;2;0;DISPONIBLE");
    expect(texto).toContain("\"'=Inundación;Sector Sur\";3");
  });

  it("escaparCeldaCsv protege fórmulas maliciosas y comillas RFC 4180", () => {
    expect(escaparCeldaCsv("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escaparCeldaCsv("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(escaparCeldaCsv('@IMPORTXML("a","b")')).toBe('"\'@IMPORTXML(""a"",""b"")"');
    expect(escaparCeldaCsv("Texto; con \"comillas\"")).toBe('"Texto; con ""comillas"""');
  });
});
