import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  MapaFiltroBaseQuerySchema,
  CuadranteResumenMapaSchema,
  MisionActivaMapaSchema,
  MapaCapaMetaSchema,
  GeoJsonPointSchema,
} from "@/modules/geolocalizacion/mapa.schema";
import {
  FiltrosSupervisorBaseFields,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";
import { PrioridadIncidenteEnum } from "./incidente-kanban.schema";

extendZodWithOpenApi(z);

export const EstadoIncidenteActivoMapaEnum = z.enum([
  "REPORTADO",
  "DERIVADO_CUADRANTE",
  "VERIFICANDO",
  "EN_ATENCION",
]);

export type EstadoIncidenteActivoMapa = z.infer<
  typeof EstadoIncidenteActivoMapaEnum
>;

export const FormatoMapaEnum = z.enum(["estandar", "geojson"]);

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
  formato: FormatoMapaEnum.optional().openapi({
    description:
      "Formato de respuesta: 'estandar' (por defecto, compatible con HU-49) o 'geojson' (FeatureCollection EPSG:4326 para H19)",
    example: "estandar",
  }),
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
  cuadrante: CuadranteResumenMapaSchema.nullable(),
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

export const IncidenteMapaFeatureSchema = z.object({
  type: z.literal("Feature"),
  id: z.string().uuid(),
  geometry: GeoJsonPointSchema,
  properties: z.object({
    id: z.string().uuid(),
    folio: z.string().nullable(),
    codigo: z.string(),
    tipoAfectacion: z.string(),
    prioridad: z.string(),
    estado: z.string(),
    direccionTexto: z.string(),
    requiereAsistenciaSocial: z.boolean(),
    cuadranteId: z.string().uuid().nullable(),
    cuadranteNombre: z.string().nullable(),
    misionActivaId: z.string().uuid().nullable(),
    creadoEn: z.string(),
  }),
});

export const IncidentesMapaGeoJsonResponseSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(IncidenteMapaFeatureSchema),
  metadata: z.object({
    total: z.number().int().nonnegative(),
    srid: z.literal(4326),
  }),
});

export type IncidentesMapaGeoJsonResponse = z.infer<
  typeof IncidentesMapaGeoJsonResponseSchema
>;
