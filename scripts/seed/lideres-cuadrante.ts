import { sql } from "kysely";
import { db } from "../../src/lib/db";
import {
  HASH_VALDIVIA_2026,
  resolverDelegacion,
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
  delegacionCodigo: "DEL_NORTE" | "DEL_SUR" | "DEL_COSTA" | "DEL_CALLE_CALLE";
}

const LIDERES_CUADRANTE: readonly LiderCuadranteSeedDef[] = [
  {
    usuarioId: "d1000000-0000-4000-8000-000000000021",
    personalId: "a1000000-0000-4000-8000-000000000021",
    email: "lider.norte@valdivia.cl",
    rut: "16.100.201-1",
    nombres: "Rodrigo",
    apellidos: "Cárdenas (Líder Polígono Norte)",
    telefono: "+56991002001",
    delegacionCodigo: "DEL_NORTE",
  },
  {
    usuarioId: "d1000000-0000-4000-8000-000000000022",
    personalId: "a1000000-0000-4000-8000-000000000022",
    email: "lider.sur@valdivia.cl",
    rut: "16.100.202-k",
    nombres: "Lorena",
    apellidos: "Vidal (Líder Polígono Sur)",
    telefono: "+56991002002",
    delegacionCodigo: "DEL_SUR",
  },
  {
    usuarioId: "d1000000-0000-4000-8000-000000000023",
    personalId: "a1000000-0000-4000-8000-000000000023",
    email: "lider.costa@valdivia.cl",
    rut: "16.100.203-8",
    nombres: "Cristian",
    apellidos: "Alarcón (Líder Polígono Costa)",
    telefono: "+56991002003",
    delegacionCodigo: "DEL_COSTA",
  },
  {
    usuarioId: "d1000000-0000-4000-8000-000000000024",
    personalId: "a1000000-0000-4000-8000-000000000024",
    email: "lider.callecalle@valdivia.cl",
    rut: "16.100.204-6",
    nombres: "Marcela",
    apellidos: "Fuentes (Líder Polígono Calle Calle)",
    telefono: "+56991002004",
    delegacionCodigo: "DEL_CALLE_CALLE",
  },
];

/**
 * Siembra los 4 usuarios con rol LIDER_CUADRANTE (uno por cada polígono/delegación municipal).
 */
export async function sembrarLideresCuadrante(): Promise<void> {
  console.log("🧭 Sembrando líderes de cuadrante / polígono (LIDER_CUADRANTE)...");

  const rolLider = await resolverRol("LIDER_CUADRANTE");

  for (const lider of LIDERES_CUADRANTE) {
    const delegacion = await resolverDelegacion(lider.delegacionCodigo);
    const usuarioId = await upsertUsuarioSeed({
      id: lider.usuarioId,
      rut: lider.rut,
      nombres: lider.nombres,
      apellidos: lider.apellidos,
      email: lider.email,
      rolId: rolLider.id,
      delegacionId: delegacion.id,
      passwordHash: HASH_VALDIVIA_2026,
      telefono: lider.telefono,
      activo: true,
      estadoOperativo: "disponible",
    });

    await upsertPersonalSeed({
      id: lider.personalId,
      usuarioId,
      delegacionId: delegacion.id,
      cargo: "Líder de Polígono",
      especialidad: `Coordinación ${delegacion.nombre}`,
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
