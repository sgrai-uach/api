/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  asignarAsistenteSocialEventoRepo,
  insertarEventoAsistenciaSocial,
  liberarAsistenteSocialSiSinCasosActivosEnTrx,
} from "../asistencia-social.repository";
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

const eventoId = "70000000-0000-4000-8000-000000000001";
const asistenteId = "00000000-0000-4000-8000-000000000006";
const usuarioId = "00000000-0000-4000-8000-000000000003";

const asistenteDisponible = {
  id: asistenteId,
  nombre: "Claudia Rojas",
  activo: true,
  estado_operativo: "disponible",
  rol_codigo: "ASISTENTE_SOCIAL",
  es_asistente_asignable: true,
};

const filaEventoAsignado = {
  id: eventoId,
  codigo: "AS-2026-0001",
  descripcion: "Caso social",
  tipo_afectacion: "VIVIENDA_ANEGADA",
  personas_afectadas: 4,
  familias_afectadas: 1,
  direccion_texto: "Calle Los Alerces 1420",
  latitud: -39.8234,
  longitud: -73.2189,
  prioridad: "ALTA",
  estado: "ASIGNADO",
  contacto_nombre: "María González",
  contacto_telefono: "+56912345678",
  contacto_rut: "12.345.678-9",
  cuadrante_id: null,
  cuadrante_nombre: null,
  incidente_id: null,
  evento_atp_id: null,
  asistente_social_id: asistenteId,
  asistente_social_nombre: "Claudia Rojas",
  detalles_evaluacion: null,
  creado_por_id: usuarioId,
  creado_por_nombre: "Encargado",
  asignado_por_id: usuarioId,
  asignado_por_nombre: "Encargado",
  asignado_en: new Date("2026-12-05T10:00:00Z"),
  actualizado_por_id: usuarioId,
  creado_en: new Date("2026-12-05T09:00:00Z"),
  actualizado_en: new Date("2026-12-05T10:00:00Z"),
};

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

describe("H31 — asignación de asistente social y reserva de disponibilidad", () => {
  it("debe marcar al asistente como en_mision dentro de la transacción", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({ id: eventoId, estado: "PENDIENTE" }) // evento
      .mockResolvedValueOnce(asistenteDisponible) // usuario/rol
      .mockResolvedValueOnce(undefined) // sin otro evento activo
      .mockResolvedValueOnce({ id: eventoId }) // update evento
      .mockResolvedValueOnce(filaEventoAsignado); // detalle final

    const res = await asignarAsistenteSocialEventoRepo(
      eventoId,
      asistenteId,
      usuarioId
    );

    expect(res.ok).toBe(true);

    const llamadasSet = mockTrx.set.mock.calls.map((call: unknown[]) => call[0]);
    expect(llamadasSet).toContainEqual(
      expect.objectContaining({
        estado_operativo: "en_mision",
      })
    );
    expect(mockTrx.updateTable).toHaveBeenCalledWith("usuario");
    expect(mockTrx.updateTable).toHaveBeenCalledWith("evento_asistencia_social");
  });

  it("debe reservar al asistente al crear un evento con asignación inmediata (Opción A H28)", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce(asistenteDisponible) // usuario/rol
      .mockResolvedValueOnce(undefined) // sin otro evento activo
      .mockResolvedValueOnce(filaEventoAsignado); // detalle final

    mockTrx.execute
      .mockResolvedValueOnce([]) // UPDATE usuario: reserva en_mision
      .mockResolvedValueOnce([{ id: eventoId }]); // INSERT evento_asistencia_social

    const fila = await insertarEventoAsistenciaSocial({
      codigo: "AS-2026-0001",
      descripcion: "Caso social con asignación inmediata",
      tipoAfectacion: "VIVIENDA_ANEGADA",
      personasAfectadas: 4,
      familiasAfectadas: 1,
      direccionTexto: "Calle Los Alerces 1420",
      latitud: -39.8234,
      longitud: -73.2189,
      prioridad: "ALTA",
      asistenteSocialId: asistenteId,
      creadoPorId: usuarioId,
    });

    expect(fila.id).toBe(eventoId);

    const llamadasSet = mockTrx.set.mock.calls.map((call: unknown[]) => call[0]);
    expect(llamadasSet).toContainEqual(
      expect.objectContaining({ estado_operativo: "en_mision" })
    );
    expect(mockTrx.values).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: "ASIGNADO",
        asistente_social_id: asistenteId,
      })
    );
  });

  it("debe rechazar al asistente que ya tiene otro caso activo aunque su estado diga disponible", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({ id: eventoId, estado: "PENDIENTE" })
      .mockResolvedValueOnce(asistenteDisponible)
      .mockResolvedValueOnce({ id: "otro-evento", codigo: "AS-2026-0002" });

    const res = await asignarAsistenteSocialEventoRepo(
      eventoId,
      asistenteId,
      usuarioId
    );

    expect(res).toMatchObject({
      ok: false,
      motivo: "ASISTENTE_NO_ELEGIBLE",
    });
    if (!res.ok) {
      expect(res.detalle).toContain("ya tiene un caso activo");
    }
    expect(mockTrx.updateTable).not.toHaveBeenCalledWith("evento_asistencia_social");
  });

  it("debe rechazar al asistente que ya está en_mision", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({ id: eventoId, estado: "PENDIENTE" })
      .mockResolvedValueOnce({
        ...asistenteDisponible,
        estado_operativo: "en_mision",
      })
      .mockResolvedValueOnce(undefined);

    const res = await asignarAsistenteSocialEventoRepo(
      eventoId,
      asistenteId,
      usuarioId
    );

    expect(res).toMatchObject({
      ok: false,
      motivo: "ASISTENTE_NO_ELEGIBLE",
    });
  });

  it("debe liberar al asistente solo cuando no conserva casos activos", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({ id: asistenteId }) // usuario bloqueado
      .mockResolvedValueOnce(undefined); // sin casos activos

    await liberarAsistenteSocialSiSinCasosActivosEnTrx(mockTrx, asistenteId);

    expect(mockTrx.updateTable).toHaveBeenCalledWith("usuario");
    expect(mockTrx.set).toHaveBeenCalledWith(
      expect.objectContaining({ estado_operativo: "disponible" })
    );
  });

  it("no debe liberar al asistente si todavía tiene un caso activo", async () => {
    mockTrx.executeTakeFirst
      .mockResolvedValueOnce({ id: asistenteId }) // usuario bloqueado
      .mockResolvedValueOnce({ id: "otro-evento" }); // caso activo

    await liberarAsistenteSocialSiSinCasosActivosEnTrx(mockTrx, asistenteId);

    expect(mockTrx.updateTable).not.toHaveBeenCalled();
  });
});
