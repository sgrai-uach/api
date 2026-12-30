import { describe, expect, it } from "vitest";
import {
  AprobarSolicitudApoyoSchema,
  CerrarSolicitudApoyoSchema,
  CrearSolicitudApoyoSchema,
  RechazarSolicitudApoyoSchema,
} from "../solicitud-apoyo.schema";

const INCIDENTE_ID = "20000000-0000-4000-8000-000000000001";
const RECURSO_ID = "30000000-0000-4000-8000-000000000001";
const ASIG_ID = "40000000-0000-4000-8000-000000000001";

describe("solicitud-apoyo.schema", () => {
  it("valida una solicitud válida sin cuadrante de origen", () => {
    const res = CrearSolicitudApoyoSchema.safeParse({
      incidenteId: INCIDENTE_ID,
      claseRecurso: "Maquinaria",
      tipoRecurso: "Motobomba",
      cantidadSolicitada: 2,
      urgencia: "ALTA",
      duracionEstimadaHoras: 6,
      justificacion: "Anegamiento severo en avenida principal",
    });

    expect(res.success).toBe(true);
  });

  it("rechaza si el cliente intenta enviar cuadranteOrigenId (strict)", () => {
    const res = CrearSolicitudApoyoSchema.safeParse({
      incidenteId: INCIDENTE_ID,
      claseRecurso: "Maquinaria",
      tipoRecurso: "Motobomba",
      cantidadSolicitada: 1,
      urgencia: "MEDIA",
      duracionEstimadaHoras: 4,
      cuadranteOrigenId: "10000000-0000-4000-8000-000000000002",
    });

    expect(res.success).toBe(false);
  });

  it("permite omitir duracionEstimadaHoras para insumos consumibles", () => {
    const res = CrearSolicitudApoyoSchema.safeParse({
      incidenteId: INCIDENTE_ID,
      claseRecurso: "Insumo de Emergencia",
      tipoRecurso: "Sacos de Contención",
      cantidadSolicitada: 50,
      urgencia: "CRITICA",
    });

    expect(res.success).toBe(true);
  });

  it("exige motivo de rechazo de al menos 10 caracteres", () => {
    expect(RechazarSolicitudApoyoSchema.safeParse({ motivoRechazo: "No hay" }).success).toBe(
      false
    );
    expect(
      RechazarSolicitudApoyoSchema.safeParse({
        motivoRechazo: "Todos los equipos están comprometidos en emergencia crítica.",
      }).success
    ).toBe(true);
  });

  it("permite aprobar con múltiples recursos asignados", () => {
    const res = AprobarSolicitudApoyoSchema.safeParse({
      asignaciones: [
        { recursoId: RECURSO_ID, cantidad: 1 },
        { recursoId: "30000000-0000-4000-8000-000000000002", cantidad: 1 },
      ],
    });
    expect(res.success).toBe(true);
  });

  it("permite cerrar registrando cantidadNoUtilizada explícita >= 0", () => {
    const ok = CerrarSolicitudApoyoSchema.safeParse({
      devoluciones: [
        {
          asignacionTemporalId: ASIG_ID,
          cantidadNoUtilizada: 15,
          observacion: "15 sacos sobrantes devueltos secos",
        },
      ],
    });
    expect(ok.success).toBe(true);

    const neg = CerrarSolicitudApoyoSchema.safeParse({
      devoluciones: [
        {
          asignacionTemporalId: ASIG_ID,
          cantidadNoUtilizada: -1,
        },
      ],
    });
    expect(neg.success).toBe(false);
  });
});
