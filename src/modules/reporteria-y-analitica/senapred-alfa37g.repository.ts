import { sql } from "kysely";
import { db } from "@/lib/db";
import type { FormatoExportacionReporte } from "@/lib/db/types";
import type { ResumenMetricasAuditoriaAlfa37g } from "./senapred-alfa37g.schema";

export interface DelegacionFiltroRepo {
  id: string;
  codigo: string | null;
  nombre: string;
}

export interface EventoAtpFiltroRepo {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  tipo_amenaza: string;
  nivel_alerta: string;
  estado: string;
  fecha_inicio: Date;
  fecha_termino: Date;
}

export interface PerfilEmisorRepo {
  id: string;
  nombre: string;
  rut: string | null;
  email: string | null;
  telefono: string | null;
  rol_nombre: string | null;
  delegacion_nombre: string | null;
}

export async function obtenerPerfilEmisorPorIdRepo(
  usuarioId: string
): Promise<PerfilEmisorRepo | null> {
  const fila = await db
    .selectFrom("usuario")
    .leftJoin("rol", "rol.id", "usuario.rol_id")
    .leftJoin("delegacion", "delegacion.id", "usuario.delegacion_id")
    .select([
      "usuario.id",
      "usuario.nombre",
      "usuario.rut",
      "usuario.email",
      "usuario.telefono",
      "rol.nombre as rol_nombre",
      "delegacion.nombre as delegacion_nombre",
    ])
    .where("usuario.id", "=", usuarioId)
    .executeTakeFirst();

  if (!fila) {
    return null;
  }

  return {
    id: fila.id,
    nombre: fila.nombre,
    rut: fila.rut ?? null,
    email: fila.email ?? null,
    telefono: fila.telefono ?? null,
    rol_nombre: fila.rol_nombre ?? null,
    delegacion_nombre: fila.delegacion_nombre ?? null,
  };
}

export interface FilaIncidenteAlfa37g {
  id: string;
  codigo: string;
  estado: string;
  prioridad: string;
  tipologia: string;
  delegacion_id: string | null;
  delegacion_nombre: string | null;
  requiere_asistencia_social: boolean;
  evento_atp_id: string | null;
  creado_en: Date;
}

export interface FilaReporteTerrenoAlfa37g {
  incidente_id: string;
  mision_id: string;
  personas_afectadas: number;
  detalles_evaluacion: unknown;
  acciones_realizadas: string | null;
  resumen_tecnico: string | null;
  requiere_apoyo_adicional: boolean;
  detalle_apoyo_requerido: string | null;
  observaciones: string | null;
  version_reporte: number;
  creado_en: Date;
}

export interface FilaAsistenciaSocialAlfa37g {
  id: string;
  codigo: string;
  incidente_id: string | null;
  delegacion_id: string | null;
  delegacion_nombre: string | null;
  estado: string;
  personas_afectadas: number;
  familias_afectadas: number;
  detalles_evaluacion: unknown;
  nivel_dano_vivienda: string | null;
  folio_fibe: string | null;
  observaciones_fibe: string | null;
  fibe_registrada_en: Date | null;
  asistente_social_id: string | null;
  creado_en: Date;
}

export interface FilaOperativoAtpAlfa {
  id: string;
  nombre: string;
  sector: string | null;
  estado: string;
}

export interface FilaMisionAlfa37g {
  id: string;
  tipo_mision: string;
  estado: string;
  cuadrilla_id: string | null;
  cuadrilla_nombre: string | null;
  cuadrilla_delegacion_nombre: string | null;
  patrulla_id: string | null;
  horas_hombre: number;
  materiales_consumidos: unknown;
}

export interface FilaRecursoAsignadoAlfa37g {
  recurso_id: string;
  nombre: string;
  delegacion_nombre: string | null;
  estado: string;
  cantidad: number;
  cantidad_consumida?: number;
}

export interface FilaRecursoCatalogoAlfa37g {
  id: string;
  nombre: string;
  delegacion_nombre: string | null;
  estado: string;
}

export interface DatosCrudosAlfa37g {
  incidentes: FilaIncidenteAlfa37g[];
  reportesTerrenoPorIncidente: FilaReporteTerrenoAlfa37g[];
  casosAsistenciaSocial: FilaAsistenciaSocialAlfa37g[];
  operativosPrevencion: number;
  operativosRecuperacion: number;
  detalleOperativosPrevencion: FilaOperativoAtpAlfa[];
  detalleOperativosRecuperacion: FilaOperativoAtpAlfa[];
  misiones: FilaMisionAlfa37g[];
  recursosCuadrillas: FilaRecursoAsignadoAlfa37g[];
  recursosRecuperacion: FilaRecursoAsignadoAlfa37g[];
  recursosPrevencion: FilaRecursoAsignadoAlfa37g[];
  catalogoRecursos: FilaRecursoCatalogoAlfa37g[];
}

export interface FiltrosRepoAlfa37g {
  eventoAtpId: string;
  fechaDesde?: string;
  fechaHasta?: string;
  delegacionId?: string;
  eventoFechaInicio?: Date;
  eventoFechaTermino?: Date;
}

export async function obtenerDelegacionPorIdRepo(
  id: string
): Promise<DelegacionFiltroRepo | null> {
  const fila = await db
    .selectFrom("delegacion")
    .select(["id", "codigo", "nombre"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!fila) {
    return null;
  }

  return {
    id: fila.id,
    codigo: fila.codigo ?? null,
    nombre: fila.nombre,
  };
}

export async function obtenerEventoAtpPorIdRepo(
  id: string
): Promise<EventoAtpFiltroRepo | null> {
  const fila = await db
    .selectFrom("evento_atp")
    .select([
      "id",
      "codigo",
      "nombre",
      "descripcion",
      "tipo_amenaza",
      "nivel_alerta",
      "estado",
      "fecha_inicio",
      "fecha_termino",
    ])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!fila) {
    return null;
  }

  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    tipo_amenaza: fila.tipo_amenaza,
    nivel_alerta: fila.nivel_alerta,
    estado: fila.estado,
    fecha_inicio:
      fila.fecha_inicio instanceof Date ? fila.fecha_inicio : new Date(fila.fecha_inicio),
    fecha_termino:
      fila.fecha_termino instanceof Date
        ? fila.fecha_termino
        : new Date(fila.fecha_termino),
  };
}

export async function obtenerSiguienteCorrelativoAnualRepo(
  anio: number
): Promise<number> {
  const fila = await db
    .selectFrom("auditoria_exportacion_reporte")
    .select(sql<number>`coalesce(max(correlativo_anual), 0)::int`.as("max_correlativo"))
    .where("anio_informe", "=", anio)
    .executeTakeFirst();

  const maxActual = Number(fila?.max_correlativo ?? 0);
  return Number.isFinite(maxActual) && maxActual >= 0 ? maxActual + 1 : 1;
}

function rangoFechaInicioChile(fechaDesde: string) {
  return sql<Date>`(${sql.val(fechaDesde)}::date AT TIME ZONE 'America/Santiago')`;
}

function rangoFechaFinExclusivoChile(fechaHasta: string) {
  return sql<Date>`((${sql.val(fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')`;
}

export async function obtenerDatosCrudosAlfa37gRepo(
  filtros: FiltrosRepoAlfa37g
): Promise<DatosCrudosAlfa37g> {
  const inicio = filtros.fechaDesde ? rangoFechaInicioChile(filtros.fechaDesde) : null;
  const fin = filtros.fechaHasta ? rangoFechaFinExclusivoChile(filtros.fechaHasta) : null;

  // 1. Incidentes vinculados al Evento ATP
  let qIncidentes = db
    .selectFrom("incidente")
    .leftJoin("tipo_incidente", "tipo_incidente.id", "incidente.tipo_incidente_id")
    .leftJoin("delegacion", "delegacion.id", "incidente.delegacion_id")
    .where("incidente.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "incidente.id",
      "incidente.codigo",
      "incidente.estado",
      "incidente.prioridad",
      sql<string>`coalesce(tipo_incidente.nombre, incidente.tipo_afectacion, 'Sin tipología')`.as(
        "tipologia"
      ),
      "incidente.delegacion_id",
      "delegacion.nombre as delegacion_nombre",
      "incidente.requiere_asistencia_social",
      "incidente.evento_atp_id",
      "incidente.creado_en",
    ]);

  if (inicio) qIncidentes = qIncidentes.where("incidente.creado_en", ">=", inicio);
  if (fin) qIncidentes = qIncidentes.where("incidente.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qIncidentes = qIncidentes.where("incidente.delegacion_id", "=", filtros.delegacionId);
  }

  // 2. Reportes de terreno asociados a incidentes del Evento ATP
  let qReportesTerreno = db
    .selectFrom("reporte_terreno")
    .innerJoin("mision", "mision.id", "reporte_terreno.mision_id")
    .innerJoin("incidente", "incidente.id", "mision.incidente_id")
    .where("incidente.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "incidente.id as incidente_id",
      "reporte_terreno.mision_id",
      "reporte_terreno.personas_afectadas",
      "reporte_terreno.detalles_evaluacion",
      "reporte_terreno.acciones_realizadas",
      "reporte_terreno.resumen_tecnico",
      "reporte_terreno.requiere_apoyo_adicional",
      "reporte_terreno.detalle_apoyo_requerido",
      "reporte_terreno.observaciones",
      sql<number>`coalesce(reporte_terreno.version_reporte, 1)::int`.as("version_reporte"),
      "reporte_terreno.creado_en",
    ])
    .orderBy("reporte_terreno.creado_en", "desc")
    .orderBy("reporte_terreno.version_reporte", "desc");

  if (inicio) qReportesTerreno = qReportesTerreno.where("incidente.creado_en", ">=", inicio);
  if (fin) qReportesTerreno = qReportesTerreno.where("incidente.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qReportesTerreno = qReportesTerreno.where(
      "incidente.delegacion_id",
      "=",
      filtros.delegacionId
    );
  }

  // 3. Casos de asistencia social / FIBE (H71) vinculados al Evento ATP
  let qAsistencia = db
    .selectFrom("evento_asistencia_social")
    .leftJoin("delegacion", "delegacion.id", "evento_asistencia_social.delegacion_id")
    .where("evento_asistencia_social.eliminado_en", "is", null)
    .where("evento_asistencia_social.estado", "<>", "DESCARTADO")
    .where("evento_asistencia_social.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "evento_asistencia_social.id",
      "evento_asistencia_social.codigo",
      "evento_asistencia_social.incidente_id",
      "evento_asistencia_social.delegacion_id",
      "delegacion.nombre as delegacion_nombre",
      "evento_asistencia_social.estado",
      "evento_asistencia_social.personas_afectadas",
      "evento_asistencia_social.familias_afectadas",
      "evento_asistencia_social.detalles_evaluacion",
      "evento_asistencia_social.nivel_dano_vivienda",
      "evento_asistencia_social.folio_fibe",
      "evento_asistencia_social.observaciones_fibe",
      "evento_asistencia_social.fibe_registrada_en",
      "evento_asistencia_social.asistente_social_id",
      "evento_asistencia_social.creado_en",
    ]);

  if (inicio) qAsistencia = qAsistencia.where("evento_asistencia_social.creado_en", ">=", inicio);
  if (fin) qAsistencia = qAsistencia.where("evento_asistencia_social.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qAsistencia = qAsistencia.where(
      "evento_asistencia_social.delegacion_id",
      "=",
      filtros.delegacionId
    );
  }

  // 4. Operativos de prevención y recuperación vinculados al Evento ATP
  let qPrevencion = db
    .selectFrom("evento_prevencion")
    .where("evento_prevencion.eliminado_en", "is", null)
    .where("evento_prevencion.estado", "<>", "CANCELADA")
    .where("evento_prevencion.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "evento_prevencion.id",
      "evento_prevencion.nombre",
      "evento_prevencion.sector",
      "evento_prevencion.estado",
    ]);

  if (inicio) qPrevencion = qPrevencion.where("evento_prevencion.creado_en", ">=", inicio);
  if (fin) qPrevencion = qPrevencion.where("evento_prevencion.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qPrevencion = qPrevencion.where(
      "evento_prevencion.delegacion_id",
      "=",
      filtros.delegacionId
    );
  }

  let qRecuperacion = db
    .selectFrom("recuperacion")
    .where("recuperacion.eliminado_en", "is", null)
    .where("recuperacion.estado", "<>", "CANCELADA")
    .where("recuperacion.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "recuperacion.id",
      "recuperacion.nombre",
      "recuperacion.sector",
      "recuperacion.estado",
    ]);

  if (inicio) qRecuperacion = qRecuperacion.where("recuperacion.creado_en", ">=", inicio);
  if (fin) qRecuperacion = qRecuperacion.where("recuperacion.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qRecuperacion = qRecuperacion.where("recuperacion.delegacion_id", "=", filtros.delegacionId);
  }

  // 5. Misiones desplegadas vinculadas al Evento ATP
  let qMisiones = db
    .selectFrom("mision")
    .leftJoin("incidente", "incidente.id", "mision.incidente_id")
    .leftJoin("evento_prevencion", "evento_prevencion.id", "mision.evento_prevencion_id")
    .leftJoin("recuperacion", "recuperacion.id", "mision.recuperacion_id")
    .leftJoin("cuadrilla", "cuadrilla.id", "mision.cuadrilla_id")
    .leftJoin("delegacion as del_cuad", "del_cuad.id", "cuadrilla.delegacion_id")
    .leftJoin("patrulla_verificadora", "patrulla_verificadora.id", "mision.patrulla_id")
    .where((eb) =>
      eb.or([
        eb("incidente.evento_atp_id", "=", filtros.eventoAtpId),
        eb("evento_prevencion.evento_atp_id", "=", filtros.eventoAtpId),
        eb("recuperacion.evento_atp_id", "=", filtros.eventoAtpId),
      ])
    )
    .where((eb) =>
      eb.or([
        eb("mision.evento_prevencion_id", "is", null),
        eb("evento_prevencion.eliminado_en", "is", null),
      ])
    )
    .where((eb) =>
      eb.or([
        eb("mision.recuperacion_id", "is", null),
        eb("recuperacion.eliminado_en", "is", null),
      ])
    )
    .select([
      "mision.id",
      "mision.tipo_mision",
      "mision.estado",
      "mision.cuadrilla_id",
      "cuadrilla.nombre as cuadrilla_nombre",
      "del_cuad.nombre as cuadrilla_delegacion_nombre",
      "mision.patrulla_id",
    ]);

  if (inicio) qMisiones = qMisiones.where("mision.creado_en", ">=", inicio);
  if (fin) qMisiones = qMisiones.where("mision.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qMisiones = qMisiones.where((eb) =>
      eb.or([
        eb("incidente.delegacion_id", "=", filtros.delegacionId!),
        eb("evento_prevencion.delegacion_id", "=", filtros.delegacionId!),
        eb("recuperacion.delegacion_id", "=", filtros.delegacionId!),
        eb("cuadrilla.delegacion_id", "=", filtros.delegacionId!),
        eb("patrulla_verificadora.delegacion_id", "=", filtros.delegacionId!),
      ])
    );
  }

  // 6. Recursos asignados a recuperación y prevención
  let qRecRecuperacion = db
    .selectFrom("recuperacion_recurso")
    .innerJoin("recuperacion", "recuperacion.id", "recuperacion_recurso.recuperacion_id")
    .innerJoin("recurso", "recurso.id", "recuperacion_recurso.recurso_id")
    .leftJoin("delegacion", "delegacion.id", "recurso.delegacion_id")
    .where("recuperacion.eliminado_en", "is", null)
    .where("recuperacion.estado", "<>", "CANCELADA")
    .where("recuperacion.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "recurso.id as recurso_id",
      "recurso.nombre",
      "delegacion.nombre as delegacion_nombre",
      "recurso.estado",
      "recuperacion_recurso.cantidad_asignada as cantidad",
      sql<number>`coalesce(recuperacion_recurso.cantidad_consumida, 0)::int`.as(
        "cantidad_consumida"
      ),
    ]);

  if (inicio) qRecRecuperacion = qRecRecuperacion.where("recuperacion.creado_en", ">=", inicio);
  if (fin) qRecRecuperacion = qRecRecuperacion.where("recuperacion.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qRecRecuperacion = qRecRecuperacion.where(
      "recuperacion.delegacion_id",
      "=",
      filtros.delegacionId
    );
  }

  let qRecPrevencion = db
    .selectFrom("evento_prevencion_recurso")
    .innerJoin(
      "evento_prevencion",
      "evento_prevencion.id",
      "evento_prevencion_recurso.evento_prevencion_id"
    )
    .innerJoin("recurso", "recurso.id", "evento_prevencion_recurso.recurso_id")
    .leftJoin("delegacion", "delegacion.id", "recurso.delegacion_id")
    .where("evento_prevencion.eliminado_en", "is", null)
    .where("evento_prevencion.estado", "<>", "CANCELADA")
    .where("evento_prevencion.evento_atp_id", "=", filtros.eventoAtpId)
    .select([
      "recurso.id as recurso_id",
      "recurso.nombre",
      "delegacion.nombre as delegacion_nombre",
      "recurso.estado",
      "evento_prevencion_recurso.cantidad_asignada as cantidad",
    ]);

  if (inicio) qRecPrevencion = qRecPrevencion.where("evento_prevencion.creado_en", ">=", inicio);
  if (fin) qRecPrevencion = qRecPrevencion.where("evento_prevencion.creado_en", "<", fin);
  if (filtros.delegacionId) {
    qRecPrevencion = qRecPrevencion.where(
      "evento_prevencion.delegacion_id",
      "=",
      filtros.delegacionId
    );
  }

  const qCatalogoRecursos = db
    .selectFrom("recurso")
    .leftJoin("delegacion", "delegacion.id", "recurso.delegacion_id")
    .where("recurso.eliminado_en", "is", null)
    .select([
      "recurso.id",
      "recurso.nombre",
      "delegacion.nombre as delegacion_nombre",
      "recurso.estado",
    ]);

  const [
    incidentesRaw,
    reportesRaw,
    asistenciaRaw,
    prevencionRaw,
    recuperacionRaw,
    misionesRaw,
    recRecuperacionRaw,
    recPrevencionRaw,
    catalogoRecursosRaw,
  ] = await Promise.all([
    qIncidentes.execute(),
    qReportesTerreno.execute(),
    qAsistencia.execute(),
    qPrevencion.execute(),
    qRecuperacion.execute(),
    qMisiones.execute(),
    qRecRecuperacion.execute(),
    qRecPrevencion.execute(),
    qCatalogoRecursos.execute(),
  ]);

  const ESTADOS_MISION_DESPLEGADA = new Set(["DESPACHADA", "EN_CURSO", "COMPLETADA"]);

  const misionesDesplegadasRaw = misionesRaw.filter((m) =>
    ESTADOS_MISION_DESPLEGADA.has(String(m.estado ?? "").trim().toUpperCase())
  );

  const misionIds = Array.from(
    new Set(
      misionesDesplegadasRaw
        .map((m) => m.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  );

  const cuadrillaIds = Array.from(
    new Set(
      misionesDesplegadasRaw
        .map((m) => m.cuadrilla_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  );

  const [recCuadrillaRaw, reportesMisionRaw] = await Promise.all([
    cuadrillaIds.length > 0
      ? db
          .selectFrom("cuadrilla_recurso")
          .innerJoin("recurso", "recurso.id", "cuadrilla_recurso.recurso_id")
          .leftJoin("delegacion", "delegacion.id", "recurso.delegacion_id")
          .where("cuadrilla_recurso.cuadrilla_id", "in", cuadrillaIds)
          .where((eb) => {
            const cotasDesvinculacion = [];
            if (inicio) {
              cotasDesvinculacion.push(eb("cuadrilla_recurso.desvinculado_en", ">=", inicio));
            } else if (filtros.eventoFechaInicio) {
              cotasDesvinculacion.push(
                eb("cuadrilla_recurso.desvinculado_en", ">=", filtros.eventoFechaInicio)
              );
            }

            if (fin) {
              cotasDesvinculacion.push(eb("cuadrilla_recurso.desvinculado_en", "<", fin));
            } else if (filtros.eventoFechaTermino) {
              cotasDesvinculacion.push(
                eb("cuadrilla_recurso.desvinculado_en", "<=", filtros.eventoFechaTermino)
              );
            }

            if (cotasDesvinculacion.length > 0) {
              return eb.or([
                eb("cuadrilla_recurso.activo", "is", null),
                eb("cuadrilla_recurso.activo", "=", true),
                eb.and([eb("cuadrilla_recurso.activo", "=", false), ...cotasDesvinculacion]),
              ]);
            }

            return eb.or([
              eb("cuadrilla_recurso.activo", "is", null),
              eb("cuadrilla_recurso.activo", "=", true),
            ]);
          })
          .select([
            "recurso.id as recurso_id",
            "recurso.nombre",
            "delegacion.nombre as delegacion_nombre",
            "recurso.estado",
            "cuadrilla_recurso.cantidad_asignada as cantidad",
          ])
          .execute()
      : Promise.resolve([]),
    misionIds.length > 0
      ? db
          .selectFrom("reporte_terreno")
          .where("mision_id", "in", misionIds)
          .select(["mision_id", "horas_hombre", "materiales_consumidos"])
          .execute()
      : Promise.resolve([]),
  ]);

  const recursosCuadrillas: FilaRecursoAsignadoAlfa37g[] = recCuadrillaRaw.map((r) => ({
    recurso_id: r.recurso_id,
    nombre: r.nombre,
    delegacion_nombre: r.delegacion_nombre ?? null,
    estado: r.estado,
    cantidad: Number(r.cantidad ?? 0),
  }));

  const agregadoPorMision = new Map<
    string,
    { horasHombre: number; materiales: unknown[] }
  >();

  for (const rt of reportesMisionRaw) {
    const actual = agregadoPorMision.get(rt.mision_id) ?? {
      horasHombre: 0,
      materiales: [],
    };
    const horas = Number(rt.horas_hombre ?? 0);
    if (Number.isFinite(horas) && horas > 0) {
      actual.horasHombre += horas;
    }

    let materialesRaw: unknown = rt.materiales_consumidos;
    if (typeof materialesRaw === "string") {
      try {
        materialesRaw = JSON.parse(materialesRaw);
      } catch {
        materialesRaw = [];
      }
    }
    if (Array.isArray(materialesRaw)) {
      actual.materiales.push(...materialesRaw);
    }

    agregadoPorMision.set(rt.mision_id, actual);
  }

  return {
    incidentes: incidentesRaw.map((f) => ({
      id: f.id,
      codigo: f.codigo,
      estado: f.estado,
      prioridad: f.prioridad,
      tipologia: f.tipologia,
      delegacion_id: f.delegacion_id ?? null,
      delegacion_nombre: f.delegacion_nombre ?? null,
      requiere_asistencia_social: Boolean(f.requiere_asistencia_social),
      evento_atp_id: f.evento_atp_id ?? null,
      creado_en: f.creado_en instanceof Date ? f.creado_en : new Date(f.creado_en),
    })),
    reportesTerrenoPorIncidente: reportesRaw.map((r) => ({
      incidente_id: r.incidente_id,
      mision_id: r.mision_id,
      personas_afectadas: Number(r.personas_afectadas ?? 0),
      detalles_evaluacion: r.detalles_evaluacion,
      acciones_realizadas: r.acciones_realizadas ?? null,
      resumen_tecnico: r.resumen_tecnico ?? null,
      requiere_apoyo_adicional: Boolean(r.requiere_apoyo_adicional),
      detalle_apoyo_requerido: r.detalle_apoyo_requerido ?? null,
      observaciones: r.observaciones ?? null,
      version_reporte: Number(r.version_reporte ?? 1),
      creado_en: r.creado_en instanceof Date ? r.creado_en : new Date(r.creado_en),
    })),
    casosAsistenciaSocial: asistenciaRaw.map((a) => ({
      id: a.id,
      codigo: a.codigo,
      incidente_id: a.incidente_id ?? null,
      delegacion_id: a.delegacion_id ?? null,
      delegacion_nombre: a.delegacion_nombre ?? null,
      estado: a.estado,
      personas_afectadas: Number(a.personas_afectadas ?? 0),
      familias_afectadas: Number(a.familias_afectadas ?? 0),
      detalles_evaluacion: a.detalles_evaluacion,
      nivel_dano_vivienda: a.nivel_dano_vivienda ?? null,
      folio_fibe: a.folio_fibe ?? null,
      observaciones_fibe: a.observaciones_fibe ?? null,
      fibe_registrada_en: a.fibe_registrada_en
        ? a.fibe_registrada_en instanceof Date
          ? a.fibe_registrada_en
          : new Date(a.fibe_registrada_en)
        : null,
      asistente_social_id: a.asistente_social_id ?? null,
      creado_en: a.creado_en instanceof Date ? a.creado_en : new Date(a.creado_en),
    })),
    operativosPrevencion: prevencionRaw.length,
    operativosRecuperacion: recuperacionRaw.length,
    detalleOperativosPrevencion: prevencionRaw.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      sector: p.sector ?? null,
      estado: p.estado,
    })),
    detalleOperativosRecuperacion: recuperacionRaw.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      sector: r.sector ?? null,
      estado: r.estado,
    })),
    misiones: misionesRaw.map((m) => {
      const agg = agregadoPorMision.get(m.id);
      return {
        id: m.id,
        tipo_mision: m.tipo_mision,
        estado: m.estado,
        cuadrilla_id: m.cuadrilla_id ?? null,
        cuadrilla_nombre: m.cuadrilla_nombre ?? null,
        cuadrilla_delegacion_nombre: m.cuadrilla_delegacion_nombre ?? null,
        patrulla_id: m.patrulla_id ?? null,
        horas_hombre: agg?.horasHombre ?? 0,
        materiales_consumidos: agg?.materiales ?? [],
      };
    }),
    recursosCuadrillas,
    recursosRecuperacion: recRecuperacionRaw.map((r) => ({
      recurso_id: r.recurso_id,
      nombre: r.nombre,
      delegacion_nombre: r.delegacion_nombre ?? null,
      estado: r.estado,
      cantidad: Number(r.cantidad ?? 0),
      cantidad_consumida: Number(r.cantidad_consumida ?? 0),
    })),
    recursosPrevencion: recPrevencionRaw.map((r) => ({
      recurso_id: r.recurso_id,
      nombre: r.nombre,
      delegacion_nombre: r.delegacion_nombre ?? null,
      estado: r.estado,
      cantidad: Number(r.cantidad ?? 0),
    })),
    catalogoRecursos: catalogoRecursosRaw.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      delegacion_nombre: r.delegacion_nombre ?? null,
      estado: r.estado,
    })),
  };
}

export interface RegistrarAuditoriaInput {
  formato: FormatoExportacionReporte;
  usuarioId: string;
  fechaDesde: string | null;
  fechaHasta: string | null;
  delegacionId: string | null;
  eventoAtpId: string;
  numeroInforme: string;
  anioInforme: number;
  correlativoAnual: number | null;
  payloadInforme: Record<string, unknown>;
  filtrosAplicados: Record<string, unknown>;
  resumenMetricas: ResumenMetricasAuditoriaAlfa37g;
  nombreArchivo: string;
}

export async function registrarAuditoriaExportacionRepo(
  input: RegistrarAuditoriaInput
): Promise<{ id: string; creado_en: Date }> {
  const fila = await db
    .insertInto("auditoria_exportacion_reporte")
    .values({
      tipo_reporte: "SENAPRED_ALFA_37G",
      formato: input.formato,
      usuario_id: input.usuarioId,
      fecha_desde: input.fechaDesde,
      fecha_hasta: input.fechaHasta,
      delegacion_id: input.delegacionId,
      evento_atp_id: input.eventoAtpId,
      numero_informe: input.numeroInforme,
      anio_informe: input.anioInforme,
      correlativo_anual: input.correlativoAnual,
      payload_informe: JSON.stringify(input.payloadInforme),
      filtros_aplicados: JSON.stringify(input.filtrosAplicados),
      resumen_metricas: JSON.stringify(input.resumenMetricas),
      nombre_archivo: input.nombreArchivo,
    })
    .returning(["id", "creado_en"])
    .executeTakeFirstOrThrow();

  return {
    id: fila.id,
    creado_en:
      fila.creado_en instanceof Date ? fila.creado_en : new Date(fila.creado_en),
  };
}
