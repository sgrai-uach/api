import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { MapaCapaMetaSchema } from "./mapa.schema";
import { TEXTURAS_CUADRANTE } from "./cuadrante-spatial";

extendZodWithOpenApi(z);

export const ListarLimitesCuadrantesQuerySchema = z.object({
  cuadranteId: z
    .string()
    .uuid("El identificador de cuadrante debe ser un UUID válido.")
    .optional()
    .openapi({
      description: "Filtrar límites por UUID específico de cuadrante",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  incluirConteoIncidentes: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true")
    .openapi({
      description:
        "Cuando es true y el usuario está autenticado con permiso operativo, incluye el conteo de incidentes activos por cuadrante.",
    }),
});

export type ListarLimitesCuadrantesQuery = z.infer<
  typeof ListarLimitesCuadrantesQuerySchema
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

export const CuadranteLimiteItemSchema = z.object({
  id: z.string().uuid().openapi({ example: "30000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "CUA_NORTE" }),
  nombre: z.string().openapi({ example: "Cuadrante Norte" }),
  direccion: z.string().nullable().openapi({ example: "Las Ánimas, Valdivia" }),
  descripcion: z.string().nullable().openapi({
    example: "Jurisdicción y cobertura territorial norte de Valdivia",
  }),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).openapi({ example: "#1B6F7D" }),
  textura: z.enum(TEXTURAS_CUADRANTE).openapi({ example: "DIAGONAL_DER" }),
  incidentesActivosCount: z.number().int().nonnegative().nullable().openapi({
    description:
      "Cantidad de incidentes activos dentro del cuadrante (solo disponible para usuarios autenticados con permiso operativo; null en caso contrario).",
    example: 3,
  }),
  geometry: GeoJsonLimitesGeometrySchema.nullable().openapi({
    description:
      "Geometría GeoJSON (Polygon o MultiPolygon en EPSG:4326) o null si aún no se cargó cartografía",
  }),
});

export type CuadranteLimiteItem = z.infer<typeof CuadranteLimiteItemSchema>;

export const ListarLimitesCuadrantesResponseSchema = z.object({
  message: z.string().openapi({
    example: "Límites de cuadrantes obtenidos exitosamente.",
  }),
  data: z.array(CuadranteLimiteItemSchema),
  meta: MapaCapaMetaSchema,
});

export type ListarLimitesCuadrantesResponse = z.infer<
  typeof ListarLimitesCuadrantesResponseSchema
>;
