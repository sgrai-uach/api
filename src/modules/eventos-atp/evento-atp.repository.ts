import { sql, type Kysely, type Transaction } from "kysely";
import { db } from "@/lib/db";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/modules/seguridad/errors";
import type {
  Database,
  EstadoEventoAtp,
  NivelAlertaEventoAtp,
  TipoAmenazaEventoAtp,
} from "@/lib/db/types";
import {
  normalizarFechaDesdeEventoAtp,
  normalizarFechaHastaEventoAtp,
  type ContadoresEntidadesEventoAtp,
  type DependenciaActivaEventoAtp,
  type DependenciasActivasEventoAtp,
  type EntidadVinculadaEventoAtp,
  type MisionActivaEventoAtp,
  type VinculosEventoAtp,
} from "./evento-atp.schema";

export interface DatosCrearEventoAtpRepo {
  codigo?: string;
  nombre: string;
  descripcion: string;
  tipoAmenaza: TipoAmenazaEventoAtp;
  nivelAlerta: NivelAlertaEventoAtp;
  fechaInicio: Date;
  fechaTermino: Date;
  cuadranteIds: string[];
  creadoPorId: string;
}

export interface FilaEventoAtp {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  tipo_amenaza: TipoAmenazaEventoAtp;
  nivel_alerta: NivelAlertaEventoAtp;
  fecha_inicio: Date;
  fecha_termino: Date;
  estado: EstadoEventoAtp;
  activo?: boolean;
  eliminado_en?: Date | null;
  eliminado_por_id?: string | null;
  creado_por_id: string | null;
  actualizado_por_id?: string | null;
  creado_en: Date;
  actualizado_en: Date;
}

export interface FilaCuadranteEventoAtp {
  id: string;
  codigo: string;
  nombre: string;
}

export interface ResultadoInsercionEventoAtp {
  evento: FilaEventoAtp;
  cuadrantes: FilaCuadranteEventoAtp[];
}

/**
 * Verifica cuáles cuadrantes existen y están activas en el catálogo municipal.
 * Permite entregar un error de negocio claro antes de violar la FK.
 *
 * Puede ejecutarse dentro de una transacción (`trx`) para evitar que una
 * cuadrante sea desactivada entre la validación y el INSERT.
 */
export async function verificarCuadrantesExisten(
  cuadranteIds: string[],
  trx?: Transaction<Database>
): Promise<{ existentes: string[]; faltantes: string[] }> {
  if (cuadranteIds.length === 0) {
    return { existentes: [], faltantes: [] };
  }

  const filas = await (trx ?? db)
    .selectFrom("cuadrante")
    .select("id")
    .where("id", "in", cuadranteIds)
    .where("activo", "=", true)
    .execute();

  const existentes = filas.map((fila) => fila.id);
  const setExistentes = new Set(existentes);
  const faltantes = cuadranteIds.filter((id) => !setExistentes.has(id));

  return { existentes, faltantes };
}

/**
 * Comprueba si ya existe un evento con el código indicado.
 */
export async function existeCodigoEventoAtp(
  codigo: string,
  trx?: Transaction<Database>
): Promise<boolean> {
  const query = (trx ?? db)
    .selectFrom("evento_atp")
    .select("id")
    .where("codigo", "=", codigo)
    .limit(1);

  const fila = await query.executeTakeFirst();
  return Boolean(fila);
}

/**
 * Detecta la violación de unicidad del código del Evento ATP
 * (`SQLSTATE 23505` sobre `evento_atp_codigo_key`).
 */
export function esViolacionCodigoEventoAtpUnico(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const detalle = error as {
    code?: string;
    constraint?: string;
  };

  if (detalle.code !== "23505") {
    return false;
  }

  if (detalle.constraint) {
    return detalle.constraint === "evento_atp_codigo_key";
  }

  return true;
}

/**
 * Bloquea el correlativo anual de Eventos ATP dentro de una transacción.
 *
 * Se usa un advisory lock compartido por año para serializar la generación
 * automática con los códigos manuales que usan el mismo formato
 * `ATP-AAAA-####`.
 */
export async function bloquearCorrelativoAnualEventoAtp(
  trx: Transaction<Database>,
  anio: number
): Promise<void> {
  await sql`
    SELECT pg_advisory_xact_lock(hashtext(${`evento_atp_codigo_${anio}`})::bigint);
  `.execute(trx);
}

/**
 * Genera el siguiente correlativo anual ATP-YYYY-#### dentro de una transacción.
 *
 * Se usa un advisory lock por año para serializar la generación y evitar
 * colisiones cuando dos administradores crean eventos concurrentemente.
 *
 * Solo se consideran los códigos con sufijo estrictamente numérico de al menos
 * cuatro dígitos (`ATP-AAAA-####`), de modo que códigos manuales como
 * `ATP-2026-MAYO` o `ATP-2026-99` no alteran la secuencia ni colisionan.
 */
export async function generarSiguienteCodigoEventoAtp(
  trx: Transaction<Database>,
  anio: number = new Date().getFullYear()
): Promise<string> {
  await bloquearCorrelativoAnualEventoAtp(trx, anio);

  const prefijo = `ATP-${anio}-`;
  const patron = `^${prefijo}[0-9]{4,15}$`;

  const resultado = await sql<{ maximo: string | null }>`
    SELECT COALESCE(MAX(SUBSTRING(codigo FROM ${prefijo.length + 1})::bigint), 0) AS maximo
    FROM evento_atp
    WHERE codigo ~ ${patron}
  `.execute(trx);

  const maximo = Number(resultado.rows[0]?.maximo ?? 0);
  let secuencia = Number.isSafeInteger(maximo) && maximo > 0 ? maximo + 1 : 1;

  let candidato = `${prefijo}${String(secuencia).padStart(4, "0")}`;

  // Defensa final: si el correlativo calculado ya existe (por ejemplo porque fue
  // registrado manualmente con el mismo formato), se avanza hasta obtener uno
  // libre dentro de la misma transacción.
  while (await existeCodigoEventoAtp(candidato, trx)) {
    secuencia += 1;
    candidato = `${prefijo}${String(secuencia).padStart(4, "0")}`;
  }

  return candidato;
}

/**
 * Inserta un Evento ATP y sus cuadrantes afectadas en una sola transacción
 * PostgreSQL. Si falla cualquier inserción, se revierte todo el conjunto.
 *
 * Dentro de la misma transacción se:
 * - validan las cuadrantes activas existentes;
 * - verifica la unicidad del código manual (con advisory lock por código);
 * - genera el correlativo automático (con advisory lock por año);
 * - captura `SQLSTATE 23505` para responder `409 Conflict` en vez de `500`.
 */
export async function insertarEventoAtpConCuadrantes(
  datos: DatosCrearEventoAtpRepo
): Promise<ResultadoInsercionEventoAtp> {
  return await db.transaction().execute(async (trx) => {
    const codigoManual = datos.codigo?.trim().toUpperCase() || undefined;

    // 1. Validar que las cuadrantes seleccionadas existan y estén activas
    const { faltantes } = await verificarCuadrantesExisten(
      datos.cuadranteIds,
      trx
    );

    if (faltantes.length > 0) {
      throw new BadRequestError(
        `Las siguientes cuadrantes no existen en el sistema: ${faltantes.join(", ")}.`
      );
    }

    // 2. Determinar el código único del evento dentro de la transacción
    let codigo: string;

    if (codigoManual) {
      // Si el código manual usa el formato correlativo ATP-AAAA-####, se toma
      // también el lock anual. Así la creación manual y la automática quedan
      // serializadas y no compiten por el mismo correlativo.
      const coincidenciaCorrelativo = /^ATP-(\d{4})-[0-9]{4,15}$/.exec(
        codigoManual
      );
      if (coincidenciaCorrelativo) {
        await bloquearCorrelativoAnualEventoAtp(
          trx,
          Number(coincidenciaCorrelativo[1])
        );
      }

      await sql`
        SELECT pg_advisory_xact_lock(hashtext(${`evento_atp_codigo_${codigoManual}`})::bigint);
      `.execute(trx);

      if (await existeCodigoEventoAtp(codigoManual, trx)) {
        throw new ConflictError(
          `Ya existe un Evento ATP registrado con el código '${codigoManual}'.`
        );
      }

      codigo = codigoManual;
    } else {
      codigo = await generarSiguienteCodigoEventoAtp(trx);
    }

    // 3. Insertar el evento capturando la violación de unicidad por código
    let evento: FilaEventoAtp;

    try {
      const fila = await trx
        .insertInto("evento_atp")
        .values({
          codigo,
          nombre: datos.nombre,
          descripcion: datos.descripcion,
          tipo_amenaza: datos.tipoAmenaza,
          nivel_alerta: datos.nivelAlerta,
          fecha_inicio: datos.fechaInicio,
          fecha_termino: datos.fechaTermino,
          estado: "ACTIVO",
          creado_por_id: datos.creadoPorId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      evento = fila as unknown as FilaEventoAtp;
    } catch (error) {
      if (esViolacionCodigoEventoAtpUnico(error)) {
        throw new ConflictError(
          `Ya existe un Evento ATP registrado con el código '${codigo}'.`
        );
      }

      throw error;
    }

    if (datos.cuadranteIds.length > 0) {
      await trx
        .insertInto("evento_atp_cuadrante")
        .values(
          datos.cuadranteIds.map((cuadranteId) => ({
            evento_atp_id: evento.id,
            cuadrante_id: cuadranteId,
          }))
        )
        .execute();
    }

    const cuadrantes = await trx
      .selectFrom("evento_atp_cuadrante as ed")
      .innerJoin("cuadrante as d", "d.id", "ed.cuadrante_id")
      .select([
        "d.id as id",
        "d.codigo as codigo",
        "d.nombre as nombre",
      ])
      .where("ed.evento_atp_id", "=", evento.id)
      .orderBy("d.nombre", "asc")
      .execute();

    return {
      evento,
      cuadrantes: cuadrantes as unknown as FilaCuadranteEventoAtp[],
    };
  });
}

/**
 * Obtiene un Evento ATP con sus cuadrantes. Útil para H60 y para pruebas.
 */
export async function obtenerEventoAtpPorId(
  id: string
): Promise<ResultadoInsercionEventoAtp | null> {
  const evento = await db
    .selectFrom("evento_atp")
    .selectAll()
    .where("id", "=", id)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (!evento) {
    return null;
  }

  const cuadrantes = await db
    .selectFrom("evento_atp_cuadrante as ed")
    .innerJoin("cuadrante as d", "d.id", "ed.cuadrante_id")
    .select(["d.id as id", "d.codigo as codigo", "d.nombre as nombre"])
    .where("ed.evento_atp_id", "=", id)
    .orderBy("d.nombre", "asc")
    .execute();

  return {
    evento: evento as unknown as FilaEventoAtp,
    cuadrantes: cuadrantes as unknown as FilaCuadranteEventoAtp[],
  };
}

/* ==========================================================================
   H60 - Catálogo, detalle y vinculaciones
   ========================================================================== */

export interface FiltrosListarEventosAtp {
  estado?: EstadoEventoAtp | "TODOS";
  tipoAmenaza?: TipoAmenazaEventoAtp;
  fechaDesde?: string;
  fechaHasta?: string;
  cuadranteId?: string;
  busqueda?: string;
  ordenarPor?: "codigo" | "nombre" | "nivelAlerta" | "fechaInicio" | "estado" | "creadoEn";
  orden?: "asc" | "desc";
}

/**
 * Escapa comodines de LIKE/ILIKE para evitar búsquedas desmedidas.
 */
function escaparPatronBusqueda(valor: string): string {
  return valor.replace(/[%_\\]/g, "\\$&");
}

export interface OpcionesPaginacionAtp {
  page: number;
  limit: number;
}

/**
 * Obtiene las cuadrantes de un conjunto de Eventos ATP agrupadas por evento.
 */
async function obtenerCuadrantesPorEvento(
  eventoIds: string[]
): Promise<Map<string, FilaCuadranteEventoAtp[]>> {
  const mapa = new Map<string, FilaCuadranteEventoAtp[]>();
  if (eventoIds.length === 0) return mapa;

  const filas = await db
    .selectFrom("evento_atp_cuadrante as ed")
    .innerJoin("cuadrante as d", "d.id", "ed.cuadrante_id")
    .select([
      "ed.evento_atp_id as evento_atp_id",
      "d.id as id",
      "d.codigo as codigo",
      "d.nombre as nombre",
    ])
    .where("ed.evento_atp_id", "in", eventoIds)
    .orderBy("d.nombre", "asc")
    .execute();

  for (const fila of filas) {
    const actual = mapa.get(fila.evento_atp_id) ?? [];
    actual.push({
      id: fila.id,
      codigo: fila.codigo ?? "",
      nombre: fila.nombre ?? "",
    });
    mapa.set(fila.evento_atp_id, actual);
  }

  return mapa;
}

/**
 * Lista Eventos ATP con filtros y paginación.
 */
export async function listarEventosAtpPaginadosRepo(
  filtros: FiltrosListarEventosAtp,
  paginacion: OpcionesPaginacionAtp
) {
  const construirBase = () => {
    let query = db
      .selectFrom("evento_atp")
      .where("evento_atp.activo", "=", true)
      .where("evento_atp.eliminado_en", "is", null);

    if (filtros.estado && filtros.estado !== "TODOS") {
      query = query.where("evento_atp.estado", "=", filtros.estado);
    }

    if (filtros.tipoAmenaza) {
      query = query.where("evento_atp.tipo_amenaza", "=", filtros.tipoAmenaza);
    }

    // Filtro de vigencia por superposición:
    // el evento intersecta el rango si su inicio es anterior o igual al fin
    // del rango y su término es posterior o igual al inicio del rango.
    if (filtros.fechaDesde) {
      query = query.where(
        "evento_atp.fecha_termino",
        ">=",
        normalizarFechaDesdeEventoAtp(filtros.fechaDesde)
      );
    }

    if (filtros.fechaHasta) {
      query = query.where(
        "evento_atp.fecha_inicio",
        "<=",
        normalizarFechaHastaEventoAtp(filtros.fechaHasta)
      );
    }

    if (filtros.cuadranteId) {
      query = query.where((eb) =>
        eb.exists(
          eb
            .selectFrom("evento_atp_cuadrante as ed")
            .select("ed.id")
            .whereRef("ed.evento_atp_id", "=", "evento_atp.id")
            .where("ed.cuadrante_id", "=", filtros.cuadranteId!)
        )
      );
    }

    if (filtros.busqueda && filtros.busqueda.trim() !== "") {
      const patron = `%${escaparPatronBusqueda(filtros.busqueda.trim())}%`;
      query = query.where((eb) =>
        eb.or([
          eb("evento_atp.codigo", "ilike", patron),
          eb("evento_atp.nombre", "ilike", patron),
        ])
      );
    }

    return query;
  };

  const totalFila = await construirBase()
    .select(sql<number>`count(*)::int`.as("total"))
    .executeTakeFirst();

  const total = Number(totalFila?.total ?? 0);

  let queryEventos = construirBase().selectAll();
  const dir = filtros.orden ?? "desc";

  switch (filtros.ordenarPor) {
    case "codigo":
      queryEventos = queryEventos.orderBy("evento_atp.codigo", dir);
      break;
    case "nombre":
      queryEventos = queryEventos.orderBy("evento_atp.nombre", dir);
      break;
    case "nivelAlerta":
      queryEventos = queryEventos.orderBy(
        sql`CASE upper(evento_atp.nivel_alerta)
          WHEN 'ROJA' THEN 3
          WHEN 'AMARILLA' THEN 2
          WHEN 'VERDE' THEN 1
          ELSE 0
        END`,
        dir
      );
      break;
    case "fechaInicio":
      queryEventos = queryEventos.orderBy("evento_atp.fecha_inicio", dir);
      break;
    case "estado":
      queryEventos = queryEventos.orderBy("evento_atp.estado", dir);
      break;
    case "creadoEn":
      queryEventos = queryEventos.orderBy("evento_atp.creado_en", dir);
      break;
    default:
      queryEventos = queryEventos
        .orderBy("evento_atp.fecha_inicio", "desc")
        .orderBy("evento_atp.codigo", "desc");
      break;
  }

  const eventos = await queryEventos
    .orderBy("evento_atp.id", "asc")
    .limit(paginacion.limit)
    .offset((paginacion.page - 1) * paginacion.limit)
    .execute();

  const ids = eventos.map((evento) => evento.id);
  const cuadrantes = await obtenerCuadrantesPorEvento(ids);

  return {
    eventos: eventos as unknown as FilaEventoAtp[],
    cuadrantes,
    total,
  };
}

/**
 * Cuenta las entidades vinculadas para un conjunto de Eventos ATP en una sola
 * pasada por tabla (GROUP BY), evitando el patrón N+1 del listado.
 */
export async function contarVinculosPorEventoAtp(
  eventoAtpIds: string[]
): Promise<Map<string, number>> {
  const conteos = new Map<string, number>();

  if (eventoAtpIds.length === 0) {
    return conteos;
  }

  const [incidentes, prevencion, recuperaciones, asistencia] =
    await Promise.all([
      db
        .selectFrom("incidente")
        .select([
          "evento_atp_id",
          sql<number>`count(*)::int`.as("total"),
        ])
        .where("evento_atp_id", "in", eventoAtpIds)
        .groupBy("evento_atp_id")
        .execute(),
      db
        .selectFrom("evento_prevencion")
        .select([
          "evento_atp_id",
          sql<number>`count(*)::int`.as("total"),
        ])
        .where("evento_atp_id", "in", eventoAtpIds)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .groupBy("evento_atp_id")
        .execute(),
      db
        .selectFrom("recuperacion")
        .select([
          "evento_atp_id",
          sql<number>`count(*)::int`.as("total"),
        ])
        .where("evento_atp_id", "in", eventoAtpIds)
        .where("eliminado_en", "is", null)
        .groupBy("evento_atp_id")
        .execute(),
      db
        .selectFrom("evento_asistencia_social")
        .select([
          "evento_atp_id",
          sql<number>`count(*)::int`.as("total"),
        ])
        .where("evento_atp_id", "in", eventoAtpIds)
        .where("eliminado_en", "is", null)
        .groupBy("evento_atp_id")
        .execute(),
    ]);

  for (const fila of [
    ...incidentes,
    ...prevencion,
    ...recuperaciones,
    ...asistencia,
  ]) {
    if (!fila.evento_atp_id) continue;
    conteos.set(
      fila.evento_atp_id,
      (conteos.get(fila.evento_atp_id) ?? 0) + Number(fila.total ?? 0)
    );
  }

  return conteos;
}

/**
 * Cuenta las entidades vinculadas a un Evento ATP.
 */
export async function contarVinculosEventoAtp(
  eventoAtpId: string
): Promise<number> {
  const conteos = await contarVinculosPorEventoAtp([eventoAtpId]);
  return conteos.get(eventoAtpId) ?? 0;
}

/**
 * Obtiene los contadores desglosados por tipo para el resumen H62.
 *
 * Se ejecutan cuatro consultas de agregación fijas en paralelo. No se consulta
 * una vez por entidad: la cantidad de consultas no depende del volumen de
 * registros vinculados.
 */
export async function contarEntidadesEventoAtp(
  eventoAtpId: string
): Promise<ContadoresEntidadesEventoAtp> {
  const [incidentes, eventosPrevencion, recuperaciones, eventosAsistenciaSocial] =
    await Promise.all([
      db
        .selectFrom("incidente")
        .select(sql<number>`count(*)::int`.as("total"))
        .where("evento_atp_id", "=", eventoAtpId)
        .executeTakeFirst(),
      db
        .selectFrom("evento_prevencion")
        .select(sql<number>`count(*)::int`.as("total"))
        .where("evento_atp_id", "=", eventoAtpId)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .executeTakeFirst(),
      db
        .selectFrom("recuperacion")
        .select(sql<number>`count(*)::int`.as("total"))
        .where("evento_atp_id", "=", eventoAtpId)
        .where("eliminado_en", "is", null)
        .executeTakeFirst(),
      db
        .selectFrom("evento_asistencia_social")
        .select(sql<number>`count(*)::int`.as("total"))
        .where("evento_atp_id", "=", eventoAtpId)
        .where("eliminado_en", "is", null)
        .executeTakeFirst(),
    ]);

  const totalIncidentes = Number(incidentes?.total ?? 0);
  const totalPrevencion = Number(eventosPrevencion?.total ?? 0);
  const totalRecuperaciones = Number(recuperaciones?.total ?? 0);
  const totalAsistencia = Number(eventosAsistenciaSocial?.total ?? 0);

  return {
    incidentes: totalIncidentes,
    eventosPrevencion: totalPrevencion,
    recuperaciones: totalRecuperaciones,
    eventosAsistenciaSocial: totalAsistencia,
    total:
      totalIncidentes +
      totalPrevencion +
      totalRecuperaciones +
      totalAsistencia,
  };
}

/**
 * Obtiene las entidades vinculadas a un Evento ATP agrupadas por tipo.
 */
export async function obtenerVinculosEventoAtp(
  eventoAtpId: string
): Promise<VinculosEventoAtp> {
  const [incidentes, prevencion, recuperaciones, asistencia] =
    await Promise.all([
      db
        .selectFrom("incidente")
        .select(["id", "codigo", "tipo_afectacion", "estado", "creado_en"])
        .where("evento_atp_id", "=", eventoAtpId)
        .orderBy("creado_en", "desc")
        .execute(),
      db
        .selectFrom("evento_prevencion")
        .select(["id", "codigo", "nombre", "estado", "creado_en"])
        .where("evento_atp_id", "=", eventoAtpId)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .orderBy("creado_en", "desc")
        .execute(),
      db
        .selectFrom("recuperacion")
        .select(["id", "codigo", "nombre", "estado", "creado_en"])
        .where("evento_atp_id", "=", eventoAtpId)
        .where("eliminado_en", "is", null)
        .orderBy("creado_en", "desc")
        .execute(),
      db
        .selectFrom("evento_asistencia_social")
        .select(["id", "codigo", "tipo_afectacion", "estado", "creado_en"])
        .where("evento_atp_id", "=", eventoAtpId)
        .where("eliminado_en", "is", null)
        .orderBy("creado_en", "desc")
        .execute(),
    ]);

  const mapear = (
    fila: {
      id: string;
      codigo: string;
      estado: string | null;
      creado_en: Date | string;
    },
    nombre: string | null
  ): EntidadVinculadaEventoAtp => ({
    id: fila.id,
    codigo: fila.codigo,
    nombre,
    estado: fila.estado ?? null,
    creadoEn:
      fila.creado_en instanceof Date
        ? fila.creado_en.toISOString()
        : new Date(fila.creado_en).toISOString(),
  });

  return {
    incidentes: incidentes.map((fila) =>
      mapear(fila, fila.tipo_afectacion ?? null)
    ),
    eventosPrevencion: prevencion.map((fila) => mapear(fila, fila.nombre ?? null)),
    recuperaciones: recuperaciones.map((fila) => mapear(fila, fila.nombre ?? null)),
    eventosAsistenciaSocial: asistencia.map((fila) =>
      mapear(fila, fila.tipo_afectacion ?? null)
    ),
  };
}


/**
 * Obtiene el estado actual de un Evento ATP sin bloquear la fila.
 * Se usa al crear entidades que pueden vincularse opcionalmente a un ATP.
 */
export async function obtenerEstadoEventoAtp(
  id: string,
  executor: Kysely<Database> = db
): Promise<{ id: string; codigo: string; estado: EstadoEventoAtp } | null> {
  const fila = await executor
    .selectFrom("evento_atp")
    .select(["id", "codigo", "estado"])
    .where("id", "=", id)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .forShare()
    .executeTakeFirst();

  return fila ?? null;
}

/* ==========================================================================
   H64 - Edición y cierre de Eventos ATP
   ========================================================================== */

export const CODIGO_CONFLICTO_EDICION_EVENTO_ATP =
  "EVENTO_ATP_NO_EDITABLE";

export interface DatosActualizarEventoAtpRepo {
  nombre?: string;
  descripcion?: string;
  tipoAmenaza?: TipoAmenazaEventoAtp;
  nivelAlerta?: NivelAlertaEventoAtp;
  fechaInicio?: Date;
  fechaTermino?: Date;
  cuadranteIds?: string[];
  estado?: "ACTIVO" | "FINALIZADO";
}

/**
 * Actualiza un Evento ATP activo y, opcionalmente, decreta su cierre oficial.
 *
 * Reglas de negocio:
 * - La fila se bloquea con FOR UPDATE para serializar ediciones concurrentes.
 * - Solo se permite editar eventos en estado ACTIVO.
 * - La transición permitida es ACTIVO -> FINALIZADO.
 * - Al finalizar se exige explícitamente la fecha real de término, que debe ser
 *   igual o posterior a la fecha de inicio resultante.
 * - Si se envían cuadrantes, se sincroniza la tabla puente por diferencia.
 * - Cada edición registra `actualizado_en` y `actualizado_por_id`.
 */
export async function actualizarEventoAtpRepo(
  id: string,
  datos: DatosActualizarEventoAtpRepo,
  usuarioId: string
): Promise<ResultadoInsercionEventoAtp> {
  return await db.transaction().execute(async (trx) => {
    const actual = await trx
      .selectFrom("evento_atp")
      .selectAll()
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirst();

    if (!actual || actual.activo === false || actual.eliminado_en != null) {
      throw new NotFoundError(`El Evento ATP '${id}' no existe en el sistema.`);
    }

    if (actual.estado !== "ACTIVO") {
      throw new ConflictError(
        `No es posible editar un Evento ATP en estado ${actual.estado}.`,
        CODIGO_CONFLICTO_EDICION_EVENTO_ATP
      );
    }

    if (datos.estado === "FINALIZADO" && datos.fechaTermino === undefined) {
      throw new BadRequestError(
        "Debe ingresar la fecha y hora real de término para finalizar el evento."
      );
    }

    const fechaInicio = datos.fechaInicio ?? actual.fecha_inicio;
    const fechaTermino = datos.fechaTermino ?? actual.fecha_termino;

    if (fechaTermino.getTime() < fechaInicio.getTime()) {
      throw new BadRequestError(
        "La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio."
      );
    }

    if (datos.cuadranteIds !== undefined) {
      const { faltantes } = await verificarCuadrantesExisten(
        datos.cuadranteIds,
        trx
      );

      if (faltantes.length > 0) {
        throw new BadRequestError(
          `Las siguientes cuadrantes no existen en el sistema: ${faltantes.join(", ")}.`
        );
      }

      const actuales = await trx
        .selectFrom("evento_atp_cuadrante")
        .select("cuadrante_id")
        .where("evento_atp_id", "=", id)
        .execute();

      const actualesIds = new Set(actuales.map((fila) => fila.cuadrante_id));
      const nuevosIds = new Set(datos.cuadranteIds);
      const agregar = datos.cuadranteIds.filter(
        (cuadranteId) => !actualesIds.has(cuadranteId)
      );
      const quitar = Array.from(actualesIds).filter(
        (cuadranteId) => !nuevosIds.has(cuadranteId)
      );

      if (agregar.length > 0) {
        await trx
          .insertInto("evento_atp_cuadrante")
          .values(
            agregar.map((cuadranteId) => ({
              evento_atp_id: id,
              cuadrante_id: cuadranteId,
            }))
          )
          .execute();
      }

      if (quitar.length > 0) {
        await trx
          .deleteFrom("evento_atp_cuadrante")
          .where("evento_atp_id", "=", id)
          .where("cuadrante_id", "in", quitar)
          .execute();
      }
    }

    const fila = await trx
      .updateTable("evento_atp")
      .set({
        nombre: datos.nombre ?? actual.nombre,
        descripcion: datos.descripcion ?? actual.descripcion,
        tipo_amenaza: datos.tipoAmenaza ?? actual.tipo_amenaza,
        nivel_alerta: datos.nivelAlerta ?? actual.nivel_alerta,
        fecha_inicio: fechaInicio,
        fecha_termino: fechaTermino,
        estado: datos.estado ?? actual.estado,
        actualizado_en: sql<Date>`CURRENT_TIMESTAMP`,
        actualizado_por_id: usuarioId,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirstOrThrow();

    const cuadrantes = await trx
      .selectFrom("evento_atp_cuadrante as ed")
      .innerJoin("cuadrante as d", "d.id", "ed.cuadrante_id")
      .select(["d.id as id", "d.codigo as codigo", "d.nombre as nombre"])
      .where("ed.evento_atp_id", "=", id)
      .orderBy("d.nombre", "asc")
      .execute();

    return {
      evento: fila as unknown as FilaEventoAtp,
      cuadrantes: cuadrantes as unknown as FilaCuadranteEventoAtp[],
    };
  });
}


/* ==========================================================================
   H63 - Validación de dependencias activas y baja lógica
   ========================================================================== */

export const CODIGO_CONFLICTO_ELIMINACION_EVENTO_ATP =
  "EVENTO_ATP_CON_OPERACIONES_ACTIVAS";

export interface FilaEventoAtpEliminada {
  id: string;
  codigo: string;
  nombre: string;
  eliminado_en: Date;
  eliminado_por_id: string | null;
}

interface FilaDependencia {
  id: string;
  codigo: string;
  nombre: string | null;
  estado: string;
  tipo_mision?: string | null;
}

function mapearDependencia(fila: FilaDependencia): DependenciaActivaEventoAtp {
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre ?? null,
    estado: fila.estado ?? "",
  };
}

function describirDependencias(
  etiquetaSingular: string,
  etiquetaPlural: string,
  items: Array<{ codigo: string }>
): string | null {
  if (items.length === 0) return null;
  const etiqueta = items.length === 1 ? etiquetaSingular : etiquetaPlural;
  return `${items.length} ${etiqueta} (${items.map((item) => item.codigo).join(", ")})`;
}

/**
 * Construye el mensaje institucional del 409 incluyendo los códigos de las
 * entidades vinculadas que impiden la baja. El detalle estructurado completo
 * se entrega en `ConflictError.detalles`.
 */
export function construirMensajeDependenciasActivas(
  codigoEventoAtp: string,
  dependencias: DependenciasActivasEventoAtp
): string {
  const causas = [
    describirDependencias(
      "incidente vinculado",
      "incidentes vinculados",
      dependencias.incidentes
    ),
    describirDependencias(
      "evento de prevención vinculado",
      "eventos de prevención vinculados",
      dependencias.eventosPrevencion
    ),
    describirDependencias(
      "operación de recuperación vinculada",
      "operaciones de recuperación vinculadas",
      dependencias.recuperaciones
    ),
    describirDependencias(
      "evento de asistencia social vinculado",
      "eventos de asistencia social vinculados",
      dependencias.eventosAsistenciaSocial
    ),
    describirDependencias(
      "misión vinculada",
      "misiones vinculadas",
      dependencias.misiones
    ),
  ].filter((causa): causa is string => Boolean(causa));

  return `No es posible dar de baja el Evento ATP '${codigoEventoAtp}' porque mantiene operaciones activas vinculadas: ${causas.join(
    "; "
  )}. Resuelva o desvincule esas operaciones desde el detalle del Evento ATP antes de reintentar.`;
}

/**
 * Consulta las operaciones activas vinculadas al Evento ATP que impiden la baja
 * lógica (H63).
 *
 * Criterios (CA-3 / CA-5):
 * - Incidentes: cualquier estado distinto de RESUELTO o NO_ABORDABLE. Se
 *   normaliza con UPPER y reemplazo de espacios por guiones bajos para tolerar
 *   registros legacy como "Resuelto" o "No Abordable".
 * - Eventos de prevención: activos, no eliminados lógicamente y en estado
 *   PLANIFICADA o EN_EJECUCION.
 * - Recuperaciones: no eliminadas lógicamente y en estado PLANIFICADA o
 *   EN_EJECUCION.
 * - Asistencia social: no eliminada lógicamente y en estado PENDIENTE,
 *   ASIGNADO o EN_EVALUACION_FIBE.
 * - Misiones: PLANIFICADA, DESPACHADA o EN_CURSO, vinculadas a través de un
 *   incidente, evento de prevención o recuperación vigentes.
 *
 * Las entidades ya resueltas, completadas, canceladas o finalizadas NO impide
 * la baja y conservan su `evento_atp_id` para trazabilidad y reportería
 * SENAPRED (CA-5).
 *
 * Debe ejecutarse dentro de la transacción que mantiene bloqueado el Evento ATP
 * con FOR UPDATE, para serializar la baja con las operaciones de vinculación.
 */
export async function obtenerDependenciasActivasEventoAtp(
  trx: Transaction<Database>,
  eventoAtpId: string
): Promise<DependenciasActivasEventoAtp> {
  const incidentes = await trx
    .selectFrom("incidente")
    .select([
      "id as id",
      "codigo as codigo",
      "tipo_afectacion as nombre",
      "estado as estado",
    ])
    .where("evento_atp_id", "=", eventoAtpId)
    .where(
      sql<boolean>`REPLACE(UPPER(COALESCE(estado, '')), ' ', '_') NOT IN ('RESUELTO', 'NO_ABORDABLE')`
    )
    .orderBy("creado_en", "desc")
    .execute();

  const eventosPrevencion = await trx
    .selectFrom("evento_prevencion")
    .select([
      "id as id",
      "codigo as codigo",
      "nombre as nombre",
      "estado as estado",
    ])
    .where("evento_atp_id", "=", eventoAtpId)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .where("estado", "in", ["PLANIFICADA", "EN_EJECUCION"])
    .orderBy("creado_en", "desc")
    .execute();

  const recuperaciones = await trx
    .selectFrom("recuperacion")
    .select([
      "id as id",
      "codigo as codigo",
      "nombre as nombre",
      "estado as estado",
    ])
    .where("evento_atp_id", "=", eventoAtpId)
    .where("eliminado_en", "is", null)
    .where("estado", "in", ["PLANIFICADA", "EN_EJECUCION"])
    .orderBy("creado_en", "desc")
    .execute();

  const eventosAsistenciaSocial = await trx
    .selectFrom("evento_asistencia_social")
    .select([
      "id as id",
      "codigo as codigo",
      "tipo_afectacion as nombre",
      "estado as estado",
    ])
    .where("evento_atp_id", "=", eventoAtpId)
    .where("eliminado_en", "is", null)
    .where("estado", "in", ["PENDIENTE", "ASIGNADO", "EN_EVALUACION_FIBE"])
    .orderBy("creado_en", "desc")
    .execute();

  const misiones = await trx
    .selectFrom("mision as m")
    .leftJoin("incidente as i", "i.id", "m.incidente_id")
    .leftJoin(
      "evento_prevencion as ep",
      "ep.id",
      "m.evento_prevencion_id"
    )
    .leftJoin("recuperacion as r", "r.id", "m.recuperacion_id")
    .select([
      "m.id as id",
      "m.codigo as codigo",
      "m.titulo as nombre",
      "m.estado as estado",
      "m.tipo_mision as tipo_mision",
    ])
    .where("m.estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])
    .where((eb) =>
      eb.or([
        eb("i.evento_atp_id", "=", eventoAtpId),
        eb.and([
          eb("ep.evento_atp_id", "=", eventoAtpId),
          eb("ep.eliminado_en", "is", null),
        ]),
        eb.and([
          eb("r.evento_atp_id", "=", eventoAtpId),
          eb("r.eliminado_en", "is", null),
        ]),
      ])
    )
    .orderBy("m.creado_en", "desc")
    .execute();

  const incidentesMapeados = incidentes.map(mapearDependencia);
  const prevencionMapeada = eventosPrevencion.map(mapearDependencia);
  const recuperacionesMapeadas = recuperaciones.map(mapearDependencia);
  const asistenciaSocialMapeada = eventosAsistenciaSocial.map(
    mapearDependencia
  );
  const misionesMapeadas: MisionActivaEventoAtp[] = misiones.map((fila) => ({
    ...mapearDependencia(fila),
    tipoMision: fila.tipo_mision ?? "",
  }));

  return {
    incidentes: incidentesMapeados,
    eventosPrevencion: prevencionMapeada,
    recuperaciones: recuperacionesMapeadas,
    eventosAsistenciaSocial: asistenciaSocialMapeada,
    misiones: misionesMapeadas,
    totales: {
      incidentes: incidentesMapeados.length,
      eventosPrevencion: prevencionMapeada.length,
      recuperaciones: recuperacionesMapeadas.length,
      eventosAsistenciaSocial: asistenciaSocialMapeada.length,
      misiones: misionesMapeadas.length,
      total:
        incidentesMapeados.length +
        prevencionMapeada.length +
        recuperacionesMapeadas.length +
        asistenciaSocialMapeada.length +
        misionesMapeadas.length,
    },
  };
}

/**
 * Ejecuta la baja lógica transaccional de un Evento ATP (H63).
 *
 * - Bloquea la fila del evento con FOR UPDATE.
 * - Verifica operaciones activas antes de modificar.
 * - Aplica `activo = false`, `eliminado_en = CURRENT_TIMESTAMP` y
 *   `eliminado_por_id = usuarioId`.
 * - No elimina físicamente el registro ni altera los vínculos históricos.
 */
export async function eliminarEventoAtpLogicoRepo(
  id: string,
  usuarioId: string
): Promise<FilaEventoAtpEliminada> {
  return await db.transaction().execute(async (trx) => {
    const evento = await trx
      .selectFrom("evento_atp")
      .select(["id", "codigo", "nombre"])
      .where("id", "=", id)
      .where("activo", "=", true)
      .where("eliminado_en", "is", null)
      .forUpdate()
      .executeTakeFirst();

    if (!evento) {
      throw new NotFoundError(
        `El Evento ATP '${id}' no existe o ya fue dado de baja.`
      );
    }

    const dependencias = await obtenerDependenciasActivasEventoAtp(trx, id);

    if (dependencias.totales.total > 0) {
      throw new ConflictError(
        construirMensajeDependenciasActivas(evento.codigo, dependencias),
        CODIGO_CONFLICTO_ELIMINACION_EVENTO_ATP,
        dependencias
      );
    }

    const fila = await trx
      .updateTable("evento_atp")
      .set({
        activo: false,
        eliminado_en: sql<Date>`CURRENT_TIMESTAMP`,
        eliminado_por_id: usuarioId,
        actualizado_en: sql<Date>`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", id)
      .where("activo", "=", true)
      .where("eliminado_en", "is", null)
      .returning([
        "id",
        "codigo",
        "nombre",
        "eliminado_en",
        "eliminado_por_id",
      ])
      .executeTakeFirst();

    if (!fila) {
      throw new NotFoundError(
        `El Evento ATP '${id}' no existe o ya fue dado de baja.`
      );
    }

    return fila as unknown as FilaEventoAtpEliminada;
  });
}
