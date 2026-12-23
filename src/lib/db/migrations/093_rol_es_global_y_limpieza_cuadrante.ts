import { sql, type Kysely } from "kysely";

/**
 * Migración 093:
 * 1. Agrega `es_global BOOLEAN NOT NULL DEFAULT false` a la tabla `rol`.
 * 2. Marca como globales a los roles `ADMIN`, `SUPERVISOR`, `CALL_CENTER` y `ENCARGADO`.
 * 3. Permite `NULL` en `personal.cuadrante_id` para evitar errores cuando un funcionario global tiene ficha.
 * 4. Desvincula `cuadrante_id` (`NULL`) en `usuario` y `personal` para todos los usuarios con rol global.
 * 5. Recrea la vista `roles` para exponer la nueva columna `es_global`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE rol
      ADD COLUMN IF NOT EXISTS es_global BOOLEAN NOT NULL DEFAULT false;
  `.execute(db);

  await sql`
    UPDATE rol
    SET es_global = true,
        actualizado_en = NOW()
    WHERE codigo IN ('ADMIN', 'SUPERVISOR', 'CALL_CENTER', 'ENCARGADO');
  `.execute(db);

  await sql`
    ALTER TABLE personal
      ALTER COLUMN cuadrante_id DROP NOT NULL;
  `.execute(db);

  await sql`
    UPDATE usuario u
    SET cuadrante_id = NULL,
        actualizado_en = NOW()
    FROM rol r
    WHERE u.rol_id = r.id
      AND r.es_global = true
      AND u.cuadrante_id IS NOT NULL;
  `.execute(db);

  await sql`
    UPDATE personal p
    SET cuadrante_id = NULL,
        actualizado_en = NOW()
    FROM usuario u
    INNER JOIN rol r ON r.id = u.rol_id
    WHERE p.usuario_id = u.id
      AND r.es_global = true
      AND p.cuadrante_id IS NOT NULL;
  `.execute(db);

  await sql`DROP VIEW IF EXISTS roles;`.execute(db);
  await sql`CREATE VIEW roles AS SELECT * FROM rol;`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP VIEW IF EXISTS roles;`.execute(db);
  await sql`ALTER TABLE rol DROP COLUMN IF EXISTS es_global;`.execute(db);
  await sql`CREATE VIEW roles AS SELECT * FROM rol;`.execute(db);
}
