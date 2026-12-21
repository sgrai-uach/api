import { sql, type Kysely } from "kysely";

/**
 * Migración 085 — Renombramiento de roles, nuevo rol Líder de Cuadrante / Polígono
 * y trazabilidad de derivación al cuadrante en el flujo operativo.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Renombrar roles existentes manteniendo su `codigo` interno
  await sql`
    UPDATE rol
    SET nombre = 'Encargado de Operaciones',
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo = 'ENCARGADO';
  `.execute(db);

  await sql`
    UPDATE rol
    SET nombre = 'Encargado Comunal',
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo = 'SUPERVISOR';
  `.execute(db);

  await sql`
    UPDATE rol
    SET nombre = 'Supervisor / Capataz de Cuadrilla',
        descripcion = 'Supervisor o capataz operativo de cuadrilla en terreno',
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo = 'DELEGADO_CUADRILLA';
  `.execute(db);

  // 2. Insertar rol Líder de Cuadrante / Polígono
  await sql`
    INSERT INTO rol (codigo, nombre, descripcion, activo, es_sistema)
    VALUES (
      'LIDER_CUADRANTE',
      'Líder de Cuadrante / Polígono',
      'Responsable de recibir incidentes derivados a su polígono, despachar patrullas de preevaluación, asignar cuadrillas y gestionar las cuadrillas del polígono',
      true,
      true
    )
    ON CONFLICT (codigo) DO UPDATE
    SET nombre = EXCLUDED.nombre,
        descripcion = EXCLUDED.descripcion,
        activo = true;
  `.execute(db);

  // 3. Asegurar columna delegacion_id en usuario y trazabilidad de derivación en incidente
  await sql`
    ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS delegacion_id UUID NULL REFERENCES delegacion(id) ON DELETE SET NULL;
  `.execute(db);

  await sql`
    ALTER TABLE incidente
    ADD COLUMN IF NOT EXISTS derivado_cuadrante_en TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS derivado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL;
  `.execute(db);

  // 4. Registrar permisos específicos de derivación y gestión de cuadrillas
  await sql`
    INSERT INTO permiso (codigo, nombre, descripcion, modulo)
    VALUES
      ('incidentes:derivar_cuadrante', 'Derivar Incidente a Polígono', 'Permite al Encargado de Operaciones derivar incidentes reportados al polígono correspondiente', 'Incidentes'),
      ('cuadrillas:crear', 'Crear Cuadrillas', 'Permite crear cuadrillas operativas con personal y recursos existentes', 'Recursos y Personal'),
      ('cuadrillas:editar', 'Editar Cuadrillas', 'Permite editar cuadrillas operativas existentes', 'Recursos y Personal'),
      ('cuadrillas:leer', 'Listar Cuadrillas', 'Permite consultar las cuadrillas operativas', 'Recursos y Personal')
    ON CONFLICT (codigo) DO NOTHING;
  `.execute(db);

  // Asignar `incidentes:derivar_cuadrante` a ADMIN y ENCARGADO
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo IN ('ADMIN', 'ENCARGADO')
      AND p.codigo = 'incidentes:derivar_cuadrante'
    ON CONFLICT DO NOTHING;
  `.execute(db);

  // Asignar permisos operativos al Líder de Cuadrante / Polígono y a ADMIN
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'LIDER_CUADRANTE'
      AND p.codigo IN (
        'incidentes:kanban',
        'incidentes:leer',
        'misiones:leer',
        'misiones:asignar',
        'recursos:leer',
        'personal:leer',
        'geolocalizacion:mapa:leer',
        'cuadrillas:crear',
        'cuadrillas:editar',
        'cuadrillas:leer'
      )
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'ADMIN'
      AND p.codigo IN ('cuadrillas:crear', 'cuadrillas:editar', 'cuadrillas:leer')
    ON CONFLICT DO NOTHING;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE incidente
    DROP COLUMN IF EXISTS derivado_por_id,
    DROP COLUMN IF EXISTS derivado_cuadrante_en;
  `.execute(db);
}
