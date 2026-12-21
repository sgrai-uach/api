import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

extendZodWithOpenApi(z);

export const TipoAfectacionIdParamSchema = z
  .string()
  .uuid("El identificador de tipo de afectación proporcionado no es un UUID válido.")
  .openapi({
    description: "UUID del tipo de afectación",
    example: "40000000-0000-4000-8000-000000000001",
  });

export const TipoAfectacionConfigItemSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del tipo de afectación",
      example: "40000000-0000-4000-8000-000000000001",
    }),
    nombre: z.string().openapi({
      description: "Nombre del tipo de afectación",
      example: "Inundación",
    }),
    descripcion: z.string().nullable().openapi({
      description: "Descripción detallada del tipo de afectación",
      example: "Acumulación desmedida de agua por crecida de ríos o lluvias torrenciales",
    }),
    activo: z.boolean().openapi({
      description: "Indica si el tipo de afectación está activo en los formularios del sistema",
      example: true,
    }),
    creadoEn: z.string().openapi({
      description: "Fecha y hora ISO de creación",
      example: "2026-09-13T23:00:00.000Z",
    }),
  })
  .openapi("TipoAfectacionConfigItem");

export type TipoAfectacionConfigItem = z.infer<typeof TipoAfectacionConfigItemSchema>;

export const ListarTiposAfectacionConfigResponseSchema = z
  .object({
    data: z.array(TipoAfectacionConfigItemSchema),
    total: z.number().int().nonnegative(),
  })
  .openapi("ListarTiposAfectacionConfigResponse");

export type ListarTiposAfectacionConfigResponse = z.infer<
  typeof ListarTiposAfectacionConfigResponseSchema
>;

export const CrearTipoAfectacionInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(100, "El nombre no puede exceder los 100 caracteres.")
      .openapi({
        description: "Nombre único del tipo de afectación",
        example: "Marejada",
      }),
    descripcion: z
      .string()
      .trim()
      .max(500, "La descripción no puede exceder los 500 caracteres.")
      .nullable()
      .optional()
      .openapi({
        description: "Descripción opcional del tipo de afectación",
        example: "Afectación costera por oleaje anómalo",
      }),
    activo: z.boolean().optional().default(true).openapi({
      description: "Estado inicial del tipo de afectación",
      example: true,
    }),
  })
  .openapi("CrearTipoAfectacionInput");

export type CrearTipoAfectacionInput = z.infer<typeof CrearTipoAfectacionInputSchema>;

export const ActualizarTipoAfectacionInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(100, "El nombre no puede exceder los 100 caracteres.")
      .optional()
      .openapi({
        description: "Nuevo nombre del tipo de afectación",
        example: "Marejada costera",
      }),
    descripcion: z
      .string()
      .trim()
      .max(500, "La descripción no puede exceder los 500 caracteres.")
      .nullable()
      .optional()
      .openapi({
        description: "Nueva descripción del tipo de afectación",
      }),
    activo: z.boolean().optional().openapi({
      description: "Activa o desactiva el tipo de afectación",
      example: true,
    }),
  })
  .refine(
    (data) =>
      data.nombre !== undefined ||
      data.descripcion !== undefined ||
      data.activo !== undefined,
    {
      message: "Debe proporcionar al menos un campo a actualizar (nombre, descripcion o activo).",
    }
  )
  .openapi("ActualizarTipoAfectacionInput");

export type ActualizarTipoAfectacionInput = z.infer<
  typeof ActualizarTipoAfectacionInputSchema
>;

export const TipoAfectacionConfigResponseSchema = z
  .object({
    message: z.string(),
    data: TipoAfectacionConfigItemSchema,
  })
  .openapi("TipoAfectacionConfigResponse");

export const EliminarTipoAfectacionResponseSchema = z
  .object({
    message: z.string(),
    id: z.string().uuid(),
  })
  .openapi("EliminarTipoAfectacionResponse");

export const SistemaInfoResponseSchema = z
  .object({
    data: z.object({
      sistema: z.object({
        nombre: z.string(),
        version: z.string(),
        entorno: z.string(),
        nodeVersion: z.string(),
        uptimeSegundos: z.number().nonnegative(),
        timestamp: z.string(),
      }),
      servicios: z.object({
        baseDatos: z.object({
          estado: z.enum(["OK", "ERROR"]),
          motor: z.string(),
        }),
        redis: z.object({
          estado: z.enum(["OK", "ERROR", "NO_CONFIGURADO"]),
        }),
      }),
      resumen: z.object({
        totalRoles: z.number().int().nonnegative(),
        totalPermisos: z.number().int().nonnegative(),
        tiposAfectacionActivos: z.number().int().nonnegative(),
        tiposAfectacionTotales: z.number().int().nonnegative(),
      }),
    }),
  })
  .openapi("SistemaInfoResponse");

export type SistemaInfoResponse = z.infer<typeof SistemaInfoResponseSchema>;
