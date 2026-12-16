import { z } from "zod";
import { sql } from "kysely";
import { db } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";

export const CODIGOS_DELEGACIONES_OFICIALES = [
  "DEL_NORTE",
  "DEL_SUR",
  "DEL_COSTA",
  "DEL_CALLE_CALLE",
] as const;

export const REDIS_CACHE_LIMITES_KEY = "mapa:delegaciones:limites:todas";
export const REDIS_CACHE_LIMITES_PREFIJO = "mapa:delegaciones:limites:";

const PuntoWgs84Schema = z
  .tuple([
    z
      .number()
      .finite()
      .min(-180, "La longitud GeoJSON debe estar entre -180 y 180 grados.")
      .max(180, "La longitud GeoJSON debe estar entre -180 y 180 grados."),
    z
      .number()
      .finite()
      .min(-90, "La latitud GeoJSON debe estar entre -90 y 90 grados.")
      .max(90, "La latitud GeoJSON debe estar entre -90 y 90 grados."),
  ])
  .rest(z.number().finite());

const PolygonCoordsSchema = z.array(z.array(PuntoWgs84Schema).min(4)).min(1);
const MultiPolygonCoordsSchema = z.array(PolygonCoordsSchema).min(1);

const GeoJsonGeometryLimitesSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("Polygon"),
    coordinates: PolygonCoordsSchema,
  }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: MultiPolygonCoordsSchema,
  }),
]);

export const GeoJsonLimitesFeatureCollectionSchema = z
  .object({
    type: z.literal("FeatureCollection"),
    crs: z
      .object({
        type: z.string().optional(),
        properties: z.object({ name: z.string().optional() }).optional(),
      })
      .optional(),
    features: z
      .array(
        z.object({
          type: z.literal("Feature"),
          properties: z.object({
            codigo: z.enum(CODIGOS_DELEGACIONES_OFICIALES, {
              message: `El campo properties.codigo debe ser uno de: ${CODIGOS_DELEGACIONES_OFICIALES.join(", ")}.`,
            }),
          }),
          geometry: GeoJsonGeometryLimitesSchema,
        })
      )
      .min(1, "El GeoJSON debe contener al menos una feature."),
  })
  .superRefine((fc, ctx) => {
    const crsNombre = fc.crs?.properties?.name;
    if (
      crsNombre &&
      !crsNombre.includes("4326") &&
      !crsNombre.toUpperCase().includes("CRS84")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["crs"],
        message: `CRS no soportado '${crsNombre}'. Se requiere EPSG:4326 / WGS84.`,
      });
    }

    const vistos = new Set<string>();
    fc.features.forEach((f, idx) => {
      if (vistos.has(f.properties.codigo)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["features", idx, "properties", "codigo"],
          message: `Código de delegación duplicado en el GeoJSON: '${f.properties.codigo}'.`,
        });
      }
      vistos.add(f.properties.codigo);
    });
  });

export type GeoJsonLimitesFeatureCollection = z.infer<
  typeof GeoJsonLimitesFeatureCollectionSchema
>;

export interface ResultadoImportacionLimites {
  actualizadas: number;
  omitidas: number;
  codigosActualizados: string[];
}

/**
 * Invalida las claves de caché Redis asociadas a los límites de delegaciones.
 */
export async function invalidarCacheLimitesDelegaciones(): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;

  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    const keys = await redis.keys(`${REDIS_CACHE_LIMITES_PREFIJO}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (err) {
    console.warn("[Cache Limites Delegaciones Warning]:", err);
  }
}

/**
 * Valida un GeoJSON FeatureCollection y persiste las geometrías (EPSG:4326 MultiPolygon)
 * en la tabla `delegacion` dentro de una transacción atómica de PostgreSQL/PostGIS.
 */
export async function importarLimitesDelegacionesGeoJson(
  geojsonRaw: unknown,
  opciones?: { soloSiNulo?: boolean }
): Promise<ResultadoImportacionLimites> {
  const validacion = GeoJsonLimitesFeatureCollectionSchema.safeParse(geojsonRaw);
  if (!validacion.success) {
    const detalle = validacion.error.issues
      .map((i) => `${i.path.join(".") || "geojson"}: ${i.message}`)
      .join(" | ");
    throw new Error(`GeoJSON de límites inválido: ${detalle}`);
  }

  const soloSiNulo = Boolean(opciones?.soloSiNulo);
  const codigosActualizados: string[] = [];
  let omitidas = 0;

  await db.transaction().execute(async (trx) => {
    for (const feature of validacion.data.features) {
      const codigo = feature.properties.codigo;
      const geomJson = JSON.stringify(feature.geometry);

      const validacionPostgis = await sql<{
        es_valida: boolean;
        razon: string | null;
      }>`
        SELECT
          ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)) AS es_valida,
          ST_IsValidReason(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)) AS razon
      `.execute(trx);

      const filaValidacion = validacionPostgis.rows[0];
      if (!filaValidacion?.es_valida) {
        throw new Error(
          `Geometría PostGIS inválida para '${codigo}': ${filaValidacion?.razon ?? "motivo desconocido"}`
        );
      }

      const resultadoUpdate = soloSiNulo
        ? await sql`
            UPDATE delegacion
            SET
              limite = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)),
              actualizado_en = CURRENT_TIMESTAMP
            WHERE codigo = ${codigo}
              AND limite IS NULL
          `.execute(trx)
        : await sql`
            UPDATE delegacion
            SET
              limite = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326)),
              actualizado_en = CURRENT_TIMESTAMP
            WHERE codigo = ${codigo}
          `.execute(trx);

      const numActualizadas = Number(resultadoUpdate.numAffectedRows ?? 0);
      if (numActualizadas > 0) {
        codigosActualizados.push(codigo);
      } else if (soloSiNulo) {
        omitidas++;
      } else {
        throw new Error(
          `No existe ninguna delegación activa/registrada con el código '${codigo}'.`
        );
      }
    }
  });

  await invalidarCacheLimitesDelegaciones();

  return {
    actualizadas: codigosActualizados.length,
    omitidas,
    codigosActualizados,
  };
}
