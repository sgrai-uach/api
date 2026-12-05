/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";
import {
  CODIGO_CONFLICTO_ELIMINACION_EVENTO_ATP,
  eliminarEventoAtpLogicoRepo,
} from "../evento-atp.repository";

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
  },
}));

interface DependenciasFake {
  incidentes?: any[];
  eventosPrevencion?: any[];
  recuperaciones?: any[];
  eventosAsistenciaSocial?: any[];
  misiones?: any[];
}

interface OpcionesFake {
  evento?: any | null;
  dependencias?: DependenciasFake;
}

const eventoBase = {
  id: "50000000-0000-4000-8000-000000000001",
  codigo: "ATP-2026-0001",
  nombre: "Sistema Frontal Mayo 2026",
};

function crearTransaccionFalsa(opciones: OpcionesFake = {}) {
  const evento = opciones.evento === undefined ? eventoBase : opciones.evento;
  const dependencias = opciones.dependencias ?? {};
  const actualizaciones: Array<{ tabla: string; valores: any }> = [];
  const deletes: string[] = [];

  const filasPorTabla = (tabla: string): any[] => {
    if (tabla.startsWith("evento_atp")) {
      return evento ? [evento] : [];
    }
    if (tabla.startsWith("incidente")) {
      return dependencias.incidentes ?? [];
    }
    if (tabla.startsWith("evento_prevencion")) {
      return dependencias.eventosPrevencion ?? [];
    }
    if (tabla.startsWith("recuperacion")) {
      return dependencias.recuperaciones ?? [];
    }
    if (tabla.startsWith("evento_asistencia_social")) {
      return dependencias.eventosAsistenciaSocial ?? [];
    }
    if (tabla.startsWith("mision")) {
      return dependencias.misiones ?? [];
    }
    return [];
  };

  const trx: any = {
    selectFrom: (tabla: string) => {
      const builder: any = {
        select: () => builder,
        leftJoin: () => builder,
        orderBy: () => builder,
        forUpdate: () => builder,
        forShare: () => builder,
        where: () => builder,
        execute: async () => filasPorTabla(tabla),
        executeTakeFirst: async () => filasPorTabla(tabla)[0],
      };
      return builder;
    },
    updateTable: (tabla: string) => ({
      set: (valores: any) => {
        actualizaciones.push({ tabla, valores });
        const builder: any = {
          where: () => builder,
          returning: () => builder,
          executeTakeFirst: async () => ({
            ...(evento ?? {}),
            ...valores,
          }),
        };
        return builder;
      },
    }),
    deleteFrom: (tabla: string) => {
      deletes.push(tabla);
      return {
        where: () => ({ execute: async () => undefined }),
      };
    },
  };

  return { trx, actualizaciones, deletes };
}

function configurarTransaccion(trx: any) {
  vi.mocked(db.transaction).mockReturnValue({
    execute: async (callback: (t: any) => Promise<unknown>) => callback(trx),
  } as any);
}

describe("evento-atp.repository - Baja lógica y dependencias activas (H63)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rechaza con 404 si el Evento ATP no existe o ya fue eliminado", async () => {
    const { trx, actualizaciones } = crearTransaccionFalsa({ evento: null });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(actualizaciones).toHaveLength(0);
  });

  it("rechaza con 409 y detalle cuando existe un incidente activo vinculado", async () => {
    const incidente = {
      id: "a0000000-0000-4000-8000-000000000001",
      codigo: "INC-2026-0001",
      nombre: "Inundación",
      estado: "EN_ATENCION",
    };
    const { trx, actualizaciones, deletes } = crearTransaccionFalsa({
      dependencias: { incidentes: [incidente] },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toMatchObject({
      name: "ConflictError",
      codigo: CODIGO_CONFLICTO_ELIMINACION_EVENTO_ATP,
      detalles: {
        incidentes: [incidente],
        totales: { incidentes: 1, total: 1 },
      },
      message: expect.stringContaining("INC-2026-0001"),
    });

    expect(actualizaciones).toHaveLength(0);
    expect(deletes).toHaveLength(0);
  });

  it("rechaza con 409 un incidente RESUELTO o NO_ABORDABLE vinculado", async () => {
    const resuelto = {
      id: "a0000000-0000-4000-8000-000000000006",
      codigo: "INC-2026-0006",
      nombre: "Inundación",
      estado: "RESUELTO",
    };
    const noAbordable = {
      id: "a0000000-0000-4000-8000-000000000007",
      codigo: "INC-2026-0007",
      nombre: "Falsa alarma",
      estado: "NO_ABORDABLE",
    };
    const { trx, actualizaciones } = crearTransaccionFalsa({
      dependencias: { incidentes: [resuelto, noAbordable] },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toMatchObject({
      name: "ConflictError",
      detalles: {
        incidentes: [resuelto, noAbordable],
        totales: {
          incidentes: 2,
          eventosAsistenciaSocial: 0,
          total: 2,
        },
      },
    });

    expect(actualizaciones).toHaveLength(0);
  });

  it("rechaza con 409 prevenciones y recuperaciones en cualquier estado", async () => {
    const prevencionCancelada = {
      id: "c0000000-0000-4000-8000-000000000002",
      codigo: "PREV-2026-0002",
      nombre: "Operativo cancelado",
      estado: "CANCELADA",
    };
    const recuperacionCompletada = {
      id: "b0000000-0000-4000-8000-000000000002",
      codigo: "REC-2026-0002",
      nombre: "Recuperación completada",
      estado: "COMPLETADA",
    };
    const { trx, actualizaciones } = crearTransaccionFalsa({
      dependencias: {
        eventosPrevencion: [prevencionCancelada],
        recuperaciones: [recuperacionCompletada],
      },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toMatchObject({
      name: "ConflictError",
      detalles: {
        eventosPrevencion: [prevencionCancelada],
        recuperaciones: [recuperacionCompletada],
      },
    });

    expect(actualizaciones).toHaveLength(0);
  });

  it("rechaza con 409 un evento de asistencia social vinculado", async () => {
    const asistencia = {
      id: "e0000000-0000-4000-8000-000000000001",
      codigo: "AS-2026-0001",
      nombre: "Vivienda afectada",
      estado: "ENTREGADA",
    };
    const { trx, actualizaciones } = crearTransaccionFalsa({
      dependencias: { eventosAsistenciaSocial: [asistencia] },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toMatchObject({
      name: "ConflictError",
      detalles: {
        eventosAsistenciaSocial: [asistencia],
        totales: {
          eventosAsistenciaSocial: 1,
          total: 1,
        },
      },
      message: expect.stringContaining("AS-2026-0001"),
    });

    expect(actualizaciones).toHaveLength(0);
  });

  it("rechaza con 409 cuando existe una recuperación en ejecución o una prevención activa", async () => {
    const recuperacion = {
      id: "b0000000-0000-4000-8000-000000000001",
      codigo: "REC-2026-0001",
      nombre: "Despeje de vías",
      estado: "EN_EJECUCION",
    };
    const prevencion = {
      id: "c0000000-0000-4000-8000-000000000001",
      codigo: "PREV-2026-0001",
      nombre: "Limpieza de sumideros",
      estado: "PLANIFICADA",
    };
    const { trx } = crearTransaccionFalsa({
      dependencias: {
        recuperaciones: [recuperacion],
        eventosPrevencion: [prevencion],
      },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rechaza con 409 cuando existe una misión en curso vinculada por su entidad de origen", async () => {
    const mision = {
      id: "d0000000-0000-4000-8000-000000000001",
      codigo: "MIS-2026-0001",
      nombre: "Atención de emergencia",
      estado: "EN_CURSO",
      tipo_mision: "ATENCION_CUADRILLA",
    };
    const { trx } = crearTransaccionFalsa({
      dependencias: { misiones: [mision] },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toMatchObject({
      name: "ConflictError",
      detalles: {
        misiones: [
          {
            id: mision.id,
            codigo: mision.codigo,
            nombre: mision.nombre,
            estado: mision.estado,
            tipoMision: mision.tipo_mision,
          },
        ],
      },
    });
  });

  it("aplica baja estrictamente lógica con activo=false, eliminado_en y eliminado_por_id", async () => {
    const { trx, actualizaciones, deletes } = crearTransaccionFalsa();
    configurarTransaccion(trx);

    const resultado = await eliminarEventoAtpLogicoRepo(
      eventoBase.id,
      "00000000-0000-4000-8000-000000000001"
    );

    expect(actualizaciones).toHaveLength(1);
    expect(actualizaciones[0].tabla).toBe("evento_atp");
    expect(actualizaciones[0].valores).toMatchObject({
      activo: false,
      eliminado_por_id: "00000000-0000-4000-8000-000000000001",
    });
    expect(actualizaciones[0].valores.eliminado_en).toBeDefined();
    expect(actualizaciones[0].valores.actualizado_en).toBeDefined();
    expect(deletes).toHaveLength(0);
    expect(resultado.codigo).toBe("ATP-2026-0001");
  });
});
