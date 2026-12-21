import { sql } from "kysely";
import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/modules/seguridad/errors";
import type {
  ActualizarTipoAfectacionInput,
  CrearTipoAfectacionInput,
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
      };
    }

    const [rolesCount, permisosCount, tiposCount, tiposActivosCount] = await Promise.all([
      db.selectFrom("rol").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db.selectFrom("permiso").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db.selectFrom("tipo_incidente").select(sql<number>`COUNT(*)::int`.as("total")).executeTakeFirst(),
      db
        .selectFrom("tipo_incidente")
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
}

export const sistemaRepository = new SistemaRepository();
