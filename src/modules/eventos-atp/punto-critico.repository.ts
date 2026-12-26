import { sql } from "kysely";
import { db } from "@/lib/db";
import type { PrioridadPuntoCritico } from "./punto-critico.schema";

export interface FiltrosListarPuntosCriticos {
  cuadranteId?: string;
  activo?: boolean;
  prioridad?: PrioridadPuntoCritico;
  busqueda?: string;
  ordenarPor?: "codigo" | "nombre" | "tipoRiesgo" | "prioridad" | "estado" | "creadoEn";
  orden?: "asc" | "desc";
}

export interface OpcionesPaginacion {
  pagina: number;
  limite: number;
}

export interface FilaPuntoCriticoConCuadrante {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo_riesgo: string | null;
  prioridad: PrioridadPuntoCritico;
  activo: boolean;
  latitud: number | string;
  longitud: number | string;
  creado_en: Date;
  creado_por_id?: string | null;
  actualizado_en?: Date | null;
  actualizado_por_id?: string | null;
  cuadrante_id: string | null;
  cuadrante_codigo: string | null;
  cuadrante_nombre: string | null;
}

export interface DatosCrearPuntoCritico {
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  tipoRiesgo?: string | null;
  prioridad: PrioridadPuntoCritico;
  cuadranteId?: string | null;
  latitud: number;
  longitud: number;
}

export interface DatosActualizarPuntoCritico {
  nombre: string;
  descripcion?: string | null;
  tipoRiesgo?: string | null;
  prioridad: PrioridadPuntoCritico;
  cuadranteId?: string | null;
  latitud: number;
  longitud: number;
}

/**
 * Consulta la colección paginada de puntos críticos almacenados en la tabla prevencion,
 * vinculando información de cuadrante territorial y filtrando según criterios del Administrador.
 */
export async function listarPuntosCriticosPaginados(
  filtros: FiltrosListarPuntosCriticos,
  paginacion: OpcionesPaginacion
): Promise<FilaPuntoCriticoConCuadrante[]> {
  const { pagina, limite } = paginacion;
  const offset = (pagina - 1) * limite;

  let query = db
    .selectFrom("prevencion")
    .leftJoin("cuadrante", "cuadrante.id", "prevencion.cuadrante_id")
    .select([
      "prevencion.id",
      "prevencion.codigo",
      "prevencion.nombre",
      "prevencion.descripcion",
      "prevencion.tipo_riesgo",
      "prevencion.prioridad",
      "prevencion.activo",
      "prevencion.latitud",
      "prevencion.longitud",
      "prevencion.creado_en",
      "prevencion.creado_por_id",
      "prevencion.actualizado_en",
      "prevencion.actualizado_por_id",
      "cuadrante.id as cuadrante_id",
      "cuadrante.codigo_cuadrante as cuadrante_codigo",
      "cuadrante.nombre_cuadrante as cuadrante_nombre",
    ]);

  if (filtros.cuadranteId) {
    query = query.where("prevencion.cuadrante_id", "=", filtros.cuadranteId);
  }

  if (filtros.activo !== undefined) {
    query = query.where("prevencion.activo", "=", filtros.activo);
  }

  if (filtros.prioridad) {
    query = query.where("prevencion.prioridad", "=", filtros.prioridad);
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${filtros.busqueda.trim()}%`;
    query = query.where((eb) =>
      eb.or([
        eb("prevencion.nombre", "ilike", patron),
        eb("prevencion.codigo", "ilike", patron),
        eb("prevencion.descripcion", "ilike", patron),
        eb("prevencion.tipo_riesgo", "ilike", patron),
      ])
    );
  }

  const dir = filtros.orden ?? "desc";
  switch (filtros.ordenarPor) {
    case "codigo":
      query = query.orderBy("prevencion.codigo", dir);
      break;
    case "nombre":
      query = query.orderBy("prevencion.nombre", dir);
      break;
    case "tipoRiesgo":
      query = query.orderBy("prevencion.tipo_riesgo", dir);
      break;
    case "prioridad":
      query = query.orderBy(
        sql`CASE upper(prevencion.prioridad)
          WHEN 'CRITICA' THEN 4
          WHEN 'ALTA' THEN 3
          WHEN 'MEDIA' THEN 2
          WHEN 'BAJA' THEN 1
          ELSE 0
        END`,
        dir
      );
      break;
    case "estado":
      query = query.orderBy("prevencion.activo", dir);
      break;
    case "creadoEn":
      query = query.orderBy("prevencion.creado_en", dir);
      break;
    default:
      query = query.orderBy("prevencion.creado_en", "desc");
      break;
  }

  const filas = await query
    .orderBy("prevencion.id", "asc")
    .limit(limite)
    .offset(offset)
    .execute();

  return filas as unknown as FilaPuntoCriticoConCuadrante[];
}

/**
 * Cuenta la cantidad total de registros en prevencion que cumplen los filtros aplicados.
 */
export async function contarPuntosCriticos(
  filtros: FiltrosListarPuntosCriticos
): Promise<number> {
  let query = db.selectFrom("prevencion");

  if (filtros.cuadranteId) {
    query = query.where("prevencion.cuadrante_id", "=", filtros.cuadranteId);
  }

  if (filtros.activo !== undefined) {
    query = query.where("prevencion.activo", "=", filtros.activo);
  }

  if (filtros.prioridad) {
    query = query.where("prevencion.prioridad", "=", filtros.prioridad);
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const patron = `%${filtros.busqueda.trim()}%`;
    query = query.where((eb) =>
      eb.or([
        eb("prevencion.nombre", "ilike", patron),
        eb("prevencion.codigo", "ilike", patron),
        eb("prevencion.descripcion", "ilike", patron),
        eb("prevencion.tipo_riesgo", "ilike", patron),
      ])
    );
  }

  const resultado = await query
    .select((eb) => eb.fn.count("prevencion.id").as("total"))
    .executeTakeFirst();

  return Number(resultado?.total ?? 0);
}

/**
 * Obtiene un punto crítico básico por su identificador único (UUID).
 */
export async function obtenerPuntoCriticoPorId(id: string) {
  return await db
    .selectFrom("prevencion")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
}

/**
 * Obtiene el detalle completo de un punto crítico con los datos de su cuadrante territorial.
 */
export async function obtenerPuntoCriticoDetallePorId(
  id: string
): Promise<FilaPuntoCriticoConCuadrante | null> {
  const fila = await db
    .selectFrom("prevencion")
    .leftJoin("cuadrante", "cuadrante.id", "prevencion.cuadrante_id")
    .select([
      "prevencion.id",
      "prevencion.codigo",
      "prevencion.nombre",
      "prevencion.descripcion",
      "prevencion.tipo_riesgo",
      "prevencion.prioridad",
      "prevencion.activo",
      "prevencion.latitud",
      "prevencion.longitud",
      "prevencion.creado_en",
      "prevencion.creado_por_id",
      "prevencion.actualizado_en",
      "prevencion.actualizado_por_id",
      "cuadrante.id as cuadrante_id",
      "cuadrante.codigo_cuadrante as cuadrante_codigo",
      "cuadrante.nombre_cuadrante as cuadrante_nombre",
    ])
    .where("prevencion.id", "=", id)
    .executeTakeFirst();

  return (fila as unknown as FilaPuntoCriticoConCuadrante) ?? null;
}

/**
 * Verifica si un código institucional ya se encuentra registrado en la tabla prevencion.
 */
export async function verificarCodigoPuntoCriticoExiste(codigo: string): Promise<boolean> {
  const punto = await db
    .selectFrom("prevencion")
    .select("id")
    .where("codigo", "=", codigo)
    .executeTakeFirst();
  return Boolean(punto);
}

/**
 * Obtiene los datos básicos de una cuadrante territorial por su UUID.
 */
export async function obtenerCuadrantePorId(cuadranteId: string) {
  const cuadrante = await db
    .selectFrom("cuadrante")
    .select(["id", "codigo_cuadrante as codigo", "nombre_cuadrante as nombre"])
    .where("id", "=", cuadranteId)
    .executeTakeFirst();
  return cuadrante ?? null;
}

/**
 * Verifica si existe una cuadrante territorial por su UUID.
 */
export async function verificarCuadranteExiste(cuadranteId: string): Promise<boolean> {
  const cuadrante = await db
    .selectFrom("cuadrante")
    .select("id")
    .where("id", "=", cuadranteId)
    .executeTakeFirst();
  return Boolean(cuadrante);
}

/**
 * Determina el prefijo institucional para el código del punto crítico según la cuadrante.
 */
export function determinarPrefijoPuntoCritico(codigoCuadrante?: string | null): string {
  if (!codigoCuadrante) return "PC-VAL";
  const cod = codigoCuadrante.toUpperCase();
  if (cod.includes("NORTE")) return "PC-NOR";
  if (cod.includes("SUR")) return "PC-SUR";
  if (cod.includes("COSTA")) return "PC-COS";
  if (cod.includes("CALLE")) return "PC-CC";
  return "PC-VAL";
}

/**
 * Genera el siguiente código correlativo único para un punto crítico (ej. PC-SUR-001).
 */
export async function generarSiguienteCodigoPuntoCritico(prefijo: string = "PC-VAL"): Promise<string> {
  const patron = `${prefijo}-%`;
  const filas = await db
    .selectFrom("prevencion")
    .select("codigo")
    .where("codigo", "like", patron)
    .execute();

  let maxNum = 0;
  for (const fila of filas) {
    const partes = fila.codigo.split("-");
    const num = parseInt(partes[partes.length - 1], 10);
    if (!isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }

  const siguiente = maxNum + 1;
  let codigoCandidato = `${prefijo}-${String(siguiente).padStart(3, "0")}`;

  let offset = 0;
  while (await verificarCodigoPuntoCriticoExiste(codigoCandidato)) {
    offset++;
    codigoCandidato = `${prefijo}-${String(siguiente + offset).padStart(3, "0")}`;
  }

  return codigoCandidato;
}

/**
 * Inserta un nuevo punto crítico en la base de datos relacional con coordenadas PostGIS (Point EPSG:4326).
 */
export async function insertarPuntoCritico(
  datos: DatosCrearPuntoCritico,
  usuarioId: string
): Promise<FilaPuntoCriticoConCuadrante> {
  const insertado = await db
    .insertInto("prevencion")
    .values({
      codigo: datos.codigo,
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
      tipo_riesgo: datos.tipoRiesgo ?? null,
      prioridad: datos.prioridad,
      cuadrante_id: datos.cuadranteId ?? null,
      latitud: datos.latitud,
      longitud: datos.longitud,
      ubicacion: sql`ST_SetSRID(ST_MakePoint(${datos.longitud}, ${datos.latitud}), 4326)`,
      activo: true,
      creado_por_id: usuarioId,
      creado_en: sql`CURRENT_TIMESTAMP`,
    })
    .returning([
      "id",
      "codigo",
      "nombre",
      "descripcion",
      "tipo_riesgo",
      "prioridad",
      "activo",
      "latitud",
      "longitud",
      "cuadrante_id",
      "creado_en",
      "creado_por_id",
    ])
    .executeTakeFirstOrThrow();

  const consolidado = await obtenerPuntoCriticoDetallePorId(insertado.id);
  if (consolidado) {
    return consolidado;
  }

  return {
    id: insertado.id,
    codigo: insertado.codigo,
    nombre: insertado.nombre,
    descripcion: insertado.descripcion ?? null,
    tipo_riesgo: insertado.tipo_riesgo ?? null,
    prioridad: insertado.prioridad,
    activo: insertado.activo,
    latitud: insertado.latitud,
    longitud: insertado.longitud,
    creado_en: insertado.creado_en,
    creado_por_id: insertado.creado_por_id ?? null,
    actualizado_en: null,
    actualizado_por_id: null,
    cuadrante_id: insertado.cuadrante_id ?? null,
    cuadrante_codigo: null,
    cuadrante_nombre: null,
  };
}

/**
 * Verifica si existen misiones preventivas activas (PLANIFICADA, DESPACHADA, EN_CURSO) asociadas al punto crítico.
 */
export async function verificarMisionesActivasPuntoCritico(
  prevencionId: string
): Promise<{
  tieneMisionesActivas: boolean;
  totalMisiones: number;
  codigos: string[];
}> {
  const misiones = await db
    .selectFrom("mision")
    .select(["id", "codigo", "estado"])
    .where("prevencion_id", "=", prevencionId)
    .where("estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
    .execute();

  return {
    tieneMisionesActivas: misiones.length > 0,
    totalMisiones: misiones.length,
    codigos: misiones.map((m) => m.codigo),
  };
}

/**
 * Aplica el borrado lógico (soft delete) sobre un punto crítico, registrando
 * la fecha/hora y el identificador del usuario administrador responsable.
 */
export async function marcarPuntoCriticoEliminado(
  id: string,
  usuarioId: string
) {
  return await db
    .updateTable("prevencion")
    .set({
      activo: false,
      eliminado_en: sql`CURRENT_TIMESTAMP`,
      eliminado_por_id: usuarioId,
    })
    .where("id", "=", id)
    .returning([
      "id",
      "codigo",
      "nombre",
      "activo",
      "eliminado_en",
      "eliminado_por_id",
    ])
    .executeTakeFirst();
}

/**
 * Actualiza los datos y la ubicación espacial (PostGIS Point EPSG:4326) de un punto crítico.
 * Registra auditoría con estampa de tiempo y usuario editor.
 */
export async function actualizarPuntoCritico(
  id: string,
  datos: DatosActualizarPuntoCritico,
  usuarioId: string
) {
  return await db
    .updateTable("prevencion")
    .set({
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
      tipo_riesgo: datos.tipoRiesgo ?? null,
      prioridad: datos.prioridad,
      cuadrante_id: datos.cuadranteId ?? null,
      latitud: datos.latitud,
      longitud: datos.longitud,
      ubicacion: sql`ST_SetSRID(ST_MakePoint(${datos.longitud}, ${datos.latitud}), 4326)`,
      actualizado_en: sql`CURRENT_TIMESTAMP`,
      actualizado_por_id: usuarioId,
    })
    .where("id", "=", id)
    .returning([
      "id",
      "codigo",
      "nombre",
      "descripcion",
      "tipo_riesgo",
      "prioridad",
      "activo",
      "latitud",
      "longitud",
      "cuadrante_id",
      "actualizado_en",
      "actualizado_por_id",
    ])
    .executeTakeFirst();
}
