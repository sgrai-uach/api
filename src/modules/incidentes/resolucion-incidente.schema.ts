import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * HU-86 - Contrato de entrada para declarar formalmente un incidente como RESUELTO.
 * Solo se admite el estado terminal RESUELTO; no se abre una transición genérica.
 */
export const DevolucionRecursoResolucionSchema = z.object({
  asignacionTemporalId: z.string().uuid(),
  cantidadNoUtilizada: z.number().int().min(0),
  observacion: z.string().trim().max(500).optional().nullable(),
});

export const ResolverIncidenteInputSchema = z
  .object({
    estado: z.literal("RESUELTO").openapi({
      description: "Estado terminal al que se desea transicionar el incidente.",
      example: "RESUELTO",
    }),
    devolucionesRecursos: z
      .array(DevolucionRecursoResolucionSchema)
      .optional()
      .default([])
      .openapi({
        description:
          "Cantidades no utilizadas que retornarán al cuadrante base para insumos consumibles prestados.",
      }),
  })
  .openapi("ResolverIncidenteInput");

export type ResolverIncidenteInput = z.infer<typeof ResolverIncidenteInputSchema>;

/**
 * Misión táctica expuesta cuando la resolución es rechazada por existencia de
 * misiones abiertas (409 Conflict).
 */
export const MisionResolucionEstadoSchema = z
  .object({
    id: z.string().uuid().openapi({ description: "UUID de la misión táctica" }),
    codigo: z.string().openapi({ description: "Código oficial de la misión" }),
    estado: z.string().openapi({ description: "Estado operativo actual de la misión" }),
    tipoMision: z.string().openapi({ description: "Tipo de misión táctica" }),
  })
  .openapi("MisionResolucionEstado");

export type MisionResolucionEstado = z.infer<typeof MisionResolucionEstadoSchema>;

/**
 * HU-86 - Respuesta exitosa de la resolución formal del incidente.
 */
export const ResolverIncidenteResponseSchema = z
  .object({
    message: z.string().openapi({
      example: "Incidente declarado RESUELTO exitosamente.",
    }),
    data: z.object({
      id: z.string().uuid().openapi({ description: "UUID del incidente resuelto" }),
      codigo: z.string().openapi({ description: "Código interno del incidente" }),
      estado: z.literal("RESUELTO").openapi({
        description: "Estado terminal del incidente",
        example: "RESUELTO",
      }),
      fechaCierre: z.string().openapi({
        description: "Fecha y hora de cierre en formato ISO 8601",
        example: "2026-12-01T17:25:00.000Z",
      }),
      actualizadoEn: z.string().openapi({
        description: "Última fecha y hora de actualización en formato ISO 8601",
        example: "2026-12-01T17:25:00.000Z",
      }),
    }),
  })
  .openapi("ResolverIncidenteResponse");

export type ResolverIncidenteResponse = z.infer<typeof ResolverIncidenteResponseSchema>;

/**
 * Estructura de error para el rechazo 409 por misiones abiertas.
 */
export const ResolverIncidenteConflictoSchema = z
  .object({
    message: z.string(),
    codigo: z.string().optional().openapi({
      description: "Código de conflicto de dominio (ej. MISIONES_ABIERTAS)",
    }),
    details: z
      .object({
        misionesAbiertas: z.array(MisionResolucionEstadoSchema),
      })
      .optional(),
  })
  .openapi("ResolverIncidenteConflicto");
