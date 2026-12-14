import { sql, type Kysely } from "kysely";

/**
 * HU-49: Vista cartográfica integral de solo lectura para Supervisor y Centro de Mando.
 *
 * Registra de forma idempotente el permiso RBAC `geolocalizacion:mapa:leer` y lo asigna
 * a los roles Administrador, Encargado de Operaciones y Supervisor Estratégico.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      v_permiso_id UUID;
      v_target_id UUID := '10000000-0000-4000-8000-000000000049';
      v_admin_rol_id UUID := '20000000-0000-4000-8000-000000000001';
      v_encargado_rol_id UUID := '20000000-0000-4000-8000-000000000003';
      v_supervisor_rol_id UUID := '20000000-0000-4000-8000-000000000010';
      v_admin_user_id UUID;
    BEGIN
      SELECT id INTO v_permiso_id
      FROM permiso
      WHERE codigo = 'geolocalizacion:mapa:leer';

      IF v_permiso_id IS NULL THEN
        IF EXISTS (SELECT 1 FROM permiso WHERE id = v_target_id) THEN
          INSERT INTO permiso (codigo, nombre, descripcion, modulo)
          VALUES (
            'geolocalizacion:mapa:leer',
            'Visualizar Mapa Operativo',
            'Permite visualizar las capas cartográficas georreferenciadas de incidentes, puntos críticos, recursos, unidades en terreno y límites de delegaciones.',
            'Geolocalización'
          )
          ON CONFLICT (codigo) DO UPDATE SET
            nombre = EXCLUDED.nombre,
            descripcion = EXCLUDED.descripcion,
            modulo = EXCLUDED.modulo
          RETURNING id INTO v_permiso_id;
        ELSE
          INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
          VALUES (
            v_target_id,
            'geolocalizacion:mapa:leer',
            'Visualizar Mapa Operativo',
            'Permite visualizar las capas cartográficas georreferenciadas de incidentes, puntos críticos, recursos, unidades en terreno y límites de delegaciones.',
            'Geolocalización'
          )
          ON CONFLICT (codigo) DO UPDATE SET
            nombre = EXCLUDED.nombre,
            descripcion = EXCLUDED.descripcion,
            modulo = EXCLUDED.modulo
          RETURNING id INTO v_permiso_id;
        END IF;
      END IF;

      SELECT id INTO v_admin_user_id
      FROM usuario
      WHERE id = '00000000-0000-4000-8000-000000000001';

      IF v_admin_user_id IS NULL THEN
        SELECT id INTO v_admin_user_id FROM usuario LIMIT 1;
      END IF;

      IF v_permiso_id IS NOT NULL THEN
        INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
        SELECT r.id, v_permiso_id, v_admin_user_id
        FROM rol r
        WHERE r.id IN (v_admin_rol_id, v_encargado_rol_id, v_supervisor_rol_id)
        ON CONFLICT DO NOTHING;
      END IF;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso WHERE codigo = 'geolocalizacion:mapa:leer'
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso WHERE codigo = 'geolocalizacion:mapa:leer';
  `.execute(db);
}
