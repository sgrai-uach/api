import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sql, type Kysely } from "kysely";
import { db as defaultDb, type Database } from "../src/lib/db";
import { HASH_VALDIVIA_2026 } from "./seed/core";
import { DEMO_USERS_LEGACY_EMAILS } from "./seed/usuarios-base";

export interface PurgeDemoUsersOptions {
  apply: boolean;
  includeSeedHash: boolean;
}

export interface PurgeDemoUsersDeps {
  db?: Kysely<Database>;
  options?: PurgeDemoUsersOptions;
  bcryptRounds?: number;
  logger?: Pick<Console, "log" | "warn" | "error">;
}

export interface PurgeDemoUsersResult {
  dryRun: boolean;
  candidatos: Array<{ id: string; email: string; activo: boolean }>;
  eliminados: string[];
  neutralizados: string[];
}

export function parsePurgeArgs(argv: string[] = process.argv.slice(2)): PurgeDemoUsersOptions {
  return {
    apply: argv.includes("--apply"),
    includeSeedHash: argv.includes("--include-seed-hash"),
  };
}

function esErrorFk23503(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  return code === "23503";
}

export async function purgeDemoUsers(
  deps: PurgeDemoUsersDeps = {}
): Promise<PurgeDemoUsersResult> {
  const db = deps.db ?? defaultDb;
  const options = deps.options ?? parsePurgeArgs();
  const bcryptRounds = deps.bcryptRounds ?? (process.env.VITEST === "true" ? 10 : 12);
  const logger = deps.logger ?? console;

  // 1. Localizar candidatos demo
  let query = db
    .selectFrom("usuario")
    .select(["id", "email", "activo", "password_hash"]);

  if (options.includeSeedHash) {
    query = query.where((eb) =>
      eb.or([
        eb("email", "in", [...DEMO_USERS_LEGACY_EMAILS]),
        eb("password_hash", "=", HASH_VALDIVIA_2026),
      ])
    );
  } else {
    query = query.where("email", "in", [...DEMO_USERS_LEGACY_EMAILS]);
  }

  const candidatos = await query.execute();

  if (candidatos.length === 0) {
    logger.log("[purge-demo-users] No se encontraron cuentas demo heredadas.");
    return {
      dryRun: !options.apply,
      candidatos: [],
      eliminados: [],
      neutralizados: [],
    };
  }

  if (!options.apply) {
    logger.log(
      `[purge-demo-users] MODO DRY-RUN (${candidatos.length} cuentas detectadas). Ejecuta con --apply para eliminar/neutralizar:`
    );
    for (const c of candidatos) {
      logger.log(`  - ${c.email} (${c.id}) [activo=${c.activo}]`);
    }
    return {
      dryRun: true,
      candidatos: candidatos.map(({ id, email, activo }) => ({ id, email, activo })),
      eliminados: [],
      neutralizados: [],
    };
  }

  // 2. Guardrail anti-lockout: exigir al menos 1 ADMIN activo fuera del conjunto demo
  const candidatoIds = candidatos.map((c) => c.id);
  const adminSeguro = await db
    .selectFrom("usuario")
    .innerJoin("rol", "rol.id", "usuario.rol_id")
    .select(["usuario.id", "usuario.email"])
    .where("rol.codigo", "=", "ADMIN")
    .where("usuario.activo", "=", true)
    .where("usuario.id", "not in", candidatoIds)
    .executeTakeFirst();

  if (!adminSeguro) {
    throw new Error(
      "Abortado por seguridad (anti-lockout): no existe un administrador activo fuera de las cuentas demo. " +
        "Ejecute primero 'npm run db:bootstrap-admin' con credenciales reales."
    );
  }

  const eliminados: string[] = [];
  const neutralizados: string[] = [];

  await db.transaction().execute(async (trx) => {
    for (let i = 0; i < candidatos.length; i++) {
      const c = candidatos[i];
      const sp = `sp_purge_${i}`;
      await sql.raw(`SAVEPOINT ${sp}`).execute(trx);
      try {
        await trx.deleteFrom("usuario").where("id", "=", c.id).execute();
        await sql.raw(`RELEASE SAVEPOINT ${sp}`).execute(trx);
        eliminados.push(c.id);
      } catch (err) {
        if (!esErrorFk23503(err)) {
          throw err;
        }
        await sql.raw(`ROLLBACK TO SAVEPOINT ${sp}`).execute(trx);
        const hashIrrecuperable = await bcrypt.hash(
          randomBytes(48).toString("base64url"),
          bcryptRounds
        );
        await trx
          .updateTable("usuario")
          .set({
            activo: false,
            password_hash: hashIrrecuperable,
            token_version: sql`COALESCE(token_version, 1) + 1`,
            debe_cambiar_contrasena: true,
            actualizado_en: new Date(),
          })
          .where("id", "=", c.id)
          .execute();
        neutralizados.push(c.id);
      }
    }

    await trx
      .insertInto("auditoria_seguridad")
      .values({
        evento: "DEMO_USERS_PURGED",
        severidad: "INFO",
        usuario_id: adminSeguro.id,
        modulo: "SEGURIDAD",
        accion: "ELIMINAR",
        entidad_tipo: "usuario",
        entidad_nombre: `eliminados:${eliminados.length},neutralizados:${neutralizados.length}`,
        detalle_json: {
          eliminados,
          neutralizados,
          include_seed_hash: options.includeSeedHash,
        },
      })
      .execute();
  });

  logger.log(
    `[purge-demo-users] Completado: ${eliminados.length} eliminados, ${neutralizados.length} neutralizados (desactivados + hash rotado + JWT revocado).`
  );

  return {
    dryRun: false,
    candidatos: candidatos.map(({ id, email, activo }) => ({ id, email, activo })),
    eliminados,
    neutralizados,
  };
}

if (require.main === module) {
  purgeDemoUsers()
    .then(async () => {
      await defaultDb.destroy();
      process.exit(0);
    })
    .catch(async (err: unknown) => {
      console.error("[purge-demo-users] Error:", err instanceof Error ? err.message : err);
      await defaultDb.destroy();
      process.exit(1);
    });
}
