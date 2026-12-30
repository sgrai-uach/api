import { sql, type Kysely } from "kysely";

/**
 * Migración 094:
 * 1. Crea tabla `permiso_implicacion (permiso_padre_id, permiso_hijo_id)` para modelar
 *    la implicación automática de subpermisos como DAG sin ciclos directos.
 * 2. Inserta los 6 permisos granulares de terreno y elegibilidad operativa:
 *    - `terreno:app:acceder`
 *    - `terreno:patrulla:asignable`
 *    - `terreno:cuadrilla:asignable`
 *    - `terreno:cuadrilla:delegable`
 *    - `terreno:telemetria:transmitir`
 *    - `asistencia_social:asignable`
 * 3. Siembra el grafo de implicaciones de subpermisos (Terreno + pares CRUD transversales).
 * 4. Asigna los permisos correspondientes a `PATRULLA_VERIFICADORA`, `DELEGADO_CUADRILLA`,
 *    `BRIGADISTA` y `ASISTENTE_SOCIAL`, excluyendo los permisos de elegibilidad/terreno de `ADMIN`.
 * 5. Ejecuta backfill transitivo idempotente en `rol_permiso`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Tabla permiso_implicacion
  await sql`
    CREATE TABLE IF NOT EXISTS permiso_implicacion (
      permiso_padre_id UUID NOT NULL REFERENCES permiso(id) ON DELETE CASCADE,
      permiso_hijo_id UUID NOT NULL REFERENCES permiso(id) ON DELETE CASCADE,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (permiso_padre_id, permiso_hijo_id),
      CHECK (permiso_padre_id <> permiso_hijo_id)
    );
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_permiso_implicacion_padre
      ON permiso_implicacion(permiso_padre_id);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_permiso_implicacion_hijo
      ON permiso_implicacion(permiso_hijo_id);
  `.execute(db);

  // 2. Nuevos permisos granulares
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES
      (
        gen_random_uuid(),
        'terreno:app:acceder',
        'Acceder a la Aplicación de Terreno',
        'Habilita el inicio de sesión y acceso operativo a la aplicación móvil de terreno (sgrai-pwa)',
        'Terreno'
      ),
      (
        gen_random_uuid(),
        'terreno:patrulla:asignable',
        'Asignable a Patrulla Verificadora',
        'Permite asignar funcionarios de este rol a una Patrulla Verificadora, habilita ficha operativa de terreno y acceso a terreno',
        'Terreno'
      ),
      (
        gen_random_uuid(),
        'terreno:cuadrilla:asignable',
        'Asignable a Cuadrilla (Dotación)',
        'Permite integrar la dotación operativa de una Cuadrilla, habilita ficha operativa de terreno y acceso a terreno',
        'Terreno'
      ),
      (
        gen_random_uuid(),
        'terreno:cuadrilla:delegable',
        'Elegible como Delegado / Líder de Cuadrilla',
        'Permite designar funcionarios de este rol como Delegado o Líder de Cuadrilla e incluye automáticamente permisos de ejecución de misiones, reportes y telemetría GPS',
        'Terreno'
      ),
      (
        gen_random_uuid(),
        'terreno:telemetria:transmitir',
        'Transmitir Telemetría GPS',
        'Permite enviar coordenadas GPS en tiempo real desde terreno vía Socket.IO o REST',
        'Terreno'
      ),
      (
        gen_random_uuid(),
        'asistencia_social:asignable',
        'Elegible como Asistente Social',
        'Permite asignar funcionarios de este rol a casos de Asistencia Social / FIBE, habilitar ficha de terreno y mostrarlos en el mapa operativo',
        'Asistencia Social'
      )
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      descripcion = EXCLUDED.descripcion,
      modulo = EXCLUDED.modulo;
  `.execute(db);

  // 3. Grafo de implicaciones (padre -> hijo)
  const relaciones: Array<[string, string]> = [
    // Terreno
    ["terreno:patrulla:asignable", "terreno:app:acceder"],
    ["terreno:patrulla:asignable", "misiones:terreno:verificar"],
    ["terreno:patrulla:asignable", "misiones:leer"],
    ["terreno:patrulla:asignable", "reportes:crear"],
    ["terreno:patrulla:asignable", "terreno:telemetria:transmitir"],

    ["terreno:cuadrilla:delegable", "terreno:cuadrilla:asignable"],
    ["terreno:cuadrilla:delegable", "misiones:terreno:ejecutar"],
    ["terreno:cuadrilla:delegable", "reportes:crear"],
    ["terreno:cuadrilla:delegable", "terreno:telemetria:transmitir"],
    ["terreno:cuadrilla:asignable", "terreno:app:acceder"],
    ["terreno:cuadrilla:asignable", "misiones:leer"],

    ["misiones:terreno:verificar", "misiones:leer"],
    ["misiones:terreno:ejecutar", "misiones:leer"],

    ["asistencia_social:asignable", "asistencia_social:leer"],
    ["asistencia_social:asignable", "terreno:telemetria:transmitir"],

    // Seguridad y Sistema
    ["seguridad:roles:gestionar", "seguridad:roles:leer"],
    ["seguridad:roles:crear", "seguridad:roles:leer"],
    ["seguridad:roles:eliminar", "seguridad:roles:leer"],
    ["sistema:configuracion:editar", "sistema:configuracion:leer"],

    // Personal
    ["personal:crear", "personal:leer"],
    ["personal:editar", "personal:leer"],
    ["personal:gestionar", "personal:leer"],

    // Recursos y Cuadrillas
    ["recursos:crear", "recursos:leer"],
    ["recursos:editar", "recursos:leer"],
    ["recursos:eliminar", "recursos:leer"],
    ["cuadrillas:crear", "cuadrillas:leer"],
    ["cuadrillas:editar", "cuadrillas:leer"],
    ["cuadrillas:eliminar", "cuadrillas:leer"],

    // Puntos Críticos
    ["puntos_criticos:crear", "puntos_criticos:leer"],
    ["puntos_criticos:editar", "puntos_criticos:leer"],
    ["puntos_criticos:eliminar", "puntos_criticos:leer"],

    // Eventos ATP, Prevención, Recuperación, Asistencia Social
    ["eventos_atp:crear", "eventos_atp:leer"],
    ["eventos_atp:editar", "eventos_atp:leer"],
    ["eventos_atp:eliminar", "eventos_atp:leer"],
    ["eventos_atp:vincular", "eventos_atp:leer"],

    ["prevencion:eventos:crear", "prevencion:eventos:leer"],
    ["prevencion:eventos:cerrar", "prevencion:eventos:leer"],

    ["recuperacion:crear", "recuperacion:leer"],
    ["recuperacion:editar", "recuperacion:leer"],
    ["recuperacion:cerrar", "recuperacion:leer"],

    ["asistencia_social:crear", "asistencia_social:leer"],
    ["asistencia_social:fibe:gestionar", "asistencia_social:leer"],
  ];

  for (const [padre, hijo] of relaciones) {
    await sql`
      INSERT INTO permiso_implicacion (permiso_padre_id, permiso_hijo_id)
      SELECT p_padre.id, p_hijo.id
      FROM permiso p_padre
      INNER JOIN permiso p_hijo ON p_hijo.codigo = ${hijo}
      WHERE p_padre.codigo = ${padre}
        AND p_padre.id <> p_hijo.id
      ON CONFLICT DO NOTHING;
    `.execute(db);
  }

  // 4. Asignación a roles canónicos (excluyendo ADMIN de elegibilidad/terreno)
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'PATRULLA_VERIFICADORA'
      AND p.codigo IN ('terreno:patrulla:asignable')
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'DELEGADO_CUADRILLA'
      AND p.codigo IN ('terreno:cuadrilla:delegable')
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'BRIGADISTA'
      AND p.codigo IN ('terreno:cuadrilla:asignable')
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM rol r
    CROSS JOIN permiso p
    WHERE r.codigo = 'ASISTENTE_SOCIAL'
      AND p.codigo IN ('asistencia_social:asignable')
    ON CONFLICT DO NOTHING;
  `.execute(db);

  // 5. Backfill transitivo en rol_permiso para todos los roles existentes
  await sql`
    WITH RECURSIVE implicados AS (
      SELECT rp.rol_id, pi.permiso_hijo_id AS permiso_id, rp.asignado_por_id
      FROM rol_permiso rp
      INNER JOIN permiso_implicacion pi ON pi.permiso_padre_id = rp.permiso_id
      UNION
      SELECT i.rol_id, pi.permiso_hijo_id AS permiso_id, i.asignado_por_id
      FROM implicados i
      INNER JOIN permiso_implicacion pi ON pi.permiso_padre_id = i.permiso_id
    )
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT DISTINCT ON (rol_id, permiso_id) rol_id, permiso_id, asignado_por_id
    FROM implicados
    ORDER BY rol_id, permiso_id, asignado_por_id NULLS LAST
    ON CONFLICT (rol_id, permiso_id) DO NOTHING;
  `.execute(db);

  // Asegurar explícitamente (también tras el backfill) que ADMIN no tenga permisos de elegibilidad ni app de terreno
  await sql`
    DELETE FROM rol_permiso rp
    USING rol r, permiso p
    WHERE rp.rol_id = r.id
      AND rp.permiso_id = p.id
      AND (r.codigo = 'ADMIN' OR r.nombre = 'Administrador')
      AND p.codigo IN (
        'terreno:app:acceder',
        'terreno:patrulla:asignable',
        'terreno:cuadrilla:asignable',
        'terreno:cuadrilla:delegable',
        'asistencia_social:asignable'
      );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS permiso_implicacion;`.execute(db);

  await sql`
    DELETE FROM rol_permiso
    WHERE permiso_id IN (
      SELECT id FROM permiso
      WHERE codigo IN (
        'terreno:app:acceder',
        'terreno:patrulla:asignable',
        'terreno:cuadrilla:asignable',
        'terreno:cuadrilla:delegable',
        'terreno:telemetria:transmitir',
        'asistencia_social:asignable'
      )
    );
  `.execute(db);

  await sql`
    DELETE FROM permiso
    WHERE codigo IN (
      'terreno:app:acceder',
      'terreno:patrulla:asignable',
      'terreno:cuadrilla:asignable',
      'terreno:cuadrilla:delegable',
      'terreno:telemetria:transmitir',
      'asistencia_social:asignable'
    );
  `.execute(db);
}
