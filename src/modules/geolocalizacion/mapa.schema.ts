import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const LIMITE_MAXIMO_MAPA = 2000;

/**
 * Coordenadas base de referencia comunal para Valdivia (DGRD / Plaza de la República), EPSG:4326.
 */
export const COORDENADAS_BASE_VALDIVIA = {
  lat: -39.8142,
  lng: -73.2459,
  srid: 4326,
} as const;

export interface BoundingBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const REGEX_NUMERO_DECIMAL = /^-?\d+(?:\.\d+)?$/;

/**
 * Parsea y valida un string bbox con formato "minLng,minLat,maxLng,maxLat".
 * Rechaza segmentos vacíos o no numéricos antes de convertir a Number (BUG-H19-API-06).
 * Retorna null si el formato o los rangos WGS84 son inválidos.
 */
export function parsearBbox(bbox?: string | null): BoundingBox | null {
  if (!bbox) return null;
  const partes = bbox.split(",").map((p) => p.trim());
  if (partes.length !== 4 || partes.some((p) => !REGEX_NUMERO_DECIMAL.test(p))) {
    return null;
  }

  const nums = partes.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const [minLng, minLat, maxLng, maxLat] = nums;
  if (minLng < -180 || maxLng > 180 || minLng >= maxLng) return null;
  if (minLat < -90 || maxLat > 90 || minLat >= maxLat) return null;

  return { minLng, minLat, maxLng, maxLat };
}

export const BboxParamSchema = z
  .string()
  .trim()
  .superRefine((val, ctx) => {
    if (!parsearBbox(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "El parámetro bbox debe tener formato 'minLng,minLat,maxLng,maxLat' con coordenadas WGS84 válidas (min < max).",
      });
    }
  })
  .openapi({
    type: "string",
    description:
      "Bounding box opcional para acotar el área visible del mapa (minLng,minLat,maxLng,maxLat en EPSG:4326)",
    example: "-73.45,-39.90,-73.15,-39.75",
  });

export const BboxQueryParamSchema = BboxParamSchema;

export const GeoJsonPointSchema = z.object({
  type: z.literal("Point"),
  coordinates: z.tuple([z.number(), z.number()]).openapi({
    description: "Coordenadas [longitud, latitud] en sistema WGS84 (EPSG:4326)",
    example: [-73.2459, -39.8142],
  }),
});

export const MapaFiltroBaseQuerySchema = z.object({
  bbox: BboxParamSchema.optional(),
  delegacionId: z
    .string()
    .uuid("El identificador de delegación debe ser un UUID válido.")
    .optional()
    .openapi({
      description: "Filtrar elementos georreferenciados por UUID de delegación territorial",
      example: "30000000-0000-4000-8000-000000000001",
    }),
});

export type MapaFiltroBaseQuery = z.infer<typeof MapaFiltroBaseQuerySchema>;

export const DelegacionResumenMapaSchema = z.object({
  id: z.string().uuid().openapi({ example: "30000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "DEL_NORTE" }),
  nombre: z.string().openapi({ example: "Delegación Municipal Norte" }),
});

export type DelegacionResumenMapa = z.infer<typeof DelegacionResumenMapaSchema>;

export const MisionActivaMapaSchema = z.object({
  id: z.string().uuid().openapi({ example: "70000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "MIS-2026-0001" }),
  tipoMision: z.string().openapi({ example: "VERIFICACION" }),
  estado: z.string().openapi({ example: "EN_CURSO" }),
});

export type MisionActivaMapa = z.infer<typeof MisionActivaMapaSchema>;

export const MapaCapaMetaSchema = z.object({
  total: z.number().int().min(0).openapi({
    description: "Total de elementos activos encontrados antes de aplicar el tope de seguridad",
    example: 42,
  }),
  devueltos: z.number().int().min(0).openapi({
    description: "Cantidad de elementos efectivamente incluidos en la respuesta",
    example: 42,
  }),
  limite: z.number().int().positive().openapi({
    description: "Tope máximo de elementos permitidos por consulta cartográfica",
    example: LIMITE_MAXIMO_MAPA,
  }),
  truncado: z.boolean().openapi({
    description: "Indica si el resultado fue acotado por superar el tope máximo",
    example: false,
  }),
});

export type MapaCapaMeta = z.infer<typeof MapaCapaMetaSchema>;
