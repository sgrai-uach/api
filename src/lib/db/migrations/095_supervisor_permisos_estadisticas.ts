import { sql, type Kysely } from "kysely";

/**
 * Migración 095 — H45: Permiso RBAC `dashboard:estadisticas:leer` para Supervisor e índices analíticos.
 *
 * 1. Registra de forma idempotente el permiso `dashboard:estadisticas:leer` en `permiso`.
 * 2. Asigna `dashboard:estadisticas:leer` al rol `SUPERVISOR` en `rol_permiso`.
 * 3. Crea 3 índices parciales/compuestos para optimizar las agregaciones sobre `recurso`, `incidente` y `mision`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'dashboard:estadisticas:leer',
      'Visualizar Dashboard Estadístico de Gestión',
      'Permite consultar métricas agregadas, tendencias mensuales de incidentes, consumo de inventario y tiempos operativos en el dashboard gerencial',
      'Reportería y Analítica'
    )
    ON CONFLICT (codigo) DO NOTHING;
  `.execute(db);

  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id, asignado_por_id)
    SELECT
      r.id,
      p.id,
      '00000000-0000-4000-8000-000000000001'::uuid
    FROM rol r
    CROSS JOIN permiso p
    WHERE (r.codigo = 'SUPERVISOR' OR r.id = '20000000-0000-4000-8000-000000000010'::uuid)
      AND p.codigo = 'dashboard:estadisticas:leer'
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_recurso_activos_delegacion_estado
    ON recurso (delegacion_id, estado)
    WHERE eliminado_en IS NULL;
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_incidente_creado_en_delegacion_estado
    ON incidente (creado_en DESC, delegacion_id, estado);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_mision_incidente_estado_fechas
    ON mision (incidente_id, estado, fecha_inicio, fecha_cierre)
    WHERE incidente_id IS NOT NULL;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_mision_incidente_estado_fechas;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_incidente_creado_en_delegacion_estado;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_recurso_activos_delegacion_estado;`.execute(db);
}
