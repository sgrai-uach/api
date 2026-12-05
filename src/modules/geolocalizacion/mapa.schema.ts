import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * Coordenadas base de referencia comunal para Valdivia (DGRD / Plaza de la República), EPSG:4326.
 */
export const COORDENADAS_BASE_VALDIVIA = {
  lat: -39.8142,
  lng: -73.2459,
  srid: 4326,
} as const;

export const BboxTupleSchema = z
  .tuple([
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
  ])
  .refine(([minLng, minLat, maxLng, maxLat]) => minLng < maxLng && minLat < maxLat, {
    message: "El bounding box debe cumplir minLng < maxLng y minLat < maxLat.",
  });

export type BboxTuple = z.infer<typeof BboxTupleSchema>;

export const BboxQueryParamSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const partes = val.split(",").map((p) => Number(p.trim()));
    if (partes.length !== 4 || partes.some((n) => !Number.isFinite(n))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El parámetro bbox debe tener el formato 'minLng,minLat,maxLng,maxLat'.",
      });
      return z.NEVER;
    }
    const parsed = BboxTupleSchema.safeParse(partes);
    if (!parsed.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.error.issues[0]?.message ?? "Bounding box inválido.",
      });
      return z.NEVER;
    }
    return parsed.data;
  })
  .openapi({
    type: "string",
    description: "Bounding box geográfico EPSG:4326: minLng,minLat,maxLng,maxLat",
    example: "-73.30,-39.88,-73.18,-39.76",
  });

export const GeoJsonPointSchema = z.object({
  type: z.literal("Point"),
  coordinates: z.tuple([z.number(), z.number()]).openapi({
    description: "Coordenadas [longitud, latitud] en sistema WGS84 (EPSG:4326)",
    example: [-73.2459, -39.8142],
  }),
});
