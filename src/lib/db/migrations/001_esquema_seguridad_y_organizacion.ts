import { sql, type Kysely } from "kysely";

/**
 * Migración 001 — Esquema fundacional de seguridad, organización territorial y auditoría (PCG-CIB-001 v4.2).
 * Consolida extensión PostGIS, enum estado_operativo, 13 tablas núcleo, constraints bcrypt/email y cero usuarios semilla.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
CREATE EXTENSION IF NOT EXISTS "postgis";
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'estado_operativo') THEN
    CREATE TYPE estado_operativo AS ENUM (
      'disponible',
    'en_mision',
    'en_patrulla',
    'descanso',
    'licencia',
    'inactivo'
    );
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS cuadrante (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(50) NOT NULL,
    nombre character varying(150) NOT NULL,
    codigo_cuadrante character varying(50) GENERATED ALWAYS AS (codigo) STORED,
    nombre_cuadrante character varying(150) GENERATED ALWAYS AS (nombre) STORED,
    direccion character varying(255),
    descripcion text,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    limite geometry(MultiPolygon,4326) DEFAULT NULL::geometry,
    color character varying(7) DEFAULT '#1B6F7D'::character varying NOT NULL,
    textura character varying(30) DEFAULT 'SOLIDO'::character varying NOT NULL,
    CONSTRAINT chk_cuadrante_color_hex CHECK (((color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
    CONSTRAINT chk_cuadrante_limite_valido CHECK (((limite IS NULL) OR st_isvalid(limite))),
    CONSTRAINT chk_cuadrante_textura_valida CHECK (((textura)::text = ANY ((ARRAY['SOLIDO'::character varying, 'DIAGONAL_DER'::character varying, 'DIAGONAL_IZQ'::character varying, 'CUADRICULA'::character varying, 'PUNTOS'::character varying, 'HORIZONTAL'::character varying, 'VERTICAL'::character varying, 'ROMBOS'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrante_codigo_key') THEN
    ALTER TABLE ONLY cuadrante
    ADD CONSTRAINT cuadrante_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrante_nombre_key') THEN
    ALTER TABLE ONLY cuadrante
    ADD CONSTRAINT cuadrante_nombre_key UNIQUE (nombre);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrante_pkey') THEN
    ALTER TABLE ONLY cuadrante
    ADD CONSTRAINT cuadrante_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS rol (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(50) NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion text,
    activo boolean DEFAULT true NOT NULL,
    es_sistema boolean DEFAULT false NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    es_global boolean DEFAULT false NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_codigo_key') THEN
    ALTER TABLE ONLY rol
    ADD CONSTRAINT rol_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_nombre_key') THEN
    ALTER TABLE ONLY rol
    ADD CONSTRAINT rol_nombre_key UNIQUE (nombre);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_pkey') THEN
    ALTER TABLE ONLY rol
    ADD CONSTRAINT rol_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS permiso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(100) NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion text,
    modulo character varying(100) NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'permiso_codigo_key') THEN
    ALTER TABLE ONLY permiso
    ADD CONSTRAINT permiso_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'permiso_pkey') THEN
    ALTER TABLE ONLY permiso
    ADD CONSTRAINT permiso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS permiso_implicacion (
    permiso_padre_id uuid NOT NULL,
    permiso_hijo_id uuid NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT permiso_implicacion_check CHECK ((permiso_padre_id <> permiso_hijo_id))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'permiso_implicacion_pkey') THEN
    ALTER TABLE ONLY permiso_implicacion
    ADD CONSTRAINT permiso_implicacion_pkey PRIMARY KEY (permiso_padre_id, permiso_hijo_id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS rol_permiso (
    rol_id uuid NOT NULL,
    permiso_id uuid NOT NULL,
    asignado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    asignado_por_id uuid
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_rol_permiso') THEN
    ALTER TABLE ONLY rol_permiso
    ADD CONSTRAINT pk_rol_permiso PRIMARY KEY (rol_id, permiso_id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS usuario (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    rut character varying(20) NOT NULL,
    nombres character varying(100) NOT NULL,
    apellidos character varying(100) NOT NULL,
    nombre character varying(255) GENERATED ALWAYS AS (TRIM(BOTH FROM (((nombres)::text || ' '::text) || (apellidos)::text))) STORED,
    email character varying(150) NOT NULL,
    telefono character varying(50),
    password_hash character varying(255) NOT NULL,
    rol_id uuid NOT NULL,
    cuadrante_id uuid,
    activo boolean DEFAULT true NOT NULL,
    ultimo_acceso timestamp with time zone,
    fecha_ingreso date,
    fecha_salida date,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    intentos_fallidos integer DEFAULT 0 NOT NULL,
    bloqueado_hasta timestamp with time zone,
    estado_operativo estado_operativo DEFAULT 'disponible'::estado_operativo NOT NULL,
    token_version integer DEFAULT 1 NOT NULL,
    debe_cambiar_contrasena boolean DEFAULT false NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_email_key') THEN
    ALTER TABLE ONLY usuario
    ADD CONSTRAINT usuario_email_key UNIQUE (email);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_pkey') THEN
    ALTER TABLE ONLY usuario
    ADD CONSTRAINT usuario_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_rut_key') THEN
    ALTER TABLE ONLY usuario
    ADD CONSTRAINT usuario_rut_key UNIQUE (rut);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS personal (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    usuario_id uuid NOT NULL,
    cuadrante_id uuid,
    especialidad character varying(100),
    cargo character varying(100),
    disponible_terreno boolean DEFAULT true NOT NULL,
    ultima_ubicacion geometry(Point,4326),
    ultima_actualizacion_ubicacion timestamp with time zone,
    observaciones text,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'personal_pkey') THEN
    ALTER TABLE ONLY personal
    ADD CONSTRAINT personal_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'personal_usuario_id_key') THEN
    ALTER TABLE ONLY personal
    ADD CONSTRAINT personal_usuario_id_key UNIQUE (usuario_id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS log_cambios_usuarios (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    usuario_modificado_id uuid NOT NULL,
    modificado_por_id uuid,
    campos_modificados jsonb NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'log_cambios_usuarios_pkey') THEN
    ALTER TABLE ONLY log_cambios_usuarios
    ADD CONSTRAINT log_cambios_usuarios_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS token_recuperacion_contrasena (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    usuario_id uuid NOT NULL,
    token_hash character varying(64) NOT NULL,
    expira_en timestamp with time zone NOT NULL,
    usado_en timestamp with time zone,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_token_recuperacion_expiracion CHECK ((expira_en > creado_en))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'token_recuperacion_contrasena_pkey') THEN
    ALTER TABLE ONLY token_recuperacion_contrasena
    ADD CONSTRAINT token_recuperacion_contrasena_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'token_recuperacion_contrasena_token_hash_key') THEN
    ALTER TABLE ONLY token_recuperacion_contrasena
    ADD CONSTRAINT token_recuperacion_contrasena_token_hash_key UNIQUE (token_hash);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS auditoria_seguridad (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    evento character varying(80) NOT NULL,
    severidad character varying(20) DEFAULT 'INFO'::character varying NOT NULL,
    usuario_id uuid,
    ip character varying(64),
    user_agent text,
    ruta character varying(255),
    metodo character varying(16),
    codigo_http integer,
    detalle_json jsonb,
    creado_en timestamp with time zone DEFAULT now() NOT NULL,
    modulo character varying(50) DEFAULT 'SEGURIDAD'::character varying NOT NULL,
    accion character varying(50) DEFAULT 'EVENTO'::character varying NOT NULL,
    entidad_tipo character varying(60),
    entidad_id character varying(80),
    entidad_nombre character varying(180),
    resumen character varying(500)
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_seguridad_pkey') THEN
    ALTER TABLE ONLY auditoria_seguridad
    ADD CONSTRAINT auditoria_seguridad_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS auditoria_exportacion_reporte (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tipo_reporte character varying(50) DEFAULT 'SENAPRED_ALFA_37G'::character varying NOT NULL,
    formato character varying(10) NOT NULL,
    usuario_id uuid NOT NULL,
    fecha_desde date,
    fecha_hasta date,
    cuadrante_id uuid,
    evento_atp_id uuid,
    filtros_aplicados jsonb DEFAULT '{}'::jsonb NOT NULL,
    resumen_metricas jsonb DEFAULT '{}'::jsonb NOT NULL,
    nombre_archivo character varying(255) NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    numero_informe character varying(30),
    anio_informe smallint,
    correlativo_anual integer,
    payload_informe jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT auditoria_exportacion_reporte_formato_check CHECK (((formato)::text = ANY ((ARRAY['PDF'::character varying, 'CSV'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_exportacion_reporte_pkey') THEN
    ALTER TABLE ONLY auditoria_exportacion_reporte
    ADD CONSTRAINT auditoria_exportacion_reporte_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    clave character varying(160) NOT NULL,
    contador integer NOT NULL,
    expira_en timestamp with time zone NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rate_limit_buckets_pkey') THEN
    ALTER TABLE ONLY rate_limit_buckets
    ADD CONSTRAINT rate_limit_buckets_pkey PRIMARY KEY (clave);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS jwt_revocados (
    jti character varying(64) NOT NULL,
    expira_en timestamp with time zone NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jwt_revocados_pkey') THEN
    ALTER TABLE ONLY jwt_revocados
    ADD CONSTRAINT jwt_revocados_pkey PRIMARY KEY (jti);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_usuario_password_hash_bcrypt') THEN
    ALTER TABLE usuario ADD CONSTRAINT chk_usuario_password_hash_bcrypt CHECK (password_hash ~ '^\\$2[aby]\\$(1[0-9]|2[0-9]|3[0-1])\\$.{53}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_usuario_token_version_pos') THEN
    ALTER TABLE usuario ADD CONSTRAINT chk_usuario_token_version_pos CHECK (token_version >= 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_usuario_intentos_fallidos_nonneg') THEN
    ALTER TABLE usuario ADD CONSTRAINT chk_usuario_intentos_fallidos_nonneg CHECK (intentos_fallidos >= 0);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS idx_usuario_email_lower_unique ON usuario (LOWER(TRIM(email)));
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_anio_correlativo ON auditoria_exportacion_reporte USING btree (anio_informe, correlativo_anual DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_creado_en ON auditoria_exportacion_reporte USING btree (creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_evento_atp ON auditoria_exportacion_reporte USING btree (evento_atp_id, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_usuario ON auditoria_exportacion_reporte USING btree (usuario_id, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_accion_creado_en ON auditoria_seguridad USING btree (accion, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_creado_en ON auditoria_seguridad USING btree (creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_creado_en_desc ON auditoria_seguridad USING btree (creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_entidad ON auditoria_seguridad USING btree (entidad_tipo, entidad_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_modulo_creado_en ON auditoria_seguridad USING btree (modulo, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_severidad_creado_en ON auditoria_seguridad USING btree (severidad, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_auditoria_seguridad_usuario_id ON auditoria_seguridad USING btree (usuario_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrante_activo ON cuadrante USING btree (activo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrante_limite ON cuadrante USING gist (limite);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_jwt_revocados_expira_en ON jwt_revocados USING btree (expira_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_log_cambios_usuarios_admin ON log_cambios_usuarios USING btree (modificado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_log_cambios_usuarios_created ON log_cambios_usuarios USING btree (creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_log_cambios_usuarios_usuario ON log_cambios_usuarios USING btree (usuario_modificado_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_permiso_implicacion_hijo ON permiso_implicacion USING btree (permiso_hijo_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_permiso_implicacion_padre ON permiso_implicacion USING btree (permiso_padre_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_permiso_modulo ON permiso USING btree (modulo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_personal_cuadrante_id ON personal USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_personal_disponible_terreno ON personal USING btree (disponible_terreno);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_personal_terreno_con_ubicacion ON personal USING btree (usuario_id, cuadrante_id) WHERE (ultima_ubicacion IS NOT NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_personal_ultima_ubicacion ON personal USING gist (ultima_ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_personal_usuario_id ON personal USING btree (usuario_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_expira_en ON rate_limit_buckets USING btree (expira_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_rol_activo ON rol USING btree (activo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_rol_permiso_permiso ON rol_permiso USING btree (permiso_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_rol_permiso_rol ON rol_permiso USING btree (rol_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_token_rec_expira_en ON token_recuperacion_contrasena USING btree (expira_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_token_rec_usuario_creado ON token_recuperacion_contrasena USING btree (usuario_id, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_usuario_activo ON usuario USING btree (activo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_usuario_bloqueado_hasta ON usuario USING btree (bloqueado_hasta);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_usuario_cuadrante_id ON usuario USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_usuario_estado_operativo ON usuario USING btree (estado_operativo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_usuario_fecha_ingreso ON usuario USING btree (fecha_ingreso);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_usuario_rol_id ON usuario USING btree (rol_id);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_exportacion_reporte_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY auditoria_exportacion_reporte ADD CONSTRAINT auditoria_exportacion_reporte_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_exportacion_reporte_usuario_id_fkey') THEN
    ALTER TABLE ONLY auditoria_exportacion_reporte ADD CONSTRAINT auditoria_exportacion_reporte_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_seguridad_usuario_id_fkey') THEN
    ALTER TABLE ONLY auditoria_seguridad ADD CONSTRAINT auditoria_seguridad_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'log_cambios_usuarios_modificado_por_id_fkey') THEN
    ALTER TABLE ONLY log_cambios_usuarios ADD CONSTRAINT log_cambios_usuarios_modificado_por_id_fkey FOREIGN KEY (modificado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'log_cambios_usuarios_usuario_modificado_id_fkey') THEN
    ALTER TABLE ONLY log_cambios_usuarios ADD CONSTRAINT log_cambios_usuarios_usuario_modificado_id_fkey FOREIGN KEY (usuario_modificado_id) REFERENCES usuario(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'permiso_implicacion_permiso_hijo_id_fkey') THEN
    ALTER TABLE ONLY permiso_implicacion ADD CONSTRAINT permiso_implicacion_permiso_hijo_id_fkey FOREIGN KEY (permiso_hijo_id) REFERENCES permiso(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'permiso_implicacion_permiso_padre_id_fkey') THEN
    ALTER TABLE ONLY permiso_implicacion ADD CONSTRAINT permiso_implicacion_permiso_padre_id_fkey FOREIGN KEY (permiso_padre_id) REFERENCES permiso(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'personal_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY personal ADD CONSTRAINT personal_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'personal_usuario_id_fkey') THEN
    ALTER TABLE ONLY personal ADD CONSTRAINT personal_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_permiso_asignado_por_id_fkey') THEN
    ALTER TABLE ONLY rol_permiso ADD CONSTRAINT rol_permiso_asignado_por_id_fkey FOREIGN KEY (asignado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_permiso_permiso_id_fkey') THEN
    ALTER TABLE ONLY rol_permiso ADD CONSTRAINT rol_permiso_permiso_id_fkey FOREIGN KEY (permiso_id) REFERENCES permiso(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_permiso_rol_id_fkey') THEN
    ALTER TABLE ONLY rol_permiso ADD CONSTRAINT rol_permiso_rol_id_fkey FOREIGN KEY (rol_id) REFERENCES rol(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'token_recuperacion_contrasena_usuario_id_fkey') THEN
    ALTER TABLE ONLY token_recuperacion_contrasena ADD CONSTRAINT token_recuperacion_contrasena_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY usuario ADD CONSTRAINT usuario_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_rol_id_fkey') THEN
    ALTER TABLE ONLY usuario ADD CONSTRAINT usuario_rol_id_fkey FOREIGN KEY (rol_id) REFERENCES rol(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS jwt_revocados CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS rate_limit_buckets CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS auditoria_exportacion_reporte CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS auditoria_seguridad CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS token_recuperacion_contrasena CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS log_cambios_usuarios CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS personal CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS usuario CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS rol_permiso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS permiso_implicacion CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS permiso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS rol CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS cuadrante CASCADE;`.execute(db);
  await sql`DROP TYPE IF EXISTS estado_operativo;`.execute(db);
}
