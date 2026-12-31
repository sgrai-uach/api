-- Script de inicialización de mínimo privilegio para PostgreSQL (PCG-03 / PCG-06 / PCG-09)
-- Segrega 3 roles sin superusuario:
--   1. sgrai_migrator: propietario/DDL para migraciones Kysely (npm run db:migrate)
--   2. sgrai_app: rol operativo de aplicación con permisos granulares tabla por tabla
--   3. sgrai_maintenance: rol para respaldos lógicos (pg_dump) y retención/ARCO
-- Es idempotente y DEBE re-ejecutarse tras `npm run db:migrate` o `pg_restore` (`npm run db:apply-privileges`).

\set app_user `echo "${POSTGRES_APP_USER:-sgrai_app}"`
\set app_password `echo "${POSTGRES_APP_PASSWORD:-}"`
\set migrator_user `echo "${POSTGRES_MIGRATOR_USER:-sgrai_migrator}"`
\set migrator_password `echo "${POSTGRES_MIGRATOR_PASSWORD:-}"`
\set maint_user `echo "${POSTGRES_MAINTENANCE_USER:-sgrai_maintenance}"`
\set maint_password `echo "${POSTGRES_MAINTENANCE_PASSWORD:-}"`

SELECT set_config('sgrai.app_user', :'app_user', false);
SELECT set_config('sgrai.app_password', :'app_password', false);
SELECT set_config('sgrai.migrator_user', :'migrator_user', false);
SELECT set_config('sgrai.migrator_password', :'migrator_password', false);
SELECT set_config('sgrai.maint_user', :'maint_user', false);
SELECT set_config('sgrai.maint_password', :'maint_password', false);

DO $$
DECLARE
  v_user TEXT := NULLIF(current_setting('sgrai.app_user', true), '');
  v_pass TEXT := NULLIF(current_setting('sgrai.app_password', true), '');
  v_mig_pass TEXT := NULLIF(current_setting('sgrai.migrator_password', true), '');
  v_maint_pass TEXT := NULLIF(current_setting('sgrai.maint_password', true), '');
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'POSTGRES_APP_USER no puede estar vacío.';
  END IF;
  IF v_pass IS NULL OR length(v_pass) < 16 THEN
    RAISE EXCEPTION 'POSTGRES_APP_PASSWORD es obligatorio y debe tener al menos 16 caracteres.';
  END IF;
  IF v_mig_pass IS NOT NULL AND length(v_mig_pass) < 16 THEN
    RAISE EXCEPTION 'POSTGRES_MIGRATOR_PASSWORD debe tener al menos 16 caracteres.';
  END IF;
  IF v_maint_pass IS NOT NULL AND length(v_maint_pass) < 16 THEN
    RAISE EXCEPTION 'POSTGRES_MAINTENANCE_PASSWORD debe tener al menos 16 caracteres.';
  END IF;
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;

-- 1. Crear rol operativo de aplicación (sin superusuario ni DDL)
SELECT format(
  'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
  :'app_user',
  :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')\gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_user')\gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')\gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', :'app_user')\gexec

-- Revocar privilegios previos amplios para garantizar matriz exacta tabla por tabla
SELECT format('REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM %I', :'app_user')\gexec

-- 2. Matriz explícita de mínimo privilegio por tabla para sgrai_app (41 tablas + 2 Kysely)
DO $$
DECLARE
  v_user TEXT := NULLIF(current_setting('sgrai.app_user', true), '');
  v_tbl TEXT;
BEGIN
  -- A) Solo lectura (5 tablas: control de migraciones y catálogos base estáticos)
  FOREACH v_tbl IN ARRAY ARRAY[
    'kysely_migration',
    'kysely_migration_lock',
    'permiso',
    'permiso_implicacion',
    'fuente_incidente'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I', v_tbl, v_user);
    END IF;
  END LOOP;

  -- B) Append-only estricto: SELECT + INSERT (5 tablas: auditoría y bitácoras inmutables)
  FOREACH v_tbl IN ARRAY ARRAY[
    'auditoria_seguridad',
    'auditoria_exportacion_reporte',
    'log_cambios_usuarios',
    'mision_hito',
    'reporte_terreno'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO %I', v_tbl, v_user);
    END IF;
  END LOOP;

  -- C) Operación sin borrado físico: SELECT + INSERT + UPDATE (23 tablas)
  FOREACH v_tbl IN ARRAY ARRAY[
    'usuario',
    'informante',
    'aviso_incidente',
    'incidente',
    'adjunto',
    'recurso',
    'cuadrilla',
    'cuadrilla_personal',
    'cuadrilla_recurso',
    'patrulla_verificadora',
    'mision',
    'notificaciones_mision',
    'notificacion_operativa',
    'solicitud_apoyo_recurso',
    'asignacion_temporal_recurso',
    'evento_atp',
    'prevencion',
    'evento_prevencion',
    'recuperacion',
    'evento_asistencia_social',
    'token_recuperacion_contrasena',
    'rate_limit_buckets',
    'jwt_revocados'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO %I', v_tbl, v_user);
    END IF;
  END LOOP;

  -- D) Operación con DELETE justificado por lógica de negocio: SELECT + INSERT + UPDATE + DELETE (10 tablas)
  FOREACH v_tbl IN ARRAY ARRAY[
    'incidente_relacion',
    'patrulla_personal',
    'personal',
    'evento_atp_cuadrante',
    'evento_prevencion_recurso',
    'recuperacion_recurso',
    'rol_permiso',
    'rol',
    'tipo_incidente',
    'cuadrante'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO %I', v_tbl, v_user);
    END IF;
  END LOOP;
END $$;

-- 3. Rol de migraciones (sgrai_migrator) cuando se provee POSTGRES_MIGRATOR_PASSWORD
DO $$
DECLARE
  v_mig TEXT := NULLIF(current_setting('sgrai.migrator_user', true), '');
  v_mig_pass TEXT := NULLIF(current_setting('sgrai.migrator_password', true), '');
BEGIN
  IF v_mig IS NOT NULL AND v_mig_pass IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_mig) THEN
      EXECUTE format(
        'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
        v_mig, v_mig_pass
      );
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), v_mig);
    EXECUTE format('GRANT USAGE, CREATE ON SCHEMA public TO %I', v_mig);
    EXECUTE format('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO %I', v_mig);
    EXECUTE format('GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO %I', v_mig);
  END IF;
END $$;

-- 4. Rol de respaldo y retención/ARCO (sgrai_maintenance) cuando se provee POSTGRES_MAINTENANCE_PASSWORD
DO $$
DECLARE
  v_maint TEXT := NULLIF(current_setting('sgrai.maint_user', true), '');
  v_maint_pass TEXT := NULLIF(current_setting('sgrai.maint_password', true), '');
  v_tbl TEXT;
BEGIN
  IF v_maint IS NOT NULL AND v_maint_pass IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_maint) THEN
      EXECUTE format(
        'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
        v_maint, v_maint_pass
      );
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), v_maint);
    EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', v_maint);
    EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA public TO %I', v_maint);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', v_maint);

    FOREACH v_tbl IN ARRAY ARRAY[
      'rate_limit_buckets',
      'jwt_revocados',
      'token_recuperacion_contrasena',
      'notificacion_operativa',
      'notificaciones_mision',
      'auditoria_seguridad',
      'log_cambios_usuarios',
      'aviso_incidente',
      'informante',
      'incidente',
      'evento_asistencia_social',
      'recuperacion',
      'usuario'
    ]
    LOOP
      IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
        EXECUTE format('GRANT UPDATE, DELETE ON TABLE public.%I TO %I', v_tbl, v_maint);
      END IF;
    END LOOP;
  END IF;
END $$;
