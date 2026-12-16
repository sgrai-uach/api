import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  MapaFiltroBaseQuerySchema,
  DelegacionResumenMapaSchema,
  MisionActivaMapaSchema,
  MapaCapaMetaSchema,
} from "@/modules/geolocalizacion/mapa.schema";
import {
  FiltrosSupervisorBaseFields,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";
import { PrioridadIncidenteEnum } from "./incidente-kanban.schema";

extendZodWithOpenApi(z);

export const EstadoIncidenteActivoMapaEnum = z.enum([
  "REPORTADO",
  "VERIFICANDO",
  "EN_ATENCION",
]);

export type EstadoIncidenteActivoMapa = z.infer<
  typeof EstadoIncidenteActivoMapaEnum
>;

export const ListarIncidentesMapaQuerySchema = MapaFiltroBaseQuerySchema.extend({
  estado: EstadoIncidenteActivoMapaEnum.optional().openapi({
    description: "Filtrar incidentes activos por estado operativo",
    example: "EN_ATENCION",
  }),
  prioridad: PrioridadIncidenteEnum.optional().openapi({
    description: "Filtrar incidentes activos por nivel de prioridad",
    example: "ALTA",
  }),
  fechaDesde: FiltrosSupervisorBaseFields.fechaDesde,
  fechaHasta: FiltrosSupervisorBaseFields.fechaHasta,
  eventoAtpId: FiltrosSupervisorBaseFields.eventoAtpId,
  busqueda: FiltrosSupervisorBaseFields.busqueda,
}).superRefine(validarRangoFechasSupervisor);

export type ListarIncidentesMapaQuery = z.infer<
  typeof ListarIncidentesMapaQuerySchema
>;

export const IncidenteMapaItemSchema = z.object({
  id: z.string().uuid().openapi({ example: "a0000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "INC-2026-0001" }),
  folio: z.string().openapi({ example: "FOL-2026-0001" }),
  tipoIncidenteNombre: z.string().nullable().openapi({ example: "Inundación" }),
  tipoAfectacion: z.string().openapi({ example: "Anegamiento de calzada" }),
  descripcion: z.string().nullable().openapi({
    example: "Acumulación de agua lluvia en intersección principal",
  }),
  direccion: z.string().openapi({ example: "Av. Picarte 1230, Valdivia" }),
  latitud: z.number().openapi({ example: -39.8256 }),
  longitud: z.number().openapi({ example: -73.2321 }),
  estado: EstadoIncidenteActivoMapaEnum.openapi({ example: "VERIFICANDO" }),
  prioridad: PrioridadIncidenteEnum.openapi({ example: "ALTA" }),
  requiereAsistenciaSocial: z.boolean().openapi({ example: false }),
  delegacion: DelegacionResumenMapaSchema.nullable(),
  misionActiva: MisionActivaMapaSchema.nullable(),
  creadoEn: z.string().openapi({ example: "2026-12-01T12:00:00.000Z" }),
  actualizadoEn: z.string().openapi({ example: "2026-12-01T12:15:00.000Z" }),
});

export type IncidenteMapaItem = z.infer<typeof IncidenteMapaItemSchema>;

export const ListarIncidentesMapaResponseSchema = z.object({
  message: z.string().openapi({
    example: "Capa de incidentes activos obtenida exitosamente.",
  }),
  data: z.array(IncidenteMapaItemSchema),
  meta: MapaCapaMetaSchema,
});

export type ListarIncidentesMapaResponse = z.infer<
  typeof ListarIncidentesMapaResponseSchema
>;
