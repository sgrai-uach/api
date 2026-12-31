import * as path from "path";
import { promises as fs } from "fs";
import { pathToFileURL } from "url";
import { sql } from "kysely";
import { Migrator, FileMigrationProvider, type MigrationResult } from "kysely/migration";
import { db } from "./index";

export interface MigrateOptions {
  migrationFolder?: string;
  statementTimeoutMs?: number;
  destroyPool?: boolean;
  exitOnError?: boolean;
}

/**
 * Runner oficial de migraciones para sgrai-api utilizando Kysely.
 * Ejecuta de forma ordenada y estricta las migraciones TypeScript de src/lib/db/migrations.
 */
export async function migrateToLatest(options: MigrateOptions = {}) {
  console.log("Ejecutando migraciones Kysely de base de datos...");
  const migrationFolder = options.migrationFolder ?? path.join(__dirname, "migrations");
  const timeoutRaw =
    options.statementTimeoutMs ?? Number(process.env.MIGRATION_STATEMENT_TIMEOUT_MS ?? "0");
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw >= 0 ? Math.floor(timeoutRaw) : 0;
  const destroyPool = options.destroyPool ?? true;
  const exitOnError = options.exitOnError ?? true;

  try {
    await sql.raw(`SET statement_timeout = ${timeoutMs}`).execute(db);

    const migrator = new Migrator({
      db,
      provider: new FileMigrationProvider({
        fs,
        path,
        migrationFolder,
        import: (filePath) => import(pathToFileURL(filePath).href),
      }),
      allowUnorderedMigrations: false,
    });

    const { error, results } = await migrator.migrateToLatest();

    results?.forEach((it: MigrationResult) => {
      if (it.status === "Success") {
        console.log(`[OK] Migración Kysely ejecutada con éxito: "${it.migrationName}"`);
      } else if (it.status === "Error") {
        console.error(`[ERROR] Falló la ejecución de la migración Kysely: "${it.migrationName}"`);
      }
    });

    if (error) {
      console.error("Error al ejecutar migraciones Kysely:", error);
      if (exitOnError) {
        process.exitCode = 1;
      }
      throw error;
    }

    console.log("Todas las migraciones se completaron correctamente.");
    return results ?? [];
  } finally {
    if (destroyPool) {
      await db.destroy();
    }
  }
}

export async function getMigrationsStatus(options: MigrateOptions = {}) {
  const migrationFolder = options.migrationFolder ?? path.join(__dirname, "migrations");
  const destroyPool = options.destroyPool ?? true;
  try {
    const migrator = new Migrator({
      db,
      provider: new FileMigrationProvider({
        fs,
        path,
        migrationFolder,
        import: (filePath) => import(pathToFileURL(filePath).href),
      }),
      allowUnorderedMigrations: false,
    });
    const list = await migrator.getMigrations();
    for (const item of list) {
      const estado = item.executedAt ? `APLICADA (${item.executedAt.toISOString()})` : "PENDIENTE";
      console.log(`- ${item.name}: ${estado}`);
    }
    return list;
  } finally {
    if (destroyPool) {
      await db.destroy();
    }
  }
}

export async function migrateDownStep(options: MigrateOptions = {}) {
  const migrationFolder = options.migrationFolder ?? path.join(__dirname, "migrations");
  const destroyPool = options.destroyPool ?? true;
  const exitOnError = options.exitOnError ?? true;

  try {
    const migrator = new Migrator({
      db,
      provider: new FileMigrationProvider({
        fs,
        path,
        migrationFolder,
        import: (filePath) => import(pathToFileURL(filePath).href),
      }),
      allowUnorderedMigrations: false,
    });
    const { error, results } = await migrator.migrateDown();
    results?.forEach((it: MigrationResult) => {
      if (it.status === "Success") {
        console.log(`[OK] Migración revertida: "${it.migrationName}"`);
      } else if (it.status === "Error") {
        console.error(`[ERROR] Falló reversión de: "${it.migrationName}"`);
      }
    });
    if (error) {
      if (exitOnError) process.exitCode = 1;
      throw error;
    }
    return results ?? [];
  } finally {
    if (destroyPool) {
      await db.destroy();
    }
  }
}

if (process.argv[1]?.includes("migrator")) {
  const arg = process.argv[2];
  if (arg === "--status") {
    getMigrationsStatus().catch(() => process.exit(1));
  } else if (arg === "--down") {
    if (!process.argv.includes("--confirm")) {
      console.error("ERROR: Para revertir una migración debe pasar explícitamente --confirm.");
      process.exit(1);
    }
    migrateDownStep().catch(() => process.exit(1));
  } else {
    migrateToLatest().catch(() => {
      process.exit(1);
    });
  }
}
