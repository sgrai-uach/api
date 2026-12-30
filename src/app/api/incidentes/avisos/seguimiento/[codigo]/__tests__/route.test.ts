import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import * as service from "@/modules/incidentes/aviso-incidente.service";

describe("Endpoint GET /api/incidentes/avisos/seguimiento/[codigo]", () => {
  it("debe responder 400 si el código de seguimiento está vacío o solo contiene espacios", async () => {
    const req = new NextRequest("http://localhost:3000/api/incidentes/avisos/seguimiento/%20");
    const res = await GET(req, { params: Promise.resolve({ codigo: "   " }) });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.message).toContain("código de seguimiento es obligatorio");
  });

  it("debe responder 404 si el reporte no existe", async () => {
    vi.spyOn(service, "consultarAvisoPorSeguimiento").mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/api/incidentes/avisos/seguimiento/99999999");
    const res = await GET(req, { params: Promise.resolve({ codigo: "99999999" }) });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.message).toContain("No se encontró ningún reporte");
  });

  it("debe responder 200 con el estado del reporte, etiqueta y descripción amigable si existe", async () => {
    vi.spyOn(service, "consultarAvisoPorSeguimiento").mockResolvedValue({
      codigoSeguimiento: "58291045",
      estado: "EN_ATENCION",
      estadoEtiqueta: "En Atención",
      estadoDescripcion:
        "El incidente fue confirmado en terreno y una cuadrilla operativa municipal está trabajando en el lugar para atender la emergencia.",
      tipoAfectacion: "Anegamiento",
      direccionAproximada: "Av. Alemania 550",
      descripcion: null,
      creadoEn: "2026-09-07T15:00:00.000Z",
      actualizadoEn: "2026-09-07T16:00:00.000Z",
      esDuplicado: false,
    });

    const req = new NextRequest("http://localhost:3000/api/incidentes/avisos/seguimiento/58291045");
    const res = await GET(req, { params: Promise.resolve({ codigo: "58291045" }) });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.codigoSeguimiento).toBe("58291045");
    expect(body.data.estado).toBe("EN_ATENCION");
    expect(body.data.estadoEtiqueta).toBe("En Atención");
    expect(body.data.estadoDescripcion).toContain("cuadrilla operativa municipal");
    expect(body.data.tipoAfectacion).toBe("Anegamiento");
  });

  it("debe responder 200 para un aviso pendiente de revisión por Call Center", async () => {
    vi.spyOn(service, "consultarAvisoPorSeguimiento").mockResolvedValue({
      codigoSeguimiento: "12345678",
      estado: "PENDIENTE_VERIFICACION",
      estadoEtiqueta: "Pendiente de Revisión (Call Center)",
      estadoDescripcion:
        "Hemos recibido tu reporte ciudadano. Actualmente está pendiente de revisión y validación por parte del Call Center municipal.",
      tipoAfectacion: "Anegamiento",
      direccionAproximada: "Av. Simpson 1200",
      descripcion: "Agua en vereda",
      motivoNoAbordable: null,
      creadoEn: "2026-09-07T15:00:00.000Z",
      actualizadoEn: "2026-09-07T15:00:00.000Z",
      esDuplicado: false,
    });

    const req = new NextRequest("http://localhost:3000/api/incidentes/avisos/seguimiento/12345678");
    const res = await GET(req, { params: Promise.resolve({ codigo: "12345678" }) });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.estado).toBe("PENDIENTE_VERIFICACION");
    expect(body.data.estadoEtiqueta).toBe("Pendiente de Revisión (Call Center)");
    expect(body.data.motivoNoAbordable).toBeNull();
  });

  it("debe responder 200 con motivoNoAbordable cuando el reporte fue cerrado como NO_ABORDABLE", async () => {
    vi.spyOn(service, "consultarAvisoPorSeguimiento").mockResolvedValue({
      codigoSeguimiento: "87654321",
      estado: "NO_ABORDABLE",
      estadoEtiqueta: "No Abordable",
      estadoDescripcion:
        "El caso fue evaluado por el equipo municipal, pero no corresponde al ámbito de acción municipal o fue cerrado sin intervención en terreno. Revisa la justificación entregada más abajo.",
      tipoAfectacion: "Corte de energía",
      direccionAproximada: "Los Robles 200",
      descripcion: "Sin luz interior",
      motivoNoAbordable: "Falla eléctrica interior en propiedad privada.",
      creadoEn: "2026-09-07T15:00:00.000Z",
      actualizadoEn: "2026-09-07T16:30:00.000Z",
      esDuplicado: false,
    });

    const req = new NextRequest("http://localhost:3000/api/incidentes/avisos/seguimiento/87654321");
    const res = await GET(req, { params: Promise.resolve({ codigo: "87654321" }) });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.estado).toBe("NO_ABORDABLE");
    expect(body.data.motivoNoAbordable).toBe("Falla eléctrica interior en propiedad privada.");
  });
});
