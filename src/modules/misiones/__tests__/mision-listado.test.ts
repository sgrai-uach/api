import { describe, it, expect, vi, beforeEach } from "vitest";
import { ListarMisionesQuerySchema } from "../mision-listado.schema";
import { listarMisionesService } from "../mision-listado.service";
import * as repo from "../mision-listado.repository";

vi.mock("../mision-listado.repository", () => ({
  listarMisionesPaginadoRepo: vi.fn(),
}));

describe("Módulo Misiones - Listado de Misiones (H34)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("ListarMisionesQuerySchema", () => {
    it("debe aplicar valores de paginación por defecto si se envía objeto vacío", () => {
      const res = ListarMisionesQuerySchema.safeParse({});
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.page).toBe(1);
        expect(res.data.limit).toBe(20);
        expect(res.data.ordenarPor).toBe("creadoEn");
        expect(res.data.orden).toBe("desc");
      }
    });

    it("debe validar filtros completos: estado, tipoMision, prioridad, delegacionId", () => {
      const input = {
        page: "2",
        limit: "10",
        estado: "EN_CURSO",
        tipoMision: "VERIFICACION",
        prioridad: "ALTA",
        delegacionId: "30000000-0000-4000-8000-000000000001",
        incidenteId: "a0000000-0000-4000-8000-000000000001",
        busqueda: "Picarte",
      };
      const res = ListarMisionesQuerySchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.page).toBe(2);
        expect(res.data.limit).toBe(10);
        expect(res.data.estado).toBe("EN_CURSO");
        expect(res.data.tipoMision).toBe("VERIFICACION");
        expect(res.data.prioridad).toBe("ALTA");
        expect(res.data.delegacionId).toBe("30000000-0000-4000-8000-000000000001");
        expect(res.data.incidenteId).toBe("a0000000-0000-4000-8000-000000000001");
        expect(res.data.busqueda).toBe("Picarte");
      }
    });

    it("debe rechazar estados no válidos", () => {
      const res = ListarMisionesQuerySchema.safeParse({ estado: "INEXISTENTE" });
      expect(res.success).toBe(false);
    });

    it("debe rechazar tipoMision no válido", () => {
      const res = ListarMisionesQuerySchema.safeParse({ tipoMision: "INVALIDO" });
      expect(res.success).toBe(false);
    });

    it("debe aceptar el filtro eventoAtpId y rechazar UUID inválidos", () => {
      const valido = ListarMisionesQuerySchema.safeParse({
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
      });
      expect(valido.success).toBe(true);

      const invalido = ListarMisionesQuerySchema.safeParse({ eventoAtpId: "no-uuid" });
      expect(invalido.success).toBe(false);
    });

    it("debe aceptar todos los estados y tipos de misión ICS definidos para supervisión (H48)", () => {
      const estados = ["PLANIFICADA", "DESPACHADA", "EN_CURSO", "COMPLETADA", "CANCELADA", "RECHAZADA"] as const;
      const tipos = ["VERIFICACION", "ATENCION_CUADRILLA", "PREVENCION", "RECUPERACION", "ASISTENCIA_SOCIAL"] as const;

      for (const estado of estados) {
        expect(ListarMisionesQuerySchema.safeParse({ estado }).success).toBe(true);
      }
      for (const tipoMision of tipos) {
        expect(ListarMisionesQuerySchema.safeParse({ tipoMision }).success).toBe(true);
      }
    });

    it("debe rechazar delegacionId que no sea UUID", () => {
      const res = ListarMisionesQuerySchema.safeParse({ delegacionId: "123-no-uuid" });
      expect(res.success).toBe(false);
    });

    it("debe validar el rango de fechas de cierre para el historial H24", () => {
      const valido = ListarMisionesQuerySchema.safeParse({
        estado: "COMPLETADA",
        fechaDesde: "2026-11-01",
        fechaHasta: "2026-11-30",
        ordenarPor: "fechaCierre",
        orden: "desc",
      });
      expect(valido.success).toBe(true);
      if (valido.success) {
        expect(valido.data.fechaDesde).toBe("2026-11-01");
        expect(valido.data.fechaHasta).toBe("2026-11-30");
        expect(valido.data.ordenarPor).toBe("fechaCierre");
      }

      expect(
        ListarMisionesQuerySchema.safeParse({
          fechaDesde: "2026-11-30",
          fechaHasta: "2026-11-01",
        }).success
      ).toBe(false);

      expect(
        ListarMisionesQuerySchema.safeParse({
          fechaDesde: "2025-01-01",
          fechaHasta: "2026-06-01",
        }).success
      ).toBe(false);

      expect(
        ListarMisionesQuerySchema.safeParse({ fechaDesde: "2026-02-30" }).success
      ).toBe(false);
    });
  });

  describe("listarMisionesService", () => {
    it("debe calcular metadatos de paginación y retornar listado correctamente", async () => {
      vi.mocked(repo.listarMisionesPaginadoRepo).mockResolvedValueOnce({
        filas: [
          {
            id: "m0000000-0000-4000-8000-000000000001",
            codigo: "MIS-0001",
            titulo: "Verificación de anegamiento",
            descripcion: "Inspeccionar terreno",
            tipo_mision: "VERIFICACION",
            estado: "EN_CURSO",
            prioridad: "ALTA",
            justificacion_rechazo: null,
            trazabilidad_notificacion: "ENVIADA",
            incidente_id: "a0000000-0000-4000-8000-000000000001",
            incidente_codigo: "INC-0001",
            prevencion_id: null,
            prevencion_codigo: null,
            prevencion_nombre: null,
            evento_prevencion_id: null,
            evento_prevencion_codigo: null,
            evento_prevencion_nombre: null,
            recuperacion_id: null,
            recuperacion_codigo: null,
            recuperacion_nombre: null,
            evento_atp_id: "50000000-0000-4000-8000-000000000001",
            evento_atp_codigo: "ATP-2026-001",
            evento_atp_nombre: "Temporal Invierno",
            cuadrilla_id: null,
            cuadrilla_nombre: null,
            patrulla_id: "p0000000-0000-4000-8000-000000000001",
            patrulla_nombre: "Patrulla Alfa",
            delegacion_id: "30000000-0000-4000-8000-000000000001",
            delegacion_nombre: "Norte",
            fecha_inicio: new Date("2026-10-04T12:00:00Z"),
            fecha_cierre: new Date("2026-10-04T14:00:00Z"),
            evaluador_id: "00000000-0000-4000-8000-000000000004",
            evaluador_nombre: "Carlos Gómez",
            creado_en: new Date("2026-10-04T11:00:00Z"),
            actualizado_en: new Date("2026-10-04T12:00:00Z"),
          },
        ] as repo.FilaMisionListado[],
        total: 15,
      });

      const res = await listarMisionesService({
        page: 1,
        limit: 10,
        ordenarPor: "creadoEn",
        orden: "desc",
      });

      expect(res.message).toBe("Listado de misiones obtenido exitosamente");
      expect(res.meta).toEqual({
        total: 15,
        page: 1,
        limit: 10,
        totalPages: 2,
        hasNext: true,
        hasPrev: false,
      });
      expect(res.data).toHaveLength(1);
      expect(res.data[0].codigo).toBe("MIS-0001");
      expect(res.data[0].delegacionNombre).toBe("Norte");
      expect(res.data[0].trazabilidadNotificacion).toBe("ENVIADA");
      expect(res.data[0].eventoAtpCodigo).toBe("ATP-2026-001");
      expect(res.data[0].fechaInicio).toBe("2026-10-04T12:00:00.000Z");
      expect(res.data[0].fechaCierre).toBe("2026-10-04T14:00:00.000Z");
      expect(res.data[0].evaluadorId).toBe("00000000-0000-4000-8000-000000000004");
      expect(res.data[0].evaluadorNombre).toBe("Carlos Gómez");
    });

    it("debe mapear entidades de prevención, recuperación y Evento ATP en el listado", async () => {
      vi.mocked(repo.listarMisionesPaginadoRepo).mockResolvedValueOnce({
        filas: [
          {
            id: "m0000000-0000-4000-8000-000000000002",
            codigo: "MIS-0002",
            titulo: "Mitigación punto crítico",
            descripcion: null,
            tipo_mision: "PREVENCION",
            estado: "COMPLETADA",
            prioridad: "MEDIA",
            justificacion_rechazo: null,
            incidente_id: null,
            incidente_codigo: null,
            prevencion_id: "70000000-0000-4000-8000-000000000001",
            prevencion_codigo: "PREV-001",
            prevencion_nombre: "Canal Las Ánimas",
            evento_prevencion_id: "80000000-0000-4000-8000-000000000001",
            evento_prevencion_codigo: "EPREV-2026-001",
            evento_prevencion_nombre: "Limpieza Preventiva",
            recuperacion_id: null,
            recuperacion_codigo: null,
            recuperacion_nombre: null,
            evento_atp_id: null,
            evento_atp_codigo: null,
            evento_atp_nombre: null,
            cuadrilla_id: null,
            cuadrilla_nombre: null,
            patrulla_id: "p0000000-0000-4000-8000-000000000001",
            patrulla_nombre: "Patrulla Norte",
            delegacion_id: "30000000-0000-4000-8000-000000000001",
            delegacion_nombre: "Norte",
            fecha_inicio: new Date("2026-10-05T09:00:00Z"),
            fecha_cierre: new Date("2026-10-05T11:00:00Z"),
            creado_en: new Date("2026-10-05T08:00:00Z"),
            actualizado_en: new Date("2026-10-05T11:00:00Z"),
          },
        ] as repo.FilaMisionListado[],
        total: 1,
      });

      const res = await listarMisionesService({
        page: 1,
        limit: 20,
        ordenarPor: "creadoEn",
        orden: "desc",
      });

      expect(res.data[0].prevencionCodigo).toBe("PREV-001");
      expect(res.data[0].eventoPrevencionCodigo).toBe("EPREV-2026-001");
      expect(res.data[0].eventoPrevencionNombre).toBe("Limpieza Preventiva");
      expect(res.data[0].fechaCierre).toBe("2026-10-05T11:00:00.000Z");
    });

    it("debe propagar múltiples filtros combinados AND (delegacionId, estado, tipoMision, prioridad, busqueda) al repositorio", async () => {
      vi.mocked(repo.listarMisionesPaginadoRepo).mockResolvedValueOnce({
        filas: [],
        total: 0,
      });

      const filtros = {
        page: 1,
        limit: 10,
        delegacionId: "30000000-0000-4000-8000-000000000001",
        estado: "EN_CURSO" as const,
        tipoMision: "VERIFICACION" as const,
        prioridad: "ALTA" as const,
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
        busqueda: "Picarte",
        ordenarPor: "creadoEn" as const,
        orden: "desc" as const,
      };

      await listarMisionesService(filtros);

      expect(repo.listarMisionesPaginadoRepo).toHaveBeenCalledWith(filtros);
    });
  });
});
