import { sql } from "kysely";
import { db } from "../../src/lib/db";
import {
  HASH_VALDIVIA_2026,
  resolverCuadrante,
  resolverRol,
  upsertPersonalSeed,
  upsertUsuarioSeed,
} from "./core";

interface LiderCuadranteSeedDef {
  usuarioId: string;
  personalId: string;
  email: string;
  rut: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  cuadranteCodigo: "CUA_NORTE" | "CUA_SUR" | "CUA_COSTA" | "CUA_CALLE_CALLE";
}

const LIDERES_CUADRANTE: readonly LiderCuadranteSeedDef[] = [
  {
    usuarioId: "d1000000-0000-4000-8000-000000000021",
    personalId: "a1000000-0000-4000-8000-000000000021",
    email: "lider.norte@valdivia.cl",
    rut: "16.100.201-1",
    nombres: "Rodrigo",
    apellidos: "Cárdenas (Líder Cuadrante Norte)",
    telefono: "+56991002001",
    cuadranteCodigo: "CUA_NORTE",
  },
  {
    usuarioId: "d1000000-0000-4000-8000-000000000022",
    personalId: "a1000000-0000-4000-8000-000000000022",
    email: "lider.sur@valdivia.cl",
    rut: "16.100.202-k",
    nombres: "Lorena",
    apellidos: "Vidal (Líder Cuadrante Sur)",
    telefono: "+56991002002",
    cuadranteCodigo: "CUA_SUR",
  },
  {
    usuarioId: "d1000000-0000-4000-8000-000000000023",
    personalId: "a1000000-0000-4000-8000-000000000023",
    email: "lider.costa@valdivia.cl",
    rut: "16.100.203-8",
    nombres: "Cristian",
    apellidos: "Alarcón (Líder Cuadrante Costa)",
    telefono: "+56991002003",
    cuadranteCodigo: "CUA_COSTA",
  },
  {
    usuarioId: "d1000000-0000-4000-8000-000000000024",
    personalId: "a1000000-0000-4000-8000-000000000024",
    email: "lider.callecalle@valdivia.cl",
    rut: "16.100.204-6",
    nombres: "Marcela",
    apellidos: "Fuentes (Líder Cuadrante Calle Calle)",
    telefono: "+56991002004",
    cuadranteCodigo: "CUA_CALLE_CALLE",
  },
];

/**
 * Siembra los 4 usuarios con rol LIDER_CUADRANTE (uno por cada cuadrante/cuadrante municipal).
 */
export async function sembrarLideresCuadrante(): Promise<void> {
  console.log("🧭 Sembrando líderes de cuadrante / cuadrante (LIDER_CUADRANTE)...");

  const rolLider = await resolverRol("LIDER_CUADRANTE");

  for (const lider of LIDERES_CUADRANTE) {
    const cuadrante = await resolverCuadrante(lider.cuadranteCodigo);
    const usuarioId = await upsertUsuarioSeed({
      id: lider.usuarioId,
      rut: lider.rut,
      nombres: lider.nombres,
      apellidos: lider.apellidos,
      email: lider.email,
      rolId: rolLider.id,
      cuadranteId: cuadrante.id,
      passwordHash: HASH_VALDIVIA_2026,
      telefono: lider.telefono,
      activo: true,
      estadoOperativo: "disponible",
    });

    await upsertPersonalSeed({
      id: lider.personalId,
      usuarioId,
      cuadranteId: cuadrante.id,
      cargo: "Líder de Cuadrante",
      especialidad: `Coordinación ${cuadrante.nombre}`,
      disponibleTerreno: true,
    });
  }

  // Asegurar que la consulta rápida a SQL no quede pendiente
  await sql`SELECT 1`.execute(db);
  console.log(`   ✅ ${LIDERES_CUADRANTE.length} líderes de cuadrante sembrados.`);
}

if (require.main === module) {
  sembrarLideresCuadrante()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Error en seed lideres-cuadrante:", err);
      process.exit(1);
    });
}
