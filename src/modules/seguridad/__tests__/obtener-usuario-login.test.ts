import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { SeguridadRepository } from "../repository";

vi.mock("@/lib/db", () => ({
  db: {
    selectFrom: vi.fn(),
  },
}));

describe("SeguridadRepository.obtenerUsuarioParaLogin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("propaga cuadrante_nombre desde la consulta de login para usuarios con cuadrante asignado", async () => {
    const rowMock = {
      id: "d1000000-0000-4000-8000-000000000003",
      rut: "19111222-9",
      nombre: "Matías Alarcón",
      email: "matias.patrulla@valdivia.cl",
      password_hash: "hash",
      activo: true,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      cuadrante_id: "30000000-0000-4000-8000-000000000003",
      cuadrante_nombre: "Cuadrante Costa",
      rol_id: "20000000-0000-4000-8000-000000000004",
      rol_nombre: "Patrulla Verificadora",
      rol_codigo: "PATRULLA_VERIFICADORA",
      rol_es_global: false,
      token_version: 1,
    };

    const executeTakeFirstMock = vi.fn().mockResolvedValueOnce(rowMock);
    const whereMock = vi.fn().mockReturnValue({ executeTakeFirst: executeTakeFirstMock });
    const selectMock = vi.fn().mockReturnValue({ where: whereMock });
    const leftJoinMock = vi.fn().mockReturnValue({ select: selectMock });
    const innerJoinMock = vi.fn().mockReturnValue({ leftJoin: leftJoinMock });
    vi.mocked(db.selectFrom).mockReturnValue({
      innerJoin: innerJoinMock,
    } as unknown as ReturnType<typeof db.selectFrom>);

    const repo = new SeguridadRepository();
    const resultado = await repo.obtenerUsuarioParaLogin("matias.patrulla@valdivia.cl");

    expect(resultado).not.toBeNull();
    expect(resultado?.cuadrante_id).toBe("30000000-0000-4000-8000-000000000003");
    expect(resultado?.cuadrante_nombre).toBe("Cuadrante Costa");
    expect(resultado?.rol_es_global).toBe(false);
  });
});
