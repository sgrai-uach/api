/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { registrarFichaFibeRepo } from "../asistencia-social.repository";
import { DetallesEvaluacionSocialSchema } from "../asistencia-social.schema";
import { parsearDetallesEvaluacionFila } from "../asistencia-social.service";
import { db } from "@/lib/db";

const mockTrx: any = {
  selectFrom: vi.fn(),
  leftJoin: vi.fn(),
  innerJoin: vi.fn(),
  select: vi.fn(),
  where: vi.fn(),
  forUpdate: vi.fn(),
  updateTable: vi.fn(),
  set: vi.fn(),
  insertInto: vi.fn(),
  values: vi.fn(),
  returning: vi.fn(),
  executeTakeFirst: vi.fn(),
  execute: vi.fn(),
};

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
  },
}));

const EVENTO_ID = "46030000-0000-4000-8000-000000000002";
const ASISTENTE_ID = "00000000-0000-4000-8000-000000000019";

describe("HU-71 / BUG-H46-API-09 — registrarFichaFibeRepo multifamiliar y normalización", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTrx.executeTakeFirst.mockReset();

    mockTrx.selectFrom.mockReturnValue(mockTrx);
    mockTrx.leftJoin.mockReturnValue(mockTrx);
    mockTrx.innerJoin.mockReturnValue(mockTrx);
    mockTrx.select.mockReturnValue(mockTrx);
    mockTrx.where.mockReturnValue(mockTrx);
    mockTrx.forUpdate.mockReturnValue(mockTrx);
    mockTrx.updateTable.mockReturnValue(mockTrx);
    mockTrx.set.mockReturnValue(mockTrx);
    mockTrx.insertInto.mockReturnValue(mockTrx);
    mockTrx.values.mockReturnValue(mockTrx);
    mockTrx.returning.mockReturnValue(mockTrx);
    mockTrx.execute.mockResolvedValue([]);

    vi.mocked(db.transaction).mockReturnValue({
      execute: (cb: (trx: typeof mockTrx) => Promise<unknown>) => cb(mockTrx),
    } as any);
  });

  it("normaliza las familias conservadas sin nucleoFamiliarTotal en PATCH .../fibe parcial multifamiliar (BUG-H46-API-09)", async () => {
    const detallesPreviosLegados = {
      familias: [
        {
          referencia: "Hogar 1",
          nivelCompromisoVivienda: "MODERADO",
          contactoNombre: "Sergio Huenchullán",
          integrantes: [
            { sexo: "H", edad: 38, clasificacionSenapred: "DAMNIFICADAS" },
            { sexo: "M", edad: 35, clasificacionSenapred: "DAMNIFICADAS" },
            { sexo: "H", edad: 12, clasificacionSenapred: "DAMNIFICADAS" },
            { sexo: "M", edad: 6, clasificacionSenapred: "DAMNIFICADAS" },
          ],
        },
        {
          referencia: "Hogar 2",
          nivelCompromisoVivienda: "MODERADO",
          contactoNombre: "Elena Márquez",
          integrantes: [
            { sexo: "H", edad: 70, clasificacionSenapred: "DAMNIFICADAS" },
            { sexo: "M", edad: 67, clasificacionSenapred: "DAMNIFICADAS" },
            { sexo: "M", edad: 29, clasificacionSenapred: "DAMNIFICADAS" },
          ],
        },
      ],
      familiasAfectadas: 2,
      nucleoFamiliarTotal: 7,
      nivelCompromisoVivienda: "MODERADO",
    };

    let payloadSetCapturado: Record<string, unknown> | null = null;
    mockTrx.set.mockImplementation((payload: Record<string, unknown>) => {
      payloadSetCapturado = payload;
      return mockTrx;
    });

    mockTrx.executeTakeFirst
      // 1. Select evento FOR UPDATE
      .mockResolvedValueOnce({
        id: EVENTO_ID,
        codigo: "AS-ALFA-02",
        estado: "ASIGNADO",
        asistente_social_id: ASISTENTE_ID,
        personas_afectadas: 7,
        nivel_dano_vivienda: "MAYOR_NO_HABITABLE",
        observaciones_fibe: null,
        detalles_evaluacion: detallesPreviosLegados,
        incidente_id: null,
        latitud: -39.82,
        longitud: -73.21,
        fibe_registrada_en: null,
        fibe_registrada_por_id: null,
      })
      // 2. Select folio duplicado
      .mockResolvedValueOnce(undefined)
      // 3. Select evento actualizado final
      .mockImplementationOnce(async () => ({
        id: EVENTO_ID,
        codigo: "AS-ALFA-02",
        estado: "EN_EVALUACION_FIBE",
        personas_afectadas: payloadSetCapturado?.personas_afectadas ?? 5,
        familias_afectadas: payloadSetCapturado?.familias_afectadas ?? 2,
        detalles_evaluacion: payloadSetCapturado?.detalles_evaluacion ?? null,
      }));

    const resultado = await registrarFichaFibeRepo({
      eventoId: EVENTO_ID,
      usuarioId: ASISTENTE_ID,
      esAdmin: false,
      folioFibe: "FIBE-2026-ALFA-02",
      integrantes: [
        { sexo: "H", edad: 38, clasificacionSenapred: "DAMNIFICADAS" },
        { sexo: "M", edad: 35, clasificacionSenapred: "DAMNIFICADAS" },
      ],
    });

    expect(resultado.ok).toBe(true);
    expect(payloadSetCapturado).not.toBeNull();
    expect(payloadSetCapturado!.personas_afectadas).toBe(5);
    expect(payloadSetCapturado!.familias_afectadas).toBe(2);

    const detallesPersistidos = JSON.parse(
      String(payloadSetCapturado!.detalles_evaluacion)
    ) as Record<string, unknown>;
    const familias = detallesPersistidos.familias as Array<Record<string, unknown>>;

    expect(familias).toHaveLength(2);
    expect(familias[0]).toMatchObject({
      nucleoFamiliarTotal: 2,
      cantidadNinos: 0,
      cantidadAdultosMayores: 0,
    });
    expect(familias[1]).toMatchObject({
      referencia: "Hogar 2",
      nucleoFamiliarTotal: 3,
      cantidadNinos: 0,
      cantidadAdultosMayores: 2,
    });

    const schemaCheck = DetallesEvaluacionSocialSchema.safeParse(detallesPersistidos);
    expect(schemaCheck.success).toBe(true);

    const filaParseada = parsearDetallesEvaluacionFila(detallesPersistidos);
    expect(filaParseada).not.toBeNull();
    expect(filaParseada?.familias).toHaveLength(2);
  });

  it("conserva nucleoFamiliarTotal >= 1 válido al limpiar integrantes: [] sobre una familia legada (BUG-H46-API-09)", async () => {
    const detallesPrevios = {
      familias: [
        {
          id: "fam-1",
          referencia: "Hogar 1",
          nivelCompromisoVivienda: "LEVE",
          integrantes: [
            { sexo: "H", edad: 42 },
            { sexo: "M", edad: 40 },
          ],
        },
      ],
      nivelCompromisoVivienda: "LEVE",
    };

    let payloadSetCapturado: Record<string, unknown> | null = null;
    mockTrx.set.mockImplementation((payload: Record<string, unknown>) => {
      payloadSetCapturado = payload;
      return mockTrx;
    });

    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({
        id: EVENTO_ID,
        codigo: "AS-ALFA-02",
        estado: "ASIGNADO",
        asistente_social_id: ASISTENTE_ID,
        personas_afectadas: 2,
        nivel_dano_vivienda: "LEVE",
        observaciones_fibe: null,
        detalles_evaluacion: detallesPrevios,
        incidente_id: null,
        latitud: -39.82,
        longitud: -73.21,
        fibe_registrada_en: null,
        fibe_registrada_por_id: null,
      })
      .mockResolvedValueOnce(undefined)
      .mockImplementationOnce(async () => ({
        id: EVENTO_ID,
        codigo: "AS-ALFA-02",
        estado: "EN_EVALUACION_FIBE",
        personas_afectadas: payloadSetCapturado?.personas_afectadas ?? 2,
        familias_afectadas: payloadSetCapturado?.familias_afectadas ?? 1,
        detalles_evaluacion: payloadSetCapturado?.detalles_evaluacion ?? null,
      }));

    const resultado = await registrarFichaFibeRepo({
      eventoId: EVENTO_ID,
      usuarioId: ASISTENTE_ID,
      esAdmin: false,
      folioFibe: "FIBE-2026-ALFA-03",
      integrantes: [],
    });

    expect(resultado.ok).toBe(true);
    const detallesPersistidos = JSON.parse(
      String(payloadSetCapturado!.detalles_evaluacion)
    ) as Record<string, unknown>;
    const familias = detallesPersistidos.familias as Array<Record<string, unknown>>;

    expect(familias).toHaveLength(1);
    expect(familias[0].nucleoFamiliarTotal).toBe(2);
    expect(familias[0].integrantes).toBeUndefined();
    expect(DetallesEvaluacionSocialSchema.safeParse(detallesPersistidos).success).toBe(true);
    expect(parsearDetallesEvaluacionFila(detallesPersistidos)).not.toBeNull();
  });
});
