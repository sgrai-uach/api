import { describe, it, expect } from "vitest";
import {
  construirBorradorInformeAlfa,
  construirNombreArchivoInformeAlfa,
  extraerAfectacionInformeAlfa,
  extraerCorrelativoDesdeNumeroInforme,
  mapearTipoAmenazaAtpASenapred,
  normalizarMatrizAfectacionPersonas,
  normalizarNivelDanoViviendaSenapred,
} from "../senapred-alfa37g.utils";
import type { DatosCrudosAlfa37g } from "../senapred-alfa37g.repository";

describe("senapred-alfa37g.utils (Formato Oficial Informe ALFA)", () => {
  it("mapea tipo_amenaza de Evento ATP a las casillas oficiales SENAPRED", () => {
    expect(mapearTipoAmenazaAtpASenapred("METEOROLOGICA")).toBe("METEOROLOGICO");
    expect(mapearTipoAmenazaAtpASenapred("INUNDACION")).toBe("METEOROLOGICO");
    expect(mapearTipoAmenazaAtpASenapred("MAREJADAS")).toBe("METEOROLOGICO");
    expect(mapearTipoAmenazaAtpASenapred("REMOCION_EN_MASA")).toBe("REMOCION_EN_MASA");
    expect(mapearTipoAmenazaAtpASenapred("INCENDIO_FORESTAL")).toBe("INCENDIO_FORESTAL");
    expect(mapearTipoAmenazaAtpASenapred("SISMICA")).toBe("SISMO");
    expect(mapearTipoAmenazaAtpASenapred("OTRO")).toBe("OTRO");
  });

  it("normaliza nivel_dano_vivienda de FIBE H71 con precedencia sobre detalles preliminares", () => {
    expect(normalizarNivelDanoViviendaSenapred("NO_AFECTADA", "GRAVE_INHABITABLE")).toBe("SIN_DANO");
    expect(normalizarNivelDanoViviendaSenapred("LEVE", "GRAVE_INHABITABLE")).toBe("DANO_MENOR");
    expect(normalizarNivelDanoViviendaSenapred("MODERADO", "LEVE")).toBe("DANO_MAYOR");
    expect(normalizarNivelDanoViviendaSenapred("MAYOR_NO_HABITABLE", "LEVE")).toBe("DANO_MAYOR");
    expect(normalizarNivelDanoViviendaSenapred("DESTRUCCION_TOTAL", "LEVE")).toBe("DESTRUIDA");
    expect(normalizarNivelDanoViviendaSenapred(null, "GRAVE_INHABITABLE")).toBe("DESTRUIDA");
  });

  it("extrae integrantes (sexo H/M y edad Adultas>=18 / NNA<18) hacia la matriz SENAPRED", () => {
    const ext = extraerAfectacionInformeAlfa(
      {
        familias: [
          {
            nucleoFamiliarTotal: 4,
            nivelCompromisoVivienda: "LEVE",
            integrantes: [
              { sexo: "H", edad: 40 },
              { sexo: "M", edad: 37 },
              { sexo: "H", edad: 12 },
              { sexo: "M", edad: 8 },
            ],
          },
          {
            nucleoFamiliarTotal: 2,
            nivelCompromisoVivienda: "MODERADO",
            integrantes: [
              { sexo: "H", edad: 50 },
              { sexo: "M", edad: 48, clasificacionSenapred: "ALBERGADAS" },
            ],
          },
        ],
      },
      null,
      6,
      2
    );

    expect(ext.danoViviendas).toEqual({ danoMenor: 1, danoMayor: 1, destruida: 0 });
    expect(ext.matriz.AFECTADAS).toEqual({
      adultasH: 1,
      adultasM: 1,
      nnaH: 1,
      nnaM: 1,
      total: 4,
    });
    expect(ext.matriz.DAMNIFICADAS).toEqual({
      adultasH: 1,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
      total: 1,
    });
    expect(ext.matriz.ALBERGADAS).toEqual({
      adultasH: 0,
      adultasM: 1,
      nnaH: 0,
      nnaM: 0,
      total: 1,
    });
    expect(ext.personasDesagregadasAuto).toBe(6);
    expect(ext.personasSinDesgloseSexoEdad).toBe(0);
  });

  it("consolida borrador aplicando regla anti-doble conteo y precedencia FIBE H71", () => {
    const crudos: DatosCrudosAlfa37g = {
      incidentes: [
        {
          id: "inc-1",
          codigo: "INC-1",
          estado: "RESUELTO",
          prioridad: "ALTA",
          tipologia: "Anegamiento",
          cuadrante_id: "del-1",
          cuadrante_nombre: "Norte",
          requiere_asistencia_social: true,
          evento_atp_id: "atp-1",
          creado_en: new Date("2026-07-07T12:00:00Z"),
        },
      ],
      reportesTerrenoPorIncidente: [
        {
          incidente_id: "inc-1",
          mision_id: "mis-1",
          personas_afectadas: 99,
          detalles_evaluacion: {
            familias: [
              {
                nucleoFamiliarTotal: 99,
                nivelCompromisoVivienda: "LEVE",
              },
            ],
          },
          acciones_realizadas: "Evacuación de aguas lluvias en viviendas",
          resumen_tecnico: "Sector anegado",
          requiere_apoyo_adicional: true,
          detalle_apoyo_requerido: "50 sacos de arena",
          observaciones: null,
          version_reporte: 1,
          creado_en: new Date("2026-07-07T14:00:00Z"),
        },
      ],
      casosAsistenciaSocial: [
        {
          id: "as-1",
          codigo: "AS-1",
          incidente_id: "inc-1",
          cuadrante_id: "del-1",
          cuadrante_nombre: "Norte",
          estado: "EN_EVALUACION_FIBE",
          personas_afectadas: 3,
          familias_afectadas: 1,
          detalles_evaluacion: {
            familias: [
              {
                nucleoFamiliarTotal: 3,
                integrantes: [
                  { sexo: "H", edad: 35 },
                  { sexo: "M", edad: 33 },
                  { sexo: "M", edad: 5 },
                ],
              },
            ],
          },
          nivel_dano_vivienda: "DESTRUCCION_TOTAL",
          folio_fibe: "FIBE-2026-001",
          observaciones_fibe: null,
          fibe_registrada_en: new Date("2026-07-08T15:00:00Z"),
          asistente_social_id: "asist-1",
          creado_en: new Date("2026-07-08T14:00:00Z"),
        },
      ],
      operativosPrevencion: 1,
      operativosRecuperacion: 0,
      detalleOperativosPrevencion: [
        { id: "prev-1", nombre: "Limpieza colectores", sector: "Las Ánimas", estado: "COMPLETADA" },
      ],
      detalleOperativosRecuperacion: [],
      misiones: [
        {
          id: "mis-1",
          tipo_mision: "ATENCION_CUADRILLA",
          estado: "COMPLETADA",
          cuadrilla_id: "cuad-1",
          cuadrilla_nombre: "Cuadrilla Alfa",
          cuadrilla_cuadrante_nombre: "Norte",
          patrulla_id: "pat-1",
          horas_hombre: 4,
          materiales_consumidos: [],
        },
      ],
      recursosCuadrillas: [
        {
          recurso_id: "rec-1",
          nombre: "Motobomba",
          cuadrante_nombre: "Norte",
          estado: "DISPONIBLE",
          cantidad: 2,
        },
      ],
      recursosRecuperacion: [],
      recursosPrevencion: [],
      catalogoRecursos: [],
    };

    const borrador = construirBorradorInformeAlfa(crudos, {
      eventoAtp: {
        id: "atp-1",
        codigo: "ATP-2026-0001",
        nombre: "Sistema Frontal Julio 2026",
        descripcion: "Lluvias intensas y vientos moderados",
        tipo_amenaza: "METEOROLOGICA",
        nivel_alerta: "AMARILLA",
        estado: "ACTIVO",
        fecha_inicio: new Date("2026-07-07T09:00:00Z"),
        fecha_termino: new Date("2026-07-09T23:00:00Z"),
      },
      cuadrante: null,
      fechaDesde: null,
      fechaHasta: null,
      correlativoSugerido: 36,
      ahora: new Date("2026-07-09T16:43:00Z"),
      solicitante: {
        id: "user-1",
        nombre: "Rodrigo Gutiérrez Reyes",
        rol: "SUPERVISOR",
        telefono: "63288600",
      },
    });

    expect(borrador.numeroInformeSugerido).toBe("36 A/2026");
    expect(borrador.identificacion.contacto).toBe("Rodrigo Gutiérrez Reyes - 63288600");
    expect(borrador.ocurrencia).toEqual({ fecha: "7/7/2026", hora: "5:00 AM" });
    expect(borrador.tipoEvento).toBe("METEOROLOGICO");
    expect(borrador.danoViviendas).toEqual({ danoMenor: 0, danoMayor: 0, destruida: 1 });
    expect(borrador.afectacionPersonas.DAMNIFICADAS).toEqual({
      adultasH: 1,
      adultasM: 1,
      nnaH: 0,
      nnaM: 1,
      total: 3,
    });
    expect(borrador.decisiones).toContain("Evacuación de aguas lluvias en viviendas");
    expect(borrador.recursosInvolucrados).toContain("Cuadrilla Alfa");
    expect(borrador.recursosInvolucrados).toContain("Motobomba");
    expect(borrador.evaluacionNecesidades).toContain("50 sacos de arena");
    expect(borrador.observaciones).toContain("Alerta Amarilla Sistema Frontal Julio 2026");
    expect(borrador.observaciones).toContain("viviendas afectadas 1");
  });

  it("extrae correlativo y construye nombre de archivo limpio", () => {
    expect(extraerCorrelativoDesdeNumeroInforme("36 A/2026", 2026)).toEqual({
      correlativoAnual: 36,
      anioInforme: 2026,
    });
    expect(
      construirNombreArchivoInformeAlfa({
        numeroInforme: "36 A/2026",
        eventoAtpCodigo: "ATP-2026-0001",
        formato: "pdf",
      })
    ).toBe("informe-alfa-36-a-2026-atp-2026-0001.pdf");

    const mat = normalizarMatrizAfectacionPersonas({
      AFECTADAS: { adultasH: 32, adultasM: 43, nnaH: 12, nnaM: 16 },
      AISLADAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      ALBERGADAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      DAMNIFICADAS: { adultasH: 4, adultasM: 5, nnaH: 0, nnaM: 0 },
      DAMNIFICADAS_LABORALES: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      DESAPARECIDAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      EVACUADAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      EXTRAVIADAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      FALLECIDAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
      LESIONADAS: { adultasH: 0, adultasM: 0, nnaH: 0, nnaM: 0 },
    });
    expect(mat.AFECTADAS.total).toBe(103);
    expect(mat.DAMNIFICADAS.total).toBe(9);
  });

  it("incluye en Sección 7 materiales consumidos de reporte_terreno (recursoId, recurso_id y nombre fallback) (BUG-H46-API-08)", () => {
    const borrador = construirBorradorInformeAlfa(
      {
        incidentes: [],
        reportesTerrenoPorIncidente: [],
        casosAsistenciaSocial: [],
        operativosPrevencion: 0,
        operativosRecuperacion: 0,
        detalleOperativosPrevencion: [],
        detalleOperativosRecuperacion: [],
        misiones: [
          {
            id: "mis-1",
            tipo_mision: "RESPUESTA",
            estado: "COMPLETADA",
            cuadrilla_id: "cuad-1",
            cuadrilla_nombre: "Cuadrilla Sur",
            cuadrilla_cuadrante_nombre: "Sur",
            patrulla_id: null,
            horas_hombre: 4,
            materiales_consumidos: [
              { recursoId: "rec-cat-1", cantidad: 10 },
              { recurso_id: "rec-cat-2", nombre: "Fallback", cantidad: 5 },
              { nombre: "Sacos de Arena Manual", cantidad: 20 },
            ],
          },
        ],
        recursosCuadrillas: [],
        recursosRecuperacion: [],
        recursosPrevencion: [],
        catalogoRecursos: [
          { id: "rec-cat-1", nombre: "Motobomba 4 pulgadas", cuadrante_nombre: "Sur", estado: "DISPONIBLE" },
          { id: "rec-cat-2", nombre: "Kit Alumbrado", cuadrante_nombre: "Sur", estado: "DISPONIBLE" },
        ],
      },
      {
        eventoAtp: {
          id: "50000000-0000-4000-8000-000000000001",
          codigo: "ATP-2026-0001",
          nombre: "Sistema Frontal",
          descripcion: "Lluvias",
          tipo_amenaza: "METEOROLOGICA",
          nivel_alerta: "AMARILLA",
          estado: "ACTIVO",
          fecha_inicio: new Date("2026-07-07T09:00:00Z"),
          fecha_termino: new Date("2026-07-09T20:00:00Z"),
        },
        cuadrante: null,
        fechaDesde: null,
        fechaHasta: null,
        correlativoSugerido: 1,
        ahora: new Date("2026-07-09T16:43:00Z"),
        solicitante: { id: "usr-1", nombre: "Sup", rol: "SUPERVISOR" },
      }
    );

    expect(borrador.recursosInvolucrados).toContain("Motobomba 4 pulgadas");
    expect(borrador.recursosInvolucrados).toContain("Kit Alumbrado");
    expect(borrador.recursosInvolucrados).toContain("Sacos de Arena Manual");
  });
});
