import { describe, it, expect } from "vitest";
import {
  envolverTextoLineas,
  generarPdfInformeAlfa37g,
  medirAnchoTextoPt,
} from "../senapred-alfa37g.pdf";
import { escaparCeldaCsv, generarCsvInformeAlfa37g } from "../senapred-alfa37g.csv";
import type { InformeAlfa37gConsolidado } from "../senapred-alfa37g.schema";

function crearInformeEjemplo(): InformeAlfa37gConsolidado {
  return {
    metadatos: {
      tipoReporte: "SENAPRED_ALFA_37G",
      formato: "pdf",
      auditoriaId: "11111111-2222-4333-8444-555555555555",
      emitidoEnIso: "2026-10-31T15:00:00.000Z",
      emitidoEnTextoChile: "31-10-2026, 12:00",
      nombreArchivo: "informe-alfa-37g-comuna-valdivia-2026-10-01_a_2026-10-31.pdf",
      solicitante: {
        id: "usr-sup",
        nombre: "María José Ñanco",
        rol: "Supervisor Estratégico",
        rut: "12345678-9",
        email: "maria.nanco@valdivia.cl",
        delegacionNombre: "Delegación Municipal Sur",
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
      totalIncidentes: 7,
      porEstadoIcs: {
        reportado: 0,
        verificando: 0,
        enAtencion: 1,
        resuelto: 6,
        noAbordable: 0,
      },
      porPrioridad: {
        critica: 0,
        alta: 4,
        media: 2,
        baja: 1,
      },
      porTipologia: [
        { tipologia: "=Inundación;Sector Sur", cantidad: 5 },
        { tipologia: "Anegamiento de calzada", cantidad: 1 },
        { tipologia: "Caída de árbol", cantidad: 1 },
      ],
      porDelegacion: [
        {
          delegacionId: "del-1",
          delegacionNombre: "Delegación Municipal Sur",
          totalIncidentes: 3,
          resueltos: 3,
          activos: 0,
        },
        {
          delegacionId: "del-2",
          delegacionNombre: "Delegación Municipal Norte",
          totalIncidentes: 2,
          resueltos: 1,
          activos: 1,
        },
      ],
      operativosPrevencion: 0,
      operativosRecuperacion: 0,
    },
    catastroPersonas: {
      personasAfectadas: 23,
      familiasAfectadas: 6,
      ninos: 0,
      adultosMayores: 0,
      personasDiscapacitadas: 0,
      personasElectrodependientes: 0,
      mascotasAfectadas: 0,
      casosAsistenciaSocialFibe: 3,
      incidentesConEvaluacionTerreno: 3,
    },
    evaluacionHabitacional: {
      viviendasSinDano: 7,
      viviendasDanoMenor: 0,
      viviendasDanoMayor: 0,
      viviendasDestruidasInhabitables: 0,
      totalViviendasEvaluadas: 7,
      totalViviendasConDano: 0,
      porDelegacion: [
        {
          delegacionNombre: "Delegación Municipal Norte",
          sinDano: 3,
          danoMenor: 0,
          danoMayor: 0,
          destruidaInhabitable: 0,
          totalEvaluadas: 3,
        },
        {
          delegacionNombre: "Delegación Municipal Sur",
          sinDano: 2,
          danoMenor: 0,
          danoMayor: 0,
          destruidaInhabitable: 0,
          totalEvaluadas: 2,
        },
      ],
    },
    despliegueRecursos: {
      totalMisiones: 5,
      misionesPorTipo: [{ tipoMision: "ATENCION_CUADRILLA", cantidad: 5 }],
      misionesPorEstado: [{ estado: "COMPLETADA", cantidad: 5 }],
      totalPatrullasMovilizadas: 2,
      totalCuadrillasMovilizadas: 2,
      totalHorasHombre: 1,
      cuadrillas: [
        {
          cuadrillaId: "cua-1",
          nombre: "Cuadrilla Alfa — Delegación Sur",
          delegacionNombre: "Delegación Municipal Sur",
          misionesAsignadas: 1,
          horasHombre: 1,
        },
        {
          cuadrillaId: "cua-2",
          nombre: "Cuadrilla Beta — Delegación Norte",
          delegacionNombre: "Delegación Municipal Norte",
          misionesAsignadas: 1,
          horasHombre: 0,
        },
      ],
      recursosMovilizados: [
        {
          recursoId: "rec-1",
          nombre: "Camioneta Doble Cabina Cuadrilla Beta Valdivia",
          delegacionNombre: "Delegación Municipal Norte",
          cantidadMovilizada: 1,
          cantidadConsumida: 0,
          estadoActual: "ASIGNADO",
        },
        {
          recursoId: "rec-2",
          nombre: "Motobomba Alta Presión Honda WT30X",
          delegacionNombre: "Delegación Municipal Sur",
          cantidadMovilizada: 1,
          cantidadConsumida: 0,
          estadoActual: "DISPONIBLE",
        },
      ],
    },
    resumenMetricas: {
      totalIncidentes: 7,
      operativosPrevencion: 0,
      operativosRecuperacion: 0,
      personasAfectadas: 23,
      familiasAfectadas: 6,
      viviendasConDano: 0,
      viviendasDanoMenor: 0,
      viviendasDanoMayor: 0,
      viviendasDestruidasInhabitables: 0,
      totalMisiones: 5,
      totalCuadrillasMovilizadas: 2,
      totalPatrullasMovilizadas: 2,
      totalHorasHombre: 1,
    },
  };
}

describe("Generadores Informe Alfa 37G (PDF y CSV)", () => {
  it("medirAnchoTextoPt y envolverTextoLineas envuelven texto largo sin truncar con '...'", () => {
    expect(medirAnchoTextoPt("Operativos Recuperación:", 8.5, "F2")).toBeGreaterThan(100);

    const lineas = envolverTextoLineas(
      "Camioneta Doble Cabina Cuadrilla Beta Valdivia",
      170,
      8.5,
      "F1"
    );
    expect(lineas.length).toBeGreaterThanOrEqual(2);
    expect(lineas.join(" ")).toBe("Camioneta Doble Cabina Cuadrilla Beta Valdivia");
    expect(lineas.join(" ")).not.toContain("...");
  });

  it("generarPdfInformeAlfa37g produce PDF 1.4 con fecha destacada, sin truncamientos y Sección VI de Datos de Emisión", () => {
    const buffer = generarPdfInformeAlfa37g(crearInformeEjemplo());
    const contenido = buffer.toString("latin1");

    expect(buffer.byteLength).toBeGreaterThan(1500);
    expect(contenido.startsWith("%PDF-1.4")).toBe(true);
    expect(contenido).toContain("xref");
    expect(contenido).toContain("%%EOF");

    // Banda destacada de fecha de emisión en portada y cabecera de continuación
    expect(contenido).toContain("FECHA DE EMISI");
    expect(contenido).toContain("31-10-2026, 12:00");
    expect(contenido).toContain("Emitido: 31-10-2026, 12:00");

    // Secciones I a VI (con Sección VI reemplazada por Datos de Emisión y Trazabilidad)
    expect(contenido).toContain("IDENTIFICACI");
    expect(contenido).toContain("RESUMEN COMUNAL DE EVENTOS");
    expect(contenido).toContain("CATASTRO DE PERSONAS Y FAMILIAS AFECTADAS");
    expect(contenido).toContain("EVALUACI");
    expect(contenido).toContain("DESPLIEGUE DE RECURSOS");
    expect(contenido).toContain("DATOS DE EMISI");

    // Datos completos del emisor en Sección VI
    expect(contenido).toContain("12345678-9");
    expect(contenido).toContain("maria.nanco@valdivia.cl");
    expect(contenido).toContain("11111111-2222-4333-8444-555555555555");

    // Bloque antiguo eliminado
    expect(contenido).not.toContain("Timbre y Recepcion SENAPRED");
    expect(contenido).not.toContain("VALIDACION Y FIRMA INSTITUCIONAL");

    // Sin truncamientos '...' en nombres largos o nota metodológica
    expect(contenido).not.toContain("...");
    expect(contenido).toContain("prevalecen");
    expect(contenido).toContain("doble conteo");

    // Estados legibles sin enum crudo en la tabla de recursos
    expect(contenido).toContain("(Asignado)");
    expect(contenido).toContain("(Disponible)");
    expect(contenido).not.toContain("(ASIGNADO)");
  });

  it("generarCsvInformeAlfa37g incluye Fecha de Emision en Seccion I, estado legible y Seccion VI con datos del emisor", () => {
    const buffer = generarCsvInformeAlfa37g(crearInformeEjemplo());
    const texto = buffer.toString("utf8");

    expect(texto.startsWith("\uFEFF")).toBe(true);
    expect(texto).toContain("Fecha y Hora de Emision (Chile);31-10-2026, 12:00");
    expect(texto).not.toContain("Fecha Emision (Chile);");
    expect(texto).toContain(
      "Camioneta Doble Cabina Cuadrilla Beta Valdivia;Delegación Municipal Norte;1;0;Asignado"
    );
    expect(texto).toContain(
      "Motobomba Alta Presión Honda WT30X;Delegación Municipal Sur;1;0;Disponible"
    );
    expect(texto).toContain("SECCION VI - DATOS DE EMISION Y TRAZABILIDAD");
    expect(texto).toContain("RUT Emisor;12345678-9");
    expect(texto).toContain("Correo Institucional;maria.nanco@valdivia.cl");
    expect(texto).toContain("\"'=Inundación;Sector Sur\";5");
  });

  it("escaparCeldaCsv protege fórmulas maliciosas y comillas RFC 4180", () => {
    expect(escaparCeldaCsv("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escaparCeldaCsv("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(escaparCeldaCsv('@IMPORTXML("a","b")')).toBe('"\'@IMPORTXML(""a"",""b"")"');
    expect(escaparCeldaCsv('Texto; con "comillas"')).toBe('"Texto; con ""comillas"""');
  });
});
