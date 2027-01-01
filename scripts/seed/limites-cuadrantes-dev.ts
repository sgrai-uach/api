import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { sql } from "kysely";
import { db } from "../../src/lib/db";
import {
  importarLimitesCuadrantesGeoJson,
  invalidarCacheLimitesCuadrantes,
  type GeoJsonLimitesFeatureCollection,
} from "../../src/modules/geolocalizacion/cuadrante-limites.importer";

/**
 * AVISO IMPORTANTE: POLÍGONOS NO OFICIALES – SOLO DESARROLLO LOCAL.
 *
 * Geometrías aproximadas (cajas de referencia sobre sectores de Valdivia) destinadas
 * únicamente a permitir el desarrollo y pruebas visuales de la capa de límites en
 * `sgrai-web` cuando no se dispone de cartografía oficial de SECPLAN/IDE.
 *
 * NUNCA debe ejecutarse en producción ni sobrescribir cuadrantes oficiales ya cargados.
 */
export const LIMITES_CUADRANTES_APROXIMADOS_DEV: GeoJsonLimitesFeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { codigo: "CUA_COSTA" },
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
      properties: { codigo: "CUA_NORTE" },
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
      properties: { codigo: "CUA_CALLE_CALLE" },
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
      properties: { codigo: "CUA_SUR" },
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
 * Siembra cuadrantes aproximados de desarrollo SOLO cuando `NODE_ENV !== 'production'`
 * y únicamente en cuadrantes cuya columna `limite` esté en `NULL`.
 */
export async function sembrarLimitesCuadrantesAproximados(): Promise<{
  omitidoPorProduccion: boolean;
  actualizadas: number;
  omitidas: number;
}> {
  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[seed:limites-dev] Omitido en entorno de producción (cuadrantes NO OFICIALES solo permitidos en desarrollo local)."
    );
    return { omitidoPorProduccion: true, actualizadas: 0, omitidas: 0 };
  }

  const colCheck = await sql<{ existe: boolean }>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'cuadrante'
        AND column_name = 'limite'
    ) AS existe
  `.execute(db);

  if (!colCheck.rows[0]?.existe) {
    console.warn(
      "[seed:limites-dev] La columna cuadrante.limite no existe aún. Ejecute 'npm run db:migrate' primero."
    );
    return { omitidoPorProduccion: false, actualizadas: 0, omitidas: 0 };
  }

  const resultado = await importarLimitesCuadrantesGeoJson(
    LIMITES_CUADRANTES_APROXIMADOS_DEV,
    { soloSiNulo: true }
  );

  // Asegurar colores y texturas accesibles por defecto de Migración 089
  const resColores = await sql`
    UPDATE cuadrante
    SET color = CASE codigo
          WHEN 'CUA_NORTE' THEN '#1B6F7D'
          WHEN 'CUA_SUR' THEN '#2E7D32'
          WHEN 'CUA_COSTA' THEN '#0284C7'
          WHEN 'CUA_CALLE_CALLE' THEN '#D97706'
          ELSE color
        END,
        textura = CASE codigo
          WHEN 'CUA_NORTE' THEN 'DIAGONAL_DER'
          WHEN 'CUA_SUR' THEN 'CUADRICULA'
          WHEN 'CUA_COSTA' THEN 'PUNTOS'
          WHEN 'CUA_CALLE_CALLE' THEN 'DIAGONAL_IZQ'
          ELSE textura
        END,
        actualizado_en = CURRENT_TIMESTAMP
    WHERE codigo IN ('CUA_NORTE', 'CUA_SUR', 'CUA_COSTA', 'CUA_CALLE_CALLE')
      AND color = '#1B6F7D'
      AND textura = 'SOLIDO'
  `.execute(db);

  if (Number(resColores.numAffectedRows ?? 0) > 0) {
    await invalidarCacheLimitesCuadrantes().catch(() => {});
  }

  console.log(
    `[seed:limites-dev] Límites aproximados (NO OFICIALES) cargados: ${resultado.actualizadas} actualizadas, ${resultado.omitidas} preservadas.`
  );

  return {
    omitidoPorProduccion: false,
    actualizadas: resultado.actualizadas,
    omitidas: resultado.omitidas,
  };
}

if (process.argv[1]?.includes("limites-cuadrantes-dev")) {
  sembrarLimitesCuadrantesAproximados()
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
