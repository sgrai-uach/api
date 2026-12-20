import { sql, type Kysely } from "kysely";

/**
 * Migración 106 — Endurecimiento de sesiones, revocación y auditoría de seguridad (PCG-CIB-001).
 *
 * 1. Agrega `token_version` (para revocación masiva de JWT ante cambio de rol, baja o reset)
 *    y `debe_cambiar_contrasena` a la tabla `usuario`.
 * 2. Elimina cualquier valor por defecto embebido en `usuario.password_hash`.
 * 3. Crea la tabla `auditoria_seguridad` para trazabilidad de eventos de seguridad (PCG-09).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS debe_cambiar_contrasena BOOLEAN NOT NULL DEFAULT FALSE;
  `.execute(db);

  await sql`
    ALTER TABLE usuario
    ALTER COLUMN password_hash DROP DEFAULT;
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS auditoria_seguridad (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      evento VARCHAR(80) NOT NULL,
      severidad VARCHAR(20) NOT NULL DEFAULT 'INFO',
      usuario_id UUID REFERENCES usuario(id) ON DELETE SET NULL,
      ip VARCHAR(64),
      user_agent TEXT,
      ruta VARCHAR(255),
      metodo VARCHAR(16),
      codigo_http INTEGER,
      detalle_json JSONB,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `.execute(db);

  await db.schema
    .createIndex("idx_auditoria_seguridad_creado_en")
    .ifNotExists()
    .on("auditoria_seguridad")
    .column("creado_en")
    .execute();

  await db.schema
    .createIndex("idx_auditoria_seguridad_evento")
    .ifNotExists()
    .on("auditoria_seguridad")
    .column("evento")
    .execute();

  await db.schema
    .createIndex("idx_auditoria_seguridad_usuario_id")
    .ifNotExists()
    .on("auditoria_seguridad")
    .column("usuario_id")
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("auditoria_seguridad").ifExists().execute();
  await sql`
    ALTER TABLE usuario
    DROP COLUMN IF EXISTS debe_cambiar_contrasena,
    DROP COLUMN IF EXISTS token_version;
  `.execute(db);
}
