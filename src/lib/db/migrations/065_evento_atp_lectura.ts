import { sql, type Kysely } from "kysely";

/**
 * Permiso de lectura del catálogo de Eventos ATP (H62).
 *
 * La historia H62 separa la lectura del listado, detalle y resumen del permiso
 * de vinculación (H60). El permiso `eventos_atp:leer` se asigna explícitamente
 * al Administrador, al Encargado del Centro de Mando y al Supervisor.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'eventos_atp:leer',
      'Consultar Eventos ATP',
      'Permite consultar el listado, el detalle y el resumen de entidades de los Eventos de Alerta Temprana Preventiva',
      'Eventos ATP'
    )
    ON CONFLICT (codigo) DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT
      rol.id,
      p.id,
      '00000000-0000-4000-8000-000000000001'
    FROM (VALUES
      ('20000000-0000-4000-8000-000000000001'::uuid),
      ('20000000-0000-4000-8000-000000000003'::uuid),
      ('20000000-0000-4000-8000-000000000010'::uuid)
    ) AS rol(id)
    CROSS JOIN permiso p
    WHERE p.codigo = 'eventos_atp:leer'
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso WHERE codigo = 'eventos_atp:leer'
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo = 'eventos_atp:leer';
  `.execute(db);
}
