-- Script de inicialización de mínimo privilegio para PostgreSQL (PCG-03 / N-15)
-- Crea el rol operativo `sgrai_app` sin privilegios de superusuario, evitando que
-- la aplicación se conecte como superusuario `postgres` o dueño de esquema en producción.

\set app_user `echo "${POSTGRES_APP_USER:-sgrai_app}"`
\set app_password `echo "${POSTGRES_APP_PASSWORD:-}"`

DO $$
DECLARE
  v_user TEXT := NULLIF(current_setting('sgrai.app_user', true), '');
BEGIN
  -- Fallback seguro si no se inyectó vía psql -v
  IF v_user IS NULL THEN
    v_user := 'sgrai_app';
  END IF;
END $$;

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
