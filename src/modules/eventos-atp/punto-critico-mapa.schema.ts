import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  DelegacionResumenMapaSchema,
  MapaCapaMetaSchema,
  MapaFiltroBaseQuerySchema,
} from "@/modules/geolocalizacion/mapa.schema";
import { PrioridadPuntoCriticoSchema } from "./punto-critico.schema";

extendZodWithOpenApi(z);

export const ListarPuntosCriticosMapaQuerySchema = MapaFiltroBaseQuerySchema.extend({
  prioridad: PrioridadPuntoCriticoSchema.optional().openapi({
    description: "Filtrar puntos críticos activos por nivel de prioridad de riesgo",
    example: "ALTA",
  }),
});

export type ListarPuntosCriticosMapaQuery = z.infer<
  typeof ListarPuntosCriticosMapaQuerySchema
>;

export const PuntoCriticoMapaItemSchema = z.object({
  id: z.string().uuid().openapi({ example: "40000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "PC-SUR-001" }),
  nombre: z.string().openapi({
    example: "Sector Humedal Angachilla - Pasaje Los Robles",
  }),
  descripcion: z.string().nullable().openapi({
    example: "Zona baja propensa a anegamiento por desborde invernal",
  }),
  tipoRiesgo: z.string().nullable().openapi({
    example: "Inundación y anegamiento",
  }),
  prioridad: PrioridadPuntoCriticoSchema.openapi({
    description: "Nivel de riesgo utilizado para simbología cartográfica (BAJA, MEDIA, ALTA, CRITICA)",
    example: "ALTA",
  }),
  latitud: z.number().openapi({ example: -39.8456 }),
  longitud: z.number().openapi({ example: -73.2389 }),
  delegacion: DelegacionResumenMapaSchema.nullable(),
  misionesPreventivasActivas: z.number().int().min(0).openapi({
    description: "Cantidad de misiones preventivas activas (PLANIFICADA, DESPACHADA, EN_CURSO) vinculadas al punto crítico",
    example: 1,
  }),
  creadoEn: z.string().openapi({ example: "2026-06-15T12:00:00.000Z" }),
  actualizadoEn: z.string().nullable().openapi({
    example: "2026-10-01T10:00:00.000Z",
  }),
});

export type PuntoCriticoMapaItem = z.infer<typeof PuntoCriticoMapaItemSchema>;

export const ListarPuntosCriticosMapaResponseSchema = z.object({
  message: z.string().openapi({
    example: "Capa de puntos críticos activos obtenida exitosamente.",
  }),
  data: z.array(PuntoCriticoMapaItemSchema),
  meta: MapaCapaMetaSchema,
});

export type ListarPuntosCriticosMapaResponse = z.infer<
  typeof ListarPuntosCriticosMapaResponseSchema
>;
