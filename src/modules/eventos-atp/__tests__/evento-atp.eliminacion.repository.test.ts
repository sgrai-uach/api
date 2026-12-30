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

type Filtro = [string, string, any] | ["__sql__", string, any];

const eventoBase = {
  id: "50000000-0000-4000-8000-000000000001",
  codigo: "ATP-2026-0001",
  nombre: "Sistema Frontal Mayo 2026",
  activo: true,
  eliminado_en: null,
};

/**
 * Normaliza el estado de una entidad como lo hace PostgreSQL en el predicado
 * `REPLACE(UPPER(COALESCE(estado, '')), ' ', '_')`.
 */
function normalizarEstado(estado: unknown): string {
  if (typeof estado !== "string") return "";
  return estado.trim().toUpperCase().replace(/ /g, "_");
}

/**
 * Emula en memoria los predicados SQL aplicados por el repositorio para que
 * las pruebas unitarias verifiquen realmente el filtrado de operaciones
 * activas (y no solo el shape del payload).
 */
function aplicarFiltros(filas: any[], filtros: Filtro[]): any[] {
  return filas.filter((fila) => {
    for (const filtro of filtros) {
      const [columna, operador, valor] = filtro;

      if (columna === "__sql__") {
        if (
          typeof valor === "string" &&
          valor.includes("NOT IN ('RESUELTO', 'NO_ABORDABLE')")
        ) {
          const estado = normalizarEstado(fila.estado);
          if (estado === "RESUELTO" || estado === "NO_ABORDABLE") return false;
        }
        continue;
      }

      const clave = columna.includes(".")
        ? (columna.split(".").pop() as string)
        : columna;
      const actual = fila[clave];

      // La fila fake no expone todas las columnas consultadas (por ejemplo
      // `evento_atp_id`): en ese caso el predicado se considera satisfecho.
      if (actual === undefined) continue;

      if (operador === "in" && Array.isArray(valor)) {
        if (!valor.includes(actual)) return false;
        continue;
      }

      if (operador === "=") {
        if (actual === null) return false;
        if (actual !== valor) return false;
        continue;
      }

      if (operador === "is" && valor === null) {
        if (actual !== null) return false;
        continue;
      }
    }

    return true;
  });
}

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
      const filtros: Filtro[] = [];
      const builder: any = {
        select: () => builder,
        leftJoin: () => builder,
        orderBy: () => builder,
        forUpdate: () => builder,
        forShare: () => builder,
        where: (...args: any[]) => {
          if (typeof args[0] === "function") return builder;
          if (args.length === 3) {
            filtros.push([args[0], args[1], args[2]]);
            return builder;
          }
          const fragment = extraerFragmentoSql(args[0]);
          filtros.push(["__sql__", fragment, fragment]);
          return builder;
        },
        execute: async () => aplicarFiltros(filasPorTabla(tabla), filtros),
        executeTakeFirst: async () =>
          aplicarFiltros(filasPorTabla(tabla), filtros)[0],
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

/**
 * Extrae el fragmento SQL de un `sql` template de Kysely para poder emular
 * el predicado en el fake de la transacción.
 */
function extraerFragmentoSql(expresion: any): string {
  if (!expresion) return "";
  try {
    const nodo = expresion.toOperationNode?.();
    if (Array.isArray(nodo?.sqlFragments)) {
      return nodo.sqlFragments.join(" ");
    }
  } catch {
    // Se ignora y se devuelve el fragmento vacío
  }
  return String(expresion.sql ?? "");
}

/**
 * Proyecta la fila fake al formato devuelto por el repositorio.
 */
function mapear(fila: any) {
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre ?? null,
    estado: fila.estado ?? "",
  };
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

  it("rechaza con 404 si el Evento ATP está inactivo (activo = false)", async () => {
    const { trx, actualizaciones } = crearTransaccionFalsa({
      evento: { ...eventoBase, activo: false, eliminado_en: null },
    });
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
        incidentes: [mapear(incidente)],
        totales: { incidentes: 1, total: 1 },
      },
      message: expect.stringContaining("INC-2026-0001"),
    });

    expect(actualizaciones).toHaveLength(0);
    expect(deletes).toHaveLength(0);
  });

  it("permite la baja y conserva el vínculo histórico con incidentes RESUELTO o NO_ABORDABLE (CA-5)", async () => {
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
    const legacy = {
      id: "a0000000-0000-4000-8000-000000000008",
      codigo: "INC-2026-0008",
      nombre: "Caso legado",
      estado: "Resuelto",
    };
    const { trx, actualizaciones, deletes } = crearTransaccionFalsa({
      dependencias: { incidentes: [resuelto, noAbordable, legacy] },
    });
    configurarTransaccion(trx);

    const resultado = await eliminarEventoAtpLogicoRepo(
      eventoBase.id,
      "00000000-0000-4000-8000-000000000001"
    );

    expect(resultado.codigo).toBe("ATP-2026-0001");
    expect(actualizaciones).toHaveLength(1);
    expect(actualizaciones[0].tabla).toBe("evento_atp");
    expect(actualizaciones[0].valores).toMatchObject({ activo: false });
    expect(deletes).toHaveLength(0);
  });

  it("permite la baja cuando las prevenciones y recuperaciones ya están cerradas", async () => {
    const prevencionCancelada = {
      id: "c0000000-0000-4000-8000-000000000002",
      codigo: "PREV-2026-0002",
      nombre: "Operativo cancelado",
      estado: "CANCELADA",
      activo: true,
      eliminado_en: null,
    };
    const recuperacionCompletada = {
      id: "b0000000-0000-4000-8000-000000000002",
      codigo: "REC-2026-0002",
      nombre: "Recuperación completada",
      estado: "COMPLETADA",
      eliminado_en: null,
    };
    const { trx, actualizaciones } = crearTransaccionFalsa({
      dependencias: {
        eventosPrevencion: [prevencionCancelada],
        recuperaciones: [recuperacionCompletada],
      },
    });
    configurarTransaccion(trx);

    await eliminarEventoAtpLogicoRepo(
      eventoBase.id,
      "00000000-0000-4000-8000-000000000001"
    );

    expect(actualizaciones).toHaveLength(1);
    expect(actualizaciones[0].tabla).toBe("evento_atp");
  });

  it("rechaza con 409 una prevención PLANIFICADA y una recuperación EN_EJECUCION", async () => {
    const prevencion = {
      id: "c0000000-0000-4000-8000-000000000001",
      codigo: "PREV-2026-0001",
      nombre: "Limpieza de sumideros",
      estado: "PLANIFICADA",
      activo: true,
      eliminado_en: null,
    };
    const recuperacion = {
      id: "b0000000-0000-4000-8000-000000000001",
      codigo: "REC-2026-0001",
      nombre: "Despeje de vías",
      estado: "EN_EJECUCION",
      eliminado_en: null,
    };
    const { trx, actualizaciones } = crearTransaccionFalsa({
      dependencias: {
        recuperaciones: [recuperacion],
        eventosPrevencion: [prevencion],
      },
    });
    configurarTransaccion(trx);

    await expect(
      eliminarEventoAtpLogicoRepo(eventoBase.id, "usuario-admin")
    ).rejects.toBeInstanceOf(ConflictError);

    expect(actualizaciones).toHaveLength(0);
  });

  it("permite la baja con un evento de asistencia social ya finalizado", async () => {
    const asistencia = {
      id: "e0000000-0000-4000-8000-000000000001",
      codigo: "AS-2026-0001",
      nombre: "Vivienda afectada",
      estado: "FINALIZADO",
      eliminado_en: null,
    };
    const { trx, actualizaciones } = crearTransaccionFalsa({
      dependencias: { eventosAsistenciaSocial: [asistencia] },
    });
    configurarTransaccion(trx);

    await eliminarEventoAtpLogicoRepo(
      eventoBase.id,
      "00000000-0000-4000-8000-000000000001"
    );

    expect(actualizaciones).toHaveLength(1);
  });

  it("rechaza con 409 un evento de asistencia social en estado activo", async () => {
    const asistencia = {
      id: "e0000000-0000-4000-8000-000000000002",
      codigo: "AS-2026-0002",
      nombre: "Vivienda afectada",
      estado: "EN_EVALUACION_FIBE",
      eliminado_en: null,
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
        eventosAsistenciaSocial: [mapear(asistencia)],
        totales: {
          eventosAsistenciaSocial: 1,
          total: 1,
        },
      },
      message: expect.stringContaining("AS-2026-0002"),
    });

    expect(actualizaciones).toHaveLength(0);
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
