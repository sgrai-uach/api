import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  PaginationQuerySchema,
  PaginationMetaSchema,
} from "@/lib/shared/pagination.schema";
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

export const MAX_DIAS_RANGO_FECHAS_MISIONES = 366;

function esFechaCalendarioIsoValida(valor: string): boolean {
  const [anioStr, mesStr, diaStr] = valor.split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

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
  delegacionId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de delegación territorial asociada (vía incidente o patrulla/cuadrilla)",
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
  eventoAtpId: z.string().uuid().optional().openapi({
    description: "Filtrar misiones cuya entidad de origen (incidente, prevención o recuperación) está vinculada a un Evento ATP",
    example: "50000000-0000-4000-8000-000000000001",
  }),
  busqueda: z.string().trim().optional().openapi({
    description: "Búsqueda textual sobre código, título o descripción de la misión",
    example: "Inundación",
  }),
  fechaDesde: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "El formato de fechaDesde debe ser YYYY-MM-DD")
    .optional()
    .openapi({
      description:
        "Inicio inclusivo del rango de fechas de cierre de misión en zona America/Santiago (YYYY-MM-DD). Se utiliza para consultar el historial de misiones finalizadas (H24).",
      example: "2026-11-01",
    }),
  fechaHasta: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "El formato de fechaHasta debe ser YYYY-MM-DD")
    .optional()
    .openapi({
      description:
        "Fin inclusivo del rango de fechas de cierre de misión en zona America/Santiago (YYYY-MM-DD). Máximo 366 días respecto a fechaDesde.",
      example: "2026-11-30",
    }),
  ordenarPor: z
    .enum(["creadoEn", "codigo", "prioridad", "fechaCierre"])
    .default("creadoEn")
    .openapi({
      description: "Campo de ordenamiento. `fechaCierre` se utiliza para el historial de misiones finalizadas.",
      example: "creadoEn",
    }),
  orden: z.enum(["asc", "desc"]).default("desc").openapi({
    description: "Dirección de ordenamiento",
    example: "desc",
  }),
}).superRefine((datos, ctx) => {
  if (datos.fechaDesde && !esFechaCalendarioIsoValida(datos.fechaDesde)) {
    ctx.addIssue({
      code: "custom",
      path: ["fechaDesde"],
      message: "fechaDesde no corresponde a una fecha de calendario válida.",
    });
  }

  if (datos.fechaHasta && !esFechaCalendarioIsoValida(datos.fechaHasta)) {
    ctx.addIssue({
      code: "custom",
      path: ["fechaHasta"],
      message: "fechaHasta no corresponde a una fecha de calendario válida.",
    });
  }

  if (
    datos.fechaDesde &&
    datos.fechaHasta &&
    esFechaCalendarioIsoValida(datos.fechaDesde) &&
    esFechaCalendarioIsoValida(datos.fechaHasta)
  ) {
    const desdeMs = Date.parse(`${datos.fechaDesde}T00:00:00Z`);
    const hastaMs = Date.parse(`${datos.fechaHasta}T00:00:00Z`);

    if (desdeMs > hastaMs) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaDesde"],
        message: "fechaDesde no puede ser posterior a fechaHasta.",
      });
    } else {
      const diasDiferencia = (hastaMs - desdeMs) / 86_400_000;
      if (diasDiferencia > MAX_DIAS_RANGO_FECHAS_MISIONES) {
        ctx.addIssue({
          code: "custom",
          path: ["fechaHasta"],
          message: `El rango de fechas no puede superar los ${MAX_DIAS_RANGO_FECHAS_MISIONES} días.`,
        });
      }
    }
  }
});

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
