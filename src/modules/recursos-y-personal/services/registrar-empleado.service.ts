import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { ForbiddenError } from "@/modules/seguridad/errors";
import {
  normalizarRutChileno,
  normalizarTelefonoSiValido,
} from "@/lib/shared/chilean-formats";
import type { RegistrarEmpleadoDTO } from "../schemas/registrar-empleado.schema";
import {
  RutDuplicadoError,
  EmailDuplicadoError,
  RolNotFoundError,
  CuadranteNotFoundError,
  CuadranteReglaRolError,
} from "./actualizar-empleado.service";
import { resolverEstadoOperativo, tienePermisoFichaTerreno } from "../estado-operativo";

export {
  RutDuplicadoError,
  EmailDuplicadoError,
  RolNotFoundError,
  CuadranteNotFoundError,
  CuadranteReglaRolError,
};

/**
 * Servicio para registrar un nuevo funcionario o empleado municipal en el sistema SGRAI (HU-10).
 *
 * Realiza las siguientes operaciones dentro de una transacción atómica Kysely:
 * 1. Normaliza RUT y Email.
 * 2. Verifica unicidad anti-colisión en la tabla 'usuario'.
 * 3. Valida existencia de Rol y Cuadrante en sus respectivos catálogos.
 * 4. Cifra la contraseña provista con bcrypt (factor de costo 10).
 * 5. Inserta el registro en 'usuario' incluyendo siempre su estado operativo.
 * 6. Si el rol es de terreno o se enviaron atributos operativos, inserta en 'personal'.
 * 7. Inserta registro de auditoría en 'log_cambios_usuarios'.
 * 8. Retorna la entidad consolidada del empleado, omitiendo 'password_hash'.
 */
export async function registrarEmpleado(
  dto: RegistrarEmpleadoDTO,
  modificadoPorId: string,
  meta?: { ip?: string | null; userAgent?: string | null }
) {
  const resultado = await db.transaction().execute(async (trx) => {
    // 1. Normalización de RUT (XXXXXXXX-Y), teléfono (+56XXXXXXXXX) y email (minúsculas)
    const rutNormalizado = normalizarRutChileno(dto.rut);
    const telefonoNormalizado = normalizarTelefonoSiValido(dto.telefono);
    const emailNormalizado = dto.email.trim().toLowerCase();

    // 2. Verificación de unicidad anti-colisión
    const rutExistente = await trx
      .selectFrom("usuario")
      .select(["id"])
      .where("rut", "=", rutNormalizado)
      .executeTakeFirst();

    if (rutExistente) {
      throw new RutDuplicadoError("El RUT ingresado ya pertenece a un funcionario registrado");
    }

    const emailExistente = await trx
      .selectFrom("usuario")
      .select(["id"])
      .where("email", "=", emailNormalizado)
      .executeTakeFirst();

    if (emailExistente) {
      throw new EmailDuplicadoError("El correo electrónico ya está en uso");
    }

    // 3. Verificación de rol y cuadrante
    const rol = await trx
      .selectFrom("rol")
      .select(["id", "codigo", "nombre", "es_global"])
      .where("id", "=", dto.rol_id)
      .executeTakeFirst();

    if (!rol) {
      throw new RolNotFoundError("El rol especificado no existe");
    }

    const esRolGlobal = Boolean(rol.es_global);
    let cuadranteIdFinal: string | null = null;

    if (esRolGlobal) {
      if (dto.cuadrante_id !== undefined && dto.cuadrante_id !== null) {
        throw new CuadranteReglaRolError(
          "Los funcionarios con un rol global no pueden tener un cuadrante específico asignado."
        );
      }
      cuadranteIdFinal = null;
    } else {
      if (!dto.cuadrante_id) {
        throw new CuadranteReglaRolError(
          "Debe seleccionar un cuadrante válido para este rol."
        );
      }

      const cuadrante = await trx
        .selectFrom("cuadrante")
        .select(["id", "codigo", "nombre"])
        .where("id", "=", dto.cuadrante_id)
        .executeTakeFirst();

      if (!cuadrante) {
        throw new CuadranteNotFoundError("El cuadrante especificado no existe");
      }
      cuadranteIdFinal = dto.cuadrante_id;
    }

    // 4. Hasheo criptográfico de la contraseña (costo 12 en producción)
    const bcryptRounds = process.env.VITEST === "true" ? 10 : 12;
    const passwordHash = await bcrypt.hash(dto.password, bcryptRounds);

    // 5. Inserción atómica en la tabla 'usuario'
    const fechaIngreso = dto.fecha_ingreso ?? new Date().toISOString().slice(0, 10);
    const activo = dto.activo ?? true;

    // La disponibilidad (estado operativo) es un atributo de toda cuenta del sistema.
    // Default: cuenta activa => 'disponible'; cuenta inactiva => 'inactivo'.
    const permisosDelRol = await trx
      .selectFrom("rol_permiso")
      .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
      .select("permiso.codigo")
      .where("rol_permiso.rol_id", "=", rol.id)
      .execute();
    const codigosRolDestino = permisosDelRol.map((p) => p.codigo);

    if (modificadoPorId && z.string().uuid().safeParse(modificadoPorId).success) {
      const actor = await trx
        .selectFrom("usuario")
        .select(["rol_id"])
        .where("id", "=", modificadoPorId)
        .executeTakeFirst();
      if (actor?.rol_id) {
        const actorPermsRows = await trx
          .selectFrom("rol_permiso")
          .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
          .select("permiso.codigo")
          .where("rol_permiso.rol_id", "=", actor.rol_id)
          .execute();
        const actorPermsSet = new Set(actorPermsRows.map((p) => p.codigo));
        const puedeGestionarRoles = actorPermsSet.has("seguridad:roles:gestionar");
        if (!puedeGestionarRoles && actorPermsSet.size > 0) {
          const esRolAdminDestino =
            rol.codigo === "ADMIN" ||
            codigosRolDestino.includes("seguridad:roles:gestionar") ||
            codigosRolDestino.some((c) => !actorPermsSet.has(c));
          if (esRolAdminDestino) {
            throw new ForbiddenError(
              "No tiene autorización para asignar un rol administrativo o con privilegios superiores a los suyos."
            );
          }
        }
      }
    }

    const esRolTerrenoUsuario = tienePermisoFichaTerreno(codigosRolDestino);
    const estadoOperativo = resolverEstadoOperativo({
      estadoSolicitado: dto.estado_operativo,
      esRolTerreno: esRolTerrenoUsuario,
      disponibleTerreno: dto.disponible_terreno,
      activo,
    });

    const [nuevoUsuario] = await trx
      .insertInto("usuario")
      .values({
        rut: rutNormalizado,
        nombres: dto.nombres.trim(),
        apellidos: dto.apellidos.trim(),
        email: emailNormalizado,
        telefono: telefonoNormalizado,
        password_hash: passwordHash,
        rol_id: dto.rol_id,
        cuadrante_id: cuadranteIdFinal,
        activo,
        estado_operativo: estadoOperativo,
        fecha_ingreso: fechaIngreso,
      })
      .returning(["id"])
      .execute();

    const nuevoUsuarioId = nuevoUsuario.id;

    // 6. Inserción condicional en la tabla 'personal' (roles de terreno o atributos de terreno)
    const tieneDatosTerreno =
      dto.cargo !== undefined ||
      dto.especialidad !== undefined ||
      dto.observaciones !== undefined ||
      dto.disponible_terreno !== undefined;

    let personalId: string | null = null;
    if (esRolTerrenoUsuario || tieneDatosTerreno) {
      const [nuevoPersonal] = await trx
        .insertInto("personal")
        .values({
          usuario_id: nuevoUsuarioId,
          cuadrante_id: cuadranteIdFinal,
          cargo: dto.cargo ?? null,
          especialidad: dto.especialidad ?? null,
          disponible_terreno: dto.disponible_terreno ?? true,
          observaciones: dto.observaciones ?? null,
        })
        .returning(["id"])
        .execute();

      personalId = nuevoPersonal.id;
    }

    // 7. Registro inmutable en log_cambios_usuarios (sin PII en claro)
    await trx
      .insertInto("log_cambios_usuarios")
      .values({
        usuario_modificado_id: nuevoUsuarioId,
        modificado_por_id: modificadoPorId,
        campos_modificados: JSON.stringify({
          evento: "ALTA_FUNCIONARIO",
          fecha: new Date().toISOString(),
          datos_creados: {
            rol_id: dto.rol_id,
            cuadrante_id: cuadranteIdFinal,
            es_terreno: esRolTerrenoUsuario || Boolean(personalId),
            estado_operativo: estadoOperativo,
          },
          campos: [
            "rut",
            "nombres",
            "apellidos",
            "email",
            "telefono",
            "rol_id",
            "cuadrante_id",
          ],
        }),
      })
      .execute();

    // 8. Consulta de la entidad consolidada (sin password_hash)
    const empleadoCreado = await trx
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
        "personal.updated_at as personal_updated_at",
      ])
      .where("usuario.id", "=", nuevoUsuarioId)
      .executeTakeFirstOrThrow();

    return {
      ...empleadoCreado,
      es_personal: empleadoCreado.personal_id !== null,
    };
  });

  await registrarAuditoriaSeguridad({
    evento: "EMPLEADO_CREADO",
    severidad: "INFO",
    modulo: "PERSONAL",
    accion: "CREAR",
    entidadTipo: "usuario",
    entidadId: resultado.usuario_id,
    entidadNombre: `${resultado.nombres} ${resultado.apellidos}`.trim(),
    resumen: `Funcionario '${resultado.nombres} ${resultado.apellidos}' registrado con rol '${resultado.rol_nombre}'`,
    usuarioId: modificadoPorId,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
    ruta: "/api/personal",
    metodo: "POST",
    codigoHttp: 201,
    detalle: {
      usuarioId: resultado.usuario_id,
      rolNombre: resultado.rol_nombre,
      cuadranteNombre: resultado.cuadrante_nombre,
      esPersonal: resultado.es_personal,
    },
  });

  return resultado;
}
