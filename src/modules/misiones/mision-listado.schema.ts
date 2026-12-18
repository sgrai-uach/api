import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  PaginationQuerySchema,
  PaginationMetaSchema,
} from "@/lib/shared/pagination.schema";
import {
  FiltrosSupervisorBaseFields,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";
import { EstadoNotificacionMisionEnum } from "./notificacion-mision.schema";

extendZodWithOpenApi(z);

export const EstadoMisionEnum = z.enum([
  "PLANIFICADA",
  "DESPACHADA",
  "EN_CURSO",
  "COMPLETADA",
  "CANCELADA",
  "RECHAZADA",
]);

export const TipoMisionEnum = z.enum([
  "VERIFICACION",
  "ATENCION_CUADRILLA",
  "PREVENCION",
  "RECUPERACION",
  "ASISTENCIA_SOCIAL",
]);

export const PrioridadMisionEnum = z.enum(["BAJA", "MEDIA", "ALTA", "CRITICA"]);

export const ListarMisionesQuerySchema = PaginationQuerySchema.extend({
  estado: EstadoMisionEnum.optional().openapi({
    description: "Filtrar por estado operativo de la misión",
    example: "EN_CURSO",
  }),
  tipoMision: TipoMisionEnum.optional().openapi({
    description: "Filtrar por tipo táctico de misión",
    example: "VERIFICACION",
  }),
  prioridad: PrioridadMisionEnum.optional().openapi({
    description: "Filtrar por nivel de severidad o prioridad",
    example: "ALTA",
  }),
  delegacionId: FiltrosSupervisorBaseFields.delegacionId.openapi({
    description:
      "Filtrar por UUID de delegación territorial efectiva (COALESCE de incidente, evento de prevención, punto crítico, recuperación, cuadrilla o patrulla)",
    example: "30000000-0000-4000-8000-000000000001",
  }),
  incidenteId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de incidente específico",
  }),
  cuadrillaId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de cuadrilla asignada",
  }),
  patrullaId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de patrulla verificadora asignada",
  }),
  eventoAtpId: FiltrosSupervisorBaseFields.eventoAtpId.openapi({
    description: "Filtrar misiones cuya entidad de origen (incidente, prevención o recuperación) está vinculada a un Evento ATP",
    example: "50000000-0000-4000-8000-000000000001",
  }),
  busqueda: FiltrosSupervisorBaseFields.busqueda.openapi({
    description:
      "Búsqueda textual sobre código, título o descripción de la misión, incidente, evento de prevención, punto crítico, recuperación, Evento ATP o unidad asignada",
    example: "Inundación",
  }),
  fechaDesde: FiltrosSupervisorBaseFields.fechaDesde.openapi({
    description:
      "Inicio inclusivo del rango de fechas en zona America/Santiago (YYYY-MM-DD). Para el historial H24 (estado COMPLETADA u ordenarPor fechaCierre) filtra sobre mision.fecha_cierre; en listados activos o generales filtra sobre mision.creado_en.",
    example: "2026-11-01",
  }),
  fechaHasta: FiltrosSupervisorBaseFields.fechaHasta.openapi({
    description:
      "Fin inclusivo del rango de fechas en zona America/Santiago (YYYY-MM-DD). Máximo 366 días respecto a fechaDesde. Para el historial H24 filtra sobre mision.fecha_cierre; en listados activos o generales sobre mision.creado_en.",
    example: "2026-11-30",
  }),
  ordenarPor: z
    .enum(["creadoEn", "codigo", "prioridad", "fechaCierre"])
    .default("creadoEn")
    .openapi({
      description:
        "Campo de ordenamiento. `fechaCierre` se utiliza para el historial de misiones finalizadas (NULLS LAST).",
      example: "creadoEn",
    }),
  orden: z.enum(["asc", "desc"]).default("desc").openapi({
    description: "Dirección de ordenamiento",
    example: "desc",
  }),
}).superRefine(validarRangoFechasSupervisor);

export type ListarMisionesQuery = z.infer<typeof ListarMisionesQuerySchema>;

export const MisionItemSchema = z.object({
  id: z.string().uuid().openapi({ description: "Identificador único UUID de la misión" }),
  codigo: z.string().openapi({ description: "Código oficial de la misión (ej. MIS-12345)" }),
  titulo: z.string().openapi({ description: "Título breve descriptivo del objetivo" }),
  descripcion: z.string().nullable().openapi({ description: "Instrucciones detalladas de la orden de operación" }),
  tipoMision: TipoMisionEnum.openapi({ description: "Tipo táctico de misión" }),
  estado: EstadoMisionEnum.openapi({ description: "Estado operativo actual" }),
  prioridad: PrioridadMisionEnum.openapi({ description: "Nivel de prioridad o severidad" }),
  justificacionRechazo: z.string().nullable().optional().openapi({ description: "Justificación si la misión fue rechazada" }),
  trazabilidadNotificacion: EstadoNotificacionMisionEnum.optional().openapi({
    description: "Estado actual de entrega y lectura de la notificación de esta misión (HU-35)",
  }),
  incidenteId: z.string().uuid().nullable().optional().openapi({ description: "UUID de incidente asociado si aplica" }),
  incidenteCodigo: z.string().nullable().optional().openapi({ description: "Código legible del incidente" }),
  incidenteTipoAfectacion: z.string().nullable().optional().openapi({ description: "Tipo de afectación actual del incidente asociado" }),
  prevencionId: z.string().uuid().nullable().optional().openapi({
    description: "UUID del punto crítico de prevención asociado si aplica",
  }),
  prevencionCodigo: z.string().nullable().optional().openapi({
    description: "Código del punto crítico preventivo asociado (ej. PREV-001)",
  }),
  prevencionNombre: z.string().nullable().optional().openapi({
    description: "Nombre del punto crítico preventivo asociado",
  }),
  eventoPrevencionId: z.string().uuid().nullable().optional().openapi({
    description: "UUID del evento de prevención asociado si aplica",
  }),
  eventoPrevencionCodigo: z.string().nullable().optional().openapi({
    description: "Código del evento de prevención asociado (ej. EPREV-2026-001)",
  }),
  eventoPrevencionNombre: z.string().nullable().optional().openapi({
    description: "Nombre del evento de prevención asociado",
  }),
  recuperacionId: z.string().uuid().nullable().optional().openapi({
    description: "UUID del operativo de recuperación asociado si aplica",
  }),
  recuperacionCodigo: z.string().nullable().optional().openapi({
    description: "Código del operativo de recuperación asociado (ej. REC-2026-001)",
  }),
  recuperacionNombre: z.string().nullable().optional().openapi({
    description: "Nombre del operativo de recuperación asociado",
  }),
  eventoAtpId: z.string().uuid().nullable().optional().openapi({
    description: "UUID del Evento ATP vinculado a la entidad de origen (incidente, prevención o recuperación)",
  }),
  eventoAtpCodigo: z.string().nullable().optional().openapi({
    description: "Código oficial del Evento ATP vinculado (ej. ATP-2026-001)",
  }),
  eventoAtpNombre: z.string().nullable().optional().openapi({
    description: "Nombre descriptivo del Evento ATP vinculado",
  }),
  cuadrillaId: z.string().uuid().nullable().optional(),
  cuadrillaNombre: z.string().nullable().optional(),
  patrullaId: z.string().uuid().nullable().optional(),
  patrullaNombre: z.string().nullable().optional(),
  delegacionId: z.string().uuid().nullable().optional(),
  delegacionNombre: z.string().nullable().optional(),
  fechaInicio: z.string().nullable().optional(),
  fechaCierre: z.string().nullable().optional(),
  evaluadorId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .openapi({
      description:
        "UUID del funcionario evaluador del último informe técnico de terreno asociado a la misión (H24)",
    }),
  evaluadorNombre: z
    .string()
    .nullable()
    .optional()
    .openapi({
      description:
        "Nombre completo del funcionario evaluador del último informe técnico de terreno asociado a la misión (H24)",
      example: "Carlos Gómez",
    }),
  creadoEn: z.string().openapi({ description: "Fecha de registro ISO 8601" }),
  actualizadoEn: z.string().openapi({ description: "Fecha de última modificación ISO 8601" }),
});

export type MisionItem = z.infer<typeof MisionItemSchema>;

export const ListarMisionesResponseSchema = z.object({
  message: z.string().openapi({ example: "Listado de misiones obtenido exitosamente" }),
  data: z.array(MisionItemSchema),
  meta: PaginationMetaSchema,
});

export type ListarMisionesResponse = z.infer<typeof ListarMisionesResponseSchema>;
