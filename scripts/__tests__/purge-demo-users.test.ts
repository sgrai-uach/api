/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { purgeDemoUsers } from "../purge-demo-users";

function crearMockDb(config: {
  candidatos: Array<{ id: string; email: string; activo: boolean; password_hash: string }>;
  adminSeguro?: { id: string; email: string } | undefined;
  fkFailIds?: Set<string>;
}) {
  const deletedIds: string[] = [];
  const updatedRows: Array<{ id: string; set: any }> = [];
  const insertedAudit: any[] = [];
  let selectIdx = 0;

  const makeSelectChain = () => {
    selectIdx += 1;
    const current = selectIdx;
    const chain: any = {
      innerJoin: () => chain,
      select: () => chain,
      where: () => chain,
      execute: async () => (current === 1 ? config.candidatos : []),
      executeTakeFirst: async () => (current === 2 ? config.adminSeguro : undefined),
    };
    return chain;
  };

  const trx: any = {
    deleteFrom: () => ({
      where: (_col: string, _op: string, id: string) => ({
        execute: async () => {
          if (config.fkFailIds?.has(id)) {
            const err = new Error("FK violation") as Error & { code: string };
            err.code = "23503";
            throw err;
          }
          deletedIds.push(id);
        },
      }),
    }),
    updateTable: () => ({
      set: (set: any) => ({
        where: (_col: string, _op: string, id: string) => ({
          execute: async () => {
            updatedRows.push({ id, set });
          },
        }),
      }),
    }),
    insertInto: () => ({
      values: (vals: any) => {
        insertedAudit.push(vals);
        return { execute: async () => [] };
      },
    }),
    // Mock Kysely executor for sql.raw(`SAVEPOINT ...`)
    getExecutor: () => ({
      executeQuery: async () => ({ rows: [] }),
      transformQuery: (node: any) => node,
      compileQuery: (node: any) => ({ sql: "", parameters: [], query: node }),
      withPlugin: () => trx.getExecutor(),
    }),
  };

  const db: any = {
    selectFrom: () => makeSelectChain(),
    transaction: () => ({
      execute: async (fn: (t: any) => Promise<any>) => fn(trx),
    }),
  };

  return { db, deletedIds, updatedRows, insertedAudit };
}

describe("scripts/purge-demo-users.ts", () => {
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

  it("en modo --dry-run no elimina ni modifica registros", async () => {
    const { db, deletedIds, updatedRows } = crearMockDb({
      candidatos: [
        { id: "id-1", email: "admin@valdivia.cl", activo: true, password_hash: "h" },
      ],
    });

    const res = await purgeDemoUsers({
      db,
      logger,
      options: { apply: false, includeSeedHash: false },
    });

    expect(res.dryRun).toBe(true);
    expect(res.candidatos).toHaveLength(1);
    expect(deletedIds).toHaveLength(0);
    expect(updatedRows).toHaveLength(0);
  });

  it("aborta en --apply si no existe un ADMIN alternativo activo (anti-lockout)", async () => {
    const { db } = crearMockDb({
      candidatos: [
        { id: "id-1", email: "admin@valdivia.cl", activo: true, password_hash: "h" },
      ],
      adminSeguro: undefined,
    });

    await expect(
      purgeDemoUsers({
        db,
        logger,
        options: { apply: true, includeSeedHash: false },
      })
    ).rejects.toThrow(/anti-lockout/i);
  });

  it("elimina cuentas sin FKs y neutraliza con hash aleatorio + token_version las que lanzan 23503", async () => {
    const { db, deletedIds, updatedRows, insertedAudit } = crearMockDb({
      candidatos: [
        { id: "id-clean", email: "operador.qa@valdivia.cl", activo: true, password_hash: "h1" },
        { id: "id-fk", email: "admin@valdivia.cl", activo: true, password_hash: "h2" },
      ],
      adminSeguro: { id: "real-admin-id", email: "real@valdivia.cl" },
      fkFailIds: new Set(["id-fk"]),
    });

    const res = await purgeDemoUsers({
      db,
      logger,
      bcryptRounds: 10,
      options: { apply: true, includeSeedHash: true },
    });

    expect(res.dryRun).toBe(false);
    expect(res.eliminados).toEqual(["id-clean"]);
    expect(res.neutralizados).toEqual(["id-fk"]);
    expect(deletedIds).toEqual(["id-clean"]);
    expect(updatedRows).toHaveLength(1);
    expect(updatedRows[0].id).toBe("id-fk");
    expect(updatedRows[0].set.activo).toBe(false);
    expect(updatedRows[0].set.debe_cambiar_contrasena).toBe(true);
    expect(updatedRows[0].set.password_hash).toMatch(/^\$2[aby]\$/);
    expect(insertedAudit).toHaveLength(1);
    expect(insertedAudit[0].evento).toBe("DEMO_USERS_PURGED");
  });
});
