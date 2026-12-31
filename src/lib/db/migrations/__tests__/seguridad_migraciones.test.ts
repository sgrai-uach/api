import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(__dirname, "..");

function leerMigraciones() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".ts"))
    .sort()
    .map((archivo) => ({
      archivo,
      contenido: fs.readFileSync(path.join(MIGRATIONS_DIR, archivo), "utf8"),
    }));
}

describe("Regresión de ciberseguridad y pureza en migraciones Kysely (PCG-CIB-001)", () => {
  it("ninguna migración inserta usuarios, credenciales, hashes bcrypt o correos institucionales", () => {
    const migraciones = leerMigraciones();
    expect(migraciones.length).toBeGreaterThanOrEqual(5);

    for (const { archivo, contenido } of migraciones) {
      expect(contenido, `${archivo} contiene INSERT INTO usuario`).not.toMatch(/INSERT\s+INTO\s+usuario\b/i);
      expect(contenido, `${archivo} contiene hash bcrypt embebido`).not.toMatch(/\$2[aby]\$\d{2}\$/);
      expect(contenido, `${archivo} contiene DEFAULT en password_hash`).not.toMatch(/password_hash\s+VARCHAR\([^)]+\)[^,\n]*DEFAULT\s+'/i);
      expect(contenido, `${archivo} contiene correo @valdivia.cl`).not.toMatch(/@valdivia\.cl/i);
      expect(contenido, `${archivo} contiene UUID literal de usuario`).not.toContain("00000000-0000-4000-8000-000000000001");
    }
  });

  it("ninguna migración usa sql.raw, SECURITY DEFINER, md5/sha1, uuid-ossp o roles obsoletos", () => {
    for (const { archivo, contenido } of leerMigraciones()) {
      expect(contenido, `${archivo} usa sql.raw`).not.toContain("sql.raw(");
      expect(contenido, `${archivo} usa SECURITY DEFINER`).not.toMatch(/SECURITY\s+DEFINER/i);
      expect(contenido, `${archivo} usa md5/sha1`).not.toMatch(/\b(md5|sha1)\s*\(/i);
      expect(contenido, `${archivo} usa extensión uuid-ossp`).not.toContain("uuid-ossp");
      expect(contenido, `${archivo} referencia DELEGADO_CUADRILLA`).not.toContain("DELEGADO_CUADRILLA");
      expect(contenido, `${archivo} referencia rol INFORMANTE`).not.toMatch(/['"]INFORMANTE['"]/);
      expect(contenido, `${archivo} referencia rol OBSERVADOR`).not.toMatch(/['"]OBSERVADOR['"]/);
    }
  });

  it("005 define exactamente los 9 roles del sistema con es_sistema = true", () => {
    const m005 = fs.readFileSync(
      path.join(MIGRATIONS_DIR, "005_catalogos_base_y_matriz_rbac.ts"),
      "utf8"
    );
    const rolesEsperados = [
      "ADMIN",
      "CALL_CENTER",
      "ENCARGADO",
      "SUPERVISOR",
      "LIDER_CUADRANTE",
      "PATRULLA_VERIFICADORA",
      "CAPATAZ_CUADRILLA",
      "BRIGADISTA",
      "ASISTENTE_SOCIAL",
    ];
    for (const codigo of rolesEsperados) {
      expect(m005).toContain(`'${codigo}'`);
    }
    // Ningún rol con es_sistema = false en 005
    expect(m005).not.toMatch(/true,\s*false,\s*(true|false)\)/);
  });
});
