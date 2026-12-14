import { describe, it, expect, vi, beforeEach } from "vitest";
import { ReportarCierreRecuperacionInputSchema } from "../mision.schema";
import { reportarCierreRecuperacionService } from "../mision.service";
import * as misionRepo from "../mision.repository";
import * as recRepo from "@/modules/eventos-atp/recuperacion.repository";
import * as socketModule from "@/lib/socket";

describe("HU-75: Reporte de cierre de recuperación desde terreno (Schema + Service)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";
  const recuperacionId = "70000000-0000-4000-8000-000000000001";
  const patrullaId = "50000000-0000-4000-8000-000000000001";
  const usuarioId = "00000000-0000-4000-8000-000000000005";
  const recursoA = "00000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("ReportarCierreRecuperacionInputSchema", () => {
    it("rechaza recursoId duplicado en consumos (BUG-H75-API-05)", () => {
      const res = ReportarCierreRecuperacionInputSchema.safeParse({
        resumenCierre: "Entrega completada en terreno sin novedades.",
        consumos: [
          { recursoId: recursoA, cantidadConsumida: 1 },
          { recursoId: recursoA, cantidadConsumida: 2 },
        ],
      });
      expect(res.success).toBe(false);
    });

    it("rechaza latitud sin longitud o longitud sin latitud (BUG-H75-API-05)", () => {
      const soloLat = ReportarCierreRecuperacionInputSchema.safeParse({
        resumenCierre: "Entrega completada en terreno sin novedades.",
        latitud: -39.8142,
      });
      const soloLng = ReportarCierreRecuperacionInputSchema.safeParse({
        resumenCierre: "Entrega completada en terreno sin novedades.",
        longitud: -73.2459,
      });
      expect(soloLat.success).toBe(false);
      expect(soloLng.success).toBe(false);
    });

    it("acepta payload válido con coordenadas completas y consumos únicos", () => {
      const res = ReportarCierreRecuperacionInputSchema.safeParse({
        resumenCierre: "Se entregaron 6 kits familiares en sector Niebla.",
        consumos: [{ recursoId: recursoA, cantidadConsumida: 6 }],
        latitud: -39.8685,
        longitud: -73.3958,
      });
      expect(res.success).toBe(true);
    });
  });

  describe("reportarCierreRecuperacionService", () => {
    it("propaga fechaInicio real en notificarMisionActualizada y emite recuperacion:actualizada", async () => {
      const fechaInicioReal = "2026-11-20T12:10:00.000Z";
      const reportadoEn = "2026-11-20T14:00:00.000Z";

      vi.spyOn(misionRepo, "reportarCierreRecuperacionRepo").mockResolvedValueOnce({
        misionId,
        misionCodigo: "MIS-REC-001",
        patrullaId,
        recuperacionId,
        fechaInicio: fechaInicioReal,
        reportePatrulla: {
          resumen: "Entrega completa en Niebla.",
          consumos: [{ recursoId: recursoA, cantidadConsumida: 6 }],
          reportadoEn,
          reportadoPor: { id: usuarioId, nombre: "Patrullero" },
        },
        hito: {
          id: "hito-1",
          misionId,
          hito: "REPORTE_CIERRE_RECUPERACION",
          descripcion: "Reporte de cierre desde terreno: Entrega completa en Niebla.",
          registradoPorId: usuarioId,
          latitud: null,
          longitud: null,
          creadoEn: reportadoEn,
        },
      });

      vi.spyOn(recRepo, "obtenerRecuperacionDetallePorIdRepo").mockResolvedValueOnce({
        id: recuperacionId,
        codigo: "REC-2026-0001",
      } as never);

      const spyEmitRec = vi
        .spyOn(socketModule, "emitirRecuperacionActualizada")
        .mockImplementation(() => {});
      const spyNotifMis = vi
        .spyOn(socketModule, "notificarMisionActualizada")
        .mockImplementation(() => {});
      const spyNotifHito = vi
        .spyOn(socketModule, "notificarMisionHitoRegistrado")
        .mockImplementation(() => {});

      const res = await reportarCierreRecuperacionService(misionId, usuarioId, false, {
        resumenCierre: "Entrega completa en Niebla.",
        consumos: [{ recursoId: recursoA, cantidadConsumida: 6 }],
      });

      expect(res.data.misionId).toBe(misionId);
      expect(spyEmitRec).toHaveBeenCalledWith(
        expect.objectContaining({ id: recuperacionId, accion: "REPORTE_TERRENO" })
      );
      expect(spyNotifMis).toHaveBeenCalledWith(
        expect.objectContaining({
          misionId,
          estado: "EN_CURSO",
          fechaInicio: fechaInicioReal,
        })
      );
      expect(spyNotifHito).toHaveBeenCalledWith(
        expect.objectContaining({
          misionId,
          hito: "REPORTE_CIERRE_RECUPERACION",
        })
      );
    });
  });
});
