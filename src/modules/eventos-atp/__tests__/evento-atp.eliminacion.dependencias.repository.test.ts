/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
} from "kysely";
import { obtenerDependenciasActivasEventoAtp } from "../evento-atp.repository";

/**
 * Verifica los predicados SQL reales de `obtenerDependenciasActivasEventoAtp`.
 *
 * Los mocks de transacción de las pruebas unitarias no capturan el SQL
 * generado por Kysely, por lo que este suite compila las consultas para
 * asegurar que la regla de bloqueo se aplica sobre operaciones activas y no
 * sobre cualquier entidad vinculada (CA-3 / CA-5, H63).
 */
class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}

  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
    return { rows: [] };
  }

  async *streamQuery(): AsyncIterableIterator<never> {
    // No se emiten filas en las pruebas
  }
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
  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (instancia: Kysely<any>) =>
        new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });

  return {
    db,
    consultas: driver.queries,
    sql: () => driver.queries.map((q) => q.sql).join("\n\n"),
  };
}

function parametrosDe(consultas: CompiledQuery[], tabla: string): readonly unknown[] {
  const consulta = consultas.find((q) => q.sql.includes(`"${tabla}"`));
  return consulta?.parameters ?? [];
}

describe("obtenerDependenciasActivasEventoAtp - predicados SQL (H63)", () => {
  it("solo bloquea por operaciones activas y preserva el historial (CA-3 / CA-5)", async () => {
    const { db, consultas, sql } = crearDbDePruebas();

    const dependencias = await obtenerDependenciasActivasEventoAtp(
      db as any,
      "50000000-0000-4000-8000-000000000001"
    );

    const sqlGenerado = sql();

    // Incidentes: se excluyen RESUELTO y NO_ABORDABLE (con normalización).
    expect(sqlGenerado).toContain(
      "REPLACE(UPPER(COALESCE(estado, '')), ' ', '_')"
    );
    expect(sqlGenerado).toContain("NOT IN ('RESUELTO', 'NO_ABORDABLE')");

    // Prevención: activa, no eliminada y en estado operativo vigente.
    expect(parametrosDe(consultas, "evento_prevencion")).toEqual(
      expect.arrayContaining(["PLANIFICADA", "EN_EJECUCION"])
    );

    // Recuperaciones: vigente y en estado operativo vigente.
    expect(parametrosDe(consultas, "recuperacion")).toEqual(
      expect.arrayContaining(["PLANIFICADA", "EN_EJECUCION"])
    );

    // Asistencia social: solo casos abiertos.
    expect(parametrosDe(consultas, "evento_asistencia_social")).toEqual(
      expect.arrayContaining([
        "PENDIENTE",
        "ASIGNADO",
        "EN_EVALUACION_FIBE",
      ])
    );

    // Misiones: solo operativo en curso y orígenes vigentes.
    expect(parametrosDe(consultas, "mision")).toEqual(
      expect.arrayContaining(["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
    );
    expect(
      consultas.find((q) => q.sql.includes('"mision"'))?.sql
    ).toContain('"ep"."eliminado_en" is null');
    expect(
      consultas.find((q) => q.sql.includes('"mision"'))?.sql
    ).toContain('"r"."eliminado_en" is null');

    // Sin entidades devueltas, el detalle estructurado queda en cero.
    expect(dependencias.totales).toEqual({
      incidentes: 0,
      eventosPrevencion: 0,
      recuperaciones: 0,
      eventosAsistenciaSocial: 0,
      misiones: 0,
      total: 0,
    });
  });
});
