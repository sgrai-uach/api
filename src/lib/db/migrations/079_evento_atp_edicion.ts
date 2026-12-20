import { sql, type Kysely } from "kysely";

/**
 * Migración de edición de Eventos ATP (H64).
 *
 * 1. Agrega la columna de auditoría `actualizado_por_id` a `evento_atp`.
 * 2. Crea un índice de apoyo para consultas por usuario editor.
 * 3. Crea el permiso RBAC `eventos_atp:editar` y lo asigna al rol
 *    Administrador, único perfil autorizado por la historia de usuario.
 *
 * La columna se agrega de forma idempotente para convivir con las migraciones
 * de baja lógica de H63 cuando ambas ramas se integren.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_atp
    ADD COLUMN IF NOT EXISTS actualizado_por_id UUID REFERENCES usuario(id) ON DELETE SET NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_evento_atp_actualizado_por
    ON evento_atp (actualizado_por_id);
  `.execute(db);

  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'eventos_atp:editar',
      'Editar Eventos ATP',
      'Permite modificar datos, nivel de alerta, fechas, delegaciones y decretar el cierre oficial de un Evento de Alerta Temprana Preventiva',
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
    WHERE p.codigo = 'eventos_atp:editar'
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso WHERE codigo = 'eventos_atp:editar'
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo = 'eventos_atp:editar';
  `.execute(db);

  await sql`DROP INDEX IF EXISTS idx_evento_atp_actualizado_por;`.execute(db);

  await sql`
    ALTER TABLE evento_atp
    DROP COLUMN IF EXISTS actualizado_por_id;
  `.execute(db);
}
