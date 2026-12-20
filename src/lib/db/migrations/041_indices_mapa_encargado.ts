import { sql, type Kysely } from "kysely";

/**
 * Migración 048: Optimización de índices funcionales y parciales para las vistas
 * cartográficas del Centro de Incidentes (H19).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Índice funcional parcial alineado con `upper(incidente.estado)` usado en `listarIncidentesMapaRepo`
  await sql`
    CREATE INDEX IF NOT EXISTS idx_incidente_mapa_activos
      ON incidente ((upper(estado)), requiere_asistencia_social, delegacion_id)
      WHERE upper(estado) IN ('REPORTADO', 'VERIFICANDO', 'EN_ATENCION', 'EN ATENCIÓN', 'EN ATENCION');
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
