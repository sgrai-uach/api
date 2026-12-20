import { sql, type Kysely } from "kysely";

/**
 * Migración 105 — Cierre formal de Eventos de Prevención (H78).
 *
 * 1. Agrega auditoría de conclusión en `evento_prevencion`
 *    (cerrado_por_id, observaciones_cierre, fecha_cierre).
 * 2. Agrega trazabilidad de restitución de recursos en `evento_prevencion_recurso`
 *    (cantidad_consumida, cantidad_devuelta, devuelto_en) con constraints idempotentes.
 * 3. Registra el permiso RBAC `prevencion:eventos:cerrar` y lo asigna a
 *    Administrador y Encargado.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 0. Normalizar estados históricos de eventos preventivos:
  //    - EN_CURSO (bug de aceptación de misión HU-36) -> EN_EJECUCION
  //    - PLANIFICADA con misión preventiva EN_CURSO (aceptación de cuadrilla) -> EN_EJECUCION
  await sql`
    UPDATE evento_prevencion ep
    SET estado = 'EN_EJECUCION'
    WHERE ep.estado = 'EN_CURSO'
       OR (
         ep.estado = 'PLANIFICADA'
         AND EXISTS (
           SELECT 1
           FROM mision m
           WHERE m.evento_prevencion_id = ep.id
             AND m.tipo_mision = 'PREVENCION'
             AND m.estado = 'EN_CURSO'
         )
       );
  `.execute(db);

  // 1. Auditoría de conclusión del evento preventivo
  await sql`
    ALTER TABLE evento_prevencion
    ADD COLUMN IF NOT EXISTS cerrado_por_id UUID REFERENCES usuario(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS observaciones_cierre TEXT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS fecha_cierre TIMESTAMPTZ DEFAULT NULL;
  `.execute(db);

  await db.schema
    .createIndex("idx_evento_prevencion_cerrado_por")
    .ifNotExists()
    .on("evento_prevencion")
    .column("cerrado_por_id")
    .execute();

  // 1b. Restringir los estados válidos del evento preventivo para evitar regresiones
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_evento_prevencion_estado'
      ) THEN
        ALTER TABLE evento_prevencion
        ADD CONSTRAINT chk_evento_prevencion_estado
        CHECK (estado IN ('PLANIFICADA', 'EN_EJECUCION', 'COMPLETADA', 'CANCELADA'));
      END IF;
    END $$;
  `.execute(db);

  // 2. Trazabilidad de consumo y restitución de recursos del evento preventivo
  await sql`
    ALTER TABLE evento_prevencion_recurso
    ADD COLUMN IF NOT EXISTS cantidad_consumida INTEGER,
    ADD COLUMN IF NOT EXISTS cantidad_devuelta INTEGER,
    ADD COLUMN IF NOT EXISTS devuelto_en TIMESTAMPTZ;
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_evento_prevencion_recurso_consumida'
      ) THEN
        ALTER TABLE evento_prevencion_recurso
        ADD CONSTRAINT chk_evento_prevencion_recurso_consumida
        CHECK (cantidad_consumida >= 0 AND cantidad_consumida <= cantidad_asignada);
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_evento_prevencion_recurso_devuelta'
      ) THEN
        ALTER TABLE evento_prevencion_recurso
        ADD CONSTRAINT chk_evento_prevencion_recurso_devuelta
        CHECK (cantidad_devuelta >= 0);
      END IF;
    END $$;
  `.execute(db);

  // 3. Registrar permiso RBAC prevencion:eventos:cerrar y asignarlo a ADMIN y ENCARGADO
  await sql`
    DO $$
    DECLARE
      v_permiso_id UUID;
      v_target_id UUID := '10000000-0000-4000-8000-000000000100';
      v_admin_rol_id UUID := '20000000-0000-4000-8000-000000000001';
      v_encargado_rol_id UUID := '20000000-0000-4000-8000-000000000003';
    BEGIN
      SELECT id INTO v_permiso_id FROM permiso WHERE codigo = 'prevencion:eventos:cerrar';

      IF v_permiso_id IS NULL THEN
        IF EXISTS (SELECT 1 FROM permiso WHERE id = v_target_id) THEN
          INSERT INTO permiso (codigo, nombre, descripcion, modulo)
          VALUES (
            'prevencion:eventos:cerrar',
            'Cerrar Evento de Prevención',
            'Permite declarar concluido un evento de prevención en ejecución, restituir herramientas al inventario y liberar cuadrillas y patrullas',
            'Eventos ATP'
          )
          RETURNING id INTO v_permiso_id;
        ELSE
          INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
          VALUES (
            v_target_id,
            'prevencion:eventos:cerrar',
            'Cerrar Evento de Prevención',
            'Permite declarar concluido un evento de prevención en ejecución, restituir herramientas al inventario y liberar cuadrillas y patrullas',
            'Eventos ATP'
          )
          RETURNING id INTO v_permiso_id;
        END IF;
      END IF;

      IF v_permiso_id IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM rol WHERE id = v_admin_rol_id) THEN
          INSERT INTO rol_permiso (rol_id, permiso_id)
          VALUES (v_admin_rol_id, v_permiso_id)
          ON CONFLICT (rol_id, permiso_id) DO NOTHING;
        END IF;

        IF EXISTS (SELECT 1 FROM rol WHERE id = v_encargado_rol_id) THEN
          INSERT INTO rol_permiso (rol_id, permiso_id)
          VALUES (v_encargado_rol_id, v_permiso_id)
          ON CONFLICT (rol_id, permiso_id) DO NOTHING;
        END IF;
      END IF;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (SELECT id FROM permiso WHERE codigo = 'prevencion:eventos:cerrar');
  `.execute(db);

  await sql`
    DELETE FROM permiso WHERE codigo = 'prevencion:eventos:cerrar';
  `.execute(db);

  await sql`
    ALTER TABLE evento_prevencion_recurso
    DROP CONSTRAINT IF EXISTS chk_evento_prevencion_recurso_devuelta,
    DROP CONSTRAINT IF EXISTS chk_evento_prevencion_recurso_consumida,
    DROP COLUMN IF EXISTS devuelto_en,
    DROP COLUMN IF EXISTS cantidad_devuelta,
    DROP COLUMN IF EXISTS cantidad_consumida;
  `.execute(db);

  await db.schema.dropIndex("idx_evento_prevencion_cerrado_por").ifExists().execute();

  await sql`
    ALTER TABLE evento_prevencion
    DROP CONSTRAINT IF EXISTS chk_evento_prevencion_estado,
    DROP COLUMN IF EXISTS fecha_cierre,
    DROP COLUMN IF EXISTS observaciones_cierre,
    DROP COLUMN IF EXISTS cerrado_por_id;
  `.execute(db);
}
