/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  createQueryId,
  type CompiledQuery,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
} from "kysely";
import type { Database } from "@/lib/db/types";
import { db } from "@/lib/db";
import {
  listarIncidentesPaginadosRepo,
  sanearPatronBusqueda,
} from "../incidente-kanban.repository";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    if (compiledQuery.sql.includes("count(incidente.id)::int")) {
      return { rows: [{ total: 3 }] };
    }
    return { rows: [] };
  }

  async *streamQuery(): AsyncIterableIterator<never> {}
}

class CapturingDriver implements Driver {
  public queries: CompiledQuery[] = [];

  async init(): Promise<void> {}
  async acquireConnection(): Promise<DatabaseConnection> {
    return new CapturingConnection(this.queries);
  }
  async beginTransaction(): Promise<void> {}
  async commitTransaction(): Promise<void> {}
  async rollbackTransaction(): Promise<void> {}
  async releaseConnection(): Promise<void> {}
  async destroy(): Promise<void> {}
  async releaseSavepoint(): Promise<void> {}
  async rollbackToSavepoint(): Promise<void> {}
  async savepoint(): Promise<void> {}
}

function crearDbDePruebas() {
  const driver = new CapturingDriver();
  const db = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (instancia: Kysely<any>) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return { db, queries: driver.queries };
}

describe("incidente-kanban.repository (BUG-H51-API-02, 05 y 06)", () => {
  it("BUG-H51-API-02: fechaDesde, fecha y soloHoy usan ::timestamp AT TIME ZONE 'America/Santiago'", async () => {
    const { db, queries } = crearDbDePruebas();
    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        fechaDesde: "2026-11-11",
        fechaHasta: "2026-11-11",
      },
      db
    );

    const queryRango = queries[1];
    expect(queryRango.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(queryRango.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");

    queries.length = 0;
    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        fecha: "2026-11-11",
      },
      db
    );

    const queryFecha = queries[1];
    expect(queryFecha.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(queryFecha.sql).not.toContain("::date AT TIME ZONE 'America/Santiago'");

    queries.length = 0;
    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        soloHoy: true,
      },
      db
    );

    const queryHoy = queries[1];
    expect(queryHoy.sql).toContain(
      "(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date::timestamp AT TIME ZONE 'America/Santiago'"
    );
    expect(queryHoy.sql).not.toContain("CURRENT_DATE AT TIME ZONE");
  });

  it("BUG-H51-API-05: busqueda incluye incidente.folio e incidente.tipo_afectacion en ILIKE", async () => {
    const { db, queries } = crearDbDePruebas();
    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        busqueda: "FOL-H41-0001",
      },
      db
    );

    const selectQuery = queries[1];
    expect(selectQuery.sql).toContain('"incidente"."folio" ilike');
    expect(selectQuery.sql).toContain('"incidente"."tipo_afectacion" ilike');
    expect(selectQuery.parameters).toContain("%FOL-H41-0001%");
  });

  it("BUG-H51-API-06: filtro estado compara directamente incidente.estado sin upper() para aprovechar índice 094", async () => {
    const { db, queries } = crearDbDePruebas();
    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        estado: "EN_ATENCION",
      },
      db
    );

    const selectQuery = queries[1];
    expect(selectQuery.sql).toContain('"incidente"."estado" = $1');
    expect(selectQuery.sql).not.toContain("upper(incidente.estado) = $");
    expect(selectQuery.parameters).toContain("EN_ATENCION");
  });
});

describe("Repositorio listarIncidentesPaginadosRepo (H47 y regresión Kanban)", () => {
  describe("sanearPatronBusqueda", () => {
    it("debe escapar comodines %, _ y barra invertida para búsquedas literales", () => {
      expect(sanearPatronBusqueda("  100% Picarte_Sur\\A  ")).toBe("%100\\% Picarte\\_Sur\\\\A%");
      expect(sanearPatronBusqueda("INC-1234")).toBe("%INC-1234%");
    });
  });

  it("debe aplicar filtros combinados (cuadranteId, estado, prioridad, tipoAfectacion, busqueda saneada) y paginación", async () => {
    const { db, queries } = crearDbDePruebas();

    const resultado = await listarIncidentesPaginadosRepo(
      {
        page: 2,
        limit: 15,
        vista: "supervision",
        cuadranteId: "30000000-0000-4000-8000-000000000001",
        estado: "EN_ATENCION",
        prioridad: "ALTA",
        tipoAfectacion: "Inundación",
        busqueda: "50%_Picarte",
      },
      db
    );

    expect(resultado.total).toBe(3);
    expect(queries).toHaveLength(2); // count + filas

    const consultaFilas = queries[1];
    expect(consultaFilas.sql).toContain('"incidente"."cuadrante_id"');
    expect(consultaFilas.sql).toContain('"incidente"."prioridad"');
    expect(consultaFilas.sql).toContain('"incidente"."tipo_afectacion"');
    expect(consultaFilas.sql).toContain('"incidente"."folio" ilike');
    expect(consultaFilas.sql).toContain('"incidente"."codigo" ilike');
    expect(consultaFilas.sql).toContain("ilike");
    expect(consultaFilas.sql).toContain("limit");
    expect(consultaFilas.sql).toContain("offset");

    // Parámetros saneados y paginación: limit=15, offset=(2-1)*15=15
    expect(consultaFilas.parameters).toContain("%50\\%\\_Picarte%");
    expect(consultaFilas.parameters).toContain("30000000-0000-4000-8000-000000000001");
    expect(consultaFilas.parameters).toContain("ALTA");
    expect(consultaFilas.parameters).toContain(15);
  });

  it("en vista=supervision sin fechas debe incluir activos siempre, limitar cerrados a 30 días y ordenar EN_ATENCION -> VERIFICANDO -> REPORTADO -> cerrados", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        vista: "supervision",
      },
      db
    );

    const consultaFilas = queries[1];
    // Ventana por defecto de 30 días en hora oficial America/Santiago solo para cerrados (activos siempre incluidos)
    expect(consultaFilas.sql).toContain("upper(incidente.estado) NOT IN ('RESUELTO', 'NO_ABORDABLE')");
    expect(consultaFilas.sql).toContain("CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago'");
    expect(consultaFilas.sql).toContain("INTERVAL '30 days'");

    // Orden por actividad y desempate determinista
    expect(consultaFilas.sql).toContain("WHEN 'EN_ATENCION' THEN 1");
    expect(consultaFilas.sql).toContain("WHEN 'VERIFICANDO' THEN 2");
    expect(consultaFilas.sql).toContain("WHEN 'REPORTADO' THEN 3");
    expect(consultaFilas.sql).toContain('"incidente"."creado_en" desc');
    expect(consultaFilas.sql).toContain('"incidente"."id" desc');

    // Proyección optimizada: no ejecuta subconsultas exclusivas de tarjetas Kanban
    expect(consultaFilas.sql).not.toContain("faenas_cuadrilla_completadas");
    expect(consultaFilas.sql).not.toContain("notificaciones_mision");
  });

  it("en vista=supervision con fechaDesde/fechaHasta debe prevalecer el rango explícito sobre la ventana de 30 días", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        vista: "supervision",
        fechaDesde: "2026-01-01",
        fechaHasta: "2026-03-31",
      },
      db
    );

    const consultaFilas = queries[1];
    expect(consultaFilas.sql).not.toContain("INTERVAL '30 days'");
    expect(consultaFilas.parameters).toContain("2026-01-01");
    expect(consultaFilas.parameters).toContain("2026-03-31");
  });

  it("sin vista (o vista=kanban) debe preservar intacto el comportamiento operativo del tablero Kanban", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
      },
      db
    );

    const consultaFilas = queries[1];
    expect(consultaFilas.sql).not.toContain("INTERVAL '30 days'");
    expect(consultaFilas.sql).toContain("faenas_cuadrilla_completadas");
    expect(consultaFilas.sql).toContain("tipo_mision = 'VERIFICACION'");
    expect(consultaFilas.sql).not.toContain("WHEN 'CRITICA' THEN 4");
  });

  it("en vista Kanban ordenarPor=prioridad aplica el rango de amenaza antes de los desempates operativos", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        vista: "kanban",
        estado: "EN_ATENCION",
        ordenarPor: "prioridad",
        orden: "desc",
      },
      db
    );

    const consultaFilas = queries[1];
    expect(consultaFilas.sql).toContain("CASE upper(incidente.prioridad)");
    expect(consultaFilas.sql).toContain("WHEN 'CRITICA' THEN 4");
    expect(consultaFilas.sql).toContain("WHEN 'ALTA' THEN 3");
    expect(consultaFilas.sql).toContain("WHEN 'MEDIA' THEN 2");
    expect(consultaFilas.sql).toContain("WHEN 'BAJA' THEN 1");

    const posicionPrioridad = consultaFilas.sql.indexOf("CASE upper(incidente.prioridad)");
    const posicionVerificado = consultaFilas.sql.indexOf("m.tipo_mision = 'VERIFICACION'");
    const posicionCreacion = consultaFilas.sql.indexOf('"incidente"."creado_en" desc');

    expect(posicionPrioridad).toBeGreaterThanOrEqual(0);
    expect(posicionVerificado).toBeGreaterThan(posicionPrioridad);
    expect(posicionCreacion).toBeGreaterThan(posicionVerificado);
    expect(consultaFilas.sql).toContain('"incidente"."id" desc');
    expect(consultaFilas.parameters).toContain("EN_ATENCION");
  });

  it("en vista Kanban ordenarPor=prioridad respeta dirección ascendente cuando se solicita", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        ordenarPor: "prioridad",
        orden: "asc",
      },
      db
    );

    const consultaFilas = queries[1];
    const posicionCaso = consultaFilas.sql.indexOf("CASE upper(incidente.prioridad)");
    const fragmento = consultaFilas.sql.slice(posicionCaso, posicionCaso + 220);
    expect(fragmento).toContain("asc");
  });

  it("en vista=kanban ordena primariamente por prioridad (CRITICA -> ALTA -> MEDIA -> BAJA) y aplica rango fechaDesde/fechaHasta", async () => {
    const { db, queries } = crearDbDePruebas();

    await listarIncidentesPaginadosRepo(
      {
        page: 1,
        limit: 20,
        vista: "kanban",
        estado: "REPORTADO",
        ordenarPor: "prioridad",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-15",
      },
      db
    );

    const consultaFilas = queries[1];
    const idxOrderBy = consultaFilas.sql.toLowerCase().lastIndexOf("order by");
    const clausulaOrderBy = consultaFilas.sql.slice(idxOrderBy);

    expect(clausulaOrderBy).toContain("CASE upper(incidente.prioridad)");
    expect(clausulaOrderBy).toContain("WHEN 'CRITICA' THEN 4");
    expect(clausulaOrderBy).toContain("WHEN 'ALTA' THEN 3");
    expect(clausulaOrderBy).toContain("WHEN 'MEDIA' THEN 2");
    expect(clausulaOrderBy).toContain("WHEN 'BAJA' THEN 1");
    expect(clausulaOrderBy).toContain("desc");

    const idxPrioridad = clausulaOrderBy.indexOf("CASE upper(incidente.prioridad)");
    const idxCreadoEn = clausulaOrderBy.indexOf('"incidente"."creado_en" desc');
    const idxId = clausulaOrderBy.indexOf('"incidente"."id" desc');
    expect(idxPrioridad).toBeGreaterThan(-1);
    expect(idxCreadoEn).toBeGreaterThan(idxPrioridad);
    expect(idxId).toBeGreaterThan(idxCreadoEn);

    expect(consultaFilas.sql).toContain("::timestamp AT TIME ZONE 'America/Santiago'");
    expect(consultaFilas.parameters).toContain("2026-10-01");
    expect(consultaFilas.parameters).toContain("2026-10-15");
  });
});

describe("incidente-kanban.repository (trazabilidad activa)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("restringe las subconsultas de trazabilidad a misiones activas excluyendo RECHAZADA y CANCELADA", async () => {
    const compilador = new PostgresQueryCompiler();
    const columnasSeleccionadas: unknown[] = [];

    const crearBuilder = (esConteo = false) => {
      const builder: Record<string, unknown> = {
        leftJoin: vi.fn(() => builder),
        where: vi.fn(() => builder),
        orderBy: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        offset: vi.fn(() => builder),
        clone: vi.fn(() => crearBuilder(esConteo)),
        select: vi.fn((cols: unknown) => {
          if (Array.isArray(cols)) {
            columnasSeleccionadas.push(...cols);
          } else {
            return crearBuilder(true);
          }
          return builder;
        }),
        executeTakeFirst: vi.fn().mockResolvedValue({ total: 0 }),
        execute: vi.fn().mockResolvedValue([]),
      };
      return builder;
    };

    vi.spyOn(db, "selectFrom").mockImplementation(() => crearBuilder(false) as never);

    await listarIncidentesPaginadosRepo({ page: 1, limit: 20 });

    const sqlPorAlias = new Map<string, string>();
    for (const col of columnasSeleccionadas) {
      if (col && typeof col === "object" && "toOperationNode" in col) {
        const node = (col as { toOperationNode: () => { alias?: { name?: string }; node?: unknown } }).toOperationNode();
        const alias = node?.alias?.name;
        if (alias && alias.startsWith("trazabilidad_")) {
          const compiled = compilador.compileQuery(
            {
              kind: "SelectQueryNode",
              selections: [{ kind: "SelectionNode", selection: node as never }],
            },
            createQueryId()
          );
          sqlPorAlias.set(alias, compiled.sql);
        }
      }
    }

    expect(sqlPorAlias.has("trazabilidad_notificacion")).toBe(true);
    expect(sqlPorAlias.has("trazabilidad_mision_id")).toBe(true);
    expect(sqlPorAlias.has("trazabilidad_tipo_unidad")).toBe(true);

    for (const alias of [
      "trazabilidad_notificacion",
      "trazabilidad_mision_id",
      "trazabilidad_tipo_unidad",
    ]) {
      const querySql = sqlPorAlias.get(alias) ?? "";
      expect(querySql).toContain("m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')");
    }
  });
});
