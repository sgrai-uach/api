/* eslint-disable @typescript-eslint/no-explicit-any */
import bcrypt from "bcryptjs";
import { describe, expect, it, vi } from "vitest";
import { bootstrapAdmin } from "../bootstrap-admin";

function crearMockDb(config: {
  rolAdmin?: { id: string; codigo: string } | undefined;
  adminExistente?: { id: string; email: string } | undefined;
  colisionEmail?: { id: string } | undefined;
  colisionRut?: { id: string } | undefined;
}) {
  const insertedUsers: any[] = [];
  const insertedAudit: any[] = [];
  let selectCall = 0;

  const makeSelectChain = () => {
    selectCall += 1;
    const callIdx = selectCall;
    const chain: any = {
      select: () => chain,
      where: () => chain,
      executeTakeFirst: async () => {
        if (callIdx === 1) return config.rolAdmin;
        if (callIdx === 2) return config.adminExistente;
        if (callIdx === 3) return config.colisionEmail;
        if (callIdx === 4) return config.colisionRut;
        return undefined;
      },
    };
    return chain;
  };

  const trx: any = {
    insertInto: (table: string) => ({
      values: (vals: any) => {
        if (table === "usuario") {
          insertedUsers.push(vals);
          return {
            returning: () => ({
              executeTakeFirstOrThrow: async () => ({
                id: "11111111-1111-4111-8111-111111111111",
                email: vals.email,
              }),
            }),
          };
        }
        insertedAudit.push(vals);
        return { execute: async () => [] };
      },
    }),
  };

  const db: any = {
    selectFrom: () => makeSelectChain(),
    transaction: () => ({
      execute: async (fn: (t: any) => Promise<any>) => fn(trx),
    }),
  };

  return { db, insertedUsers, insertedAudit };
}

describe("scripts/bootstrap-admin.ts", () => {
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

  it("crea el primer administrador con bcrypt válido, RUT normalizado, cuadrante_id=null y auditoría", async () => {
    const { db, insertedUsers, insertedAudit } = crearMockDb({
      rolAdmin: { id: "rol-admin-id", codigo: "ADMIN" },
    });

    const res = await bootstrapAdmin({
      db,
      logger,
      bcryptRounds: 10,
      env: {
        BOOTSTRAP_ADMIN_EMAIL: "  Jefe.DGRD@valdivia.cl ",
        BOOTSTRAP_ADMIN_RUT: "12.345.678-5",
        BOOTSTRAP_ADMIN_PASSWORD: "Segura#Prod2026!",
        BOOTSTRAP_ADMIN_NOMBRES: "María",
        BOOTSTRAP_ADMIN_APELLIDOS: "Pérez",
      },
    });

    expect(res.status).toBe("created");
    expect(res.email).toBe("jefe.dgrd@valdivia.cl");
    expect(insertedUsers).toHaveLength(1);
    expect(insertedUsers[0].rut).toBe("12345678-5");
    expect(insertedUsers[0].cuadrante_id).toBeNull();
    expect(insertedUsers[0].debe_cambiar_contrasena).toBe(true);
    expect(bcrypt.compareSync("Segura#Prod2026!", insertedUsers[0].password_hash)).toBe(true);

    expect(insertedAudit).toHaveLength(1);
    expect(insertedAudit[0].evento).toBe("ADMIN_BOOTSTRAP_CREADO");
    expect(JSON.stringify(insertedAudit[0])).not.toContain("Segura#Prod2026!");
  });

  it("es idempotente si ya existe un administrador activo", async () => {
    const { db, insertedUsers } = crearMockDb({
      rolAdmin: { id: "rol-admin-id", codigo: "ADMIN" },
      adminExistente: { id: "admin-1", email: "existente@valdivia.cl" },
    });

    const res = await bootstrapAdmin({ db, logger, env: {} });
    expect(res.status).toBe("already_exists");
    expect(insertedUsers).toHaveLength(0);
  });

  it("rechaza la contraseña conocida de desarrollo y contraseñas débiles", async () => {
    const { db: db1 } = crearMockDb({ rolAdmin: { id: "rol-admin-id", codigo: "ADMIN" } });
    await expect(
      bootstrapAdmin({
        db: db1,
        logger,
        env: {
          BOOTSTRAP_ADMIN_EMAIL: "admin.real@valdivia.cl",
          BOOTSTRAP_ADMIN_RUT: "12345678-5",
          BOOTSTRAP_ADMIN_PASSWORD: "Valdivia2026!",
        },
      })
    ).rejects.toThrow(/desarrollo/i);

    const { db: db2 } = crearMockDb({ rolAdmin: { id: "rol-admin-id", codigo: "ADMIN" } });
    await expect(
      bootstrapAdmin({
        db: db2,
        logger,
        env: {
          BOOTSTRAP_ADMIN_EMAIL: "admin.real@valdivia.cl",
          BOOTSTRAP_ADMIN_RUT: "12345678-5",
          BOOTSTRAP_ADMIN_PASSWORD: "corta",
        },
      })
    ).rejects.toThrow(/política de seguridad/i);
  });

  it("rechaza correos fuera de @valdivia.cl y RUT inválido", async () => {
    const { db: db1 } = crearMockDb({ rolAdmin: { id: "rol-admin-id", codigo: "ADMIN" } });
    await expect(
      bootstrapAdmin({
        db: db1,
        logger,
        env: {
          BOOTSTRAP_ADMIN_EMAIL: "admin@gmail.com",
          BOOTSTRAP_ADMIN_RUT: "12345678-5",
          BOOTSTRAP_ADMIN_PASSWORD: "Segura#Prod2026!",
        },
      })
    ).rejects.toThrow(/@valdivia\.cl/);

    const { db: db2 } = crearMockDb({ rolAdmin: { id: "rol-admin-id", codigo: "ADMIN" } });
    await expect(
      bootstrapAdmin({
        db: db2,
        logger,
        env: {
          BOOTSTRAP_ADMIN_EMAIL: "admin.real@valdivia.cl",
          BOOTSTRAP_ADMIN_RUT: "12345678-0",
          BOOTSTRAP_ADMIN_PASSWORD: "Segura#Prod2026!",
        },
      })
    ).rejects.toThrow(/RUT/i);
  });
});
