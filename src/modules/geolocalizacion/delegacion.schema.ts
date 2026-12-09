import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { MapaCapaMetaSchema } from "./mapa.schema";

extendZodWithOpenApi(z);

export const ListarLimitesDelegacionesQuerySchema = z.object({
  delegacionId: z
    .string()
    .uuid("El identificador de delegación debe ser un UUID válido.")
    .optional()
    .openapi({
      description: "Filtrar límites por UUID específico de delegación municipal",
      example: "30000000-0000-4000-8000-000000000001",
    }),
});

export type ListarLimitesDelegacionesQuery = z.infer<
  typeof ListarLimitesDelegacionesQuerySchema
>;

export const GeoJsonLimitesGeometrySchema = z.union([
  z.object({
    type: z.literal("Polygon"),
    coordinates: z.array(z.array(z.array(z.number()))),
  }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(z.array(z.array(z.array(z.number())))),
  }),
]);

export type GeoJsonLimitesGeometry = z.infer<
  typeof GeoJsonLimitesGeometrySchema
>;

export const DelegacionLimiteItemSchema = z.object({
  id: z.string().uuid().openapi({ example: "30000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "DEL_NORTE" }),
  nombre: z.string().openapi({ example: "Delegación Municipal Norte" }),
  direccion: z.string().nullable().openapi({ example: "Las Ánimas, Valdivia" }),
  descripcion: z.string().nullable().openapi({
    example: "Jurisdicción y cobertura territorial norte de Valdivia",
  }),
  geometry: GeoJsonLimitesGeometrySchema.nullable().openapi({
    description:
      "Geometría GeoJSON (Polygon o MultiPolygon en EPSG:4326) o null si aún no se cargó cartografía oficial",
  }),
});

export type DelegacionLimiteItem = z.infer<typeof DelegacionLimiteItemSchema>;

export const ListarLimitesDelegacionesResponseSchema = z.object({
  message: z.string().openapi({
    example: "Límites de delegaciones municipales obtenidos exitosamente.",
  }),
  data: z.array(DelegacionLimiteItemSchema),
  meta: MapaCapaMetaSchema,
});

export type ListarLimitesDelegacionesResponse = z.infer<
  typeof ListarLimitesDelegacionesResponseSchema
>;
