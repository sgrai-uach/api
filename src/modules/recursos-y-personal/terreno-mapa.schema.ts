import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  BboxQueryParamSchema,
  GeoJsonPointSchema,
} from "@/modules/geolocalizacion/mapa.schema";
import { TipoUnidadTelemetriaEnum } from "@/modules/geolocalizacion/telemetria.schema";

extendZodWithOpenApi(z);

export const ListarRecursosTerrenoMapaQuerySchema = z.object({
  tipoUnidad: TipoUnidadTelemetriaEnum.optional().openapi({
    description:
      "Filtrar por tipo de unidad en terreno: PATRULLA, CUADRILLA o ASISTENTE_SOCIAL",
    example: "PATRULLA",
  }),
  delegacionId: z
    .string()
    .uuid("El identificador de delegación debe ser un UUID válido")
    .optional()
    .openapi({
      description: "Filtrar por UUID de delegación territorial",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  estado: z.string().trim().min(1).optional().openapi({
    description: "Filtrar por estado operativo de la unidad",
    example: "DISPONIBLE",
  }),
  soloUbicacionReciente: z
    .preprocess((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return val;
    }, z.boolean())
    .optional()
    .openapi({
      description:
        "Si es true, filtra únicamente unidades con ubicación actualizada en los últimos 30 minutos",
      example: true,
    }),
  bbox: BboxQueryParamSchema.optional(),
});

export type ListarRecursosTerrenoMapaQuery = z.infer<
  typeof ListarRecursosTerrenoMapaQuerySchema
>;

export const RecursoTerrenoMapaPropertiesSchema = z.object({
  id: z.string().uuid(),
  personalId: z.string().uuid().nullable(),
  usuarioId: z.string().uuid().nullable(),
  tipoUnidad: TipoUnidadTelemetriaEnum,
  nombre: z.string(),
  codigo: z.string().nullable(),
  estado: z.string(),
  delegacionId: z.string().uuid().nullable(),
  delegacionNombre: z.string().nullable(),
  misionActivaId: z.string().uuid().nullable(),
  ultimaActualizacionUbicacion: z.string().nullable(),
  ubicacionReciente: z.boolean(),
});

export const RecursoTerrenoMapaFeatureSchema = z.object({
  type: z.literal("Feature"),
  id: z.string().uuid(),
  geometry: GeoJsonPointSchema,
  properties: RecursoTerrenoMapaPropertiesSchema,
});

export type RecursoTerrenoMapaFeatureDTO = z.infer<
  typeof RecursoTerrenoMapaFeatureSchema
>;

export const RecursosTerrenoMapaResponseSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(RecursoTerrenoMapaFeatureSchema),
  metadata: z.object({
    total: z.number().int().nonnegative(),
    srid: z.literal(4326),
  }),
});

export type RecursosTerrenoMapaResponseDTO = z.infer<
  typeof RecursosTerrenoMapaResponseSchema
>;
