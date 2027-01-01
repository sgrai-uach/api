import { sql, type Kysely } from "kysely";

/**
 * Migración 006: Integridad de Auditoría (PCG-06 / PCG-09)
 * - Cambia FK `log_cambios_usuarios.usuario_modificado_id` de ON DELETE CASCADE a ON DELETE RESTRICT
 *   para impedir la pérdida de trazabilidad histórica ante eliminación de cuentas.
 * - Agrega columna `integrity_hash` en `auditoria_seguridad` para verificación de integridad.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE auditoria_seguridad
    ADD COLUMN IF NOT EXISTS integrity_hash character varying(64);
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'log_cambios_usuarios_usuario_modificado_id_fkey'
          AND table_name = 'log_cambios_usuarios'
      ) THEN
        ALTER TABLE log_cambios_usuarios
        DROP CONSTRAINT log_cambios_usuarios_usuario_modificado_id_fkey;
      END IF;

      ALTER TABLE log_cambios_usuarios
      ADD CONSTRAINT log_cambios_usuarios_usuario_modificado_id_fkey
      FOREIGN KEY (usuario_modificado_id) REFERENCES usuario(id) ON DELETE RESTRICT;
    END $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'log_cambios_usuarios_usuario_modificado_id_fkey'
          AND table_name = 'log_cambios_usuarios'
      ) THEN
        ALTER TABLE log_cambios_usuarios
        DROP CONSTRAINT log_cambios_usuarios_usuario_modificado_id_fkey;
      END IF;

      ALTER TABLE log_cambios_usuarios
      ADD CONSTRAINT log_cambios_usuarios_usuario_modificado_id_fkey
      FOREIGN KEY (usuario_modificado_id) REFERENCES usuario(id) ON DELETE CASCADE;
    END $$;
  `.execute(db);

  await sql`
    ALTER TABLE auditoria_seguridad
    DROP COLUMN IF EXISTS integrity_hash;
  `.execute(db);
}
