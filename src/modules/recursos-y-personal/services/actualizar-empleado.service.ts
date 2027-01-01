import { z } from "zod";
import { sql } from "kysely";
import { db } from "@/lib/db";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { ForbiddenError } from "@/modules/seguridad/errors";
import {
  normalizarRutSiValido,
  normalizarTelefonoSiValido,
} from "@/lib/shared/chilean-formats";
import type { EstadoOperativo } from "@/lib/db/types";
import type { ModificarEmpleadoDTO } from "../schemas/modificar-empleado.schema";
import {
  esEstadoOperativoDeTerreno,
  resolverEstadoOperativo,
  tienePermisoFichaTerreno,
} from "../estado-operativo";

export class EmpleadoNotFoundError extends Error {
  constructor(message = "Empleado no encontrado") {
    super(message);
    this.name = "EmpleadoNotFoundError";
  }
}

export class EmailDuplicadoError extends Error {
  constructor(message = "El correo electrónico ya se encuentra registrado por otro usuario") {
    super(message);
    this.name = "EmailDuplicadoError";
  }
}

export class RutDuplicadoError extends Error {
  constructor(message = "El RUT ya se encuentra registrado por otro usuario") {
    super(message);
    this.name = "RutDuplicadoError";
  }
}

export class CuadranteNotFoundError extends Error {
  constructor(message = "El cuadrante especificado no existe") {
    super(message);
    this.name = "CuadranteNotFoundError";
  }
}

export class CuadranteReglaRolError extends Error {
  constructor(message = "Regla territorial inválida para el rol seleccionado") {
    super(message);
    this.name = "CuadranteReglaRolError";
  }
}

export class RolNotFoundError extends Error {
  constructor(message = "El rol especificado no existe") {
    super(message);
    this.name = "RolNotFoundError";
  }
}

/**
 * Servicio para actualizar la información de un empleado.
 *
 * Desde H11 el estado operativo (disponibilidad actual) reside en `usuario.estado_operativo`
 * y la tabla `personal` queda como ficha opcional de terreno, cuya única capacidad
 * persistida es `disponible_terreno`.
 */
export async function actualizarEmpleado(
  id: string,
  dto: ModificarEmpleadoDTO,
  modificadoPorId?: string | null,
  meta?: { ip?: string | null; userAgent?: string | null }
) {
  const { empleadoActualizado, rolAnteriorId, camposModificados } = await db
    .transaction()
    .execute(async (trx) => {
    // 1. Identificar si 'id' corresponde a un 'personal.id' o 'usuario.id'
    let usuarioId = id;
    let personalRecord = await trx
      .selectFrom("personal")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();

    if (personalRecord) {
      usuarioId = personalRecord.usuario_id;
    } else {
      // Verificar si id corresponde directamente a usuario.id
      const userExists = await trx
        .selectFrom("usuario")
        .select(["id"])
        .where("id", "=", id)
        .executeTakeFirst();

      if (!userExists) {
        throw new EmpleadoNotFoundError();
      }

      // Buscar si este usuario tiene ficha en personal
      personalRecord = await trx
        .selectFrom("personal")
        .selectAll()
        .where("usuario_id", "=", id)
        .executeTakeFirst();
    }

    // 2. Estado actual del usuario (disponibilidad vigente y vigencia de la cuenta)
    const usuarioActual = await trx
      .selectFrom("usuario")
      .select(["id", "activo", "estado_operativo", "fecha_salida", "cuadrante_id", "rol_id"])
      .where("id", "=", usuarioId)
      .executeTakeFirstOrThrow();

    if (modificadoPorId && dto.rol_id !== undefined && modificadoPorId === usuarioId && dto.rol_id !== usuarioActual.rol_id) {
      throw new ForbiddenError("No puede modificar su propio rol.");
    }

    const estadoOperativoActual = (usuarioActual.estado_operativo ??
      "disponible") as EstadoOperativo;

    // 3. Validar que el rol exista si se intenta actualizar y obtener su ID y alcance global
    let rolIdDestino: string;
    let rolCodigoDestino = "";
    let esRolGlobalDestino = false;
    if (dto.rol_id) {
      const rol = await trx
        .selectFrom("rol")
        .select(["id", "codigo", "es_global"])
        .where("id", "=", dto.rol_id)
        .executeTakeFirst();
      if (!rol) {
        throw new RolNotFoundError();
      }
      rolIdDestino = rol.id;
      rolCodigoDestino = rol.codigo ?? "";
      esRolGlobalDestino = Boolean(rol.es_global);
    } else {
      const userActual = await trx
        .selectFrom("usuario")
        .innerJoin("rol", "rol.id", "usuario.rol_id")
        .select(["rol.id as rol_id", "rol.codigo as rol_codigo", "rol.es_global as rol_es_global"])
        .where("usuario.id", "=", usuarioId)
        .executeTakeFirst();
      if (!userActual) {
        throw new RolNotFoundError();
      }
      rolIdDestino = userActual.rol_id;
      rolCodigoDestino = userActual.rol_codigo ?? "";
      esRolGlobalDestino = Boolean(userActual.rol_es_global);
    }

    const permisosDestino = await trx
      .selectFrom("rol_permiso")
      .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
      .select("permiso.codigo")
      .where("rol_permiso.rol_id", "=", rolIdDestino)
      .execute();
    const codigosDestino = permisosDestino.map((p) => p.codigo);

    if (modificadoPorId) {
      const actor = await trx
        .selectFrom("usuario")
        .select(["rol_id"])
        .where("id", "=", modificadoPorId)
        .executeTakeFirst();
      if (actor) {
        const actorPermsRows = await trx
          .selectFrom("rol_permiso")
          .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
          .select("permiso.codigo")
          .where("rol_permiso.rol_id", "=", actor.rol_id)
          .execute();
        const actorPermsSet = new Set(actorPermsRows.map((p) => p.codigo));
        const puedeGestionarRoles = actorPermsSet.has("seguridad:roles:gestionar");

        if (!puedeGestionarRoles) {
          const targetPermsRows = await trx
            .selectFrom("rol_permiso")
            .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
            .select("permiso.codigo")
            .where("rol_permiso.rol_id", "=", usuarioActual.rol_id)
            .execute();
          const targetEsAdmin = targetPermsRows.some(
            (p) => p.codigo === "seguridad:roles:gestionar"
          );
          if (targetEsAdmin && modificadoPorId !== usuarioId) {
            throw new ForbiddenError(
              "No tiene autorización para modificar cuentas con privilegios administrativos."
            );
          }

          if (dto.rol_id && dto.rol_id !== usuarioActual.rol_id) {
            const elevaPrivilegios =
              rolCodigoDestino === "ADMIN" ||
              codigosDestino.includes("seguridad:roles:gestionar") ||
              codigosDestino.some((c) => !actorPermsSet.has(c));
            if (elevaPrivilegios) {
              throw new ForbiddenError(
                "No tiene autorización para asignar un rol administrativo o con privilegios superiores a los suyos."
              );
            }
          }
        }
      }
    }

    const esRolTerrenoDestino = tienePermisoFichaTerreno(codigosDestino);

    // 4. Validar cuadrante según alcance territorial (es_global) del rol destino
    let cuadranteIdNormalizado: string | null | undefined = dto.cuadrante_id;
    if (esRolGlobalDestino) {
      if (dto.cuadrante_id !== undefined && dto.cuadrante_id !== null) {
        throw new CuadranteReglaRolError(
          "Los funcionarios con un rol global no pueden tener un cuadrante específico asignado."
        );
      }
      if (usuarioActual.cuadrante_id !== null || dto.rol_id !== undefined) {
        cuadranteIdNormalizado = null;
      }
    } else {
      const cuadranteResultante =
        dto.cuadrante_id !== undefined ? dto.cuadrante_id : usuarioActual.cuadrante_id;
      if (!cuadranteResultante) {
        throw new CuadranteReglaRolError(
          "Debe asignar un cuadrante válido antes de guardar un funcionario con un rol no global."
        );
      }
      if (dto.cuadrante_id) {
        const cuadrante = await trx
          .selectFrom("cuadrante")
          .select(["id"])
          .where("id", "=", dto.cuadrante_id)
          .executeTakeFirst();
        if (!cuadrante) {
          throw new CuadranteNotFoundError();
        }
      }
    }

    // 5. Validar unicidad de email y rut si se intentan cambiar
    if (dto.email) {
      const emailExistente = await trx
        .selectFrom("usuario")
        .select(["id"])
        .where("email", "=", dto.email)
        .where("id", "!=", usuarioId)
        .executeTakeFirst();

      if (emailExistente) {
        throw new EmailDuplicadoError();
      }
    }

    const rutNormalizado = dto.rut !== undefined ? normalizarRutSiValido(dto.rut) : undefined;
    const telefonoNormalizado =
      dto.telefono !== undefined ? normalizarTelefonoSiValido(dto.telefono) : undefined;

    if (rutNormalizado) {
      const rutExistente = await trx
        .selectFrom("usuario")
        .select(["id"])
        .where("rut", "=", rutNormalizado)
        .where("id", "!=", usuarioId)
        .executeTakeFirst();

      if (rutExistente) {
        throw new RutDuplicadoError();
      }
    }

    // 6. Preparar datos para actualizar tabla 'usuario'
    const datosUsuario: Record<string, unknown> = {};
    if (rutNormalizado !== undefined) datosUsuario.rut = rutNormalizado;
    if (dto.nombres !== undefined) datosUsuario.nombres = dto.nombres;
    if (dto.apellidos !== undefined) datosUsuario.apellidos = dto.apellidos;
    if (dto.email !== undefined) datosUsuario.email = dto.email;
    if (telefonoNormalizado !== undefined) datosUsuario.telefono = telefonoNormalizado;
    if (dto.rol_id !== undefined) datosUsuario.rol_id = dto.rol_id;
    if (cuadranteIdNormalizado !== undefined) datosUsuario.cuadrante_id = cuadranteIdNormalizado;
    if (dto.activo !== undefined) {
      datosUsuario.activo = dto.activo;
      // Si se desactiva la cuenta y no se envió explícitamente fecha_salida, registrar la fecha actual si no tenía una
      if (dto.activo === false && dto.fecha_salida === undefined) {
        if (!usuarioActual.fecha_salida) {
          datosUsuario.fecha_salida = new Date().toISOString().slice(0, 10);
        }
      }
    }
    if (dto.fecha_ingreso !== undefined) datosUsuario.fecha_ingreso = dto.fecha_ingreso;
    if (dto.fecha_salida !== undefined) datosUsuario.fecha_salida = dto.fecha_salida;

    // 6.1. Estado operativo (disponibilidad actual) - siempre se persiste en 'usuario'
    const activoFinal = (dto.activo ?? usuarioActual.activo) as boolean;
    const disponibleTerrenoFinal =
      dto.disponible_terreno ??
      (personalRecord ? personalRecord.disponible_terreno : esRolTerrenoDestino ? true : null);

    let estadoOperativoFinal: EstadoOperativo;

    if (!activoFinal) {
      // Una cuenta deshabilitada sólo puede estar 'inactivo'
      estadoOperativoFinal = "inactivo";
    } else if (dto.estado_operativo !== undefined) {
      estadoOperativoFinal = resolverEstadoOperativo({
        estadoSolicitado: dto.estado_operativo,
        esRolTerreno: esRolTerrenoDestino,
        disponibleTerreno: disponibleTerrenoFinal,
        activo: activoFinal,
        estadoActual: estadoOperativoActual,
      });
    } else if (!esRolTerrenoDestino && esEstadoOperativoDeTerreno(estadoOperativoActual)) {
      // El rol deja de ser de terreno: se reasigna la disponibilidad a un estado válido
      estadoOperativoFinal = "disponible";
    } else {
      estadoOperativoFinal = estadoOperativoActual;
    }

    datosUsuario.estado_operativo = estadoOperativoFinal;

    const debeRevocar =
      dto.rol_id !== undefined ||
      dto.activo !== undefined ||
      dto.email !== undefined;

    if (Object.keys(datosUsuario).length > 0 || debeRevocar) {
      await trx
        .updateTable("usuario")
        .set({
          ...datosUsuario,
          ...(debeRevocar
            ? { token_version: sql`COALESCE(token_version, 1) + 1` }
            : {}),
        })
        .where("id", "=", usuarioId)
        .execute();
    }

    // 7. Preparar datos para actualizar tabla 'personal' (ficha opcional de terreno)
    const datosPersonal: Record<string, unknown> = {};
    if (dto.especialidad !== undefined) datosPersonal.especialidad = dto.especialidad;
    if (dto.cargo !== undefined) datosPersonal.cargo = dto.cargo;
    if (dto.disponible_terreno !== undefined) datosPersonal.disponible_terreno = dto.disponible_terreno;
    if (dto.observaciones !== undefined) datosPersonal.observaciones = dto.observaciones;

    // Si se modificó el cuadrante (o se pasó a rol global) y existe personal, sincronizar cuadrante_id en personal
    if (cuadranteIdNormalizado !== undefined) {
      datosPersonal.cuadrante_id = cuadranteIdNormalizado;
    }

    // Una cuenta deshabilitada no puede estar disponible para terreno
    if (!activoFinal && personalRecord) {
      datosPersonal.disponible_terreno = false;
    }

    if (!esRolTerrenoDestino) {
      // Si el rol nuevo NO es de terreno (ej. Call Center, Encargado, Supervisor, Admin),
      // se eliminan sus atributos de personal de terreno si los tenía
      if (personalRecord) {
        await trx
          .deleteFrom("personal")
          .where("id", "=", personalRecord.id)
          .execute();
      }
    } else {
      // Si el rol nuevo SÍ es de terreno (Patrulla Verificadora, Delegado Cuadrilla, Brigadista)
      if (personalRecord) {
        if (Object.keys(datosPersonal).length > 0) {
          await trx
            .updateTable("personal")
            .set(datosPersonal)
            .where("id", "=", personalRecord.id)
            .execute();
        }
      } else {
        // No tenía ficha previa en 'personal', crearla ahora
        const cuadranteFicha =
          datosPersonal.cuadrante_id !== undefined
            ? (datosPersonal.cuadrante_id as string | null)
            : (dto.cuadrante_id ?? usuarioActual.cuadrante_id);
        if (cuadranteFicha || esRolGlobalDestino) {
          await trx
            .insertInto("personal")
            .values({
              usuario_id: usuarioId,
              cuadrante_id: cuadranteFicha ?? null,
              especialidad: (datosPersonal.especialidad as string) || null,
              cargo: (datosPersonal.cargo as string) || null,
              disponible_terreno:
                datosPersonal.disponible_terreno !== undefined
                  ? (datosPersonal.disponible_terreno as boolean)
                  : activoFinal,
              observaciones: (datosPersonal.observaciones as string) || null,
            })
            .execute();
        }
      }
    }

    // 8. Registrar trazabilidad en log de cambios de usuarios (sin PII en claro)
    const cambios = { ...datosUsuario, ...datosPersonal };
    if (Object.keys(cambios).length > 0) {
      let adminValido: string | null = null;
      if (modificadoPorId && z.string().uuid().safeParse(modificadoPorId).success) {
        const adminExists = await trx
          .selectFrom("usuario")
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
            evento: "ACTUALIZACION_FUNCIONARIO",
            campos: Object.keys(cambios),
            ...(datosUsuario.rol_id !== undefined
              ? { rolAnteriorId: usuarioActual.rol_id, rolNuevoId: datosUsuario.rol_id }
              : {}),
            ...(datosUsuario.activo !== undefined ? { activo: datosUsuario.activo } : {}),
            ...(datosUsuario.estado_operativo !== undefined
              ? { estado_operativo: datosUsuario.estado_operativo }
              : {}),
          }),
        })
        .execute();
    }

    // 9. Retornar el registro consolidado del empleado
    const empleadoActualizado = await trx
      .selectFrom("usuario")
      .leftJoin("rol", "rol.id", "usuario.rol_id")
      .leftJoin("cuadrante", "cuadrante.id", "usuario.cuadrante_id")
      .leftJoin("personal", "personal.usuario_id", "usuario.id")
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
        "usuario.actualizado_en as usuario_updated_at",
        "personal.updated_at as personal_updated_at",
      ])
      .where("usuario.id", "=", usuarioId)
      .executeTakeFirstOrThrow();

    return {
      empleadoActualizado,
      rolAnteriorId: usuarioActual.rol_id,
      camposModificados: Object.keys(cambios),
    };
  });

  if (camposModificados.length > 0) {
    const cambioRol =
      Boolean(dto.rol_id) &&
      rolAnteriorId !== empleadoActualizado.rol_id;

    await registrarAuditoriaSeguridad({
      evento: cambioRol ? "USUARIO_ROL_CAMBIADO" : "EMPLEADO_ACTUALIZADO",
      severidad: cambioRol ? "HIGH" : "INFO",
      modulo: "PERSONAL",
      accion: "ACTUALIZAR",
      entidadTipo: "usuario",
      entidadId: empleadoActualizado.usuario_id,
      entidadNombre: `${empleadoActualizado.nombres} ${empleadoActualizado.apellidos}`.trim(),
      resumen: cambioRol
        ? `Rol cambiado para '${empleadoActualizado.nombres} ${empleadoActualizado.apellidos}' a '${empleadoActualizado.rol_nombre}'`
        : `Ficha de funcionario '${empleadoActualizado.nombres} ${empleadoActualizado.apellidos}' actualizada`,
      usuarioId: modificadoPorId ?? null,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      ruta: `/api/personal/${id}`,
      metodo: "PATCH",
      codigoHttp: 200,
      detalle: {
        usuarioId: empleadoActualizado.usuario_id,
        camposModificados,
        ...(cambioRol
          ? {
              rolAnteriorId,
              rolNuevoId: empleadoActualizado.rol_id,
              rolNuevoNombre: empleadoActualizado.rol_nombre,
            }
          : {}),
      },
    });
  }

  return empleadoActualizado;
}
