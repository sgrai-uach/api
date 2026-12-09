import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  DelegacionResumenMapaSchema,
  MapaCapaMetaSchema,
  MapaFiltroBaseQuerySchema,
} from "@/modules/geolocalizacion/mapa.schema";

extendZodWithOpenApi(z);

export const EstadoRecursoMapaEnum = z.enum([
  "DISPONIBLE",
  "EN_MANTENCION",
  "BAJO_STOCK",
]);

export type EstadoRecursoMapa = z.infer<typeof EstadoRecursoMapaEnum>;

export const ListarRecursosMapaQuerySchema = MapaFiltroBaseQuerySchema.extend({
  estado: EstadoRecursoMapaEnum.optional().openapi({
    description:
      "Filtrar recursos individuales por estado operativo visible en mapa (excluye ASIGNADO y NO_DISPONIBLE)",
    example: "DISPONIBLE",
  }),
});

export type ListarRecursosMapaQuery = z.infer<
  typeof ListarRecursosMapaQuerySchema
>;

export const RecursoMapaItemSchema = z.object({
  id: z.string().uuid().openapi({ example: "e1000000-0000-4000-8000-000000000001" }),
  nombre: z.string().openapi({ example: 'Motobomba Caudal 4"' }),
  esIndividual: z.boolean().openapi({ example: true }),
  estado: EstadoRecursoMapaEnum.openapi({ example: "DISPONIBLE" }),
  descripcion: z.string().nullable().openapi({
    example: "Equipo móvil de achique de alto caudal",
  }),
  detalles: z.record(z.string(), z.unknown()).openapi({
    description: "Especificaciones técnicas del activo (patente, marca, modelo, etc.)",
  }),
  latitud: z.number().openapi({ example: -39.8142 }),
  longitud: z.number().openapi({ example: -73.2459 }),
  delegacion: DelegacionResumenMapaSchema.nullable(),
  actualizadoEn: z.string().openapi({ example: "2026-12-01T12:00:00.000Z" }),
});

export type RecursoMapaItem = z.infer<typeof RecursoMapaItemSchema>;

export const ListarRecursosMapaResponseSchema = z.object({
  message: z.string().openapi({
    example: "Capa de recursos individuales obtenida exitosamente.",
  }),
  data: z.array(RecursoMapaItemSchema),
  meta: MapaCapaMetaSchema,
});

export type ListarRecursosMapaResponse = z.infer<
  typeof ListarRecursosMapaResponseSchema
>;
