import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TIPOS_AFECTACION } from "../../../src/modules/incidentes/aviso-incidente.schema";
import { calcularPrioridadSugerida } from "../../../src/modules/incidentes/prioridad.utils";
import { EVALUACION_CASO_B_H38 } from "../h38";

const API_ROOT = path.resolve(__dirname, "../../..");

function leerSeed(relPath: string): string {
  return fs.readFileSync(path.join(API_ROOT, relPath), "utf8");
}

describe("coherencia transversal de seeds con el estado actual del sistema", () => {
  it("auditoria-sistema.ts usa severidad WARN, entidad reporte_senapred y rol dinámico LIDER_CUADRANTE", () => {
    const content = leerSeed("scripts/seed/auditoria-sistema.ts");

    expect(content).not.toMatch(/["']WARNING["']/);
    expect(content).not.toMatch(/["']reporte_alfa["']/);
    expect(content).not.toContain("20000000-0000-4000-8000-000000000010");
    expect(content).toMatch(/["']WARN["']/);
    expect(content).toMatch(/["']reporte_senapred["']/);
    expect(content).toContain('resolverRol("LIDER_CUADRANTE")');
  });

  it("seed-estados-incidentes.ts mantiene a supervisor@valdivia.cl con alcance global (cuadrante_id = NULL)", () => {
    const content = leerSeed("scripts/seed-estados-incidentes.ts");
    const bloqueSupervisor = content.match(
      /'supervisor@valdivia\.cl'[\s\S]{0,200}\)/
    )?.[0];

    expect(bloqueSupervisor).toBeDefined();
    expect(bloqueSupervisor).toMatch(/\$\{rolSupervisorId\},\s*NULL,/);
  });

  it("callcenter-avisos.ts utiliza únicamente valores válidos de TIPOS_AFECTACION", () => {
    const content = leerSeed("scripts/seed/callcenter-avisos.ts");
    const permitidos = new Set<string>(TIPOS_AFECTACION);
    const encontrados = [
      ...content.matchAll(/tipoAfectacion:\s*["']([^"']+)["']/g),
    ].map((m) => m[1]);

    expect(encontrados.length).toBeGreaterThan(0);
    for (const tipo of encontrados) {
      expect(
        permitidos.has(tipo),
        `Tipo de afectación inválido en callcenter-avisos.ts: '${tipo}'`
      ).toBe(true);
    }
  });

  it("EVALUACION_CASO_B_H38 produce prioridadSugerida ALTA con el motor real de prioridad", () => {
    const resultado = calcularPrioridadSugerida(EVALUACION_CASO_B_H38);
    expect(resultado.prioridadSugerida).toBe("ALTA");
  });

  it("seed/core.ts valida migraciones 094–095 y limpia asignacion_temporal_recurso", () => {
    const content = leerSeed("scripts/seed/core.ts");

    expect(content).toContain("permiso_implicacion");
    expect(content).toContain("cuadrilla_recurso");
    expect(content).toContain("solicitud_apoyo_recurso");
    expect(content).toContain("asignacion_temporal_recurso");
    expect(content).toContain("notificacion_operativa");
    expect(content).toContain("terreno:app:acceder");
    expect(content).toContain("asistencia_social:asignable");
    expect(content).toContain("solicitudes_apoyo:gestionar");
    expect(content).toContain(
      'executor.deleteFrom("asignacion_temporal_recurso").where("recurso_id"'
    );
    expect(content).toContain(
      'executor.deleteFrom("asignacion_temporal_recurso").where("incidente_id"'
    );
  });

  it("h46.ts usa reportes VERIFICACION_CIERRE y patrulla propia", () => {
    const content = leerSeed("scripts/seed/h46.ts");

    expect(content).not.toContain("'EVALUACION_PRIORIDAD'");
    expect(content).toContain("'VERIFICACION_CIERRE'");
    expect(content).toContain("patrulla.sur.h46@valdivia.cl");
    expect(content).toContain("descontado_de_uso");
  });

  it("seed/index.ts registra usuarios-base como primer módulo y usuarios-qa en tier qa", () => {
    const indexSrc = leerSeed("scripts/seed/index.ts");
    const usuariosBaseSrc = leerSeed("scripts/seed/usuarios-base.ts");

    expect(indexSrc).toContain('id: "usuarios-base"');
    expect(indexSrc).toContain('id: "usuarios-qa"');
    expect(indexSrc.indexOf('id: "usuarios-base"')).toBeLessThan(
      indexSrc.indexOf('id: "roles-globales"')
    );
    expect(usuariosBaseSrc).toContain("cuadranteId: null");
  });

  it("ningún script de seed referencia DELEGADO_CUADRILLA", () => {
    const archivos = [
      "scripts/seed/index.ts",
      "scripts/seed/core.ts",
      "scripts/seed/h25.ts",
      "scripts/seed/h41.ts",
      "scripts/seed/h46.ts",
      "scripts/seed-estados-incidentes.ts",
      "scripts/seed-eventos-prevencion.ts",
      "scripts/seed-h21.ts",
      "src/lib/db/seed-kanban.ts",
    ];
    for (const archivo of archivos) {
      expect(leerSeed(archivo)).not.toContain('"DELEGADO_CUADRILLA"');
    }
  });
});
