import { z } from "zod";
import { sql } from "kysely";
import { db } from "../../lib/db";
import { normalizarRutChileno, validarRutChileno } from "@/lib/shared/chilean-formats";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "./errors";
import type {
  PermisoAsignadoDTO,
  PermisoCatalogoItemDTO,
  RolConPermisoRaw,
  RolItemDTO,
  UsuarioAutenticado,
  UsuarioActivoDTO,
  UsuarioLoginRaw,
} from "./types";

export class SeguridadRepository {
  /**
   * Obtiene el catálogo completo de permisos disponibles en el sistema ordenados por módulo y nombre.
   */
  async obtenerTodosLosPermisos(): Promise<PermisoCatalogoItemDTO[]> {
    const rows = await db
      .selectFrom("permiso")
      .select(["id", "codigo", "nombre", "descripcion", "modulo"])
      .orderBy("modulo", "asc")
      .orderBy("nombre", "asc")
      .execute();

    return rows.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      descripcion: p.descripcion,
      modulo: p.modulo,
    }));
  }

  /**
   * Obtiene un permiso específico a partir de su código único de autorización.
   */
  async obtenerPermisoPorCodigo(
    codigo: string
  ): Promise<PermisoCatalogoItemDTO | null> {
    const row = await db
      .selectFrom("permiso")
      .select(["id", "codigo", "nombre", "descripcion", "modulo"])
      .where("codigo", "=", codigo)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      codigo: row.codigo,
      nombre: row.nombre,
      descripcion: row.descripcion,
      modulo: row.modulo,
    };
  }

  /**
   * Actualiza atómicamente los permisos de un rol dentro de una transacción estricta de base de datos.
   */
  async actualizarPermisosRol(
    rolId: string,
    nuevosPermisoIds: string[],
    asignadoPorId: string
  ): Promise<void> {
    await db.transaction().execute(async (trx) => {
      const idsUnicos = Array.from(new Set(nuevosPermisoIds));

      // 1. Validar existencia de todos los IDs provistos en la tabla permiso
      if (idsUnicos.length > 0) {
        const permisosExistentes = await trx
          .selectFrom("permiso")
          .select("id")
          .where("id", "in", idsUnicos)
          .execute();

        if (permisosExistentes.length !== idsUnicos.length) {
          const existentesSet = new Set(permisosExistentes.map((p) => p.id));
          const noEncontrados = idsUnicos.filter((id) => !existentesSet.has(id));
          throw new BadRequestError(
            `Uno o más permisos especificados no existen en el sistema: ${noEncontrados.join(", ")}`
          );
        }
      }

      // 2. Obtener permisos actualmente asignados al rol
      const actuales = await trx
        .selectFrom("rol_permiso")
        .select("permiso_id")
        .where("rol_id", "=", rolId)
        .execute();

      const actualesIds = new Set(actuales.map((a) => a.permiso_id));
      const nuevosIds = new Set(idsUnicos);

      // 3. Determinar revocaciones (eliminar) y nuevas asignaciones (insertar)
      const aEliminar = actuales
        .filter((a) => !nuevosIds.has(a.permiso_id))
        .map((a) => a.permiso_id);

      const aInsertar = idsUnicos.filter((id) => !actualesIds.has(id));

      if (aEliminar.length > 0) {
        await trx
          .deleteFrom("rol_permiso")
          .where("rol_id", "=", rolId)
          .where("permiso_id", "in", aEliminar)
          .execute();
      }

      if (aInsertar.length > 0) {
        await trx
          .insertInto("rol_permiso")
          .values(
            aInsertar.map((permisoId) => ({
              rol_id: rolId,
              permiso_id: permisoId,
              asignado_por_id: asignadoPorId,
              asignado_en: new Date(),
            }))
          )
          .execute();
      }

      // 4. Actualizar actualizado_en en la tabla rol
      await trx
        .updateTable("rol")
        .set({
          actualizado_en: new Date(),
        })
        .where("id", "=", rolId)
        .execute();
    });
  }

  /**
   * Obtiene todos los perfiles registrados con sus permisos asignados en una sola consulta optimizada.
   */
  async obtenerTodosLosRolesConPermisos(): Promise<RolItemDTO[]> {
    const rows: RolConPermisoRaw[] = await db
      .selectFrom("rol")
      .leftJoin("rol_permiso", "rol_permiso.rol_id", "rol.id")
      .leftJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
      .select([
        "rol.id as rol_id",
        "rol.nombre as rol_nombre",
        "rol.descripcion as rol_descripcion",
        "rol.activo as rol_activo",
        "rol.es_sistema as rol_es_sistema",
        "rol.es_global as rol_es_global",
        "rol.creado_en as rol_creado_en",
        "rol.actualizado_en as rol_actualizado_en",
        "permiso.id as permiso_id",
        "permiso.codigo as permiso_codigo",
        "permiso.nombre as permiso_nombre",
        "permiso.descripcion as permiso_descripcion",
        "permiso.modulo as permiso_modulo",
        "rol_permiso.asignado_en as permiso_asignado_en",
        "rol_permiso.asignado_por_id as permiso_asignado_por_id",
      ])
      .orderBy("rol.nombre", "asc")
      .orderBy("permiso.modulo", "asc")
      .orderBy("permiso.nombre", "asc")
      .execute();

    return this.agruparRolesConPermisos(rows);
  }

  /**
   * Obtiene el detalle de un perfil específico por su UUID con todos sus permisos asociados.
   */
  async obtenerRolPorId(rolId: string): Promise<RolItemDTO | null> {
    if (!rolId || !z.string().uuid().safeParse(rolId).success) {
      return null;
    }

    const rows: RolConPermisoRaw[] = await db
      .selectFrom("rol")
      .leftJoin("rol_permiso", "rol_permiso.rol_id", "rol.id")
      .leftJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
      .select([
        "rol.id as rol_id",
        "rol.nombre as rol_nombre",
        "rol.descripcion as rol_descripcion",
        "rol.activo as rol_activo",
        "rol.es_sistema as rol_es_sistema",
        "rol.es_global as rol_es_global",
        "rol.creado_en as rol_creado_en",
        "rol.actualizado_en as rol_actualizado_en",
        "permiso.id as permiso_id",
        "permiso.codigo as permiso_codigo",
        "permiso.nombre as permiso_nombre",
        "permiso.descripcion as permiso_descripcion",
        "permiso.modulo as permiso_modulo",
        "rol_permiso.asignado_en as permiso_asignado_en",
        "rol_permiso.asignado_por_id as permiso_asignado_por_id",
      ])
      .where("rol.id", "=", rolId)
      .orderBy("permiso.modulo", "asc")
      .orderBy("permiso.nombre", "asc")
      .execute();

    if (rows.length === 0) {
      return null;
    }

    const roles = this.agruparRolesConPermisos(rows);
    return roles[0] || null;
  }

  /**
   * Obtiene un usuario con su rol asociado para fines de autenticación y autorización.
   */
  async obtenerUsuarioConRolPorId(
    usuarioId: string
  ): Promise<UsuarioAutenticado | null> {
    if (!usuarioId || !z.string().uuid().safeParse(usuarioId).success) {
      return null;
    }

    const usuario = await db
      .selectFrom("usuario")
      .innerJoin("rol", "rol.id", "usuario.rol_id")
      .select([
        "usuario.id",
        "usuario.rut",
        "usuario.nombre",
        "usuario.email",
        "usuario.activo",
        "rol.id as rol_id",
        "rol.nombre as rol_nombre",
      ])
      .where("usuario.id", "=", usuarioId)
      .executeTakeFirst();

    if (!usuario) {
      return null;
    }

    return {
      id: usuario.id,
      rut: usuario.rut,
      nombre: usuario.nombre,
      email: usuario.email,
      rolId: usuario.rol_id,
      rolNombre: usuario.rol_nombre,
      activo: Boolean(usuario.activo),
    };
  }

  /**
   * Obtiene la lista de códigos de permisos asignados a un rol específico.
   */
  async obtenerPermisosDeRol(rolId: string): Promise<string[]> {
    if (!rolId || !z.string().uuid().safeParse(rolId).success) {
      return [];
    }

    const permisos = await db
      .selectFrom("rol_permiso")
      .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
      .select("permiso.codigo")
      .where("rol_permiso.rol_id", "=", rolId)
      .execute();

    return permisos.map((p) => p.codigo);
  }

  /**
   * Obtiene un usuario con su rol y la lista completa de códigos de permisos asignados.
   */
  async obtenerUsuarioCompletoConPermisos(
    usuarioId: string
  ): Promise<UsuarioActivoDTO | null> {
    if (!usuarioId || !z.string().uuid().safeParse(usuarioId).success) {
      return null;
    }

    const usuario = await db
      .selectFrom("usuario")
      .innerJoin("rol", "rol.id", "usuario.rol_id")
      .leftJoin("cuadrante", "cuadrante.id", "usuario.cuadrante_id")
      .select([
        "usuario.id",
        "usuario.rut",
        "usuario.nombre",
        "usuario.email",
        "usuario.activo",
        "usuario.cuadrante_id",
        "cuadrante.nombre as cuadrante_nombre",
        "rol.id as rol_id",
        "rol.nombre as rol_nombre",
        "rol.codigo as rol_codigo",
        "rol.es_global as rol_es_global",
      ])
      .where("usuario.id", "=", usuarioId)
      .executeTakeFirst();

    if (!usuario) {
      return null;
    }

    let codigosPermisos: string[] = [];
    if (usuario.rol_nombre === "Administrador") {
      const todos = await db.selectFrom("permiso").select("codigo").execute();
      codigosPermisos = todos.map((p) => p.codigo);
    } else {
      codigosPermisos = await this.obtenerPermisosDeRol(usuario.rol_id);
    }

    const unidad = await this.obtenerUnidadOperativaDeUsuario(
      usuario.id,
      usuario.rol_codigo
    );

    return {
      id: usuario.id,
      rut: usuario.rut,
      nombre: usuario.nombre,
      email: usuario.email,
      activo: Boolean(usuario.activo),
      cuadranteId: usuario.cuadrante_id,
      cuadranteNombre: usuario.cuadrante_nombre ?? null,
      rol: {
        id: usuario.rol_id,
        nombre: usuario.rol_nombre,
        codigo: usuario.rol_codigo ?? "",
        esAdmin: usuario.rol_nombre === "Administrador",
        esGlobal: Boolean(usuario.rol_es_global),
      },
      permisos: codigosPermisos,
      unidadId: unidad.unidadId,
      unidadNombre: unidad.unidadNombre,
      unidadActiva: unidad.unidadActiva,
    };
  }

  /**
   * Determina la unidad operativa (patrulla verificadora o cuadrilla) asignada al usuario
   * y evalúa si dicha unidad se encuentra activa o fue dada de baja mediante baja lógica.
   */
  async obtenerUnidadOperativaDeUsuario(
    usuarioId: string,
    rolCodigo?: string | null
  ): Promise<{
    unidadId: string | null;
    unidadNombre: string | null;
    unidadActiva?: boolean;
  }> {
    if (!usuarioId || !rolCodigo) {
      return { unidadId: null, unidadNombre: null };
    }

    const rolUpper = rolCodigo.trim().toUpperCase();

    // 1. Rol PATRULLA_VERIFICADORA (HU-85)
    if (rolUpper === "PATRULLA_VERIFICADORA") {
      // 1.1 Buscar si es líder de una patrulla activa
      const patrullaLiderActiva = await db
        .selectFrom("patrulla_verificadora")
        .select(["id", "nombre", "activo", "eliminado_en", "creado_en"])
        .where("usuario_lider_id", "=", usuarioId)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .orderBy("creado_en", "desc")
        .executeTakeFirst();

      if (patrullaLiderActiva) {
        return {
          unidadId: patrullaLiderActiva.id,
          unidadNombre: patrullaLiderActiva.nombre,
          unidadActiva: true,
        };
      }

      // 1.2 Buscar si es integrante de una patrulla activa
      const patrullaIntegranteActiva = await db
        .selectFrom("patrulla_personal as pp")
        .innerJoin("personal as p", "p.id", "pp.personal_id")
        .innerJoin("patrulla_verificadora as pv", "pv.id", "pp.patrulla_id")
        .select(["pv.id", "pv.nombre", "pv.activo", "pv.eliminado_en", "pp.asignado_en"])
        .where("p.usuario_id", "=", usuarioId)
        .where("pv.activo", "=", true)
        .where("pv.eliminado_en", "is", null)
        .orderBy("pp.asignado_en", "desc")
        .executeTakeFirst();

      if (patrullaIntegranteActiva) {
        return {
          unidadId: patrullaIntegranteActiva.id,
          unidadNombre: patrullaIntegranteActiva.nombre,
          unidadActiva: true,
        };
      }

      // 1.3 Si no hay activa, buscar última patrulla asociada (baja lógica / inactiva)
      const patrullaLiderHistorica = await db
        .selectFrom("patrulla_verificadora")
        .select(["id", "nombre", "activo", "eliminado_en", "creado_en"])
        .where("usuario_lider_id", "=", usuarioId)
        .orderBy("creado_en", "desc")
        .executeTakeFirst();

      const patrullaIntegranteHistorica = await db
        .selectFrom("patrulla_personal as pp")
        .innerJoin("personal as p", "p.id", "pp.personal_id")
        .innerJoin("patrulla_verificadora as pv", "pv.id", "pp.patrulla_id")
        .select(["pv.id", "pv.nombre", "pv.activo", "pv.eliminado_en", "pp.asignado_en"])
        .where("p.usuario_id", "=", usuarioId)
        .orderBy("pp.asignado_en", "desc")
        .executeTakeFirst();

      const patrullaHistorica = patrullaLiderHistorica || patrullaIntegranteHistorica;

      if (patrullaHistorica) {
        return {
          unidadId: patrullaHistorica.id,
          unidadNombre: patrullaHistorica.nombre,
          unidadActiva: false,
        };
      }

      return {
        unidadId: null,
        unidadNombre: null,
        unidadActiva: false,
      };
    }

    // 2. Rol DELEGADO_CUADRILLA (HU-82)
    if (rolUpper === "DELEGADO_CUADRILLA") {
      // 2.1 Buscar si es delegado de cuadrilla activa
      const cuadrillaDelegadoActiva = await db
        .selectFrom("cuadrilla")
        .select(["id", "nombre", "activo", "eliminado_en", "creado_en"])
        .where("usuario_delegado_id", "=", usuarioId)
        .where("activo", "=", true)
        .where("eliminado_en", "is", null)
        .orderBy("creado_en", "desc")
        .executeTakeFirst();

      if (cuadrillaDelegadoActiva) {
        return {
          unidadId: cuadrillaDelegadoActiva.id,
          unidadNombre: cuadrillaDelegadoActiva.nombre,
          unidadActiva: true,
        };
      }

      // 2.2 Buscar si es integrante de cuadrilla activa
      const cuadrillaIntegranteActiva = await db
        .selectFrom("cuadrilla_personal as cp")
        .innerJoin("personal as p", "p.id", "cp.personal_id")
        .innerJoin("cuadrilla as c", "c.id", "cp.cuadrilla_id")
        .select(["c.id", "c.nombre", "c.activo", "c.eliminado_en", "cp.asignado_en"])
        .where("p.usuario_id", "=", usuarioId)
        .where("cp.activo", "=", true)
        .where("cp.desvinculado_en", "is", null)
        .where("c.activo", "=", true)
        .where("c.eliminado_en", "is", null)
        .orderBy("cp.asignado_en", "desc")
        .executeTakeFirst();

      if (cuadrillaIntegranteActiva) {
        return {
          unidadId: cuadrillaIntegranteActiva.id,
          unidadNombre: cuadrillaIntegranteActiva.nombre,
          unidadActiva: true,
        };
      }

      // 2.3 Si no hay activa, buscar última cuadrilla histórica
      const cuadrillaDelegadoHistorica = await db
        .selectFrom("cuadrilla")
        .select(["id", "nombre", "activo", "eliminado_en", "creado_en"])
        .where("usuario_delegado_id", "=", usuarioId)
        .orderBy("creado_en", "desc")
        .executeTakeFirst();

      const cuadrillaIntegranteHistorica = await db
        .selectFrom("cuadrilla_personal as cp")
        .innerJoin("personal as p", "p.id", "cp.personal_id")
        .innerJoin("cuadrilla as c", "c.id", "cp.cuadrilla_id")
        .select(["c.id", "c.nombre", "c.activo", "c.eliminado_en", "cp.asignado_en"])
        .where("p.usuario_id", "=", usuarioId)
        .orderBy("cp.asignado_en", "desc")
        .executeTakeFirst();

      const cuadrillaHistorica = cuadrillaDelegadoHistorica || cuadrillaIntegranteHistorica;

      if (cuadrillaHistorica) {
        return {
          unidadId: cuadrillaHistorica.id,
          unidadNombre: cuadrillaHistorica.nombre,
          unidadActiva: false,
        };
      }

      return {
        unidadId: null,
        unidadNombre: null,
        unidadActiva: false,
      };
    }

    // Roles no operacionales en terreno
    return {
      unidadId: null,
      unidadNombre: null,
    };
  }

  /**
   * Agrupa las filas planas resultantes del JOIN en estructuras jerárquicas de perfiles y permisos.
   */
  private agruparRolesConPermisos(rows: RolConPermisoRaw[]): RolItemDTO[] {
    const rolesMap = new Map<string, RolItemDTO>();

    for (const row of rows) {
      let rolItem = rolesMap.get(row.rol_id);

      if (!rolItem) {
        rolItem = {
          id: row.rol_id,
          nombre: row.rol_nombre,
          descripcion: row.rol_descripcion,
          activo: Boolean(row.rol_activo),
          esSistema: Boolean(row.rol_es_sistema),
          esGlobal: Boolean(row.rol_es_global),
          cantidadPermisos: 0,
          permisos: [],
          creadoEn: new Date(row.rol_creado_en).toISOString(),
          actualizadoEn: new Date(row.rol_actualizado_en).toISOString(),
        };
        rolesMap.set(row.rol_id, rolItem);
      }

      if (row.permiso_id && row.permiso_codigo && row.permiso_nombre && row.permiso_modulo) {
        const permisoDTO: PermisoAsignadoDTO = {
          id: row.permiso_id,
          codigo: row.permiso_codigo,
          nombre: row.permiso_nombre,
          descripcion: row.permiso_descripcion,
          modulo: row.permiso_modulo,
          asignadoEn: row.permiso_asignado_en
            ? new Date(row.permiso_asignado_en).toISOString()
            : new Date().toISOString(),
          asignadoPorId: row.permiso_asignado_por_id,
        };

        rolItem.permisos.push(permisoDTO);
      }
    }

    // Actualizar cantidad de permisos calculada
    for (const rol of rolesMap.values()) {
      rol.cantidadPermisos = rol.permisos.length;
    }

    return Array.from(rolesMap.values());
  }

  /**
   * Obtiene un usuario por correo o RUT con sus credenciales, estado y datos de bloqueo para el proceso de login.
   */
  async obtenerUsuarioParaLogin(
    identificador: string
  ): Promise<UsuarioLoginRaw | null> {
    const idLimpio = identificador.trim().toLowerCase();
    const rutNormalizado = identificador.includes("@")
      ? identificador.trim().toUpperCase()
      : validarRutChileno(identificador)
        ? normalizarRutChileno(identificador)
        : identificador.trim().replace(/[\.\s]/g, "").toUpperCase();

    const row = await db
      .selectFrom("usuario")
      .innerJoin("rol", "rol.id", "usuario.rol_id")
      .leftJoin("cuadrante", "cuadrante.id", "usuario.cuadrante_id")
      .select([
        "usuario.id",
        "usuario.rut",
        "usuario.nombre",
        "usuario.email",
        "usuario.password_hash",
        "usuario.activo",
        "usuario.intentos_fallidos",
        "usuario.bloqueado_hasta",
        "usuario.cuadrante_id",
        "usuario.token_version",
        "cuadrante.nombre as cuadrante_nombre",
        "rol.id as rol_id",
        "rol.nombre as rol_nombre",
        "rol.codigo as rol_codigo",
        "rol.es_global as rol_es_global",
      ])
      .where((eb) =>
        eb.or([
          eb(sql<string>`LOWER(usuario.email)`, "=", idLimpio),
          eb("usuario.rut", "=", rutNormalizado),
          eb(sql<string>`REPLACE(UPPER(usuario.rut), '.', '')`, "=", rutNormalizado),
        ])
      )
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      rut: row.rut,
      nombre: row.nombre ?? "",
      email: row.email,
      password_hash: row.password_hash ?? "",
      activo: Boolean(row.activo),
      intentos_fallidos: Number(row.intentos_fallidos ?? 0),
      bloqueado_hasta: row.bloqueado_hasta ? new Date(row.bloqueado_hasta) : null,
      cuadrante_id: row.cuadrante_id ?? null,
      cuadrante_nombre: row.cuadrante_nombre ?? null,
      rol_id: row.rol_id,
      rol_nombre: row.rol_nombre,
      rol_codigo: row.rol_codigo ?? "",
      rol_es_global: Boolean(row.rol_es_global),
      token_version: Number(row.token_version ?? 1),
    };
  }

  /**
   * Registra un intento de inicio de sesión fallido e incrementa el contador, actualizando además la fecha de bloqueo si corresponde.
   */
  async registrarIntentoFallido(
    usuarioId: string,
    nuevosIntentos: number,
    bloquearHasta: Date | null
  ): Promise<void> {
    await db
      .updateTable("usuario")
      .set({
        intentos_fallidos: nuevosIntentos,
        bloqueado_hasta: bloquearHasta,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", usuarioId)
      .execute();
  }

  /**
   * Incrementa atómicamente los intentos fallidos bajo bloqueo pesimista (.forUpdate)
   * evitando condiciones de carrera en ataques concurrentes de fuerza bruta.
   */
  async registrarIntentoFallidoAtomico(
    usuarioId: string,
    maxIntentos: number,
    bloqueoMinutos: number
  ): Promise<{ intentos: number; bloqueadoHasta: Date | null }> {
    return await db.transaction().execute(async (trx) => {
      const fila = await trx
        .selectFrom("usuario")
        .select(["intentos_fallidos"])
        .where("id", "=", usuarioId)
        .forUpdate()
        .executeTakeFirst();

      const nuevosIntentos = Number(fila?.intentos_fallidos ?? 0) + 1;
      const bloqueadoHasta =
        nuevosIntentos >= maxIntentos
          ? new Date(Date.now() + bloqueoMinutos * 60 * 1000)
          : null;

      await trx
        .updateTable("usuario")
        .set({
          intentos_fallidos: nuevosIntentos,
          bloqueado_hasta: bloqueadoHasta,
          actualizado_en: sql`CURRENT_TIMESTAMP`,
        })
        .where("id", "=", usuarioId)
        .execute();

      return { intentos: nuevosIntentos, bloqueadoHasta };
    });
  }

  /**
   * Crea un nuevo rol en la base de datos y le asigna sus permisos iniciales en una transacción atómica.
   */
  async crearRol(datos: {
    codigo: string;
    nombre: string;
    descripcion: string | null;
    esGlobal?: boolean;
    permisoIds: string[];
    asignadoPorId: string;
  }): Promise<string> {
    return await db.transaction().execute(async (trx) => {
      const existenteNombre = await trx
        .selectFrom("rol")
        .select("id")
        .where(sql`LOWER(nombre)`, "=", datos.nombre.trim().toLowerCase())
        .executeTakeFirst();

      if (existenteNombre) {
        throw new ConflictError(`Ya existe un rol con el nombre '${datos.nombre.trim()}'.`);
      }

      const existenteCodigo = await trx
        .selectFrom("rol")
        .select("id")
        .where(sql`UPPER(codigo)`, "=", datos.codigo.trim().toUpperCase())
        .executeTakeFirst();

      if (existenteCodigo) {
        throw new ConflictError(`Ya existe un rol con el código '${datos.codigo.trim().toUpperCase()}'.`);
      }

      const idsUnicos = Array.from(new Set(datos.permisoIds));
      if (idsUnicos.length > 0) {
        const permisosExistentes = await trx
          .selectFrom("permiso")
          .select("id")
          .where("id", "in", idsUnicos)
          .execute();

        if (permisosExistentes.length !== idsUnicos.length) {
          const existentesSet = new Set(permisosExistentes.map((p) => p.id));
          const noEncontrados = idsUnicos.filter((id) => !existentesSet.has(id));
          throw new BadRequestError(
            `Uno o más permisos especificados no existen en el sistema: ${noEncontrados.join(", ")}`
          );
        }
      }

      const nuevoRol = await trx
        .insertInto("rol")
        .values({
          codigo: datos.codigo.trim().toUpperCase(),
          nombre: datos.nombre.trim(),
          descripcion: datos.descripcion ? datos.descripcion.trim() : null,
          activo: true,
          es_sistema: false,
          es_global: Boolean(datos.esGlobal),
          creado_en: new Date(),
          actualizado_en: new Date(),
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      if (idsUnicos.length > 0) {
        await trx
          .insertInto("rol_permiso")
          .values(
            idsUnicos.map((permisoId) => ({
              rol_id: nuevoRol.id,
              permiso_id: permisoId,
              asignado_por_id: datos.asignadoPorId,
              asignado_en: new Date(),
            }))
          )
          .execute();
      }

      return nuevoRol.id;
    });
  }

  /**
   * Elimina un rol de la base de datos.
   * El único rol protegido contra eliminación es el perfil de Administrador.
   * Impide la eliminación si existen usuarios asignados al rol.
   */
  async eliminarRol(rolId: string): Promise<{ id: string; nombre: string }> {
    return await db.transaction().execute(async (trx) => {
      const rol = await trx
        .selectFrom("rol")
        .select(["id", "nombre", "codigo"])
        .where("id", "=", rolId)
        .forUpdate()
        .executeTakeFirst();

      if (!rol) {
        throw new NotFoundError(`Perfil con ID '${rolId}' no encontrado.`);
      }

      const esAdministrador =
        rol.nombre.trim().toLowerCase() === "administrador" ||
        rol.codigo?.trim().toUpperCase() === "ADMIN" ||
        rol.codigo?.trim().toUpperCase() === "ADMINISTRADOR";

      if (esAdministrador) {
        throw new ForbiddenError(
          "No se puede eliminar el perfil de Administrador del sistema."
        );
      }

      const conteoUsuarios = await trx
        .selectFrom("usuario")
        .select(sql<number>`COUNT(*)::int`.as("total"))
        .where("rol_id", "=", rolId)
        .executeTakeFirst();

      const totalUsuarios = Number(conteoUsuarios?.total ?? 0);
      if (totalUsuarios > 0) {
        throw new ConflictError(
          `No se puede eliminar el rol '${rol.nombre}' porque tiene ${totalUsuarios} usuario(s) asignado(s). Reasigne los usuarios antes de eliminar.`
        );
      }

      await trx.deleteFrom("rol_permiso").where("rol_id", "=", rolId).execute();
      await trx.deleteFrom("rol").where("id", "=", rolId).execute();

      return { id: rol.id, nombre: rol.nombre };
    });
  }

  /**
   * Actualiza el alcance territorial (`es_global`) de un rol personalizado.
   * - De territorial a global (`true`): desvincula el cuadrante de sus usuarios y fichas de personal.
   * - De global a territorial (`false`): exige `cuadranteIdPorDefecto` si existen usuarios sin cuadrante.
   */
  async actualizarAlcanceRol(
    rolId: string,
    datos: { esGlobal: boolean; cuadranteIdPorDefecto?: string }
  ): Promise<{ id: string; nombre: string; usuariosActualizados: number }> {
    return await db.transaction().execute(async (trx) => {
      const rol = await trx
        .selectFrom("rol")
        .select(["id", "nombre", "es_sistema", "es_global"])
        .where("id", "=", rolId)
        .forUpdate()
        .executeTakeFirst();

      if (!rol) {
        throw new NotFoundError(`Perfil con ID '${rolId}' no encontrado.`);
      }

      if (rol.es_sistema) {
        throw new ForbiddenError(
          "No se puede modificar el alcance territorial de un rol del sistema."
        );
      }

      if (Boolean(rol.es_global) === datos.esGlobal) {
        return { id: rol.id, nombre: rol.nombre, usuariosActualizados: 0 };
      }

      let usuariosActualizados = 0;

      if (datos.esGlobal) {
        await trx
          .updateTable("rol")
          .set({ es_global: true, actualizado_en: new Date() })
          .where("id", "=", rolId)
          .execute();

        const usuariosModificados = await trx
          .updateTable("usuario")
          .set({ cuadrante_id: null, actualizado_en: new Date() })
          .where("rol_id", "=", rolId)
          .where("cuadrante_id", "is not", null)
          .returning("id")
          .execute();

        usuariosActualizados = usuariosModificados.length;

        const subQueryUsuariosRol = trx
          .selectFrom("usuario")
          .select("id")
          .where("rol_id", "=", rolId);

        await trx
          .updateTable("personal")
          .set({ cuadrante_id: null })
          .where("usuario_id", "in", subQueryUsuariosRol)
          .where("cuadrante_id", "is not", null)
          .execute();
      } else {
        const conteoSinCuadrante = await trx
          .selectFrom("usuario")
          .select(sql<number>`COUNT(*)::int`.as("total"))
          .where("rol_id", "=", rolId)
          .where("cuadrante_id", "is", null)
          .executeTakeFirst();

        const usuariosSinCuadrante = Number(conteoSinCuadrante?.total ?? 0);

        if (usuariosSinCuadrante > 0) {
          if (!datos.cuadranteIdPorDefecto) {
            throw new ConflictError(
              `El rol '${rol.nombre}' tiene ${usuariosSinCuadrante} usuario(s) sin cuadrante asignado. Seleccione un cuadrante por defecto para completar el cambio.`,
              "USUARIOS_SIN_CUADRANTE",
              { usuariosSinCuadrante }
            );
          }

          const cuadrante = await trx
            .selectFrom("cuadrante")
            .select(["id", "activo"])
            .where("id", "=", datos.cuadranteIdPorDefecto)
            .executeTakeFirst();

          if (!cuadrante) {
            throw new NotFoundError("El cuadrante por defecto especificado no existe.");
          }

          if (!cuadrante.activo) {
            throw new BadRequestError("El cuadrante por defecto especificado se encuentra inactivo.");
          }

          const usuariosAsignados = await trx
            .updateTable("usuario")
            .set({ cuadrante_id: datos.cuadranteIdPorDefecto, actualizado_en: new Date() })
            .where("rol_id", "=", rolId)
            .where("cuadrante_id", "is", null)
            .returning("id")
            .execute();

          usuariosActualizados = usuariosAsignados.length;

          if (usuariosAsignados.length > 0) {
            await trx
              .updateTable("personal")
              .set({ cuadrante_id: datos.cuadranteIdPorDefecto })
              .where(
                "usuario_id",
                "in",
                usuariosAsignados.map((u) => u.id)
              )
              .where("cuadrante_id", "is", null)
              .execute();
          }
        }

        await trx
          .updateTable("rol")
          .set({ es_global: false, actualizado_en: new Date() })
          .where("id", "=", rolId)
          .execute();
      }

      return { id: rol.id, nombre: rol.nombre, usuariosActualizados };
    });
  }

  /**
   * Registra un inicio de sesión exitoso, reiniciando contadores de fallos y actualizando la marca temporal de último acceso.
   */
  async registrarLoginExitoso(usuarioId: string): Promise<void> {
    await db
      .updateTable("usuario")
      .set({
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        ultimo_acceso: sql`CURRENT_TIMESTAMP`,
        actualizado_en: sql`CURRENT_TIMESTAMP`,
      })
      .where("id", "=", usuarioId)
      .execute();
  }
}

export const seguridadRepository = new SeguridadRepository();
