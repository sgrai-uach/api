import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
} from "kysely";
import type { Database } from "@/lib/db";
import * as repo from "../incidente-mapa.repository";
import {
  listarIncidentesMapaService,
  normalizarEstadoIncidenteActivo,
} from "../incidente-mapa.service";
import { ListarIncidentesMapaQuerySchema } from "../incidente-mapa.schema";

function crearDbCaptura() {
  const queries: CompiledQuery[] = [];
  class TestDriver extends DummyDriver {
    override async acquireConnection(): Promise<DatabaseConnection> {
      const conn = await super.acquireConnection();
      const orig = conn.executeQuery.bind(conn);
      conn.executeQuery = (q) => {
        queries.push(q);
        return orig(q);
      };
      return conn;
    }
  }
  const db = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new TestDriver(),
      createIntrospector: (instancia) => new PostgresIntrospector(instancia),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, queries };
}

describe("Capa Cartográfica de Incidentes (HU-49)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("debe validar query params de estado, prioridad, delegacionId y bbox", () => {
    expect(
      ListarIncidentesMapaQuerySchema.safeParse({
        estado: "EN_ATENCION",
        prioridad: "CRITICA",
        bbox: "-73.45,-39.90,-73.15,-39.75",
      }).success
    ).toBe(true);

    expect(
      ListarIncidentesMapaQuerySchema.safeParse({ estado: "RESUELTO" }).success
    ).toBe(false);
  });

  it("debe generar consulta SQL con filtro de estados activos, índice GIST bbox y sin datos de informante", async () => {
    const { db, queries } = crearDbCaptura();

    await repo.listarIncidentesMapaRepo(
      {
        bbox: "-73.45,-39.90,-73.15,-39.75",
        delegacionId: "30000000-0000-4000-8000-000000000001",
      },
      db
    );

    const sqlAll = queries.map((q) => q.sql).join("\n");
    expect(sqlAll).toContain("ST_MakeEnvelope(");
    expect(sqlAll).toContain("&&");
    expect(sqlAll).toContain("upper(incidente.estado)");
    expect(sqlAll).toContain("left join lateral");
    expect(sqlAll).not.toContain("informante");
    expect(sqlAll).toContain("limit $");
  });

  it("debe normalizar estado legado 'En Atención' a 'EN_ATENCION' y excluir PII en respuesta", async () => {
    vi.spyOn(repo, "listarIncidentesMapaRepo").mockResolvedValueOnce({
      total: 1,
      filas: [
        {
          id: "a0000000-0000-4000-8000-000000000001",
          codigo: "INC-2026-0001",
          folio: "FOL-2026-0001",
          tipo_incidente_nombre: "Inundación",
          tipo_afectacion: "Anegamiento",
          descripcion: "Agua en calzada",
          direccion_texto: "Av. Picarte 1230",
          latitud: "-39.8256000",
          longitud: "-73.2321000",
          estado: "En Atención",
          prioridad: "ALTA",
          requiere_asistencia_social: false,
          delegacion_id: "30000000-0000-4000-8000-000000000002",
          delegacion_codigo: "DEL_SUR",
          delegacion_nombre: "Delegación Municipal Sur",
          mision_id: "70000000-0000-4000-8000-000000000001",
          mision_codigo: "MIS-2026-0001",
          mision_tipo: "ATENCION_CUADRILLA",
          mision_estado: "EN_CURSO",
          creado_en: new Date("2026-12-01T10:00:00.000Z"),
          actualizado_en: new Date("2026-12-01T10:30:00.000Z"),
        },
      ],
    });

    expect(normalizarEstadoIncidenteActivo("En Atención")).toBe("EN_ATENCION");

    const res = await listarIncidentesMapaService({});
    expect(res.data).toHaveLength(1);
    expect(res.data[0].estado).toBe("EN_ATENCION");
    expect(res.data[0].latitud).toBe(-39.8256);
    expect(res.data[0].misionActiva?.codigo).toBe("MIS-2026-0001");
    expect(res.meta).toEqual({
      total: 1,
      devueltos: 1,
      limite: 2000,
      truncado: false,
    });

    const jsonStr = JSON.stringify(res.data[0]);
    expect(jsonStr).not.toContain("informante");
    expect(jsonStr).not.toContain("telefono");
    expect(jsonStr).not.toContain("rut");
  });

  it("BUG-H51-WEB-01: valida los 6 filtros H51 en ListarIncidentesMapaQuerySchema y rechaza fechas inválidas, rangos > 366 días o búsquedas > 120 chars", () => {
    expect(
      ListarIncidentesMapaQuerySchema.safeParse({
        delegacionId: "30000000-0000-4000-8000-000000000001",
        estado: "VERIFICANDO",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
        busqueda: "  Picarte  ",
      }).success
    ).toBe(true);

    expect(
      ListarIncidentesMapaQuerySchema.safeParse({ fechaDesde: "2026-02-30" }).success
    ).toBe(false);
    expect(
      ListarIncidentesMapaQuerySchema.safeParse({
        fechaDesde: "2026-11-10",
        fechaHasta: "2026-11-01",
      }).success
    ).toBe(false);
    expect(
      ListarIncidentesMapaQuerySchema.safeParse({
        fechaDesde: "2025-01-01",
        fechaHasta: "2026-01-03",
      }).success
    ).toBe(false);
    expect(
      ListarIncidentesMapaQuerySchema.safeParse({
        busqueda: "x".repeat(121),
      }).success
    ).toBe(false);
  });

  it("BUG-H51-WEB-01: genera SQL con evento_atp_id, zona America/Santiago y búsqueda ILIKE sanitizada en conteo y filas", async () => {
    const { db, queries } = crearDbCaptura();

    await repo.listarIncidentesMapaRepo(
      {
        eventoAtpId: "50000000-0000-4000-8000-000000000001",
        fechaDesde: "2026-10-01",
        fechaHasta: "2026-10-31",
        busqueda: "100%_test\\ok",
      },
      db
    );

    expect(queries.length).toBe(2);
    for (const query of queries) {
      expect(query.sql).toContain("evento_atp_id");
      expect(query.sql).toContain("AT TIME ZONE 'America/Santiago'");
      expect(query.sql).toContain("INTERVAL '1 day'");
      expect(query.sql).toContain("ilike");
      expect(query.parameters).toContain("50000000-0000-4000-8000-000000000001");
      expect(query.parameters).toContain("%100\\%\\_test\\\\ok%");
    }
  });
});
