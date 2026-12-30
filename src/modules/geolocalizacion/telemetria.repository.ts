import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
import { UnauthorizedError, ForbiddenError } from "@/modules/seguridad/errors";
import {
  PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE,
  PERMISO_TERRENO_TELEMETRIA_TRANSMITIR,
  esRolAdministrador,
} from "@/modules/seguridad/permisos.constants";
import { seguridadRepository } from "@/modules/seguridad/repository";
import type { TipoUnidadTelemetria } from "./telemetria.schema";

export type CodigoRechazoTelemetria =
  | "USUARIO_INACTIVO"
  | "UNIDAD_NO_ENCONTRADA"
  | "SIN_PERTENENCIA_UNIDAD"
  | "UNIDAD_DISPONIBLE"
  | "MISION_NO_EN_CURSO";

export type ResultadoHabilitacionTelemetria =
  | {
      habilitada: true;
      misionActivaId: string;
      unidadNombre: string;
    }
  | {
      habilitada: false;
      codigo: CodigoRechazoTelemetria;
      mensaje: string;
    };

export type ResultadoPertenenciaUnidad =
  | {
      autorizada: true;
      unidadNombre: string;
    }
  | {
      autorizada: false;
      codigo: "USUARIO_INACTIVO" | "UNIDAD_NO_ENCONTRADA" | "SIN_PERTENENCIA_UNIDAD";
      mensaje: string;
    };

async function obtenerUsuarioActivoYRol(usuarioId: string) {
  return db
    .selectFrom("usuario")
    .innerJoin("rol", "rol.id", "usuario.rol_id")
    .select(["usuario.id", "usuario.activo", "rol.codigo as rol_codigo", "rol.nombre as rol_nombre"])
    .where("usuario.id", "=", usuarioId)
    .executeTakeFirst();
}

function esUsuarioAdmin(rolCodigo?: string | null, rolNombre?: string | null): boolean {
  return esRolAdministrador(rolCodigo, rolNombre);
}

/**
 * Verifica que el usuario autenticado esté activo y pertenezca a la unidad indicada (o sea ADMIN).
 */
export async function verificarPertenenciaUnidadRepo(params: {
  usuarioId: string;
  unidadId: string;
  tipoUnidad: TipoUnidadTelemetria;
}): Promise<ResultadoPertenenciaUnidad> {
  const usuario = await obtenerUsuarioActivoYRol(params.usuarioId);
  if (!usuario || !usuario.activo) {
    return {
      autorizada: false,
      codigo: "USUARIO_INACTIVO",
      mensaje: "El usuario autenticado no existe o se encuentra inactivo en el sistema.",
    };
  }

  const esAdmin = esUsuarioAdmin(usuario.rol_codigo, usuario.rol_nombre);

  if (params.tipoUnidad === "PATRULLA") {
    const patrulla = await db
      .selectFrom("patrulla_verificadora")
      .select(["id", "nombre", "usuario_lider_id"])
      .where("id", "=", params.unidadId)
      .where("activo", "=", true)
      .where("eliminado_en", "is", null)
      .executeTakeFirst();

    if (!patrulla) {
      return {
        autorizada: false,
        codigo: "UNIDAD_NO_ENCONTRADA",
        mensaje: `La patrulla verificadora '${params.unidadId}' no existe o está desactivada.`,
      };
    }

    if (!esAdmin && patrulla.usuario_lider_id !== params.usuarioId) {
      const integrante = await db
        .selectFrom("patrulla_personal")
        .innerJoin("personal", "personal.id", "patrulla_personal.personal_id")
        .select("patrulla_personal.id")
        .where("patrulla_personal.patrulla_id", "=", params.unidadId)
        .where("personal.usuario_id", "=", params.usuarioId)
        .executeTakeFirst();

      if (!integrante) {
        return {
          autorizada: false,
          codigo: "SIN_PERTENENCIA_UNIDAD",
          mensaje: "El usuario autenticado no pertenece a la patrulla verificadora indicada.",
        };
      }
    }

    return { autorizada: true, unidadNombre: patrulla.nombre };
  }

  if (params.tipoUnidad === "ASISTENTE_SOCIAL") {
    const asistente = await db
      .selectFrom("personal")
      .innerJoin("usuario", "usuario.id", "personal.usuario_id")
      .innerJoin("rol", "rol.id", "usuario.rol_id")
      .select([
        "personal.id as personal_id",
        "personal.disponible_terreno",
        "usuario.id as usuario_id",
        "usuario.nombre as usuario_nombre",
        "rol.id as rol_id",
        "rol.codigo as rol_codigo",
        "rol.nombre as rol_nombre",
      ])
      .where((eb) =>
        eb.or([
          eb("personal.id", "=", params.unidadId),
          eb("personal.usuario_id", "=", params.unidadId),
        ])
      )
      .executeTakeFirst();

    if (!asistente) {
      return {
        autorizada: false,
        codigo: "UNIDAD_NO_ENCONTRADA",
        mensaje: `El perfil de asistente social '${params.unidadId}' no existe en personal.`,
      };
    }

    if (!esAdmin && asistente.usuario_id !== params.usuarioId) {
      return {
        autorizada: false,
        codigo: "SIN_PERTENENCIA_UNIDAD",
        mensaje: "El usuario autenticado no corresponde al perfil de asistente social indicado.",
      };
    }

    if (!esAdmin) {
      const permisosAsistente = await seguridadRepository.obtenerPermisosEfectivosDeUsuario(
        asistente.usuario_id,
        asistente.rol_id,
        false
      );
      if (!permisosAsistente.includes(PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE)) {
        return {
          autorizada: false,
          codigo: "SIN_PERTENENCIA_UNIDAD",
          mensaje: "El usuario autenticado no posee el permiso 'asistencia_social:asignable'.",
        };
      }
    }

    return { autorizada: true, unidadNombre: asistente.usuario_nombre };
  }

  const cuadrilla = await db
    .selectFrom("cuadrilla")
    .select(["id", "nombre", "usuario_delegado_id"])
    .where("id", "=", params.unidadId)
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (!cuadrilla) {
    return {
      autorizada: false,
      codigo: "UNIDAD_NO_ENCONTRADA",
      mensaje: `La cuadrilla operativa '${params.unidadId}' no existe o está desactivada.`,
    };
  }

  if (!esAdmin && cuadrilla.usuario_delegado_id !== params.usuarioId) {
    const integrante = await db
      .selectFrom("cuadrilla_personal")
      .innerJoin("personal", "personal.id", "cuadrilla_personal.personal_id")
      .select("cuadrilla_personal.id")
      .where("cuadrilla_personal.cuadrilla_id", "=", params.unidadId)
      .where("personal.usuario_id", "=", params.usuarioId)
      .where("cuadrilla_personal.activo", "=", true)
      .executeTakeFirst();

    if (!integrante) {
      return {
        autorizada: false,
        codigo: "SIN_PERTENENCIA_UNIDAD",
        mensaje: "El usuario autenticado no pertenece a la cuadrilla operativa indicada.",
      };
    }
  }

  return { autorizada: true, unidadNombre: cuadrilla.nombre };
}

/**
 * Valida las reglas de negocio ICS (CA-1 y CA-4) antes de aceptar y retransmitir telemetría GPS:
 * 1. El usuario emisor existe y está activo en PostgreSQL.
 * 2. La unidad (patrulla o cuadrilla) existe, está activa y el usuario pertenece a ella (o es ADMIN).
 * 3. La unidad no está en estado DISPONIBLE y posee una misión activa en estado EN_CURSO.
 */
export async function verificarHabilitacionTelemetriaUnidadRepo(params: {
  usuarioId: string;
  unidadId: string;
  tipoUnidad: TipoUnidadTelemetria;
}): Promise<ResultadoHabilitacionTelemetria> {
  const pertenencia = await verificarPertenenciaUnidadRepo(params);
  if (!pertenencia.autorizada) {
    return {
      habilitada: false,
      codigo: pertenencia.codigo,
      mensaje: pertenencia.mensaje,
    };
  }

  if (params.tipoUnidad === "PATRULLA") {
    const patrulla = await db
      .selectFrom("patrulla_verificadora")
      .select(["id", "nombre", "estado"])
      .where("id", "=", params.unidadId)
      .executeTakeFirst();

    if (!patrulla || patrulla.estado === "DISPONIBLE") {
      return {
        habilitada: false,
        codigo: "UNIDAD_DISPONIBLE",
        mensaje:
          "La patrulla verificadora se encuentra en estado DISPONIBLE; la transmisión de telemetría debe pausarse.",
      };
    }

    const misionEnCurso = await db
      .selectFrom("mision")
      .select(["id"])
      .where("patrulla_id", "=", params.unidadId)
      .where("estado", "=", "EN_CURSO")
      .executeTakeFirst();

    if (!misionEnCurso) {
      return {
        habilitada: false,
        codigo: "MISION_NO_EN_CURSO",
        mensaje:
          "La patrulla verificadora no posee una misión en estado EN_CURSO para transmitir telemetría.",
      };
    }

    return {
      habilitada: true,
      misionActivaId: misionEnCurso.id,
      unidadNombre: patrulla.nombre,
    };
  }

  if (params.tipoUnidad === "ASISTENTE_SOCIAL") {
    const personal = await db
      .selectFrom("personal")
      .innerJoin("usuario", "usuario.id", "personal.usuario_id")
      .select(["personal.id", "personal.disponible_terreno", "usuario.nombre", "usuario.estado_operativo"])
      .where((eb) =>
        eb.or([
          eb("personal.id", "=", params.unidadId),
          eb("personal.usuario_id", "=", params.unidadId),
        ])
      )
      .executeTakeFirst();

    if (!personal || !personal.disponible_terreno || personal.estado_operativo === "inactivo") {
      return {
        habilitada: false,
        codigo: "UNIDAD_DISPONIBLE",
        mensaje: "El asistente social no se encuentra habilitado para transmisión de ubicación en terreno.",
      };
    }

    return {
      habilitada: true,
      misionActivaId: personal.id,
      unidadNombre: personal.nombre,
    };
  }

  const cuadrilla = await db
    .selectFrom("cuadrilla")
    .select(["id", "nombre", "estado"])
    .where("id", "=", params.unidadId)
    .executeTakeFirst();

  if (!cuadrilla || cuadrilla.estado === "DISPONIBLE") {
    return {
      habilitada: false,
      codigo: "UNIDAD_DISPONIBLE",
      mensaje:
        "La cuadrilla operativa se encuentra en estado DISPONIBLE; la transmisión de telemetría debe pausarse.",
    };
  }

  const misionEnCurso = await db
    .selectFrom("mision")
    .select(["id"])
    .where("cuadrilla_id", "=", params.unidadId)
    .where("estado", "=", "EN_CURSO")
    .executeTakeFirst();

  if (!misionEnCurso) {
    return {
      habilitada: false,
      codigo: "MISION_NO_EN_CURSO",
      mensaje:
        "La cuadrilla operativa no posee una misión en estado EN_CURSO para transmitir telemetría.",
    };
  }

  return {
    habilitada: true,
    misionActivaId: misionEnCurso.id,
    unidadNombre: cuadrilla.nombre,
  };
}

/**
 * Sincroniza la última ubicación GPS conocida en `personal.ultima_ubicacion` (EPSG:4326)
 * respetando monotonicidad temporal.
 */
export async function sincronizarUbicacionPersonalRepo(params: {
  usuarioId: string;
  lat: number;
  lng: number;
  timestamp: string;
}): Promise<void> {
  const fechaActualizacion = new Date(params.timestamp);
  await sql`
    UPDATE personal
    SET
      ultima_ubicacion = ST_SetSRID(ST_MakePoint(${params.lng}, ${params.lat}), 4326),
      ultima_actualizacion_ubicacion = ${fechaActualizacion}
    WHERE usuario_id = ${params.usuarioId}::uuid
      AND (
        ultima_actualizacion_ubicacion IS NULL
        OR ultima_actualizacion_ubicacion <= ${fechaActualizacion}
      )
  `.execute(db);
}

export interface PersonalUbicacionActualizadaDTO {
  personalId: string;
  usuarioId: string;
  nombre: string;
  rolCodigo: string | null;
  esAsistenteSocialAsignable?: boolean;
  lat: number;
  lng: number;
  ultimaActualizacionUbicacion: string;
}

export type ResultadoActualizacionUbicacionPersonal =
  | { ok: true; data: PersonalUbicacionActualizadaDTO }
  | { ok: false; motivo: "NO_PERSONAL" }
  | { ok: false; motivo: "TIMESTAMP_OBSOLETO"; ultimaActualizacionUbicacion: string };

/**
 * Actualiza directamente `personal.ultima_ubicacion` desde endpoint REST (ej. Asistentes Sociales),
 * validando usuario activo (401), permiso efectivo `terreno:telemetria:transmitir` + `disponible_terreno` (403)
 * y monotonicidad temporal contra `ultima_actualizacion_ubicacion`.
 */
export async function actualizarUbicacionPersonalDirectaRepo(params: {
  usuarioId: string;
  lat: number;
  lng: number;
  timestamp: string;
}): Promise<ResultadoActualizacionUbicacionPersonal> {
  const usuario = await db
    .selectFrom("usuario")
    .leftJoin("rol", "rol.id", "usuario.rol_id")
    .select([
      "usuario.id",
      "usuario.activo",
      "usuario.nombre",
      "rol.id as rol_id",
      "rol.codigo as rol_codigo",
      "rol.nombre as rol_nombre",
    ])
    .where("usuario.id", "=", params.usuarioId)
    .executeTakeFirst();

  if (!usuario || !usuario.activo) {
    throw new UnauthorizedError(
      "El usuario autenticado no existe o se encuentra inactivo en el sistema."
    );
  }

  const personal = await db
    .selectFrom("personal")
    .select(["id", "disponible_terreno", "ultima_actualizacion_ubicacion"])
    .where("usuario_id", "=", params.usuarioId)
    .executeTakeFirst();

  if (!personal) {
    return { ok: false, motivo: "NO_PERSONAL" };
  }

  const esAdmin = esRolAdministrador(usuario.rol_codigo, usuario.rol_nombre);
  const permisos = usuario.rol_id
    ? await seguridadRepository.obtenerPermisosEfectivosDeUsuario(
        usuario.id,
        usuario.rol_id,
        esAdmin
      )
    : [];
  const puedeTransmitir =
    esAdmin || permisos.includes(PERMISO_TERRENO_TELEMETRIA_TRANSMITIR);

  if (!puedeTransmitir || !personal.disponible_terreno) {
    throw new ForbiddenError(
      "El usuario no posee permiso 'terreno:telemetria:transmitir' ni habilitación en terreno para actualizar ubicación."
    );
  }

  const fechaActualizacion = new Date(params.timestamp);

  const actualizado = await db
    .updateTable("personal")
    .set({
      ultima_ubicacion: sql`ST_SetSRID(ST_MakePoint(${params.lng}, ${params.lat}), 4326)` as unknown as string,
      ultima_actualizacion_ubicacion: fechaActualizacion,
    })
    .where("usuario_id", "=", params.usuarioId)
    .where((eb) =>
      eb.or([
        eb("ultima_actualizacion_ubicacion", "is", null),
        eb("ultima_actualizacion_ubicacion", "<=", fechaActualizacion),
      ])
    )
    .returning(["id", "usuario_id", "ultima_actualizacion_ubicacion"])
    .executeTakeFirst();

  if (!actualizado) {
    return {
      ok: false,
      motivo: "TIMESTAMP_OBSOLETO",
      ultimaActualizacionUbicacion:
        personal.ultima_actualizacion_ubicacion?.toISOString() ?? fechaActualizacion.toISOString(),
    };
  }

  return {
    ok: true,
    data: {
      personalId: actualizado.id,
      usuarioId: actualizado.usuario_id,
      nombre: usuario.nombre ?? "Personal en terreno",
      rolCodigo: usuario.rol_codigo ?? null,
      esAsistenteSocialAsignable: permisos.includes(PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE),
      lat: params.lat,
      lng: params.lng,
      ultimaActualizacionUbicacion: (
        actualizado.ultima_actualizacion_ubicacion ?? fechaActualizacion
      ).toISOString(),
    },
  };
}

/**
 * Persiste la última posición GPS conocida de una patrulla o cuadrilla en PostgreSQL
 * respetando monotonicidad temporal (no sobrescribe lecturas más recientes).
 */
export async function persistirUltimaPosicionUnidadRepo(
  params: {
    tipoUnidad: TipoUnidadTelemetria;
    unidadId: string;
    lat: number;
    lng: number;
    timestamp: string;
  },
  executor: Kysely<unknown> = db as unknown as Kysely<unknown>
): Promise<void> {
  if (params.tipoUnidad === "ASISTENTE_SOCIAL") {
    return;
  }
  const tabla =
    params.tipoUnidad === "PATRULLA" ? "patrulla_verificadora" : "cuadrilla";
  const fecha = new Date(params.timestamp);

  await sql`
    UPDATE ${sql.table(tabla)}
    SET
      latitud = ${params.lat},
      longitud = ${params.lng},
      ubicacion = ST_SetSRID(ST_MakePoint(${params.lng}, ${params.lat}), 4326),
      ultima_actualizacion_ubicacion = ${fecha},
      actualizado_en = CURRENT_TIMESTAMP
    WHERE id = ${params.unidadId}::uuid
      AND eliminado_en IS NULL
      AND (
        ultima_actualizacion_ubicacion IS NULL
        OR ultima_actualizacion_ubicacion <= ${fecha}
      )
  `.execute(executor);
}

export interface FilaUnidadEnTerrenoMapa {
  unidad_id: string;
  tipo_unidad: TipoUnidadTelemetria;
  codigo: string | null;
  nombre: string;
  estado: string;
  latitud: number | string | null;
  longitud: number | string | null;
  ultima_actualizacion_ubicacion: Date | string | null;
  actualizado_en: Date | string;
  cuadrante_id: string | null;
  cuadrante_codigo: string | null;
  cuadrante_nombre: string | null;
  mision_id: string | null;
  mision_codigo: string | null;
  mision_tipo: string | null;
  mision_estado: string | null;
}

const ESTADOS_NO_EN_TERRENO = ["DISPONIBLE", "NO_DISPONIBLE"] as const;

async function consultarUnidadesTabla(params: {
  executor: Kysely<Database>;
  tipoUnidad: TipoUnidadTelemetria;
  unidadId?: string;
  cuadranteId?: string;
}): Promise<FilaUnidadEnTerrenoMapa[]> {
  const { executor, tipoUnidad, unidadId, cuadranteId } = params;
  const esPatrulla = tipoUnidad === "PATRULLA";
  const tabla = sql.table(esPatrulla ? "patrulla_verificadora" : "cuadrilla");
  const fkMision = sql.ref(esPatrulla ? "m.patrulla_id" : "m.cuadrilla_id");
  const codigoCol = esPatrulla ? sql`u.codigo` : sql`NULL::text`;
  const actualizadoCol = esPatrulla
    ? sql`u.actualizado_en`
    : sql`COALESCE(u.actualizado_en, u.creado_en)`;

  const condiciones = [
    sql`u.activo = true`,
    sql`u.eliminado_en IS NULL`,
    sql`u.estado NOT IN (${sql.join(ESTADOS_NO_EN_TERRENO.map((e) => sql`${e}`))})`,
  ];
  if (unidadId) condiciones.push(sql`u.id = ${unidadId}::uuid`);
  if (cuadranteId) condiciones.push(sql`u.cuadrante_id = ${cuadranteId}::uuid`);

  const resultado = await sql<FilaUnidadEnTerrenoMapa>`
    SELECT
      u.id AS unidad_id,
      ${tipoUnidad}::text AS tipo_unidad,
      ${codigoCol} AS codigo,
      u.nombre,
      u.estado,
      u.latitud,
      u.longitud,
      u.ultima_actualizacion_ubicacion,
      ${actualizadoCol} AS actualizado_en,
      d.id AS cuadrante_id,
      d.codigo AS cuadrante_codigo,
      d.nombre AS cuadrante_nombre,
      mision_activa.mision_id,
      mision_activa.mision_codigo,
      mision_activa.mision_tipo,
      mision_activa.mision_estado
    FROM ${tabla} u
    LEFT JOIN cuadrante d ON d.id = u.cuadrante_id
    LEFT JOIN LATERAL (
      SELECT
        m.id AS mision_id,
        m.codigo AS mision_codigo,
        m.tipo_mision AS mision_tipo,
        m.estado AS mision_estado
      FROM mision m
      WHERE ${fkMision} = u.id
        AND m.estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')
      ORDER BY
        CASE m.estado WHEN 'EN_CURSO' THEN 1 WHEN 'DESPACHADA' THEN 2 ELSE 3 END,
        m.creado_en DESC
      LIMIT 1
    ) mision_activa ON true
    WHERE ${sql.join(condiciones, sql` AND `)}
  `.execute(executor);

  return resultado.rows;
}

/**
 * Lista las patrullas y cuadrillas activas desplegadas en terreno (excluyendo
 * DISPONIBLE y NO_DISPONIBLE), incluyendo su última posición persistida,
 * cuadrante y misión activa en curso/despachada.
 */
export async function listarUnidadesEnTerrenoMapaRepo(
  filtros: {
    tipoUnidad?: TipoUnidadTelemetria;
    unidadId?: string;
    cuadranteId?: string;
  },
  executor: Kysely<Database> = db
): Promise<FilaUnidadEnTerrenoMapa[]> {
  const tipos: TipoUnidadTelemetria[] = filtros.tipoUnidad
    ? filtros.tipoUnidad === "ASISTENTE_SOCIAL"
      ? []
      : [filtros.tipoUnidad]
    : ["PATRULLA", "CUADRILLA"];

  const grupos = await Promise.all(
    tipos.map((tipoUnidad) =>
      consultarUnidadesTabla({
        executor,
        tipoUnidad,
        unidadId: filtros.unidadId,
        cuadranteId: filtros.cuadranteId,
      })
    )
  );

  return grupos.flat();
}

