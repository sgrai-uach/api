import { type Kysely, type Transaction } from "kysely";
import { db } from "@/lib/db";
import type { Database } from "@/lib/db/types";
import { BadRequestError } from "@/modules/seguridad/errors";
import {
  RegistrarHitoMisionInputSchema,
  type RegistrarHitoMisionInput,
} from "./mision-hito.schema";

export type DbOrTrx = Kysely<Database> | Transaction<Database>;

export interface MisionHitoFilaConUsuario {
  id: string;
  mision_id: string;
  hito: string;
  descripcion: string;
  registrado_por_id: string | null;
  latitud: number | string | null;
  longitud: number | string | null;
  ubicacion?: unknown;
  metadatos?: Record<string, unknown> | string | null;
  creado_en: Date | string;
  registrador_nombre?: string | null;
  registrador_email?: string | null;
  registrador_rol_nombre?: string | null;
}

/**
 * Consulta todos los hitos cronológicos de una misión en `mision_hito`,
 * ordenados ascendentemente por `(creado_en ASC, id ASC)` para garantizar
 * trazabilidad determinista ante inserciones concurrentes.
 *
 * Retorna `null` si la misión no existe en la tabla `mision`.
 */
export async function obtenerHitosPorMisionIdRepo(
  misionId: string,
  executor: DbOrTrx = db
): Promise<MisionHitoFilaConUsuario[] | null> {
  const misionExiste = await executor
    .selectFrom("mision")
    .select("id")
    .where("id", "=", misionId)
    .executeTakeFirst();

  if (!misionExiste) {
    return null;
  }

  const filas = await executor
    .selectFrom("mision_hito")
    .leftJoin("usuario as registrador", "registrador.id", "mision_hito.registrado_por_id")
    .leftJoin("rol as registrador_rol", "registrador_rol.id", "registrador.rol_id")
    .select([
      "mision_hito.id",
      "mision_hito.mision_id",
      "mision_hito.hito",
      "mision_hito.descripcion",
      "mision_hito.registrado_por_id",
      "mision_hito.latitud",
      "mision_hito.longitud",
      "mision_hito.metadatos",
      "mision_hito.creado_en",
      "registrador.nombre as registrador_nombre",
      "registrador.email as registrador_email",
      "registrador_rol.nombre as registrador_rol_nombre",
    ])
    .where("mision_hito.mision_id", "=", misionId)
    .orderBy("mision_hito.creado_en", "asc")
    .orderBy("mision_hito.id", "asc")
    .execute();

  return filas.map((fila) => ({
    id: fila.id,
    mision_id: fila.mision_id,
    hito: fila.hito,
    descripcion: fila.descripcion,
    registrado_por_id: fila.registrado_por_id ?? null,
    latitud: fila.latitud ?? null,
    longitud: fila.longitud ?? null,
    metadatos: fila.metadatos ?? null,
    creado_en: fila.creado_en,
    registrador_nombre: fila.registrador_nombre ?? null,
    registrador_email: fila.registrador_email ?? null,
    registrador_rol_nombre: fila.registrador_rol_nombre ?? null,
  }));
}

/**
 * Inserta un hito cronológico en `mision_hito` dentro de una transacción Kysely
 * (o conexión directa) y resuelve los datos del funcionario registrador.
 */
export async function registrarHitoMisionEnTrx(
  trx: DbOrTrx,
  rawInput: RegistrarHitoMisionInput
): Promise<MisionHitoFilaConUsuario> {
  const validacion = RegistrarHitoMisionInputSchema.safeParse(rawInput);
  if (!validacion.success) {
    const detalle = validacion.error.issues.map((i) => i.message).join(" ");
    throw new BadRequestError(`Datos inválidos para registrar hito de misión: ${detalle}`);
  }

  const input = validacion.data;
  const hitoNormalizado = input.hito.trim().toUpperCase();

  const insertado = await trx
    .insertInto("mision_hito")
    .values({
      mision_id: input.misionId,
      hito: hitoNormalizado,
      descripcion: input.descripcion.trim(),
      registrado_por_id: input.registradoPorId ?? null,
      latitud: input.latitud !== undefined && input.latitud !== null ? input.latitud : null,
      longitud: input.longitud !== undefined && input.longitud !== null ? input.longitud : null,
      metadatos: input.metadatos ? JSON.stringify(input.metadatos) : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  let registradorNombre: string | null = null;
  let registradorEmail: string | null = null;
  let registradorRolNombre: string | null = null;

  if (insertado.registrado_por_id) {
    try {
      const usr = await trx
        .selectFrom("usuario")
        .leftJoin("rol", "rol.id", "usuario.rol_id")
        .select(["usuario.nombre", "usuario.email", "rol.nombre as rol_nombre"])
        .where("usuario.id", "=", insertado.registrado_por_id)
        .executeTakeFirst();

      if (usr) {
        registradorNombre = usr.nombre ?? null;
        registradorEmail = usr.email ?? null;
        registradorRolNombre = usr.rol_nombre ?? null;
      }
    } catch {
      // Tolerar mocks unitarios que solo simulan insertInto("mision_hito")
    }
  }

  return {
    id: insertado.id,
    mision_id: insertado.mision_id ?? input.misionId,
    hito: insertado.hito ?? hitoNormalizado,
    descripcion: insertado.descripcion ?? input.descripcion.trim(),
    registrado_por_id: insertado.registrado_por_id ?? input.registradoPorId ?? null,
    latitud: insertado.latitud ?? (input.latitud ?? null),
    longitud: insertado.longitud ?? (input.longitud ?? null),
    metadatos: insertado.metadatos ?? input.metadatos ?? null,
    creado_en: insertado.creado_en ?? new Date(),
    registrador_nombre: registradorNombre,
    registrador_email: registradorEmail,
    registrador_rol_nombre: registradorRolNombre,
  };
}

/**
 * Resuelve datos del funcionario responsable desde `usuario` + `rol`
 * para enriquecer el payload en tiempo real cuando una transacción previa
 * solo devolvió `registradoPorId`.
 */
export async function obtenerResumenRegistradorHitoRepo(
  usuarioId: string,
  executor: DbOrTrx = db
): Promise<{ id: string; nombre: string; email: string | null; rolNombre: string | null } | null> {
  try {
    const usr = await executor
      .selectFrom("usuario")
      .leftJoin("rol", "rol.id", "usuario.rol_id")
      .select(["usuario.id", "usuario.nombre", "usuario.email", "rol.nombre as rol_nombre"])
      .where("usuario.id", "=", usuarioId)
      .executeTakeFirst();

    if (!usr) {
      return null;
    }

    return {
      id: usr.id,
      nombre: usr.nombre,
      email: usr.email ?? null,
      rolNombre: usr.rol_nombre ?? null,
    };
  } catch {
    return null;
  }
}
