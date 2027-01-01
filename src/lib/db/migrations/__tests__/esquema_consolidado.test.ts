/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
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
import * as m001 from "../001_esquema_seguridad_y_organizacion";
import * as m002 from "../002_esquema_incidentes_y_evidencia";
import * as m003 from "../003_esquema_operaciones_terreno_y_recursos";
import * as m004 from "../004_esquema_atp_prevencion_recuperacion_y_social";
import * as m005 from "../005_catalogos_base_y_matriz_rbac";

class CapturingConnection implements DatabaseConnection {
  constructor(public queries: CompiledQuery[]) {}
  async executeQuery(compiledQuery: CompiledQuery): Promise<QueryResult<any>> {
    this.queries.push(compiledQuery);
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
  const db = new Kysely<unknown>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (instancia: Kysely<any>) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, sql: () => driver.queries.map((q) => q.sql).join("\n") };
}

describe("Esquema consolidado v1.0 (001–005)", () => {
  it("001–004 crean las 41 tablas, enum, trigger con search_path, constraints bcrypt/email y vista usuarios sin password_hash", async () => {
    const { db, sql } = crearDbDePruebas();
    await m001.up(db);
    await m002.up(db);
    await m003.up(db);
    await m004.up(db);

    const ejecutado = sql();
    const tablasEsperadas = [
      "cuadrante", "rol", "permiso", "permiso_implicacion", "rol_permiso",
      "usuario", "personal", "log_cambios_usuarios", "token_recuperacion_contrasena",
      "auditoria_seguridad", "auditoria_exportacion_reporte", "rate_limit_buckets", "jwt_revocados",
      "tipo_incidente", "fuente_incidente", "informante", "aviso_incidente",
      "incidente", "incidente_relacion", "adjunto",
      "recurso", "cuadrilla", "cuadrilla_personal", "cuadrilla_recurso",
      "patrulla_verificadora", "patrulla_personal", "mision", "mision_hito",
      "reporte_terreno", "notificaciones_mision", "notificacion_operativa",
      "solicitud_apoyo_recurso", "asignacion_temporal_recurso",
      "evento_atp", "evento_atp_cuadrante", "prevencion", "evento_prevencion",
      "evento_prevencion_recurso", "recuperacion", "recuperacion_recurso", "evento_asistencia_social",
    ];
    expect(tablasEsperadas).toHaveLength(41);
    for (const tabla of tablasEsperadas) {
      expect(ejecutado).toContain(`CREATE TABLE IF NOT EXISTS ${tabla} (`);
    }

    expect(ejecutado).toContain("CREATE TYPE estado_operativo AS ENUM");
    expect(ejecutado).toContain("chk_usuario_password_hash_bcrypt");
    expect(ejecutado).toContain("chk_usuario_token_version_pos");
    expect(ejecutado).toContain("chk_usuario_intentos_fallidos_nonneg");
    expect(ejecutado).toContain("idx_usuario_email_lower_unique");
    expect(ejecutado).toContain("SET search_path = public, pg_temp");

    const vistaUsuariosMatch = ejecutado.match(/CREATE VIEW usuarios AS[\s\S]*?FROM usuario;/);
    expect(vistaUsuariosMatch).not.toBeNull();
    expect(vistaUsuariosMatch![0]).not.toContain("password_hash");
  });

  it("005 siembra 4 cuadrantes, 9 roles es_sistema=true y matriz RBAC sin asignado_por_id", async () => {
    const { db, sql } = crearDbDePruebas();
    await m005.up(db);
    const ejecutado = sql();

    expect(ejecutado).toContain("CUA_NORTE");
    expect(ejecutado).toContain("CUA_SUR");
    expect(ejecutado).toContain("CUA_COSTA");
    expect(ejecutado).toContain("CUA_CALLE_CALLE");
    expect(ejecutado).toContain("'CAPATAZ_CUADRILLA', 'Capataz de Cuadrilla'");
    expect(ejecutado).toContain("'BRIGADISTA', 'Brigadista'");
    expect(ejecutado).toContain("INSERT INTO rol_permiso (rol_id, permiso_id)");
    expect(ejecutado).not.toContain("asignado_por_id");
  });

  it("005 -> 001 ejecutan down() limpiamente en orden inverso", async () => {
    const { db, sql } = crearDbDePruebas();
    await m005.down(db);
    await m004.down(db);
    await m003.down(db);
    await m002.down(db);
    await m001.down(db);

    const ejecutado = sql();
    expect(ejecutado).toContain("DROP TABLE IF EXISTS usuario CASCADE");
    expect(ejecutado).toContain("DROP TYPE IF EXISTS estado_operativo");
    expect(ejecutado).toContain("DROP VIEW IF EXISTS usuarios");
  });
});
