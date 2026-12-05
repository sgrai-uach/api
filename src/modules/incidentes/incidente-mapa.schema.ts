import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  EstadoIncidenteEnum,
  PrioridadIncidenteEnum,
} from "./incidente-kanban.schema";
import {
  BboxQueryParamSchema,
  GeoJsonPointSchema,
} from "@/modules/geolocalizacion/mapa.schema";

extendZodWithOpenApi(z);

export const ESTADOS_INCIDENTE_ACTIVOS = [
  "REPORTADO",
  "VERIFICANDO",
  "EN_ATENCION",
] as const;

export const ListarIncidentesMapaQuerySchema = z.object({
  estado: EstadoIncidenteEnum.optional().openapi({
    description:
      "Filtrar por estado específico; por defecto retorna únicamente incidentes activos (REPORTADO, VERIFICANDO, EN_ATENCION)",
    example: "REPORTADO",
  }),
  prioridad: PrioridadIncidenteEnum.optional().openapi({
    description: "Filtrar por nivel de prioridad",
    example: "ALTA",
  }),
  delegacionId: z
    .string()
    .uuid("El identificador de delegación debe ser un UUID válido")
    .optional()
    .openapi({
      description: "Filtrar por UUID de delegación territorial",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  requiereAsistenciaSocial: z
    .preprocess((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return val;
    }, z.boolean())
    .optional()
    .openapi({
      description:
        "Filtrar incidentes con requerimiento de Ficha FIBE (requiere_asistencia_social = true)",
      example: true,
    }),
  bbox: BboxQueryParamSchema.optional(),
});

export type ListarIncidentesMapaQuery = z.infer<typeof ListarIncidentesMapaQuerySchema>;

export const IncidenteMapaPropertiesSchema = z.object({
  id: z.string().uuid(),
  folio: z.string().nullable(),
  codigo: z.string(),
  tipoAfectacion: z.string(),
  prioridad: z.string(),
  estado: z.string(),
  direccionTexto: z.string(),
  requiereAsistenciaSocial: z.boolean(),
  delegacionId: z.string().uuid().nullable(),
  delegacionNombre: z.string().nullable(),
  misionActivaId: z.string().uuid().nullable(),
  creadoEn: z.string(),
});

export const IncidenteMapaFeatureSchema = z.object({
  type: z.literal("Feature"),
  id: z.string().uuid(),
  geometry: GeoJsonPointSchema,
  properties: IncidenteMapaPropertiesSchema,
});

export type IncidenteMapaFeatureDTO = z.infer<typeof IncidenteMapaFeatureSchema>;

export const IncidentesMapaResponseSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(IncidenteMapaFeatureSchema),
  metadata: z.object({
    total: z.number().int().nonnegative(),
    srid: z.literal(4326),
  }),
});

export type IncidentesMapaResponseDTO = z.infer<typeof IncidentesMapaResponseSchema>;
