import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/modules/seguridad/errors";
import {
  construirMultiPolygonDesdeCoordenadas,
  extraerCoordenadasDesdeGeoJson,
  TEXTURAS_CUADRANTE,
  type TexturaCuadrante,
} from "@/modules/geolocalizacion/cuadrante-spatial";
import type {
  ActualizarCuadranteInput,
  ActualizarTipoAfectacionInput,
  CrearCuadranteInput,
  CrearTipoAfectacionInput,
  CuadranteConfigItem,
  TipoAfectacionConfigItem,
} from "./schema";

export class SistemaRepository {
  /**
   * Verifica la conectividad con PostgreSQL y obtiene la versión del motor y conteos base.
   */
  async obtenerEstadoBaseDatosYResumen(): Promise<{
    baseDatosOk: boolean;
    motor: string;
    totalRoles: number;
    totalPermisos: number;
    tiposAfectacionActivos: number;
    tiposAfectacionTotales: number;
    cuadrantesActivos: number;
    cuadrantesTotales: number;
  }> {
    let baseDatosOk = false;
    let motor = "PostgreSQL";

    try {
      const versionRes = await sql<{ version: string }>`SELECT version() AS version`.execute(db);
      baseDatosOk = true;
      const rawVersion = versionRes.rows[0]?.version ?? "PostgreSQL";
      motor = rawVersion.split(" on ")[0] || rawVersion;
    } catch {
      return {
        baseDatosOk: false,
        motor: "No disponible",
        totalRoles: 0,
        totalPermisos: 0,
        tiposAfectacionActivos: 0,
        tiposAfectacionTotales: 0,
        cuadrantesActivos: 0,
        cuadrantesTotales: 0,
      };
    }

    const [
      rolesCount,
      permisosCount,
      tiposCount,
      tiposActivosCount,
      cuadrantesCount,
      cuadrantesActivosCount,
    ] = await Promise.all([
      db.selectFrom("rol").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db.selectFrom("permiso").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db.selectFrom("tipo_incidente").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db
        .selectFrom("tipo_incidente")
        .select(sql<number>`COUNT(*)::int`.as("total"))
        .where("activo", "=", true)
        .executeTakeFirst(),
      db.selectFrom("cuadrante").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db
        .selectFrom("cuadrante")
        .select(sql<number>`COUNT(*)::int`.as("total"))
        .where("activo", "=", true)
        .executeTakeFirst(),
    ]);

    return {
      baseDatosOk,
      motor,
      totalRoles: Number(rolesCount?.total ?? 0),
      totalPermisos: Number(permisosCount?.total ?? 0),
      tiposAfectacionTotales: Number(tiposCount?.total ?? 0),
      tiposAfectacionActivos: Number(tiposActivosCount?.total ?? 0),
      cuadrantesTotales: Number(cuadrantesCount?.total ?? 0),
      cuadrantesActivos: Number(cuadrantesActivosCount?.total ?? 0),
    };
  }

  /**
   * Lista todos los tipos de afectación (activos e inactivos) ordenados alfabéticamente.
   */
  async listarTiposAfectacion(): Promise<TipoAfectacionConfigItem[]> {
    const rows = await db
      .selectFrom("tipo_incidente")
      .select(["id", "nombre", "descripcion", "activo", "creado_en"])
      .orderBy("nombre", "asc")
      .execute();

    return rows.map((row) => ({
      id: row.id,
      nombre: row.nombre,
      descripcion: row.descripcion ?? null,
      activo: Boolean(row.activo),
      creadoEn:
        row.creado_en instanceof Date
          ? row.creado_en.toISOString()
          : String(row.creado_en),
    }));
  }

  /**
   * Crea un nuevo tipo de afectación validando unicidad de nombre.
   */
  async crearTipoAfectacion(
    input: CrearTipoAfectacionInput
  ): Promise<TipoAfectacionConfigItem> {
    const nombreLimpio = input.nombre.trim();

    const existente = await db
      .selectFrom("tipo_incidente")
      .select("id")
      .where(sql`LOWER(nombre)`, "=", nombreLimpio.toLowerCase())
      .executeTakeFirst();

    if (existente) {
      throw new ConflictError(
        `Ya existe un tipo de afectación con el nombre '${nombreLimpio}'.`
      );
    }

    const insertado = await db
      .insertInto("tipo_incidente")
      .values({
        nombre: nombreLimpio,
        descripcion: input.descripcion ? input.descripcion.trim() : null,
        activo: input.activo ?? true,
        creado_en: new Date(),
      })
      .returning(["id", "nombre", "descripcion", "activo", "creado_en"])
      .executeTakeFirstOrThrow();

    return {
      id: insertado.id,
      nombre: insertado.nombre,
      descripcion: insertado.descripcion ?? null,
      activo: Boolean(insertado.activo),
      creadoEn:
        insertado.creado_en instanceof Date
          ? insertado.creado_en.toISOString()
          : String(insertado.creado_en),
    };
  }

  /**
   * Actualiza un tipo de afectación existente.
   */
  async actualizarTipoAfectacion(
    id: string,
    input: ActualizarTipoAfectacionInput
  ): Promise<TipoAfectacionConfigItem> {
    const actual = await db
      .selectFrom("tipo_incidente")
      .select(["id", "nombre", "descripcion", "activo"])
      .where("id", "=", id)
      .executeTakeFirst();

    if (!actual) {
      throw new NotFoundError(`Tipo de afectación con ID '${id}' no encontrado.`);
    }

    if (input.nombre !== undefined) {
      const nombreLimpio = input.nombre.trim();
      const duplicado = await db
        .selectFrom("tipo_incidente")
        .select("id")
        .where(sql`LOWER(nombre)`, "=", nombreLimpio.toLowerCase())
        .where("id", "!=", id)
        .executeTakeFirst();

      if (duplicado) {
        throw new ConflictError(
          `Ya existe otro tipo de afectación con el nombre '${nombreLimpio}'.`
        );
      }
    }

    const actualizado = await db
      .updateTable("tipo_incidente")
      .set({
        ...(input.nombre !== undefined ? { nombre: input.nombre.trim() } : {}),
        ...(input.descripcion !== undefined
          ? { descripcion: input.descripcion ? input.descripcion.trim() : null }
          : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
      })
      .where("id", "=", id)
      .returning(["id", "nombre", "descripcion", "activo", "creado_en"])
      .executeTakeFirstOrThrow();

    return {
      id: actualizado.id,
      nombre: actualizado.nombre,
      descripcion: actualizado.descripcion ?? null,
      activo: Boolean(actualizado.activo),
      creadoEn:
        actualizado.creado_en instanceof Date
          ? actualizado.creado_en.toISOString()
          : String(actualizado.creado_en),
    };
  }

  /**
   * Elimina un tipo de afectación si no está referenciado por incidentes registrados.
   */
  async eliminarTipoAfectacion(id: string): Promise<{ id: string; nombre: string }> {
    const actual = await db
      .selectFrom("tipo_incidente")
      .select(["id", "nombre"])
      .where("id", "=", id)
      .executeTakeFirst();

    if (!actual) {
      throw new NotFoundError(`Tipo de afectación con ID '${id}' no encontrado.`);
    }

    const enUso = await db
      .selectFrom("incidente")
      .select(sql<number>`COUNT(*)::int`.as("total"))
      .where("tipo_incidente_id", "=", id)
      .executeTakeFirst();

    const totalUso = Number(enUso?.total ?? 0);
    if (totalUso > 0) {
      throw new ConflictError(
        `No se puede eliminar '${actual.nombre}' porque está asociado a ${totalUso} incidente(s). Desactívelo en su lugar.`
      );
    }

    await db.deleteFrom("tipo_incidente").where("id", "=", id).execute();
    return { id: actual.id, nombre: actual.nombre };
  }

  private mapearFilaCuadrante(row: {
    id: string;
    codigo: string;
    nombre: string;
    direccion: string | null;
    descripcion: string | null;
    color: string;
    textura: string;
    activo: boolean;
    geometry_geojson: string | null;
    total_referencias: number;
    incidentes_activos_count: number;
    creado_en: Date | string;
    actualizado_en: Date | string;
  }): CuadranteConfigItem {
    let geometry: CuadranteConfigItem["geometry"] = null;
    if (row.geometry_geojson) {
      try {
        geometry = JSON.parse(row.geometry_geojson) as CuadranteConfigItem["geometry"];
      } catch {
        geometry = null;
      }
    }

    const texturaNormalizada: TexturaCuadrante = (
      TEXTURAS_CUADRANTE as readonly string[]
    ).includes(row.textura)
      ? (row.textura as TexturaCuadrante)
      : "SOLIDO";

    return {
      id: row.id,
      codigo: row.codigo,
      nombre: row.nombre,
      direccion: row.direccion ?? null,
      descripcion: row.descripcion ?? null,
      color: row.color || "#1B6F7D",
      textura: texturaNormalizada,
      activo: Boolean(row.activo),
      coordenadas: extraerCoordenadasDesdeGeoJson(geometry),
      geometry,
      totalReferencias: Number(row.total_referencias ?? 0),
      incidentesActivosCount: Number(row.incidentes_activos_count ?? 0),
      creadoEn:
        row.creado_en instanceof Date
          ? row.creado_en.toISOString()
          : String(row.creado_en),
      actualizadoEn:
        row.actualizado_en instanceof Date
          ? row.actualizado_en.toISOString()
          : String(row.actualizado_en),
    };
  }

  private async contarReferenciasCuadrante(
    executor: Kysely<Database>,
    id: string
  ): Promise<number> {
    const res = await sql<{ total: number }>`
      SELECT (
        (SELECT COUNT(*) FROM usuario WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM personal WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM recurso WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM prevencion WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM patrulla_verificadora WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM cuadrilla WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM incidente WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM aviso_incidente WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM recuperacion WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM evento_prevencion WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM evento_asistencia_social WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM evento_atp_cuadrante WHERE cuadrante_id = ${id}) +
        (SELECT COUNT(*) FROM auditoria_exportacion_reporte WHERE cuadrante_id = ${id})
      )::int AS total
    `.execute(executor);

    return Number(res.rows[0]?.total ?? 0);
  }

  private async validarGeometriaPostgis(
    executor: Kysely<Database>,
    geomJson: string
  ): Promise<void> {
    const res = await sql<{ es_valida: boolean; es_vacia: boolean; razon: string | null }>`
      SELECT
        ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)) AS es_valida,
        ST_IsEmpty(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)) AS es_vacia,
        ST_IsValidReason(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)) AS razon
    `.execute(executor);

    const fila = res.rows[0];
    if (!fila || fila.es_vacia || !fila.es_valida) {
      throw new BadRequestError(
        `El cuadrante del cuadrante no es geométricamente válido (${fila?.razon ?? "revise que los segmentos no se crucen entre sí"}).`
      );
    }
  }

  /**
   * Lista todos los cuadrantes (activos e inactivos) con su geometría exacta sin simplificar.
   */
  async listarCuadrantes(): Promise<CuadranteConfigItem[]> {
    const rows = await db
      .selectFrom("cuadrante")
      .select([
        "cuadrante.id",
        "cuadrante.codigo",
        "cuadrante.nombre",
        "cuadrante.direccion",
        "cuadrante.descripcion",
        "cuadrante.color",
        "cuadrante.textura",
        "cuadrante.activo",
        "cuadrante.creado_en",
        "cuadrante.actualizado_en",
        sql<string | null>`CASE WHEN cuadrante.limite IS NOT NULL THEN ST_AsGeoJSON(cuadrante.limite) ELSE NULL END`.as(
          "geometry_geojson"
        ),
        sql<number>`(
          SELECT COUNT(*)::int
          FROM incidente i
          WHERE i.cuadrante_id = cuadrante.id
            AND upper(i.estado) IN ('REPORTADO', 'DERIVADO_CUADRANTE', 'VERIFICANDO', 'EN_ATENCION')
        )`.as("incidentes_activos_count"),
        sql<number>`(
          (SELECT COUNT(*) FROM usuario WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM personal WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM recurso WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM prevencion WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM patrulla_verificadora WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM cuadrilla WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM incidente WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM aviso_incidente WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM recuperacion WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM evento_prevencion WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM evento_asistencia_social WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM evento_atp_cuadrante WHERE cuadrante_id = cuadrante.id) +
          (SELECT COUNT(*) FROM auditoria_exportacion_reporte WHERE cuadrante_id = cuadrante.id)
        )::int`.as("total_referencias"),
      ])
      .orderBy("cuadrante.nombre", "asc")
      .execute();

    return rows.map((row) =>
      this.mapearFilaCuadrante(row as unknown as Parameters<SistemaRepository["mapearFilaCuadrante"]>[0])
    );
  }

  /**
   * Crea un nuevo cuadrante validando unicidad y geometría PostGIS (>= 4 puntos).
   */
  async crearCuadrante(input: CrearCuadranteInput): Promise<CuadranteConfigItem> {
    const codigoLimpio = input.codigo.trim().toUpperCase();
    const nombreLimpio = input.nombre.trim();

    return db.transaction().execute(async (trx) => {
      const duplicado = await trx
        .selectFrom("cuadrante")
        .select(["id", "codigo", "nombre"])
        .where((eb) =>
          eb.or([
            eb(sql`LOWER(codigo)`, "=", codigoLimpio.toLowerCase()),
            eb(sql`LOWER(nombre)`, "=", nombreLimpio.toLowerCase()),
          ])
        )
        .executeTakeFirst();

      if (duplicado) {
        if ((duplicado.codigo ?? "").toLowerCase() === codigoLimpio.toLowerCase()) {
          throw new ConflictError(`Ya existe un cuadrante con el código '${codigoLimpio}'.`);
        }
        throw new ConflictError(`Ya existe un cuadrante con el nombre '${nombreLimpio}'.`);
      }

      const multiPolygon = construirMultiPolygonDesdeCoordenadas(input.coordenadas);
      const geomJson = JSON.stringify(multiPolygon);
      await this.validarGeometriaPostgis(trx, geomJson);

      const insertado = await sql<{
        id: string;
        codigo: string;
        nombre: string;
        direccion: string | null;
        descripcion: string | null;
        color: string;
        textura: string;
        activo: boolean;
        geometry_geojson: string | null;
        creado_en: Date | string;
        actualizado_en: Date | string;
      }>`
        INSERT INTO cuadrante (
          codigo,
          nombre,
          direccion,
          descripcion,
          color,
          textura,
          limite,
          activo,
          creado_en,
          actualizado_en
        )
        VALUES (
          ${codigoLimpio},
          ${nombreLimpio},
          ${input.direccion ? input.direccion.trim() : null},
          ${input.descripcion ? input.descripcion.trim() : null},
          ${input.color.toUpperCase()},
          ${input.textura},
          ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)),
          ${input.activo ?? true},
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP
        )
        RETURNING
          id,
          codigo,
          nombre,
          direccion,
          descripcion,
          color,
          textura,
          activo,
          ST_AsGeoJSON(limite) AS geometry_geojson,
          creado_en,
          actualizado_en
      `.execute(trx);

      const fila = insertado.rows[0];
      return this.mapearFilaCuadrante({
        ...fila,
        total_referencias: 0,
        incidentes_activos_count: 0,
      });
    });
  }

  /**
   * Actualiza un cuadrante existente (metadatos, color, textura, estado y/o cuadrante).
   */
  async actualizarCuadrante(
    id: string,
    input: ActualizarCuadranteInput
  ): Promise<CuadranteConfigItem> {
    return db.transaction().execute(async (trx) => {
      const actual = await trx
        .selectFrom("cuadrante")
        .select(["id", "codigo", "nombre"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!actual) {
        throw new NotFoundError(`Cuadrante con ID '${id}' no encontrado.`);
      }

      if (input.codigo !== undefined) {
        const codigoLimpio = input.codigo.trim().toUpperCase();
        const dupCodigo = await trx
          .selectFrom("cuadrante")
          .select("id")
          .where(sql`LOWER(codigo)`, "=", codigoLimpio.toLowerCase())
          .where("id", "!=", id)
          .executeTakeFirst();
        if (dupCodigo) {
          throw new ConflictError(`Ya existe otro cuadrante con el código '${codigoLimpio}'.`);
        }
      }

      if (input.nombre !== undefined) {
        const nombreLimpio = input.nombre.trim();
        const dupNombre = await trx
          .selectFrom("cuadrante")
          .select("id")
          .where(sql`LOWER(nombre)`, "=", nombreLimpio.toLowerCase())
          .where("id", "!=", id)
          .executeTakeFirst();
        if (dupNombre) {
          throw new ConflictError(`Ya existe otro cuadrante con el nombre '${nombreLimpio}'.`);
        }
      }

      let geomJson: string | null = null;
      const limpiarLimite = input.coordenadas === null;
      if (Array.isArray(input.coordenadas)) {
        const multiPolygon = construirMultiPolygonDesdeCoordenadas(input.coordenadas);
        geomJson = JSON.stringify(multiPolygon);
        await this.validarGeometriaPostgis(trx, geomJson);
      }

      await trx
        .updateTable("cuadrante")
        .set({
          ...(input.codigo !== undefined ? { codigo: input.codigo.trim().toUpperCase() } : {}),
          ...(input.nombre !== undefined ? { nombre: input.nombre.trim() } : {}),
          ...(input.direccion !== undefined
            ? { direccion: input.direccion ? input.direccion.trim() : null }
            : {}),
          ...(input.descripcion !== undefined
            ? { descripcion: input.descripcion ? input.descripcion.trim() : null }
            : {}),
          ...(input.color !== undefined ? { color: input.color.toUpperCase() } : {}),
          ...(input.textura !== undefined ? { textura: input.textura } : {}),
          ...(input.activo !== undefined ? { activo: input.activo } : {}),
          ...(limpiarLimite ? { limite: null } : {}),
          ...(geomJson
            ? { limite: sql`ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326))` }
            : {}),
          actualizado_en: new Date(),
        })
        .where("id", "=", id)
        .execute();

      const actualizado = await trx
        .selectFrom("cuadrante")
        .select([
          "cuadrante.id",
          "cuadrante.codigo",
          "cuadrante.nombre",
          "cuadrante.direccion",
          "cuadrante.descripcion",
          "cuadrante.color",
          "cuadrante.textura",
          "cuadrante.activo",
          "cuadrante.creado_en",
          "cuadrante.actualizado_en",
          sql<string | null>`CASE WHEN cuadrante.limite IS NOT NULL THEN ST_AsGeoJSON(cuadrante.limite) ELSE NULL END`.as(
            "geometry_geojson"
          ),
          sql<number>`(
            SELECT COUNT(*)::int
            FROM incidente i
            WHERE i.cuadrante_id = cuadrante.id
              AND upper(i.estado) IN ('REPORTADO', 'DERIVADO_CUADRANTE', 'VERIFICANDO', 'EN_ATENCION')
          )`.as("incidentes_activos_count"),
        ])
        .where("cuadrante.id", "=", id)
        .executeTakeFirstOrThrow();

      const totalReferencias = await this.contarReferenciasCuadrante(trx, id);

      return this.mapearFilaCuadrante({
        ...(actualizado as unknown as Omit<
          Parameters<SistemaRepository["mapearFilaCuadrante"]>[0],
          "total_referencias"
        >),
        total_referencias: totalReferencias,
      });
    });
  }

  /**
   * Elimina físicamente un cuadrante si no posee referencias en otras tablas del sistema.
   */
  async eliminarCuadrante(id: string): Promise<{ id: string; nombre: string }> {
    return db.transaction().execute(async (trx) => {
      const actual = await trx
        .selectFrom("cuadrante")
        .select(["id", "nombre"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirst();

      if (!actual) {
        throw new NotFoundError(`Cuadrante con ID '${id}' no encontrado.`);
      }

      const totalReferencias = await this.contarReferenciasCuadrante(trx, id);
      if (totalReferencias > 0) {
        throw new ConflictError(
          `No se puede eliminar '${actual.nombre}' porque tiene ${totalReferencias} registro(s) asociado(s) en el sistema. Desactívelo en su lugar.`
        );
      }

      await trx.deleteFrom("cuadrante").where("id", "=", id).execute();
      return { id: actual.id, nombre: actual.nombre };
    });
  }
}

export const sistemaRepository = new SistemaRepository();
