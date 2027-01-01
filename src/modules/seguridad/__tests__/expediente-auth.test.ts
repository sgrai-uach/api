import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockSelectFrom, mockAuditoria } = vi.hoisted(() => ({
  mockSelectFrom: vi.fn(),
  mockAuditoria: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/db", () => ({
  db: {
    selectFrom: mockSelectFrom,
  },
}));

vi.mock("@/lib/logging/security-logger", () => ({
  registrarAuditoriaSeguridad: mockAuditoria,
  sanitizarObjetoLog: (v: unknown) => v,
  logSeguridad: vi.fn(),
}));

import { autorizarAccesoAdjunto, autorizarAccesoMision } from "../expediente-auth.service";
import { ForbiddenError } from "../errors";

function createQueryChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn(self);
  chain.innerJoin = vi.fn(self);
  chain.leftJoin = vi.fn(self);
  chain.where = vi.fn(self);
  chain.executeTakeFirst = vi.fn().mockResolvedValue(result);
  chain.execute = vi.fn().mockResolvedValue(Array.isArray(result) ? result : result ? [result] : []);
  return chain;
}

describe("PCG-03: Autorización horizontal por expediente (dos identidades sintéticas del mismo rol)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permite a Patrulla A acceder a su misión y rechaza (403 + auditoría) a Patrulla B (mismo rol)", async () => {
    const patrullaAId = "aaaa1111-1111-4111-8111-111111111111";
    const patrullaBId = "bbbb2222-2222-4222-8222-222222222222";
    const misionId = "mmmm3333-3333-4333-8333-333333333333";

    const permisosPatrulla = [
      "terreno:app:acceder",
      "misiones:leer",
      "misiones:terreno:verificar",
      "reportes:crear",
    ];

    const actorA = { id: patrullaAId, permisos: permisosPatrulla };
    const actorB = { id: patrullaBId, permisos: permisosPatrulla };

    // Patrulla A es líder de la patrulla asignada a la misión
    mockSelectFrom.mockImplementation((table: string) => {
      if (table === "mision") {
        return createQueryChain({ patrulla_id: "pat-A", cuadrilla_id: null });
      }
      if (table === "patrulla_verificadora") {
        return createQueryChain({ id: "pat-A" });
      }
      return createQueryChain(undefined);
    });

    await expect(
      autorizarAccesoMision(actorA, misionId, { ruta: `/api/misiones/${misionId}/hitos`, metodo: "GET" })
    ).resolves.toBeUndefined();

    // Patrulla B (mismo rol) no pertenece a pat-A -> 403 + auditoría
    mockSelectFrom.mockImplementation((table: string) => {
      if (table === "mision") {
        return createQueryChain({ patrulla_id: "pat-A", cuadrilla_id: null });
      }
      if (table === "patrulla_verificadora") {
        return createQueryChain(undefined);
      }
      if (table === "patrulla_personal") {
        return createQueryChain(undefined);
      }
      return createQueryChain(undefined);
    });

    await expect(
      autorizarAccesoMision(actorB, misionId, { ruta: `/api/misiones/${misionId}/hitos`, metodo: "GET" })
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(mockAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({
        evento: "ACCESO_DENEGADO_EXPEDIENTE",
        usuarioId: patrullaBId,
        codigoHttp: 403,
      })
    );
  });

  it("permite a Líder Cuadrante A ver adjunto de su cuadrante y rechaza (403) a Líder Cuadrante B (mismo rol)", async () => {
    const permisosLider = [
      "incidentes:kanban",
      "incidentes:leer",
      "misiones:leer",
      "geolocalizacion:mapa:leer",
    ];
    const liderA = {
      id: "1111aaaa-1111-4111-8111-111111111111",
      esGlobal: false,
      cuadranteId: "cua-1",
      permisos: permisosLider,
    };
    const liderB = {
      id: "2222bbbb-2222-4222-8222-222222222222",
      esGlobal: false,
      cuadranteId: "cua-2",
      permisos: permisosLider,
    };

    mockSelectFrom.mockImplementation((table: string) => {
      if (table === "incidente") {
        return createQueryChain({ cuadrante_id: "cua-1" });
      }
      return createQueryChain(undefined);
    });

    await expect(
      autorizarAccesoAdjunto(
        liderA,
        { adjuntoId: "adj-1", incidenteId: "inc-1" },
        { ruta: "/uploads/evidencia/foto.webp", metodo: "GET" }
      )
    ).resolves.toBeUndefined();

    await expect(
      autorizarAccesoAdjunto(
        liderB,
        { adjuntoId: "adj-1", incidenteId: "inc-1" },
        { ruta: "/uploads/evidencia/foto.webp", metodo: "GET" }
      )
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(mockAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({
        evento: "ACCESO_DENEGADO_RBAC",
        usuarioId: liderB.id,
        codigoHttp: 403,
      })
    );
  });

  it("permite a Asistente Social A descargar evidencia de su caso y rechaza (403) a Asistente Social B (mismo rol)", async () => {
    const permisosSocial = ["asistencia_social:leer", "asistencia_social:fibe:gestionar"];
    const asA = {
      id: "aaaa0000-0000-4000-8000-000000000001",
      esGlobal: true,
      permisos: permisosSocial,
    };
    const asB = {
      id: "bbbb0000-0000-4000-8000-000000000002",
      esGlobal: true,
      permisos: permisosSocial,
    };

    mockSelectFrom.mockImplementation((table: string) => {
      if (table === "incidente") {
        return createQueryChain({ cuadrante_id: "cua-1" });
      }
      if (table === "evento_asistencia_social") {
        let filtradoAsB = false;
        const chain: Record<string, unknown> = {};
        chain.select = vi.fn(() => chain);
        chain.where = vi.fn((col: string, _op: string, val: unknown) => {
          if (col === "asistente_social_id" && val === asB.id) {
            filtradoAsB = true;
          }
          return chain;
        });
        chain.executeTakeFirst = vi.fn().mockImplementation(async () =>
          filtradoAsB ? undefined : { id: "caso-1", asistente_social_id: asA.id }
        );
        return chain;
      }
      return createQueryChain(undefined);
    });

    await expect(
      autorizarAccesoAdjunto(
        asA,
        { adjuntoId: "adj-social", incidenteId: "inc-social" },
        { ruta: "/uploads/evidencia/fibe.pdf", metodo: "GET" }
      )
    ).resolves.toBeUndefined();

    await expect(
      autorizarAccesoAdjunto(
        asB,
        { adjuntoId: "adj-social", incidenteId: "inc-social" },
        { ruta: "/uploads/evidencia/fibe.pdf", metodo: "GET" }
      )
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
