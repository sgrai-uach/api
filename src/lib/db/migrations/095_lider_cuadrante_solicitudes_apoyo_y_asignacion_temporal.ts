import { sql, type Kysely } from "kysely";

/**
 * Migración 095 — Solicitudes de apoyo de recursos inter-cuadrante,
 * asignaciones temporales con trazabilidad de origen/retorno y
 * notificaciones operativas persistentes.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Tabla principal de solicitudes de apoyo de recursos
  await sql`
    CREATE TABLE IF NOT EXISTS solicitud_apoyo_recurso (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      codigo VARCHAR(30) NOT NULL UNIQUE,
      incidente_id UUID NOT NULL REFERENCES incidente(id) ON DELETE RESTRICT,
      cuadrante_solicitante_id UUID NOT NULL REFERENCES cuadrante(id) ON DELETE RESTRICT,
      solicitado_por_id UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
      clase_recurso VARCHAR(100) NOT NULL,
      tipo_recurso VARCHAR(100) NOT NULL,
      cantidad_solicitada INTEGER NOT NULL CHECK (cantidad_solicitada > 0),
      urgencia VARCHAR(20) NOT NULL CHECK (urgencia IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
      duracion_estimada_horas NUMERIC(6,2) NULL CHECK (duracion_estimada_horas IS NULL OR duracion_estimada_horas > 0),
      justificacion TEXT NULL,
      estado VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'COMPLETADA', 'CANCELADA')),
      resuelto_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL,
      resuelto_en TIMESTAMPTZ NULL,
      motivo_rechazo TEXT NULL,
      cerrado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL,
      cerrado_en TIMESTAMPTZ NULL,
      motivo_cierre VARCHAR(60) NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT chk_solicitud_apoyo_motivo_rechazo CHECK (
        estado <> 'RECHAZADA'
        OR (motivo_rechazo IS NOT NULL AND char_length(trim(motivo_rechazo)) >= 10)
      )
    );
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_solicitud_apoyo_estado_urgencia
      ON solicitud_apoyo_recurso (estado, urgencia, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_solicitud_apoyo_cuadrante
      ON solicitud_apoyo_recurso (cuadrante_solicitante_id, estado);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_solicitud_apoyo_incidente
      ON solicitud_apoyo_recurso (incidente_id);
  `.execute(db);

  // 2. Asignaciones temporales de recursos con trazabilidad de origen, consumo y retorno
  await sql`
    CREATE TABLE IF NOT EXISTS asignacion_temporal_recurso (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      solicitud_apoyo_id UUID NOT NULL REFERENCES solicitud_apoyo_recurso(id) ON DELETE CASCADE,
      recurso_id UUID NOT NULL REFERENCES recurso(id) ON DELETE RESTRICT,
      incidente_id UUID NOT NULL REFERENCES incidente(id) ON DELETE RESTRICT,
      cuadrante_origen_id UUID NULL REFERENCES cuadrante(id) ON DELETE RESTRICT,
      cuadrante_destino_id UUID NOT NULL REFERENCES cuadrante(id) ON DELETE RESTRICT,
      es_consumible BOOLEAN NOT NULL DEFAULT false,
      cantidad_asignada INTEGER NOT NULL CHECK (cantidad_asignada > 0),
      cantidad_en_cuadrilla INTEGER NOT NULL DEFAULT 0 CHECK (cantidad_en_cuadrilla >= 0),
      cantidad_consumida INTEGER NOT NULL DEFAULT 0 CHECK (cantidad_consumida >= 0),
      cantidad_devuelta INTEGER NOT NULL DEFAULT 0 CHECK (cantidad_devuelta >= 0),
      cuadrilla_id UUID NULL REFERENCES cuadrilla(id) ON DELETE SET NULL,
      mision_id UUID NULL REFERENCES mision(id) ON DELETE SET NULL,
      estado VARCHAR(25) NOT NULL DEFAULT 'ACTIVA'
        CHECK (estado IN ('ACTIVA', 'EN_CUADRILLA', 'DEVUELTA', 'DEVUELTA_PARCIAL', 'CONSUMIDA')),
      asignado_por_id UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
      asignado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      fecha_estimada_retorno TIMESTAMPTZ NULL,
      devuelto_en TIMESTAMPTZ NULL,
      devuelto_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL,
      observacion_retorno TEXT NULL
    );
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_asig_temporal_destino_estado
      ON asignacion_temporal_recurso (cuadrante_destino_id, estado);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_asig_temporal_origen_estado
      ON asignacion_temporal_recurso (cuadrante_origen_id, estado);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_asig_temporal_recurso_estado
      ON asignacion_temporal_recurso (recurso_id, estado);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_asig_temporal_incidente_estado
      ON asignacion_temporal_recurso (incidente_id, estado);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_asig_temporal_solicitud
      ON asignacion_temporal_recurso (solicitud_apoyo_id);
  `.execute(db);

  // 3. Vínculo explícito desde cuadrilla_recurso hacia préstamos temporales
  await sql`
    ALTER TABLE cuadrilla_recurso
      ADD COLUMN IF NOT EXISTS asignacion_temporal_id UUID NULL
      REFERENCES asignacion_temporal_recurso(id) ON DELETE SET NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_cuadrilla_recurso_asig_temporal
      ON cuadrilla_recurso (asignacion_temporal_id)
      WHERE asignacion_temporal_id IS NOT NULL AND activo = true;
  `.execute(db);

  // 4. Notificaciones operativas persistentes para roles Web
  await sql`
    CREATE TABLE IF NOT EXISTS notificacion_operativa (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_destino_id UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
      cuadrante_id UUID NULL REFERENCES cuadrante(id) ON DELETE SET NULL,
      tipo VARCHAR(60) NOT NULL,
      titulo VARCHAR(200) NOT NULL,
      mensaje TEXT NOT NULL,
      entidad_tipo VARCHAR(50) NULL,
      entidad_id UUID NULL,
      metadatos JSONB NOT NULL DEFAULT '{}'::jsonb,
      leida BOOLEAN NOT NULL DEFAULT false,
      leida_en TIMESTAMPTZ NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_notificacion_operativa_usuario_leida
      ON notificacion_operativa (usuario_destino_id, leida, creado_en DESC);
  `.execute(db);

  // 5. Nuevos permisos granulares e implicaciones RBAC (módulo Solicitudes de Apoyo)
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES
      (
        gen_random_uuid(),
        'solicitudes_apoyo:leer',
        'Consultar solicitudes de apoyo',
        'Permite consultar solicitudes de apoyo y asignaciones temporales (acotado a su cuadrante en roles por cuadrante, o comunal en roles globales) y recibir notificaciones de préstamos/retornos de su cuadrante.',
        'Solicitudes de Apoyo'
      ),
      (
        gen_random_uuid(),
        'solicitudes_apoyo:crear',
        'Enviar solicitudes de apoyo',
        'Permite generar solicitudes de apoyo de recursos para incidentes, cancelar solicitudes pendientes y registrar el cierre/devolución de apoyos de su cuadrante.',
        'Solicitudes de Apoyo'
      ),
      (
        gen_random_uuid(),
        'solicitudes_apoyo:gestionar',
        'Recibir y resolver solicitudes de apoyo',
        'Permite recibir solicitudes entrantes en la bandeja centralizada, consultar disponibilidad, carga activa y proximidad en todos los cuadrantes, aprobar asignaciones temporales, rechazar con motivo y cerrar requerimientos. Recomendado para roles con Alcance Global.',
        'Solicitudes de Apoyo'
      )
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      descripcion = EXCLUDED.descripcion,
      modulo = EXCLUDED.modulo;
  `.execute(db);

  const implicaciones: Array<[string, string]> = [
    ["solicitudes_apoyo:crear", "solicitudes_apoyo:leer"],
    ["solicitudes_apoyo:gestionar", "solicitudes_apoyo:leer"],
  ];

  for (const [padre, hijo] of implicaciones) {
    await sql`
      INSERT INTO permiso_implicacion (permiso_padre_id, permiso_hijo_id)
      SELECT p_padre.id, p_hijo.id
      FROM permiso p_padre
      INNER JOIN permiso p_hijo ON p_hijo.codigo = ${hijo}
      WHERE p_padre.codigo = ${padre}
        AND p_padre.id <> p_hijo.id
      ON CONFLICT DO NOTHING;
    `.execute(db);
  }

  // Asignaciones por defecto a roles canónicos (sin impedir ajustes desde Roles y Permisos)
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE (r.codigo = 'LIDER_CUADRANTE' AND p.codigo IN ('solicitudes_apoyo:crear', 'solicitudes_apoyo:leer'))
       OR (r.codigo = 'ENCARGADO' AND p.codigo IN ('solicitudes_apoyo:gestionar', 'solicitudes_apoyo:leer'))
       OR (r.codigo = 'SUPERVISOR' AND p.codigo IN ('solicitudes_apoyo:leer'))
       OR (r.codigo = 'ADMIN' AND p.codigo IN ('solicitudes_apoyo:leer', 'solicitudes_apoyo:crear', 'solicitudes_apoyo:gestionar'))
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso
      WHERE codigo IN (
        'solicitudes_apoyo:leer',
        'solicitudes_apoyo:crear',
        'solicitudes_apoyo:gestionar'
      )
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo IN (
      'solicitudes_apoyo:leer',
      'solicitudes_apoyo:crear',
      'solicitudes_apoyo:gestionar'
    );
  `.execute(db);

  await sql`DROP INDEX IF EXISTS idx_cuadrilla_recurso_asig_temporal;`.execute(db);
  await sql`
    ALTER TABLE cuadrilla_recurso
      DROP COLUMN IF EXISTS asignacion_temporal_id;
  `.execute(db);

  await sql`DROP TABLE IF EXISTS notificacion_operativa;`.execute(db);
  await sql`DROP TABLE IF EXISTS asignacion_temporal_recurso;`.execute(db);
  await sql`DROP TABLE IF EXISTS solicitud_apoyo_recurso;`.execute(db);
}
