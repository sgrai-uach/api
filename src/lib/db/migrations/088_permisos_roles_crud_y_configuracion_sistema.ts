import { sql, type Kysely } from "kysely";

/**
 * Migración 088 — Permisos granulares para creación/eliminación de roles
 * y para visualización/modificación de la configuración del sistema.
 *
 * 1. Registra en `permiso`:
 *    - `seguridad:roles:crear`
 *    - `seguridad:roles:eliminar`
 *    - `sistema:configuracion:leer`
 *    - `sistema:configuracion:editar`
 * 2. Asigna estos permisos al rol `Administrador` (`ADMIN`).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES
      (
        gen_random_uuid(),
        'seguridad:roles:crear',
        'Crear Roles',
        'Permite crear nuevos perfiles personalizados de usuario con sus permisos iniciales',
        'Seguridad'
      ),
      (
        gen_random_uuid(),
        'seguridad:roles:eliminar',
        'Eliminar Roles',
        'Permite eliminar roles del sistema (excepto el perfil Administrador)',
        'Seguridad'
      ),
      (
        gen_random_uuid(),
        'sistema:configuracion:leer',
        'Ver Configuración del Sistema',
        'Permite acceder a la pestaña de Configuración del Sistema y consultar información del sistema y tipos de afectación',
        'Sistema'
      ),
      (
        gen_random_uuid(),
        'sistema:configuracion:editar',
        'Modificar Configuración del Sistema',
        'Permite crear, editar y activar/desactivar tipos de afectación en la configuración del sistema',
        'Sistema'
      )
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      descripcion = EXCLUDED.descripcion,
      modulo = EXCLUDED.modulo;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT
      r.id,
      p.id,
      '00000000-0000-4000-8000-000000000001'::uuid
    FROM rol r
    CROSS JOIN permiso p
    WHERE (
      r.codigo = 'ADMIN'
      OR r.nombre = 'Administrador'
      OR r.id = '20000000-0000-4000-8000-000000000001'::uuid
    )
      AND p.codigo IN (
        'seguridad:roles:crear',
        'seguridad:roles:eliminar',
        'sistema:configuracion:leer',
        'sistema:configuracion:editar'
      )
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso
      WHERE codigo IN (
        'seguridad:roles:crear',
        'seguridad:roles:eliminar',
        'sistema:configuracion:leer',
        'sistema:configuracion:editar'
      )
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo IN (
      'seguridad:roles:crear',
      'seguridad:roles:eliminar',
      'sistema:configuracion:leer',
      'sistema:configuracion:editar'
    );
  `.execute(db);
}
