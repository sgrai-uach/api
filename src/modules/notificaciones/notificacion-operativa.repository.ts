import { sql, type Kysely, type Transaction } from "kysely";
import { db, type Database } from "@/lib/db";
import type { NotificacionOperativaItem } from "./notificacion-operativa.schema";

type DbExecutor = Kysely<Database> | Transaction<Database>;

export interface CrearNotificacionParams {
  cuadranteId?: string | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  entidadTipo?: string | null;
  entidadId?: string | null;
  metadatos?: Record<string, unknown>;
}

export interface NotificacionPersistida {
  id: string;
  usuario_destino_id: string;
  cuadrante_id: string | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  entidad_tipo: string | null;
  entidad_id: string | null;
  metadatos: Record<string, unknown> | string;
  leida: boolean;
  leida_en: Date | string | null;
  creado_en: Date | string;
}

export function mapearNotificacionOperativa(
  row: NotificacionPersistida
): NotificacionOperativaItem {
  let metadatos: Record<string, unknown> = {};
  if (typeof row.metadatos === "string") {
    try {
      metadatos = JSON.parse(row.metadatos);
    } catch {
      metadatos = {};
    }
  } else if (row.metadatos && typeof row.metadatos === "object") {
    metadatos = row.metadatos;
  }

  return {
    id: row.id,
    usuarioDestinoId: row.usuario_destino_id,
    cuadranteId: row.cuadrante_id ?? null,
    tipo: row.tipo,
    titulo: row.titulo,
    mensaje: row.mensaje,
    entidadTipo: row.entidad_tipo ?? null,
    entidadId: row.entidad_id ?? null,
    metadatos,
    leida: Boolean(row.leida),
    leidaEn: row.leida_en
      ? typeof row.leida_en === "string"
        ? new Date(row.leida_en).toISOString()
        : row.leida_en.toISOString()
      : null,
    creadoEn:
      typeof row.creado_en === "string"
        ? new Date(row.creado_en).toISOString()
        : row.creado_en.toISOString(),
  };
}

/**
 * Inserta notificaciones persistentes para todos los usuarios activos asignados
 * a un cuadrante cuyo rol posea el permiso indicado (enrutamiento dinámico sin roles hardcodeados).
 */
export async function crearNotificacionesPorPermisoEnCuadranteTx(
  trx: DbExecutor,
  params: CrearNotificacionParams & {
    cuadranteId: string;
    permisoCodigo: string;
    excluirUsuarioId?: string;
  }
): Promise<NotificacionOperativaItem[]> {
  let queryUsuarios = trx
    .selectFrom("usuario")
    .innerJoin("rol", "rol.id", "usuario.rol_id")
    .innerJoin("rol_permiso", "rol_permiso.rol_id", "rol.id")
    .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
    .select("usuario.id")
    .distinct()
    .where("usuario.activo", "=", true)
    .where("rol.activo", "=", true)
    .where("usuario.cuadrante_id", "=", params.cuadranteId)
    .where("permiso.codigo", "=", params.permisoCodigo);

  if (params.excluirUsuarioId) {
    queryUsuarios = queryUsuarios.where("usuario.id", "!=", params.excluirUsuarioId);
  }

  const destinatarios = await queryUsuarios.execute();
  if (destinatarios.length === 0) return [];

  const rows = await trx
    .insertInto("notificacion_operativa")
    .values(
      destinatarios.map((u) => ({
        usuario_destino_id: u.id,
        cuadrante_id: params.cuadranteId,
        tipo: params.tipo,
        titulo: params.titulo,
        mensaje: params.mensaje,
        entidad_tipo: params.entidadTipo ?? null,
        entidad_id: params.entidadId ?? null,
        metadatos: JSON.stringify(params.metadatos ?? {}),
        leida: false,
        leida_en: null,
      }))
    )
    .returningAll()
    .execute();

  return rows.map((r) => mapearNotificacionOperativa(r as unknown as NotificacionPersistida));
}

/**
 * Inserta notificaciones persistentes para todos los usuarios activos cuyo rol
 * posea el permiso indicado (incluyendo Administradores de oficina).
 * Permite reconfigurar qué roles reciben solicitudes directamente desde Roles y Permisos.
 */
export async function crearNotificacionesPorPermisoGlobalTx(
  trx: DbExecutor,
  params: CrearNotificacionParams & {
    permisoCodigo: string;
    excluirUsuarioId?: string;
  }
): Promise<NotificacionOperativaItem[]> {
  let queryUsuarios = trx
    .selectFrom("usuario")
    .innerJoin("rol", "rol.id", "usuario.rol_id")
    .leftJoin("rol_permiso", "rol_permiso.rol_id", "rol.id")
    .leftJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
    .select("usuario.id")
    .distinct()
    .where("usuario.activo", "=", true)
    .where("rol.activo", "=", true)
    .where((eb) =>
      eb.or([
        eb("permiso.codigo", "=", params.permisoCodigo),
        eb("rol.codigo", "=", "ADMIN"),
        eb("rol.codigo", "=", "ADMINISTRADOR"),
      ])
    );

  if (params.excluirUsuarioId) {
    queryUsuarios = queryUsuarios.where("usuario.id", "!=", params.excluirUsuarioId);
  }

  const destinatarios = await queryUsuarios.execute();
  if (destinatarios.length === 0) return [];

  const rows = await trx
    .insertInto("notificacion_operativa")
    .values(
      destinatarios.map((u) => ({
        usuario_destino_id: u.id,
        cuadrante_id: params.cuadranteId ?? null,
        tipo: params.tipo,
        titulo: params.titulo,
        mensaje: params.mensaje,
        entidad_tipo: params.entidadTipo ?? null,
        entidad_id: params.entidadId ?? null,
        metadatos: JSON.stringify(params.metadatos ?? {}),
        leida: false,
        leida_en: null,
      }))
    )
    .returningAll()
    .execute();

  return rows.map((r) => mapearNotificacionOperativa(r as unknown as NotificacionPersistida));
}

export async function listarNotificacionesUsuarioRepo(
  usuarioId: string,
  opciones: { soloNoLeidas?: boolean; limit: number }
): Promise<{ data: NotificacionOperativaItem[]; totalNoLeidas: number }> {
  let query = db
    .selectFrom("notificacion_operativa")
    .selectAll()
    .where("usuario_destino_id", "=", usuarioId);

  if (opciones.soloNoLeidas) {
    query = query.where("leida", "=", false);
  }

  const [filas, conteoNoLeidas] = await Promise.all([
    query
      .orderBy("creado_en", "desc")
      .limit(opciones.limit)
      .execute(),
    db
      .selectFrom("notificacion_operativa")
      .select((eb) => eb.fn.count<number>("id").as("total"))
      .where("usuario_destino_id", "=", usuarioId)
      .where("leida", "=", false)
      .executeTakeFirst(),
  ]);

  return {
    data: filas.map((f) => mapearNotificacionOperativa(f as unknown as NotificacionPersistida)),
    totalNoLeidas: Number(conteoNoLeidas?.total ?? 0),
  };
}

export async function marcarNotificacionLeidaRepo(
  notificacionId: string,
  usuarioId: string
): Promise<NotificacionOperativaItem | null> {
  const row = await db
    .updateTable("notificacion_operativa")
    .set({
      leida: true,
      leida_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("id", "=", notificacionId)
    .where("usuario_destino_id", "=", usuarioId)
    .returningAll()
    .executeTakeFirst();

  if (!row) return null;
  return mapearNotificacionOperativa(row as unknown as NotificacionPersistida);
}

export async function crearNotificacionUsuarioRepo(
  usuarioId: string,
  params: {
    tipo: string;
    titulo: string;
    mensaje: string;
    entidadTipo?: string | null;
    entidadId?: string | null;
    dedupKey?: string;
    metadatos?: Record<string, unknown>;
  }
): Promise<{ notificacion: NotificacionOperativaItem; duplicada: boolean }> {
  const existente = await db
    .selectFrom("notificacion_operativa")
    .selectAll()
    .where("usuario_destino_id", "=", usuarioId)
    .where(sql<boolean>`creado_en >= CURRENT_TIMESTAMP - INTERVAL '10 seconds'`)
    .where((eb) => {
      const mismaTexto = eb.and([
        eb("titulo", "=", params.titulo),
        eb("mensaje", "=", params.mensaje),
      ]);
      if (params.dedupKey) {
        return eb.or([
          sql<boolean>`metadatos->>'dedupKey' = ${params.dedupKey}`,
          mismaTexto,
        ]);
      }
      return mismaTexto;
    })
    .orderBy("creado_en", "desc")
    .limit(1)
    .executeTakeFirst();

  if (existente) {
    return {
      notificacion: mapearNotificacionOperativa(
        existente as unknown as NotificacionPersistida
      ),
      duplicada: true,
    };
  }

  const row = await db
    .insertInto("notificacion_operativa")
    .values({
      usuario_destino_id: usuarioId,
      cuadrante_id: null,
      tipo: params.tipo,
      titulo: params.titulo,
      mensaje: params.mensaje,
      entidad_tipo: params.entidadTipo ?? null,
      entidad_id: params.entidadId ?? null,
      metadatos: JSON.stringify(params.metadatos ?? {}),
      leida: false,
      leida_en: null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return {
    notificacion: mapearNotificacionOperativa(row as unknown as NotificacionPersistida),
    duplicada: false,
  };
}

export async function marcarTodasNotificacionesLeidasRepo(
  usuarioId: string
): Promise<number> {
  const res = await db
    .updateTable("notificacion_operativa")
    .set({
      leida: true,
      leida_en: sql`CURRENT_TIMESTAMP`,
    })
    .where("usuario_destino_id", "=", usuarioId)
    .where("leida", "=", false)
    .executeTakeFirst();

  return Number(res.numUpdatedRows ?? 0);
}
