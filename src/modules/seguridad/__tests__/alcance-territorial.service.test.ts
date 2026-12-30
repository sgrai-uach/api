import { describe, expect, it, vi } from "vitest";
import {
  debeExcluirIncidentesReportados,
  esActorRestringidoACuadrante,
  resolverCuadranteObligatorio,
  validarPertenenciaCuadrante,
} from "../alcance-territorial.service";
import { ForbiddenError } from "../errors";

vi.mock("@/lib/logging/security-logger", () => ({
  registrarAuditoriaSeguridad: vi.fn().mockResolvedValue(undefined),
}));

const CUADRANTE_NORTE = "10000000-0000-4000-8000-000000000001";
const CUADRANTE_SUR = "10000000-0000-4000-8000-000000000002";

describe("alcance-territorial.service", () => {
  it("no restringe a Administradores ni roles globales", async () => {
    const admin = { id: "u1", esAdmin: true, esGlobal: false, cuadranteId: null, permisos: [] };
    const encargado = {
      id: "u2",
      esAdmin: false,
      esGlobal: true,
      cuadranteId: null,
      permisos: ["incidentes:kanban", "incidentes:derivar_cuadrante"],
    };

    expect(esActorRestringidoACuadrante(admin)).toBe(false);
    expect(esActorRestringidoACuadrante(encargado)).toBe(false);
    expect(debeExcluirIncidentesReportados(encargado)).toBe(false);
    expect(await resolverCuadranteObligatorio(encargado, CUADRANTE_SUR)).toBe(CUADRANTE_SUR);
    expect(await resolverCuadranteObligatorio(encargado, undefined)).toBeUndefined();
  });

  it("no restringe como rol web a usuarios exclusivamente de terreno (sgrai-pwa)", () => {
    const patrulla = {
      id: "u3",
      esAdmin: false,
      esGlobal: false,
      cuadranteId: CUADRANTE_NORTE,
      permisos: ["terreno:app:acceder", "misiones:terreno:verificar", "misiones:leer"],
    };

    expect(esActorRestringidoACuadrante(patrulla)).toBe(false);
  });

  it("restringe estrictamente a cualquier rol web no global (Líder de Cuadrante o personalizado)", async () => {
    const liderNorte = {
      id: "u4",
      esAdmin: false,
      esGlobal: false,
      cuadranteId: CUADRANTE_NORTE,
      permisos: ["incidentes:kanban", "misiones:asignar", "solicitudes_apoyo:crear"],
    };

    expect(esActorRestringidoACuadrante(liderNorte)).toBe(true);
    expect(debeExcluirIncidentesReportados(liderNorte)).toBe(true);

    // Impone su cuadrante cuando no se especifica filtro
    expect(await resolverCuadranteObligatorio(liderNorte, undefined)).toBe(CUADRANTE_NORTE);
    // Permite su propio cuadrante
    expect(await resolverCuadranteObligatorio(liderNorte, CUADRANTE_NORTE)).toBe(CUADRANTE_NORTE);
    // Bloquea intento de consultar otro cuadrante (Anti-IDOR)
    await expect(
      resolverCuadranteObligatorio(liderNorte, CUADRANTE_SUR)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Valida pertenencia de entidad concreta
    await expect(
      validarPertenenciaCuadrante(liderNorte, CUADRANTE_NORTE, "el incidente")
    ).resolves.toBeUndefined();
    await expect(
      validarPertenenciaCuadrante(liderNorte, CUADRANTE_SUR, "el incidente")
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      validarPertenenciaCuadrante(liderNorte, null, "el incidente")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rechaza con 403 a un usuario no global sin cuadrante asignado", async () => {
    const sinCuadrante = {
      id: "u5",
      esAdmin: false,
      esGlobal: false,
      cuadranteId: null,
      permisos: ["incidentes:kanban"],
    };

    await expect(resolverCuadranteObligatorio(sinCuadrante, undefined)).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });
});
