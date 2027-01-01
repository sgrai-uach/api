import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { db } from "../../src/lib/db";
import {
  calcularDvRut,
  normalizarRutChileno,
  normalizarTelefonoSiValido,
  validarRutChileno,
} from "../../src/lib/shared/chilean-formats";

export { db, sql };

/**
 * Normaliza un RUT chileno para seeds al formato canónico 'XXXXXXXX-Y'
 * (sin puntos, DV en mayúscula y dígito verificador Módulo 11 válido).
 */
export function normalizarRutSeed(rut: string): string {
  const limpio = rut.trim().replace(/[.-]/g, "").toUpperCase();
  if (limpio.length < 2) return limpio;
  if (validarRutChileno(rut)) {
    return normalizarRutChileno(rut);
  }
  const cuerpo = limpio.slice(0, -1).replace(/^0+/, "") || "1";
  if (/^\d{1,8}$/.test(cuerpo)) {
    return `${cuerpo}-${calcularDvRut(cuerpo)}`;
  }
  return `${cuerpo}-${limpio.slice(-1)}`;
}

/** Hash bcrypt de la contraseña institucional de desarrollo `Valdivia2026!`. */
export const HASH_VALDIVIA_2026 =
  "$2b$10$dMlhpX4QFpPonWcTHVNo0usyfRLusunVKj6LsxLc9PaZ9JZkN5asm";

export const USUARIOS_INSTITUCIONALES = {
  admin: "00000000-0000-4000-8000-000000000001",
  callcenter: "00000000-0000-4000-8000-000000000002",
  encargado: "00000000-0000-4000-8000-000000000003",
  supervisor: "00000000-0000-4000-8000-000000000010",
} as const;

export const ROLES = {
  admin: "20000000-0000-4000-8000-000000000001",
  patrullaVerificadora: "20000000-0000-4000-8000-000000000004",
  capatazCuadrilla: "20000000-0000-4000-8000-000000000005",
  delegadoCuadrilla: "20000000-0000-4000-8000-000000000005",
  brigadista: "20000000-0000-4000-8000-000000000009",
} as const;

export type SeedProfile = "all" | "base";

export interface SeedCliOptions {
  /** Perfil de sembrado: "all" (base + fixtures QA) o "base" (solo datos operativos limpios). */
  profile: SeedProfile;
  /** Permite ejecutar seeds en NODE_ENV=production solo si se pasa explícitamente --force-production. */
  forceProduction: boolean;
  /** Si se indica, solo se ejecutan estos módulos. */
  only: string[] | null;
  /** Si se indica, se omiten estos módulos. */
  skip: string[];
  /** Limpia los fixtures QA antes de sembrar. */
  clean: boolean;
  /** Ejecuta el sembrador REST aleatorio (requiere API levantada). */
  random: boolean;
  help: boolean;
}

/**
 * Parseo simple de argumentos del orquestador de seeds.
 *
 * Ejemplos:
 *   npm run seed
 *   npm run seed -- --only=h38
 *   npm run seed -- --only=h21,h38 --clean
 *   npm run seed -- --skip=estados
 *   npm run seed -- --random
 */
export function parseSeedArgs(argv: string[] = process.argv.slice(2)): SeedCliOptions {
  const options: SeedCliOptions = {
    profile: "all",
    forceProduction: false,
    only: null,
    skip: [],
    clean: false,
    random: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === "--clean") {
      options.clean = true;
      continue;
    }
    if (arg === "--force-production") {
      options.forceProduction = true;
      continue;
    }
    if (arg === "--profile=base") {
      options.profile = "base";
      continue;
    }
    if (arg === "--profile=all") {
      options.profile = "all";
      continue;
    }
    if (arg === "--random") {
      options.random = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg.startsWith("--only=")) {
      options.only = arg
        .slice("--only=".length)
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      continue;
    }
    if (arg.startsWith("--skip=")) {
      options.skip = arg
        .slice("--skip=".length)
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      continue;
    }
  }

  return options;
}

/**
 * Bloquea la ejecución accidental de seeds cuando NODE_ENV === "production",
 * salvo que se indique explícitamente --force-production.
 */
export function verificarEntornoSeedPermitido(
  forceProduction: boolean,
  nodeEnv: string | undefined = process.env.NODE_ENV
): void {
  if (nodeEnv === "production" && !forceProduction) {
    throw new Error(
      "Bloqueado: los seeds de desarrollo/QA no deben ejecutarse con NODE_ENV=production. " +
        "Si realmente deseas sembrar este entorno, agrega --force-production."
    );
  }
}

/** Resuelve una cuadrante por su código institucional (ej. CUA_SUR). */
export async function resolverCuadrante(codigo: string): Promise<{ id: string; nombre: string }> {
  const cuadrante = await db
    .selectFrom("cuadrante")
    .select(["id", "nombre"])
    .where("codigo", "=", codigo)
    .executeTakeFirst();

  if (!cuadrante) {
    throw new Error(
      `No se encontró la cuadrante '${codigo}'. Ejecute 'npm run db:migrate' para cargar los catálogos base.`
    );
  }
  return cuadrante;
}

/** Resuelve un rol por su código (ej. PATRULLA_VERIFICADORA). */
export async function resolverRol(codigo: string): Promise<{ id: string; codigo: string }> {
  const rol = await db
    .selectFrom("rol")
    .select(["id", "codigo"])
    .where("codigo", "=", codigo)
    .executeTakeFirst();

  if (!rol) {
    throw new Error(
      `No se encontró el rol '${codigo}'. Ejecute 'npm run db:migrate' para cargar los catálogos base.`
    );
  }
  return { id: rol.id, codigo: rol.codigo ?? codigo };
}

/** Resuelve un usuario institucional por correo. */
export async function resolverUsuario(email: string): Promise<{ id: string }> {
  const usuario = await db
    .selectFrom("usuario")
    .select(["id"])
    .where("email", "=", email)
    .executeTakeFirst();

  if (!usuario) {
    throw new Error(
      `No se encontró el usuario '${email}'. Ejecute 'npm run db:seed -- --only=usuarios-base' (o 'npm run db:seed') para cargar los usuarios base.`
    );
  }
  return usuario;
}

export interface UsuarioSeed {
  /** ID preferido; si ya pertenece a otra identidad se generará un UUID nuevo. */
  id: string;
  rut: string;
  nombres: string;
  apellidos: string;
  email: string;
  rolId: string;
  cuadranteId: string | null;
  passwordHash?: string | null;
  telefono?: string | null;
  activo?: boolean;
  estadoOperativo?: string;
}

/**
 * Upsert idempotente de un usuario de seed.
 *
 * Resuelve primero por email y luego por RUT para no duplicar personas cuando
 * distintos módulos usan IDs fijos diferentes. Si el ID preferido ya pertenece
 * a otra identidad, genera un UUID nuevo para evitar colisiones de clave primaria.
 */
export async function upsertUsuarioSeed(usuario: UsuarioSeed): Promise<string> {
  const rutCanonico = normalizarRutSeed(usuario.rut);
  const telefonoCanonico = usuario.telefono
    ? normalizarTelefonoSiValido(usuario.telefono)
    : null;

  const porEmail = await db
    .selectFrom("usuario")
    .select(["id", "email", "rut"])
    .where("email", "=", usuario.email)
    .executeTakeFirst();

  const porRut = await db
    .selectFrom("usuario")
    .select(["id", "email", "rut"])
    .where("rut", "in", [rutCanonico, usuario.rut])
    .executeTakeFirst();

  if (porEmail && porRut && porEmail.id !== porRut.id) {
    throw new Error(
      `Identidad de seed inconsistente: el email '${usuario.email}' y el RUT '${rutCanonico}' ` +
        `pertenecen a usuarios distintos (${porEmail.id} y ${porRut.id}).`
    );
  }

  const existente = porEmail ?? porRut;

  if (existente) {
    await sql`
      UPDATE usuario SET
        rut = ${rutCanonico},
        nombres = ${usuario.nombres},
        apellidos = ${usuario.apellidos},
        email = ${usuario.email},
        rol_id = ${usuario.rolId},
        cuadrante_id = ${usuario.cuadranteId},
        password_hash = COALESCE(${usuario.passwordHash ?? null}, password_hash),
        telefono = COALESCE(${telefonoCanonico}, telefono),
        activo = ${usuario.activo ?? true},
        estado_operativo = ${usuario.estadoOperativo ?? "disponible"}
      WHERE id = ${existente.id}::uuid
    `.execute(db);
    return existente.id;
  }

  const porId = await db
    .selectFrom("usuario")
    .select(["id"])
    .where("id", "=", usuario.id)
    .executeTakeFirst();

  const idFinal = porId ? randomUUID() : usuario.id;

  await sql`
    INSERT INTO usuario (
      id, rut, nombres, apellidos, email, rol_id, cuadrante_id,
      password_hash, telefono, activo, estado_operativo
    )
    VALUES (
      ${idFinal}::uuid,
      ${rutCanonico},
      ${usuario.nombres},
      ${usuario.apellidos},
      ${usuario.email},
      ${usuario.rolId}::uuid,
      ${usuario.cuadranteId}::uuid,
      ${usuario.passwordHash ?? HASH_VALDIVIA_2026},
      ${telefonoCanonico},
      ${usuario.activo ?? true},
      ${usuario.estadoOperativo ?? "disponible"}
    )
    ON CONFLICT (id) DO UPDATE SET
      rut = EXCLUDED.rut,
      nombres = EXCLUDED.nombres,
      apellidos = EXCLUDED.apellidos,
      email = EXCLUDED.email,
      rol_id = EXCLUDED.rol_id,
      cuadrante_id = EXCLUDED.cuadrante_id,
      password_hash = COALESCE(EXCLUDED.password_hash, usuario.password_hash),
      telefono = COALESCE(EXCLUDED.telefono, usuario.telefono),
      activo = EXCLUDED.activo,
      estado_operativo = EXCLUDED.estado_operativo
  `.execute(db);

  return idFinal;
}

/** Resuelve un tipo de incidente por coincidencia parcial de nombre. */
export async function resolverTipoIncidente(
  ...candidatos: string[]
): Promise<{ id: string; nombre: string }> {
  const tipos = await db
    .selectFrom("tipo_incidente")
    .select(["id", "nombre"])
    .execute();

  for (const candidato of candidatos) {
    const normalizado = candidato.toLowerCase();
    const encontrado = tipos.find((t) => t.nombre.toLowerCase().includes(normalizado));
    if (encontrado) return encontrado;
  }

  if (tipos[0]) return tipos[0];

  throw new Error(
    "No hay tipos de incidente cargados. Ejecute 'npm run db:migrate' para cargar los catálogos base."
  );
}

/** Resuelve una fuente de incidente por nombre exacto. */
export async function resolverFuenteIncidente(nombre: string): Promise<{ id: string; nombre: string }> {
  const fuente = await db
    .selectFrom("fuente_incidente")
    .select(["id", "nombre"])
    .where("nombre", "=", nombre)
    .executeTakeFirst();

  if (!fuente) {
    throw new Error(
      `No se encontró la fuente de incidente '${nombre}'. Ejecute 'npm run db:migrate' para cargar los catálogos base.`
    );
  }
  return fuente;
}

/**
 * Verifica que la base de datos tenga el esquema mínimo requerido por los seeds.
 * Evita errores crípticos cuando faltan migraciones.
 */
export async function preflightSchema(): Promise<void> {
  const requeridos: Array<[string, string]> = [
    ["patrulla_verificadora", "codigo"],
    ["patrulla_verificadora", "activo"],
    ["patrulla_verificadora", "eliminado_en"],
    ["patrulla_verificadora", "vehiculo_id"],
    ["cuadrilla", "activo"],
    ["cuadrilla", "actualizado_por_id"],
    ["cuadrilla", "actualizado_en"],
    ["cuadrilla_recurso", "activo"],
    ["cuadrilla_personal", "activo"],
    ["reporte_terreno", "version_reporte"],
    ["reporte_terreno", "es_rectificacion"],
    ["reporte_terreno", "prioridad_sugerida"],
    ["reporte_terreno", "prioridad_asignada"],
    ["reporte_terreno", "justificacion_prioridad"],
    ["reporte_terreno", "detalles_evaluacion"],
    ["recuperacion_recurso", "mision_id"],
    ["mision_hito", "descripcion"],
    ["incidente", "prioridad_sugerida"],
    ["incidente", "justificacion_prioridad"],
    ["evento_asistencia_social", "fecha_cierre"],
    ["evento_asistencia_social", "observaciones_cierre"],
    // Migraciones 081–088
    ["usuario", "cuadrante_id"],
    ["usuario", "token_version"],
    ["usuario", "debe_cambiar_contrasena"],
    ["incidente", "derivado_cuadrante_en"],
    ["incidente", "derivado_por_id"],
    ["incidente", "prioridad_base"],
    ["incidente", "puntaje_prioridad_base"],
    ["incidente", "datos_grupo_familiar"],
    ["incidente", "referencia_ubicacion"],
    ["aviso_incidente", "prioridad_base"],
    ["aviso_incidente", "datos_grupo_familiar"],
    ["aviso_incidente", "referencia_ubicacion"],
    ["incidente_relacion", "tipo_relacion"],
    ["recurso", "clase"],
    ["recurso", "tipo_recurso"],
    ["evento_prevencion", "es_compromiso_cogrid"],
    ["evento_prevencion", "estado_compromiso_cogrid"],
    // Migraciones 089–092
    ["cuadrante", "color"],
    ["cuadrante", "textura"],
    ["auditoria_seguridad", "modulo"],
    ["auditoria_seguridad", "accion"],
    ["auditoria_seguridad", "entidad_tipo"],
    ["auditoria_seguridad", "entidad_id"],
    ["auditoria_seguridad", "entidad_nombre"],
    ["auditoria_seguridad", "resumen"],
    ["evento_asistencia_social", "datos_fibe"],
    // Migración 093
    ["rol", "es_global"],
    // Migraciones 094–095
    ["permiso_implicacion", "permiso_padre_id"],
    ["cuadrilla_recurso", "asignacion_temporal_id"],
    ["solicitud_apoyo_recurso", "codigo"],
    ["asignacion_temporal_recurso", "estado"],
    ["notificacion_operativa", "tipo"],
  ];

  const resultado = await sql<{ table_name: string; column_name: string }>`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
  `.execute(db);

  const existentes = new Set(
    resultado.rows.map((fila) => `${fila.table_name}.${fila.column_name}`)
  );

  const faltantes = requeridos
    .map(([tabla, columna]) => `${tabla}.${columna}`)
    .filter((clave) => !existentes.has(clave));

  if (faltantes.length > 0) {
    throw new Error(
      `Faltan columnas requeridas por los seeds: ${faltantes.join(", ")}. ` +
        "Ejecute 'npm run db:migrate' antes de sembrar."
    );
  }

  const rolLider = await db
    .selectFrom("rol")
    .select("id")
    .where("codigo", "=", "LIDER_CUADRANTE")
    .executeTakeFirst();

  if (!rolLider) {
    throw new Error(
      "Falta el rol 'LIDER_CUADRANTE' en la tabla rol. Ejecute 'npm run db:migrate' antes de sembrar."
    );
  }

  const permisoAuditoria = await db
    .selectFrom("permiso")
    .select("id")
    .where("codigo", "=", "sistema:auditoria:leer")
    .executeTakeFirst();

  if (!permisoAuditoria) {
    throw new Error(
      "Falta el permiso 'sistema:auditoria:leer' en la tabla permiso. Ejecute 'npm run db:migrate' antes de sembrar."
    );
  }

  const permisosRequeridos = [
    "terreno:app:acceder",
    "asistencia_social:asignable",
    "solicitudes_apoyo:gestionar",
  ];
  const permisosEncontrados = await db
    .selectFrom("permiso")
    .select("codigo")
    .where("codigo", "in", permisosRequeridos)
    .execute();
  const codigosEncontrados = new Set(permisosEncontrados.map((p) => p.codigo));
  const permisosFaltantes = permisosRequeridos.filter(
    (codigo) => !codigosEncontrados.has(codigo)
  );
  if (permisosFaltantes.length > 0) {
    throw new Error(
      `Faltan permisos requeridos por los seeds: ${permisosFaltantes.join(", ")}. Ejecute 'npm run db:migrate' antes de sembrar.`
    );
  }
}

export interface PersonalSeedInput {
  id: string;
  usuarioId: string;
  cuadranteId: string | null;
  cargo?: string | null;
  especialidad?: string | null;
  disponibleTerreno?: boolean;
}

/**
 * Inserta o actualiza un registro de personal de forma idempotente por `usuario_id`.
 */
export async function upsertPersonalSeed(input: PersonalSeedInput): Promise<string> {
  const existente = await db
    .selectFrom("personal")
    .select("id")
    .where("usuario_id", "=", input.usuarioId)
    .executeTakeFirst();

  if (existente) {
    await db
      .updateTable("personal")
      .set({
        cuadrante_id: input.cuadranteId,
        cargo: input.cargo ?? null,
        especialidad: input.especialidad ?? null,
        disponible_terreno: input.disponibleTerreno ?? true,
      })
      .where("id", "=", existente.id)
      .execute();
    return existente.id;
  }

  await db
    .insertInto("personal")
    .values({
      id: input.id,
      usuario_id: input.usuarioId,
      cuadrante_id: input.cuadranteId,
      cargo: input.cargo ?? null,
      especialidad: input.especialidad ?? null,
      disponible_terreno: input.disponibleTerreno ?? true,
    })
    .onConflict((oc) =>
      oc.column("id").doUpdateSet({
        usuario_id: input.usuarioId,
        cuadrante_id: input.cuadranteId,
        cargo: input.cargo ?? null,
        especialidad: input.especialidad ?? null,
        disponible_terreno: input.disponibleTerreno ?? true,
      })
    )
    .execute();

  return input.id;
}

/**
 * Elimina referencias con ON DELETE RESTRICT sobre recurso(id) antes de borrar recursos de fixtures.
 */
export async function limpiarReferenciasRecursoSeed(
  executor: Pick<typeof db, "deleteFrom">,
  recursoIds: readonly string[]
): Promise<void> {
  if (recursoIds.length === 0) return;
  const ids = [...recursoIds];
  await executor.deleteFrom("asignacion_temporal_recurso").where("recurso_id", "in", ids).execute();
  await executor.deleteFrom("evento_prevencion_recurso").where("recurso_id", "in", ids).execute();
  await executor.deleteFrom("recuperacion_recurso").where("recurso_id", "in", ids).execute();
  await executor.deleteFrom("cuadrilla_recurso").where("recurso_id", "in", ids).execute();
}

/**
 * Elimina referencias con ON DELETE RESTRICT o vinculadas sobre incidente(id) antes de borrar incidentes de fixtures.
 */
export async function limpiarReferenciasIncidenteSeed(
  executor: Pick<typeof db, "deleteFrom">,
  incidenteIds: readonly string[]
): Promise<void> {
  if (incidenteIds.length === 0) return;
  const ids = [...incidenteIds];
  await executor.deleteFrom("asignacion_temporal_recurso").where("incidente_id", "in", ids).execute();
  await executor.deleteFrom("solicitud_apoyo_recurso").where("incidente_id", "in", ids).execute();
  await executor.deleteFrom("incidente_relacion").where("incidente_origen_id", "in", ids).execute();
  await executor.deleteFrom("incidente_relacion").where("incidente_destino_id", "in", ids).execute();
  await executor.deleteFrom("evento_asistencia_social").where("incidente_id", "in", ids).execute();
  await executor.deleteFrom("adjunto").where("incidente_id", "in", ids).execute();
}

/**
 * Recalcula el estado operativo de un recurso alineado con `calcularDisponibilidadOperativa`.
 */
export function recalcularEstadoRecursoSeed(
  esIndividual: boolean,
  cantidadInventario: number,
  cantidadEnUso: number,
  cantidadMinima = 0
): "DISPONIBLE" | "ASIGNADO" | "BAJO_STOCK" | "NO_DISPONIBLE" {
  if (cantidadInventario <= 0) {
    return "NO_DISPONIBLE";
  }
  if (esIndividual) {
    return cantidadEnUso >= cantidadInventario ? "ASIGNADO" : "DISPONIBLE";
  }
  const disponible = Math.max(0, cantidadInventario - cantidadEnUso);
  if (disponible <= 0 && cantidadEnUso > 0) {
    return "ASIGNADO";
  }
  if (cantidadMinima > 0 && disponible <= cantidadMinima) {
    return "BAJO_STOCK";
  }
  return "DISPONIBLE";
}

/** Utilidad para ejecutar SQL con placeholders de listas de UUID. */
export function listaUuids(valores: readonly string[]) {
  return sql.join(valores.map((valor) => sql`${valor}::uuid`));
}

/**
 * Sincroniza el alcance territorial (`es_global`) de los roles base y desvincula
 * cualquier cuadrante asignado a usuarios institucionales con rol global.
 */
export async function sincronizarRolesGlobalesBase(): Promise<void> {
  console.log("🌐 Sincronizando roles globales y limpiando cuadrantes en cuentas globales...");

  await sql`
    UPDATE rol
    SET es_global = true,
        actualizado_en = NOW()
    WHERE codigo IN ('ADMIN', 'SUPERVISOR', 'CALL_CENTER', 'ENCARGADO')
      AND es_global IS DISTINCT FROM true
  `.execute(db);

  await sql`
    UPDATE rol
    SET es_global = false,
        actualizado_en = NOW()
    WHERE codigo IN ('LIDER_CUADRANTE', 'PATRULLA_VERIFICADORA', 'CAPATAZ_CUADRILLA', 'ASISTENTE_SOCIAL', 'BRIGADISTA')
      AND es_global IS DISTINCT FROM false
  `.execute(db);

  await sql`
    UPDATE usuario u
    SET cuadrante_id = NULL,
        actualizado_en = NOW()
    FROM rol r
    WHERE u.rol_id = r.id
      AND r.es_global = true
      AND u.cuadrante_id IS NOT NULL
  `.execute(db);

  await sql`
    UPDATE personal p
    SET cuadrante_id = NULL,
        actualizado_en = NOW()
    FROM usuario u
    INNER JOIN rol r ON r.id = u.rol_id
    WHERE p.usuario_id = u.id
      AND r.es_global = true
      AND p.cuadrante_id IS NOT NULL
  `.execute(db);

  console.log("   ✅ Roles globales y usuarios transversales sincronizados.");
}
