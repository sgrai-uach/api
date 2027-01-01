import { sql, type Kysely } from "kysely";

/**
 * Migración 004 — Esquema fundacional de eventos ATP, prevención, recuperación, asistencia social (FIBE) y vistas de compatibilidad.
 * La vista `usuarios` omite explícitamente `password_hash` (minimización de exposición de credenciales).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
CREATE TABLE IF NOT EXISTS evento_atp (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(30) NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion text NOT NULL,
    tipo_amenaza character varying(50) NOT NULL,
    nivel_alerta character varying(20) NOT NULL,
    fecha_inicio timestamp with time zone NOT NULL,
    fecha_termino timestamp with time zone NOT NULL,
    estado character varying(20) DEFAULT 'ACTIVO'::character varying NOT NULL,
    creado_por_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    eliminado_en timestamp with time zone,
    eliminado_por_id uuid,
    actualizado_por_id uuid,
    CONSTRAINT evento_atp_estado_valido CHECK (((estado)::text = ANY ((ARRAY['ACTIVO'::character varying, 'FINALIZADO'::character varying, 'CANCELADO'::character varying])::text[]))),
    CONSTRAINT evento_atp_fechas_validas CHECK ((fecha_termino >= fecha_inicio)),
    CONSTRAINT evento_atp_nivel_alerta_valido CHECK (((nivel_alerta)::text = ANY ((ARRAY['VERDE'::character varying, 'AMARILLA'::character varying, 'ROJA'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_codigo_key') THEN
    ALTER TABLE ONLY evento_atp
    ADD CONSTRAINT evento_atp_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_pkey') THEN
    ALTER TABLE ONLY evento_atp
    ADD CONSTRAINT evento_atp_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS evento_atp_cuadrante (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    evento_atp_id uuid NOT NULL,
    cuadrante_id uuid NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_cuadrante_pkey') THEN
    ALTER TABLE ONLY evento_atp_cuadrante
    ADD CONSTRAINT evento_atp_cuadrante_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_cuadrante_unica') THEN
    ALTER TABLE ONLY evento_atp_cuadrante
    ADD CONSTRAINT evento_atp_cuadrante_unica UNIQUE (evento_atp_id, cuadrante_id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS prevencion (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(20) NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion text,
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326),
    cuadrante_id uuid,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipo_riesgo character varying(100),
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    actualizado_en timestamp with time zone,
    actualizado_por_id uuid,
    eliminado_en timestamp with time zone,
    eliminado_por_id uuid,
    creado_por_id uuid
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prevencion_codigo_key') THEN
    ALTER TABLE ONLY prevencion
    ADD CONSTRAINT prevencion_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prevencion_pkey') THEN
    ALTER TABLE ONLY prevencion
    ADD CONSTRAINT prevencion_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS evento_prevencion (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(20) NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion text NOT NULL,
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    estado character varying(50) DEFAULT 'PLANIFICADA'::character varying NOT NULL,
    sector character varying(150),
    direccion_texto character varying(255),
    punto_critico_id uuid,
    cuadrante_id uuid NOT NULL,
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326),
    creado_por_id uuid NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    eliminado_en timestamp with time zone,
    eliminado_por_id uuid,
    evento_atp_id uuid,
    fecha_estimada_fin timestamp with time zone,
    actualizado_por_id uuid,
    cerrado_por_id uuid,
    observaciones_cierre text,
    fecha_cierre timestamp with time zone,
    es_compromiso_cogrid boolean DEFAULT false NOT NULL,
    estado_compromiso_cogrid character varying(30),
    observacion_cogrid text,
    CONSTRAINT chk_evento_prevencion_cogrid_estado CHECK (((estado_compromiso_cogrid IS NULL) OR ((estado_compromiso_cogrid)::text = ANY ((ARRAY['PENDIENTE'::character varying, 'CUMPLIDO'::character varying, 'NO_CUMPLIDO'::character varying])::text[])))),
    CONSTRAINT chk_evento_prevencion_estado CHECK (((estado)::text = ANY ((ARRAY['PLANIFICADA'::character varying, 'EN_EJECUCION'::character varying, 'COMPLETADA'::character varying, 'CANCELADA'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_codigo_key') THEN
    ALTER TABLE ONLY evento_prevencion
    ADD CONSTRAINT evento_prevencion_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_pkey') THEN
    ALTER TABLE ONLY evento_prevencion
    ADD CONSTRAINT evento_prevencion_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS evento_prevencion_recurso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    evento_prevencion_id uuid NOT NULL,
    recurso_id uuid NOT NULL,
    cantidad_asignada integer NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    mision_id uuid,
    cantidad_consumida integer,
    cantidad_devuelta integer,
    devuelto_en timestamp with time zone,
    CONSTRAINT chk_evento_prevencion_recurso_consumida CHECK (((cantidad_consumida >= 0) AND (cantidad_consumida <= cantidad_asignada))),
    CONSTRAINT chk_evento_prevencion_recurso_devuelta CHECK ((cantidad_devuelta >= 0)),
    CONSTRAINT evento_prevencion_recurso_cantidad_asignada_check CHECK ((cantidad_asignada > 0))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_recurso_pkey') THEN
    ALTER TABLE ONLY evento_prevencion_recurso
    ADD CONSTRAINT evento_prevencion_recurso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS recuperacion (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(20) NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion text,
    sector character varying(150) NOT NULL,
    direccion_texto character varying(255),
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    contacto_nombre character varying(150),
    contacto_telefono character varying(50),
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326),
    estado character varying(50) DEFAULT 'PLANIFICADA'::character varying NOT NULL,
    familias_afectadas integer DEFAULT 0 NOT NULL,
    cuadrante_id uuid,
    creado_por_id uuid NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fecha_cierre timestamp with time zone,
    observaciones_cierre text,
    eliminado_en timestamp with time zone,
    fecha_estimada_fin timestamp with time zone,
    actualizado_por_id uuid,
    evento_atp_id uuid,
    cerrado_por_id uuid,
    reporte_patrulla_resumen text,
    reporte_patrulla_consumos jsonb,
    reporte_patrulla_en timestamp with time zone,
    reporte_patrulla_por_id uuid,
    CONSTRAINT recuperacion_familias_afectadas_check CHECK ((familias_afectadas >= 0))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_codigo_key') THEN
    ALTER TABLE ONLY recuperacion
    ADD CONSTRAINT recuperacion_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_pkey') THEN
    ALTER TABLE ONLY recuperacion
    ADD CONSTRAINT recuperacion_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS recuperacion_recurso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    recuperacion_id uuid NOT NULL,
    recurso_id uuid NOT NULL,
    cantidad_asignada integer NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    mision_id uuid,
    cantidad_consumida integer,
    cantidad_devuelta integer,
    devuelto_en timestamp with time zone,
    descontado_de_uso boolean DEFAULT false NOT NULL,
    CONSTRAINT chk_recuperacion_recurso_consumida CHECK (((cantidad_consumida >= 0) AND (cantidad_consumida <= cantidad_asignada))),
    CONSTRAINT chk_recuperacion_recurso_devuelta CHECK ((cantidad_devuelta >= 0)),
    CONSTRAINT recuperacion_recurso_cantidad_asignada_check CHECK ((cantidad_asignada > 0))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_recurso_pkey') THEN
    ALTER TABLE ONLY recuperacion_recurso
    ADD CONSTRAINT recuperacion_recurso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS evento_asistencia_social (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(30) NOT NULL,
    descripcion text NOT NULL,
    tipo_afectacion character varying(50) NOT NULL,
    personas_afectadas integer DEFAULT 0 NOT NULL,
    familias_afectadas integer DEFAULT 0 NOT NULL,
    direccion_texto character varying(255) NOT NULL,
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326) NOT NULL,
    contacto_nombre character varying(150),
    contacto_telefono character varying(50),
    contacto_rut character varying(20),
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    estado character varying(30) DEFAULT 'PENDIENTE'::character varying NOT NULL,
    incidente_id uuid,
    cuadrante_id uuid,
    asistente_social_id uuid,
    creado_por_id uuid NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    eliminado_en timestamp with time zone,
    eliminado_por_id uuid,
    folio_fibe character varying(50),
    nivel_dano_vivienda character varying(30),
    observaciones_fibe text,
    fibe_registrada_en timestamp with time zone,
    fibe_registrada_por_id uuid,
    actualizado_por_id uuid,
    evento_atp_id uuid,
    detalles_evaluacion jsonb,
    asignado_por_id uuid,
    asignado_en timestamp with time zone,
    fecha_cierre timestamp with time zone,
    observaciones_cierre text,
    datos_fibe jsonb,
    CONSTRAINT evento_asistencia_social_familias_afectadas_check CHECK ((familias_afectadas >= 0)),
    CONSTRAINT evento_asistencia_social_personas_afectadas_check CHECK ((personas_afectadas >= 0))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_codigo_key') THEN
    ALTER TABLE ONLY evento_asistencia_social
    ADD CONSTRAINT evento_asistencia_social_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_pkey') THEN
    ALTER TABLE ONLY evento_asistencia_social
    ADD CONSTRAINT evento_asistencia_social_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_actualizado_por ON evento_asistencia_social USING btree (actualizado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_asistente_estado ON evento_asistencia_social USING btree (asistente_social_id, estado) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_creado_en ON evento_asistencia_social USING btree (creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_cuadrante ON evento_asistencia_social USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_estado ON evento_asistencia_social USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_evento_atp ON evento_asistencia_social USING btree (evento_atp_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_incidente ON evento_asistencia_social USING btree (incidente_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_asistencia_social_ubicacion ON evento_asistencia_social USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_actualizado_por ON evento_atp USING btree (actualizado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_codigo ON evento_atp USING btree (codigo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_cuadrante_cuadrante ON evento_atp_cuadrante USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_cuadrante_evento ON evento_atp_cuadrante USING btree (evento_atp_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_eliminado_en ON evento_atp USING btree (eliminado_en) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_estado ON evento_atp USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_atp_fechas ON evento_atp USING btree (fecha_inicio, fecha_termino);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prev_rec_evento ON evento_prevencion_recurso USING btree (evento_prevencion_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prev_rec_recurso ON evento_prevencion_recurso USING btree (recurso_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_activo_eliminado ON evento_prevencion USING btree (activo, eliminado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_actualizado_por ON evento_prevencion USING btree (actualizado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_cerrado_por ON evento_prevencion USING btree (cerrado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_creado_en_desc ON evento_prevencion USING btree (creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_cuadrante ON evento_prevencion USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_estado ON evento_prevencion USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_evento_atp ON evento_prevencion USING btree (evento_atp_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_punto_critico ON evento_prevencion USING btree (punto_critico_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_recurso_mision ON evento_prevencion_recurso USING btree (mision_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_evento_prevencion_ubicacion ON evento_prevencion USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_activo ON prevencion USING btree (activo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_actualizado_por ON prevencion USING btree (actualizado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_creado_por ON prevencion USING btree (creado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_eliminado_en ON prevencion USING btree (eliminado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_eliminado_por ON prevencion USING btree (eliminado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_prioridad ON prevencion USING btree (prioridad);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_prevencion_ubicacion ON prevencion USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_actualizado_por ON recuperacion USING btree (actualizado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_cerrado_por ON recuperacion USING btree (cerrado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_creado_en ON recuperacion USING btree (creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_cuadrante ON recuperacion USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_cuadrante_estado ON recuperacion USING btree (cuadrante_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_eliminado_en ON recuperacion USING btree (eliminado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_estado ON recuperacion USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_evento_atp ON recuperacion USING btree (evento_atp_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_recurso_mision ON recuperacion_recurso USING btree (mision_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_recurso_rec ON recuperacion_recurso USING btree (recuperacion_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_recurso_rec_id ON recuperacion_recurso USING btree (recurso_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recuperacion_ubicacion ON recuperacion USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS uq_evento_asistencia_social_folio_fibe ON evento_asistencia_social USING btree (upper(TRIM(BOTH FROM folio_fibe))) WHERE ((folio_fibe IS NOT NULL) AND (eliminado_en IS NULL));
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS uq_evento_asistencia_social_incidente_activo ON evento_asistencia_social USING btree (incidente_id) WHERE ((incidente_id IS NOT NULL) AND (eliminado_en IS NULL) AND ((estado)::text <> 'DESCARTADO'::text));
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_exportacion_reporte_evento_atp_id_fkey') THEN
    ALTER TABLE ONLY auditoria_exportacion_reporte ADD CONSTRAINT auditoria_exportacion_reporte_evento_atp_id_fkey FOREIGN KEY (evento_atp_id) REFERENCES evento_atp(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_asignado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_asignado_por_id_fkey FOREIGN KEY (asignado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_asistente_social_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_asistente_social_id_fkey FOREIGN KEY (asistente_social_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_creado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_evento_atp_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_evento_atp_id_fkey FOREIGN KEY (evento_atp_id) REFERENCES evento_atp(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_fibe_registrada_por_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_fibe_registrada_por_id_fkey FOREIGN KEY (fibe_registrada_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_asistencia_social_incidente_id_fkey') THEN
    ALTER TABLE ONLY evento_asistencia_social ADD CONSTRAINT evento_asistencia_social_incidente_id_fkey FOREIGN KEY (incidente_id) REFERENCES incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_atp ADD CONSTRAINT evento_atp_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_creado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_atp ADD CONSTRAINT evento_atp_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_cuadrante_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY evento_atp_cuadrante ADD CONSTRAINT evento_atp_cuadrante_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_cuadrante_evento_atp_id_fkey') THEN
    ALTER TABLE ONLY evento_atp_cuadrante ADD CONSTRAINT evento_atp_cuadrante_evento_atp_id_fkey FOREIGN KEY (evento_atp_id) REFERENCES evento_atp(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_atp_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_atp ADD CONSTRAINT evento_atp_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_cerrado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_cerrado_por_id_fkey FOREIGN KEY (cerrado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_creado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_evento_atp_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_evento_atp_id_fkey FOREIGN KEY (evento_atp_id) REFERENCES evento_atp(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_punto_critico_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion ADD CONSTRAINT evento_prevencion_punto_critico_id_fkey FOREIGN KEY (punto_critico_id) REFERENCES prevencion(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_recurso_evento_prevencion_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion_recurso ADD CONSTRAINT evento_prevencion_recurso_evento_prevencion_id_fkey FOREIGN KEY (evento_prevencion_id) REFERENCES evento_prevencion(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_recurso_mision_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion_recurso ADD CONSTRAINT evento_prevencion_recurso_mision_id_fkey FOREIGN KEY (mision_id) REFERENCES mision(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'evento_prevencion_recurso_recurso_id_fkey') THEN
    ALTER TABLE ONLY evento_prevencion_recurso ADD CONSTRAINT evento_prevencion_recurso_recurso_id_fkey FOREIGN KEY (recurso_id) REFERENCES recurso(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_evento_atp_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_evento_atp_id_fkey FOREIGN KEY (evento_atp_id) REFERENCES evento_atp(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_evento_prevencion_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_evento_prevencion_id_fkey FOREIGN KEY (evento_prevencion_id) REFERENCES evento_prevencion(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_prevencion_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_prevencion_id_fkey FOREIGN KEY (prevencion_id) REFERENCES prevencion(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_recuperacion_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_recuperacion_id_fkey FOREIGN KEY (recuperacion_id) REFERENCES recuperacion(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prevencion_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY prevencion ADD CONSTRAINT prevencion_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prevencion_creado_por_id_fkey') THEN
    ALTER TABLE ONLY prevencion ADD CONSTRAINT prevencion_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prevencion_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY prevencion ADD CONSTRAINT prevencion_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prevencion_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY prevencion ADD CONSTRAINT prevencion_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY recuperacion ADD CONSTRAINT recuperacion_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_cerrado_por_id_fkey') THEN
    ALTER TABLE ONLY recuperacion ADD CONSTRAINT recuperacion_cerrado_por_id_fkey FOREIGN KEY (cerrado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_creado_por_id_fkey') THEN
    ALTER TABLE ONLY recuperacion ADD CONSTRAINT recuperacion_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY recuperacion ADD CONSTRAINT recuperacion_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_evento_atp_id_fkey') THEN
    ALTER TABLE ONLY recuperacion ADD CONSTRAINT recuperacion_evento_atp_id_fkey FOREIGN KEY (evento_atp_id) REFERENCES evento_atp(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_recurso_mision_id_fkey') THEN
    ALTER TABLE ONLY recuperacion_recurso ADD CONSTRAINT recuperacion_recurso_mision_id_fkey FOREIGN KEY (mision_id) REFERENCES mision(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_recurso_recuperacion_id_fkey') THEN
    ALTER TABLE ONLY recuperacion_recurso ADD CONSTRAINT recuperacion_recurso_recuperacion_id_fkey FOREIGN KEY (recuperacion_id) REFERENCES recuperacion(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_recurso_recurso_id_fkey') THEN
    ALTER TABLE ONLY recuperacion_recurso ADD CONSTRAINT recuperacion_recurso_recurso_id_fkey FOREIGN KEY (recurso_id) REFERENCES recurso(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recuperacion_reporte_patrulla_por_id_fkey') THEN
    ALTER TABLE ONLY recuperacion ADD CONSTRAINT recuperacion_reporte_patrulla_por_id_fkey FOREIGN KEY (reporte_patrulla_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW cuadrilla_integrante AS
 SELECT id,
    cuadrilla_id,
    personal_id,
    asignado_en,
    activo,
    desvinculado_en
   FROM cuadrilla_personal;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW patrulla_integrante AS
 SELECT id,
    patrulla_id,
    personal_id,
    rol_en_patrulla,
    asignado_en
   FROM patrulla_personal;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW eventos_atp_cuadrantes AS
 SELECT id,
    evento_atp_id,
    cuadrante_id,
    creado_en
   FROM evento_atp_cuadrante;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW roles AS
 SELECT id,
    codigo,
    nombre,
    descripcion,
    activo,
    es_sistema,
    creado_en,
    actualizado_en,
    es_global
   FROM rol;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW cuadrantes AS
 SELECT id,
    codigo,
    nombre,
    codigo_cuadrante,
    nombre_cuadrante,
    direccion,
    descripcion,
    activo,
    creado_en,
    actualizado_en,
    limite,
    color,
    textura
   FROM cuadrante;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW rol_permisos AS
 SELECT rol_id,
    permiso_id,
    asignado_en,
    asignado_por_id
   FROM rol_permiso;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW permisos AS
 SELECT id,
    codigo,
    nombre,
    descripcion,
    modulo,
    creado_en
   FROM permiso;
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW avisos_incidentes AS
 SELECT id,
    codigo_seguimiento,
    tipo_afectacion,
    direccion_texto,
    latitud,
    longitud,
    ubicacion,
    descripcion,
    informante_nombre,
    informante_rut,
    informante_telefono,
    origen_reporte,
    estado,
    es_duplicado,
    aviso_original_id,
    motivo_descarte,
    operador_id,
    incidente_id,
    creado_en,
    actualizado_en,
    cuadrante_id,
    cuadrante_manual,
    referencia_ubicacion,
    prioridad_base,
    puntaje_prioridad_base,
    datos_grupo_familiar
   FROM aviso_incidente;
  `.execute(db);

  await sql`
DROP VIEW IF EXISTS usuarios;
CREATE VIEW usuarios AS
SELECT
  id,
  rut,
  nombres,
  apellidos,
  nombre,
  email,
  telefono,
  rol_id,
  cuadrante_id,
  activo,
  ultimo_acceso,
  fecha_ingreso,
  fecha_salida,
  creado_en,
  actualizado_en,
  intentos_fallidos,
  bloqueado_hasta,
  estado_operativo,
  token_version,
  debe_cambiar_contrasena
FROM usuario;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP VIEW IF EXISTS cuadrilla_integrante;`.execute(db);
  await sql`DROP VIEW IF EXISTS patrulla_integrante;`.execute(db);
  await sql`DROP VIEW IF EXISTS eventos_atp_cuadrantes;`.execute(db);
  await sql`DROP VIEW IF EXISTS roles;`.execute(db);
  await sql`DROP VIEW IF EXISTS cuadrantes;`.execute(db);
  await sql`DROP VIEW IF EXISTS rol_permisos;`.execute(db);
  await sql`DROP VIEW IF EXISTS permisos;`.execute(db);
  await sql`DROP VIEW IF EXISTS avisos_incidentes;`.execute(db);
  await sql`DROP VIEW IF EXISTS usuarios;`.execute(db);
  await sql`ALTER TABLE IF EXISTS mision DROP CONSTRAINT IF EXISTS mision_recuperacion_id_fkey;`.execute(db);
  await sql`ALTER TABLE IF EXISTS mision DROP CONSTRAINT IF EXISTS mision_prevencion_id_fkey;`.execute(db);
  await sql`ALTER TABLE IF EXISTS mision DROP CONSTRAINT IF EXISTS mision_evento_prevencion_id_fkey;`.execute(db);
  await sql`ALTER TABLE IF EXISTS incidente DROP CONSTRAINT IF EXISTS incidente_evento_atp_id_fkey;`.execute(db);
  await sql`ALTER TABLE IF EXISTS auditoria_exportacion_reporte DROP CONSTRAINT IF EXISTS auditoria_exportacion_reporte_evento_atp_id_fkey;`.execute(db);
  await sql`DROP TABLE IF EXISTS evento_asistencia_social CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS recuperacion_recurso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS recuperacion CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS evento_prevencion_recurso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS evento_prevencion CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS prevencion CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS evento_atp_cuadrante CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS evento_atp CASCADE;`.execute(db);
}
