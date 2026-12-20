import { sql, type Kysely } from "kysely";

/**
 * Migración 101 — H46: Permiso RBAC `reportes:senapred:exportar` para Supervisor y Administrador
 * y tabla de auditoría `auditoria_exportacion_reporte`.
 *
 * 1. Registra de forma idempotente el permiso `reportes:senapred:exportar` en `permiso`.
 * 2. Asigna `reportes:senapred:exportar` a los roles `SUPERVISOR` y `ADMIN` en `rol_permiso`.
 * 3. Crea la tabla `auditoria_exportacion_reporte` e índices de consulta por fecha y usuario.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES (
      gen_random_uuid(),
      'reportes:senapred:exportar',
      'Exportar Reporte Oficial SENAPRED (Informe Alfa 37G)',
      'Permite generar y descargar el Informe Alfa 37G consolidado para SENAPRED con registro de auditoría',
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
    WHERE (
      r.codigo IN ('SUPERVISOR', 'ADMIN')
      OR r.id IN (
        '20000000-0000-4000-8000-000000000010'::uuid,
        '20000000-0000-4000-8000-000000000001'::uuid
      )
    )
      AND p.codigo = 'reportes:senapred:exportar'
    ON CONFLICT DO NOTHING;
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS auditoria_exportacion_reporte (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tipo_reporte VARCHAR(50) NOT NULL DEFAULT 'SENAPRED_ALFA_37G',
      formato VARCHAR(10) NOT NULL CHECK (formato IN ('PDF', 'CSV')),
      usuario_id UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
      fecha_desde DATE NOT NULL,
      fecha_hasta DATE NOT NULL,
      delegacion_id UUID NULL REFERENCES delegacion(id) ON DELETE SET NULL,
      evento_atp_id UUID NULL REFERENCES evento_atp(id) ON DELETE SET NULL,
      filtros_aplicados JSONB NOT NULL DEFAULT '{}'::jsonb,
      resumen_metricas JSONB NOT NULL DEFAULT '{}'::jsonb,
      nombre_archivo VARCHAR(255) NOT NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_creado_en
    ON auditoria_exportacion_reporte (creado_en DESC);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_auditoria_exportacion_reporte_usuario
    ON auditoria_exportacion_reporte (usuario_id, creado_en DESC);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_auditoria_exportacion_reporte_usuario;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_auditoria_exportacion_reporte_creado_en;`.execute(db);
  await sql`DROP TABLE IF EXISTS auditoria_exportacion_reporte;`.execute(db);
}
