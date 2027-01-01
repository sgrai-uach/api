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
  "f1000000-0000-4000-8000-000000000002": { lat: -39.8465, lng: -73.2335 },
  "f1000000-0000-4000-8000-000000000010": { lat: -39.7975, lng: -73.2265 },
  "f1000000-0000-4000-8000-000000000020": { lat: -39.848, lng: -73.231 },
  "f1000000-0000-4000-8000-000000000030": { lat: -39.8655, lng: -73.3892 },
  "f1000000-0000-4000-8000-000000000040": { lat: -39.8174, lng: -73.2145 },
  "f1000000-0000-4000-8000-000000000050": { lat: -39.842, lng: -73.241 },
  "74500000-0000-4000-8000-000000000001": { lat: -39.8512, lng: -73.3721 },
  "74500000-0000-4000-8000-000000000002": { lat: -39.7921, lng: -73.2315 },
};

const COORDS_CUADRILLAS: Record<string, { lat: number; lng: number }> = {
  "c1000000-0000-4000-8000-000000000001": { lat: -39.8455, lng: -73.2352 },
  "c1000000-0000-4000-8000-000000000002": { lat: -39.8048, lng: -73.2285 },
};

// Usuarios canónicos ASISTENTE_SOCIAL definidos en scripts/seed/h25.ts
const COORDS_ASISTENTES: Array<{
  usuarioId: string;
  cuadranteId: string;
  lat: number;
  lng: number;
}> = [
  {
    usuarioId: "00000000-0000-4000-8000-000000000019", // Claudia Rojas Vidal (CUA_SUR)
    cuadranteId: "30000000-0000-4000-8000-000000000002",
    lat: -39.844,
    lng: -73.2355,
  },
  {
    usuarioId: "00000000-0000-4000-8000-000000000020", // Marcos Araya Muñoz (CUA_SUR)
    cuadranteId: "30000000-0000-4000-8000-000000000002",
    lat: -39.8415,
    lng: -73.2315,
  },
];

const FALLBACK_POR_CUADRANTE: Record<string, { lat: number; lng: number }> = {
  "30000000-0000-4000-8000-000000000001": { lat: -39.802, lng: -73.23 }, // CUA_NORTE
  "30000000-0000-4000-8000-000000000002": { lat: -39.846, lng: -73.235 }, // CUA_SUR
  "30000000-0000-4000-8000-000000000003": { lat: -39.859, lng: -73.375 }, // CUA_COSTA
  "30000000-0000-4000-8000-000000000004": { lat: -39.818, lng: -73.214 }, // CUA_CALLE_CALLE
};

async function upsertUbicacionPersonal(
  usuarioId: string,
  cuadranteFallbackId: string,
  lat: number,
  lng: number,
  cargo: string,
  timestampSeed: Date
): Promise<void> {
  const usuario = await db
    .selectFrom("usuario")
    .select(["id", "cuadrante_id"])
    .where("id", "=", usuarioId)
    .executeTakeFirst();
  if (!usuario) {
    return;
  }

  const cuadranteRealId = usuario.cuadrante_id ?? cuadranteFallbackId;

  const existente = await db
    .selectFrom("personal")
    .select(["id", "ultima_ubicacion"])
    .where("usuario_id", "=", usuarioId)
    .executeTakeFirst();

  if (existente) {
    await db
      .updateTable("personal")
      .set({
        cuadrante_id: cuadranteRealId,
        ultima_ubicacion:
          existente.ultima_ubicacion ??
          (sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)` as unknown as string),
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
      cuadrante_id: cuadranteRealId,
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

  // 1. Patrullas verificadoras (solo completa registros sin coordenadas previas)
  const patrullas = await db
    .selectFrom("patrulla_verificadora")
    .select(["id", "cuadrante_id", "usuario_lider_id", "latitud", "longitud"])
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .orderBy("id", "asc")
    .execute();

  for (let i = 0; i < patrullas.length; i++) {
    const pv = patrullas[i];
    const tieneCoords = pv.latitud !== null && pv.longitud !== null;
    const base =
      COORDS_PATRULLAS[pv.id] ??
      (pv.cuadrante_id ? FALLBACK_POR_CUADRANTE[pv.cuadrante_id] : undefined) ?? {
        lat: -39.818,
        lng: -73.242,
      };
    const coord = tieneCoords
      ? { lat: Number(pv.latitud), lng: Number(pv.longitud) }
      : {
          lat: Number((base.lat - (i % 3) * 0.0012).toFixed(4)),
          lng: Number((base.lng + (i % 3) * 0.0012).toFixed(4)),
        };

    if (!tieneCoords) {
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
    }

    if (pv.usuario_lider_id) {
      await upsertUbicacionPersonal(
        pv.usuario_lider_id,
        pv.cuadrante_id ?? "30000000-0000-4000-8000-000000000002",
        coord.lat,
        coord.lng,
        "Líder de Patrulla Verificadora",
        timestampSeed
      );
    }
  }

  // 2. Cuadrillas operativas (solo completa registros sin coordenadas previas)
  const cuadrillas = await db
    .selectFrom("cuadrilla")
    .select(["id", "cuadrante_id", "usuario_delegado_id", "latitud", "longitud"])
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .orderBy("id", "asc")
    .execute();

  for (let i = 0; i < cuadrillas.length; i++) {
    const c = cuadrillas[i];
    const tieneCoords = c.latitud !== null && c.latitud !== undefined && c.longitud !== null && c.longitud !== undefined;
    const base =
      COORDS_CUADRILLAS[c.id] ??
      (c.cuadrante_id ? FALLBACK_POR_CUADRANTE[c.cuadrante_id] : undefined) ?? {
        lat: -39.818,
        lng: -73.242,
      };
    const coord = tieneCoords
      ? { lat: Number(c.latitud), lng: Number(c.longitud) }
      : {
          lat: Number((base.lat - (i % 3) * 0.0011).toFixed(4)),
          lng: Number((base.lng - (i % 3) * 0.0011).toFixed(4)),
        };

    if (!tieneCoords) {
      await sql`
        UPDATE cuadrilla
        SET
          latitud = ${coord.lat},
          longitud = ${coord.lng},
          ubicacion = ST_SetSRID(ST_MakePoint(${coord.lng}, ${coord.lat}), 4326),
          ultima_actualizacion_ubicacion = ${timestampSeed}
        WHERE id = ${c.id}::uuid
      `.execute(db);
    }

    if (c.usuario_delegado_id) {
      await upsertUbicacionPersonal(
        c.usuario_delegado_id,
        c.cuadrante_id ?? "30000000-0000-4000-8000-000000000002",
        coord.lat,
        coord.lng,
        "Delegado de Cuadrilla",
        timestampSeed
      );
    }
  }

  // 3. Asistentes sociales en terreno (usuarios canónicos h25)
  for (const asis of COORDS_ASISTENTES) {
    await upsertUbicacionPersonal(
      asis.usuarioId,
      asis.cuadranteId,
      asis.lat,
      asis.lng,
      "Asistente Social en Terreno",
      timestampSeed
    );
  }

  console.log("Seed de ubicaciones H19 completado exitosamente.");
}

const ejecutadoDirectamente =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("seed-h19-mapa");

if (ejecutadoDirectamente) {
  sembrarUbicacionesMapaH19()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Error ejecutando seed H19:", err);
      await db.destroy();
      process.exit(1);
    });
}
