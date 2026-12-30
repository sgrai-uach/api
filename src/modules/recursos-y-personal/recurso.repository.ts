import { db } from "@/lib/db";
import { sql } from "kysely";
import type { EstadoRecurso } from "./recurso.schema";

export interface DatosInsertarRecurso {
  nombre: string;
  es_individual: boolean;
  estado: EstadoRecurso;
  cantidad_inventario: number;
  cantidad_en_uso: number;
  cantidad_minima: number;
  latitud: number;
  longitud: number;
  descripcion: string | null;
  clase?: string | null;
  tipo_recurso?: string | null;
  detalles: Record<string, unknown>;
  cuadrante_id?: string | null;
  creado_por_id: string;
}

export interface FiltrosListarRecursos {
  cuadranteId?: string;
  /** Cuando es true, incluye además recursos con asignación temporal activa hacia `cuadranteId`. */
  incluirPrestamosTemporales?: boolean;
  estado?: EstadoRecurso;
  esIndividual?: boolean;
  clase?: string;
  busqueda?: string;
  ordenarPor?: "nombre" | "tipo" | "cantidadDisponible" | "estado" | "creadoEn";
  orden?: "asc" | "desc";
}

export interface OpcionesPaginacion {
  pagina: number;
  limite: number;
}

export async function insertarRecurso(datos: DatosInsertarRecurso) {
  const fila = await db
    .insertInto("recurso")
    .values({
      nombre: datos.nombre,
      es_individual: datos.es_individual,
      estado: datos.estado,
      cantidad_inventario: datos.cantidad_inventario,
      cantidad_en_uso: datos.cantidad_en_uso,
      cantidad_minima: datos.cantidad_minima,
      latitud: datos.latitud,
      longitud: datos.longitud,
      ubicacion: sql`ST_SetSRID(ST_MakePoint(${datos.longitud}, ${datos.latitud}), 4326)`,
      descripcion: datos.descripcion,
      clase: datos.clase ?? null,
      tipo_recurso: datos.tipo_recurso ?? null,
      detalles: datos.detalles,
      cuadrante_id: datos.cuadrante_id ?? null,
      creado_por_id: datos.creado_por_id,
    })
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
      "latitud",
      "longitud",
      "descripcion",
      "clase",
      "tipo_recurso",
      "detalles",
      "cuadrante_id",
      "creado_por_id",
      "actualizado_por_id",
      "creado_en",
      "actualizado_en",
    ])
    .executeTakeFirstOrThrow();

  return fila;
}

export interface DatosActualizarRecurso {
  nombre: string;
  estado: EstadoRecurso;
  cantidad_inventario: number;
  cantidad_minima: number;
  latitud: number;
  longitud: number;
  descripcion: string | null;
  clase?: string | null;
  tipo_recurso?: string | null;
  detalles: Record<string, unknown>;
  cuadrante_id?: string | null;
  actualizado_por_id: string;
}

export async function obtenerRecursoPorId(id: string, incluirEliminados: boolean = false) {
  let query = db
    .selectFrom("recurso")
    .leftJoin("cuadrante", "cuadrante.id", "recurso.cuadrante_id")
    .select([
      "recurso.id",
      "recurso.nombre",
      "recurso.es_individual",
      "recurso.estado",
      "recurso.cantidad_inventario",
      "recurso.cantidad_en_uso",
      "recurso.cantidad_minima",
      "recurso.latitud",
      "recurso.longitud",
      "recurso.descripcion",
      "recurso.clase",
      "recurso.tipo_recurso",
      "recurso.detalles",
      "recurso.creado_por_id",
      "recurso.actualizado_por_id",
      "recurso.eliminado_por_id",
      "recurso.creado_en",
      "recurso.actualizado_en",
      "recurso.eliminado_en",
      "cuadrante.id as cuadrante_id",
      "cuadrante.codigo_cuadrante as cuadrante_codigo",
      "cuadrante.nombre_cuadrante as cuadrante_nombre",
    ])
    .where("recurso.id", "=", id);

  if (!incluirEliminados) {
    query = query.where("recurso.eliminado_en", "is", null);
  }

  const recurso = await query.executeTakeFirst();
  return recurso ?? null;
}

export async function actualizarRecurso(id: string, datos: DatosActualizarRecurso) {
  const fila = await db
    .updateTable("recurso")
    .set({
      nombre: datos.nombre,
      estado: datos.estado,
      cantidad_inventario: datos.cantidad_inventario,
      cantidad_minima: datos.cantidad_minima,
      latitud: datos.latitud,
      longitud: datos.longitud,
      ubicacion: sql`ST_SetSRID(ST_MakePoint(${datos.longitud}, ${datos.latitud}), 4326)`,
      descripcion: datos.descripcion,
      clase: datos.clase ?? null,
      tipo_recurso: datos.tipo_recurso ?? null,
      detalles: datos.detalles,
      cuadrante_id: datos.cuadrante_id ?? null,
      actualizado_por_id: datos.actualizado_por_id,
      actualizado_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("id", "=", id)
    .where("eliminado_en", "is", null)
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
      "latitud",
      "longitud",
      "descripcion",
      "clase",
      "tipo_recurso",
      "detalles",
      "cuadrante_id",
      "creado_por_id",
      "actualizado_por_id",
      "creado_en",
      "actualizado_en",
    ])
    .executeTakeFirstOrThrow();

  return fila;
}

export async function listarRecursosPaginados(
  filtros: FiltrosListarRecursos,
  paginacion: OpcionesPaginacion
) {
  const { pagina, limite } = paginacion;
  const offset = (pagina - 1) * limite;

  let query = db
    .selectFrom("recurso")
    .leftJoin("cuadrante", "cuadrante.id", "recurso.cuadrante_id")
    .where("recurso.eliminado_en", "is", null)
    .select([
      "recurso.id",
      "recurso.nombre",
      "recurso.es_individual",
      "recurso.estado",
      "recurso.cantidad_inventario",
      "recurso.cantidad_en_uso",
      "recurso.cantidad_minima",
      "recurso.latitud",
      "recurso.longitud",
      "recurso.descripcion",
      "recurso.clase",
      "recurso.tipo_recurso",
      "recurso.detalles",
      "recurso.creado_por_id",
      "recurso.creado_en",
      "recurso.actualizado_en",
      "cuadrante.id as cuadrante_id",
      "cuadrante.codigo_cuadrante as cuadrante_codigo",
      "cuadrante.nombre_cuadrante as cuadrante_nombre",
    ]);

  if (filtros.cuadranteId) {
    if (filtros.incluirPrestamosTemporales) {
      const cid = filtros.cuadranteId;
      query = query.where((eb) =>
        eb.or([
          eb("recurso.cuadrante_id", "=", cid),
          sql<boolean>`EXISTS (
            SELECT 1 FROM asignacion_temporal_recurso atr_in
            WHERE atr_in.recurso_id = recurso.id
              AND atr_in.cuadrante_destino_id = ${cid}
              AND atr_in.estado IN ('ACTIVA', 'EN_CUADRILLA')
          )`,
        ])
      );
    } else {
      query = query.where("recurso.cuadrante_id", "=", filtros.cuadranteId);
    }
  }

  if (filtros.estado) {
    query = query.where("recurso.estado", "=", filtros.estado);
  }

  if (filtros.esIndividual !== undefined) {
    query = query.where("recurso.es_individual", "=", filtros.esIndividual);
  }

  if (filtros.clase) {
    query = query.where("recurso.clase", "ilike", filtros.clase.trim());
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${filtros.busqueda.trim()}%`;
    query = query.where((eb) =>
      eb.or([
        eb("recurso.nombre", "ilike", patron),
        eb("recurso.descripcion", "ilike", patron),
      ])
    );
  }

  const dir = filtros.orden ?? "asc";
  switch (filtros.ordenarPor) {
    case "nombre":
      query = query.orderBy("recurso.nombre", dir);
      break;
    case "tipo":
      query = query.orderBy("recurso.es_individual", dir).orderBy("recurso.clase", dir);
      break;
    case "cantidadDisponible":
      query = query.orderBy(
        sql`GREATEST(0, recurso.cantidad_inventario - recurso.cantidad_en_uso)`,
        dir
      );
      break;
    case "estado":
      query = query.orderBy("recurso.estado", dir);
      break;
    case "creadoEn":
      query = query.orderBy("recurso.creado_en", dir);
      break;
    default:
      query = query.orderBy("recurso.creado_en", "desc");
      break;
  }

  return await query
    .orderBy("recurso.id", "asc")
    .limit(limite)
    .offset(offset)
    .execute();
}

export async function contarRecursos(filtros: FiltrosListarRecursos): Promise<number> {
  let query = db.selectFrom("recurso").where("recurso.eliminado_en", "is", null);

  if (filtros.cuadranteId) {
    if (filtros.incluirPrestamosTemporales) {
      const cid = filtros.cuadranteId;
      query = query.where((eb) =>
        eb.or([
          eb("recurso.cuadrante_id", "=", cid),
          sql<boolean>`EXISTS (
            SELECT 1 FROM asignacion_temporal_recurso atr_in
            WHERE atr_in.recurso_id = recurso.id
              AND atr_in.cuadrante_destino_id = ${cid}
              AND atr_in.estado IN ('ACTIVA', 'EN_CUADRILLA')
          )`,
        ])
      );
    } else {
      query = query.where("recurso.cuadrante_id", "=", filtros.cuadranteId);
    }
  }

  if (filtros.estado) {
    query = query.where("recurso.estado", "=", filtros.estado);
  }

  if (filtros.esIndividual !== undefined) {
    query = query.where("recurso.es_individual", "=", filtros.esIndividual);
  }

  if (filtros.clase) {
    query = query.where("recurso.clase", "ilike", filtros.clase.trim());
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${filtros.busqueda.trim()}%`;
    query = query.where((eb) =>
      eb.or([
        eb("recurso.nombre", "ilike", patron),
        eb("recurso.descripcion", "ilike", patron),
      ])
    );
  }

  const resultado = await query
    .select((eb) => eb.fn.count("recurso.id").as("total"))
    .executeTakeFirst();

  return Number(resultado?.total ?? 0);
}

/**
 * Verifica si un recurso tiene compromisos operativos vigentes (unidades en uso o cuadrillas en misión activa).
 */
export async function verificarAsignacionesActivasRecurso(id: string): Promise<{
  enUso: boolean;
  motivo?: string;
}> {
  const recurso = await db
    .selectFrom("recurso")
    .select(["id", "nombre", "cantidad_en_uso", "estado"])
    .where("id", "=", id)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (!recurso) {
    return { enUso: false };
  }

  const cantidadEnUso = Number(recurso.cantidad_en_uso ?? 0);
  if (cantidadEnUso > 0 || recurso.estado === "ASIGNADO") {
    return {
      enUso: true,
      motivo: `El recurso '${recurso.nombre}' tiene ${cantidadEnUso} unidades actualmente en uso en terreno.`,
    };
  }

  const asignacionesActivas = await db
    .selectFrom("cuadrilla_recurso")
    .innerJoin("cuadrilla", "cuadrilla.id", "cuadrilla_recurso.cuadrilla_id")
    .leftJoin("mision", "mision.cuadrilla_id", "cuadrilla.id")
    .select([
      "cuadrilla.nombre as cuadrilla_nombre",
      "cuadrilla.estado as cuadrilla_estado",
      "mision.codigo as mision_codigo",
      "mision.estado as mision_estado",
    ])
    .where("cuadrilla_recurso.recurso_id", "=", id)
    .where((eb) =>
      eb.or([
        eb("cuadrilla.estado", "=", "EN_MISION"),
        eb("mision.estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"]),
      ])
    )
    .execute();

  if (asignacionesActivas.length > 0) {
    const nombresCuadrillas = Array.from(
      new Set(asignacionesActivas.map((a) => a.cuadrilla_nombre))
    ).join(", ");
    return {
      enUso: true,
      motivo: `El recurso '${recurso.nombre}' se encuentra asignado a cuadrillas con misiones activas o en terreno (${nombresCuadrillas}).`,
    };
  }

  return { enUso: false };
}

/**
 * Aplica el borrado lógico a un recurso existente, estampando fecha y usuario responsable.
 */
export async function obtenerPrestamosTemporalesDeRecursosRepo(
  recursoIds: string[]
) {
  if (recursoIds.length === 0) return [];
  return await db
    .selectFrom("asignacion_temporal_recurso as atr")
    .innerJoin("solicitud_apoyo_recurso as sar", "sar.id", "atr.solicitud_apoyo_id")
    .innerJoin("incidente as i", "i.id", "atr.incidente_id")
    .leftJoin("cuadrante as co", "co.id", "atr.cuadrante_origen_id")
    .innerJoin("cuadrante as cd", "cd.id", "atr.cuadrante_destino_id")
    .select([
      "atr.id",
      "atr.recurso_id",
      "atr.solicitud_apoyo_id",
      "sar.codigo as solicitud_codigo",
      "atr.incidente_id",
      "i.codigo as incidente_codigo",
      "atr.cuadrante_origen_id",
      "co.nombre as cuadrante_origen_nombre",
      "atr.cuadrante_destino_id",
      "cd.nombre as cuadrante_destino_nombre",
      "atr.es_consumible",
      "atr.cantidad_asignada",
      "atr.cantidad_en_cuadrilla",
      "atr.cantidad_consumida",
      "atr.estado",
      "atr.fecha_estimada_retorno",
    ])
    .where("atr.recurso_id", "in", recursoIds)
    .where("atr.estado", "in", ["ACTIVA", "EN_CUADRILLA"])
    .orderBy("atr.asignado_en", "desc")
    .execute();
}

export async function marcarRecursoEliminado(id: string, eliminadoPorId: string) {
  const fila = await db
    .updateTable("recurso")
    .set({
      eliminado_en: sql`CURRENT_TIMESTAMP`,
      eliminado_por_id: eliminadoPorId,
      actualizado_por_id: eliminadoPorId,
      actualizado_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("id", "=", id)
    .where("eliminado_en", "is", null)
    .returning([
      "id",
      "nombre",
      "eliminado_en",
      "eliminado_por_id",
    ])
    .executeTakeFirst();

  return fila ?? null;
}

