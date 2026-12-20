import { sql, type Kysely } from "kysely";

/**
 * Migración de cierre oficial de casos de asistencia social (H72).
 *
 * 1. Agrega `fecha_cierre` para registrar el término formal de la intervención.
 * 2. Agrega `observaciones_cierre` para el resumen opcional de dictamen final.
 * 3. Crea el permiso RBAC `asistencia_social:fibe:gestionar` y lo asigna a los
 *    roles Administrador, Encargado y Asistente Social.
 *
 * No modifica incidentes ni misiones: la finalización del caso social es
 * independiente del ciclo operativo del incidente vinculado.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE evento_asistencia_social
    ADD COLUMN IF NOT EXISTS fecha_cierre TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS observaciones_cierre TEXT NULL;
  `.execute(db);

  await sql`
    INSERT INTO permiso (codigo, nombre, descripcion, modulo)
    VALUES (
      'asistencia_social:fibe:gestionar',
      'Gestionar Ficha FIBE',
      'Permite cerrar formalmente casos de asistencia social durante la evaluación FIBE',
      'Eventos ATP'
    )
    ON CONFLICT (codigo) DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT
      r.id,
      p.id,
      (SELECT id FROM usuario WHERE id = '00000000-0000-4000-8000-000000000001')
    FROM rol r
    INNER JOIN permiso p ON p.codigo = 'asistencia_social:fibe:gestionar'
    WHERE r.id IN (
      '20000000-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000003',
      '20000000-0000-4000-8000-000000000006'
    )
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso WHERE codigo = 'asistencia_social:fibe:gestionar'
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso WHERE codigo = 'asistencia_social:fibe:gestionar';
  `.execute(db);

  await sql`
    ALTER TABLE evento_asistencia_social
    DROP COLUMN IF EXISTS observaciones_cierre,
    DROP COLUMN IF EXISTS fecha_cierre;
  `.execute(db);
}
