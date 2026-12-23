import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as postManual } from "@/app/api/incidentes/manual/route";
import { POST as postVerificarDuplicado } from "@/app/api/incidentes/verificar-duplicado/route";
import { POST as postAvisos } from "@/app/api/incidentes/avisos/route";
import { normalizarTipoAfectacion } from "@/modules/incidentes/aviso-incidente.utils";
import {
  crearAvisoIncidenteInputSchemaConCatalogo,
  crearIncidenteManualInputSchemaConCatalogo,
} from "@/modules/incidentes/aviso-incidente.schema";
import * as authGuard from "@/modules/seguridad/auth.guard";
import { UnauthorizedError } from "@/modules/seguridad/errors";

describe("Regresión Flujo Completo de Incidentes (401 vs 500 y tipologías dinámicas)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizarTipoAfectacion mapea 'Otro incidente de emergencia' a 'Otro' e 'Incendio' a 'Incendio estructural / forestal'", () => {
    expect(normalizarTipoAfectacion("Otro incidente de emergencia")).toBe("Otro");
    expect(normalizarTipoAfectacion("Incendio")).toBe("Incendio estructural / forestal");
  });

  it("los esquemas con catálogo dinámico aceptan tipologías activas personalizadas y siguen rechazando no catalogadas", () => {
    const schemaAviso = crearAvisoIncidenteInputSchemaConCatalogo(["Remoción en masa"]);
    const resOk = schemaAviso.safeParse({
      tipoAfectacion: "Remoción en masa",
      direccion: "Av. Picarte 1200, Valdivia",
      informanteNombre: "Juan Pérez",
      informanteRut: "11111111-1",
    });
    expect(resOk.success).toBe(true);

    const resOtro = schemaAviso.safeParse({
      tipoAfectacion: "Otro incidente de emergencia",
      direccion: "Av. Picarte 1200, Valdivia",
      informanteNombre: "Juan Pérez",
      informanteRut: "11111111-1",
    });
    expect(resOtro.success).toBe(true);
    if (resOtro.success) {
      expect(resOtro.data.tipoAfectacion).toBe("Otro");
    }

    const resInvalido = schemaAviso.safeParse({
      tipoAfectacion: "Evento no existente",
      direccion: "Av. Picarte 1200, Valdivia",
      informanteNombre: "Juan Pérez",
      informanteRut: "11111111-1",
    });
    expect(resInvalido.success).toBe(false);

    const schemaManual = crearIncidenteManualInputSchemaConCatalogo(["Remoción en masa"]);
    const resManualOk = schemaManual.safeParse({
      origenReporte: "LLAMADA_TELEFONICA",
      tipoAfectacion: "Remoción en masa",
      descripcion: "Desprendimiento menor en ladera",
      direccion: "Av. Picarte 1200, Valdivia",
      informanteNombre: "Juan Pérez",
      informanteRut: "11111111-1",
    });
    expect(resManualOk.success).toBe(true);
  });

  it("manual, verificar-duplicado y avisos responden 401 (no 500) cuando extraerUsuarioId falla por sesión inválida", async () => {
    vi.spyOn(authGuard, "extraerUsuarioId").mockRejectedValue(
      new UnauthorizedError("Sesión expirada o ausente.")
    );

    const reqManual = new NextRequest("http://localhost:4001/api/incidentes/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const resManual = await postManual(reqManual);
    expect(resManual.status).toBe(401);

    const reqDup = new NextRequest("http://localhost:4001/api/incidentes/verificar-duplicado", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const resDup = await postVerificarDuplicado(reqDup);
    expect(resDup.status).toBe(401);

    const reqAvisoCallCenter = new NextRequest("http://localhost:4001/api/incidentes/avisos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tipoAfectacion: "Anegamiento",
        direccion: "Av. Picarte 1200",
        descripcion: "Calle inundada con alcance a vereda",
        latitud: -39.8142,
        longitud: -73.2459,
      }),
    });
    const resAviso = await postAvisos(reqAvisoCallCenter);
    expect(resAviso.status).toBe(401);
  });
});
