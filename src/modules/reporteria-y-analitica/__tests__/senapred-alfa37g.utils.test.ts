import { describe, it, expect } from "vitest";
import {
  consolidarInformeAlfa37g,
  construirNombreArchivoAlfa37g,
  extraerAfectacionDesdeDetalles,
} from "../senapred-alfa37g.utils";
import type { DatosCrudosAlfa37g } from "../senapred-alfa37g.repository";

describe("senapred-alfa37g.utils", () => {
  describe("extraerAfectacionDesdeDetalles", () => {
    it("mapea familias[] a taxonomía SENAPRED (Sin Daño, Daño Menor, Daño Mayor, Destruida/Inhabitable)", () => {
      const desglose = extraerAfectacionDesdeDetalles({
        familias: [
          {
            nucleoFamiliarTotal: 3,
            cantidadNinos: 1,
            cantidadAdultosMayores: 0,
            personasDiscapacitadas: 0,
            personasElectrodependientes: 0,
            mascotasAfectadas: 1,
            nivelCompromisoVivienda: "LEVE",
          },
          {
            nucleoFamiliarTotal: 4,
            cantidadNinos: 2,
            cantidadAdultosMayores: 1,
            personasDiscapacitadas: 1,
            personasElectrodependientes: 1,
            mascotasAfectadas: 0,
            nivelCompromisoVivienda: "MODERADO",
          },
          {
            nucleoFamiliarTotal: 2,
            cantidadNinos: 0,
            cantidadAdultosMayores: 2,
            personasDiscapacitadas: 0,
            personasElectrodependientes: 0,
            mascotasAfectadas: 2,
            nivelCompromisoVivienda: "GRAVE_INHABITABLE",
          },
          {
            nucleoFamiliarTotal: 1,
            nivelCompromisoVivienda: "SIN_DANO",
          },
        ],
      });

      expect(desglose.familiasAfectadas).toBe(4);
      expect(desglose.personasAfectadas).toBe(10);
      expect(desglose.ninos).toBe(3);
      expect(desglose.adultosMayores).toBe(3);
      expect(desglose.personasDiscapacitadas).toBe(1);
      expect(desglose.personasElectrodependientes).toBe(1);
      expect(desglose.mascotasAfectadas).toBe(3);
      expect(desglose.viviendasSinDano).toBe(1);
      expect(desglose.viviendasDanoMenor).toBe(1);
      expect(desglose.viviendasDanoMayor).toBe(1);
      expect(desglose.viviendasDestruidasInhabitables).toBe(1);
    });

    it("soporta JSON string en detalles_evaluacion y fallback a nivel raíz", () => {
      const desglose = extraerAfectacionDesdeDetalles(
        JSON.stringify({
          nucleo_familiar_total: 5,
          familias_afectadas: 2,
          viviendas_afectadas: 2,
          nivel_compromiso_vivienda: "MODERADO",
        }),
        0,
        0
      );

      expect(desglose.personasAfectadas).toBe(5);
      expect(desglose.familiasAfectadas).toBe(2);
      expect(desglose.viviendasDanoMayor).toBe(2);
    });

    it("considera al menos 1 familia cuando personas > 0 y familiasFallback = 0 sin familias[] (BUG-H46-API-03)", () => {
      const desglose = extraerAfectacionDesdeDetalles(
        { nivelCompromisoVivienda: "MODERADO" },
        6,
        0
      );

      expect(desglose.personasAfectadas).toBe(6);
      expect(desglose.familiasAfectadas).toBe(1);
      expect(desglose.viviendasDanoMayor).toBe(1);
    });

    it("hereda desglose de evaluacionPrioridadPrevia en VERIFICACION_CIERRE sin familias[] (BUG-H46-API-03)", () => {
      const desglose = extraerAfectacionDesdeDetalles(
        {
          tipoReporte: "VERIFICACION_CIERRE",
          personasAfectadas: 4,
          personasAfectadasModificadas: false,
          evaluacionPrioridadPrevia: {
            familias: [
              {
                nucleoFamiliarTotal: 4,
                cantidadNinos: 2,
                cantidadAdultosMayores: 1,
                nivelCompromisoVivienda: "GRAVE_INHABITABLE",
              },
            ],
          },
        },
        4,
        0
      );

      expect(desglose.personasAfectadas).toBe(4);
      expect(desglose.familiasAfectadas).toBe(1);
      expect(desglose.ninos).toBe(2);
      expect(desglose.adultosMayores).toBe(1);
      expect(desglose.viviendasDestruidasInhabitables).toBe(1);
    });
  });

  describe("consolidarInformeAlfa37g", () => {
    it("aplica regla anti-doble conteo entre asistencia social y reporte de terreno, y consolida recursos/cuadrillas", () => {
      const crudos: DatosCrudosAlfa37g = {
        incidentes: [
          {
            id: "inc-1",
            codigo: "INC-001",
            estado: "EN_ATENCION",
            prioridad: "CRITICA",
            tipologia: "Inundación",
            delegacion_id: "del-1",
            delegacion_nombre: "Delegación Costa",
            requiere_asistencia_social: true,
            evento_atp_id: null,
            creado_en: new Date("2026-10-10T12:00:00Z"),
          },
          {
            id: "inc-2",
            codigo: "INC-002",
            estado: "RESUELTO",
            prioridad: "MEDIA",
            tipologia: "Caída de árbol",
            delegacion_id: "del-2",
            delegacion_nombre: "Delegación Norte",
            requiere_asistencia_social: false,
            evento_atp_id: null,
            creado_en: new Date("2026-10-11T15:00:00Z"),
          },
        ],
        reportesTerrenoPorIncidente: [
          // inc-1 tiene reporte preliminar que debe ser desplazado por evento_asistencia_social
          {
            incidente_id: "inc-1",
            mision_id: "mis-1",
            personas_afectadas: 99,
            detalles_evaluacion: {
              familias: [{ nucleoFamiliarTotal: 99, nivelCompromisoVivienda: "LEVE" }],
            },
            version_reporte: 1,
            creado_en: new Date("2026-10-10T13:00:00Z"),
          },
          // inc-2 tiene dos versiones: debe tomar version_reporte 2
          {
            incidente_id: "inc-2",
            mision_id: "mis-2",
            personas_afectadas: 1,
            detalles_evaluacion: {
              familias: [{ nucleoFamiliarTotal: 1, nivelCompromisoVivienda: "SIN_DANO" }],
            },
            version_reporte: 1,
            creado_en: new Date("2026-10-11T16:00:00Z"),
          },
          {
            incidente_id: "inc-2",
            mision_id: "mis-2",
            personas_afectadas: 3,
            detalles_evaluacion: {
              familias: [{ nucleoFamiliarTotal: 3, nivelCompromisoVivienda: "LEVE" }],
            },
            version_reporte: 2,
            creado_en: new Date("2026-10-11T17:00:00Z"),
          },
        ],
        casosAsistenciaSocial: [
          {
            id: "soc-1",
            codigo: "SOC-001",
            incidente_id: "inc-1",
            delegacion_id: "del-1",
            delegacion_nombre: "Delegación Costa",
            estado: "EN_EVALUACION_FIBE",
            personas_afectadas: 6,
            familias_afectadas: 2,
            detalles_evaluacion: {
              familias: [
                {
                  nucleoFamiliarTotal: 4,
                  cantidadNinos: 2,
                  nivelCompromisoVivienda: "GRAVE_INHABITABLE",
                },
                {
                  nucleoFamiliarTotal: 2,
                  cantidadAdultosMayores: 1,
                  nivelCompromisoVivienda: "MODERADO",
                },
              ],
            },
          },
          // Caso excepcional sin incidente_id
          {
            id: "soc-2",
            codigo: "SOC-002",
            incidente_id: null,
            delegacion_id: "del-1",
            delegacion_nombre: "Delegación Costa",
            estado: "FINALIZADO",
            personas_afectadas: 2,
            familias_afectadas: 1,
            detalles_evaluacion: null,
          },
        ],
        operativosPrevencion: 3,
        operativosRecuperacion: 1,
        misiones: [
          {
            id: "mis-1",
            tipo_mision: "VERIFICACION",
            estado: "COMPLETADA",
            cuadrilla_id: null,
            cuadrilla_nombre: null,
            cuadrilla_delegacion_nombre: null,
            patrulla_id: "pat-1",
            horas_hombre: 1.5,
            materiales_consumidos: [],
          },
          {
            id: "mis-2",
            tipo_mision: "ATENCION_CUADRILLA",
            estado: "COMPLETADA",
            cuadrilla_id: "cua-1",
            cuadrilla_nombre: "Cuadrilla Alfa",
            cuadrilla_delegacion_nombre: "Delegación Norte",
            patrulla_id: null,
            horas_hombre: 6.5,
            materiales_consumidos: [{ recurso_id: "rec-1", cantidad: 4 }],
          },
        ],
        recursosCuadrillas: [
          {
            recurso_id: "rec-1",
            nombre: "Sacos de arena",
            delegacion_nombre: "Delegación Norte",
            estado: "DISPONIBLE",
            cantidad: 20,
          },
        ],
        recursosRecuperacion: [],
        recursosPrevencion: [],
        catalogoRecursos: [
          {
            id: "rec-1",
            nombre: "Sacos de arena",
            delegacion_nombre: "Delegación Norte",
            estado: "DISPONIBLE",
          },
        ],
      };

      const informe = consolidarInformeAlfa37g(crudos, {
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        formato: "pdf",
        nombreArchivo: "informe.pdf",
        auditoriaId: "aud-123",
        emitidoEn: new Date("2026-10-31T15:00:00Z"),
        solicitante: { id: "usr-1", nombre: "Supervisor", rol: "Supervisor Estratégico" },
        delegacion: null,
        eventoAtp: null,
      });

      // Eventos
      expect(informe.resumenEventos.totalIncidentes).toBe(2);
      expect(informe.resumenEventos.porEstadoIcs.enAtencion).toBe(1);
      expect(informe.resumenEventos.porEstadoIcs.resuelto).toBe(1);
      expect(informe.resumenEventos.operativosPrevencion).toBe(3);
      expect(informe.resumenEventos.operativosRecuperacion).toBe(1);

      // Catastro: soc-1 (6) + soc-2 (2) + inc-2 v2 (3) = 11 (NO incluye 99 de inc-1 preliminar)
      expect(informe.catastroPersonas.personasAfectadas).toBe(11);
      expect(informe.catastroPersonas.familiasAfectadas).toBe(4);
      expect(informe.catastroPersonas.ninos).toBe(2);
      expect(informe.catastroPersonas.adultosMayores).toBe(1);

      // Viviendas: soc-1 (1 Destruida + 1 Mayor), soc-2 (1 Sin daño fallback), inc-2 (1 Menor)
      expect(informe.evaluacionHabitacional.viviendasDestruidasInhabitables).toBe(1);
      expect(informe.evaluacionHabitacional.viviendasDanoMayor).toBe(1);
      expect(informe.evaluacionHabitacional.viviendasDanoMenor).toBe(1);
      expect(informe.evaluacionHabitacional.viviendasSinDano).toBe(1);
      expect(informe.evaluacionHabitacional.totalViviendasConDano).toBe(3);

      // Recursos y cuadrillas
      expect(informe.despliegueRecursos.totalMisiones).toBe(2);
      expect(informe.despliegueRecursos.totalPatrullasMovilizadas).toBe(1);
      expect(informe.despliegueRecursos.totalCuadrillasMovilizadas).toBe(1);
      expect(informe.despliegueRecursos.totalHorasHombre).toBe(8);
      expect(informe.despliegueRecursos.recursosMovilizados[0]).toMatchObject({
        nombre: "Sacos de arena",
        cantidadMovilizada: 20,
        cantidadConsumida: 4,
      });
    });

    it("consolida materiales_consumidos en camelCase (recursoId), consumos 100% y cantidad_consumida de recuperación (BUG-H46-API-02)", () => {
      const crudos: DatosCrudosAlfa37g = {
        incidentes: [],
        reportesTerrenoPorIncidente: [],
        casosAsistenciaSocial: [],
        operativosPrevencion: 0,
        operativosRecuperacion: 1,
        misiones: [
          {
            id: "mis-cuad-1",
            tipo_mision: "ATENCION_CUADRILLA",
            estado: "COMPLETADA",
            cuadrilla_id: "cua-1",
            cuadrilla_nombre: "Cuadrilla Sur",
            cuadrilla_delegacion_nombre: "Delegación Sur",
            patrulla_id: null,
            horas_hombre: 3,
            materiales_consumidos: [
              {
                recursoId: "rec-100",
                nombre: "Planchas Zinc",
                cantidad: 10,
              },
            ],
          },
        ],
        recursosCuadrillas: [],
        recursosRecuperacion: [
          {
            recurso_id: "rec-200",
            nombre: "Kit Habitabilidad",
            delegacion_nombre: "Delegación Norte",
            estado: "ASIGNADO",
            cantidad: 10,
            cantidad_consumida: 4,
          },
        ],
        recursosPrevencion: [],
        catalogoRecursos: [],
      };

      const informe = consolidarInformeAlfa37g(crudos, {
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        formato: "csv",
        nombreArchivo: "informe.csv",
        auditoriaId: "aud-123",
        emitidoEn: new Date("2026-10-31T15:00:00Z"),
        solicitante: { id: "usr-1", nombre: "Supervisor", rol: "Supervisor Estratégico" },
        delegacion: null,
        eventoAtp: null,
      });

      const zinc = informe.despliegueRecursos.recursosMovilizados.find(
        (r) => r.recursoId === "rec-100"
      );
      const kit = informe.despliegueRecursos.recursosMovilizados.find(
        (r) => r.recursoId === "rec-200"
      );

      expect(zinc).toMatchObject({
        nombre: "Planchas Zinc",
        cantidadMovilizada: 10,
        cantidadConsumida: 10,
      });
      expect(kit).toMatchObject({
        nombre: "Kit Habitabilidad",
        cantidadMovilizada: 10,
        cantidadConsumida: 4,
      });
    });

    it("prioriza creado_en sobre version_reporte entre misiones y excluye misiones CANCELADA/RECHAZADA/PLANIFICADA (BUG-H46-API-03, BUG-H46-API-04)", () => {
      const crudos: DatosCrudosAlfa37g = {
        incidentes: [
          {
            id: "inc-9",
            codigo: "INC-009",
            estado: "RESUELTO",
            prioridad: "ALTA",
            tipologia: "Deslizamiento",
            delegacion_id: "del-1",
            delegacion_nombre: "Delegación Costa",
            requiere_asistencia_social: false,
            evento_atp_id: null,
            creado_en: new Date("2026-10-10T10:00:00Z"),
          },
        ],
        reportesTerrenoPorIncidente: [
          {
            incidente_id: "inc-9",
            mision_id: "mis-verif",
            personas_afectadas: 2,
            detalles_evaluacion: {
              tipoReporte: "VERIFICACION_CIERRE",
              familias: [{ nucleoFamiliarTotal: 2, nivelCompromisoVivienda: "SIN_DANO" }],
            },
            version_reporte: 2,
            creado_en: new Date("2026-10-10T11:00:00Z"),
          },
          {
            incidente_id: "inc-9",
            mision_id: "mis-cuad",
            personas_afectadas: 5,
            detalles_evaluacion: {
              tipoReporte: "REPORTE_CUADRILLA",
              familias: [
                {
                  nucleoFamiliarTotal: 5,
                  cantidadNinos: 2,
                  nivelCompromisoVivienda: "MODERADO",
                },
              ],
            },
            version_reporte: 1,
            creado_en: new Date("2026-10-10T15:00:00Z"),
          },
        ],
        casosAsistenciaSocial: [],
        operativosPrevencion: 0,
        operativosRecuperacion: 0,
        misiones: [
          {
            id: "mis-cancelada",
            tipo_mision: "VERIFICACION",
            estado: "CANCELADA",
            cuadrilla_id: null,
            cuadrilla_nombre: null,
            cuadrilla_delegacion_nombre: null,
            patrulla_id: "pat-cancelada",
            horas_hombre: 2,
            materiales_consumidos: [{ recursoId: "rec-x", cantidad: 9 }],
          },
          {
            id: "mis-rechazada",
            tipo_mision: "ATENCION_CUADRILLA",
            estado: "RECHAZADA",
            cuadrilla_id: "cua-rechazada",
            cuadrilla_nombre: "Cuadrilla Rechazada",
            cuadrilla_delegacion_nombre: "Delegación Sur",
            patrulla_id: null,
            horas_hombre: 4,
            materiales_consumidos: [{ recursoId: "rec-x", cantidad: 5 }],
          },
          {
            id: "mis-planificada",
            tipo_mision: "ATENCION_CUADRILLA",
            estado: "PLANIFICADA",
            cuadrilla_id: "cua-planificada",
            cuadrilla_nombre: "Cuadrilla Planificada",
            cuadrilla_delegacion_nombre: "Delegación Sur",
            patrulla_id: null,
            horas_hombre: 0,
            materiales_consumidos: [],
          },
          {
            id: "mis-activa",
            tipo_mision: "ATENCION_CUADRILLA",
            estado: "COMPLETADA",
            cuadrilla_id: "cua-activa",
            cuadrilla_nombre: "Cuadrilla Activa",
            cuadrilla_delegacion_nombre: "Delegación Costa",
            patrulla_id: null,
            horas_hombre: 3.5,
            materiales_consumidos: [],
          },
        ],
        recursosCuadrillas: [],
        recursosRecuperacion: [],
        recursosPrevencion: [],
        catalogoRecursos: [],
      };

      const informe = consolidarInformeAlfa37g(crudos, {
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        formato: "pdf",
        nombreArchivo: "informe.pdf",
        auditoriaId: "aud-123",
        emitidoEn: new Date("2026-10-31T15:00:00Z"),
        solicitante: { id: "usr-1", nombre: "Supervisor", rol: "Supervisor Estratégico" },
        delegacion: null,
        eventoAtp: null,
      });

      expect(informe.catastroPersonas.personasAfectadas).toBe(5);
      expect(informe.catastroPersonas.ninos).toBe(2);
      expect(informe.evaluacionHabitacional.viviendasDanoMayor).toBe(1);
      expect(informe.evaluacionHabitacional.viviendasSinDano).toBe(0);

      expect(informe.despliegueRecursos.totalMisiones).toBe(1);
      expect(informe.despliegueRecursos.totalPatrullasMovilizadas).toBe(0);
      expect(informe.despliegueRecursos.totalCuadrillasMovilizadas).toBe(1);
      expect(informe.despliegueRecursos.totalHorasHombre).toBe(3.5);
      expect(informe.despliegueRecursos.recursosMovilizados).toEqual([]);
    });
  });

  describe("construirNombreArchivoAlfa37g", () => {
    it("genera nombre sanitizado con alcance territorial o ATP", () => {
      expect(
        construirNombreArchivoAlfa37g({
          fechaDesde: "2026-10-01",
          fechaHasta: "2026-10-31",
          formato: "pdf",
        })
      ).toBe("informe-alfa-37g-comuna-valdivia-2026-10-01_a_2026-10-31.pdf");

      expect(
        construirNombreArchivoAlfa37g({
          fechaDesde: "2026-10-01",
          fechaHasta: "2026-10-31",
          formato: "csv",
          delegacionNombre: "Delegación Calle-Calle",
          eventoAtpCodigo: "ATP-2026-01",
        })
      ).toBe("informe-alfa-37g-atp-2026-01-delegacion-calle-calle-2026-10-01_a_2026-10-31.csv");
    });
  });
});
