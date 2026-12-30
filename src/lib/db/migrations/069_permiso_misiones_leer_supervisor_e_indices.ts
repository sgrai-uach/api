import { sql, type Kysely } from "kysely";

/**
 * Migración 093 — H48: Permiso RBAC `misiones:leer` para Supervisor e índices de listado de misiones.
 *
 * 1. Garantiza de forma idempotente la existencia del permiso `misiones:leer`.
 * 2. Asigna `misiones:leer` al rol `SUPERVISOR` en `rol_permiso` (por código y UUID semilla).
 * 3. Crea índices para optimizar los filtros por estado, tipo, evento de prevención y recuperación en `GET /api/misiones`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'misiones:leer',
      'Visualizar Detalle de Misiones',
      'Permite consultar el listado y detalle exhaustivo de misiones operativas, bitácora de hitos y reportes de terreno',
      'Misiones'
    )
    ON CONFLICT (codigo) DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT
      r.id,
      p.id,
      '00000000-0000-4000-8000-000000000001'::uuid
    FROM rol r
    CROSS JOIN permiso p
    WHERE (r.codigo = 'SUPERVISOR' OR r.id = '20000000-0000-4000-8000-000000000010'::uuid)
      AND p.codigo = 'misiones:leer'
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_estado_tipo_creado_en
    ON mision (estado, tipo_mision, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_tipo_creado_en
    ON mision (tipo_mision, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_creado_en_desc
    ON mision (creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_evento_prevencion_id
    ON mision (evento_prevencion_id)
    WHERE evento_prevencion_id IS NOT NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_recuperacion_id
    ON mision (recuperacion_id)
    WHERE recuperacion_id IS NOT NULL;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_mision_recuperacion_id;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_mision_evento_prevencion_id;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_mision_creado_en_desc;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_mision_tipo_creado_en;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_mision_estado_tipo_creado_en;`.execute(db);
}
