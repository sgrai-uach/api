import { describe, it, expect } from "vitest";
import {
  ListarIncidentesQuerySchema,
  IncidenteResumenSchema,
  IncidenteDetalleSchema,
} from "../incidente-kanban.schema";

describe("Esquemas de Tablero Kanban e Incidentes", () => {
  describe("ListarIncidentesQuerySchema", () => {
    it("debe aplicar valores por defecto de paginación (page=1, limit=20) ante un objeto vacío", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({});
      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.page).toBe(1);
        expect(resultado.data.limit).toBe(20);
        expect(resultado.data.estado).toBeUndefined();
      }
    });

    it("debe transformar y aceptar cadenas numéricas para page y limit", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        page: "3",
        limit: "50",
        estado: "VERIFICANDO",
        prioridad: "ALTA",
        tipoAfectacion: "Deslizamiento de tierra",
        busqueda: "Picarte",
      });

      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.page).toBe(3);
        expect(resultado.data.limit).toBe(50);
        expect(resultado.data.estado).toBe("VERIFICANDO");
        expect(resultado.data.prioridad).toBe("ALTA");
        expect(resultado.data.tipoAfectacion).toBe("Deslizamiento de tierra");
        expect(resultado.data.busqueda).toBe("Picarte");
      }
    });

    it("debe rechazar page menor a 1", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({ page: 0 });
      expect(resultado.success).toBe(false);
    });

    it("debe rechazar limit menor a 1 o mayor a 100", () => {
      const menor = ListarIncidentesQuerySchema.safeParse({ limit: 0 });
      expect(menor.success).toBe(false);

      const mayor = ListarIncidentesQuerySchema.safeParse({ limit: 101 });
      expect(mayor.success).toBe(false);
    });

    it("debe rechazar estados no válidos", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({ estado: "INEXISTENTE" });
      expect(resultado.success).toBe(false);
    });

    it("debe aceptar delegacionId UUID válido y fuenteOrigen enum válido", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        delegacionId: "30000000-0000-4000-8000-000000000001",
        fuenteOrigen: "LLAMADA_TELEFONICA",
      });
      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.delegacionId).toBe("30000000-0000-4000-8000-000000000001");
        expect(resultado.data.fuenteOrigen).toBe("LLAMADA_TELEFONICA");
      }
    });

    it("debe rechazar delegacionId que no sea un UUID válido", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        delegacionId: "no-es-uuid",
      });
      expect(resultado.success).toBe(false);
    });

    it("debe rechazar fuenteOrigen no permitida", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        fuenteOrigen: "INVALIDA",
      });
      expect(resultado.success).toBe(false);
    });

    it("debe validar filtros temporales (fecha y soloHoy) y delegacionId", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        fecha: "2026-10-03",
        soloHoy: "true",
        delegacionId: "11111111-1111-4111-8111-111111111111",
      });
      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.fecha).toBe("2026-10-03");
        expect(resultado.data.soloHoy).toBe(true);
        expect(resultado.data.delegacionId).toBe("11111111-1111-4111-8111-111111111111");
      }
    });

    it("debe aceptar el filtro eventoAtpId con UUID válido (H60)", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
      });
      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.eventoAtpId).toBe(
          "50000000-0000-4000-8000-000000000001"
        );
      }
    });

    it("debe rechazar un eventoAtpId que no sea UUID válido (H60)", () => {
      const resultado = ListarIncidentesQuerySchema.safeParse({
        eventoAtpId: "no-es-uuid",
      });
      expect(resultado.success).toBe(false);
    });

    it("debe rechazar formato de fecha o UUID de delegacionId inválidos", () => {
      const fechaInvalida = ListarIncidentesQuerySchema.safeParse({ fecha: "03/10/2026" });
      expect(fechaInvalida.success).toBe(false);

      const delegacionInvalida = ListarIncidentesQuerySchema.safeParse({ delegacionId: "abc" });
      expect(delegacionInvalida.success).toBe(false);
    });

    it("debe aceptar vista=supervision y vista=kanban, y rechazar valores no permitidos (H47)", () => {
      const sup = ListarIncidentesQuerySchema.safeParse({ vista: "supervision" });
      expect(sup.success).toBe(true);
      if (sup.success) expect(sup.data.vista).toBe("supervision");

      const kanban = ListarIncidentesQuerySchema.safeParse({ vista: "kanban" });
      expect(kanban.success).toBe(true);
      if (kanban.success) expect(kanban.data.vista).toBe("kanban");

      const invalida = ListarIncidentesQuerySchema.safeParse({ vista: "otra" });
      expect(invalida.success).toBe(false);
    });

    it("debe validar rango fechaDesde y fechaHasta dentro de 366 días (H47)", () => {
      const valido = ListarIncidentesQuerySchema.safeParse({
        vista: "supervision",
        fechaDesde: "2026-01-01",
        fechaHasta: "2026-12-31",
      });
      expect(valido.success).toBe(true);
      if (valido.success) {
        expect(valido.data.fechaDesde).toBe("2026-01-01");
        expect(valido.data.fechaHasta).toBe("2026-12-31");
      }

      const invertido = ListarIncidentesQuerySchema.safeParse({
        fechaDesde: "2026-11-10",
        fechaHasta: "2026-11-01",
      });
      expect(invertido.success).toBe(false);

      const excedido = ListarIncidentesQuerySchema.safeParse({
        fechaDesde: "2025-01-01",
        fechaHasta: "2026-06-01",
      });
      expect(excedido.success).toBe(false);

      const calendarioInvalido = ListarIncidentesQuerySchema.safeParse({
        fechaDesde: "2026-02-30",
      });
      expect(calendarioInvalido.success).toBe(false);
    });
  });

  describe("IncidenteResumenSchema", () => {
    it("debe validar un resumen de incidente completo", () => {
      const valido = {
        id: "a0000000-0000-4000-8000-000000000001",
        codigo: "INC-58291045",
        codigoSeguimiento: "58291045",
        tipoAfectacion: "Inundación",
        descripcion: "Calle anegada",
        direccion: "Av. Ramón Picarte 1200",
        latitud: -39.8142,
        longitud: -73.2459,
        estado: "REPORTADO",
        prioridad: "MEDIA",
        requiereAsistenciaSocial: false,
        fuenteOrigen: "CHATBOT",
        informanteNombre: "Juan Pérez",
        delegacionNombre: "Sur",
        totalMisiones: 2,
        eventoAtpId: null,
        creadoEn: "2026-09-22T12:00:00.000Z",
        actualizadoEn: "2026-09-22T12:00:00.000Z",
      };

      const resultado = IncidenteResumenSchema.safeParse(valido);
      expect(resultado.success).toBe(true);

      const conCierreCuadrilla = IncidenteResumenSchema.safeParse({
        ...valido,
        estado: "EN_ATENCION",
        totalReportesTerreno: 1,
        faenasCuadrillaCompletadas: true,
        estadoTerrenoFinal: "CRITICO",
        horasHombreRegistradas: 4,
        dictamenTerreno: "REQUIERE_CUADRILLA",
      });
      expect(conCierreCuadrilla.success).toBe(true);
    });
  });

  describe("IncidenteDetalleSchema", () => {
    it("debe validar un detalle exhaustivo con misiones y recursos asociados", () => {
      const detalle = {
        id: "a0000000-0000-4000-8000-000000000001",
        codigo: "INC-58291045",
        codigoSeguimiento: "58291045",
        tipoAfectacion: "Inundación",
        descripcion: "Sótano inundado con riesgo de cortocircuito",
        direccion: "Av. España 450",
        latitud: -39.82,
        longitud: -73.23,
        estado: "EN_ATENCION",
        prioridad: "ALTA",
        requiereAsistenciaSocial: true,
        fuenteOrigen: "LLAMADA_TELEFONICA",
        asteriskCallId: "CALL-12345",
        asteriskCallerPhone: "+56911223344",
        informante: {
          id: "b0000000-0000-4000-8000-000000000001",
          rut: "12.345.678-9",
          nombre: "María González",
          telefono: "+56911223344",
        },
        delegacion: {
          id: "30000000-0000-4000-8000-000000000001",
          nombre: "Norte",
          descripcion: "Sector Norte",
        },
        creadoPor: {
          id: "00000000-0000-4000-8000-000000000002",
          nombre: "Operador Call Center",
          email: "callcenter@valdivia.cl",
        },
        encargado: {
          id: "00000000-0000-4000-8000-000000000003",
          nombre: "Encargado de Operaciones",
          email: "encargado@valdivia.cl",
        },
        misiones: [
          {
            id: "c0000000-0000-4000-8000-000000000001",
            codigo: "MIS-2026-0001",
            titulo: "Desagüe y mitigación de anegamiento",
            descripcion: "Despliegue de motobomba y cuadrilla de sumideros",
            tipoMision: "ATENCION_CUADRILLA",
            estado: "EN_CURSO",
            prioridad: "ALTA",
            justificacionRechazo: null,
            patrulla: null,
            cuadrilla: {
              id: "d0000000-0000-4000-8000-000000000001",
              nombre: "Cuadrilla Alfa Aguas Lluvias",
              estado: "EN_MISION",
            },
            fechaInicio: "2026-09-22T13:00:00.000Z",
            fechaCierre: null,
            creadoEn: "2026-09-22T12:30:00.000Z",
          },
        ],
        recursosAsociados: [
          {
            recursoId: "e0000000-0000-4000-8000-000000000001",
            nombre: "Motobomba 4 pulgadas",
            esIndividual: true,
            cantidadAsignadaTotal: 1,
            estadoRecurso: "DISPONIBLE",
            cuadrillaNombre: "Cuadrilla Alfa Aguas Lluvias",
          },
        ],
        eventoAtpId: null,
        creadoEn: "2026-09-22T12:00:00.000Z",
        actualizadoEn: "2026-09-22T13:10:00.000Z",
      };

      const resultado = IncidenteDetalleSchema.safeParse(detalle);
      expect(resultado.success).toBe(true);
    });
  });
});
