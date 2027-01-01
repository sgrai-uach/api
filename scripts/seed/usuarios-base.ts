import {
  HASH_VALDIVIA_2026,
  USUARIOS_INSTITUCIONALES,
  resolverRol,
  upsertUsuarioSeed,
} from "./core";

export interface DemoUserSeedDef {
  id: string;
  rut: string;
  nombres: string;
  apellidos: string;
  email: string;
  rolCodigo: "ADMIN" | "CALL_CENTER" | "ENCARGADO" | "SUPERVISOR";
}

export const USUARIOS_BASE_DEFS: readonly DemoUserSeedDef[] = [
  {
    id: USUARIOS_INSTITUCIONALES.admin,
    rut: "11111111-1",
    nombres: "Administrador",
    apellidos: "General",
    email: "admin@valdivia.cl",
    rolCodigo: "ADMIN",
  },
  {
    id: USUARIOS_INSTITUCIONALES.callcenter,
    rut: "22222222-2",
    nombres: "Operador",
    apellidos: "Call Center",
    email: "callcenter@valdivia.cl",
    rolCodigo: "CALL_CENTER",
  },
  {
    id: USUARIOS_INSTITUCIONALES.encargado,
    rut: "33333333-3",
    nombres: "Encargado",
    apellidos: "de Operaciones",
    email: "encargado@valdivia.cl",
    rolCodigo: "ENCARGADO",
  },
  {
    id: USUARIOS_INSTITUCIONALES.supervisor,
    rut: "44444444-4",
    nombres: "Encargado",
    apellidos: "Comunal",
    email: "supervisor@valdivia.cl",
    rolCodigo: "SUPERVISOR",
  },
];

export const USUARIOS_QA_DEFS: readonly DemoUserSeedDef[] = [
  {
    id: "a0000000-0000-4000-8000-000000000001",
    rut: "99999999-9",
    nombres: "Operador QA",
    apellidos: "Call Center",
    email: "operador.qa@valdivia.cl",
    rolCodigo: "CALL_CENTER",
  },
  {
    id: "c1111111-1111-4111-8111-111111111111",
    rut: "14111111-6",
    nombres: "Carlos",
    apellidos: "Miranda (Mesa 1)",
    email: "carlos.miranda@valdivia.cl",
    rolCodigo: "CALL_CENTER",
  },
  {
    id: "c2222222-2222-4222-8222-222222222222",
    rut: "15222222-K",
    nombres: "Patricia",
    apellidos: "Valenzuela (Mesa 2)",
    email: "patricia.valenzuela@valdivia.cl",
    rolCodigo: "CALL_CENTER",
  },
];

export const DEMO_USERS_LEGACY_EMAILS: readonly string[] = [
  ...USUARIOS_BASE_DEFS.map((u) => u.email),
  ...USUARIOS_QA_DEFS.map((u) => u.email),
];

export const DEMO_USERS_LEGACY_IDS: readonly string[] = [
  ...USUARIOS_BASE_DEFS.map((u) => u.id),
  ...USUARIOS_QA_DEFS.map((u) => u.id),
];

async function sembrarListaUsuarios(defs: readonly DemoUserSeedDef[]): Promise<void> {
  for (const def of defs) {
    const rol = await resolverRol(def.rolCodigo);
    await upsertUsuarioSeed({
      id: def.id,
      rut: def.rut,
      nombres: def.nombres,
      apellidos: def.apellidos,
      email: def.email,
      rolId: rol.id,
      cuadranteId: null,
      passwordHash: HASH_VALDIVIA_2026,
      activo: true,
      estadoOperativo: "disponible",
    });
  }
}

/**
 * Siembra las 4 cuentas institucionales de desarrollo (ADMIN, CALL_CENTER, ENCARGADO, SUPERVISOR).
 */
export async function sembrarUsuariosBase(): Promise<void> {
  console.log("👤 Sembrando usuarios institucionales base (4 cuentas de desarrollo)...");
  await sembrarListaUsuarios(USUARIOS_BASE_DEFS);
  console.log("   ✅ 4 usuarios base sembrados.");
}

/**
 * Siembra las 3 cuentas QA adicionales de Call Center heredadas.
 */
export async function sembrarUsuariosQa(): Promise<void> {
  console.log("🧪 Sembrando usuarios QA de Call Center (3 cuentas)...");
  await sembrarListaUsuarios(USUARIOS_QA_DEFS);
  console.log("   ✅ 3 usuarios QA sembrados.");
}
