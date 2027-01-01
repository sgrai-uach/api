import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("migrator.ts — configuración estricta de producción", () => {
  const migratorSrc = fs.readFileSync(
    path.resolve(__dirname, "../migrator.ts"),
    "utf8"
  );

  it("deshabilita migraciones desordenadas y no borra historial de kysely_migration", () => {
    expect(migratorSrc).toContain("allowUnorderedMigrations: false");
    expect(migratorSrc).not.toContain("DELETE FROM kysely_migration");
    expect(migratorSrc).not.toContain("reconciliarMigracionesRenumeradas");
  });

  it("configura statement_timeout y garantiza cierre de pool en finally", () => {
    expect(migratorSrc).toContain("SET statement_timeout");
    expect(migratorSrc).toContain("finally");
    expect(migratorSrc).toContain("await db.destroy()");
  });
});
