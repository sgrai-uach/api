import { sql, type Kysely } from "kysely";

/**
 * Migración 003 — Esquema fundacional de recursos COGRID, cuadrillas, patrullas, misiones, reportes y apoyo inter-cuadrante.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
CREATE TABLE IF NOT EXISTS recurso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nombre character varying(255) NOT NULL,
    es_individual boolean DEFAULT false NOT NULL,
    estado character varying(50) DEFAULT 'DISPONIBLE'::character varying NOT NULL,
    cantidad_inventario integer NOT NULL,
    cantidad_en_uso integer DEFAULT 0 NOT NULL,
    cantidad_minima integer DEFAULT 0 NOT NULL,
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326),
    descripcion text,
    detalles jsonb DEFAULT '{}'::jsonb NOT NULL,
    cuadrante_id uuid,
    creado_por_id uuid NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_por_id uuid,
    eliminado_en timestamp with time zone,
    eliminado_por_id uuid,
    clase character varying(100),
    tipo_recurso character varying(100),
    CONSTRAINT recurso_cantidad_en_uso_check CHECK ((cantidad_en_uso >= 0)),
    CONSTRAINT recurso_cantidad_inventario_check CHECK ((cantidad_inventario >= 0)),
    CONSTRAINT recurso_cantidad_minima_check CHECK ((cantidad_minima >= 0))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurso_pkey') THEN
    ALTER TABLE ONLY recurso
    ADD CONSTRAINT recurso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS cuadrilla (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nombre character varying(100) NOT NULL,
    estado character varying(50) DEFAULT 'DISPONIBLE'::character varying NOT NULL,
    cuadrante_id uuid,
    usuario_delegado_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    creado_por_id uuid,
    actualizado_por_id uuid,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    eliminado_en timestamp with time zone,
    eliminado_por_id uuid,
    activo boolean DEFAULT true NOT NULL,
    latitud numeric(10,7) DEFAULT NULL::numeric,
    longitud numeric(10,7) DEFAULT NULL::numeric,
    ubicacion geometry(Point,4326) DEFAULT NULL::geometry,
    ultima_actualizacion_ubicacion timestamp with time zone
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_pkey') THEN
    ALTER TABLE ONLY cuadrilla
    ADD CONSTRAINT cuadrilla_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS cuadrilla_personal (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cuadrilla_id uuid NOT NULL,
    personal_id uuid NOT NULL,
    asignado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    desvinculado_en timestamp with time zone
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_personal_pkey') THEN
    ALTER TABLE ONLY cuadrilla_personal
    ADD CONSTRAINT cuadrilla_personal_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS cuadrilla_recurso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cuadrilla_id uuid NOT NULL,
    recurso_id uuid NOT NULL,
    cantidad_asignada integer NOT NULL,
    asignado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    desvinculado_en timestamp with time zone,
    asignacion_temporal_id uuid,
    CONSTRAINT cuadrilla_recurso_cantidad_asignada_check CHECK ((cantidad_asignada > 0))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_recurso_pkey') THEN
    ALTER TABLE ONLY cuadrilla_recurso
    ADD CONSTRAINT cuadrilla_recurso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS patrulla_verificadora (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nombre character varying(100) NOT NULL,
    estado character varying(50) DEFAULT 'DISPONIBLE'::character varying NOT NULL,
    cuadrante_id uuid,
    usuario_lider_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    latitud numeric(10,7) DEFAULT NULL::numeric,
    longitud numeric(10,7) DEFAULT NULL::numeric,
    ubicacion geometry(Point,4326) DEFAULT NULL::geometry,
    ultima_actualizacion_ubicacion timestamp with time zone,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    eliminado_en timestamp with time zone,
    codigo character varying(50),
    vehiculo_id uuid,
    activo boolean DEFAULT true NOT NULL,
    eliminado_por_id uuid
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_verificadora_pkey') THEN
    ALTER TABLE ONLY patrulla_verificadora
    ADD CONSTRAINT patrulla_verificadora_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS patrulla_personal (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patrulla_id uuid NOT NULL,
    personal_id uuid NOT NULL,
    rol_en_patrulla character varying(50) DEFAULT 'OPERATIVO'::character varying NOT NULL,
    asignado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_personal_pkey') THEN
    ALTER TABLE ONLY patrulla_personal
    ADD CONSTRAINT patrulla_personal_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_patrulla_personal') THEN
    ALTER TABLE ONLY patrulla_personal
    ADD CONSTRAINT uq_patrulla_personal UNIQUE (patrulla_id, personal_id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS mision (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(20) NOT NULL,
    titulo character varying(150) NOT NULL,
    descripcion text,
    tipo_mision character varying(50) NOT NULL,
    estado character varying(50) DEFAULT 'PLANIFICADA'::character varying NOT NULL,
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    justificacion_rechazo text,
    incidente_id uuid,
    prevencion_id uuid,
    cuadrilla_id uuid,
    patrulla_id uuid,
    encargado_id uuid,
    creado_por_id uuid NOT NULL,
    fecha_inicio timestamp with time zone,
    fecha_cierre timestamp with time zone,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    recuperacion_id uuid,
    evento_prevencion_id uuid
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_codigo_key') THEN
    ALTER TABLE ONLY mision
    ADD CONSTRAINT mision_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_pkey') THEN
    ALTER TABLE ONLY mision
    ADD CONSTRAINT mision_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS mision_hito (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    mision_id uuid NOT NULL,
    hito character varying(50) NOT NULL,
    descripcion text NOT NULL,
    registrado_por_id uuid,
    latitud numeric(10,7),
    longitud numeric(10,7),
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    ubicacion geometry(Point,4326),
    metadatos jsonb
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_hito_pkey') THEN
    ALTER TABLE ONLY mision_hito
    ADD CONSTRAINT mision_hito_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS reporte_terreno (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    mision_id uuid NOT NULL,
    evaluador_id uuid NOT NULL,
    resumen_tecnico text NOT NULL,
    acciones_realizadas text,
    requiere_apoyo_adicional boolean DEFAULT false NOT NULL,
    danos_estimados text,
    observaciones text,
    personas_afectadas integer DEFAULT 0 NOT NULL,
    estado_terreno character varying(50) DEFAULT 'FINALIZADO'::character varying NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    version_reporte integer DEFAULT 1 NOT NULL,
    es_rectificacion boolean DEFAULT false NOT NULL,
    prioridad_sugerida character varying(20),
    prioridad_asignada character varying(20),
    justificacion_prioridad text,
    detalles_evaluacion jsonb DEFAULT '{}'::jsonb NOT NULL,
    tipo_reporte character varying(40) DEFAULT 'EVALUACION_PRIORIDAD'::character varying NOT NULL,
    dictamen character varying(30),
    motivo_no_abordable text,
    requiere_asistencia_social boolean DEFAULT false NOT NULL,
    horas_hombre numeric(6,2),
    materiales_consumidos jsonb DEFAULT '[]'::jsonb NOT NULL,
    requiere_cuadrilla_adicional boolean DEFAULT false NOT NULL,
    detalle_apoyo_requerido text,
    CONSTRAINT chk_reporte_terreno_dictamen CHECK (((dictamen IS NULL) OR ((dictamen)::text = ANY ((ARRAY['REQUIERE_CUADRILLA'::character varying, 'NO_ABORDABLE'::character varying])::text[])))),
    CONSTRAINT chk_reporte_terreno_horas_hombre CHECK (((horas_hombre IS NULL) OR (horas_hombre >= (0)::numeric)))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reporte_terreno_pkey') THEN
    ALTER TABLE ONLY reporte_terreno
    ADD CONSTRAINT reporte_terreno_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS notificaciones_mision (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    mision_id uuid NOT NULL,
    patrulla_id uuid,
    estado character varying(30) DEFAULT 'PENDIENTE_ENVIO'::character varying NOT NULL,
    intentos_envio integer DEFAULT 0 NOT NULL,
    creada_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    enviada_at timestamp with time zone,
    recibida_at timestamp with time zone,
    leida_at timestamp with time zone,
    cuadrilla_id uuid,
    CONSTRAINT chk_notificaciones_mision_destinatario CHECK ((((patrulla_id IS NOT NULL) AND (cuadrilla_id IS NULL)) OR ((patrulla_id IS NULL) AND (cuadrilla_id IS NOT NULL)))),
    CONSTRAINT notificaciones_mision_estado_check CHECK (((estado)::text = ANY ((ARRAY['PENDIENTE_ENVIO'::character varying, 'ENVIADA'::character varying, 'RECIBIDA'::character varying, 'LEIDA'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_mision_pkey') THEN
    ALTER TABLE ONLY notificaciones_mision
    ADD CONSTRAINT notificaciones_mision_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS notificacion_operativa (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    usuario_destino_id uuid NOT NULL,
    cuadrante_id uuid,
    tipo character varying(60) NOT NULL,
    titulo character varying(200) NOT NULL,
    mensaje text NOT NULL,
    entidad_tipo character varying(50),
    entidad_id uuid,
    metadatos jsonb DEFAULT '{}'::jsonb NOT NULL,
    leida boolean DEFAULT false NOT NULL,
    leida_en timestamp with time zone,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificacion_operativa_pkey') THEN
    ALTER TABLE ONLY notificacion_operativa
    ADD CONSTRAINT notificacion_operativa_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS solicitud_apoyo_recurso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(30) NOT NULL,
    incidente_id uuid NOT NULL,
    cuadrante_solicitante_id uuid NOT NULL,
    solicitado_por_id uuid NOT NULL,
    clase_recurso character varying(100) NOT NULL,
    tipo_recurso character varying(100) NOT NULL,
    cantidad_solicitada integer NOT NULL,
    urgencia character varying(20) NOT NULL,
    duracion_estimada_horas numeric(6,2),
    justificacion text,
    estado character varying(30) DEFAULT 'PENDIENTE'::character varying NOT NULL,
    resuelto_por_id uuid,
    resuelto_en timestamp with time zone,
    motivo_rechazo text,
    cerrado_por_id uuid,
    cerrado_en timestamp with time zone,
    motivo_cierre character varying(60),
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_solicitud_apoyo_motivo_rechazo CHECK ((((estado)::text <> 'RECHAZADA'::text) OR ((motivo_rechazo IS NOT NULL) AND (char_length(TRIM(BOTH FROM motivo_rechazo)) >= 10)))),
    CONSTRAINT solicitud_apoyo_recurso_cantidad_solicitada_check CHECK ((cantidad_solicitada > 0)),
    CONSTRAINT solicitud_apoyo_recurso_duracion_estimada_horas_check CHECK (((duracion_estimada_horas IS NULL) OR (duracion_estimada_horas > (0)::numeric))),
    CONSTRAINT solicitud_apoyo_recurso_estado_check CHECK (((estado)::text = ANY ((ARRAY['PENDIENTE'::character varying, 'APROBADA'::character varying, 'RECHAZADA'::character varying, 'COMPLETADA'::character varying, 'CANCELADA'::character varying])::text[]))),
    CONSTRAINT solicitud_apoyo_recurso_urgencia_check CHECK (((urgencia)::text = ANY ((ARRAY['BAJA'::character varying, 'MEDIA'::character varying, 'ALTA'::character varying, 'CRITICA'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_codigo_key') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso
    ADD CONSTRAINT solicitud_apoyo_recurso_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_pkey') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso
    ADD CONSTRAINT solicitud_apoyo_recurso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS asignacion_temporal_recurso (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    solicitud_apoyo_id uuid NOT NULL,
    recurso_id uuid NOT NULL,
    incidente_id uuid NOT NULL,
    cuadrante_origen_id uuid,
    cuadrante_destino_id uuid NOT NULL,
    es_consumible boolean DEFAULT false NOT NULL,
    cantidad_asignada integer NOT NULL,
    cantidad_en_cuadrilla integer DEFAULT 0 NOT NULL,
    cantidad_consumida integer DEFAULT 0 NOT NULL,
    cantidad_devuelta integer DEFAULT 0 NOT NULL,
    cuadrilla_id uuid,
    mision_id uuid,
    estado character varying(25) DEFAULT 'ACTIVA'::character varying NOT NULL,
    asignado_por_id uuid NOT NULL,
    asignado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fecha_estimada_retorno timestamp with time zone,
    devuelto_en timestamp with time zone,
    devuelto_por_id uuid,
    observacion_retorno text,
    CONSTRAINT asignacion_temporal_recurso_cantidad_asignada_check CHECK ((cantidad_asignada > 0)),
    CONSTRAINT asignacion_temporal_recurso_cantidad_consumida_check CHECK ((cantidad_consumida >= 0)),
    CONSTRAINT asignacion_temporal_recurso_cantidad_devuelta_check CHECK ((cantidad_devuelta >= 0)),
    CONSTRAINT asignacion_temporal_recurso_cantidad_en_cuadrilla_check CHECK ((cantidad_en_cuadrilla >= 0)),
    CONSTRAINT asignacion_temporal_recurso_estado_check CHECK (((estado)::text = ANY ((ARRAY['ACTIVA'::character varying, 'EN_CUADRILLA'::character varying, 'DEVUELTA'::character varying, 'DEVUELTA_PARCIAL'::character varying, 'CONSUMIDA'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_pkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso
    ADD CONSTRAINT asignacion_temporal_recurso_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_asig_temporal_destino_estado ON asignacion_temporal_recurso USING btree (cuadrante_destino_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_asig_temporal_incidente_estado ON asignacion_temporal_recurso USING btree (incidente_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_asig_temporal_origen_estado ON asignacion_temporal_recurso USING btree (cuadrante_origen_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_asig_temporal_recurso_estado ON asignacion_temporal_recurso USING btree (recurso_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_asig_temporal_solicitud ON asignacion_temporal_recurso USING btree (solicitud_apoyo_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_activo ON cuadrilla USING btree (activo) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_actualizado_en ON cuadrilla USING btree (actualizado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_creado_en_desc ON cuadrilla USING btree (creado_en DESC) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_creado_por ON cuadrilla USING btree (creado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_cuadrante_estado ON cuadrilla USING btree (cuadrante_id, estado) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_cuadrante_id ON cuadrilla USING btree (cuadrante_id) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_eliminado_en ON cuadrilla USING btree (eliminado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_estado ON cuadrilla USING btree (estado) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS idx_cuadrilla_nombre_unique ON cuadrilla USING btree (lower(TRIM(BOTH FROM nombre))) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS idx_cuadrilla_personal_activa ON cuadrilla_personal USING btree (cuadrilla_id, personal_id) WHERE (desvinculado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_personal_cuadrilla ON cuadrilla_personal USING btree (cuadrilla_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_personal_desvinculado_en ON cuadrilla_personal USING btree (desvinculado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_personal_personal ON cuadrilla_personal USING btree (personal_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_recurso_activo ON cuadrilla_recurso USING btree (cuadrilla_id, activo);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_recurso_asig_temporal ON cuadrilla_recurso USING btree (asignacion_temporal_id) WHERE ((asignacion_temporal_id IS NOT NULL) AND (activo = true));
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_recurso_cuadrilla ON cuadrilla_recurso USING btree (cuadrilla_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_recurso_desvinculado_en ON cuadrilla_recurso USING btree (desvinculado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_recurso_recurso ON cuadrilla_recurso USING btree (recurso_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_ubicacion ON cuadrilla USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_cuadrilla_usuario_delegado ON cuadrilla USING btree (usuario_delegado_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_creado_en_desc ON mision USING btree (creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_cuadrilla ON mision USING btree (cuadrilla_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_estado ON mision USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_estado_creado_en ON mision USING btree (estado, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_estado_tipo_creado_en ON mision USING btree (estado, tipo_mision, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_evento_prevencion_id ON mision USING btree (evento_prevencion_id) WHERE (evento_prevencion_id IS NOT NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_hito_creado_en ON mision_hito USING btree (creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_creado_id ON mision_hito USING btree (mision_id, creado_en, id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_id ON mision_hito USING btree (mision_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_hito_ubicacion ON mision_hito USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_incidente_estado_fechas ON mision USING btree (incidente_id, estado, fecha_inicio, fecha_cierre) WHERE (incidente_id IS NOT NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_incidente_id ON mision USING btree (incidente_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_patrulla ON mision USING btree (patrulla_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_prevencion ON mision USING btree (prevencion_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_recuperacion_id ON mision USING btree (recuperacion_id) WHERE (recuperacion_id IS NOT NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_tipo_creado_en ON mision USING btree (tipo_mision, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_mision_tipo_mision ON mision USING btree (tipo_mision);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_notificacion_operativa_usuario_leida ON notificacion_operativa USING btree (usuario_destino_id, leida, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_notificaciones_mision_cuadrilla_estado ON notificaciones_mision USING btree (cuadrilla_id, estado) WHERE (cuadrilla_id IS NOT NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_notificaciones_mision_mision_id ON notificaciones_mision USING btree (mision_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_notificaciones_mision_patrulla_estado ON notificaciones_mision USING btree (patrulla_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_activo ON patrulla_verificadora USING btree (activo);
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS idx_patrulla_codigo_unico ON patrulla_verificadora USING btree (lower((codigo)::text)) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_eliminado_en ON patrulla_verificadora USING btree (eliminado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_eliminado_por ON patrulla_verificadora USING btree (eliminado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_personal_patrulla ON patrulla_personal USING btree (patrulla_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_personal_personal ON patrulla_personal USING btree (personal_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_ubicacion ON patrulla_verificadora USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_patrulla_vehiculo ON patrulla_verificadora USING btree (vehiculo_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_activos_cuadrante_estado ON recurso USING btree (cuadrante_id, estado) WHERE (eliminado_en IS NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_actualizado_por ON recurso USING btree (actualizado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_clase ON recurso USING btree (clase);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_creado_en ON recurso USING btree (creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_cuadrante_id ON recurso USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_detalles ON recurso USING gin (detalles);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_eliminado_en ON recurso USING btree (eliminado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_eliminado_por ON recurso USING btree (eliminado_por_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_estado ON recurso USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_recurso_ubicacion ON recurso USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_reporte_terreno_apoyo_adicional ON reporte_terreno USING btree (mision_id) WHERE (requiere_apoyo_adicional = true);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_reporte_terreno_apoyo_cuadrilla_adicional ON reporte_terreno USING btree (mision_id) WHERE ((requiere_apoyo_adicional = true) AND (requiere_cuadrilla_adicional = true));
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_reporte_terreno_evaluador_id ON reporte_terreno USING btree (evaluador_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_reporte_terreno_mision_id ON reporte_terreno USING btree (mision_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_reporte_terreno_mision_version ON reporte_terreno USING btree (mision_id, version_reporte DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_reporte_terreno_tipo_reporte ON reporte_terreno USING btree (mision_id, tipo_reporte);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_solicitud_apoyo_cuadrante ON solicitud_apoyo_recurso USING btree (cuadrante_solicitante_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_solicitud_apoyo_estado_urgencia ON solicitud_apoyo_recurso USING btree (estado, urgencia, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_solicitud_apoyo_incidente ON solicitud_apoyo_recurso USING btree (incidente_id);
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS uq_reporte_terreno_mision_version ON reporte_terreno USING btree (mision_id, version_reporte);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adjunto_reporte_terreno_id_fkey') THEN
    ALTER TABLE ONLY adjunto ADD CONSTRAINT adjunto_reporte_terreno_id_fkey FOREIGN KEY (reporte_terreno_id) REFERENCES reporte_terreno(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_asignado_por_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_asignado_por_id_fkey FOREIGN KEY (asignado_por_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_cuadrante_destino_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_cuadrante_destino_id_fkey FOREIGN KEY (cuadrante_destino_id) REFERENCES cuadrante(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_cuadrante_origen_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_cuadrante_origen_id_fkey FOREIGN KEY (cuadrante_origen_id) REFERENCES cuadrante(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_cuadrilla_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_cuadrilla_id_fkey FOREIGN KEY (cuadrilla_id) REFERENCES cuadrilla(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_devuelto_por_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_devuelto_por_id_fkey FOREIGN KEY (devuelto_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_incidente_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_incidente_id_fkey FOREIGN KEY (incidente_id) REFERENCES incidente(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_mision_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_mision_id_fkey FOREIGN KEY (mision_id) REFERENCES mision(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_recurso_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_recurso_id_fkey FOREIGN KEY (recurso_id) REFERENCES recurso(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_temporal_recurso_solicitud_apoyo_id_fkey') THEN
    ALTER TABLE ONLY asignacion_temporal_recurso ADD CONSTRAINT asignacion_temporal_recurso_solicitud_apoyo_id_fkey FOREIGN KEY (solicitud_apoyo_id) REFERENCES solicitud_apoyo_recurso(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla ADD CONSTRAINT cuadrilla_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_creado_por_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla ADD CONSTRAINT cuadrilla_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla ADD CONSTRAINT cuadrilla_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla ADD CONSTRAINT cuadrilla_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_personal_cuadrilla_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla_personal ADD CONSTRAINT cuadrilla_personal_cuadrilla_id_fkey FOREIGN KEY (cuadrilla_id) REFERENCES cuadrilla(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_personal_personal_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla_personal ADD CONSTRAINT cuadrilla_personal_personal_id_fkey FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_recurso_asignacion_temporal_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla_recurso ADD CONSTRAINT cuadrilla_recurso_asignacion_temporal_id_fkey FOREIGN KEY (asignacion_temporal_id) REFERENCES asignacion_temporal_recurso(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_recurso_cuadrilla_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla_recurso ADD CONSTRAINT cuadrilla_recurso_cuadrilla_id_fkey FOREIGN KEY (cuadrilla_id) REFERENCES cuadrilla(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_recurso_recurso_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla_recurso ADD CONSTRAINT cuadrilla_recurso_recurso_id_fkey FOREIGN KEY (recurso_id) REFERENCES recurso(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cuadrilla_usuario_delegado_id_fkey') THEN
    ALTER TABLE ONLY cuadrilla ADD CONSTRAINT cuadrilla_usuario_delegado_id_fkey FOREIGN KEY (usuario_delegado_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_creado_por_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_cuadrilla_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_cuadrilla_id_fkey FOREIGN KEY (cuadrilla_id) REFERENCES cuadrilla(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_encargado_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_encargado_id_fkey FOREIGN KEY (encargado_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_hito_mision_id_fkey') THEN
    ALTER TABLE ONLY mision_hito ADD CONSTRAINT mision_hito_mision_id_fkey FOREIGN KEY (mision_id) REFERENCES mision(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_hito_registrado_por_id_fkey') THEN
    ALTER TABLE ONLY mision_hito ADD CONSTRAINT mision_hito_registrado_por_id_fkey FOREIGN KEY (registrado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_incidente_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_incidente_id_fkey FOREIGN KEY (incidente_id) REFERENCES incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mision_patrulla_id_fkey') THEN
    ALTER TABLE ONLY mision ADD CONSTRAINT mision_patrulla_id_fkey FOREIGN KEY (patrulla_id) REFERENCES patrulla_verificadora(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificacion_operativa_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY notificacion_operativa ADD CONSTRAINT notificacion_operativa_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificacion_operativa_usuario_destino_id_fkey') THEN
    ALTER TABLE ONLY notificacion_operativa ADD CONSTRAINT notificacion_operativa_usuario_destino_id_fkey FOREIGN KEY (usuario_destino_id) REFERENCES usuario(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_mision_cuadrilla_id_fkey') THEN
    ALTER TABLE ONLY notificaciones_mision ADD CONSTRAINT notificaciones_mision_cuadrilla_id_fkey FOREIGN KEY (cuadrilla_id) REFERENCES cuadrilla(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_mision_mision_id_fkey') THEN
    ALTER TABLE ONLY notificaciones_mision ADD CONSTRAINT notificaciones_mision_mision_id_fkey FOREIGN KEY (mision_id) REFERENCES mision(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_mision_patrulla_id_fkey') THEN
    ALTER TABLE ONLY notificaciones_mision ADD CONSTRAINT notificaciones_mision_patrulla_id_fkey FOREIGN KEY (patrulla_id) REFERENCES patrulla_verificadora(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_personal_patrulla_id_fkey') THEN
    ALTER TABLE ONLY patrulla_personal ADD CONSTRAINT patrulla_personal_patrulla_id_fkey FOREIGN KEY (patrulla_id) REFERENCES patrulla_verificadora(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_personal_personal_id_fkey') THEN
    ALTER TABLE ONLY patrulla_personal ADD CONSTRAINT patrulla_personal_personal_id_fkey FOREIGN KEY (personal_id) REFERENCES personal(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_verificadora_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY patrulla_verificadora ADD CONSTRAINT patrulla_verificadora_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_verificadora_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY patrulla_verificadora ADD CONSTRAINT patrulla_verificadora_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_verificadora_usuario_lider_id_fkey') THEN
    ALTER TABLE ONLY patrulla_verificadora ADD CONSTRAINT patrulla_verificadora_usuario_lider_id_fkey FOREIGN KEY (usuario_lider_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patrulla_verificadora_vehiculo_id_fkey') THEN
    ALTER TABLE ONLY patrulla_verificadora ADD CONSTRAINT patrulla_verificadora_vehiculo_id_fkey FOREIGN KEY (vehiculo_id) REFERENCES recurso(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurso_actualizado_por_id_fkey') THEN
    ALTER TABLE ONLY recurso ADD CONSTRAINT recurso_actualizado_por_id_fkey FOREIGN KEY (actualizado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurso_creado_por_id_fkey') THEN
    ALTER TABLE ONLY recurso ADD CONSTRAINT recurso_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurso_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY recurso ADD CONSTRAINT recurso_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurso_eliminado_por_id_fkey') THEN
    ALTER TABLE ONLY recurso ADD CONSTRAINT recurso_eliminado_por_id_fkey FOREIGN KEY (eliminado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reporte_terreno_evaluador_id_fkey') THEN
    ALTER TABLE ONLY reporte_terreno ADD CONSTRAINT reporte_terreno_evaluador_id_fkey FOREIGN KEY (evaluador_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reporte_terreno_mision_id_fkey') THEN
    ALTER TABLE ONLY reporte_terreno ADD CONSTRAINT reporte_terreno_mision_id_fkey FOREIGN KEY (mision_id) REFERENCES mision(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_cerrado_por_id_fkey') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso ADD CONSTRAINT solicitud_apoyo_recurso_cerrado_por_id_fkey FOREIGN KEY (cerrado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_cuadrante_solicitante_id_fkey') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso ADD CONSTRAINT solicitud_apoyo_recurso_cuadrante_solicitante_id_fkey FOREIGN KEY (cuadrante_solicitante_id) REFERENCES cuadrante(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_incidente_id_fkey') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso ADD CONSTRAINT solicitud_apoyo_recurso_incidente_id_fkey FOREIGN KEY (incidente_id) REFERENCES incidente(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_resuelto_por_id_fkey') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso ADD CONSTRAINT solicitud_apoyo_recurso_resuelto_por_id_fkey FOREIGN KEY (resuelto_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_apoyo_recurso_solicitado_por_id_fkey') THEN
    ALTER TABLE ONLY solicitud_apoyo_recurso ADD CONSTRAINT solicitud_apoyo_recurso_solicitado_por_id_fkey FOREIGN KEY (solicitado_por_id) REFERENCES usuario(id) ON DELETE RESTRICT;
  END IF;
END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE IF EXISTS adjunto DROP CONSTRAINT IF EXISTS adjunto_reporte_terreno_id_fkey;`.execute(db);
  await sql`DROP TABLE IF EXISTS asignacion_temporal_recurso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS solicitud_apoyo_recurso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS notificacion_operativa CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS notificaciones_mision CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS reporte_terreno CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS mision_hito CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS mision CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS patrulla_personal CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS patrulla_verificadora CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS cuadrilla_recurso CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS cuadrilla_personal CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS cuadrilla CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS recurso CASCADE;`.execute(db);
}
