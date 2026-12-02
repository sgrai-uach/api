import { sql, type Kysely } from "kysely";
import { db, type Database } from "@/lib/db";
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
  return rolCodigo === "ADMIN" || rolNombre === "Administrador";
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
  delegacion_id: string | null;
  delegacion_codigo: string | null;
  delegacion_nombre: string | null;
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
  delegacionId?: string;
}): Promise<FilaUnidadEnTerrenoMapa[]> {
  const { executor, tipoUnidad, unidadId, delegacionId } = params;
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
  if (delegacionId) condiciones.push(sql`u.delegacion_id = ${delegacionId}::uuid`);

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
      d.id AS delegacion_id,
      d.codigo AS delegacion_codigo,
      d.nombre AS delegacion_nombre,
      mision_activa.mision_id,
      mision_activa.mision_codigo,
      mision_activa.mision_tipo,
      mision_activa.mision_estado
    FROM ${tabla} u
    LEFT JOIN delegacion d ON d.id = u.delegacion_id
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
 * delegación y misión activa en curso/despachada.
 */
export async function listarUnidadesEnTerrenoMapaRepo(
  filtros: {
    tipoUnidad?: TipoUnidadTelemetria;
    unidadId?: string;
    delegacionId?: string;
  },
  executor: Kysely<Database> = db
): Promise<FilaUnidadEnTerrenoMapa[]> {
  const tipos: TipoUnidadTelemetria[] = filtros.tipoUnidad
    ? [filtros.tipoUnidad]
    : ["PATRULLA", "CUADRILLA"];

  const grupos = await Promise.all(
    tipos.map((tipoUnidad) =>
      consultarUnidadesTabla({
        executor,
        tipoUnidad,
        unidadId: filtros.unidadId,
        delegacionId: filtros.delegacionId,
      })
    )
  );

  return grupos.flat();
}

