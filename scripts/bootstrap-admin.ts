import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import bcrypt from "bcryptjs";
import { sql, type Kysely } from "kysely";
import { db as defaultDb, type Database } from "../src/lib/db";
import { PoliticaPasswordSchema } from "../src/modules/seguridad/schema";
import {
  normalizarRutChileno,
  normalizarTelefonoSiValido,
  validarRutChileno,
} from "../src/lib/shared/chilean-formats";

export interface BootstrapAdminEnv {
  BOOTSTRAP_ADMIN_EMAIL?: string;
  BOOTSTRAP_ADMIN_RUT?: string;
  BOOTSTRAP_ADMIN_PASSWORD?: string;
  BOOTSTRAP_ADMIN_NOMBRES?: string;
  BOOTSTRAP_ADMIN_APELLIDOS?: string;
  BOOTSTRAP_ADMIN_TELEFONO?: string;
  BOOTSTRAP_ADMIN_FORCE_PASSWORD_CHANGE?: string;
}

export interface BootstrapAdminDeps {
  db?: Kysely<Database>;
  env?: BootstrapAdminEnv;
  bcryptRounds?: number;
  logger?: Pick<Console, "log" | "warn" | "error">;
}

export interface BootstrapAdminResult {
  status: "created" | "already_exists";
  usuarioId?: string;
  email?: string;
}

const CONTRASEÑA_DEV_BLOQUEADA = "Valdivia2026!";

export async function bootstrapAdmin(
  deps: BootstrapAdminDeps = {}
): Promise<BootstrapAdminResult> {
  const db = deps.db ?? defaultDb;
  const env: BootstrapAdminEnv = deps.env ?? (process.env as BootstrapAdminEnv);
  const logger = deps.logger ?? console;
  const bcryptRounds = deps.bcryptRounds ?? (process.env.VITEST === "true" ? 10 : 12);

  // 1. Verificar rol ADMIN
  const rolAdmin = await db
    .selectFrom("rol")
    .select(["id", "codigo"])
    .where("codigo", "=", "ADMIN")
    .executeTakeFirst();

  if (!rolAdmin) {
    throw new Error(
      "No se encontró el rol 'ADMIN' en la tabla rol. Ejecute 'npm run db:migrate' antes de ejecutar bootstrap-admin."
    );
  }

  // 2. Idempotencia: si ya existe un ADMIN activo, no modificar ni crear otro
  const adminExistente = await db
    .selectFrom("usuario")
    .select(["id", "email"])
    .where("rol_id", "=", rolAdmin.id)
    .where("activo", "=", true)
    .executeTakeFirst();

  if (adminExistente) {
    logger.log(
      `[bootstrap-admin] Ya existe un administrador activo (${adminExistente.email}). No se realizaron cambios.`
    );
    return {
      status: "already_exists",
      usuarioId: adminExistente.id,
      email: adminExistente.email,
    };
  }

  // 3. Validar variables de entorno obligatorias
  const emailRaw = env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const rutRaw = env.BOOTSTRAP_ADMIN_RUT?.trim() ?? "";
  const password = env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
  const nombres = env.BOOTSTRAP_ADMIN_NOMBRES?.trim() || "Administrador";
  const apellidos = env.BOOTSTRAP_ADMIN_APELLIDOS?.trim() || "General";
  const telefonoRaw = env.BOOTSTRAP_ADMIN_TELEFONO?.trim();
  const forcePasswordChange = env.BOOTSTRAP_ADMIN_FORCE_PASSWORD_CHANGE !== "false";

  if (!emailRaw || !rutRaw || !password) {
    throw new Error(
      "Faltan variables obligatorias: BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_RUT y BOOTSTRAP_ADMIN_PASSWORD."
    );
  }

  if (!/^[a-zA-Z0-9._%+-]+@valdivia\.cl$/i.test(emailRaw)) {
    throw new Error(
      "BOOTSTRAP_ADMIN_EMAIL debe ser un correo institucional válido (@valdivia.cl)."
    );
  }

  if (!validarRutChileno(rutRaw)) {
    throw new Error("BOOTSTRAP_ADMIN_RUT no es un RUT chileno válido.");
  }
  const rutCanonico = normalizarRutChileno(rutRaw);

  if (password === CONTRASEÑA_DEV_BLOQUEADA) {
    throw new Error(
      "BOOTSTRAP_ADMIN_PASSWORD no puede utilizar la contraseña conocida de desarrollo."
    );
  }

  const validacionPass = PoliticaPasswordSchema.safeParse(password);
  if (!validacionPass.success) {
    throw new Error(
      `BOOTSTRAP_ADMIN_PASSWORD no cumple la política de seguridad: ${validacionPass.error.issues
        .map((i) => i.message)
        .join("; ")}`
    );
  }

  const telefonoCanonico = telefonoRaw ? normalizarTelefonoSiValido(telefonoRaw) : null;

  // 4. Verificar colisiones previas de email o RUT
  const colisionEmail = await db
    .selectFrom("usuario")
    .select(["id"])
    .where(sql<boolean>`LOWER(TRIM(email)) = ${emailRaw}`)
    .executeTakeFirst();

  if (colisionEmail) {
    throw new Error(`Ya existe un usuario registrado con el correo '${emailRaw}'.`);
  }

  const colisionRut = await db
    .selectFrom("usuario")
    .select(["id"])
    .where("rut", "=", rutCanonico)
    .executeTakeFirst();

  if (colisionRut) {
    throw new Error(`Ya existe un usuario registrado con el RUT '${rutCanonico}'.`);
  }

  // 5. Hashear e insertar en transacción junto con auditoría PCG-09
  const passwordHash = await bcrypt.hash(password, bcryptRounds);

  const creado = await db.transaction().execute(async (trx) => {
    const usuario = await trx
      .insertInto("usuario")
      .values({
        rut: rutCanonico,
        nombres,
        apellidos,
        email: emailRaw,
        telefono: telefonoCanonico,
        password_hash: passwordHash,
        rol_id: rolAdmin.id,
        cuadrante_id: null,
        activo: true,
        estado_operativo: "disponible",
        token_version: 1,
        debe_cambiar_contrasena: forcePasswordChange,
      })
      .returning(["id", "email"])
      .executeTakeFirstOrThrow();

    await trx
      .insertInto("auditoria_seguridad")
      .values({
        evento: "ADMIN_BOOTSTRAP_CREADO",
        severidad: "INFO",
        usuario_id: usuario.id,
        modulo: "SEGURIDAD",
        accion: "CREAR",
        entidad_tipo: "usuario",
        entidad_id: usuario.id,
        entidad_nombre: usuario.email,
        detalle_json: {
          origen: "scripts/bootstrap-admin.ts",
          debe_cambiar_contrasena: forcePasswordChange,
        },
      })
      .execute();

    return usuario;
  });

  logger.log(
    `[bootstrap-admin] Primer administrador creado exitosamente: ${creado.email} (ID: ${creado.id}, cambio obligatorio de contraseña: ${forcePasswordChange}).`
  );

  return {
    status: "created",
    usuarioId: creado.id,
    email: creado.email,
  };
}

if (require.main === module) {
  bootstrapAdmin()
    .then(async () => {
      await defaultDb.destroy();
      process.exit(0);
    })
    .catch(async (err: unknown) => {
      console.error("[bootstrap-admin] Error:", err instanceof Error ? err.message : err);
      await defaultDb.destroy();
      process.exit(1);
    });
}
