import { sql, type Kysely } from "kysely";

/**
 * Migración 090 — Auditoría estructurada del sistema, permiso granular `sistema:auditoria:leer`
 * y asignación de `dashboard:estadisticas:leer` al rol Administrador.
 *
 * 1. Agrega columnas estructuradas a `auditoria_seguridad`:
 *    `modulo`, `accion`, `entidad_tipo`, `entidad_id`, `entidad_nombre`, `resumen`.
 * 2. Ejecuta backfill sobre registros existentes según `evento`.
 * 3. Crea índices para filtrado y ordenamiento cronológico eficiente.
 * 4. Registra el permiso `sistema:auditoria:leer` y lo asigna a `Administrador`.
 * 5. Asigna el permiso `dashboard:estadisticas:leer` al rol `Administrador`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE auditoria_seguridad
    ADD COLUMN IF NOT EXISTS modulo VARCHAR(50) NOT NULL DEFAULT 'SEGURIDAD',
    ADD COLUMN IF NOT EXISTS accion VARCHAR(50) NOT NULL DEFAULT 'EVENTO',
    ADD COLUMN IF NOT EXISTS entidad_tipo VARCHAR(60),
    ADD COLUMN IF NOT EXISTS entidad_id VARCHAR(80),
    ADD COLUMN IF NOT EXISTS entidad_nombre VARCHAR(180),
    ADD COLUMN IF NOT EXISTS resumen VARCHAR(500);
  `.execute(db);

  await sql`
    UPDATE auditoria_seguridad
    SET
      modulo = CASE
        WHEN evento IN (
          'LOGIN_EXITOSO',
          'LOGIN_FALLIDO',
          'LOGIN_BLOQUEADO',
          'CUENTA_BLOQUEADA_FUERZA_BRUTA',
          'LOGIN_CUENTA_INACTIVA',
          'LOGIN_RATE_LIMIT_EXCEDIDO',
          'LOGOUT',
          'PASSWORD_RESTABLECIDA',
          'RECUPERACION_PASSWORD_SOLICITADA'
        ) THEN 'AUTENTICACION'
        WHEN evento IN (
          'ROL_CREADO',
          'ROL_ELIMINADO',
          'PERMISOS_ROL_ACTUALIZADOS',
          'ACCESO_DENEGADO_RBAC'
        ) THEN 'ROLES_PERMISOS'
        WHEN evento LIKE 'TIPO_AFECTACION_%' OR evento LIKE 'CUADRANTE_%' THEN 'CONFIGURACION'
        WHEN evento LIKE 'EMPLEADO_%' OR evento = 'USUARIO_ROL_CAMBIADO' THEN 'PERSONAL'
        WHEN evento LIKE 'RECURSO_%' THEN 'RECURSOS'
        WHEN evento LIKE 'CUADRILLA_%' OR evento LIKE 'PATRULLA_%' THEN 'UNIDADES'
        WHEN evento LIKE 'PUNTO_CRITICO_%' OR evento LIKE 'EVENTO_ATP_%' THEN 'OPERACIONES'
        WHEN evento IN ('INFORME_SENAPRED_EXPORTADO', 'AUDITORIA_EXPORTADA') THEN 'REPORTES'
        ELSE 'SEGURIDAD'
      END,
      accion = CASE
        WHEN evento LIKE 'LOGIN%' OR evento = 'CUENTA_BLOQUEADA_FUERZA_BRUTA' THEN
          CASE
            WHEN evento IN ('LOGIN_BLOQUEADO', 'CUENTA_BLOQUEADA_FUERZA_BRUTA') THEN 'BLOQUEO'
            WHEN evento = 'LOGIN_RATE_LIMIT_EXCEDIDO' THEN 'DENEGADO'
            ELSE 'LOGIN'
          END
        WHEN evento = 'LOGOUT' THEN 'LOGOUT'
        WHEN evento IN ('PASSWORD_RESTABLECIDA', 'RECUPERACION_PASSWORD_SOLICITADA') THEN 'RESTABLECER_PASSWORD'
        WHEN evento = 'PERMISOS_ROL_ACTUALIZADOS' THEN 'CAMBIAR_PERMISOS'
        WHEN evento = 'ACCESO_DENEGADO_RBAC' THEN 'DENEGADO'
        WHEN evento LIKE '%_CREADO' OR evento LIKE '%_CREADA' THEN 'CREAR'
        WHEN evento LIKE '%_ACTUALIZADO' OR evento LIKE '%_ACTUALIZADA' OR evento = 'USUARIO_ROL_CAMBIADO' THEN 'ACTUALIZAR'
        WHEN evento LIKE '%_ELIMINADO' OR evento LIKE '%_ELIMINADA' THEN 'ELIMINAR'
        WHEN evento LIKE '%_DESACTIVADO' OR evento LIKE '%_DESACTIVADA' THEN 'DESACTIVAR'
        WHEN evento LIKE '%_EXPORTADO' OR evento LIKE '%_EXPORTADA' THEN 'EXPORTAR'
        ELSE 'EVENTO'
      END,
      entidad_tipo = CASE
        WHEN evento IN ('ROL_CREADO', 'ROL_ELIMINADO', 'PERMISOS_ROL_ACTUALIZADOS') THEN 'rol'
        WHEN evento LIKE 'TIPO_AFECTACION_%' THEN 'tipo_afectacion'
        WHEN evento LIKE 'CUADRANTE_%' THEN 'cuadrante'
        WHEN evento LIKE 'EMPLEADO_%' OR evento = 'USUARIO_ROL_CAMBIADO' OR evento LIKE 'LOGIN%' OR evento = 'LOGOUT' OR evento LIKE '%PASSWORD%' THEN 'usuario'
        WHEN evento LIKE 'RECURSO_%' THEN 'recurso'
        WHEN evento LIKE 'CUADRILLA_%' THEN 'cuadrilla'
        WHEN evento LIKE 'PATRULLA_%' THEN 'patrulla'
        WHEN evento LIKE 'PUNTO_CRITICO_%' THEN 'punto_critico'
        WHEN evento LIKE 'EVENTO_ATP_%' THEN 'evento_atp'
        ELSE entidad_tipo
      END
    WHERE modulo = 'SEGURIDAD' AND accion = 'EVENTO';
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_creado_en_desc
    ON auditoria_seguridad (creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_modulo_creado_en
    ON auditoria_seguridad (modulo, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_severidad_creado_en
    ON auditoria_seguridad (severidad, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_accion_creado_en
    ON auditoria_seguridad (accion, creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_entidad
    ON auditoria_seguridad (entidad_tipo, entidad_id);
  `.execute(db);

  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'sistema:auditoria:leer',
      'Ver Auditoría del Sistema',
      'Permite consultar, filtrar y exportar el registro de auditoría de cambios y accesos en Configuración del Sistema',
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
      AND p.codigo IN ('sistema:auditoria:leer', 'dashboard:estadisticas:leer')
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso WHERE codigo = 'sistema:auditoria:leer'
    );
  `.execute(db);

  await sql`
    DELETE FROM rol_permiso
    WHERE rol_id IN (
      SELECT id FROM rol
      WHERE codigo = 'ADMIN'
         OR nombre = 'Administrador'
         OR id = '20000000-0000-4000-8000-000000000001'::uuid
    )
      AND permiso_id IN (
        SELECT id FROM permiso WHERE codigo = 'dashboard:estadisticas:leer'
      );
  `.execute(db);

  await sql`
    DELETE FROM permiso WHERE codigo = 'sistema:auditoria:leer';
  `.execute(db);

  await sql`DROP INDEX IF EXISTS idx_auditoria_seguridad_entidad;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_auditoria_seguridad_accion_creado_en;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_auditoria_seguridad_severidad_creado_en;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_auditoria_seguridad_modulo_creado_en;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_auditoria_seguridad_creado_en_desc;`.execute(db);

  await sql`
    ALTER TABLE auditoria_seguridad
    DROP COLUMN IF EXISTS resumen,
    DROP COLUMN IF EXISTS entidad_nombre,
    DROP COLUMN IF EXISTS entidad_id,
    DROP COLUMN IF EXISTS entidad_tipo,
    DROP COLUMN IF EXISTS accion,
    DROP COLUMN IF EXISTS modulo;
  `.execute(db);
}
