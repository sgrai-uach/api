import { sql } from "kysely";
import { z } from "zod";
import { db } from "@/lib/db";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { ForbiddenError } from "@/modules/seguridad/errors";
import { EmpleadoNotFoundError } from "./actualizar-empleado.service";

export class EmpleadoEnMisionActivaError extends Error {
  constructor(
    message: string = "El empleado se encuentra actualmente asignado a una misión o patrulla activa y no puede ser dado de baja."
  ) {
    super(message);
    this.name = "EmpleadoEnMisionActivaError";
  }
}

/**
 * Servicio para la eliminación lógica (soft-delete) de un empleado en SGRAI.
 *
 * Realiza las siguientes operaciones dentro de una transacción atómica:
 * 1. Resuelve si el identificador corresponde a 'personal.id' o a 'usuarios.id'.
 * 2. Valida que el empleado no se encuentre participando en una misión o patrulla activa.
 * 3. Actualiza la tabla 'usuario' marcando 'activo = false', 'estado_operativo = inactivo'
 *    y registrando 'fecha_salida' si no existe.
 * 4. Si el usuario cuenta con ficha en la tabla 'personal', actualiza 'disponible_terreno = false'
 *    para prevenir futuras asignaciones territoriales.
 * 5. Registra la auditoría en 'log_cambios_usuarios'.
 */
export async function eliminarEmpleadoLogico(
  id: string,
  modificadoPorId?: string | null,
  meta?: { ip?: string | null; userAgent?: string | null }
) {
  const resultado = await db.transaction().execute(async (trx) => {
    // 1. Identificar si 'id' corresponde a 'personal.id' o 'usuarios.id'
    let usuarioId = id;
    let personalRecord = await trx
      .selectFrom("personal")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();

    if (personalRecord) {
      usuarioId = personalRecord.usuario_id;
    } else {
      const userExists = await trx
        .selectFrom("usuario")
        .select(["id", "activo", "fecha_salida"])
        .where("id", "=", id)
        .executeTakeFirst();

      if (!userExists) {
        throw new EmpleadoNotFoundError("Empleado no encontrado para dar de baja");
      }

      personalRecord = await trx
        .selectFrom("personal")
        .selectAll()
        .where("usuario_id", "=", id)
        .executeTakeFirst();
    }

    // 2. Criterio de Aceptación HU-13: Impedir desactivación si el empleado está en misión/patrulla activa
    const usuarioParaEstado = await trx
      .selectFrom("usuario")
      .select(["estado_operativo", "rol_id"])
      .where("id", "=", usuarioId)
      .executeTakeFirst();

    if (
      modificadoPorId &&
      z.string().uuid().safeParse(modificadoPorId).success &&
      usuarioParaEstado?.rol_id
    ) {
      const actor = await trx
        .selectFrom("usuario")
        .select(["rol_id"])
        .where("id", "=", modificadoPorId)
        .executeTakeFirst();
      if (actor?.rol_id) {
        const actorPerms = await trx
          .selectFrom("rol_permiso")
          .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
          .select("permiso.codigo")
          .where("rol_permiso.rol_id", "=", actor.rol_id)
          .execute();
        const actorGestionaRoles = actorPerms.some(
          (p) => p.codigo === "seguridad:roles:gestionar"
        );
        if (!actorGestionaRoles && actorPerms.length > 0) {
          const targetPerms = await trx
            .selectFrom("rol_permiso")
            .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
            .select("permiso.codigo")
            .where("rol_permiso.rol_id", "=", usuarioParaEstado.rol_id)
            .execute();
          const targetEsAdmin = targetPerms.some(
            (p) => p.codigo === "seguridad:roles:gestionar"
          );
          if (targetEsAdmin) {
            throw new ForbiddenError(
              "No tiene autorización para desactivar cuentas con privilegios administrativos."
            );
          }
        }
      }
    }

    const estadoOperativoActual = usuarioParaEstado?.estado_operativo ?? null;

    if (estadoOperativoActual === "en_mision" || estadoOperativoActual === "en_patrulla") {
      throw new EmpleadoEnMisionActivaError(
        `El empleado se encuentra actualmente en terreno (estado '${estadoOperativoActual}'). Debe finalizar o reasignar su misión antes de darlo de baja.`
      );
    }

    // Verificar si es delegado de una cuadrilla activa en misión
    const cuadrillaActiva = await trx
      .selectFrom("cuadrilla")
      .select(["id", "nombre", "estado"])
      .where("usuario_delegado_id", "=", usuarioId)
      .where("estado", "=", "EN_MISION")
      .executeTakeFirst();

    if (cuadrillaActiva) {
      throw new EmpleadoEnMisionActivaError(
        `El empleado es delegado de la cuadrilla '${cuadrillaActiva.nombre}', la cual se encuentra actualmente en misión activa.`
      );
    }

    // Verificar si es líder de una patrulla activa en verificación
    const patrullaActiva = await trx
      .selectFrom("patrulla_verificadora")
      .select(["id", "nombre", "estado"])
      .where("usuario_lider_id", "=", usuarioId)
      .where("estado", "=", "EN_VERIFICACION")
      .executeTakeFirst();

    if (patrullaActiva) {
      throw new EmpleadoEnMisionActivaError(
        `El empleado es líder de la patrulla '${patrullaActiva.nombre}', la cual se encuentra actualmente en verificación de terreno.`
      );
    }

    const fechaHoy = new Date().toISOString().slice(0, 10);

    // 3. Desactivar usuario y establecer fecha de salida si no existe
    const usuarioActual = await trx
      .selectFrom("usuario")
      .select(["fecha_salida"])
      .where("id", "=", usuarioId)
      .executeTakeFirst();

    const fechaSalidaFinal = usuarioActual?.fecha_salida || fechaHoy;

    await trx
      .updateTable("usuario")
      .set({
        activo: false,
        estado_operativo: "inactivo",
        fecha_salida: fechaSalidaFinal,
        token_version: sql`COALESCE(token_version, 1) + 1`,
      })
      .where("id", "=", usuarioId)
      .execute();

    // 3.1. Si tiene ficha operativa en personal, deja de estar disponible para terreno
    if (personalRecord) {
      await trx
        .updateTable("personal")
        .set({
          disponible_terreno: false,
        })
        .where("id", "=", personalRecord.id)
        .execute();
    }

    // 4. Registrar en log de auditoría
    let adminValido: string | null = null;
    if (modificadoPorId && z.string().uuid().safeParse(modificadoPorId).success) {
      const adminExists = await trx
        .selectFrom("usuarios")
        .select("id")
        .where("id", "=", modificadoPorId)
        .executeTakeFirst();
      if (adminExists) {
        adminValido = modificadoPorId;
      }
    }

    await trx
      .insertInto("log_cambios_usuarios")
      .values({
        usuario_modificado_id: usuarioId,
        modificado_por_id: adminValido,
        campos_modificados: JSON.stringify({
          activo: false,
          fecha_salida: fechaSalidaFinal,
          estado_operativo: "inactivo",
          disponible_terreno: false,
          tipo_operacion: "BAJA_LOGICA_H13",
        }),
      })
      .execute();

    return {
      usuario_id: usuarioId,
      activo: false,
      fecha_salida: fechaSalidaFinal,
    };
  });

  await registrarAuditoriaSeguridad({
    evento: "EMPLEADO_DESACTIVADO",
    severidad: "HIGH",
    modulo: "PERSONAL",
    accion: "DESACTIVAR",
    entidadTipo: "usuario",
    entidadId: resultado.usuario_id,
    resumen: "Funcionario desactivado mediante baja lógica",
    usuarioId: modificadoPorId ?? null,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
    ruta: `/api/personal/${id}`,
    metodo: "DELETE",
    codigoHttp: 200,
    detalle: { usuarioDesactivadoId: resultado.usuario_id },
  });

  return resultado;
}
