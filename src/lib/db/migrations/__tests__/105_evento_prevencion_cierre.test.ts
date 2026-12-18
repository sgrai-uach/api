import { describe, it, expect } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
} from "kysely";
import { up, down } from "../105_evento_prevencion_cierre";

function crearDbDePruebas() {
  const queries: CompiledQuery[] = [];
  class TestDriver extends DummyDriver {
    override async acquireConnection(): Promise<DatabaseConnection> {
      const conn = await super.acquireConnection();
      const orig = conn.executeQuery.bind(conn);
      conn.executeQuery = (q) => {
        queries.push(q);
        return orig(q);
      };
      return conn;
    }
  }
  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new TestDriver(),
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, sql: () => queries.map((q) => q.sql).join("\n") };
}

describe("Migración 105 - Cierre de Evento de Prevención (H78)", () => {
  it("debe agregar auditoría de cierre en evento_prevencion e índice de cerrado_por", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("ALTER TABLE evento_prevencion");
    expect(sqlEjecutado).toContain("cerrado_por_id UUID REFERENCES usuario(id) ON DELETE SET NULL");
    expect(sqlEjecutado).toContain("observaciones_cierre TEXT DEFAULT NULL");
    expect(sqlEjecutado).toContain("fecha_cierre TIMESTAMPTZ DEFAULT NULL");
    expect(sqlEjecutado).toContain("idx_evento_prevencion_cerrado_por");
    expect(sqlEjecutado).toContain("UPDATE evento_prevencion");
    expect(sqlEjecutado).toContain("chk_evento_prevencion_estado");
  });

  it("debe agregar trazabilidad de restitución en evento_prevencion_recurso con constraints", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("ALTER TABLE evento_prevencion_recurso");
    expect(sqlEjecutado).toContain("cantidad_consumida INTEGER");
    expect(sqlEjecutado).toContain("cantidad_devuelta INTEGER");
    expect(sqlEjecutado).toContain("devuelto_en TIMESTAMPTZ");
    expect(sqlEjecutado).toContain("chk_evento_prevencion_recurso_consumida");
    expect(sqlEjecutado).toContain("chk_evento_prevencion_recurso_devuelta");
  });

  it("debe registrar el permiso prevencion:eventos:cerrar y asignarlo a Administrador y Encargado", async () => {
    const { db, sql } = crearDbDePruebas();

    await up(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("prevencion:eventos:cerrar");
    expect(sqlEjecutado).toContain("'20000000-0000-4000-8000-000000000001'");
    expect(sqlEjecutado).toContain("'20000000-0000-4000-8000-000000000003'");
    expect(sqlEjecutado).toContain("ON CONFLICT (rol_id, permiso_id) DO NOTHING");
  });

  it("debe revertir permiso, constraints, índice y columnas en down()", async () => {
    const { db, sql } = crearDbDePruebas();

    await down(db);

    const sqlEjecutado = sql();
    expect(sqlEjecutado).toContain("DELETE FROM rol_permiso");
    expect(sqlEjecutado).toContain("DELETE FROM permiso WHERE codigo = 'prevencion:eventos:cerrar'");
    expect(sqlEjecutado).toContain("DROP CONSTRAINT IF EXISTS chk_evento_prevencion_recurso_devuelta");
    expect(sqlEjecutado).toContain("DROP CONSTRAINT IF EXISTS chk_evento_prevencion_recurso_consumida");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS cantidad_consumida");
    expect(sqlEjecutado).toContain("idx_evento_prevencion_cerrado_por");
    expect(sqlEjecutado).toContain("DROP CONSTRAINT IF EXISTS chk_evento_prevencion_estado");
    expect(sqlEjecutado).toContain("DROP COLUMN IF EXISTS cerrado_por_id");
  });
});
