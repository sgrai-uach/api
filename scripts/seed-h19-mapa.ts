import { loadEnvConfig } from "@next/env";
import { sql } from "kysely";
import { db } from "../src/lib/db";

loadEnvConfig(process.cwd());

/**
 * Seed idempotente para poblar ubicaciones georreferenciadas de prueba (EPSG:4326)
 * en Valdivia para todas las capas del mapa interactivo (H19):
 * - Patrullas verificadoras (`patrulla_verificadora` + `personal` del líder)
 * - Cuadrillas operativas (`cuadrilla` + `personal` del delegado)
 * - Asistentes sociales en terreno (`personal` con `disponible_terreno = true`, usando usuarios canónicos h25)
 */

const COORDS_PATRULLAS: Record<string, { lat: number; lng: number }> = {
  "f1000000-0000-4000-8000-000000000001": { lat: -39.8585, lng: -73.3945 },
  "f1000000-0000-4000-8000-000000000002": { lat: -39.8261, lng: -73.2355 },
  "f1000000-0000-4000-8000-000000000010": { lat: -39.7975, lng: -73.2265 },
  "f1000000-0000-4000-8000-000000000020": { lat: -39.8442, lng: -73.2295 },
  "f1000000-0000-4000-8000-000000000030": { lat: -39.8655, lng: -73.3892 },
  "f1000000-0000-4000-8000-000000000040": { lat: -39.8112, lng: -73.2145 },
  "f1000000-0000-4000-8000-000000000050": { lat: -39.8058, lng: -73.2582 },
  "74500000-0000-4000-8000-000000000001": { lat: -39.8512, lng: -73.3721 },
  "74500000-0000-4000-8000-000000000002": { lat: -39.7921, lng: -73.2315 },
};

const COORDS_CUADRILLAS: Record<string, { lat: number; lng: number }> = {
  "c1000000-0000-4000-8000-000000000001": { lat: -39.8192, lng: -73.2412 },
  "c1000000-0000-4000-8000-000000000002": { lat: -39.8135, lng: -73.2485 },
  "c1000000-0000-4000-8000-000000000003": { lat: -39.8395, lng: -73.2255 },
  "c1000000-0000-4000-8000-000000000004": { lat: -39.8168, lng: -73.2085 },
  "c1000000-0000-4000-8000-000000000005": { lat: -39.8691, lng: -73.3965 },
  "50000000-0000-4000-8000-000000000001": { lat: -39.7998, lng: -73.2215 },
  "50000000-0000-4000-8000-000000000003": { lat: -39.8089, lng: -73.1952 },
};

// Usuarios canónicos ASISTENTE_SOCIAL definidos en scripts/seed/h25.ts
const COORDS_ASISTENTES: Array<{
  usuarioId: string;
  delegacionId: string;
  lat: number;
  lng: number;
}> = [
  {
    usuarioId: "00000000-0000-4000-8000-000000000019", // Claudia Rojas Vidal (h25)
    delegacionId: "30000000-0000-4000-8000-000000000001",
    lat: -39.8025,
    lng: -73.2355,
  },
  {
    usuarioId: "00000000-0000-4000-8000-000000000020", // Marcos Valdés Muñoz (h25)
    delegacionId: "30000000-0000-4000-8000-000000000002",
    lat: -39.8415,
    lng: -73.2315,
  },
];

async function upsertUbicacionPersonal(
  usuarioId: string,
  delegacionId: string,
  lat: number,
  lng: number,
  cargo: string,
  timestampSeed: Date
): Promise<void> {
  const usuarioExiste = await db
    .selectFrom("usuario")
    .select("id")
    .where("id", "=", usuarioId)
    .executeTakeFirst();
  if (!usuarioExiste) {
    return;
  }

  const existente = await db
    .selectFrom("personal")
    .select("id")
    .where("usuario_id", "=", usuarioId)
    .executeTakeFirst();

  if (existente) {
    await db
      .updateTable("personal")
      .set({
        disponible_terreno: true,
        ultima_ubicacion: sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)` as unknown as string,
        ultima_actualizacion_ubicacion: timestampSeed,
      })
      .where("id", "=", existente.id)
      .execute();
    return;
  }

  await db
    .insertInto("personal")
    .values({
      usuario_id: usuarioId,
      delegacion_id: delegacionId,
      cargo,
      especialidad: "Operaciones en terreno",
      disponible_terreno: true,
      ultima_ubicacion: sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)` as unknown as string,
      ultima_actualizacion_ubicacion: timestampSeed,
    })
    .execute();
}

export async function sembrarUbicacionesMapaH19(): Promise<void> {
  console.log("Poblando ubicaciones de mapa H19 (Valdivia, EPSG:4326)...");
  const timestampSeed = new Date();

  // 1. Patrullas verificadoras
  const patrullas = await db
    .selectFrom("patrulla_verificadora")
    .select(["id", "delegacion_id", "usuario_lider_id"])
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .execute();

  for (let i = 0; i < patrullas.length; i++) {
    const pv = patrullas[i];
    const coord = COORDS_PATRULLAS[pv.id] ?? {
      lat: Number((-39.8142 - i * 0.0025).toFixed(4)),
      lng: Number((-73.2459 + i * 0.0025).toFixed(4)),
    };
    await db
      .updateTable("patrulla_verificadora")
      .set({
        latitud: coord.lat,
        longitud: coord.lng,
        ubicacion: sql`ST_SetSRID(ST_MakePoint(${coord.lng}, ${coord.lat}), 4326)`,
        ultima_actualizacion_ubicacion: timestampSeed,
      })
      .where("id", "=", pv.id)
      .execute();

    if (pv.usuario_lider_id) {
      await upsertUbicacionPersonal(
        pv.usuario_lider_id,
        pv.delegacion_id ?? "30000000-0000-4000-8000-000000000001",
        coord.lat,
        coord.lng,
        "Líder de Patrulla Verificadora",
        timestampSeed
      );
    }
  }

  // 2. Cuadrillas operativas
  const cuadrillas = await db
    .selectFrom("cuadrilla")
    .select(["id", "delegacion_id", "usuario_delegado_id"])
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .execute();

  for (let i = 0; i < cuadrillas.length; i++) {
    const c = cuadrillas[i];
    const coord = COORDS_CUADRILLAS[c.id] ?? {
      lat: Number((-39.8215 - i * 0.0022).toFixed(4)),
      lng: Number((-73.241 - i * 0.0022).toFixed(4)),
    };
    await sql`
      UPDATE cuadrilla
      SET
        latitud = ${coord.lat},
        longitud = ${coord.lng},
        ubicacion = ST_SetSRID(ST_MakePoint(${coord.lng}, ${coord.lat}), 4326),
        ultima_actualizacion_ubicacion = ${timestampSeed}
      WHERE id = ${c.id}::uuid
    `.execute(db);

    if (c.usuario_delegado_id) {
      await upsertUbicacionPersonal(
        c.usuario_delegado_id,
        c.delegacion_id ?? "30000000-0000-4000-8000-000000000001",
        coord.lat,
        coord.lng,
        "Delegado de Cuadrilla",
        timestampSeed
      );
    }
  }

  // 3. Asistentes sociales en terreno (usuarios canónicos h25)
  for (const asis of COORDS_ASISTENTES) {
    const usuario = await db
      .selectFrom("usuario")
      .select("id")
      .where("id", "=", asis.usuarioId)
      .executeTakeFirst();
    if (usuario) {
      await upsertUbicacionPersonal(
        asis.usuarioId,
        asis.delegacionId,
        asis.lat,
        asis.lng,
        "Asistente Social en Terreno",
        timestampSeed
      );
    }
  }

  console.log("Seed de ubicaciones H19 completado exitosamente.");
}

const ejecutadoDirectamente =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("seed-h19-mapa");

if (ejecutadoDirectamente) {
  sembrarUbicacionesMapaH19()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Error ejecutando seed H19:", err);
      process.exit(1);
    });
}
