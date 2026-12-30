import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const UrgenciaSolicitudApoyoSchema = z.enum([
  "BAJA",
  "MEDIA",
  "ALTA",
  "CRITICA",
]);

export type UrgenciaSolicitudApoyo = z.infer<typeof UrgenciaSolicitudApoyoSchema>;

export const EstadoSolicitudApoyoSchema = z.enum([
  "PENDIENTE",
  "APROBADA",
  "RECHAZADA",
  "COMPLETADA",
  "CANCELADA",
]);

export type EstadoSolicitudApoyo = z.infer<typeof EstadoSolicitudApoyoSchema>;

export const EstadoAsignacionTemporalSchema = z.enum([
  "ACTIVA",
  "EN_CUADRILLA",
  "DEVUELTA",
  "DEVUELTA_PARCIAL",
  "CONSUMIDA",
]);

export type EstadoAsignacionTemporal = z.infer<typeof EstadoAsignacionTemporalSchema>;

export const CrearSolicitudApoyoSchema = z
  .object({
    incidenteId: z
      .string()
      .uuid("El incidente asociado debe ser un UUID válido."),
    claseRecurso: z
      .string()
      .trim()
      .min(2, "Debe especificar la clase del recurso (mín. 2 caracteres).")
      .max(100),
    tipoRecurso: z
      .string()
      .trim()
      .min(2, "Debe especificar el tipo de recurso (mín. 2 caracteres).")
      .max(100),
    cantidadSolicitada: z
      .number()
      .int("La cantidad debe ser un número entero.")
      .min(1, "La cantidad solicitada debe ser al menos 1.")
      .max(10000),
    urgencia: UrgenciaSolicitudApoyoSchema,
    duracionEstimadaHoras: z
      .number()
      .positive("La duración estimada debe ser mayor a 0 horas.")
      .max(720, "La duración estimada no puede superar 720 horas (30 días).")
      .optional()
      .nullable(),
    justificacion: z
      .string()
      .trim()
      .max(1000, "La justificación no puede superar los 1000 caracteres.")
      .optional()
      .nullable(),
  })
  .strict();

export type CrearSolicitudApoyoInput = z.infer<typeof CrearSolicitudApoyoSchema>;

export const AprobarSolicitudApoyoSchema = z.object({
  asignaciones: z
    .array(
      z.object({
        recursoId: z.string().uuid("El ID del recurso debe ser un UUID válido."),
        cantidad: z
          .number()
          .int("La cantidad asignada debe ser un número entero.")
          .min(1, "La cantidad asignada debe ser al menos 1."),
      })
    )
    .min(1, "Debe asignar al menos un recurso para aprobar la solicitud."),
  observacion: z.string().trim().max(1000).optional().nullable(),
});

export type AprobarSolicitudApoyoInput = z.infer<typeof AprobarSolicitudApoyoSchema>;

export const RechazarSolicitudApoyoSchema = z.object({
  motivoRechazo: z
    .string()
    .trim()
    .min(10, "El motivo del rechazo debe contener al menos 10 caracteres.")
    .max(1000, "El motivo del rechazo no puede superar los 1000 caracteres."),
});

export type RechazarSolicitudApoyoInput = z.infer<typeof RechazarSolicitudApoyoSchema>;

export const DevolucionRecursoInputSchema = z.object({
  asignacionTemporalId: z
    .string()
    .uuid("El ID de asignación temporal debe ser un UUID válido."),
  cantidadNoUtilizada: z
    .number()
    .int("La cantidad no utilizada debe ser un número entero.")
    .min(0, "La cantidad no utilizada no puede ser negativa."),
  observacion: z.string().trim().max(500).optional().nullable(),
});

export type DevolucionRecursoInput = z.infer<typeof DevolucionRecursoInputSchema>;

export const CerrarSolicitudApoyoSchema = z.object({
  observacion: z.string().trim().max(1000).optional().nullable(),
  forzar: z.boolean().optional().default(false),
  devoluciones: z.array(DevolucionRecursoInputSchema).optional().default([]),
});

export type CerrarSolicitudApoyoInput = z.infer<typeof CerrarSolicitudApoyoSchema>;

export const ListarSolicitudesApoyoQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  estado: EstadoSolicitudApoyoSchema.optional(),
  urgencia: UrgenciaSolicitudApoyoSchema.optional(),
  incidenteId: z.string().uuid().optional(),
  cuadranteSolicitanteId: z.string().uuid().optional(),
  cuadranteOrigenId: z.string().uuid().optional(),
  rolCuadrante: z.enum(["SOLICITANTE", "CEDENTE", "TODOS"]).optional().default("TODOS"),
  busqueda: z.string().trim().max(150).optional(),
});

export type ListarSolicitudesApoyoQuery = z.infer<typeof ListarSolicitudesApoyoQuerySchema>;
