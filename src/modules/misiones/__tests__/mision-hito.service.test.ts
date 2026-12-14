import { describe, it, expect, vi, beforeEach } from "vitest";
import * as hitoRepo from "../mision-hito.repository";
import * as socketLib from "@/lib/socket";
import {
  emitirMisionHitoRegistrado,
  formatearFechaHoraChile,
  listarHitosMisionService,
  registrarHitoMisionService,
} from "../mision-hito.service";
import { obtenerEtiquetaHito } from "../mision-hito.schema";

vi.mock("../mision-hito.repository", () => ({
  obtenerHitosPorMisionIdRepo: vi.fn(),
  registrarHitoMisionEnTrx: vi.fn(),
  obtenerResumenRegistradorHitoRepo: vi.fn(),
}));

vi.mock("@/lib/socket", () => ({
  notificarMisionHitoRegistrado: vi.fn(),
}));

describe("MisionHito Service (HU-23)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";
  const usuarioId = "00000000-0000-4000-8000-000000000003";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("formatearFechaHoraChile", () => {
    it("debe convertir correctamente UTC a hora local chilena en horario de verano (-03:00)", () => {
      const resultado = formatearFechaHoraChile("2026-12-01T02:45:09.000Z");
      expect(resultado.creadoEn).toBe("2026-12-01T02:45:09.000Z");
      expect(resultado.fechaLocal).toBe("30-11-2026");
      expect(resultado.horaLocal).toBe("23:45:09");
      expect(resultado.fechaHoraChile).toBe("30-11-2026 23:45:09");
      expect(resultado.zonaHoraria).toBe("America/Santiago");
    });

    it("debe manejar medianoche chilena sin producir hora 24:xx:xx", () => {
      const resultado = formatearFechaHoraChile("2026-12-01T03:00:00.000Z");
      expect(resultado.fechaLocal).toBe("01-12-2026");
      expect(resultado.horaLocal).toBe("00:00:00");
      expect(resultado.fechaHoraChile).toBe("01-12-2026 00:00:00");
    });

    it("debe convertir correctamente en horario estándar de invierno (-04:00)", () => {
      const resultado = formatearFechaHoraChile("2026-07-15T16:10:05.000Z");
      expect(resultado.fechaLocal).toBe("15-07-2026");
      expect(resultado.horaLocal).toBe("12:10:05");
      expect(resultado.fechaHoraChile).toBe("15-07-2026 12:10:05");
    });
  });

  describe("obtenerEtiquetaHito", () => {
    it("debe resolver códigos canónicos conocidos y formatear códigos futuros desconocidos", () => {
      expect(obtenerEtiquetaHito("MISION_PLANIFICADA")).toBe("Misión Planificada");
      expect(obtenerEtiquetaHito("DESPACHADA")).toBe("Despacho");
      expect(obtenerEtiquetaHito("MISION_ACEPTADA")).toBe("Misión Aceptada");
      expect(obtenerEtiquetaHito("LLEGADA_TERRENO")).toBe("Llegada a Terreno");
      expect(obtenerEtiquetaHito("REPORTE_PARCIAL")).toBe("Reporte Parcial");
      expect(obtenerEtiquetaHito("MISION_CERRADA")).toBe("Cierre de Misión");
      expect(obtenerEtiquetaHito("PATRULLA_EN_TRANSITO")).toBe("Patrulla en Tránsito");
      expect(obtenerEtiquetaHito("EVALUACION_COMPLETADA")).toBe("Evaluación Completada");
      expect(obtenerEtiquetaHito("MISION_COMPLETADA")).toBe("Misión Completada");
      expect(obtenerEtiquetaHito("DERIVACION_ASISTENCIA_SOCIAL")).toBe("Derivación a Asistencia Social");
      expect(obtenerEtiquetaHito("REPORTE_CIERRE_RECUPERACION")).toBe("Reporte de Cierre de Recuperación");
      expect(obtenerEtiquetaHito("OPERATIVO_CONCLUIDO")).toBe("Operativo Concluido");
      expect(obtenerEtiquetaHito("APOYO_LOGISTICO_SOLICITADO")).toBe("Apoyo Logistico Solicitado");
      expect(obtenerEtiquetaHito("SOLICITUD_DE_APOYO")).toBe("Solicitud de Apoyo");
    });
  });

  describe("listarHitosMisionService", () => {
    it("debe retornar null cuando la misión no existe", async () => {
      vi.mocked(hitoRepo.obtenerHitosPorMisionIdRepo).mockResolvedValueOnce(null);

      const res = await listarHitosMisionService(misionId);
      expect(res).toBeNull();
    });

    it("debe retornar lista vacía cuando la misión existe pero no tiene hitos", async () => {
      vi.mocked(hitoRepo.obtenerHitosPorMisionIdRepo).mockResolvedValueOnce([]);

      const res = await listarHitosMisionService(misionId);
      expect(res).toEqual([]);
    });

    it("debe mapear hitos con coordenadas GPS, hora local chilena, metadatos y responsable", async () => {
      vi.mocked(hitoRepo.obtenerHitosPorMisionIdRepo).mockResolvedValueOnce([
        {
          id: "70000000-0000-4000-8000-000000000001",
          mision_id: misionId,
          hito: "DESPACHADA",
          descripcion: "Misión despachada a patrulla",
          registrado_por_id: usuarioId,
          latitud: null,
          longitud: null,
          metadatos: null,
          creado_en: "2026-11-30T15:00:00.000Z",
          registrador_nombre: "María González",
          registrador_email: "maria@valdivia.cl",
          registrador_rol_nombre: "Encargado",
        },
        {
          id: "70000000-0000-4000-8000-000000000002",
          mision_id: misionId,
          hito: "LLEGADA_TERRENO",
          descripcion: "Unidad arribó al lugar",
          registrado_por_id: "00000000-0000-4000-8000-000000000005",
          latitud: "0",
          longitud: "-73.2458900",
          metadatos: JSON.stringify({ precision: 5 }),
          creado_en: "2026-11-30T15:12:30.000Z",
          registrador_nombre: "Carlos Gómez",
          registrador_email: "carlos@valdivia.cl",
          registrador_rol_nombre: "Delegado de Cuadrilla",
        },
      ]);

      const hitos = await listarHitosMisionService(misionId);

      expect(hitos).toHaveLength(2);
      expect(hitos?.[0]).toMatchObject({
        hito: "DESPACHADA",
        etiqueta: "Despacho",
        tieneCoordenadas: false,
        latitud: null,
        longitud: null,
        fechaHoraChile: "30-11-2026 12:00:00",
        zonaHoraria: "America/Santiago",
        registradoPor: {
          id: usuarioId,
          nombre: "María González",
          email: "maria@valdivia.cl",
          rolNombre: "Encargado",
        },
      });

      expect(hitos?.[1]).toMatchObject({
        hito: "LLEGADA_TERRENO",
        etiqueta: "Llegada a Terreno",
        tieneCoordenadas: true,
        latitud: 0,
        longitud: -73.24589,
        metadatos: { precision: 5 },
        fechaHoraChile: "30-11-2026 12:12:30",
      });
    });
  });

  describe("registrarHitoMisionService y emitirMisionHitoRegistrado", () => {
    it("debe persistir el hito y emitir el evento WebSocket mision:hito_registrado", async () => {
      vi.mocked(hitoRepo.registrarHitoMisionEnTrx).mockResolvedValueOnce({
        id: "70000000-0000-4000-8000-000000000003",
        mision_id: misionId,
        hito: "REPORTE_PARCIAL",
        descripcion: "Despeje de calzada al 50%",
        registrado_por_id: usuarioId,
        latitud: -39.82,
        longitud: -73.24,
        metadatos: null,
        creado_en: new Date("2026-11-30T18:00:00.000Z"),
        registrador_nombre: "Carlos Gómez",
        registrador_email: "carlos@valdivia.cl",
        registrador_rol_nombre: "Delegado de Cuadrilla",
      });

      const item = await registrarHitoMisionService({
        misionId,
        hito: "REPORTE_PARCIAL",
        descripcion: "Despeje de calzada al 50%",
        registradoPorId: usuarioId,
        latitud: -39.82,
        longitud: -73.24,
      });

      expect(item.etiqueta).toBe("Reporte Parcial");
      expect(item.tieneCoordenadas).toBe(true);
      expect(socketLib.notificarMisionHitoRegistrado).toHaveBeenCalledTimes(1);
      expect(socketLib.notificarMisionHitoRegistrado).toHaveBeenCalledWith(item);
    });

    it("debe enriquecer al registrador y no propagar errores si el socket falla", async () => {
      vi.mocked(hitoRepo.obtenerResumenRegistradorHitoRepo).mockResolvedValueOnce({
        id: usuarioId,
        nombre: "María González",
        email: "maria@valdivia.cl",
        rolNombre: "Encargado",
      });
      vi.mocked(socketLib.notificarMisionHitoRegistrado).mockImplementationOnce(() => {
        throw new Error("Redis desconectado");
      });
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const payload = await emitirMisionHitoRegistrado({
        id: "70000000-0000-4000-8000-000000000004",
        misionId,
        hito: "MISION_ACEPTADA",
        descripcion: "Misión Aceptada por Patrulla",
        registradoPorId: usuarioId,
        latitud: -39.819588,
        longitud: -73.245209,
        creadoEn: "2026-11-30T20:00:00.000Z",
      });

      expect(payload.registradoPor?.nombre).toBe("María González");
      expect(payload.tieneCoordenadas).toBe(true);
      expect(errorSpy).toHaveBeenCalled();
    });
  });
});
