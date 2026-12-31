import { db } from "@/lib/db";
import { sql } from "kysely";
import { PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE } from "@/modules/seguridad/permisos.constants";
import type { ListarPersonalQuery } from "./personal-listado.schema";

/**
 * Verifica en base de datos si un rol (identificado por UUID o código)
 * posee un permiso RBAC específico.
 */
export async function rolTienePermisoRepo(params: {
  rolId?: string;
  rolCodigo?: string;
  permisoCodigo: string;
}): Promise<boolean> {
  const rolId = params.rolId?.trim();
  const rolCodigo = params.rolCodigo?.trim().toUpperCase();
  if (!rolId && !rolCodigo) return false;

  let query = db
    .selectFrom("rol")
    .innerJoin("rol_permiso", "rol_permiso.rol_id", "rol.id")
    .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
    .select("rol.id")
    .where("permiso.codigo", "=", params.permisoCodigo);

  if (rolId) {
    query = query.where("rol.id", "=", rolId);
  }
  if (rolCodigo) {
    query = query.where("rol.codigo", "=", rolCodigo);
  }

  const row = await query.limit(1).executeTakeFirst();
  return Boolean(row);
}

/**
 * Repositorio del listado de personal (H11).
 *
 * La disponibilidad (estado operativo) reside en `usuario.estado_operativo`, por lo que
 * el filtro se aplica sobre la tabla canónica `usuario`. `personal` se une para exponer
 * la ficha opcional de terreno (cargo, especialidad, disponible_terreno).
 */
export async function listarPersonalPaginadoRepo(filtros: ListarPersonalQuery) {
  const cuadranteId = filtros.cuadranteId ?? filtros.cuadrante_id;
  const rolId = filtros.rolId ?? filtros.rol_id;
  const estadoOperativo = filtros.estadoOperativo ?? filtros.estado_operativo;
  const soloPersonal = filtros.soloPersonal ?? filtros.solo_personal;
  const sinAsignacionCuadrilla =
    filtros.sinAsignacionCuadrilla ?? filtros.sin_asignacion_cuadrilla;
  const excluirCuadrillaId = filtros.excluirCuadrillaId ?? filtros.excluir_cuadrilla_id;
  const busqueda = (filtros.busqueda ?? filtros.q)?.trim();
  const ordenarPor = filtros.ordenar_por ?? filtros.ordenarPor ?? "apellidos";
  const orden = filtros.orden ?? "asc";
  const page = filtros.page || filtros.pagina || 1;
  const limit = filtros.limit || filtros.limite || 20;
  const offset = (page - 1) * limit;

  let query = db
    .selectFrom("usuario")
    .leftJoin("rol", "rol.id", "usuario.rol_id")
    .leftJoin("cuadrante", "cuadrante.id", "usuario.cuadrante_id")
    .leftJoin("personal", "personal.usuario_id", "usuario.id");

  const estado = filtros.estado?.toLowerCase();
  const incluirInactivos =
    filtros.incluirInactivos ??
    filtros.incluir_inactivos ??
    (estado === "todos" || estado === "inactivo");

  if (estado === "inactivo") {
    query = query.where("usuario.activo", "=", false);
  } else if (!incluirInactivos) {
    query = query.where("usuario.activo", "=", true);
  }

  // `soloPersonal` conserva su semántica original: usuarios que poseen ficha de terreno
  if (soloPersonal) {
    query = query.where("personal.id", "is not", null);
  }

  // Exclusión de funcionarios ya asignados a una cuadrilla operativa activa.
  // Un funcionario no puede liderar ni integrar dos cuadrillas a la vez (regla ICS).
  if (sinAsignacionCuadrilla) {
    const excluirDelegado = excluirCuadrillaId
      ? sql`AND c_delegado.id <> ${excluirCuadrillaId}`
      : sql``;
    const excluirIntegrante = excluirCuadrillaId
      ? sql`AND c_integrante.id <> ${excluirCuadrillaId}`
      : sql``;

    query = query.where(sql<boolean>`
      NOT EXISTS (
        SELECT 1
        FROM cuadrilla c_delegado
        WHERE c_delegado.usuario_delegado_id = usuario.id
          AND c_delegado.activo = TRUE
          AND c_delegado.eliminado_en IS NULL
          ${excluirDelegado}
      )
      AND NOT EXISTS (
        SELECT 1
        FROM cuadrilla_personal cp
        JOIN cuadrilla c_integrante ON c_integrante.id = cp.cuadrilla_id
        JOIN personal p_integrante ON p_integrante.id = cp.personal_id
        WHERE p_integrante.usuario_id = usuario.id
          AND cp.activo = TRUE
          AND cp.desvinculado_en IS NULL
          AND c_integrante.activo = TRUE
          AND c_integrante.eliminado_en IS NULL
          ${excluirIntegrante}
      )
    `);
  }

  if (cuadranteId) {
    query = query.where("usuario.cuadrante_id", "=", cuadranteId);
  }

  if (rolId) {
    query = query.where("usuario.rol_id", "=", rolId);
  }

  const rolCodigo = (filtros.rolCodigo ?? filtros.rol_codigo)?.trim();
  if (rolCodigo && rolCodigo !== "") {
    query = query.where("rol.codigo", "=", rolCodigo.toUpperCase());
  }

  const permisosFiltro = (filtros.permiso ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p !== "");

  if (permisosFiltro.length > 0) {
    query = query.where(sql<boolean>`
      EXISTS (
        SELECT 1
        FROM rol_permiso rp_filtro
        INNER JOIN permiso perm_filtro ON perm_filtro.id = rp_filtro.permiso_id
        WHERE rp_filtro.rol_id = usuario.rol_id
          AND perm_filtro.codigo IN (${sql.join(permisosFiltro.map((p) => sql`${p}`))})
      )
    `);
  }

  if (estadoOperativo) {
    query = query.where("usuario.estado_operativo", "=", estadoOperativo);
  }

  // H31: un profesional elegible para asistencia social (`asistencia_social:asignable`)
  // con un caso activo no debe ofrecerse como disponible aunque su estado operativo haya quedado rezagado.
  const filtraAsistenciaSocial =
    permisosFiltro.includes(PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE) ||
    Boolean(rolId) ||
    Boolean(rolCodigo && rolCodigo !== "");

  if (filtraAsistenciaSocial && estadoOperativo === "disponible") {
    query = query.where(sql<boolean>`
      NOT (
        EXISTS (
          SELECT 1
          FROM rol_permiso rp_as
          INNER JOIN permiso perm_as ON perm_as.id = rp_as.permiso_id
          WHERE rp_as.rol_id = usuario.rol_id
            AND perm_as.codigo = ${PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE}
        )
        AND EXISTS (
          SELECT 1
          FROM evento_asistencia_social eas
          WHERE eas.asistente_social_id = usuario.id
            AND eas.estado IN ('ASIGNADO', 'EN_EVALUACION_FIBE')
            AND eas.eliminado_en IS NULL
        )
      )
    `);
  }

  if (filtros.cargo && filtros.cargo.trim() !== "") {
    query = query.where("personal.cargo", "ilike", `%${filtros.cargo.trim()}%`);
  }

  if (filtros.especialidad && filtros.especialidad.trim() !== "") {
    query = query.where("personal.especialidad", "ilike", `%${filtros.especialidad.trim()}%`);
  }

  if (busqueda && busqueda !== "") {
    const term = `%${busqueda}%`;
    const busquedaSinPuntos = busqueda.replace(/\./g, "").trim();
    const termSinPuntos = `%${busquedaSinPuntos}%`;
    query = query.where((eb) =>
      eb.or([
        eb("usuario.rut", "ilike", term),
        eb(sql<string>`REPLACE(UPPER(usuario.rut), '.', '')`, "ilike", termSinPuntos.toUpperCase()),
        eb("usuario.nombres", "ilike", term),
        eb("usuario.apellidos", "ilike", term),
        eb("usuario.email", "ilike", term),
      ])
    );
  }

  // Conteo total para metadatos de paginación
  const countResult = await query
    .select(sql<number>`count(usuario.id)::int`.as("total"))
    .executeTakeFirst();
  const total = Number(countResult?.total ?? 0);

  // Ordenamiento
  if (ordenarPor === "rut") {
    query = query.orderBy("usuario.rut", orden);
  } else if (ordenarPor === "nombres") {
    query = query.orderBy("usuario.nombres", orden).orderBy("usuario.apellidos", orden);
  } else if (ordenarPor === "estadoOperativo") {
    query = query.orderBy("usuario.estado_operativo", orden).orderBy("usuario.apellidos", "asc");
  } else {
    query = query.orderBy("usuario.apellidos", orden).orderBy("usuario.nombres", orden);
  }

  // Filas paginadas
  const filas = await query
    .select([
      "usuario.id as usuario_id",
      "usuario.rut",
      "usuario.nombres",
      "usuario.apellidos",
      "usuario.email",
      "usuario.telefono",
      "usuario.activo as usuario_activo",
      "usuario.estado_operativo",
      "usuario.fecha_ingreso",
      "usuario.fecha_salida",
      "rol.id as rol_id",
      "rol.codigo as rol_codigo",
      "rol.nombre as rol_nombre",
      "cuadrante.id as cuadrante_id",
      "cuadrante.codigo as cuadrante_codigo",
      "cuadrante.nombre as cuadrante_nombre",
      "personal.id as personal_id",
      "personal.especialidad",
      "personal.cargo",
      "personal.disponible_terreno",
      "personal.observaciones",
      "personal.updated_at as personal_updated_at",
      sql<number>`COALESCE((
        SELECT count(*)::int
        FROM evento_asistencia_social
        WHERE evento_asistencia_social.asistente_social_id = usuario.id
          AND evento_asistencia_social.estado IN ('ASIGNADO', 'EN_EVALUACION_FIBE')
          AND evento_asistencia_social.eliminado_en IS NULL
      ), 0)`.as("casos_fibe_asignados"),
    ])
    .limit(limit)
    .offset(offset)
    .execute();

  return { filas, total };
}

export type FilaPersonalPaginada = Awaited<
  ReturnType<typeof listarPersonalPaginadoRepo>
>["filas"][number];
