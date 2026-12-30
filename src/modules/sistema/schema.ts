import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { TEXTURAS_CUADRANTE } from "@/modules/geolocalizacion/cuadrante-spatial";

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
        cuadrantesActivos: z.number().int().nonnegative(),
        cuadrantesTotales: z.number().int().nonnegative(),
      }),
    }),
  })
  .openapi("SistemaInfoResponse");

export type SistemaInfoResponse = z.infer<typeof SistemaInfoResponseSchema>;

export const TexturaCuadranteSchema = z
  .enum(TEXTURAS_CUADRANTE)
  .openapi({
    description:
      "Textura/patrón SVG del cuadrante para accesibilidad visual (daltonismo).",
    example: "DIAGONAL_DER",
  });

export const CoordenadaPinSchema = z
  .object({
    latitud: z
      .number()
      .finite("La latitud debe ser un número finito.")
      .min(-90, "La latitud debe estar entre -90 y 90 grados.")
      .max(90, "La latitud debe estar entre -90 y 90 grados."),
    longitud: z
      .number()
      .finite("La longitud debe ser un número finito.")
      .min(-180, "La longitud debe estar entre -180 y 180 grados.")
      .max(180, "La longitud debe estar entre -180 y 180 grados."),
  })
  .openapi("CoordenadaPinCuadrante");

export type CoordenadaPinInput = z.infer<typeof CoordenadaPinSchema>;

export const CuadranteIdParamSchema = z
  .string()
  .uuid("El identificador de cuadrante proporcionado no es un UUID válido.")
  .openapi({
    description: "UUID del cuadrante",
    example: "30000000-0000-4000-8000-000000000001",
  });

export const CuadranteConfigItemSchema = z
  .object({
    id: z.string().uuid(),
    codigo: z.string(),
    nombre: z.string(),
    direccion: z.string().nullable(),
    descripcion: z.string().nullable(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    textura: TexturaCuadranteSchema,
    activo: z.boolean(),
    coordenadas: z.array(CoordenadaPinSchema),
    geometry: z
      .union([
        z.object({
          type: z.literal("Polygon"),
          coordinates: z.array(z.array(z.array(z.number()))),
        }),
        z.object({
          type: z.literal("MultiPolygon"),
          coordinates: z.array(z.array(z.array(z.array(z.number())))),
        }),
      ])
      .nullable(),
    totalReferencias: z.number().int().nonnegative(),
    incidentesActivosCount: z.number().int().nonnegative(),
    creadoEn: z.string(),
    actualizadoEn: z.string(),
  })
  .openapi("CuadranteConfigItem");

export type CuadranteConfigItem = z.infer<typeof CuadranteConfigItemSchema>;

export const ListarCuadrantesConfigResponseSchema = z
  .object({
    data: z.array(CuadranteConfigItemSchema),
    total: z.number().int().nonnegative(),
  })
  .openapi("ListarCuadrantesConfigResponse");

export type ListarCuadrantesConfigResponse = z.infer<
  typeof ListarCuadrantesConfigResponseSchema
>;

function validarPuntosDistintos(coordenadas: CoordenadaPinInput[], ctx: z.RefinementCtx) {
  const unicos = new Set(
    coordenadas.map((c) => `${c.latitud.toFixed(6)},${c.longitud.toFixed(6)}`)
  );
  if (unicos.size < 4) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["coordenadas"],
      message:
        "El cuadrante debe tener al menos 4 coordenadas geográficas distintas para formar un cuadrante válido.",
    });
  }
}

export const CrearCuadranteInputSchema = z
  .object({
    codigo: z
      .string()
      .trim()
      .min(2, "El código debe tener al menos 2 caracteres.")
      .max(50, "El código no puede exceder los 50 caracteres.")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "El código solo puede contener letras, números, guiones y guiones bajos."
      )
      .transform((v) => v.toUpperCase())
      .openapi({ example: "CUA_ISLA_TEJA" }),
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(150, "El nombre no puede exceder los 150 caracteres.")
      .openapi({ example: "Cuadrante Isla Teja" }),
    direccion: z
      .string()
      .trim()
      .max(255, "La dirección no puede exceder los 255 caracteres.")
      .nullable()
      .optional(),
    descripcion: z
      .string()
      .trim()
      .max(1000, "La descripción no puede exceder los 1000 caracteres.")
      .nullable()
      .optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe tener formato hexadecimal #RRGGBB.")
      .default("#1B6F7D")
      .openapi({ example: "#1B6F7D" }),
    textura: TexturaCuadranteSchema.default("SOLIDO"),
    activo: z.boolean().optional().default(true),
    coordenadas: z
      .array(CoordenadaPinSchema)
      .min(4, "Debe ingresar al menos 4 coordenadas para delimitar el cuadrante.")
      .openapi({
        description:
          "Lista ordenada de coordenadas (mínimo 4, sin límite máximo) que delimitan el cuadrante.",
      }),
  })
  .superRefine((data, ctx) => validarPuntosDistintos(data.coordenadas, ctx))
  .openapi("CrearCuadranteInput");

export type CrearCuadranteInput = z.infer<typeof CrearCuadranteInputSchema>;

export const ActualizarCuadranteInputSchema = z
  .object({
    codigo: z
      .string()
      .trim()
      .min(2, "El código debe tener al menos 2 caracteres.")
      .max(50, "El código no puede exceder los 50 caracteres.")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "El código solo puede contener letras, números, guiones y guiones bajos."
      )
      .transform((v) => v.toUpperCase())
      .optional(),
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(150, "El nombre no puede exceder los 150 caracteres.")
      .optional(),
    direccion: z
      .string()
      .trim()
      .max(255, "La dirección no puede exceder los 255 caracteres.")
      .nullable()
      .optional(),
    descripcion: z
      .string()
      .trim()
      .max(1000, "La descripción no puede exceder los 1000 caracteres.")
      .nullable()
      .optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe tener formato hexadecimal #RRGGBB.")
      .optional(),
    textura: TexturaCuadranteSchema.optional(),
    activo: z.boolean().optional(),
    coordenadas: z
      .array(CoordenadaPinSchema)
      .min(4, "Debe ingresar al menos 4 coordenadas para delimitar el cuadrante.")
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.codigo === undefined &&
      data.nombre === undefined &&
      data.direccion === undefined &&
      data.descripcion === undefined &&
      data.color === undefined &&
      data.textura === undefined &&
      data.activo === undefined &&
      data.coordenadas === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debe proporcionar al menos un campo a actualizar.",
      });
    }
    if (Array.isArray(data.coordenadas)) {
      validarPuntosDistintos(data.coordenadas, ctx);
    }
  })
  .openapi("ActualizarCuadranteInput");

export type ActualizarCuadranteInput = z.infer<typeof ActualizarCuadranteInputSchema>;

export const CuadranteConfigResponseSchema = z
  .object({
    message: z.string(),
    data: CuadranteConfigItemSchema,
  })
  .openapi("CuadranteConfigResponse");

export const EliminarCuadranteResponseSchema = z
  .object({
    message: z.string(),
    id: z.string().uuid(),
  })
  .openapi("EliminarCuadranteResponse");
