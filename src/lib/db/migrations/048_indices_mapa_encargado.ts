import { sql, type Kysely } from "kysely";

/**
 * Migración 048: Optimización de índices espaciales y compuestos para las vistas
 * cartográficas del Centro de Incidentes (H19).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Asegurar índices espaciales GiST en incidente y personal
  await sql`
    CREATE INDEX IF NOT EXISTS idx_incidente_ubicacion
      ON incidente USING GIST (ubicacion);
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_personal_ultima_ubicacion
      ON personal USING GIST (ultima_ubicacion);
  `.execute(db);

  // Índice parcial para consultas de incidentes activos en el mapa (incluyendo filtro FIBE y delegación)
  await sql`
    CREATE INDEX IF NOT EXISTS idx_incidente_mapa_activos
      ON incidente (estado, requiere_asistencia_social, delegacion_id)
      WHERE estado IN ('REPORTADO', 'VERIFICANDO', 'EN_ATENCION');
  `.execute(db);

  // Índice parcial para personal con última ubicación registrada
  await sql`
    CREATE INDEX IF NOT EXISTS idx_personal_terreno_con_ubicacion
      ON personal (usuario_id, delegacion_id)
      WHERE ultima_ubicacion IS NOT NULL;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_personal_terreno_con_ubicacion;`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_incidente_mapa_activos;`.execute(db);
}
