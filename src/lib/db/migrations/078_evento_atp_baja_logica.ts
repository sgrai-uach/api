import { sql, type Kysely } from "kysely";

/**
 * Migración de baja lógica de Eventos ATP (H63).
 *
 * 1. Agrega las columnas de vigencia y auditoría `activo`, `eliminado_en` y
 *    `eliminado_por_id` a la tabla `evento_atp`.
 * 2. Crea un índice parcial para optimizar el listado de eventos vigentes.
 * 3. Crea el permiso RBAC `eventos_atp:eliminar` y lo asigna únicamente al rol
 *    Administrador, que es el perfil autorizado por la historia de usuario.
 *
 * La baja es estrictamente lógica: los vínculos históricos almacenados en
 * `incidente`, `recuperacion`, `evento_prevencion` y `evento_asistencia_social`
 * se preservan intactos para auditoría y reportería SENAPRED.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Columnas de baja lógica y trazabilidad en evento_atp
  await sql`
    ALTER TABLE evento_atp
    ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS eliminado_por_id UUID REFERENCES usuario(id) ON DELETE SET NULL;
  `.execute(db);

  // 2. Índice parcial para listados y consultas de eventos vigentes
  await sql`
    CREATE INDEX IF NOT EXISTS idx_evento_atp_eliminado_en
    ON evento_atp (eliminado_en)
    WHERE eliminado_en IS NULL;
  `.execute(db);

  // 3. Permiso RBAC de baja lógica
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'eventos_atp:eliminar',
      'Dar de baja Eventos ATP',
      'Permite dar de baja lógicamente un Evento de Alerta Temprana Preventiva preservando su trazabilidad histórica y rechazando operaciones activas vinculadas',
      'Eventos ATP'
    )
    ON CONFLICT (codigo) DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT
      '20000000-0000-4000-8000-000000000001',
      p.id,
      '00000000-0000-4000-8000-000000000001'
    FROM permiso p
    WHERE p.codigo = 'eventos_atp:eliminar'
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // 1. Eliminar asignaciones y permiso
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso WHERE codigo = 'eventos_atp:eliminar'
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo = 'eventos_atp:eliminar';
  `.execute(db);

  // 2. Eliminar índice y columnas de baja lógica
  await sql`DROP INDEX IF EXISTS idx_evento_atp_eliminado_en;`.execute(db);

  await sql`
    ALTER TABLE evento_atp
    DROP COLUMN IF EXISTS eliminado_por_id,
    DROP COLUMN IF EXISTS eliminado_en,
    DROP COLUMN IF EXISTS activo;
  `.execute(db);
}
