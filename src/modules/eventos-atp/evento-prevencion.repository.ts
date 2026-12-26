import { sql, type Transaction } from "kysely";
import { db } from "@/lib/db";
import type { Database, EstadoOperativo, EstadoRecurso } from "@/lib/db/types";
import type { ListarEventosPrevencionQuery } from "./evento-prevencion.schema";
import { registrarHitoMisionEnTrx } from "@/modules/misiones/mision-hito.repository";

export type Trx = Transaction<Database>;

export async function buscarPatrullaPorId(trx: Trx, patrullaId: string) {
  return await trx
    .selectFrom("patrulla_verificadora")
    .select(["id", "nombre", "estado", "cuadrante_id", "usuario_lider_id"])
    .where("id", "=", patrullaId)
    .where("eliminado_en", "is", null)
    .where("activo", "=", true)
    .executeTakeFirst();
}

export async function buscarPatrullaParaBloqueo(trx: Trx, patrullaId: string) {
  return await trx
    .selectFrom("patrulla_verificadora")
    .select(["id", "nombre", "estado", "cuadrante_id", "usuario_lider_id"])
    .where("id", "=", patrullaId)
    .where("eliminado_en", "is", null)
    .where("activo", "=", true)
    .forUpdate()
    .executeTakeFirst();
}

export async function actualizarEstadoPatrulla(
  trx: Trx,
  patrullaId: string,
  nuevoEstado: "DISPONIBLE" | "EN_VERIFICACION" | "EN_PREVENCION" | "NO_DISPONIBLE",
  estadoEsperado: "DISPONIBLE" | null = "DISPONIBLE"
) {
  let query = trx
    .updateTable("patrulla_verificadora")
    .set({
      estado: nuevoEstado,
      actualizado_en: new Date(),
    })
    .where("id", "=", patrullaId)
    .where("eliminado_en", "is", null)
    .where("activo", "=", true);

  if (estadoEsperado) {
    query = query.where("estado", "=", estadoEsperado);
  }

  return await query
    .returning(["id", "nombre", "estado", "cuadrante_id", "usuario_lider_id"])
    .executeTakeFirst();
}

export async function listarIntegrantesPatrullaIds(
  trx: Trx,
  patrullaId: string
): Promise<string[]> {
  const filas = await trx
    .selectFrom("patrulla_personal as pp")
    .innerJoin("personal as p", "p.id", "pp.personal_id")
    .select("p.usuario_id")
    .where("pp.patrulla_id", "=", patrullaId)
    .where("p.usuario_id", "is not", null)
    .execute();

  return filas
    .map((f) => f.usuario_id)
    .filter((id): id is string => Boolean(id));
}

export async function actualizarEstadoPersonalLider(
  trx: Trx,
  usuarioId: string,
  estadoOperativo: EstadoOperativo
) {
  // H11: la disponibilidad reside en `usuario.estado_operativo`.
  // No se altera `personal.disponible_terreno` (aptitud para terreno, no disponibilidad).
  let query = trx
    .updateTable("usuario")
    .set({ estado_operativo: estadoOperativo })
    .where("id", "=", usuarioId)
    .where("activo", "=", true);

  if (estadoOperativo === "disponible") {
    // Al liberar, solo devolver a disponible a quienes estaban en misión,
    // preservando estados administrativos como licencia o descanso.
    query = query.where("estado_operativo", "=", "en_mision");
  } else if (estadoOperativo === "en_mision") {
    query = query.where("estado_operativo", "in", ["disponible", "en_mision"]);
  }

  await query.execute();
}

export async function buscarCuadrantePorId(trx: Trx, cuadranteId: string) {
  return await trx
    .selectFrom("cuadrante")
    .selectAll()
    .where("id", "=", cuadranteId)
    .executeTakeFirst();
}

export async function buscarPuntoCriticoPorId(trx: Trx, puntoCriticoId: string) {
  return await trx
    .selectFrom("prevencion")
    .select([
      "id",
      "codigo",
      "nombre",
      "descripcion",
      "activo",
      "latitud",
      "longitud",
      "tipo_riesgo",
      "prioridad",
      "cuadrante_id",
    ])
    .where("id", "=", puntoCriticoId)
    .executeTakeFirst();
}

export async function obtenerRecursosParaBloqueo(trx: Trx, recursoIds: string[]) {
  if (recursoIds.length === 0) return [];
  return await trx
    .selectFrom("recurso")
    .select([
      "id",
      "nombre",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
      "estado",
      "es_individual",
      "eliminado_en",
    ])
    .where("id", "in", recursoIds)
    .where("eliminado_en", "is", null)
    .orderBy("id", "asc")
    .forUpdate()
    .execute();
}

export async function generarSiguienteCodigoPrevencion(trx: Trx): Promise<string> {
  const anio = new Date().getFullYear();
  const prefijo = `PREV-${anio}-`;

  await sql`SELECT pg_advisory_xact_lock(hashtext('prevencion_codigo_' || ${anio}))`.execute(trx);

  const eventos = await trx
    .selectFrom("evento_prevencion")
    .select("codigo")
    .where("codigo", "like", `${prefijo}%`)
    .execute();

  let maxCorrelativo = 0;
  for (const ev of eventos) {
    if (ev.codigo) {
      const partes = ev.codigo.split("-");
      const num = parseInt(partes[partes.length - 1], 10);
      if (!isNaN(num) && num > maxCorrelativo) {
        maxCorrelativo = num;
      }
    }
  }

  let correlativo = maxCorrelativo + 1;
  let codigoCandidato = `${prefijo}${String(correlativo).padStart(4, "0")}`;

  while (
    await trx
      .selectFrom("evento_prevencion")
      .select("id")
      .where("codigo", "=", codigoCandidato)
      .executeTakeFirst()
  ) {
    correlativo++;
    codigoCandidato = `${prefijo}${String(correlativo).padStart(4, "0")}`;
  }

  return codigoCandidato;
}

export async function generarSiguienteCodigoMision(trx: Trx): Promise<string> {
  const anio = new Date().getFullYear();
  const prefijo = `MIS-${anio}-`;

  await sql`SELECT pg_advisory_xact_lock(hashtext('mision_codigo_' || ${anio}))`.execute(trx);

  const misiones = await trx
    .selectFrom("mision")
    .select("codigo")
    .where("codigo", "like", `${prefijo}%`)
    .execute();

  let maxCorrelativo = 0;
  for (const m of misiones) {
    if (m.codigo) {
      const partes = m.codigo.split("-");
      const num = parseInt(partes[partes.length - 1], 10);
      if (!isNaN(num) && num > maxCorrelativo) {
        maxCorrelativo = num;
      }
    }
  }

  let correlativo = maxCorrelativo + 1;
  let codigoCandidato = `${prefijo}${String(correlativo).padStart(4, "0")}`;

  while (
    await trx
      .selectFrom("mision")
      .select("id")
      .where("codigo", "=", codigoCandidato)
      .executeTakeFirst()
  ) {
    correlativo++;
    codigoCandidato = `${prefijo}${String(correlativo).padStart(4, "0")}`;
  }

  return codigoCandidato;
}

export interface InsertarEventoPrevencionData {
  codigo: string;
  nombre: string;
  descripcion: string;
  prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  sector?: string | null;
  direccionTexto?: string | null;
  puntoCriticoId?: string | null;
  cuadranteId: string;
  latitud: number;
  longitud: number;
  fechaEstimadaFin?: Date | null;
  eventoAtpId?: string | null;
  esCompromisoCogrid?: boolean;
  estadoCompromisoCogrid?: string | null;
  observacionCogrid?: string | null;
  creadoPorId: string;
}

export async function insertarEventoPrevencion(trx: Trx, data: InsertarEventoPrevencionData) {
  const esCogrid = data.esCompromisoCogrid ?? false;
  const estadoCogrid = esCogrid ? (data.estadoCompromisoCogrid ?? "PENDIENTE") : null;
  const query = sql`
    INSERT INTO evento_prevencion (
      codigo, nombre, descripcion, prioridad, estado, sector, direccion_texto,
      punto_critico_id, cuadrante_id, latitud, longitud, ubicacion, fecha_estimada_fin, evento_atp_id,
      es_compromiso_cogrid, estado_compromiso_cogrid, observacion_cogrid, creado_por_id
    ) VALUES (
      ${data.codigo}, ${data.nombre}, ${data.descripcion}, ${data.prioridad}, 'PLANIFICADA',
      ${data.sector ?? null}, ${data.direccionTexto ?? null}, ${data.puntoCriticoId ?? null},
      ${data.cuadranteId}, ${data.latitud}, ${data.longitud},
      ST_SetSRID(ST_MakePoint(${data.longitud}, ${data.latitud}), 4326),
      ${data.fechaEstimadaFin ?? null},
      ${data.eventoAtpId ?? null},
      ${esCogrid},
      ${estadoCogrid},
      ${data.observacionCogrid ?? null},
      ${data.creadoPorId}
    )
    RETURNING id, codigo, nombre, descripcion, prioridad, estado, sector, direccion_texto,
              punto_critico_id, cuadrante_id, latitud, longitud, fecha_estimada_fin, evento_atp_id,
              es_compromiso_cogrid, estado_compromiso_cogrid, observacion_cogrid,
              creado_por_id, actualizado_por_id, creado_en, actualizado_en
  `;

  const result = await query.execute(trx);
  return result.rows[0] as {
    id: string;
    codigo: string;
    nombre: string;
    descripcion: string;
    prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
    estado: string;
    sector: string | null;
    direccion_texto: string | null;
    punto_critico_id: string | null;
    cuadrante_id: string;
    latitud: number | string;
    longitud: number | string;
    fecha_estimada_fin?: Date | null;
    evento_atp_id: string | null;
    es_compromiso_cogrid?: boolean;
    estado_compromiso_cogrid?: string | null;
    observacion_cogrid?: string | null;
    creado_por_id: string;
    actualizado_por_id?: string | null;
    creado_en: Date;
    actualizado_en: Date;
  };
}

export interface InsertarMisionPrevencionData {
  codigo: string;
  titulo: string;
  descripcion: string;
  prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  eventoPrevencionId: string;
  puntoCriticoId?: string | null;
  patrullaId: string;
  encargadoId: string;
  creadoPorId: string;
}

export async function insertarMisionPrevencion(trx: Trx, data: InsertarMisionPrevencionData) {
  return await trx
    .insertInto("mision")
    .values({
      codigo: data.codigo,
      titulo: data.titulo,
      descripcion: data.descripcion,
      tipo_mision: "PREVENCION",
      estado: "DESPACHADA",
      prioridad: data.prioridad,
      evento_prevencion_id: data.eventoPrevencionId,
      prevencion_id: data.puntoCriticoId ?? null,
      patrulla_id: data.patrullaId,
      encargado_id: data.encargadoId,
      creado_por_id: data.creadoPorId,
      fecha_inicio: null,
    })
    .returning(["id", "codigo", "titulo", "estado", "tipo_mision"])
    .executeTakeFirstOrThrow();
}

export async function registrarHitoMisionPrevencion(
  trx: Trx,
  datos: {
    misionId: string;
    descripcion: string;
    registradoPorId: string;
    latitud?: number | null;
    longitud?: number | null;
  }
) {
  return registrarHitoMisionEnTrx(trx, {
    misionId: datos.misionId,
    hito: "DESPACHADA",
    descripcion: datos.descripcion,
    registradoPorId: datos.registradoPorId,
    latitud: datos.latitud ?? null,
    longitud: datos.longitud ?? null,
  });
}

export async function actualizarEstadoEventoPrevencionEnCurso(
  trx: Trx,
  eventoId: string,
  usuarioId: string
) {
  return await trx
    .updateTable("evento_prevencion")
    .set({
      estado: "EN_EJECUCION",
      actualizado_en: new Date(),
      actualizado_por_id: usuarioId,
    })
    .where("id", "=", eventoId)
    .where("estado", "=", "PLANIFICADA")
    .execute();
}

export async function insertarHitoDespachoMisionPrevencion(
  trx: Trx,
  misionId: string,
  patrullaNombre: string,
  usuarioId: string,
  coordenadas?: { latitud?: number | null; longitud?: number | null }
) {
  return registrarHitoMisionEnTrx(trx, {
    misionId,
    hito: "DESPACHADA",
    descripcion: `Misión preventiva asignada y despachada a la patrulla ${patrullaNombre}.`,
    registradoPorId: usuarioId,
    latitud: coordenadas?.latitud ?? null,
    longitud: coordenadas?.longitud ?? null,
  });
}

export interface AsignacionRecursoData {
  eventoPrevencionId: string;
  recursoId: string;
  misionId?: string | null;
  cantidad: number;
}

export async function insertarRecursosPrevencion(
  trx: Trx,
  asignaciones: AsignacionRecursoData[]
) {
  if (asignaciones.length === 0) return;
  return await trx
    .insertInto("evento_prevencion_recurso")
    .values(
      asignaciones.map((a) => ({
        evento_prevencion_id: a.eventoPrevencionId,
        recurso_id: a.recursoId,
        ...(a.misionId !== undefined ? { mision_id: a.misionId } : {}),
        cantidad_asignada: a.cantidad,
      }))
    )
    .execute();
}

function escaparPatronIlike(valor: string): string {
  return valor.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listarEventosPrevencionPaginados(
  filtros: ListarEventosPrevencionQuery
) {
  const {
    page,
    limit,
    cuadranteId,
    estado,
    busqueda,
    eventoAtpId,
    esCompromisoCogrid,
    ordenarPor,
    orden,
  } = filtros;
  const offset = (page - 1) * limit;

  let baseQuery = db
    .selectFrom("evento_prevencion as ep")
    .leftJoin("cuadrante as d", "d.id", "ep.cuadrante_id")
    .leftJoin("prevencion as pc", "pc.id", "ep.punto_critico_id")
    .where("ep.activo", "=", true)
    .where("ep.eliminado_en", "is", null);

  if (cuadranteId) {
    baseQuery = baseQuery.where("ep.cuadrante_id", "=", cuadranteId);
  }

  if (estado) {
    baseQuery = baseQuery.where("ep.estado", "=", estado);
  }

  if (eventoAtpId) {
    baseQuery = baseQuery.where("ep.evento_atp_id", "=", eventoAtpId);
  }

  if (esCompromisoCogrid !== undefined) {
    baseQuery = baseQuery.where("ep.es_compromiso_cogrid", "=", esCompromisoCogrid);
  }

  if (busqueda && busqueda.length > 0) {
    const patron = `%${escaparPatronIlike(busqueda)}%`;
    baseQuery = baseQuery.where((eb) =>
      eb.or([
        eb("ep.codigo", "ilike", patron),
        eb("ep.nombre", "ilike", patron),
        eb("ep.sector", "ilike", patron),
        eb("pc.codigo", "ilike", patron),
        eb("pc.nombre", "ilike", patron),
      ])
    );
  }

  const totalResult = await baseQuery
    .select((eb) => eb.fn.count<string>("ep.id").as("total"))
    .executeTakeFirst();

  const total = Number(totalResult?.total ?? 0);

  if (total === 0) {
    return {
      total: 0,
      eventos: [],
      misionesPorEvento: new Map(),
      recursosPorEvento: new Map(),
    };
  }

  let queryEventos = baseQuery.select([
    "ep.id as ep_id",
    "ep.codigo as ep_codigo",
    "ep.nombre as ep_nombre",
    "ep.descripcion as ep_descripcion",
    "ep.sector as ep_sector",
    "ep.direccion_texto as ep_direccion_texto",
    "ep.prioridad as ep_prioridad",
    "ep.estado as ep_estado",
    "ep.latitud as ep_latitud",
    "ep.longitud as ep_longitud",
    sql<unknown>`ST_AsGeoJSON(ep.ubicacion)::json`.as("ep_ubicacion_geojson"),
    "ep.fecha_estimada_fin as ep_fecha_estimada_fin",
    "ep.fecha_cierre as ep_fecha_cierre",
    "ep.observaciones_cierre as ep_observaciones_cierre",
    "ep.cerrado_por_id as ep_cerrado_por_id",
    "ep.evento_atp_id as ep_evento_atp_id",
    "ep.es_compromiso_cogrid as ep_es_compromiso_cogrid",
    "ep.estado_compromiso_cogrid as ep_estado_compromiso_cogrid",
    "ep.observacion_cogrid as ep_observacion_cogrid",
    "ep.creado_por_id as ep_creado_por_id",
    "ep.actualizado_por_id as ep_actualizado_por_id",
    "ep.creado_en as ep_creado_en",
    "ep.actualizado_en as ep_actualizado_en",
    "d.id as del_id",
    "d.codigo as del_codigo",
    "d.nombre as del_nombre",
    "pc.id as pc_id",
    "pc.codigo as pc_codigo",
    "pc.nombre as pc_nombre",
    "pc.descripcion as pc_descripcion",
    "pc.tipo_riesgo as pc_tipo_riesgo",
    "pc.prioridad as pc_prioridad",
    "pc.latitud as pc_latitud",
    "pc.longitud as pc_longitud",
    sql<unknown>`ST_AsGeoJSON(pc.ubicacion)::json`.as("pc_ubicacion_geojson"),
  ]);

  const dir = orden ?? "desc";
  switch (ordenarPor) {
    case "codigo":
      queryEventos = queryEventos.orderBy("ep.codigo", dir);
      break;
    case "prioridad":
      queryEventos = queryEventos.orderBy(
        sql`CASE upper(ep.prioridad)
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
      queryEventos = queryEventos.orderBy("ep.estado", dir);
      break;
    case "creadoEn":
      queryEventos = queryEventos.orderBy("ep.creado_en", dir);
      break;
    default:
      queryEventos = queryEventos.orderBy("ep.creado_en", "desc");
      break;
  }

  const eventos = await queryEventos
    .orderBy("ep.id", "desc")
    .limit(limit)
    .offset(offset)
    .execute();

  if (eventos.length === 0) {
    return {
      total,
      eventos: [],
      misionesPorEvento: new Map(),
      recursosPorEvento: new Map(),
    };
  }

  const eventoIds = eventos.map((e) => e.ep_id);

  const misionesRows = await db
    .selectFrom("mision as m")
    .leftJoin("patrulla_verificadora as pv", "pv.id", "m.patrulla_id")
    .leftJoin("cuadrilla as c", "c.id", "m.cuadrilla_id")
    .select([
      "m.evento_prevencion_id as evento_prevencion_id",
      "m.id as m_id",
      "m.codigo as m_codigo",
      "m.titulo as m_titulo",
      "m.estado as m_estado",
      "m.tipo_mision as m_tipo_mision",
      "m.fecha_inicio as m_fecha_inicio",
      "m.fecha_cierre as m_fecha_cierre",
      "pv.id as pv_id",
      "pv.nombre as pv_nombre",
      "pv.estado as pv_estado",
      "c.id as c_id",
      "c.nombre as c_nombre",
      "c.estado as c_estado",
    ])
    .where("m.evento_prevencion_id", "in", eventoIds)
    .orderBy(
      sql`CASE WHEN m.estado IN ('EN_CURSO', 'DESPACHADA') THEN 0 ELSE 1 END`,
      "asc"
    )
    .orderBy("m.creado_en", "desc")
    .orderBy("m.id", "desc")
    .execute();

  const misionesPorEvento = new Map<string, (typeof misionesRows)[number]>();
  for (const row of misionesRows) {
    if (row.evento_prevencion_id && !misionesPorEvento.has(row.evento_prevencion_id)) {
      misionesPorEvento.set(row.evento_prevencion_id, row);
    }
  }

  const recursosRows = await db
    .selectFrom("evento_prevencion_recurso as epr")
    .innerJoin("recurso as r", "r.id", "epr.recurso_id")
    .select([
      "epr.evento_prevencion_id as evento_prevencion_id",
      "epr.recurso_id as recurso_id",
      "r.nombre as recurso_nombre",
      "epr.cantidad_asignada as cantidad_asignada",
    ])
    .where("epr.evento_prevencion_id", "in", eventoIds)
    .execute();

  const recursosPorEvento = new Map<
    string,
    Array<{ recursoId: string; nombre: string; cantidadAsignada: number }>
  >();
  for (const r of recursosRows) {
    const lista = recursosPorEvento.get(r.evento_prevencion_id) ?? [];
    lista.push({
      recursoId: r.recurso_id,
      nombre: r.recurso_nombre,
      cantidadAsignada: Number(r.cantidad_asignada),
    });
    recursosPorEvento.set(r.evento_prevencion_id, lista);
  }

  return {
    total,
    eventos,
    misionesPorEvento,
    recursosPorEvento,
  };
}


export async function buscarEventoPrevencionParaEdicion(trx: Trx, eventoId: string) {
  return await trx
    .selectFrom("evento_prevencion")
    .select([
      "id",
      "codigo",
      "nombre",
      "descripcion",
      "prioridad",
      "estado",
      "sector",
      "direccion_texto",
      "punto_critico_id",
      "cuadrante_id",
      "latitud",
      "longitud",
      "fecha_estimada_fin",
      "activo",
      "eliminado_en",
      "creado_por_id",
      "actualizado_por_id",
      "creado_en",
      "actualizado_en",
    ])
    .where("id", "=", eventoId)
    .forUpdate()
    .executeTakeFirst();
}

export async function listarRecursosAsignadosPrevencion(trx: Trx, eventoId: string) {
  return await trx
    .selectFrom("evento_prevencion_recurso as epr")
    .innerJoin("recurso as r", "r.id", "epr.recurso_id")
    .select([
      "epr.recurso_id as recursoId",
      "r.nombre as nombre",
      "epr.mision_id as misionId",
      "epr.cantidad_asignada as cantidadAsignada",
    ])
    .where("epr.evento_prevencion_id", "=", eventoId)
    .execute();
}

export async function eliminarRecursosPrevencion(trx: Trx, eventoId: string) {
  return await trx
    .deleteFrom("evento_prevencion_recurso")
    .where("evento_prevencion_id", "=", eventoId)
    .execute();
}

export interface ActualizarEventoPrevencionData {
  nombre?: string;
  descripcion?: string;
  prioridad?: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  fechaEstimadaFin?: Date | null;
  esCompromisoCogrid?: boolean;
  estadoCompromisoCogrid?: string | null;
  observacionCogrid?: string | null;
  actualizadoPorId: string;
}

export async function actualizarEventoPrevencion(
  trx: Trx,
  eventoId: string,
  data: ActualizarEventoPrevencionData
) {
  const valoresUpdate: Record<string, unknown> = {
    actualizado_por_id: data.actualizadoPorId,
    actualizado_en: new Date(),
  };

  if (data.nombre !== undefined) valoresUpdate.nombre = data.nombre;
  if (data.descripcion !== undefined) valoresUpdate.descripcion = data.descripcion;
  if (data.prioridad !== undefined) valoresUpdate.prioridad = data.prioridad;
  if (data.fechaEstimadaFin !== undefined) valoresUpdate.fecha_estimada_fin = data.fechaEstimadaFin;
  if (data.esCompromisoCogrid !== undefined) valoresUpdate.es_compromiso_cogrid = data.esCompromisoCogrid;
  if (data.estadoCompromisoCogrid !== undefined) valoresUpdate.estado_compromiso_cogrid = data.estadoCompromisoCogrid;
  if (data.observacionCogrid !== undefined) valoresUpdate.observacion_cogrid = data.observacionCogrid;

  return await trx
    .updateTable("evento_prevencion")
    .set(valoresUpdate)
    .where("id", "=", eventoId)
    .returning([
      "id",
      "codigo",
      "nombre",
      "descripcion",
      "prioridad",
      "estado",
      "sector",
      "direccion_texto",
      "punto_critico_id",
      "cuadrante_id",
      "latitud",
      "longitud",
      "fecha_estimada_fin",
      "evento_atp_id",
      "es_compromiso_cogrid",
      "estado_compromiso_cogrid",
      "observacion_cogrid",
      "creado_por_id",
      "actualizado_por_id",
      "creado_en",
      "actualizado_en",
    ])
    .executeTakeFirstOrThrow();
}

export async function sincronizarMisionPrevencion(
  trx: Trx,
  eventoId: string,
  data: {
    titulo?: string;
    descripcion?: string;
    prioridad?: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  }
) {
  const valoresUpdate: Record<string, unknown> = {};
  if (data.titulo !== undefined) valoresUpdate.titulo = data.titulo;
  if (data.descripcion !== undefined) valoresUpdate.descripcion = data.descripcion;
  if (data.prioridad !== undefined) valoresUpdate.prioridad = data.prioridad;

  if (Object.keys(valoresUpdate).length === 0) return;

  valoresUpdate.actualizado_en = new Date();

  await trx
    .updateTable("mision")
    .set(valoresUpdate)
    .where("evento_prevencion_id", "=", eventoId)
    .where("estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
    .execute();
}

export async function obtenerMisionYPatrullaDeEventoPrevencion(trx: Trx, eventoId: string) {
  return await trx
    .selectFrom("mision as m")
    .leftJoin("patrulla_verificadora as pv", "pv.id", "m.patrulla_id")
    .select([
      "m.id as m_id",
      "m.codigo as m_codigo",
      "m.titulo as m_titulo",
      "m.estado as m_estado",
      "m.tipo_mision as m_tipo_mision",
      "pv.id as pv_id",
      "pv.nombre as pv_nombre",
      "pv.estado as pv_estado",
    ])
    .where("m.evento_prevencion_id", "=", eventoId)
    .where("m.estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
    .orderBy("m.creado_en", "desc")
    .executeTakeFirst();
}

/**
 * Obtiene la misión y patrulla asociadas a un evento preventivo para construir
 * la respuesta consolidada del cierre. A diferencia de la consulta de edición,
 * no filtra por estados activos porque las misiones ya fueron cerradas a
 * COMPLETADA durante la transacción de cierre (H78 / BUG-H78-API-06).
 */
export async function obtenerMisionYPatrullaDeEventoPrevencionParaCierre(
  trx: Trx,
  eventoId: string
) {
  return await trx
    .selectFrom("mision as m")
    .leftJoin("patrulla_verificadora as pv", "pv.id", "m.patrulla_id")
    .select([
      "m.id as m_id",
      "m.codigo as m_codigo",
      "m.titulo as m_titulo",
      "m.estado as m_estado",
      "m.tipo_mision as m_tipo_mision",
      "pv.id as pv_id",
      "pv.nombre as pv_nombre",
      "pv.estado as pv_estado",
    ])
    .where("m.evento_prevencion_id", "=", eventoId)
    .orderBy("m.creado_en", "desc")
    .orderBy("m.id", "desc")
    .executeTakeFirst();
}

export async function actualizarRecursoGranelUso(
  trx: Trx,
  recursoId: string,
  cantidadAsignada: number
) {
  const recurso = await trx
    .selectFrom("recurso")
    .select([
      "id",
      "nombre",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
      "es_individual",
    ])
    .where("id", "=", recursoId)
    .executeTakeFirstOrThrow();

  const nuevoEnUso = Math.max(0, Number(recurso.cantidad_en_uso ?? 0) + cantidadAsignada);
  const inventario = Number(recurso.cantidad_inventario);
  const cantidadMinima = Number(recurso.cantidad_minima ?? 0);
  const nuevoDisponible = Math.max(0, inventario - nuevoEnUso);

  let nuevoEstado: EstadoRecurso = "DISPONIBLE";
  if (nuevoDisponible === 0) {
    nuevoEstado = "NO_DISPONIBLE";
  } else if (cantidadMinima > 0 && nuevoDisponible <= cantidadMinima) {
    nuevoEstado = "BAJO_STOCK";
  }

  return await trx
    .updateTable("recurso")
    .set({
      cantidad_en_uso: nuevoEnUso,
      estado: nuevoEstado,
      actualizado_en: new Date(),
    })
    .where("id", "=", recursoId)
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .executeTakeFirstOrThrow();
}

export async function actualizarRecursoIndividualAsignado(trx: Trx, recursoId: string) {
  return await trx
    .updateTable("recurso")
    .set({
      cantidad_en_uso: 1,
      estado: "ASIGNADO",
      actualizado_en: new Date(),
    })
    .where("id", "=", recursoId)
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .executeTakeFirstOrThrow();
}

export async function actualizarRecursoIndividualDisponible(trx: Trx, recursoId: string) {
  return await trx
    .updateTable("recurso")
    .set({
      cantidad_en_uso: 0,
      estado: "DISPONIBLE",
      actualizado_en: new Date(),
    })
    .where("id", "=", recursoId)
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .executeTakeFirstOrThrow();
}

export interface AsignacionRecursoConMisionData {
  eventoPrevencionId: string;
  recursoId: string;
  misionId: string;
  cantidad: number;
}

export async function insertarRecursosPrevencionConMision(
  trx: Trx,
  asignaciones: AsignacionRecursoConMisionData[]
) {
  if (asignaciones.length === 0) return;
  return await trx
    .insertInto("evento_prevencion_recurso")
    .values(
      asignaciones.map((a) => ({
        evento_prevencion_id: a.eventoPrevencionId,
        recurso_id: a.recursoId,
        mision_id: a.misionId,
        cantidad_asignada: a.cantidad,
      }))
    )
    .execute();
}

export async function marcarActualizacionEventoPrevencion(
  trx: Trx,
  eventoId: string,
  usuarioId: string
) {
  return await trx
    .updateTable("evento_prevencion")
    .set({
      actualizado_en: new Date(),
      actualizado_por_id: usuarioId,
    })
    .where("id", "=", eventoId)
    .execute();
}

export async function buscarEventoPrevencionDetallePorId(eventoId: string) {
  return await db
    .selectFrom("evento_prevencion as ep")
    .leftJoin("cuadrante as d", "d.id", "ep.cuadrante_id")
    .leftJoin("prevencion as pc", "pc.id", "ep.punto_critico_id")
    .select([
      "ep.id as ep_id",
      "ep.codigo as ep_codigo",
      "ep.nombre as ep_nombre",
      "ep.descripcion as ep_descripcion",
      "ep.sector as ep_sector",
      "ep.direccion_texto as ep_direccion_texto",
      "ep.prioridad as ep_prioridad",
      "ep.estado as ep_estado",
      "ep.latitud as ep_latitud",
      "ep.longitud as ep_longitud",
      sql<unknown>`ST_AsGeoJSON(ep.ubicacion)::json`.as("ep_ubicacion_geojson"),
      "ep.fecha_estimada_fin as ep_fecha_estimada_fin",
      "ep.fecha_cierre as ep_fecha_cierre",
      "ep.observaciones_cierre as ep_observaciones_cierre",
      "ep.cerrado_por_id as ep_cerrado_por_id",
      "ep.evento_atp_id as ep_evento_atp_id",
      "ep.es_compromiso_cogrid as ep_es_compromiso_cogrid",
      "ep.estado_compromiso_cogrid as ep_estado_compromiso_cogrid",
      "ep.observacion_cogrid as ep_observacion_cogrid",
      "ep.creado_por_id as ep_creado_por_id",
      "ep.actualizado_por_id as ep_actualizado_por_id",
      "ep.creado_en as ep_creado_en",
      "ep.actualizado_en as ep_actualizado_en",
      "d.id as del_id",
      "d.codigo as del_codigo",
      "d.nombre as del_nombre",
      "pc.id as pc_id",
      "pc.codigo as pc_codigo",
      "pc.nombre as pc_nombre",
      "pc.descripcion as pc_descripcion",
      "pc.tipo_riesgo as pc_tipo_riesgo",
      "pc.prioridad as pc_prioridad",
      "pc.latitud as pc_latitud",
      "pc.longitud as pc_longitud",
      sql<unknown>`ST_AsGeoJSON(pc.ubicacion)::json`.as("pc_ubicacion_geojson"),
    ])
    .where("ep.id", "=", eventoId)
    .where("ep.activo", "=", true)
    .where("ep.eliminado_en", "is", null)
    .executeTakeFirst();
}

export async function buscarMisionesPorEventoPrevencionId(eventoId: string) {
  return await db
    .selectFrom("mision as m")
    .leftJoin("patrulla_verificadora as pv", "pv.id", "m.patrulla_id")
    .leftJoin("cuadrilla as c", "c.id", "m.cuadrilla_id")
    .select([
      "m.id as m_id",
      "m.codigo as m_codigo",
      "m.titulo as m_titulo",
      "m.estado as m_estado",
      "m.tipo_mision as m_tipo_mision",
      "m.fecha_inicio as m_fecha_inicio",
      "m.fecha_cierre as m_fecha_cierre",
      "m.creado_en as m_creado_en",
      "pv.id as pv_id",
      "pv.nombre as pv_nombre",
      "pv.estado as pv_estado",
      "c.id as c_id",
      "c.nombre as c_nombre",
      "c.estado as c_estado",
    ])
    .where("m.evento_prevencion_id", "=", eventoId)
    .orderBy("m.creado_en", "desc")
    .execute();
}

export async function buscarRecursosAsignadosDetallePorEventoPrevencionId(eventoId: string) {
  try {
    return await db
      .selectFrom("evento_prevencion_recurso as epr")
      .leftJoin("recurso as r", "r.id", "epr.recurso_id")
      .select([
        "epr.id",
        "epr.recurso_id",
        "epr.cantidad_asignada",
        "epr.mision_id",
        "epr.creado_en",
        "r.nombre as recurso_nombre",
        "r.es_individual as recurso_es_individual",
      ])
      .where("epr.evento_prevencion_id", "=", eventoId)
      .orderBy("epr.creado_en", "desc")
      .execute();
  } catch (err: unknown) {
    const pgCode = (err as { code?: string })?.code;
    const msg = err instanceof Error ? err.message : String(err);
    if (pgCode === "42703" || msg.includes("mision_id")) {
      console.warn(
        "Advertencia: la columna evento_prevencion_recurso.mision_id no existe aún en BD (ejecute `npm run db:migrate` para aplicar la migración 060). Retornando mision_id: null."
      );
      const filasSinMision = await db
        .selectFrom("evento_prevencion_recurso as epr")
        .leftJoin("recurso as r", "r.id", "epr.recurso_id")
        .select([
          "epr.id",
          "epr.recurso_id",
          "epr.cantidad_asignada",
          "epr.creado_en",
          "r.nombre as recurso_nombre",
          "r.es_individual as recurso_es_individual",
        ])
        .where("epr.evento_prevencion_id", "=", eventoId)
        .orderBy("epr.creado_en", "desc")
        .execute();

      return filasSinMision.map((f) => ({
        ...f,
        mision_id: null as string | null,
      }));
    }
    throw err;
  }
}

// ==========================================
// CIERRE DE EVENTO DE PREVENCIÓN (H78)
// ==========================================

/**
 * Bloquea el evento de prevención para serializar cierres concurrentes (H78).
 */
export async function buscarEventoPrevencionParaCierre(trx: Trx, eventoId: string) {
  return await trx
    .selectFrom("evento_prevencion")
    .selectAll()
    .where("id", "=", eventoId)
    .where("eliminado_en", "is", null)
    .forUpdate()
    .executeTakeFirst();
}

/**
 * Lista las asignaciones de recursos del evento pendientes de restitución,
 * bloqueando las filas para evitar devoluciones concurrentes (H78).
 */
export async function listarAsignacionesPendientesDevolucionPrevencion(
  trx: Trx,
  eventoPrevencionId: string
) {
  return await trx
    .selectFrom("evento_prevencion_recurso as epr")
    .innerJoin("recurso as r", "r.id", "epr.recurso_id")
    .select([
      "epr.id",
      "epr.recurso_id as recursoId",
      "epr.mision_id as misionId",
      "epr.cantidad_asignada as cantidadAsignada",
      "r.nombre as nombre",
      "r.es_individual as esIndividual",
    ])
    .where("epr.evento_prevencion_id", "=", eventoPrevencionId)
    .where("epr.devuelto_en", "is", null)
    .orderBy("epr.id", "asc")
    .forUpdate("epr")
    .execute();
}

/**
 * Marca la trazabilidad de consumo y devolución de una asignación (H78).
 */
export async function marcarDevolucionAsignacionPrevencion(
  trx: Trx,
  filaId: string,
  cantidadConsumida: number,
  cantidadDevuelta: number,
  devueltoEn: Date
) {
  await trx
    .updateTable("evento_prevencion_recurso")
    .set({
      cantidad_consumida: cantidadConsumida,
      cantidad_devuelta: cantidadDevuelta,
      devuelto_en: devueltoEn,
    })
    .where("id", "=", filaId)
    .execute();
}

/**
 * Libera un activo individual restituyéndolo íntegro al inventario disponible (H78).
 * Los activos individuales no son consumibles: `cantidad_en_uso` vuelve a 0.
 */
export async function liberarRecursoIndividualPrevencion(
  trx: Trx,
  recursoId: string,
  cantidadAsignada = 1
) {
  const recurso = await trx
    .selectFrom("recurso")
    .select([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .where("id", "=", recursoId)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (!recurso) return undefined;

  const nuevoEnUso = Math.max(0, Number(recurso.cantidad_en_uso ?? 0) - cantidadAsignada);
  const inventario = Number(recurso.cantidad_inventario ?? 0);
  const disponible = Math.max(0, inventario - nuevoEnUso);
  const cantidadMinima = Number(recurso.cantidad_minima ?? 0);

  let nuevoEstado: EstadoRecurso = recurso.estado;
  if (recurso.estado !== "EN_MANTENCION") {
    if (recurso.es_individual) {
      if (inventario <= 0) {
        nuevoEstado = "NO_DISPONIBLE";
      } else if (nuevoEnUso === 0) {
        nuevoEstado = "DISPONIBLE";
      } else if (nuevoEnUso >= inventario) {
        nuevoEstado = "ASIGNADO";
      } else if (cantidadMinima > 0 && disponible <= cantidadMinima) {
        nuevoEstado = "BAJO_STOCK";
      } else {
        nuevoEstado = "DISPONIBLE";
      }
    } else if (disponible === 0) {
      nuevoEstado = "ASIGNADO";
    } else if (cantidadMinima > 0 && disponible <= cantidadMinima) {
      nuevoEstado = "BAJO_STOCK";
    } else {
      nuevoEstado = "DISPONIBLE";
    }
  }

  return await trx
    .updateTable("recurso")
    .set({
      cantidad_en_uso: nuevoEnUso,
      estado: nuevoEstado,
      actualizado_en: new Date(),
    })
    .where("id", "=", recursoId)
    .where("eliminado_en", "is", null)
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .executeTakeFirst();
}

/**
 * Libera la reserva en uso de un recurso a granel y descuenta del inventario
 * únicamente las unidades efectivamente consumidas (H78).
 *
 * Prevención reserva stock vía `cantidad_en_uso` (nunca descuenta `cantidad_inventario`
 * al asignar), por lo que al cerrar: `cantidad_inventario -= consumida` y
 * `cantidad_en_uso -= cantidadAsignada`.
 */
export async function liberarReservaGranelPrevencion(
  trx: Trx,
  recursoId: string,
  cantidadAsignada: number,
  cantidadConsumida: number
) {
  const recurso = await trx
    .selectFrom("recurso")
    .select([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .where("id", "=", recursoId)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (!recurso) return undefined;

  const enUsoActual = Number(recurso.cantidad_en_uso ?? 0);
  const liberadoEnUso = Math.min(enUsoActual, cantidadAsignada);
  const nuevoEnUso = Math.max(0, enUsoActual - liberadoEnUso);

  const nuevoInventario = Math.max(
    0,
    Number(recurso.cantidad_inventario ?? 0) - cantidadConsumida
  );

  const disponible = Math.max(0, nuevoInventario - nuevoEnUso);
  const cantidadMinima = Number(recurso.cantidad_minima ?? 0);

  let nuevoEstado: EstadoRecurso = recurso.estado;
  if (recurso.estado !== "EN_MANTENCION") {
    if (disponible === 0) {
      nuevoEstado = "NO_DISPONIBLE";
    } else if (disponible <= cantidadMinima) {
      nuevoEstado = "BAJO_STOCK";
    } else {
      nuevoEstado = "DISPONIBLE";
    }
  }

  return await trx
    .updateTable("recurso")
    .set({
      cantidad_inventario: nuevoInventario,
      cantidad_en_uso: nuevoEnUso,
      estado: nuevoEstado,
      actualizado_en: new Date(),
    })
    .where("id", "=", recursoId)
    .where("eliminado_en", "is", null)
    .returning([
      "id",
      "nombre",
      "es_individual",
      "estado",
      "cantidad_inventario",
      "cantidad_en_uso",
      "cantidad_minima",
    ])
    .executeTakeFirst();
}

/**
 * Lista y bloquea las misiones tácticas asociadas al evento preventivo para su cierre (H78).
 */
export async function listarMisionesParaCierrePorEventoPrevencionId(
  trx: Trx,
  eventoPrevencionId: string
) {
  return await trx
    .selectFrom("mision")
    .select([
      "id",
      "codigo",
      "titulo",
      "estado",
      "tipo_mision",
      "patrulla_id",
      "cuadrilla_id",
      "fecha_inicio",
    ])
    .where("evento_prevencion_id", "=", eventoPrevencionId)
    .orderBy("id", "asc")
    .forUpdate()
    .execute();
}

/**
 * Transiciona una misión preventiva a COMPLETADA registrando la fecha de cierre (H78).
 */
export async function completarMisionPrevencion(
  trx: Trx,
  misionId: string,
  fechaCierre: Date
) {
  return await trx
    .updateTable("mision")
    .set({
      estado: "COMPLETADA",
      fecha_cierre: fechaCierre,
      actualizado_en: fechaCierre,
    })
    .where("id", "=", misionId)
    .returningAll()
    .executeTakeFirstOrThrow();
}

/**
 * Registra el hito de cierre de mitigación en la bitácora de la misión (H78).
 */
export async function registrarHitoCierrePrevencion(
  trx: Trx,
  datos: {
    misionId: string;
    descripcion: string;
    registradoPorId: string;
    latitud?: number | null;
    longitud?: number | null;
  }
) {
  return await trx
    .insertInto("mision_hito")
    .values({
      mision_id: datos.misionId,
      hito: "MITIGACION_CONCLUIDA",
      descripcion: datos.descripcion,
      registrado_por_id: datos.registradoPorId,
      latitud: datos.latitud ?? null,
      longitud: datos.longitud ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

/**
 * Declara concluido el evento de prevención con auditoría de cierre (H78).
 */
export async function cerrarEventoPrevencion(
  trx: Trx,
  eventoId: string,
  datos: {
    observacionesCierre: string;
    cerradoPorId: string;
    fechaCierre: Date;
  }
) {
  return await trx
    .updateTable("evento_prevencion")
    .set({
      estado: "COMPLETADA",
      observaciones_cierre: datos.observacionesCierre,
      cerrado_por_id: datos.cerradoPorId,
      fecha_cierre: datos.fechaCierre,
      actualizado_por_id: datos.cerradoPorId,
      actualizado_en: datos.fechaCierre,
    })
    .where("id", "=", eventoId)
    .where("estado", "=", "EN_EJECUCION")
    .returningAll()
    .executeTakeFirstOrThrow();
}

/**
 * Bloquea una cuadrilla operativa para evaluar su liberación al cierre (H78).
 */
export async function buscarCuadrillaParaBloqueo(trx: Trx, cuadrillaId: string) {
  return await trx
    .selectFrom("cuadrilla")
    .select([
      "id",
      "nombre",
      "estado",
      "activo",
      "eliminado_en",
      "cuadrante_id",
      "usuario_delegado_id",
    ])
    .where("id", "=", cuadrillaId)
    .forUpdate()
    .executeTakeFirst();
}

/**
 * Cuenta misiones activas restantes de una cuadrilla, excluyendo las recién cerradas (H78).
 */
export async function contarOtrasMisionesActivasCuadrilla(
  trx: Trx,
  cuadrillaId: string,
  excluirMisionIds: string[]
): Promise<number> {
  let query = trx
    .selectFrom("mision")
    .select(trx.fn.count<string>("id").as("total"))
    .where("cuadrilla_id", "=", cuadrillaId)
    .where("estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"]);

  if (excluirMisionIds.length > 0) {
    query = query.where("id", "not in", excluirMisionIds);
  }

  const row = await query.executeTakeFirst();
  return Number(row?.total ?? 0);
}

/**
 * Transiciona una cuadrilla operativa a DISPONIBLE al cerrar la misión preventiva (H78).
 */
export async function actualizarEstadoCuadrillaDisponible(
  trx: Trx,
  cuadrillaId: string,
  usuarioId: string
) {
  return await trx
    .updateTable("cuadrilla")
    .set({
      estado: "DISPONIBLE",
      actualizado_en: new Date(),
      actualizado_por_id: usuarioId,
    })
    .where("id", "=", cuadrillaId)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .returning(["id", "nombre", "estado", "cuadrante_id"])
    .executeTakeFirst();
}

