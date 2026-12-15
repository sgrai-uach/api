import { describe, it, expect, vi, beforeEach } from "vitest";
import { PrioridadRepository } from "../prioridad.repository";
import { db } from "@/lib/db";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
} from "@/modules/seguridad/errors";

function createSelectChain(result: { executeTakeFirst?: unknown; execute?: unknown[] }) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.leftJoin = vi.fn().mockImplementation(self);
  chain.innerJoin = vi.fn().mockImplementation(self);
  chain.where = vi.fn().mockImplementation(self);
  chain.orderBy = vi.fn().mockImplementation(self);
  chain.forUpdate = vi.fn().mockImplementation(self);
  chain.executeTakeFirst = vi.fn().mockResolvedValueOnce(result.executeTakeFirst);
  chain.execute = vi.fn().mockResolvedValueOnce(result.execute ?? []);
  return chain;
}

describe("PrioridadRepository (HU-38 - Reglas de seguridad y concurrencia)", () => {
  let repo: PrioridadRepository;
  const incidenteId = "a1000000-0000-4000-8000-000000000004";
  const usuarioId = "d1000000-0000-4000-8000-000000000001";
  const misionId = "60000000-0000-4000-8000-000000000001";
  const patrullaId = "80000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new PrioridadRepository();
  });

  function mockTransaction(mockTrx: Record<string, unknown>) {
    vi.spyOn(db, "transaction").mockReturnValue({
      execute: vi.fn().mockImplementation(async (cb: (trx: unknown) => Promise<unknown>) => {
        return await cb(mockTrx);
      }),
    } as unknown as ReturnType<typeof db.transaction>);
  }

  it("debe rechazar con ConflictError si el incidente está en estado RESUELTO en calcularPrioridadPreliminar (BUG-H38-API-02)", async () => {
    vi.spyOn(db, "selectFrom").mockReturnValue(
      createSelectChain({
        executeTakeFirst: {
          id: incidenteId,
          estado: "RESUELTO",
          prioridad: "MEDIA",
          prioridad_sugerida: "MEDIA",
        },
      }) as unknown as ReturnType<typeof db.selectFrom>
    );

    await expect(
      repo.calcularPrioridadPreliminar(incidenteId, { nucleoFamiliarTotal: 2 }, usuarioId, false)
    ).rejects.toThrow(ConflictError);
  });

  it("debe rechazar con ConflictError si la misión de verificación tiene patrulla_id = null (BUG-H38-API-02)", async () => {
    mockTransaction({
      selectFrom: vi.fn().mockImplementation((table: string) => {
        if (table === "incidente") {
          return createSelectChain({
            executeTakeFirst: {
              id: incidenteId,
              codigo: "INC-2026-0004",
              estado: "VERIFICANDO",
              prioridad: "MEDIA",
              prioridad_sugerida: "MEDIA",
              justificacion_prioridad: null,
              requiere_asistencia_social: false,
              tipo_incidente_id: null,
              tipo_afectacion: "Inundación",
            },
          });
        }
        if (table === "mision") {
          return createSelectChain({
            execute: [
              {
                id: misionId,
                codigo: "MIS-2026-0002",
                estado: "EN_CURSO",
                tipo_mision: "VERIFICACION",
                patrulla_id: null,
                fecha_inicio: new Date(),
                patrulla_activo: null,
                patrulla_eliminado_en: null,
                patrulla_lider_id: null,
              },
            ],
          });
        }
        return {};
      }),
    });

    await expect(
      repo.actualizarPrioridadIncidente(incidenteId, usuarioId, false, {
        prioridad: "MEDIA",
      })
    ).rejects.toThrow(ConflictError);
  });

  it("debe rechazar con ForbiddenError si el usuario no pertenece a la patrulla asignada (BUG-H38-API-02)", async () => {
    mockTransaction({
      selectFrom: vi.fn().mockImplementation((table: string) => {
        if (table === "incidente") {
          return createSelectChain({
            executeTakeFirst: {
              id: incidenteId,
              codigo: "INC-2026-0004",
              estado: "VERIFICANDO",
              prioridad: "MEDIA",
              prioridad_sugerida: "MEDIA",
              justificacion_prioridad: null,
              requiere_asistencia_social: false,
              tipo_incidente_id: null,
              tipo_afectacion: "Inundación",
            },
          });
        }
        if (table === "mision") {
          return createSelectChain({
            execute: [
              {
                id: misionId,
                codigo: "MIS-2026-0001",
                estado: "EN_CURSO",
                tipo_mision: "VERIFICACION",
                patrulla_id: patrullaId,
                fecha_inicio: new Date(),
                patrulla_activo: true,
                patrulla_eliminado_en: null,
                patrulla_lider_id: "otro-lider-uuid",
              },
            ],
          });
        }
        if (table === "patrulla_personal") {
          return createSelectChain({ executeTakeFirst: null });
        }
        return {};
      }),
    });

    await expect(
      repo.actualizarPrioridadIncidente(incidenteId, usuarioId, false, {
        prioridad: "MEDIA",
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("debe calcular autoritativamente prioridadSugerida desde familias en raíz y rechazar sin justificacion_prioridad (BUG-H38-API-01)", async () => {
    mockTransaction({
      selectFrom: vi.fn().mockImplementation((table: string) => {
        if (table === "incidente") {
          return createSelectChain({
            executeTakeFirst: {
              id: incidenteId,
              codigo: "INC-2026-0004",
              estado: "VERIFICANDO",
              prioridad: "MEDIA",
              prioridad_sugerida: "MEDIA",
              justificacion_prioridad: null,
              requiere_asistencia_social: false,
              tipo_incidente_id: null,
              tipo_afectacion: "Inundación",
            },
          });
        }
        if (table === "mision") {
          return createSelectChain({
            execute: [
              {
                id: misionId,
                codigo: "MIS-2026-0001",
                estado: "EN_CURSO",
                tipo_mision: "VERIFICACION",
                patrulla_id: patrullaId,
                fecha_inicio: new Date(),
                patrulla_activo: true,
                patrulla_eliminado_en: null,
                patrulla_lider_id: usuarioId,
              },
            ],
          });
        }
        return {};
      }),
    });

    await expect(
      repo.actualizarPrioridadIncidente(incidenteId, usuarioId, false, {
        prioridad: "BAJA",
        prioridadSugerida: "BAJA",
        familias: [{ nucleoFamiliarTotal: 3, personasElectrodependientes: 1 }],
      })
    ).rejects.toThrow(BadRequestError);
  });

  it("debe propagar errores SQL en reporte_terreno sin silenciar con ID ficticio (BUG-H38-API-04)", async () => {
    mockTransaction({
      selectFrom: vi.fn().mockImplementation((table: string) => {
        if (table === "incidente") {
          return createSelectChain({
            executeTakeFirst: {
              id: incidenteId,
              codigo: "INC-2026-0004",
              estado: "VERIFICANDO",
              prioridad: "MEDIA",
              prioridad_sugerida: "MEDIA",
              justificacion_prioridad: null,
              requiere_asistencia_social: false,
              tipo_incidente_id: null,
              tipo_afectacion: "Inundación",
            },
          });
        }
        if (table === "mision") {
          return createSelectChain({
            execute: [
              {
                id: misionId,
                codigo: "MIS-2026-0001",
                estado: "EN_CURSO",
                tipo_mision: "VERIFICACION",
                patrulla_id: patrullaId,
                fecha_inicio: new Date(),
                patrulla_activo: true,
                patrulla_eliminado_en: null,
                patrulla_lider_id: usuarioId,
              },
            ],
          });
        }
        if (table === "reporte_terreno") {
          return createSelectChain({ executeTakeFirst: { max_version: 0 } });
        }
        if (table === "usuario") {
          return createSelectChain({
            executeTakeFirst: { nombre: "Patrullero", email: "p@valdivia.cl", rut: null },
          });
        }
        return {};
      }),
      insertInto: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returningAll: vi.fn().mockReturnValue({
            executeTakeFirstOrThrow: vi.fn().mockRejectedValueOnce(new Error("duplicate key uq_reporte_terreno_mision_version")),
          }),
        }),
      }),
    });

    await expect(
      repo.actualizarPrioridadIncidente(incidenteId, usuarioId, false, {
        prioridad: "MEDIA",
      })
    ).rejects.toThrow("duplicate key uq_reporte_terreno_mision_version");
  });

  it("debe actualizar incidente, crear reporte_terreno versionado (#1 inicial y #2 rectificación) y registrar hito en mision_hito", async () => {
    let conteoReportesMock = 0;

    const mockTrx = {
      selectFrom: vi.fn().mockImplementation((table: string) => {
        if (table === "incidente") {
          return createSelectChain({
            executeTakeFirst: {
              id: incidenteId,
              codigo: "INC-2026-001",
              estado: "VERIFICANDO",
              prioridad: "MEDIA",
              prioridad_sugerida: "MEDIA",
              requiere_asistencia_social: false,
            },
          });
        }
        if (table === "mision") {
          return createSelectChain({
            execute: [
              {
                id: misionId,
                codigo: "MIS-2026-001",
                estado: "EN_CURSO",
                tipo_mision: "VERIFICACION",
                patrulla_id: patrullaId,
                patrulla_lider_id: usuarioId,
                fecha_inicio: new Date("2026-11-11T20:00:00Z"),
              },
            ],
          });
        }
        if (table === "reporte_terreno") {
          return {
            select: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                executeTakeFirst: vi.fn().mockImplementation(async () => ({
                  max_version: conteoReportesMock,
                })),
              }),
            }),
          };
        }
        if (table === "usuario") {
          return createSelectChain({
            executeTakeFirst: {
              nombre: "Líder Patrulla",
              email: "lider@valdivia.cl",
              rut: "15.111.222-3",
            },
          });
        }
        return {};
      }),
      updateTable: vi.fn().mockImplementation((table: string) => {
        if (table === "incidente") {
          return {
            set: vi.fn().mockImplementation((valores: Record<string, unknown>) => ({
              where: vi.fn().mockReturnValue({
                returningAll: vi.fn().mockReturnValue({
                  executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
                    id: incidenteId,
                    codigo: "INC-2026-001",
                    estado: "VERIFICANDO",
                    prioridad: valores.prioridad,
                    prioridad_sugerida: valores.prioridad_sugerida,
                    justificacion_prioridad: valores.justificacion_prioridad,
                    requiere_asistencia_social: false,
                    actualizado_en: new Date("2026-11-11T22:00:00Z"),
                  }),
                }),
              }),
            })),
          };
        }
        return {
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              execute: vi.fn().mockResolvedValue({}),
            }),
          }),
        };
      }),
      insertInto: vi.fn().mockImplementation((table: string) => {
        if (table === "reporte_terreno") {
          return {
            values: vi.fn().mockImplementation((vals: Record<string, unknown>) => ({
              returningAll: vi.fn().mockReturnValue({
                executeTakeFirstOrThrow: vi.fn().mockImplementation(async () => {
                  conteoReportesMock += 1;
                  return {
                    id: `e0000000-0000-4000-8000-00000000000${conteoReportesMock}`,
                    ...vals,
                    creado_en: new Date("2026-11-11T22:00:00Z"),
                  };
                }),
              }),
            })),
          };
        }
        if (table === "mision_hito") {
          return {
            values: vi.fn().mockImplementation((vals: Record<string, unknown>) => ({
              returningAll: vi.fn().mockReturnValue({
                executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
                  id: "70000000-0000-4000-8000-000000000010",
                  ...vals,
                  creado_en: new Date("2026-11-11T22:00:00Z"),
                }),
              }),
            })),
          };
        }
        return {};
      }),
    };

    vi.spyOn(db, "transaction").mockReturnValue({
      execute: vi.fn().mockImplementation(async (cb: (trx: unknown) => Promise<unknown>) => {
        return await cb(mockTrx);
      }),
    } as unknown as ReturnType<typeof db.transaction>);

    // 1er envío: Reporte #1 (Inicial) modificando prioridad sugerida MEDIA a ALTA con justificación
    const res1 = await repo.actualizarPrioridadIncidente(incidenteId, usuarioId, false, {
      prioridad: "ALTA",
      justificacionPrioridad:
        "Aumento rápido del caudal hacia acceso principal de vivienda con niños.",
      evaluacion: {
        nucleoFamiliarTotal: 3,
        cantidadNinos: 1,
        mascotasAfectadas: 2,
        nivelCompromisoVivienda: "LEVE",
        detallesAdicionales: "Se requiere monitoreo y sacos de arena.",
      },
    });

    expect(res1.incidente.prioridad).toBe("ALTA");
    expect(res1.incidente.prioridadSugerida).toBe("MEDIA");
    expect(res1.incidente.modificoPrioridadSugerida).toBe(true);
    expect(res1.incidente.requiereAsistenciaSocial).toBe(false);
    expect(res1.reporteTerreno.versionReporte).toBe(1);
    expect(res1.reporteTerreno.esRectificacion).toBe(false);
    expect(res1.reporteTerreno.tipoReporte).toBe("EVALUACION_PRIORIDAD");
    expect(res1.reporteTerreno).not.toHaveProperty("materialesConsumidos");
    expect(res1.reporteTerreno).not.toHaveProperty("horasHombre");
    expect(res1.hito.hito).toBe("PRIORIDAD_ASIGNADA");

    // 2do envío (modificación y reenvío al Centro de Mando): Reporte #2 (Rectificación)
    const res2 = await repo.actualizarPrioridadIncidente(incidenteId, usuarioId, false, {
      prioridad: "CRITICA",
      evaluacion: {
        nucleoFamiliarTotal: 4,
        cantidadNinos: 1,
        personasElectrodependientes: 1, // Dispara prioridad sugerida CRITICA
        mascotasAfectadas: 2,
        nivelCompromisoVivienda: "MODERADO",
        detallesAdicionales: "Se identificó paciente electrodependiente en dormitorio interior.",
      },
    });

    expect(res2.incidente.prioridad).toBe("CRITICA");
    expect(res2.incidente.prioridadSugerida).toBe("CRITICA");
    expect(res2.reporteTerreno.versionReporte).toBe(2);
    expect(res2.reporteTerreno.esRectificacion).toBe(true);
    expect(res2.reporteTerreno.tipoReporte).toBe("EVALUACION_PRIORIDAD");
    expect(res2.reporteTerreno).not.toHaveProperty("materialesConsumidos");
    expect(res2.reporteTerreno).not.toHaveProperty("horasHombre");
    expect(res2.reporteTerreno.etiquetaReporte).toContain("Reporte de Evaluación #2 (Rectificación)");
    expect(res2.hito.hito).toBe("PRIORIDAD_RECTIFICADA");
  });
});
