import { db } from "@/lib/db";
import { sql } from "kysely";

export interface FilaCuadrillaParaEdicion {
  id: string;
  nombre: string;
  estado: "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE";
  activo?: boolean;
  cuadrante_id: string | null;
  usuario_delegado_id: string | null;
  eliminado_en?: Date | null;
}

export interface FilaCuadrillaDetalleConsolidado {
  id: string;
  nombre: string;
  estado: "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE";
  activo?: boolean;
  creado_en: Date;
  actualizado_en: Date | null;
  creado_por_id: string | null;
  actualizado_por_id: string | null;
  eliminado_en?: Date | null;
  eliminado_por_id?: string | null;
  cuadrante_id: string | null;
  cuadrante_nombre: string | null;
  cuadrante_codigo?: string | null;
  delegado_id: string | null;
  delegado_nombre: string | null;
  delegado_email: string | null;
  delegado_rut: string | null;
  recursos: Array<{
    id: string;
    recurso_id: string;
    nombre: string;
    cantidad_asignada: number;
    es_individual: boolean;
    descripcion?: string | null;
    detalles?: Record<string, unknown> | null;
  }>;
  trabajadores: Array<{
    id: string;
    personal_id: string;
    usuario_id: string;
    nombre: string;
    rut: string | null;
    cargo: string | null;
    especialidad: string | null;
    telefono?: string | null;
    asignado_en: Date;
  }>;
  mision_activa?: {
    id: string;
    codigo: string;
    titulo: string;
    tipo_mision: string;
    estado: string;
    fecha_despacho: Date | null;
    creado_en: Date;
    incidente?: {
      id: string;
      codigo: string;
      tipo?: string | null;
      direccion?: string | null;
      latitud?: number | null;
      longitud?: number | null;
    } | null;
  } | null;
  totalRecursos?: number;
  totalTrabajadores?: number;
}

export interface DatosCrearCuadrilla {
  nombre: string;
  cuadranteId: string;
  usuarioDelegadoId: string;
  creadoPorId: string;
}

export interface DatosActualizarCuadrilla {
  id: string;
  nombre: string;
  cuadranteId: string;
  usuarioDelegadoId: string;
  delegadoAnteriorId: string | null;
  actualizadoPorId: string;
  recursos: Array<{ recursoId: string; cantidad: number }>;
  trabajadores: Array<{ personalId: string }>;
}

export interface FiltrosListarCuadrillas {
  pagina: number;
  limite: number;
  busqueda?: string;
  cuadranteId?: string;
  estado?: "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE" | "INACTIVAS" | "TODAS";
  activo?: boolean | "true" | "false" | "all";
  incluirInactivas?: boolean;
  ordenarPor?: "nombre" | "estado" | "creadoEn";
  orden?: "asc" | "desc";
}

/**
 * Busca si existe una cuadrilla activa con el mismo nombre (insensible a mayúsculas y espacios).
 */
export async function buscarCuadrillaPorNombre(nombre: string) {
  const nombreLimpio = nombre.trim().toLowerCase();
  return await db
    .selectFrom("cuadrilla")
    .select(["id", "nombre"])
    .where(sql`LOWER(TRIM(nombre))`, "=", nombreLimpio)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();
}

/**
 * Consulta la cuadrilla por ID para validación de estado y existencia en operaciones de edición.
 */
export async function obtenerCuadrillaPorIdParaEdicion(
  id: string
): Promise<FilaCuadrillaParaEdicion | undefined> {
  return await db
    .selectFrom("cuadrilla")
    .select([
      "id",
      "nombre",
      "estado",
      "activo",
      "cuadrante_id",
      "usuario_delegado_id",
      "eliminado_en",
    ])
    .where("id", "=", id)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();
}

/**
 * Consulta el detalle unitario consolidado de una cuadrilla con sus recursos y trabajadores asignados.
 */
export async function obtenerCuadrillaDetalleUnitario(
  id: string
): Promise<FilaCuadrillaDetalleConsolidado | undefined> {
  const cuadrillaFila = await db
    .selectFrom("cuadrilla")
    .leftJoin("cuadrante", "cuadrante.id", "cuadrilla.cuadrante_id")
    .leftJoin("usuario", "usuario.id", "cuadrilla.usuario_delegado_id")
    .select([
      "cuadrilla.id as id",
      "cuadrilla.nombre as nombre",
      "cuadrilla.estado as estado",
      "cuadrilla.activo as activo",
      "cuadrilla.creado_en as creado_en",
      "cuadrilla.actualizado_en as actualizado_en",
      "cuadrilla.creado_por_id as creado_por_id",
      "cuadrilla.actualizado_por_id as actualizado_por_id",
      "cuadrilla.eliminado_en as eliminado_en",
      "cuadrilla.eliminado_por_id as eliminado_por_id",
      "cuadrante.id as cuadrante_id",
      "cuadrante.nombre as cuadrante_nombre",
      "cuadrante.codigo as cuadrante_codigo",
      "usuario.id as delegado_id",
      "usuario.nombre as delegado_nombre",
      "usuario.email as delegado_email",
      "usuario.rut as delegado_rut",
    ])
    .where("cuadrilla.id", "=", id)
    .executeTakeFirst();

  if (!cuadrillaFila) return undefined;

  // Consultar recursos asignados
  let recursos = await db
    .selectFrom("cuadrilla_recurso")
    .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
    .select([
      "cuadrilla_recurso.id as id",
      "cuadrilla_recurso.recurso_id as recurso_id",
      "recurso.nombre as nombre",
      "recurso.descripcion as descripcion",
      "recurso.detalles as detalles",
      "cuadrilla_recurso.cantidad_asignada as cantidad_asignada",
      "recurso.es_individual as es_individual",
    ])
    .where("cuadrilla_recurso.cuadrilla_id", "=", id)
    .where("cuadrilla_recurso.activo", "=", true)
    .where("cuadrilla_recurso.desvinculado_en", "is", null)
    .execute();

  // Si la cuadrilla fue dada de baja y no tiene recursos activos, traer su dotación histórica
  if (recursos.length === 0 && (cuadrillaFila.eliminado_en !== null || cuadrillaFila.activo === false)) {
    recursos = await db
      .selectFrom("cuadrilla_recurso")
      .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
      .select([
        "cuadrilla_recurso.id as id",
        "cuadrilla_recurso.recurso_id as recurso_id",
        "recurso.nombre as nombre",
        "recurso.descripcion as descripcion",
        "recurso.detalles as detalles",
        "cuadrilla_recurso.cantidad_asignada as cantidad_asignada",
        "recurso.es_individual as es_individual",
      ])
      .where("cuadrilla_recurso.cuadrilla_id", "=", id)
      .execute();
  }

  // Consultar trabajadores asignados
  let trabajadores = await db
    .selectFrom("cuadrilla_personal")
    .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
    .innerJoin("usuario", "usuario.id", "personal.usuario_id")
    .select([
      "cuadrilla_personal.id as id",
      "cuadrilla_personal.personal_id as personal_id",
      "usuario.id as usuario_id",
      "usuario.nombre as nombre",
      "usuario.rut as rut",
      "usuario.telefono as telefono",
      "personal.cargo as cargo",
      "personal.especialidad as especialidad",
      "cuadrilla_personal.asignado_en as asignado_en",
    ])
    .where("cuadrilla_personal.cuadrilla_id", "=", id)
    .where("cuadrilla_personal.activo", "=", true)
    .where("cuadrilla_personal.desvinculado_en", "is", null)
    .execute();

  if (trabajadores.length === 0 && (cuadrillaFila.eliminado_en !== null || cuadrillaFila.activo === false)) {
    trabajadores = await db
      .selectFrom("cuadrilla_personal")
      .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
      .innerJoin("usuario", "usuario.id", "personal.usuario_id")
      .select([
        "cuadrilla_personal.id as id",
        "cuadrilla_personal.personal_id as personal_id",
        "usuario.id as usuario_id",
        "usuario.nombre as nombre",
        "usuario.rut as rut",
        "usuario.telefono as telefono",
        "personal.cargo as cargo",
        "personal.especialidad as especialidad",
        "cuadrilla_personal.asignado_en as asignado_en",
      ])
      .where("cuadrilla_personal.cuadrilla_id", "=", id)
      .execute();
  }

  // Consultar misión activa si la cuadrilla se encuentra en misión
  const misionActivaFila = await db
    .selectFrom("mision")
    .leftJoin("incidente", "incidente.id", "mision.incidente_id")
    .select([
      "mision.id as mision_id",
      "mision.codigo as mision_codigo",
      "mision.titulo as mision_titulo",
      "mision.tipo_mision as tipo_mision",
      "mision.estado as mision_estado",
      "mision.fecha_inicio as fecha_despacho",
      "mision.creado_en as mision_creado_en",
      "incidente.id as incidente_id",
      "incidente.codigo as incidente_codigo",
      "incidente.tipo_afectacion as incidente_tipo",
      "incidente.direccion_texto as incidente_direccion",
      "incidente.latitud as incidente_latitud",
      "incidente.longitud as incidente_longitud",
    ])
    .where("mision.cuadrilla_id", "=", id)
    .where("mision.estado", "in", ["DESPACHADA", "EN_CURSO"])
    .orderBy(sql`CASE WHEN mision.estado = 'EN_CURSO' THEN 0 ELSE 1 END`, "asc")
    .orderBy(sql`mision.fecha_inicio DESC NULLS LAST`)
    .orderBy("mision.creado_en", "desc")
    .executeTakeFirst();

  let mision_activa: FilaCuadrillaDetalleConsolidado["mision_activa"] = null;
  if (misionActivaFila) {
    mision_activa = {
      id: misionActivaFila.mision_id,
      codigo: misionActivaFila.mision_codigo,
      titulo: misionActivaFila.mision_titulo,
      tipo_mision: misionActivaFila.tipo_mision,
      estado: misionActivaFila.mision_estado,
      fecha_despacho: misionActivaFila.fecha_despacho ?? misionActivaFila.mision_creado_en,
      creado_en: misionActivaFila.mision_creado_en,
      incidente: misionActivaFila.incidente_id
        ? {
            id: misionActivaFila.incidente_id,
            codigo: misionActivaFila.incidente_codigo ?? "",
            tipo: misionActivaFila.incidente_tipo ?? null,
            direccion: misionActivaFila.incidente_direccion ?? null,
            latitud:
              misionActivaFila.incidente_latitud != null
                ? Number(misionActivaFila.incidente_latitud)
                : null,
            longitud:
              misionActivaFila.incidente_longitud != null
                ? Number(misionActivaFila.incidente_longitud)
                : null,
          }
        : null,
    };
  }

  return {
    id: cuadrillaFila.id,
    nombre: cuadrillaFila.nombre,
    estado: cuadrillaFila.estado as "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE",
    activo: Boolean(cuadrillaFila.activo ?? (cuadrillaFila.eliminado_en == null)),
    creado_en: cuadrillaFila.creado_en,
    actualizado_en: cuadrillaFila.actualizado_en ?? null,
    creado_por_id: cuadrillaFila.creado_por_id ?? null,
    actualizado_por_id: cuadrillaFila.actualizado_por_id ?? null,
    eliminado_en: cuadrillaFila.eliminado_en ?? null,
    eliminado_por_id: cuadrillaFila.eliminado_por_id ?? null,
    cuadrante_id: cuadrillaFila.cuadrante_id,
    cuadrante_nombre: cuadrillaFila.cuadrante_nombre,
    cuadrante_codigo: cuadrillaFila.cuadrante_codigo ?? null,
    delegado_id: cuadrillaFila.delegado_id,
    delegado_nombre: cuadrillaFila.delegado_nombre,
    delegado_email: cuadrillaFila.delegado_email,
    delegado_rut: cuadrillaFila.delegado_rut,
    recursos: recursos.map((r) => ({
      id: r.id,
      recurso_id: r.recurso_id,
      nombre: r.nombre,
      cantidad_asignada: Number(r.cantidad_asignada),
      es_individual: Boolean(r.es_individual),
      descripcion: r.descripcion ?? null,
      detalles: (r.detalles as Record<string, unknown>) ?? null,
    })),
    trabajadores: trabajadores.map((t) => ({
      id: t.id,
      personal_id: t.personal_id,
      usuario_id: t.usuario_id,
      nombre: t.nombre,
      rut: t.rut,
      cargo: t.cargo,
      especialidad: t.especialidad,
      telefono: t.telefono ?? null,
      asignado_en: t.asignado_en,
    })),
    mision_activa,
  };
}

/**
 * Construye un patrón ILIKE escapando los comodines SQL (`\`, `%` y `_`)
 * para que se busquen como texto literal (BUG-H80-API-05).
 */
export function construirPatronBusqueda(termino: string): string {
  const textoSanitizado = termino.trim().replace(/[\\%_]/g, "\\$&");
  return `%${textoSanitizado}%`;
}

/**
 * Consulta el listado paginado de cuadrillas con filtros territoriales, de estado y búsqueda parcial.
 */
export async function listarCuadrillasPaginadas(filtros: FiltrosListarCuadrillas): Promise<{
  cuadrillas: FilaCuadrillaDetalleConsolidado[];
  total: number;
}> {
  let consultaBase = db
    .selectFrom("cuadrilla")
    .leftJoin("cuadrante", "cuadrante.id", "cuadrilla.cuadrante_id")
    .leftJoin("usuario", "usuario.id", "cuadrilla.usuario_delegado_id");

  const soloInactivas =
    filtros.estado === "INACTIVAS" ||
    filtros.activo === false ||
    filtros.activo === "false";

  const todasLasCuadrillas =
    filtros.estado === "TODAS" ||
    filtros.activo === "all" ||
    filtros.incluirInactivas === true;

  if (soloInactivas) {
    consultaBase = consultaBase.where((eb) =>
      eb.or([
        eb("cuadrilla.activo", "=", false),
        eb("cuadrilla.eliminado_en", "is not", null),
      ])
    );
  } else if (!todasLasCuadrillas) {
    if (filtros.estado === "NO_DISPONIBLE" && filtros.activo === undefined) {
      // Admite cuadrillas NO_DISPONIBLE tanto activas como inactivas
    } else {
      consultaBase = consultaBase
        .where("cuadrilla.activo", "=", true)
        .where("cuadrilla.eliminado_en", "is", null);
    }
  }

  if (filtros.cuadranteId) {
    consultaBase = consultaBase.where("cuadrilla.cuadrante_id", "=", filtros.cuadranteId);
  }

  if (filtros.estado && filtros.estado !== "TODAS" && filtros.estado !== "INACTIVAS") {
    consultaBase = consultaBase.where("cuadrilla.estado", "=", filtros.estado);
  }

  if (filtros.busqueda && filtros.busqueda.trim() !== "") {
    const termino = construirPatronBusqueda(filtros.busqueda);
    consultaBase = consultaBase.where((eb) =>
      eb.or([
        eb("cuadrilla.nombre", "ilike", termino),
        eb("usuario.nombre", "ilike", termino),
        eb("usuario.rut", "ilike", termino),
      ])
    );
  }

  // 1. Obtener conteo total
  const conteoFila = await consultaBase
    .select((eb) => eb.fn.count("cuadrilla.id").as("total"))
    .executeTakeFirst();

  const total = Number(conteoFila?.total ?? 0);
  if (total === 0) {
    return { cuadrillas: [], total: 0 };
  }

  // 2. Obtener cuadrillas del lote paginado
  const offset = (filtros.pagina - 1) * filtros.limite;
  let consultaLote = consultaBase
    .select([
      "cuadrilla.id as id",
      "cuadrilla.nombre as nombre",
      "cuadrilla.estado as estado",
      "cuadrilla.activo as activo",
      "cuadrilla.creado_en as creado_en",
      "cuadrilla.actualizado_en as actualizado_en",
      "cuadrilla.creado_por_id as creado_por_id",
      "cuadrilla.actualizado_por_id as actualizado_por_id",
      "cuadrilla.eliminado_en as eliminado_en",
      "cuadrilla.eliminado_por_id as eliminado_por_id",
      "cuadrante.id as cuadrante_id",
      "cuadrante.nombre as cuadrante_nombre",
      "cuadrante.codigo as cuadrante_codigo",
      "usuario.id as delegado_id",
      "usuario.nombre as delegado_nombre",
      "usuario.email as delegado_email",
      "usuario.rut as delegado_rut",
    ]);

  const dir = filtros.orden ?? "asc";
  switch (filtros.ordenarPor) {
    case "nombre":
      consultaLote = consultaLote.orderBy("cuadrilla.nombre", dir);
      break;
    case "estado":
      consultaLote = consultaLote.orderBy("cuadrilla.estado", dir);
      break;
    case "creadoEn":
      consultaLote = consultaLote.orderBy("cuadrilla.creado_en", dir);
      break;
    default:
      consultaLote = consultaLote.orderBy("cuadrilla.creado_en", "desc");
      break;
  }

  const cuadrillasLote = await consultaLote
    .orderBy("cuadrilla.id", "asc")
    .limit(filtros.limite)
    .offset(offset)
    .execute();

  // Página fuera de rango: evitar `WHERE ... IN ()` y responder listado vacío
  if (cuadrillasLote.length === 0) {
    return { cuadrillas: [], total };
  }

  const cuadrillaIds = cuadrillasLote.map((c) => c.id);

  // 3. Obtener recursos y trabajadores asignados activos para el lote
  const recursosLote = await db
    .selectFrom("cuadrilla_recurso")
    .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
    .select([
      "cuadrilla_recurso.id as id",
      "cuadrilla_recurso.cuadrilla_id as cuadrilla_id",
      "cuadrilla_recurso.recurso_id as recurso_id",
      "recurso.nombre as nombre",
      "recurso.descripcion as descripcion",
      "recurso.detalles as detalles",
      "cuadrilla_recurso.cantidad_asignada as cantidad_asignada",
      "recurso.es_individual as es_individual",
    ])
    .where("cuadrilla_recurso.cuadrilla_id", "in", cuadrillaIds)
    .where("cuadrilla_recurso.desvinculado_en", "is", null)
    .execute();

  const trabajadoresLote = await db
    .selectFrom("cuadrilla_personal")
    .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
    .innerJoin("usuario", "usuario.id", "personal.usuario_id")
    .select([
      "cuadrilla_personal.id as id",
      "cuadrilla_personal.cuadrilla_id as cuadrilla_id",
      "cuadrilla_personal.personal_id as personal_id",
      "usuario.id as usuario_id",
      "usuario.nombre as nombre",
      "usuario.rut as rut",
      "usuario.telefono as telefono",
      "personal.cargo as cargo",
      "personal.especialidad as especialidad",
      "cuadrilla_personal.asignado_en as asignado_en",
    ])
    .where("cuadrilla_personal.cuadrilla_id", "in", cuadrillaIds)
    .where("cuadrilla_personal.desvinculado_en", "is", null)
    .execute();

  // Agrupar por cuadrilla_id
  const recursosPorCuadrilla = new Map<string, Array<{
    id: string;
    recurso_id: string;
    nombre: string;
    cantidad_asignada: number;
    es_individual: boolean;
    descripcion?: string | null;
    detalles?: Record<string, unknown> | null;
  }>>();

  for (const r of recursosLote) {
    const arr = recursosPorCuadrilla.get(r.cuadrilla_id) ?? [];
    arr.push({
      id: r.id,
      recurso_id: r.recurso_id,
      nombre: r.nombre,
      cantidad_asignada: Number(r.cantidad_asignada),
      es_individual: Boolean(r.es_individual),
      descripcion: r.descripcion ?? null,
      detalles: (r.detalles as Record<string, unknown>) ?? null,
    });
    recursosPorCuadrilla.set(r.cuadrilla_id, arr);
  }

  const trabajadoresPorCuadrilla = new Map<string, Array<{
    id: string;
    personal_id: string;
    usuario_id: string;
    nombre: string;
    rut: string | null;
    cargo: string | null;
    especialidad: string | null;
    telefono?: string | null;
    asignado_en: Date;
  }>>();

  for (const t of trabajadoresLote) {
    const arr = trabajadoresPorCuadrilla.get(t.cuadrilla_id) ?? [];
    arr.push({
      id: t.id,
      personal_id: t.personal_id,
      usuario_id: t.usuario_id,
      nombre: t.nombre,
      rut: t.rut,
      cargo: t.cargo,
      especialidad: t.especialidad,
      telefono: t.telefono ?? null,
      asignado_en: t.asignado_en,
    });
    trabajadoresPorCuadrilla.set(t.cuadrilla_id, arr);
  }

  const cuadrillasConsolidadas: FilaCuadrillaDetalleConsolidado[] = cuadrillasLote.map((c) => {
    const recs = recursosPorCuadrilla.get(c.id) ?? [];
    const trabs = trabajadoresPorCuadrilla.get(c.id) ?? [];
    return {
      id: c.id,
      nombre: c.nombre,
      estado: c.estado as "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE",
      activo: Boolean(c.activo ?? (c.eliminado_en == null)),
      creado_en: c.creado_en,
      actualizado_en: c.actualizado_en ?? null,
      creado_por_id: c.creado_por_id ?? null,
      actualizado_por_id: c.actualizado_por_id ?? null,
      eliminado_en: c.eliminado_en ?? null,
      eliminado_por_id: c.eliminado_por_id ?? null,
      cuadrante_id: c.cuadrante_id,
      cuadrante_nombre: c.cuadrante_nombre,
      cuadrante_codigo: c.cuadrante_codigo ?? null,
      delegado_id: c.delegado_id,
      delegado_nombre: c.delegado_nombre,
      delegado_email: c.delegado_email,
      delegado_rut: c.delegado_rut,
      recursos: recs,
      trabajadores: trabs,
      totalRecursos: recs.length,
      totalTrabajadores: trabs.length,
    };
  });

  return {
    cuadrillas: cuadrillasConsolidadas,
    total,
  };
}

/**
 * Inserta la nueva cuadrilla y promueve al usuario a 'DELEGADO_CUADRILLA' si aún no lo es (H79).
 */
export async function insertarCuadrillaConDelegado(
  datos: DatosCrearCuadrilla,
  rolDelegadoId: string,
  usuarioActualRolCodigo?: string
): Promise<FilaCuadrillaDetalleConsolidado> {
  return await db.transaction().execute(async (trx) => {
    // 1. Insertar la cuadrilla en estado inicial DISPONIBLE
    const cuadrillaInsertada = await trx
      .insertInto("cuadrilla")
      .values({
        nombre: datos.nombre.trim(),
        estado: "DISPONIBLE",
        cuadrante_id: datos.cuadranteId,
        usuario_delegado_id: datos.usuarioDelegadoId,
        creado_por_id: datos.creadoPorId,
      })
      .returning(["id", "nombre", "estado", "creado_en", "creado_por_id", "cuadrante_id", "usuario_delegado_id"])
      .executeTakeFirstOrThrow();

    // 2. Si el usuario no tiene el rol DELEGADO_CUADRILLA, promoverlo y registrar en auditoría
    if (usuarioActualRolCodigo !== "DELEGADO_CUADRILLA") {
      await trx
        .updateTable("usuario")
        .set({ rol_id: rolDelegadoId })
        .where("id", "=", datos.usuarioDelegadoId)
        .execute();

      await trx
        .insertInto("log_cambios_usuarios")
        .values({
          usuario_modificado_id: datos.usuarioDelegadoId,
          modificado_por_id: datos.creadoPorId,
          campos_modificados: JSON.stringify({
            rol_id: rolDelegadoId,
            rol_codigo: "DELEGADO_CUADRILLA",
            motivo: `Promoción automática al designar líder de la cuadrilla ${datos.nombre.trim()}`,
          }),
        })
        .execute();
    }

    // 3. Consultar datos consolidados para la respuesta
    const filaConsolidada = await trx
      .selectFrom("cuadrilla")
      .leftJoin("cuadrante", "cuadrante.id", "cuadrilla.cuadrante_id")
    .leftJoin("usuario", "usuario.id", "cuadrilla.usuario_delegado_id")
      .select([
        "cuadrilla.id as id",
        "cuadrilla.nombre as nombre",
        "cuadrilla.estado as estado",
        "cuadrilla.creado_en as creado_en",
        "cuadrilla.creado_por_id as creado_por_id",
        "cuadrante.id as cuadrante_id",
        "cuadrante.nombre as cuadrante_nombre",
        "cuadrante.codigo as cuadrante_codigo",
        "usuario.id as delegado_id",
        "usuario.nombre as delegado_nombre",
        "usuario.email as delegado_email",
        "usuario.rut as delegado_rut",
      ])
      .where("cuadrilla.id", "=", cuadrillaInsertada.id)
      .executeTakeFirstOrThrow();

    return {
      id: filaConsolidada.id,
      nombre: filaConsolidada.nombre,
      estado: filaConsolidada.estado as "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE",
      creado_en: filaConsolidada.creado_en,
      actualizado_en: null,
      creado_por_id: filaConsolidada.creado_por_id ?? null,
      actualizado_por_id: null,
      cuadrante_id: filaConsolidada.cuadrante_id,
      cuadrante_nombre: filaConsolidada.cuadrante_nombre,
      cuadrante_codigo: filaConsolidada.cuadrante_codigo ?? null,
      delegado_id: filaConsolidada.delegado_id,
      delegado_nombre: filaConsolidada.delegado_nombre,
      delegado_email: filaConsolidada.delegado_email,
      delegado_rut: filaConsolidada.delegado_rut,
      recursos: [],
      trabajadores: [],
      totalRecursos: 0,
      totalTrabajadores: 0,
    };
  });
}

/**
 * Verifica si la cuadrilla posee misiones activas en curso en el sistema.
 */
export async function verificarMisionesActivasCuadrilla(
  cuadrillaId: string
): Promise<boolean> {
  const misionActiva = await db
    .selectFrom("mision")
    .select(["id", "codigo", "estado"])
    .where("cuadrilla_id", "=", cuadrillaId)
    .where("estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
    .executeTakeFirst();

  return Boolean(misionActiva);
}

/**
 * Valida si existe otra cuadrilla activa con el mismo nombre (insensible a mayúsculas y espacios).
 */
export async function buscarCuadrillaPorNombreExcluyendoId(
  nombre: string,
  cuadrillaId: string
) {
  const nombreLimpio = nombre.trim().toLowerCase();
  return await db
    .selectFrom("cuadrilla")
    .select(["id", "nombre"])
    .where(sql`LOWER(TRIM(nombre))`, "=", nombreLimpio)
    .where("id", "!=", cuadrillaId)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();
}

/**
 * Consulta la cuadrante por ID y verifica si está activa.
 */
export async function obtenerCuadrantePorId(cuadranteId: string) {
  return await db
    .selectFrom("cuadrante")
    .select(["id", "nombre", "activo"])
    .where("id", "=", cuadranteId)
    .executeTakeFirst();
}

/**
 * Consulta un usuario por ID con su información de rol y estado activo.
 */
export async function obtenerUsuarioPorId(usuarioId: string) {
  return await db
    .selectFrom("usuario")
    .leftJoin("rol", "rol.id", "usuario.rol_id")
    .select([
      "usuario.id as id",
      "usuario.nombre as nombre",
      "usuario.email as email",
      "usuario.rut as rut",
      "usuario.activo as activo",
      "usuario.rol_id as rol_id",
      "usuario.cuadrante_id as cuadrante_id",
      "rol.codigo as rol_codigo",
    ])
    .where("usuario.id", "=", usuarioId)
    .executeTakeFirst();
}

/**
 * Cuenta cuántas otras cuadrillas activas lidera un usuario.
 */
export async function contarOtrasCuadrillasActivasPorDelegado(
  usuarioId: string,
  excluirCuadrillaId: string
): Promise<number> {
  const resultado = await db
    .selectFrom("cuadrilla")
    .select((eb) => eb.fn.count("id").as("total"))
    .where("usuario_delegado_id", "=", usuarioId)
    .where("id", "!=", excluirCuadrillaId)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  return Number(resultado?.total ?? 0);
}

/**
 * Obtiene el rol correspondiente a un código (ej. DELEGADO_CUADRILLA o BRIGADISTA).
 */
export async function obtenerRolPorCodigo(codigo: string) {
  return await db
    .selectFrom("rol")
    .select(["id", "codigo", "nombre"])
    .where("codigo", "=", codigo)
    .executeTakeFirst();
}

/**
 * Obtiene y valida las fichas de personal solicitadas para verificar su estado operativo.
 */
export async function obtenerPersonalParaAsignacion(personalIds: string[]) {
  if (personalIds.length === 0) return [];

  return await db
    .selectFrom("personal")
    .innerJoin("usuario", "usuario.id", "personal.usuario_id")
    .select([
      "personal.id as id",
      "personal.usuario_id as usuario_id",
      "usuario.nombre as nombre",
      "usuario.rut as rut",
      "usuario.activo as usuario_activo",
      "personal.cargo as cargo",
      "personal.especialidad as especialidad",
      "usuario.estado_operativo as estado_operativo",
      "personal.disponible_terreno as disponible_terreno",
    ])
    .where("personal.id", "in", personalIds)
    .execute();
}

/**
 * Obtiene y valida los recursos logísticos solicitados en bodega/inventario.
 */
export async function obtenerRecursosParaAsignacion(recursoIds: string[]) {
  if (recursoIds.length === 0) return [];

  return await db
    .selectFrom("recurso")
    .select([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
    ])
    .where("id", "in", recursoIds)
    .execute();
}

/**
 * Verifica si algún recurso individual ya está asignado a otra cuadrilla activa.
 */
export async function obtenerRecursosIndividualesAsignadosAOtrasCuadrillas(
  recursoIds: string[],
  excluirCuadrillaId: string
) {
  if (recursoIds.length === 0) return [];

  return await db
    .selectFrom("cuadrilla_recurso")
    .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
    .innerJoin("cuadrilla", "cuadrilla.id", "cuadrilla_recurso.cuadrilla_id")
    .select([
      "recurso.id as recurso_id",
      "recurso.nombre as recurso_nombre",
      "cuadrilla.nombre as cuadrilla_nombre",
    ])
    .where("cuadrilla_recurso.recurso_id", "in", recursoIds)
    .where("recurso.es_individual", "=", true)
    .where("cuadrilla.id", "!=", excluirCuadrillaId)
    .where("cuadrilla.eliminado_en", "is", null)
    .where("cuadrilla_recurso.desvinculado_en", "is", null)
    .execute();
}

/**
 * Verifica si un usuario designado como delegado ya está asignado a otra cuadrilla activa
 * (sea como líder delegado o como trabajador en cuadrilla_personal).
 */
export async function verificarDelegadoAsignadoAOtraCuadrilla(
  usuarioDelegadoId: string,
  excluirCuadrillaId: string | null
) {
  // 1. ¿Lidera otra cuadrilla activa?
  let queryLider = db
    .selectFrom("cuadrilla")
    .select(["id", "nombre"])
    .where("usuario_delegado_id", "=", usuarioDelegadoId)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null);

  if (excluirCuadrillaId) {
    queryLider = queryLider.where("id", "!=", excluirCuadrillaId);
  }

  const cuadrillaComoLider = await queryLider.executeTakeFirst();

  if (cuadrillaComoLider) {
    return {
      asignado: true,
      rolEnOtra: "delegado" as const,
      cuadrillaNombre: cuadrillaComoLider.nombre,
    };
  }

  // 2. ¿Es trabajador en otra cuadrilla activa?
  let queryTrabajador = db
    .selectFrom("cuadrilla_personal")
    .innerJoin("cuadrilla", "cuadrilla.id", "cuadrilla_personal.cuadrilla_id")
    .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
    .select(["cuadrilla.id", "cuadrilla.nombre"])
    .where("personal.usuario_id", "=", usuarioDelegadoId)
    .where("cuadrilla.activo", "=", true)
    .where("cuadrilla.eliminado_en", "is", null)
    .where("cuadrilla_personal.activo", "=", true)
    .where("cuadrilla_personal.desvinculado_en", "is", null);

  if (excluirCuadrillaId) {
    queryTrabajador = queryTrabajador.where("cuadrilla.id", "!=", excluirCuadrillaId);
  }

  const cuadrillaComoTrabajador = await queryTrabajador.executeTakeFirst();

  if (cuadrillaComoTrabajador) {
    return {
      asignado: true,
      rolEnOtra: "trabajador" as const,
      cuadrillaNombre: cuadrillaComoTrabajador.nombre,
    };
  }

  return { asignado: false, rolEnOtra: null, cuadrillaNombre: null };
}

/**
 * Obtiene si alguno de los funcionarios solicitados ya forma parte de otra cuadrilla activa
 * (sea como trabajador o como delegado de dicha cuadrilla).
 */
export async function obtenerTrabajadoresAsignadosAOtrasCuadrillas(
  personalIds: string[],
  excluirCuadrillaId: string
) {
  if (personalIds.length === 0) return [];

  // Buscar si están en cuadrilla_personal de otra cuadrilla activa
  const comoTrabajadores = await db
    .selectFrom("cuadrilla_personal")
    .innerJoin("cuadrilla", "cuadrilla.id", "cuadrilla_personal.cuadrilla_id")
    .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
    .innerJoin("usuario", "usuario.id", "personal.usuario_id")
    .select([
      "personal.id as personal_id",
      "usuario.nombre as nombre",
      "cuadrilla.id as cuadrilla_id",
      "cuadrilla.nombre as cuadrilla_nombre",
    ])
    .where("cuadrilla_personal.personal_id", "in", personalIds)
    .where("cuadrilla.id", "!=", excluirCuadrillaId)
    .where("cuadrilla.activo", "=", true)
    .where("cuadrilla.eliminado_en", "is", null)
    .where("cuadrilla_personal.activo", "=", true)
    .where("cuadrilla_personal.desvinculado_en", "is", null)
    .execute();

  if (comoTrabajadores.length > 0) {
    return comoTrabajadores;
  }

  // Buscar si su usuario_id es delegado de otra cuadrilla activa
  const comoDelegados = await db
    .selectFrom("personal")
    .innerJoin("usuario", "usuario.id", "personal.usuario_id")
    .innerJoin("cuadrilla", "cuadrilla.usuario_delegado_id", "usuario.id")
    .select([
      "personal.id as personal_id",
      "usuario.nombre as nombre",
      "cuadrilla.id as cuadrilla_id",
      "cuadrilla.nombre as cuadrilla_nombre",
    ])
    .where("personal.id", "in", personalIds)
    .where("cuadrilla.id", "!=", excluirCuadrillaId)
    .where("cuadrilla.activo", "=", true)
    .where("cuadrilla.eliminado_en", "is", null)
    .execute();

  return comoDelegados;
}

/**
 * Ejecuta atómicamente la actualización de la cuadrilla, reasignación de roles y su dotación completa.
 */
export async function actualizarCuadrillaConDotacionTransaccional(
  datos: DatosActualizarCuadrilla,
  rolDelegadoId: string,
  rolBrigadistaId: string | null
): Promise<FilaCuadrillaDetalleConsolidado> {
  return await db.transaction().execute(async (trx) => {
    // 1. Actualizar datos base de la cuadrilla y registrar auditoría
    await trx
      .updateTable("cuadrilla")
      .set({
        nombre: datos.nombre.trim(),
        cuadrante_id: datos.cuadranteId,
        usuario_delegado_id: datos.usuarioDelegadoId,
        actualizado_por_id: datos.actualizadoPorId,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", datos.id)
      .execute();

    // 2. Gestión de roles ante cambio de delegado
    if (datos.delegadoAnteriorId && datos.delegadoAnteriorId !== datos.usuarioDelegadoId) {
      // Verificar si el delegado saliente lidera otra cuadrilla activa
      const otrasCuadrillas = await trx
        .selectFrom("cuadrilla")
        .select((eb) => eb.fn.count("id").as("total"))
        .where("usuario_delegado_id", "=", datos.delegadoAnteriorId)
        .where("id", "!=", datos.id)
        .where("eliminado_en", "is", null)
        .executeTakeFirst();

      const tieneOtras = Number(otrasCuadrillas?.total ?? 0) > 0;

      // Si no lidera otra cuadrilla y existe el rol brigadista, revertir rol
      if (!tieneOtras && rolBrigadistaId) {
        await trx
          .updateTable("usuario")
          .set({ rol_id: rolBrigadistaId })
          .where("id", "=", datos.delegadoAnteriorId)
          .execute();

        await trx
          .insertInto("log_cambios_usuarios")
          .values({
            usuario_modificado_id: datos.delegadoAnteriorId,
            modificado_por_id: datos.actualizadoPorId,
            campos_modificados: JSON.stringify({
              rol_id: rolBrigadistaId,
              rol_codigo: "BRIGADISTA",
              motivo: `Reversión automática de rol al dejar liderazgo de cuadrilla ${datos.nombre.trim()}`,
            }),
          })
          .execute();
      }

      // Al nuevo delegado, verificar si necesita promoción al rol DELEGADO_CUADRILLA
      const nuevoDelegadoActual = await trx
        .selectFrom("usuario")
        .leftJoin("rol", "rol.id", "usuario.rol_id")
        .select(["usuario.id", "rol.codigo as rol_codigo"])
        .where("usuario.id", "=", datos.usuarioDelegadoId)
        .executeTakeFirst();

      if (nuevoDelegadoActual && nuevoDelegadoActual.rol_codigo !== "DELEGADO_CUADRILLA") {
        await trx
          .updateTable("usuario")
          .set({ rol_id: rolDelegadoId })
          .where("id", "=", datos.usuarioDelegadoId)
          .execute();

        await trx
          .insertInto("log_cambios_usuarios")
          .values({
            usuario_modificado_id: datos.usuarioDelegadoId,
            modificado_por_id: datos.actualizadoPorId,
            campos_modificados: JSON.stringify({
              rol_id: rolDelegadoId,
              rol_codigo: "DELEGADO_CUADRILLA",
              motivo: `Promoción automática a Delegado al asumir liderazgo de cuadrilla ${datos.nombre.trim()}`,
            }),
          })
          .execute();
      }
    }

    // 3. Reconciliación de trabajadores (cuadrilla_personal) preservando histórico (BUG-H82-API-02)
    const trabajadoresActuales = await trx
      .selectFrom("cuadrilla_personal")
      .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
      .select([
        "cuadrilla_personal.id as id",
        "cuadrilla_personal.personal_id as personal_id",
        "personal.usuario_id as usuario_id",
      ])
      .where("cuadrilla_personal.cuadrilla_id", "=", datos.id)
      .where("cuadrilla_personal.activo", "=", true)
      .where("cuadrilla_personal.desvinculado_en", "is", null)
      .execute();

    const nuevosPersonalIds = new Set(datos.trabajadores.map((t) => t.personalId));
    const actualesPersonalIds = new Set(trabajadoresActuales.map((t) => t.personal_id));

    // Desvincular lógicamente los trabajadores removidos
    const trabajadoresARemover = trabajadoresActuales.filter(
      (t) => !nuevosPersonalIds.has(t.personal_id)
    );

    if (trabajadoresARemover.length > 0) {
      await trx
        .updateTable("cuadrilla_personal")
        .set({
          activo: false,
          desvinculado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "in", trabajadoresARemover.map((t) => t.id))
        .execute();

      for (const t of trabajadoresARemover) {
        const enOtra = await verificarUsuarioEnOtrasUnidadesActivas(
          trx,
          t.usuario_id,
          t.personal_id,
          datos.id
        );
        if (!enOtra) {
          await trx
            .updateTable("usuario")
            .set({ estado_operativo: "disponible" })
            .where("id", "=", t.usuario_id)
            .where("activo", "=", true)
            .execute();
        }
      }
    }

    // Insertar sólo los trabajadores nuevos
    const trabajadoresAInsertar = datos.trabajadores.filter(
      (t) => !actualesPersonalIds.has(t.personalId)
    );

    if (trabajadoresAInsertar.length > 0) {
      await trx
        .insertInto("cuadrilla_personal")
        .values(
          trabajadoresAInsertar.map((t) => ({
            cuadrilla_id: datos.id,
            personal_id: t.personalId,
            activo: true,
            desvinculado_en: null,
          }))
        )
        .execute();
    }

    // 4. Sincronización transaccional de inventario (BUG-H81-API-05) y reconciliación de cuadrilla_recurso
    const recursosPrevios = await trx
      .selectFrom("cuadrilla_recurso")
      .select(["id", "recurso_id", "cantidad_asignada"])
      .where("cuadrilla_id", "=", datos.id)
      .where("activo", "=", true)
      .where("desvinculado_en", "is", null)
      .execute();

    const mapaPrevios = new Map<string, { id: string; cantidad: number }>();
    for (const r of recursosPrevios) {
      mapaPrevios.set(r.recurso_id, { id: r.id, cantidad: Number(r.cantidad_asignada) });
    }

    const mapaNuevos = new Map<string, number>();
    for (const r of datos.recursos) {
      mapaNuevos.set(r.recursoId, Number(r.cantidad));
    }

    const todosRecursoIds = new Set([
      ...mapaPrevios.keys(),
      ...mapaNuevos.keys(),
    ]);

    for (const recursoId of todosRecursoIds) {
      const cantPrevia = mapaPrevios.get(recursoId)?.cantidad ?? 0;
      const cantNueva = mapaNuevos.get(recursoId) ?? 0;
      const delta = cantNueva - cantPrevia;

      if (delta !== 0) {
        await trx
          .updateTable("recurso")
          .set({
            cantidad_en_uso: sql`GREATEST(0, COALESCE(cantidad_en_uso, 0) + ${delta})`,
          })
          .where("id", "=", recursoId)
          .execute();
      }
    }

    // Desvincular lógicamente los recursos que ya no figuran en la cuadrilla
    const recursosARemover = recursosPrevios.filter((r) => !mapaNuevos.has(r.recurso_id));
    if (recursosARemover.length > 0) {
      await trx
        .updateTable("cuadrilla_recurso")
        .set({
          activo: false,
          desvinculado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "in", recursosARemover.map((r) => r.id))
        .execute();
    }

    // Actualizar o insertar recursos
    for (const r of datos.recursos) {
      const previo = mapaPrevios.get(r.recursoId);
      if (previo) {
        if (previo.cantidad !== Number(r.cantidad)) {
          await trx
            .updateTable("cuadrilla_recurso")
            .set({
              cantidad_asignada: Number(r.cantidad),
            })
            .where("id", "=", previo.id)
            .execute();
        }
      } else {
        await trx
          .insertInto("cuadrilla_recurso")
          .values({
            cuadrilla_id: datos.id,
            recurso_id: r.recursoId,
            cantidad_asignada: r.cantidad,
            activo: true,
            desvinculado_en: null,
          })
          .execute();
      }
    }

    // 5. Consultar entidad consolidada para la respuesta
    const cuadrillaFila = await trx
      .selectFrom("cuadrilla")
      .leftJoin("cuadrante", "cuadrante.id", "cuadrilla.cuadrante_id")
    .leftJoin("usuario", "usuario.id", "cuadrilla.usuario_delegado_id")
      .select([
        "cuadrilla.id as id",
        "cuadrilla.nombre as nombre",
        "cuadrilla.estado as estado",
        "cuadrilla.activo as activo",
        "cuadrilla.creado_en as creado_en",
        "cuadrilla.actualizado_en as actualizado_en",
        "cuadrilla.creado_por_id as creado_por_id",
        "cuadrilla.actualizado_por_id as actualizado_por_id",
        "cuadrilla.eliminado_en as eliminado_en",
        "cuadrilla.eliminado_por_id as eliminado_por_id",
        "cuadrante.id as cuadrante_id",
        "cuadrante.nombre as cuadrante_nombre",
        "cuadrante.codigo as cuadrante_codigo",
        "usuario.id as delegado_id",
        "usuario.nombre as delegado_nombre",
        "usuario.email as delegado_email",
        "usuario.rut as delegado_rut",
      ])
      .where("cuadrilla.id", "=", datos.id)
      .executeTakeFirstOrThrow();

    // Obtener recursos asignados activos
    const recursosAsignados = await trx
      .selectFrom("cuadrilla_recurso")
      .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
      .select([
        "cuadrilla_recurso.id as id",
        "cuadrilla_recurso.recurso_id as recurso_id",
        "recurso.nombre as nombre",
        "recurso.descripcion as descripcion",
        "recurso.detalles as detalles",
        "cuadrilla_recurso.cantidad_asignada as cantidad_asignada",
        "recurso.es_individual as es_individual",
      ])
      .where("cuadrilla_recurso.cuadrilla_id", "=", datos.id)
      .where("cuadrilla_recurso.activo", "=", true)
      .where("cuadrilla_recurso.desvinculado_en", "is", null)
      .execute();

    // Obtener trabajadores asignados activos
    const trabajadoresAsignados = await trx
      .selectFrom("cuadrilla_personal")
      .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
      .innerJoin("usuario", "usuario.id", "personal.usuario_id")
      .select([
        "cuadrilla_personal.id as id",
        "cuadrilla_personal.personal_id as personal_id",
        "usuario.id as usuario_id",
        "usuario.nombre as nombre",
        "usuario.rut as rut",
        "usuario.telefono as telefono",
        "personal.cargo as cargo",
        "personal.especialidad as especialidad",
        "cuadrilla_personal.asignado_en as asignado_en",
      ])
      .where("cuadrilla_personal.cuadrilla_id", "=", datos.id)
      .where("cuadrilla_personal.activo", "=", true)
      .where("cuadrilla_personal.desvinculado_en", "is", null)
      .execute();

    return {
      id: cuadrillaFila.id,
      nombre: cuadrillaFila.nombre,
      estado: cuadrillaFila.estado as "DISPONIBLE" | "EN_MISION" | "NO_DISPONIBLE",
      activo: Boolean(cuadrillaFila.activo ?? (cuadrillaFila.eliminado_en == null)),
      creado_en: cuadrillaFila.creado_en,
      actualizado_en: cuadrillaFila.actualizado_en ?? null,
      creado_por_id: cuadrillaFila.creado_por_id ?? null,
      actualizado_por_id: cuadrillaFila.actualizado_por_id ?? null,
      eliminado_en: cuadrillaFila.eliminado_en ?? null,
      eliminado_por_id: cuadrillaFila.eliminado_por_id ?? null,
      cuadrante_id: cuadrillaFila.cuadrante_id,
      cuadrante_nombre: cuadrillaFila.cuadrante_nombre,
      cuadrante_codigo: cuadrillaFila.cuadrante_codigo ?? null,
      delegado_id: cuadrillaFila.delegado_id,
      delegado_nombre: cuadrillaFila.delegado_nombre,
      delegado_email: cuadrillaFila.delegado_email,
      delegado_rut: cuadrillaFila.delegado_rut,
      recursos: recursosAsignados.map((r) => ({
        id: r.id,
        recurso_id: r.recurso_id,
        nombre: r.nombre,
        cantidad_asignada: Number(r.cantidad_asignada),
        es_individual: Boolean(r.es_individual),
        descripcion: r.descripcion ?? null,
        detalles: (r.detalles as Record<string, unknown>) ?? null,
      })),
      trabajadores: trabajadoresAsignados.map((t) => ({
        id: t.id,
        personal_id: t.personal_id,
        usuario_id: t.usuario_id,
        nombre: t.nombre,
        rut: t.rut,
        cargo: t.cargo,
        especialidad: t.especialidad,
        telefono: t.telefono ?? null,
        asignado_en: t.asignado_en,
      })),
      totalRecursos: recursosAsignados.length,
      totalTrabajadores: trabajadoresAsignados.length,
    };
  });
}

export interface ResultadoDesactivarCuadrilla {
  id: string;
  nombre: string;
  activo: boolean;
  estado: string;
  recursosDesvinculados: number;
  trabajadoresDesvinculados: number;
  delegadoRevertido: boolean;
  eliminadoEn: Date;
  eliminadoPorId: string;
}

/**
 * Desactiva mediante baja lógica una cuadrilla operativa de forma atómica:
 * - Adquiere bloqueo con .forUpdate() sobre la cuadrilla (BUG-H82-API-05).
 * - Re-verifica misiones activas dentro de trx para evitar condición de carrera (TOCTOU).
 * - Aplica activo = false, estado = 'NO_DISPONIBLE' y estampa eliminado_en / eliminado_por_id.
 * - Desvincula recursos activos y decrementa recurso.cantidad_en_uso en bodega central (BUG-H82-API-01 / CA-5).
 * - Desvincula dotación de trabajadores y restaura usuario.estado_operativo = 'disponible' (BUG-H82-API-04).
 * - Si el delegado saliente no lidera otra cuadrilla activa, revierte su rol a BRIGADISTA y restaura su disponibilidad.
 */
export async function desactivarCuadrillaTransaccional(
  cuadrillaId: string,
  usuarioId: string,
  rolBrigadistaId: string | null
): Promise<ResultadoDesactivarCuadrilla> {
  return await db.transaction().execute(async (trx) => {
    // 1. Bloquear cuadrilla (SELECT ... FOR UPDATE) y validar existencia y estado (BUG-H82-API-05)
    const cuadrillaActual = await trx
      .selectFrom("cuadrilla")
      .select(["id", "nombre", "estado", "activo", "usuario_delegado_id", "eliminado_en"])
      .where("id", "=", cuadrillaId)
      .forUpdate()
      .executeTakeFirst();

    if (!cuadrillaActual || cuadrillaActual.activo === false || cuadrillaActual.eliminado_en !== null) {
      throw new Error("La cuadrilla operativa especificada no existe o ya fue desactivada.");
    }

    const estadoStr = String(cuadrillaActual.estado);
    if (
      estadoStr === "EN_MISION" ||
      estadoStr === "EN_TRANSITO" ||
      estadoStr === "EN_OPERACION"
    ) {
      throw new Error(
        "CONFLICT:No es posible desactivar una cuadrilla que se encuentra actualmente en misión activa en terreno."
      );
    }

    // Re-verificar atómicamente misiones activas dentro de la transacción protegida por el bloqueo
    const misionActiva = await trx
      .selectFrom("mision")
      .select(["id", "codigo", "estado"])
      .where("cuadrilla_id", "=", cuadrillaId)
      .where("estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
      .executeTakeFirst();

    if (misionActiva) {
      throw new Error(
        "CONFLICT:No es posible desactivar la cuadrilla porque posee misiones activas en curso (PLANIFICADA, DESPACHADA o EN_CURSO)."
      );
    }

    const fechaEliminado = new Date();

    // 2. Aplicar baja lógica a la cuadrilla
    await trx
      .updateTable("cuadrilla")
      .set({
        activo: false,
        estado: "NO_DISPONIBLE",
        eliminado_en: fechaEliminado,
        eliminado_por_id: usuarioId,
        actualizado_en: fechaEliminado,
        actualizado_por_id: usuarioId,
      })
      .where("id", "=", cuadrillaId)
      .execute();

    // 3. Desvincular recursos activos en cuadrilla_recurso y decrementar recurso.cantidad_en_uso (BUG-H82-API-01 / CA-5)
    const recursosActivos = await trx
      .selectFrom("cuadrilla_recurso")
      .select(["id", "recurso_id", "cantidad_asignada"])
      .where("cuadrilla_id", "=", cuadrillaId)
      .where("activo", "=", true)
      .where("desvinculado_en", "is", null)
      .execute();

    if (recursosActivos.length > 0) {
      for (const item of recursosActivos) {
        await trx
          .updateTable("recurso")
          .set((eb) => ({
            cantidad_en_uso: sql<number>`GREATEST(0, COALESCE(${eb.ref("cantidad_en_uso")}, 0) - ${Number(item.cantidad_asignada)})`,
            actualizado_en: fechaEliminado,
          }))
          .where("id", "=", item.recurso_id)
          .execute();
      }

      await trx
        .updateTable("cuadrilla_recurso")
        .set({
          activo: false,
          desvinculado_en: fechaEliminado,
        })
        .where("cuadrilla_id", "=", cuadrillaId)
        .where("activo", "=", true)
        .where("desvinculado_en", "is", null)
        .execute();
    }

    // 4. Desvincular dotación humana activa en cuadrilla_personal y restaurar usuario.estado_operativo (BUG-H82-API-04)
    const trabajadoresActivos = await trx
      .selectFrom("cuadrilla_personal")
      .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
      .select([
        "cuadrilla_personal.id as id",
        "cuadrilla_personal.personal_id as personal_id",
        "personal.usuario_id as usuario_id",
      ])
      .where("cuadrilla_personal.cuadrilla_id", "=", cuadrillaId)
      .where("cuadrilla_personal.activo", "=", true)
      .where("cuadrilla_personal.desvinculado_en", "is", null)
      .execute();

    if (trabajadoresActivos.length > 0) {
      await trx
        .updateTable("cuadrilla_personal")
        .set({
          activo: false,
          desvinculado_en: fechaEliminado,
        })
        .where("cuadrilla_id", "=", cuadrillaId)
        .where("activo", "=", true)
        .where("desvinculado_en", "is", null)
        .execute();

      // Restaurar disponibilidad de los brigadistas liberados si no están en otra unidad activa
      for (const t of trabajadoresActivos) {
        const enOtraUnidad = await verificarUsuarioEnOtrasUnidadesActivas(
          trx,
          t.usuario_id,
          t.personal_id,
          cuadrillaId
        );
        if (!enOtraUnidad) {
          await trx
            .updateTable("usuario")
            .set({ estado_operativo: "disponible" })
            .where("id", "=", t.usuario_id)
            .where("activo", "=", true)
            .execute();
        }
      }
    }

    // 5. Reversión de rol del delegado y restauración de estado_operativo si no lidera otra cuadrilla activa
    let delegadoRevertido = false;
    if (cuadrillaActual.usuario_delegado_id) {
      const otrasCuadrillas = await trx
        .selectFrom("cuadrilla")
        .select((eb) => eb.fn.count("id").as("total"))
        .where("usuario_delegado_id", "=", cuadrillaActual.usuario_delegado_id)
        .where("id", "!=", cuadrillaId)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .executeTakeFirst();

      const tieneOtras = Number(otrasCuadrillas?.total ?? 0) > 0;
      if (!tieneOtras && rolBrigadistaId) {
        await trx
          .updateTable("usuario")
          .set({ rol_id: rolBrigadistaId })
          .where("id", "=", cuadrillaActual.usuario_delegado_id)
          .execute();

        await trx
          .insertInto("log_cambios_usuarios")
          .values({
            usuario_modificado_id: cuadrillaActual.usuario_delegado_id,
            modificado_por_id: usuarioId,
            campos_modificados: JSON.stringify({
              rol_id: rolBrigadistaId,
              rol_codigo: "BRIGADISTA",
              motivo: `Reversión automática de rol al desactivar cuadrilla ${cuadrillaActual.nombre.trim()}`,
            }),
          })
          .execute();

        delegadoRevertido = true;
      }

      // Restaurar estado_operativo del delegado si no pertenece a otra unidad activa (BUG-H82-API-04)
      const personalDelegado = await trx
        .selectFrom("personal")
        .select(["id"])
        .where("usuario_id", "=", cuadrillaActual.usuario_delegado_id)
        .executeTakeFirst();

      const delegadoEnOtra = await verificarUsuarioEnOtrasUnidadesActivas(
        trx,
        cuadrillaActual.usuario_delegado_id,
        personalDelegado?.id ?? null,
        cuadrillaId
      );

      if (!delegadoEnOtra) {
        await trx
          .updateTable("usuario")
          .set({ estado_operativo: "disponible" })
          .where("id", "=", cuadrillaActual.usuario_delegado_id)
          .where("activo", "=", true)
          .execute();
      }
    }

    return {
      id: cuadrillaActual.id,
      nombre: cuadrillaActual.nombre,
      activo: false,
      estado: "NO_DISPONIBLE",
      recursosDesvinculados: recursosActivos.length,
      trabajadoresDesvinculados: trabajadoresActivos.length,
      delegadoRevertido,
      eliminadoEn: fechaEliminado,
      eliminadoPorId: usuarioId,
    };
  });
}
/**
 * Verifica si un usuario o personal pertenece a otra unidad activa (cuadrilla o patrulla).
 */
export async function verificarUsuarioEnOtrasUnidadesActivas(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  trx: any,
  usuarioId: string,
  personalId: string | null,
  excluirCuadrillaId: string
): Promise<boolean> {
  // 1. Delegado de otra cuadrilla activa
  const otraCuadrillaDelegado = await trx
    .selectFrom("cuadrilla")
    .select(["id"])
    .where("usuario_delegado_id", "=", usuarioId)
    .where("id", "!=", excluirCuadrillaId)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (otraCuadrillaDelegado) return true;

  // 2. Líder de patrulla activa
  const patrullaLider = await trx
    .selectFrom("patrulla_verificadora")
    .select(["id"])
    .where("usuario_lider_id", "=", usuarioId)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (patrullaLider) return true;

  // Si tiene ficha de personal, verificar asignación como integrante
  if (personalId) {
    // 3. Integrante de otra cuadrilla activa
    const otraCuadrillaPersonal = await trx
      .selectFrom("cuadrilla_personal")
      .innerJoin("cuadrilla", "cuadrilla.id", "cuadrilla_personal.cuadrilla_id")
      .select(["cuadrilla.id"])
      .where("cuadrilla_personal.personal_id", "=", personalId)
      .where("cuadrilla_personal.cuadrilla_id", "!=", excluirCuadrillaId)
      .where("cuadrilla_personal.activo", "=", true)
      .where("cuadrilla_personal.desvinculado_en", "is", null)
      .where("cuadrilla.activo", "=", true)
      .where("cuadrilla.eliminado_en", "is", null)
      .executeTakeFirst();

    if (otraCuadrillaPersonal) return true;

    // 4. Integrante de patrulla activa
    const patrullaPersonal = await trx
      .selectFrom("patrulla_personal")
      .innerJoin(
        "patrulla_verificadora",
        "patrulla_verificadora.id",
        "patrulla_personal.patrulla_id"
      )
      .select(["patrulla_verificadora.id"])
      .where("patrulla_personal.personal_id", "=", personalId)
      .where("patrulla_verificadora.eliminado_en", "is", null)
      .executeTakeFirst();

    if (patrullaPersonal) return true;
  }

  return false;
}


