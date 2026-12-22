/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  contarEntidadesEventoAtp,
  contarVinculosPorEventoAtp,
  esViolacionCodigoEventoAtpUnico,
  generarSiguienteCodigoEventoAtp,
  insertarEventoAtpConCuadrantes,
  listarEventosAtpPaginadosRepo,
} from "../evento-atp.repository";
import { BadRequestError, ConflictError } from "@/modules/seguridad/errors";

/**
 * Controla el valor devuelto por la consulta de correlativo (MAX numérico).
 */
let maximoSecuenciaActual = 0;

/**
 * Registro de las sentencias SQL ejecutadas (advisory locks y correlativo).
 */
const sqlEjecutado: string[] = [];

vi.mock("kysely", async (importOriginal) => {
  const original = await importOriginal<typeof import("kysely")>();

  const sqlMock = (strings: TemplateStringsArray) => {
    const builder = {
      execute: async () => {
        const texto = strings.join(" ");
        sqlEjecutado.push(texto);

        if (texto.includes("MAX(SUBSTRING")) {
          return { rows: [{ maximo: String(maximoSecuenciaActual) }] };
        }

        return { rows: [] };
      },
      as: () => builder,
    };

    return builder;
  };

  return { ...original, sql: sqlMock };
});

vi.mock("@/lib/db", () => ({
  db: {
    transaction: vi.fn(),
    selectFrom: vi.fn(),
  },
}));

interface CuadranteFake {
  id: string;
  activo: boolean;
}

interface OpcionesTransaccion {
  cuadrantes?: CuadranteFake[];
  codigosExistentes?: string[];
  maximoSecuencia?: number;
  fallarEnPuente?: boolean;
  errorEnInsert?: unknown;
  cuadrantesRespuesta?: any[];
}

function crearTransaccionFalsa(opciones: OpcionesTransaccion = {}) {
  const inserciones: { tabla: string; valores: any }[] = [];
  const consultas: { tabla: string; filtros: any[][] }[] = [];
  const codigosExistentes = new Set(opciones.codigosExistentes ?? []);

  const trx: any = {
    selectFrom: (tabla: string) => {
      const estado: { tabla: string; filtros: any[][] } = { tabla, filtros: [] };

      const builder: any = {
        select: () => builder,
        innerJoin: () => builder,
        orderBy: () => builder,
        limit: () => builder,
        where: (columna: string, operador: string, valor: any) => {
          estado.filtros.push([columna, operador, valor]);
          return builder;
        },
        execute: async () => {
          consultas.push(estado);

          if (tabla === "cuadrante") {
            const filtroId = estado.filtros.find((f) => f[0] === "id");
            const filtroActivo = estado.filtros.find((f) => f[0] === "activo");

            let resultado = opciones.cuadrantes ?? [];

            if (filtroId) {
              resultado = resultado.filter((d) =>
                (filtroId[2] as string[]).includes(d.id)
              );
            }

            if (filtroActivo) {
              resultado = resultado.filter((d) => d.activo === filtroActivo[2]);
            }

            return resultado.map((d) => ({ id: d.id }));
          }

          if (tabla === "evento_atp") {
            const filtroCodigo = estado.filtros.find((f) => f[0] === "codigo");
            if (filtroCodigo && codigosExistentes.has(filtroCodigo[2])) {
              return [{ id: "50000000-0000-4000-8000-000000000099" }];
            }
            return [];
          }

          return opciones.cuadrantesRespuesta ?? [];
        },
        executeTakeFirst: async () => {
          const filas = await builder.execute();
          return filas[0] ?? undefined;
        },
      };

      return builder;
    },
    insertInto: (tabla: string) => ({
      values: (valores: any) => {
        if (tabla === "evento_atp") {
          return {
            returningAll: () => ({
              executeTakeFirstOrThrow: async () => {
                if (opciones.errorEnInsert) {
                  throw opciones.errorEnInsert;
                }
                inserciones.push({ tabla, valores });
                return {
                  id: "50000000-0000-4000-8000-000000000001",
                  ...valores,
                  creado_en: new Date("2026-05-01T09:55:00.000Z"),
                  actualizado_en: new Date("2026-05-01T09:55:00.000Z"),
                };
              },
            }),
          };
        }

        return {
          execute: async () => {
            if (opciones.fallarEnPuente) {
              throw new Error("Fallo simulado en evento_atp_cuadrante");
            }
            inserciones.push({ tabla, valores });
          },
        };
      },
    }),
  };

  return { trx, inserciones, consultas, codigosExistentes };
}

function configurarTransaccion(trx: any) {
  vi.mocked(db.transaction).mockReturnValue({
    execute: async (callback: (t: any) => Promise<unknown>) => callback(trx),
  } as any);
}

const cuadrante = {
  id: "30000000-0000-4000-8000-000000000001",
  codigo: "CUA_NORTE",
  nombre: "Cuadrante Norte",
};

const datosBase = {
  codigo: "ATP-2026-0001",
  nombre: "Sistema Frontal Mayo 2026",
  descripcion:
    "Sistema frontal con precipitaciones intensas y vientos moderados a fuertes durante 48 horas.",
  tipoAmenaza: "METEOROLOGICA" as const,
  nivelAlerta: "AMARILLA" as const,
  fechaInicio: new Date("2026-05-01T10:00:00.000Z"),
  fechaTermino: new Date("2026-05-03T18:00:00.000Z"),
  cuadranteIds: ["30000000-0000-4000-8000-000000000001"],
  creadoPorId: "00000000-0000-4000-8000-000000000001",
};

describe("evento-atp.repository - Transacción atómica (H61)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sqlEjecutado.length = 0;
    maximoSecuenciaActual = 0;
  });

  it("debe insertar evento_atp y evento_atp_cuadrante dentro de la misma transacción", async () => {
    const { trx, inserciones } = crearTransaccionFalsa({
      cuadrantes: [{ id: cuadrante.id, activo: true }],
      cuadrantesRespuesta: [cuadrante],
    });
    configurarTransaccion(trx);

    const resultado = await insertarEventoAtpConCuadrantes(datosBase);

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(inserciones.map((i) => i.tabla)).toEqual([
      "evento_atp",
      "evento_atp_cuadrante",
    ]);
    expect(inserciones[1].valores).toEqual([
      {
        evento_atp_id: "50000000-0000-4000-8000-000000000001",
        cuadrante_id: "30000000-0000-4000-8000-000000000001",
      },
    ]);
    expect(resultado.evento.codigo).toBe("ATP-2026-0001");
    expect(resultado.cuadrantes).toEqual([cuadrante]);
  });

  it("no debe insertar en la tabla puente cuando el alcance es comunal", async () => {
    const { trx, inserciones } = crearTransaccionFalsa({ cuadrantes: [] });
    configurarTransaccion(trx);

    const resultado = await insertarEventoAtpConCuadrantes({
      ...datosBase,
      cuadranteIds: [],
    });

    expect(inserciones.map((i) => i.tabla)).toEqual(["evento_atp"]);
    expect(resultado.cuadrantes).toEqual([]);
  });

  it("debe propagar el error y revertir la transacción si falla la tabla puente", async () => {
    const { trx } = crearTransaccionFalsa({
      fallarEnPuente: true,
      cuadrantes: [{ id: cuadrante.id, activo: true }],
    });
    configurarTransaccion(trx);

    await expect(
      insertarEventoAtpConCuadrantes(datosBase)
    ).rejects.toThrow("Fallo simulado en evento_atp_cuadrante");
  });

  it("debe insertar el estado ACTIVO por defecto", async () => {
    const { trx, inserciones } = crearTransaccionFalsa({
      cuadrantes: [{ id: cuadrante.id, activo: true }],
    });
    configurarTransaccion(trx);

    await insertarEventoAtpConCuadrantes(datosBase);

    expect(inserciones[0].valores).toEqual(
      expect.objectContaining({ estado: "ACTIVO" })
    );
  });

  it("debe validar las cuadrantes dentro de la transacción filtrando las inactivas", async () => {
    const { trx, inserciones, consultas } = crearTransaccionFalsa({
      cuadrantes: [{ id: cuadrante.id, activo: false }],
    });
    configurarTransaccion(trx);

    await expect(
      insertarEventoAtpConCuadrantes(datosBase)
    ).rejects.toThrow(BadRequestError);

    const consultaCuadrante = consultas.find((c) => c.tabla === "cuadrante");
    expect(consultaCuadrante?.filtros).toContainEqual([
      "activo",
      "=",
      true,
    ]);
    expect(inserciones).toHaveLength(0);
  });

  it("debe rechazar con ConflictError un código manual ya existente", async () => {
    const { trx, inserciones } = crearTransaccionFalsa({
      codigosExistentes: ["ATP-2026-0001"],
      cuadrantes: [{ id: cuadrante.id, activo: true }],
    });
    configurarTransaccion(trx);

    await expect(
      insertarEventoAtpConCuadrantes(datosBase)
    ).rejects.toThrow(ConflictError);

    expect(inserciones).toHaveLength(0);
    expect(
      sqlEjecutado.filter((sql) => sql.includes("pg_advisory_xact_lock"))
    ).toHaveLength(2);
  });

  it("no toma el lock anual para códigos manuales alfanuméricos no correlativos", async () => {
    const { trx } = crearTransaccionFalsa({
      cuadrantes: [{ id: cuadrante.id, activo: true }],
    });
    configurarTransaccion(trx);

    await insertarEventoAtpConCuadrantes({
      ...datosBase,
      codigo: "ATP-2026-MAYO",
    });

    expect(
      sqlEjecutado.filter((sql) => sql.includes("pg_advisory_xact_lock"))
    ).toHaveLength(1);
  });

  it("debe convertir la violación 23505 del código en ConflictError", async () => {
    const { trx } = crearTransaccionFalsa({
      errorEnInsert: {
        code: "23505",
        constraint: "evento_atp_codigo_key",
      },
      cuadrantes: [{ id: cuadrante.id, activo: true }],
    });
    configurarTransaccion(trx);

    await expect(
      insertarEventoAtpConCuadrantes(datosBase)
    ).rejects.toThrow(ConflictError);
  });

  it("debe propagar los errores que no son violaciones de unicidad del código", async () => {
    const { trx } = crearTransaccionFalsa({
      errorEnInsert: { code: "23503", constraint: "evento_atp_creado_por_id_fkey" },
      cuadrantes: [{ id: cuadrante.id, activo: true }],
    });
    configurarTransaccion(trx);

    await expect(
      insertarEventoAtpConCuadrantes(datosBase)
    ).rejects.toThrow();
  });

  it("debe generar el correlativo numérico ignorando sufijos no numéricos", async () => {
    const { trx } = crearTransaccionFalsa();
    maximoSecuenciaActual = 1;

    const codigo = await generarSiguienteCodigoEventoAtp(trx, 2026);

    expect(codigo).toBe("ATP-2026-0002");
    expect(
      sqlEjecutado.some((sql) => sql.includes("MAX(SUBSTRING"))
    ).toBe(true);
    expect(
      sqlEjecutado.some((sql) => sql.includes("codigo ~"))
    ).toBe(true);
  });

  it("debe avanzar el correlativo si el candidato calculado ya existe", async () => {
    const { trx } = crearTransaccionFalsa({
      codigosExistentes: ["ATP-2026-0002"],
    });
    maximoSecuenciaActual = 1;

    const codigo = await generarSiguienteCodigoEventoAtp(trx, 2026);

    expect(codigo).toBe("ATP-2026-0003");
  });

  it("debe detectar correctamente la violación de unicidad del código", () => {
    expect(
      esViolacionCodigoEventoAtpUnico({
        code: "23505",
        constraint: "evento_atp_codigo_key",
      })
    ).toBe(true);
    expect(
      esViolacionCodigoEventoAtpUnico({
        code: "23505",
        constraint: "otra_constraint",
      })
    ).toBe(false);
    expect(esViolacionCodigoEventoAtpUnico(new Error("fallo"))).toBe(false);
  });
});

describe("evento-atp.repository - Conteo agrupado de vínculos (H60)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("agrupa los conteos por Evento ATP sin consultar por cada fila", async () => {
    const respuestas = [
      [{ evento_atp_id: "atp-a", total: 2 }],
      [
        { evento_atp_id: "atp-a", total: 1 },
        { evento_atp_id: "atp-b", total: 4 },
      ],
      [],
      [{ evento_atp_id: "atp-a", total: 1 }],
    ];
    let indice = 0;

    const registrosWhere: Array<Array<unknown[]>> = [[], [], [], []];

    vi.mocked(db.selectFrom).mockImplementation((() => {
      const idxActual = indice++;
      const filas = respuestas[idxActual] ?? [];
      const cadena = {
        select: () => cadena,
        where: (...args: unknown[]) => {
          registrosWhere[idxActual]?.push(args);
          return cadena;
        },
        groupBy: () => cadena,
        execute: async () => filas,
      };
      return cadena;
    }) as any);

    const conteos = await contarVinculosPorEventoAtp(["atp-a", "atp-b"]);

    expect(db.selectFrom).toHaveBeenCalledTimes(4);
    expect(conteos.get("atp-a")).toBe(4);
    expect(conteos.get("atp-b")).toBe(4);
    expect(registrosWhere[1]).toContainEqual(["activo", "=", true]);
    expect(registrosWhere[1]).toContainEqual(["eliminado_en", "is", null]);
    expect(registrosWhere[2]).toContainEqual(["eliminado_en", "is", null]);
    expect(registrosWhere[3]).toContainEqual(["eliminado_en", "is", null]);
  });

  it("retorna un mapa vacío sin consultar si no hay eventos", async () => {
    const conteos = await contarVinculosPorEventoAtp([]);

    expect(conteos.size).toBe(0);
    expect(db.selectFrom).not.toHaveBeenCalled();
  });
});

describe("evento-atp.repository - Filtros y resumen H62", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("aplica estado, amenaza y rango de vigencia al listado", async () => {
    const filtrosCapturados: unknown[][] = [];
    let indice = 0;

    vi.mocked(db.selectFrom).mockImplementation((() => {
      const idx = indice++;
      const cadena: any = {
        select: () => cadena,
        selectAll: () => cadena,
        innerJoin: () => cadena,
        groupBy: () => cadena,
        orderBy: () => cadena,
        limit: () => cadena,
        offset: () => cadena,
        where: (...args: unknown[]) => {
          filtrosCapturados.push(args);
          return cadena;
        },
        executeTakeFirst: async () => (idx === 0 ? { total: 1 } : undefined),
        execute: async () =>
          idx === 1
            ? [
                {
                  id: "atp-a",
                  codigo: "ATP-2026-0001",
                  fecha_inicio: new Date("2026-05-02T10:00:00.000Z"),
                },
              ]
            : [],
      };
      return cadena;
    }) as any);

    const resultado = await listarEventosAtpPaginadosRepo(
      {
        estado: "ACTIVO",
        tipoAmenaza: "METEOROLOGICA",
        fechaDesde: "2026-05-01",
        fechaHasta: "2026-05-31",
        busqueda: "frontal",
      },
      { page: 1, limit: 10 }
    );

    expect(resultado.total).toBe(1);
    expect(resultado.eventos).toHaveLength(1);
    expect(filtrosCapturados).toContainEqual([
      "evento_atp.activo",
      "=",
      true,
    ]);
    expect(filtrosCapturados).toContainEqual([
      "evento_atp.eliminado_en",
      "is",
      null,
    ]);
    expect(filtrosCapturados).toContainEqual([
      "evento_atp.estado",
      "=",
      "ACTIVO",
    ]);
    expect(filtrosCapturados).toContainEqual([
      "evento_atp.tipo_amenaza",
      "=",
      "METEOROLOGICA",
    ]);
    expect(filtrosCapturados).toContainEqual([
      "evento_atp.fecha_termino",
      ">=",
      new Date("2026-05-01T00:00:00.000Z"),
    ]);
    expect(filtrosCapturados).toContainEqual([
      "evento_atp.fecha_inicio",
      "<=",
      new Date("2026-05-31T23:59:59.999Z"),
    ]);
  });

  it("omite el filtro de estado cuando recibe TODOS", async () => {
    const filtrosCapturados: unknown[][] = [];
    let indice = 0;

    vi.mocked(db.selectFrom).mockImplementation((() => {
      const idx = indice++;
      const cadena: any = {
        select: () => cadena,
        selectAll: () => cadena,
        innerJoin: () => cadena,
        groupBy: () => cadena,
        orderBy: () => cadena,
        limit: () => cadena,
        offset: () => cadena,
        where: (...args: unknown[]) => {
          filtrosCapturados.push(args);
          return cadena;
        },
        executeTakeFirst: async () => (idx === 0 ? { total: 0 } : undefined),
        execute: async () => [],
      };
      return cadena;
    }) as any);

    await listarEventosAtpPaginadosRepo(
      { estado: "TODOS" },
      { page: 1, limit: 10 }
    );

    expect(
      filtrosCapturados.some(
        (filtro) => filtro[0] === "evento_atp.estado"
      )
    ).toBe(false);
  });

  it("calcula los contadores desglosados con cuatro consultas fijas", async () => {
    const resultados = [
      { total: 2 },
      { total: 1 },
      { total: 0 },
      { total: 3 },
    ];
    let indice = 0;

    vi.mocked(db.selectFrom).mockImplementation((() => {
      const fila = resultados[indice++];
      const cadena: any = {
        select: () => cadena,
        where: () => cadena,
        executeTakeFirst: async () => fila,
      };
      return cadena;
    }) as any);

    const contadores = await contarEntidadesEventoAtp("atp-a");

    expect(db.selectFrom).toHaveBeenCalledTimes(4);
    expect(contadores).toEqual({
      incidentes: 2,
      eventosPrevencion: 1,
      recuperaciones: 0,
      eventosAsistenciaSocial: 3,
      total: 6,
    });
  });
});
