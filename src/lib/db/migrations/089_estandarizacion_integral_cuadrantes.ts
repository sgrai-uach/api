import { sql, type Kysely } from "kysely";

/**
 * Migración 089 — Estandarización integral de Cuadrantes, color y textura accesible.
 *
 * Idempotente tanto para bases de datos ya existentes (con tabla `delegacion` /
 * columnas `delegacion_id`) como para bases de datos nuevas creadas desde 001–088:
 * 1. Elimina vistas dependientes antes de renombrar tablas/columnas.
 * 2. Renombra `delegacion` -> `cuadrante`, `evento_atp_delegacion` -> `evento_atp_cuadrante`
 *    y `delegacion_id` -> `cuadrante_id` en todas las tablas dependientes.
 * 3. Agrega `color` (#RRGGBB) y `textura` (patrón SVG accesible para daltonismo).
 * 4. Normaliza códigos `DEL_*` -> `CUA_*`, nombres `Cuadrante ...`, rol `LIDER_CUADRANTE`
 *    y permisos RBAC.
 * 5. Recrea vistas `cuadrantes`, `eventos_atp_cuadrantes`, `usuarios` y `avisos_incidentes`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Eliminar vistas dependientes antes de alterar estructura de tablas base
  await sql`
    DROP VIEW IF EXISTS delegaciones, eventos_atp_delegaciones, cuadrantes, eventos_atp_cuadrantes, usuarios, avisos_incidentes;
  `.execute(db);

  // 2. Transición condicional de tabla/columnas legadas si existen en una BD previa
  await sql`
    DO $$
    DECLARE
      t_name TEXT;
      idx_rec RECORD;
      nuevo_idx TEXT;
      tablas_fk TEXT[] := ARRAY[
        'usuario',
        'personal',
        'recurso',
        'prevencion',
        'patrulla_verificadora',
        'cuadrilla',
        'incidente',
        'aviso_incidente',
        'recuperacion',
        'evento_prevencion',
        'evento_asistencia_social',
        'evento_atp_cuadrante',
        'auditoria_exportacion_reporte'
      ];
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'delegacion' AND table_type = 'BASE TABLE'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'cuadrante' AND table_type = 'BASE TABLE'
      ) THEN
        ALTER TABLE delegacion RENAME TO cuadrante;
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'cuadrante' AND column_name = 'codigo_delegacion'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'cuadrante' AND column_name = 'codigo_cuadrante'
      ) THEN
        ALTER TABLE cuadrante RENAME COLUMN codigo_delegacion TO codigo_cuadrante;
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'cuadrante' AND column_name = 'nombre_delegacion'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'cuadrante' AND column_name = 'nombre_cuadrante'
      ) THEN
        ALTER TABLE cuadrante RENAME COLUMN nombre_delegacion TO nombre_cuadrante;
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'evento_atp_delegacion' AND table_type = 'BASE TABLE'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'evento_atp_cuadrante' AND table_type = 'BASE TABLE'
      ) THEN
        ALTER TABLE evento_atp_delegacion RENAME TO evento_atp_cuadrante;
      END IF;

      FOREACH t_name IN ARRAY tablas_fk LOOP
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = t_name AND column_name = 'delegacion_id'
        ) AND NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = t_name AND column_name = 'cuadrante_id'
        ) THEN
          EXECUTE format('ALTER TABLE %I RENAME COLUMN delegacion_id TO cuadrante_id', t_name);
        END IF;
      END LOOP;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'aviso_incidente' AND column_name = 'delegacion_manual'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'aviso_incidente' AND column_name = 'cuadrante_manual'
      ) THEN
        ALTER TABLE aviso_incidente RENAME COLUMN delegacion_manual TO cuadrante_manual;
      END IF;

      IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_delegacion_limite_valido'
      ) AND NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_cuadrante_limite_valido'
      ) THEN
        ALTER TABLE cuadrante RENAME CONSTRAINT chk_delegacion_limite_valido TO chk_cuadrante_limite_valido;
      END IF;

      IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'evento_atp_delegacion_unica'
      ) AND NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'evento_atp_cuadrante_unica'
      ) THEN
        ALTER TABLE evento_atp_cuadrante RENAME CONSTRAINT evento_atp_delegacion_unica TO evento_atp_cuadrante_unica;
      END IF;

      FOR idx_rec IN
        SELECT indexname
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname LIKE '%delegacion%'
      LOOP
        nuevo_idx := replace(idx_rec.indexname, 'delegacion', 'cuadrante');
        IF NOT EXISTS (
          SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = nuevo_idx
        ) THEN
          EXECUTE format('ALTER INDEX %I RENAME TO %I', idx_rec.indexname, nuevo_idx);
        END IF;
      END LOOP;
    END $$;
  `.execute(db);

  // 3. Columnas de color y textura para accesibilidad visual y daltonismo
  await sql`
    ALTER TABLE cuadrante
    ADD COLUMN IF NOT EXISTS color VARCHAR(7) NOT NULL DEFAULT '#1B6F7D',
    ADD COLUMN IF NOT EXISTS textura VARCHAR(30) NOT NULL DEFAULT 'SOLIDO';
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cuadrante_color_hex') THEN
        ALTER TABLE cuadrante
        ADD CONSTRAINT chk_cuadrante_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$');
      END IF;

      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cuadrante_textura_valida') THEN
        ALTER TABLE cuadrante
        ADD CONSTRAINT chk_cuadrante_textura_valida CHECK (
          textura IN (
            'SOLIDO',
            'DIAGONAL_DER',
            'DIAGONAL_IZQ',
            'CUADRICULA',
            'PUNTOS',
            'HORIZONTAL',
            'VERTICAL',
            'ROMBOS'
          )
        );
      END IF;
    END $$;
  `.execute(db);

  // 4. Normalizar códigos, nombres, colores y texturas por defecto en cuadrantes base
  await sql`
    UPDATE cuadrante
    SET codigo = regexp_replace(codigo, '^DEL_', 'CUA_'),
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo LIKE 'DEL_%'
      AND NOT EXISTS (
        SELECT 1 FROM cuadrante c2 WHERE c2.codigo = regexp_replace(cuadrante.codigo, '^DEL_', 'CUA_')
      );
  `.execute(db);

  await sql`
    UPDATE cuadrante
    SET nombre = regexp_replace(nombre, '^(Delegaci[oó]n|Pol[ií]gono)(\\s+Municipal)?\\s+', 'Cuadrante ', 'i'),
        actualizado_en = CURRENT_TIMESTAMP
    WHERE nombre ~* '^(Delegaci[oó]n|Pol[ií]gono)(\\s+Municipal)?\\s+';
  `.execute(db);

  await sql`
    UPDATE cuadrante
    SET color = CASE codigo
          WHEN 'CUA_NORTE' THEN '#1B6F7D'
          WHEN 'CUA_SUR' THEN '#2E7D32'
          WHEN 'CUA_COSTA' THEN '#0284C7'
          WHEN 'CUA_CALLE_CALLE' THEN '#D97706'
          ELSE color
        END,
        textura = CASE codigo
          WHEN 'CUA_NORTE' THEN 'DIAGONAL_DER'
          WHEN 'CUA_SUR' THEN 'CUADRICULA'
          WHEN 'CUA_COSTA' THEN 'PUNTOS'
          WHEN 'CUA_CALLE_CALLE' THEN 'DIAGONAL_IZQ'
          ELSE textura
        END,
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo IN ('CUA_NORTE', 'CUA_SUR', 'CUA_COSTA', 'CUA_CALLE_CALLE')
      AND color = '#1B6F7D'
      AND textura = 'SOLIDO';
  `.execute(db);

  // 5. Estandarizar rol y permisos a Cuadrante
  await sql`
    UPDATE rol
    SET nombre = 'Líder de Cuadrante',
        descripcion = 'Responsable de recibir incidentes derivados a su cuadrante, despachar patrullas de preevaluación, asignar cuadrillas y gestionar las cuadrillas del cuadrante',
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo = 'LIDER_CUADRANTE';
  `.execute(db);

  await sql`
    UPDATE permiso
    SET nombre = 'Derivar Incidente a Cuadrante',
        descripcion = 'Permite al Encargado de Operaciones derivar incidentes reportados al cuadrante correspondiente'
    WHERE codigo = 'incidentes:derivar_cuadrante';
  `.execute(db);

  await sql`
    UPDATE permiso
    SET descripcion = 'Permite visualizar las capas cartográficas georreferenciadas de incidentes, puntos críticos, recursos, unidades en terreno y límites de cuadrantes.'
    WHERE codigo = 'geolocalizacion:mapa:leer';
  `.execute(db);

  await sql`
    UPDATE permiso
    SET descripcion = 'Permite acceder a la pestaña de Configuración del Sistema y consultar información del sistema, tipos de afectación y cuadrantes'
    WHERE codigo = 'sistema:configuracion:leer';
  `.execute(db);

  await sql`
    UPDATE permiso
    SET descripcion = 'Permite crear, editar y activar/desactivar tipos de afectación y cuadrantes en la configuración del sistema'
    WHERE codigo = 'sistema:configuracion:editar';
  `.execute(db);

  // 6. Recrear vistas actualizadas
  await sql`CREATE OR REPLACE VIEW cuadrantes AS SELECT * FROM cuadrante;`.execute(db);
  await sql`CREATE OR REPLACE VIEW eventos_atp_cuadrantes AS SELECT * FROM evento_atp_cuadrante;`.execute(db);
  await sql`CREATE OR REPLACE VIEW usuarios AS SELECT * FROM usuario;`.execute(db);
  await sql`CREATE OR REPLACE VIEW avisos_incidentes AS SELECT * FROM aviso_incidente;`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE cuadrante
    DROP CONSTRAINT IF EXISTS chk_cuadrante_textura_valida,
    DROP CONSTRAINT IF EXISTS chk_cuadrante_color_hex;
  `.execute(db);

  await sql`
    ALTER TABLE cuadrante
    DROP COLUMN IF EXISTS textura,
    DROP COLUMN IF EXISTS color;
  `.execute(db);
}
