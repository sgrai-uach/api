import { sql, type Kysely } from "kysely";

/**
 * Migración 083 — Relación entre incidentes y referencia adicional de ubicación.
 *
 * 1. Crea tabla `incidente_relacion` para vincular incidentes duplicados o relacionados.
 * 2. Agrega columna `referencia_ubicacion` en `aviso_incidente` e `incidente` para
 *    detallar el entorno o referencias rurales.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS incidente_relacion (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      incidente_origen_id UUID NOT NULL REFERENCES incidente(id) ON DELETE CASCADE,
      incidente_destino_id UUID NOT NULL REFERENCES incidente(id) ON DELETE CASCADE,
      tipo_relacion VARCHAR(30) NOT NULL DEFAULT 'RELACIONADO',
      observacion TEXT NULL,
      creado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT chk_incidente_relacion_distintos CHECK (incidente_origen_id <> incidente_destino_id),
      CONSTRAINT chk_incidente_relacion_tipo CHECK (tipo_relacion IN ('DUPLICADO', 'RELACIONADO'))
    );
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_incidente_relacion_par_unico
    ON incidente_relacion (
      LEAST(incidente_origen_id, incidente_destino_id),
      GREATEST(incidente_origen_id, incidente_destino_id)
    );
  `.execute(db);

  await sql`
    ALTER TABLE aviso_incidente
    ADD COLUMN IF NOT EXISTS referencia_ubicacion TEXT NULL;
  `.execute(db);

  await sql`
    ALTER TABLE incidente
    ADD COLUMN IF NOT EXISTS referencia_ubicacion TEXT NULL;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE incidente DROP COLUMN IF EXISTS referencia_ubicacion;`.execute(db);
  await sql`ALTER TABLE aviso_incidente DROP COLUMN IF EXISTS referencia_ubicacion;`.execute(db);
  await sql`DROP TABLE IF EXISTS incidente_relacion;`.execute(db);
}
