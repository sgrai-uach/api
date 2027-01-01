import { sql, type Kysely } from "kysely";

/**
 * Migración 002 — Esquema fundacional de catálogos de incidentes, avisos ciudadanos, incidentes ICS y evidencia.
 * Incluye función trigger trg_incidente_autofill_from_aviso con search_path fijo (public, pg_temp).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
CREATE TABLE IF NOT EXISTS tipo_incidente (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion text,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tipo_incidente_nombre_key') THEN
    ALTER TABLE ONLY tipo_incidente
    ADD CONSTRAINT tipo_incidente_nombre_key UNIQUE (nombre);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tipo_incidente_pkey') THEN
    ALTER TABLE ONLY tipo_incidente
    ADD CONSTRAINT tipo_incidente_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS fuente_incidente (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nombre character varying(50) NOT NULL,
    descripcion text,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fuente_incidente_nombre_key') THEN
    ALTER TABLE ONLY fuente_incidente
    ADD CONSTRAINT fuente_incidente_nombre_key UNIQUE (nombre);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fuente_incidente_pkey') THEN
    ALTER TABLE ONLY fuente_incidente
    ADD CONSTRAINT fuente_incidente_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS informante (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    rut character varying(12),
    nombre character varying(150),
    telefono character varying(20),
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'informante_pkey') THEN
    ALTER TABLE ONLY informante
    ADD CONSTRAINT informante_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS aviso_incidente (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo_seguimiento character varying(20) NOT NULL,
    tipo_afectacion character varying(100) NOT NULL,
    direccion_texto text NOT NULL,
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326) NOT NULL,
    descripcion text,
    informante_nombre character varying(150) NOT NULL,
    informante_rut character varying(12) NOT NULL,
    informante_telefono character varying(20),
    origen_reporte character varying(50) DEFAULT 'CHATBOT'::character varying NOT NULL,
    estado character varying(50) DEFAULT 'PENDIENTE_VERIFICACION'::character varying NOT NULL,
    es_duplicado boolean DEFAULT false NOT NULL,
    aviso_original_id uuid,
    motivo_descarte text,
    operador_id uuid,
    incidente_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cuadrante_id uuid,
    cuadrante_manual character varying(100),
    referencia_ubicacion text,
    prioridad_base character varying(20),
    puntaje_prioridad_base integer,
    datos_grupo_familiar jsonb
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'aviso_incidente_pkey') THEN
    ALTER TABLE ONLY aviso_incidente
    ADD CONSTRAINT aviso_incidente_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS incidente (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    folio character varying(50),
    codigo character varying(50),
    codigo_seguimiento character varying(50),
    informante_id uuid,
    tipo_incidente_id uuid,
    aviso_id uuid,
    tipo_afectacion character varying(100),
    descripcion text,
    direccion_texto text,
    latitud numeric(10,7) NOT NULL,
    longitud numeric(10,7) NOT NULL,
    ubicacion geometry(Point,4326) NOT NULL,
    estado character varying(50) DEFAULT 'REPORTADO'::character varying NOT NULL,
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    requiere_asistencia_social boolean DEFAULT false NOT NULL,
    fuente_origen character varying(50) DEFAULT 'CHATBOT'::character varying NOT NULL,
    asterisk_call_id character varying(100),
    asterisk_caller_phone character varying(30),
    creado_por_id uuid,
    operador_id uuid,
    encargado_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cuadrante_id uuid,
    fuente_incidente_id uuid,
    prioridad_sugerida character varying(20),
    justificacion_prioridad text,
    fecha_cierre timestamp with time zone,
    motivo_no_abordable text,
    evento_atp_id uuid,
    referencia_ubicacion text,
    prioridad_base character varying(20),
    puntaje_prioridad_base integer,
    datos_grupo_familiar jsonb,
    derivado_cuadrante_en timestamp with time zone,
    derivado_por_id uuid,
    CONSTRAINT chk_incidente_prioridad_base CHECK (((prioridad_base IS NULL) OR ((prioridad_base)::text = ANY ((ARRAY['BAJA'::character varying, 'MEDIA'::character varying, 'ALTA'::character varying, 'CRITICA'::character varying])::text[])))),
    CONSTRAINT chk_incidente_prioridad_sugerida CHECK (((prioridad_sugerida IS NULL) OR ((prioridad_sugerida)::text = ANY ((ARRAY['BAJA'::character varying, 'MEDIA'::character varying, 'ALTA'::character varying, 'CRITICA'::character varying])::text[]))))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_codigo_key') THEN
    ALTER TABLE ONLY incidente
    ADD CONSTRAINT incidente_codigo_key UNIQUE (codigo);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_folio_key') THEN
    ALTER TABLE ONLY incidente
    ADD CONSTRAINT incidente_folio_key UNIQUE (folio);
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_pkey') THEN
    ALTER TABLE ONLY incidente
    ADD CONSTRAINT incidente_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS incidente_relacion (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    incidente_origen_id uuid NOT NULL,
    incidente_destino_id uuid NOT NULL,
    tipo_relacion character varying(30) DEFAULT 'RELACIONADO'::character varying NOT NULL,
    observacion text,
    creado_por_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_incidente_relacion_distintos CHECK ((incidente_origen_id <> incidente_destino_id)),
    CONSTRAINT chk_incidente_relacion_tipo CHECK (((tipo_relacion)::text = ANY ((ARRAY['DUPLICADO'::character varying, 'RELACIONADO'::character varying])::text[])))
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_relacion_pkey') THEN
    ALTER TABLE ONLY incidente_relacion
    ADD CONSTRAINT incidente_relacion_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE TABLE IF NOT EXISTS adjunto (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nombre_archivo character varying(255) NOT NULL,
    url character varying(500) NOT NULL,
    tipo_mime character varying(100) NOT NULL,
    tamano_bytes bigint NOT NULL,
    aviso_id uuid,
    incidente_id uuid,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    reporte_terreno_id uuid,
    sha256_hash character varying(64)
);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adjunto_pkey') THEN
    ALTER TABLE ONLY adjunto
    ADD CONSTRAINT adjunto_pkey PRIMARY KEY (id);
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_adjunto_aviso_id ON adjunto USING btree (aviso_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_adjunto_incidente_id ON adjunto USING btree (incidente_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_adjunto_reporte_terreno_id ON adjunto USING btree (reporte_terreno_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_adjunto_sha256_hash ON adjunto USING btree (sha256_hash);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_aviso_incidente_codigo ON aviso_incidente USING btree (codigo_seguimiento);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_aviso_incidente_cuadrante_id ON aviso_incidente USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_aviso_incidente_estado_fecha ON aviso_incidente USING btree (estado, creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_aviso_incidente_tipo_creado ON aviso_incidente USING btree (tipo_afectacion, creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_aviso_incidente_ubicacion ON aviso_incidente USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_aviso_id ON incidente USING btree (aviso_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_codigo_seguimiento ON incidente USING btree (codigo_seguimiento);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_creado_en ON incidente USING btree (creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_creado_en_cuadrante_estado ON incidente USING btree (creado_en DESC, cuadrante_id, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_creado_en_estado ON incidente USING btree (creado_en, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_cuadrante_creado_en_estado ON incidente USING btree (cuadrante_id, creado_en, estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_cuadrante_estado_creado_en ON incidente USING btree (cuadrante_id, estado, creado_en DESC);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_cuadrante_id ON incidente USING btree (cuadrante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_estado ON incidente USING btree (estado);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_evento_atp ON incidente USING btree (evento_atp_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_evento_atp_creado_en ON incidente USING btree (evento_atp_id, creado_en DESC) WHERE (evento_atp_id IS NOT NULL);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_folio ON incidente USING btree (folio);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_fuente_id ON incidente USING btree (fuente_incidente_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_fuente_origen ON incidente USING btree (fuente_origen);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_informante ON incidente USING btree (informante_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_mapa_activos ON incidente USING btree (upper((estado)::text), requiere_asistencia_social, cuadrante_id) WHERE (upper((estado)::text) = ANY (ARRAY['REPORTADO'::text, 'VERIFICANDO'::text, 'EN_ATENCION'::text, 'EN ATENCIÓN'::text, 'EN ATENCION'::text]));
  `.execute(db);

  await sql`
CREATE UNIQUE INDEX IF NOT EXISTS idx_incidente_relacion_par_unico ON incidente_relacion USING btree (LEAST(incidente_origen_id, incidente_destino_id), GREATEST(incidente_origen_id, incidente_destino_id));
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_tipo_creado ON incidente USING btree (tipo_afectacion, creado_en);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_tipo_id ON incidente USING btree (tipo_incidente_id);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_incidente_ubicacion ON incidente USING gist (ubicacion);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_informante_rut ON informante USING btree (rut);
  `.execute(db);

  await sql`
CREATE INDEX IF NOT EXISTS idx_informante_telefono ON informante USING btree (telefono);
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adjunto_aviso_id_fkey') THEN
    ALTER TABLE ONLY adjunto ADD CONSTRAINT adjunto_aviso_id_fkey FOREIGN KEY (aviso_id) REFERENCES aviso_incidente(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adjunto_incidente_id_fkey') THEN
    ALTER TABLE ONLY adjunto ADD CONSTRAINT adjunto_incidente_id_fkey FOREIGN KEY (incidente_id) REFERENCES incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'aviso_incidente_aviso_original_id_fkey') THEN
    ALTER TABLE ONLY aviso_incidente ADD CONSTRAINT aviso_incidente_aviso_original_id_fkey FOREIGN KEY (aviso_original_id) REFERENCES aviso_incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'aviso_incidente_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY aviso_incidente ADD CONSTRAINT aviso_incidente_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'aviso_incidente_operador_id_fkey') THEN
    ALTER TABLE ONLY aviso_incidente ADD CONSTRAINT aviso_incidente_operador_id_fkey FOREIGN KEY (operador_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_aviso_incidente_incidente') THEN
    ALTER TABLE ONLY aviso_incidente ADD CONSTRAINT fk_aviso_incidente_incidente FOREIGN KEY (incidente_id) REFERENCES incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_aviso_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_aviso_id_fkey FOREIGN KEY (aviso_id) REFERENCES aviso_incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_creado_por_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_cuadrante_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_cuadrante_id_fkey FOREIGN KEY (cuadrante_id) REFERENCES cuadrante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_derivado_por_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_derivado_por_id_fkey FOREIGN KEY (derivado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_encargado_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_encargado_id_fkey FOREIGN KEY (encargado_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_fuente_incidente_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_fuente_incidente_id_fkey FOREIGN KEY (fuente_incidente_id) REFERENCES fuente_incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_informante_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_informante_id_fkey FOREIGN KEY (informante_id) REFERENCES informante(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_operador_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_operador_id_fkey FOREIGN KEY (operador_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_relacion_creado_por_id_fkey') THEN
    ALTER TABLE ONLY incidente_relacion ADD CONSTRAINT incidente_relacion_creado_por_id_fkey FOREIGN KEY (creado_por_id) REFERENCES usuario(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_relacion_incidente_destino_id_fkey') THEN
    ALTER TABLE ONLY incidente_relacion ADD CONSTRAINT incidente_relacion_incidente_destino_id_fkey FOREIGN KEY (incidente_destino_id) REFERENCES incidente(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_relacion_incidente_origen_id_fkey') THEN
    ALTER TABLE ONLY incidente_relacion ADD CONSTRAINT incidente_relacion_incidente_origen_id_fkey FOREIGN KEY (incidente_origen_id) REFERENCES incidente(id) ON DELETE CASCADE;
  END IF;
END $$;
  `.execute(db);

  await sql`
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'incidente_tipo_incidente_id_fkey') THEN
    ALTER TABLE ONLY incidente ADD CONSTRAINT incidente_tipo_incidente_id_fkey FOREIGN KEY (tipo_incidente_id) REFERENCES tipo_incidente(id) ON DELETE SET NULL;
  END IF;
END $$;
  `.execute(db);

  await sql`
CREATE OR REPLACE FUNCTION trg_incidente_autofill_from_aviso() RETURNS trigger
    LANGUAGE plpgsql SET search_path = public, pg_temp
    AS $$
    BEGIN
      IF NEW.aviso_id IS NOT NULL THEN
        IF NEW.tipo_afectacion IS NULL THEN
          SELECT tipo_afectacion INTO NEW.tipo_afectacion FROM public.aviso_incidente WHERE id = NEW.aviso_id;
        END IF;
        IF NEW.direccion_texto IS NULL THEN
          SELECT direccion_texto INTO NEW.direccion_texto FROM public.aviso_incidente WHERE id = NEW.aviso_id;
        END IF;
        IF NEW.codigo IS NULL THEN
          NEW.codigo := COALESCE(NEW.folio, 'INC-' || SUBSTRING(NEW.id::text FROM 1 FOR 8));
        END IF;
        IF NEW.codigo_seguimiento IS NULL THEN
          SELECT codigo_seguimiento INTO NEW.codigo_seguimiento FROM public.aviso_incidente WHERE id = NEW.aviso_id;
        END IF;
      END IF;
      
      IF NEW.tipo_afectacion IS NULL THEN
        NEW.tipo_afectacion := 'Emergencia';
      END IF;
      IF NEW.direccion_texto IS NULL THEN
        NEW.direccion_texto := 'Valdivia';
      END IF;
      IF NEW.codigo IS NULL THEN
        NEW.codigo := COALESCE(NEW.folio, 'INC-' || SUBSTRING(NEW.id::text FROM 1 FOR 8));
      END IF;
      
      RETURN NEW;
    END;
    $$;
  `.execute(db);

  await sql`
DROP TRIGGER IF EXISTS trg_incidente_autofill ON incidente;
CREATE TRIGGER trg_incidente_autofill BEFORE INSERT ON incidente FOR EACH ROW EXECUTE FUNCTION trg_incidente_autofill_from_aviso();
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_incidente_autofill ON incidente;`.execute(db);
  await sql`DROP FUNCTION IF EXISTS trg_incidente_autofill_from_aviso();`.execute(db);
  await sql`DROP TABLE IF EXISTS adjunto CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS incidente_relacion CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS incidente CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS aviso_incidente CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS informante CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS fuente_incidente CASCADE;`.execute(db);
  await sql`DROP TABLE IF EXISTS tipo_incidente CASCADE;`.execute(db);
}
