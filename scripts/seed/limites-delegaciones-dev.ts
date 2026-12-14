import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { sql } from "kysely";
import { db } from "../../src/lib/db";
import {
  importarLimitesDelegacionesGeoJson,
  type GeoJsonLimitesFeatureCollection,
} from "../../src/modules/geolocalizacion/delegacion-limites.importer";

/**
 * AVISO IMPORTANTE: POLÍGONOS NO OFICIALES – SOLO DESARROLLO LOCAL.
 *
 * Geometrías aproximadas (cajas de referencia sobre sectores de Valdivia) destinadas
 * únicamente a permitir el desarrollo y pruebas visuales de la capa de límites en
 * `sgrai-web` cuando no se dispone de cartografía oficial de SECPLAN/IDE.
 *
 * NUNCA debe ejecutarse en producción ni sobrescribir polígonos oficiales ya cargados.
 */
export const LIMITES_DELEGACIONES_APROXIMADOS_DEV: GeoJsonLimitesFeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { codigo: "DEL_COSTA" },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [-73.44, -39.89],
              [-73.3, -39.89],
              [-73.3, -39.77],
              [-73.44, -39.77],
              [-73.44, -39.89],
            ],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: { codigo: "DEL_NORTE" },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [-73.3, -39.81],
              [-73.18, -39.81],
              [-73.18, -39.77],
              [-73.3, -39.77],
              [-73.3, -39.81],
            ],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: { codigo: "DEL_CALLE_CALLE" },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [-73.3, -39.835],
              [-73.14, -39.835],
              [-73.14, -39.81],
              [-73.3, -39.81],
              [-73.3, -39.835],
            ],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: { codigo: "DEL_SUR" },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [-73.3, -39.89],
              [-73.18, -39.89],
              [-73.18, -39.835],
              [-73.3, -39.835],
              [-73.3, -39.89],
            ],
          ],
        ],
      },
    },
  ],
};

/**
 * Siembra polígonos aproximados de desarrollo SOLO cuando `NODE_ENV !== 'production'`
 * y únicamente en delegaciones cuya columna `limite` esté en `NULL`.
 */
export async function sembrarLimitesDelegacionesAproximados(): Promise<{
  omitidoPorProduccion: boolean;
  actualizadas: number;
  omitidas: number;
}> {
  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[seed:limites-dev] Omitido en entorno de producción (polígonos NO OFICIALES solo permitidos en desarrollo local)."
    );
    return { omitidoPorProduccion: true, actualizadas: 0, omitidas: 0 };
  }

  const colCheck = await sql<{ existe: boolean }>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'delegacion'
        AND column_name = 'limite'
    ) AS existe
  `.execute(db);

  if (!colCheck.rows[0]?.existe) {
    console.warn(
      "[seed:limites-dev] La columna delegacion.limite no existe aún. Ejecute 'npm run db:migrate' primero."
    );
    return { omitidoPorProduccion: false, actualizadas: 0, omitidas: 0 };
  }

  const resultado = await importarLimitesDelegacionesGeoJson(
    LIMITES_DELEGACIONES_APROXIMADOS_DEV,
    { soloSiNulo: true }
  );

  console.log(
    `[seed:limites-dev] Límites aproximados (NO OFICIALES) cargados: ${resultado.actualizadas} actualizadas, ${resultado.omitidas} preservadas.`
  );

  return {
    omitidoPorProduccion: false,
    actualizadas: resultado.actualizadas,
    omitidas: resultado.omitidas,
  };
}

if (process.argv[1]?.includes("limites-delegaciones-dev")) {
  sembrarLimitesDelegacionesAproximados()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err: unknown) => {
      console.error("[seed:limites-dev] Error:", err);
      await db.destroy();
      process.exit(1);
    });
}
