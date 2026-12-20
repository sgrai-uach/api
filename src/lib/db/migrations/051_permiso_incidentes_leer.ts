import { sql, type Kysely } from "kysely";

/**
 * Migración 063 — Permiso RBAC `incidentes:leer` para vista de solo lectura (H47).
 *
 * Registra el permiso `incidentes:leer` en el módulo `Incidentes` y lo asigna
 * a los roles `ADMIN` y `SUPERVISOR` de manera idempotente.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      v_permiso_id UUID;
      v_target_id UUID := '10000000-0000-4000-8000-000000000063';
      v_admin_rol_id UUID := '20000000-0000-4000-8000-000000000001';
      v_supervisor_rol_id UUID := '20000000-0000-4000-8000-000000000010';
      v_admin_user_id UUID;
    BEGIN
      SELECT id INTO v_permiso_id FROM permiso WHERE codigo = 'incidentes:leer';

      IF v_permiso_id IS NULL THEN
        IF EXISTS (SELECT 1 FROM permiso WHERE id = v_target_id) THEN
          INSERT INTO permiso (codigo, nombre, descripcion, modulo)
          VALUES (
            'incidentes:leer',
            'Visualizar Listado de Incidentes',
            'Permite consultar el listado paginado y detalle de incidentes comunales en modo solo lectura',
            'Incidentes'
          )
          RETURNING id INTO v_permiso_id;
        ELSE
          INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
          VALUES (
            v_target_id,
            'incidentes:leer',
            'Visualizar Listado de Incidentes',
            'Permite consultar el listado paginado y detalle de incidentes comunales en modo solo lectura',
            'Incidentes'
          )
          RETURNING id INTO v_permiso_id;
        END IF;
      END IF;

      SELECT id INTO v_admin_user_id FROM usuario WHERE id = '00000000-0000-4000-8000-000000000001';
      IF v_admin_user_id IS NULL THEN
        SELECT id INTO v_admin_user_id FROM usuario LIMIT 1;
      END IF;

      IF v_permiso_id IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM rol WHERE id = v_admin_rol_id) THEN
          INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
          VALUES (v_admin_rol_id, v_permiso_id, v_admin_user_id)
          ON CONFLICT DO NOTHING;
        END IF;

        IF EXISTS (SELECT 1 FROM rol WHERE id = v_supervisor_rol_id) THEN
          INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
          VALUES (v_supervisor_rol_id, v_permiso_id, v_admin_user_id)
          ON CONFLICT DO NOTHING;
        END IF;
      END IF;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (SELECT id FROM permiso WHERE codigo = 'incidentes:leer');
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo = 'incidentes:leer';
  `.execute(db);
}
