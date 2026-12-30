import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const FuenteGeocodificacionSchema = z
  .enum(["nominatim", "sector", "sin_coincidencia"])
  .openapi("FuenteGeocodificacion", {
    description:
      "Origen de la resolución geográfica: nominatim (OSM exacto/calle), sector (referencia comunal de respaldo) o sin_coincidencia.",
  });

export type FuenteGeocodificacion = z.infer<typeof FuenteGeocodificacionSchema>;

export const FuenteGeocodificacionInversaSchema = z
  .enum(["nominatim", "sector"])
  .openapi("FuenteGeocodificacionInversa", {
    description:
      "Origen de la geocodificación inversa: nominatim (OSM) o sector (referencia comunal más cercana).",
  });

export type FuenteGeocodificacionInversa = z.infer<
  typeof FuenteGeocodificacionInversaSchema
>;

export const GeocodificarDireccionQuerySchema = z.object({
  direccion: z
    .string()
    .trim()
    .min(3, { message: "La dirección debe tener al menos 3 caracteres." })
    .max(240, { message: "La dirección no puede superar 240 caracteres." })
    .openapi({
      description: "Dirección o punto de referencia en la comuna de Valdivia.",
      example: "Beauchef 600, Valdivia",
    }),
});

export type GeocodificarDireccionQuery = z.infer<
  typeof GeocodificarDireccionQuerySchema
>;

export const GeocodificarInversaQuerySchema = z.object({
  latitud: z
    .preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce
        .number({ message: "La latitud debe ser un número válido." })
        .finite({ message: "La latitud debe ser un número finito." })
        .min(-90, { message: "La latitud debe estar entre -90 y 90." })
        .max(90, { message: "La latitud debe estar entre -90 y 90." })
    )
    .openapi({
      description: "Latitud WGS84.",
      example: -39.8178,
    }),
  longitud: z
    .preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce
        .number({ message: "La longitud debe ser un número válido." })
        .finite({ message: "La longitud debe ser un número finito." })
        .min(-180, { message: "La longitud debe estar entre -180 y 180." })
        .max(180, { message: "La longitud debe estar entre -180 y 180." })
    )
    .openapi({
      description: "Longitud WGS84.",
      example: -73.2401,
    }),
});

export type GeocodificarInversaQuery = z.infer<
  typeof GeocodificarInversaQuerySchema
>;

export const GeocodificarDireccionDataSchema = z
  .object({
    latitud: z.number().nullable(),
    longitud: z.number().nullable(),
    fuente: FuenteGeocodificacionSchema,
    esAproximada: z.boolean(),
    direccionResuelta: z.string().nullable(),
  })
  .openapi("GeocodificarDireccionData");

export type GeocodificarDireccionData = z.infer<
  typeof GeocodificarDireccionDataSchema
>;

export const GeocodificarDireccionResponseSchema = z
  .object({
    data: GeocodificarDireccionDataSchema,
  })
  .openapi("GeocodificarDireccionResponse");

export const GeocodificarInversaDataSchema = z
  .object({
    direccion: z.string().nullable(),
    fuente: FuenteGeocodificacionInversaSchema,
  })
  .openapi("GeocodificarInversaData");

export type GeocodificarInversaData = z.infer<
  typeof GeocodificarInversaDataSchema
>;

export const GeocodificarInversaResponseSchema = z
  .object({
    data: GeocodificarInversaDataSchema,
  })
  .openapi("GeocodificarInversaResponse");
