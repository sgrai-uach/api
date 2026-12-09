/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  actualizarEventoAtpRepo,
  CODIGO_CONFLICTO_EDICION_EVENTO_ATP,
} from "../evento-atp.repository";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/modules/seguridad/errors";

const usuarioId = "00000000-0000-4000-8000-000000000001";
const eventoId = "50000000-0000-4000-8000-000000000001";
const delegacionNorte = "30000000-0000-4000-8000-000000000001";
const delegacionSur = "30000000-0000-4000-8000-000000000002";

interface Escenario {
  evento?: Record<string, any> | null;
  delegacionesActuales?: string[];
  delegacionesValidas?: string[];
  delegacionesRespuesta?: Array<Record<string, any>>;
}

function crearTransaccionFalsa(escenario: Escenario = {}) {
  const evento = escenario.evento === undefined
    ? {
        id: eventoId,
        codigo: "ATP-2026-0001",
        nombre: "Sistema Frontal Mayo 2026",
        descripcion: "Sistema frontal con precipitaciones intensas.",
        tipo_amenaza: "METEOROLOGICA",
        nivel_alerta: "AMARILLA",
        fecha_inicio: new Date("2026-05-01T10:00:00.000Z"),
        fecha_termino: new Date("2026-05-03T18:00:00.000Z"),
        estado: "ACTIVO",
        creado_por_id: usuarioId,
        actualizado_por_id: null,
        creado_en: new Date("2026-05-01T09:00:00.000Z"),
        actualizado_en: new Date("2026-05-01T09:00:00.000Z"),
      }
    : escenario.evento;

  const insertados: any[] = [];
  const eliminados: any[] = [];
  let valoresActualizacion: Record<string, any> | null = null;

  const builder = (handler: () => Promise<any>) => {
    const chain: any = {
      select: () => chain,
      selectAll: () => chain,
      where: () => chain,
      forUpdate: () => chain,
      forShare: () => chain,
      innerJoin: () => chain,
      orderBy: () => chain,
      execute: handler,
      executeTakeFirst: handler,
    };
    return chain;
  };

  const trx: any = {
    selectFrom: (tabla: string) => {
      if (tabla === "evento_atp") {
        return builder(async () => evento);
      }

      if (tabla === "delegacion") {
        return builder(async () =>
          (escenario.delegacionesValidas ?? [
            delegacionNorte,
            delegacionSur,
          ]).map((id) => ({ id }))
        );
      }

      if (tabla === "evento_atp_delegacion") {
        return builder(async () =>
          (escenario.delegacionesActuales ?? [delegacionNorte]).map((id) => ({
            delegacion_id: id,
          }))
        );
      }

      if (tabla === "evento_atp_delegacion as ed") {
        return builder(async () =>
          escenario.delegacionesRespuesta ?? [
            { id: delegacionNorte, codigo: "DEL_NORTE", nombre: "Delegación Municipal Norte" },
          ]
        );
      }

      return builder(async () => []);
    },
    insertInto: () => {
      const chain: any = {
        values: (valores: any) => {
          insertados.push({ valores });
          return chain;
        },
        execute: async () => undefined,
      };
      return chain;
    },
    deleteFrom: (tabla: string) => {
      const chain: any = {
        where: () => chain,
        execute: async () => {
          eliminados.push({ tabla });
          return undefined;
        },
      };
      return chain;
    },
    updateTable: () => {
      const chain: any = {
        set: (valores: any) => {
          valoresActualizacion = valores;
          return chain;
        },
        where: () => chain,
        returningAll: () => chain,
        executeTakeFirstOrThrow: async () => ({
          ...evento,
          ...(valoresActualizacion ?? {}),
        }),
      };
      return chain;
    },
  };

  return {
    trx,
    insertados,
    eliminados,
    get valoresActualizacion() {
      return valoresActualizacion;
    },
  };
}

let transaccionActual: ReturnType<typeof crearTransaccionFalsa>;

beforeEach(() => {
  transaccionActual = crearTransaccionFalsa();
  vi.spyOn(db, "transaction").mockReturnValue({
    execute: async (callback: (trx: any) => Promise<any>) =>
      callback(transaccionActual.trx),
  } as any);
});

describe("actualizarEventoAtpRepo (H64)", () => {
  it("lanza NotFoundError si el evento no existe", async () => {
    transaccionActual = crearTransaccionFalsa({ evento: null });
    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (callback: (trx: any) => Promise<any>) =>
        callback(transaccionActual.trx),
    } as any);

    await expect(
      actualizarEventoAtpRepo(eventoId, { nombre: "Nuevo nombre" }, usuarioId)
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rechaza editar un evento finalizado con 409", async () => {
    transaccionActual = crearTransaccionFalsa({
      evento: {
        id: eventoId,
        codigo: "ATP-2026-0001",
        nombre: "Cerrado",
        descripcion: "Evento ya cerrado",
        tipo_amenaza: "METEOROLOGICA",
        nivel_alerta: "AMARILLA",
        fecha_inicio: new Date("2026-05-01T10:00:00.000Z"),
        fecha_termino: new Date("2026-05-03T18:00:00.000Z"),
        estado: "FINALIZADO",
        creado_por_id: usuarioId,
        creado_en: new Date("2026-05-01T09:00:00.000Z"),
        actualizado_en: new Date("2026-05-01T09:00:00.000Z"),
      },
    });
    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (callback: (trx: any) => Promise<any>) =>
        callback(transaccionActual.trx),
    } as any);

    await expect(
      actualizarEventoAtpRepo(eventoId, { nombre: "Intento" }, usuarioId)
    ).rejects.toMatchObject({
      constructor: ConflictError,
      codigo: CODIGO_CONFLICTO_EDICION_EVENTO_ATP,
    });
  });

  it("exige fecha real al finalizar", async () => {
    await expect(
      actualizarEventoAtpRepo(
        eventoId,
        { estado: "FINALIZADO" },
        usuarioId
      )
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rechaza un término anterior al inicio al fusionar fechas", async () => {
    await expect(
      actualizarEventoAtpRepo(
        eventoId,
        { fechaInicio: new Date("2026-05-06T10:00:00.000Z") },
        usuarioId
      )
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("actualiza datos, sincroniza delegaciones y registra auditoría", async () => {
    await actualizarEventoAtpRepo(
      eventoId,
      {
        nombre: "Evento actualizado",
        nivelAlerta: "ROJA",
        fechaTermino: new Date("2026-05-04T18:00:00.000Z"),
        delegacionIds: [delegacionSur],
      },
      usuarioId
    );

    expect(transaccionActual.valoresActualizacion).toMatchObject({
      nombre: "Evento actualizado",
      nivel_alerta: "ROJA",
      fecha_termino: new Date("2026-05-04T18:00:00.000Z"),
      actualizado_por_id: usuarioId,
    });
    expect(transaccionActual.valoresActualizacion?.actualizado_en).toBeDefined();
    expect(transaccionActual.insertados).toHaveLength(1);
    expect(transaccionActual.eliminados).toHaveLength(1);
  });

  it("rechaza delegaciones inexistentes sin actualizar el evento", async () => {
    transaccionActual = crearTransaccionFalsa({
      delegacionesValidas: [delegacionNorte],
    });
    vi.spyOn(db, "transaction").mockReturnValue({
      execute: async (callback: (trx: any) => Promise<any>) =>
        callback(transaccionActual.trx),
    } as any);

    await expect(
      actualizarEventoAtpRepo(
        eventoId,
        { delegacionIds: [delegacionSur] },
        usuarioId
      )
    ).rejects.toBeInstanceOf(BadRequestError);

    expect(transaccionActual.valoresActualizacion).toBeNull();
  });
});
