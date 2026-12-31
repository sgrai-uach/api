-- Script de inicialización de mínimo privilegio para PostgreSQL (PCG-03 / PCG-06 / PCG-09)
-- Crea el rol operativo `sgrai_app` sin privilegios de superusuario, evitando que
-- la aplicación se conecte como superusuario `postgres` o dueño de esquema en producción.
-- Es idempotente y puede re-ejecutarse tras `npm run db:migrate` o `pg_restore`.

\set app_user `echo "${POSTGRES_APP_USER:-sgrai_app}"`
\set app_password `echo "${POSTGRES_APP_PASSWORD:-}"`

SELECT set_config('sgrai.app_user', :'app_user', false);
SELECT set_config('sgrai.app_password', :'app_password', false);

DO $$
DECLARE
  v_user TEXT := NULLIF(current_setting('sgrai.app_user', true), '');
  v_pass TEXT := NULLIF(current_setting('sgrai.app_password', true), '');
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'POSTGRES_APP_USER no puede estar vacío.';
  END IF;
  IF v_pass IS NULL OR length(v_pass) < 16 THEN
    RAISE EXCEPTION 'POSTGRES_APP_PASSWORD es obligatorio y debe tener al menos 16 caracteres.';
  END IF;
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

SELECT format(
  'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
  :'app_user',
  :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')\gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_user')\gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')\gexec
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', :'app_user')\gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', :'app_user')\gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', :'app_user')\gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I', :'app_user')\gexec

-- Endurecimiento PCG-06 / PCG-09:
-- 1) Tablas de auditoría estrictamente append-only para la app (sin UPDATE/DELETE/TRUNCATE)
-- 2) Tablas de control de migraciones Kysely protegidas contra manipulación desde la app
DO $$
DECLARE
  v_user TEXT := NULLIF(current_setting('sgrai.app_user', true), '');
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['auditoria_seguridad', 'auditoria_exportacion_reporte']
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM %I', v_tbl, v_user);
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO %I', v_tbl, v_user);
    END IF;
  END LOOP;

  FOREACH v_tbl IN ARRAY ARRAY['kysely_migration', 'kysely_migration_lock']
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM %I', v_tbl, v_user);
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I', v_tbl, v_user);
    END IF;
  END LOOP;
END $$;
