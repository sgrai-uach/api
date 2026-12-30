import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * Catálogo de estados de disponibilidad operativa del inventario logístico.
 */
export const EstadoRecursoSchema = z.enum([
  "DISPONIBLE",
  "ASIGNADO",
  "EN_MANTENCION",
  "BAJO_STOCK",
  "NO_DISPONIBLE",
]);

export type EstadoRecurso = z.infer<typeof EstadoRecursoSchema>;

export const DetallesRecursoSchema = z
  .object({
    // Identificación general de activos serializados
    patente: z.string().trim().optional(),
    numeroSerie: z.string().trim().optional(),
    marca: z.string().trim().optional(),
    modelo: z.string().trim().optional(),
    anio: z.number().int().min(1900, "Año inválido").max(2100, "Año inválido").optional(),

    // Camionetas y Vehículos de transporte
    kilometraje: z.number().min(0, "El kilometraje no puede ser negativo").optional(),
    tipoCombustible: z.enum(["GASOLINA", "DIESEL", "ELECTRICO", "HIBRIDO", "OTRO"]).optional(),
    capacidadPasajeros: z.number().int().positive("Capacidad de pasajeros debe ser positiva").optional(),
    numeroChasis: z.string().trim().optional(),

    // Grúas y Maquinaria Pesada
    capacidadCargaKg: z.number().positive("La capacidad de carga debe ser mayor a 0").optional(),
    alcanceMaximoMetros: z.number().positive("El alcance máximo debe ser mayor a 0").optional(),
    tipoGrua: z.string().trim().optional(),
    horometro: z.number().min(0, "El horómetro no puede ser negativo").optional(),

    // Motobombas y Equipos de Achique / Fluidos
    caudalMaximoLpm: z.number().positive("El caudal debe ser mayor a 0").optional(),
    diametroPulgadas: z.number().positive("El diámetro debe ser mayor a 0").optional(),
    potenciaHp: z.number().positive("La potencia en HP debe ser mayor a 0").optional(),

    // Generadores Eléctricos
    potenciaKva: z.number().positive("La potencia en kVA debe ser mayor a 0").optional(),
  })
  .passthrough();

export const CrearRecursoInputSchema = z.object({
  nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres"),
  esIndividual: z.boolean().default(false),
  cantidadInventario: z
    .number({ message: "La cantidad en inventario es obligatoria" })
    .int("La cantidad debe ser un número entero")
    .min(0, "La cantidad en inventario no puede ser negativa"),
  cantidadMinima: z
    .number()
    .int("La cantidad mínima debe ser un número entero")
    .min(0, "La cantidad mínima no puede ser negativa")
    .default(0),
  latitud: z
    .number({ message: "La latitud es obligatoria" })
    .min(-90, "La latitud debe estar entre -90 y 90")
    .max(90, "La latitud debe estar entre -90 y 90"),
  longitud: z
    .number({ message: "La longitud es obligatoria" })
    .min(-180, "La longitud debe estar entre -180 y 180")
    .max(180, "La longitud debe estar entre -180 y 180"),
  descripcion: z.string().trim().optional(),
  clase: z.string().trim().max(100).optional().nullable(),
  tipoRecurso: z.string().trim().max(100).optional().nullable(),
  detalles: DetallesRecursoSchema.optional().default({}),
  cuadranteId: z.string().uuid("Formato de UUID de cuadrante inválido").optional().nullable(),
});

export type CrearRecursoInput = z.infer<typeof CrearRecursoInputSchema>;
export type DetallesRecurso = z.infer<typeof DetallesRecursoSchema>;

export const RecursoResponseSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string(),
  esIndividual: z.boolean(),
  estado: EstadoRecursoSchema,
  cantidadInventario: z.number().int(),
  cantidadEnUso: z.number().int(),
  cantidadMinima: z.number().int(),
  latitud: z.number(),
  longitud: z.number(),
  descripcion: z.string().nullable(),
  clase: z.string().nullable().optional(),
  tipoRecurso: z.string().nullable().optional(),
  detalles: z.record(z.string(), z.unknown()),
  cuadranteId: z.string().uuid().nullable().optional(),
  creadoPorId: z.string().uuid(),
  actualizadoPorId: z.string().uuid().nullable().optional(),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});

export type RecursoResponse = z.infer<typeof RecursoResponseSchema>;

/**
 * Esquema de validación para el identificador en los parámetros de ruta (/api/recursos/[id]).
 */
export const RecursoIdParamSchema = z.object({
  id: z.string().uuid("El identificador del recurso debe ser un UUID válido").openapi({
    description: "UUID del recurso logístico",
    example: "40000000-0000-4000-8000-000000000001",
  }),
});

export type RecursoIdParam = z.infer<typeof RecursoIdParamSchema>;

/**
 * Esquema de entrada para actualizar las características de un recurso existente (HU-8).
 * Notar que 'esIndividual' es inmutable tras la creación para salvaguardar la coherencia de inventario.
 */
export const ActualizarRecursoInputSchema = z.object({
  nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres").openapi({
    example: "Camioneta Rescate 4x4 - Actualizada",
  }),
  cantidadInventario: z
    .number({ message: "La cantidad en inventario es obligatoria" })
    .int("La cantidad debe ser un número entero")
    .min(0, "La cantidad en inventario no puede ser negativa")
    .openapi({ example: 1 }),
  cantidadMinima: z
    .number()
    .int("La cantidad mínima debe ser un número entero")
    .min(0, "La cantidad mínima no puede ser negativa")
    .default(0)
    .openapi({ example: 0 }),
  enMantencion: z
    .boolean()
    .optional()
    .default(false)
    .openapi({
      description:
        "Indica si el activo individual se encuentra fuera de servicio por mantenimiento técnico (solo aplica a recursos con esIndividual: true)",
      example: false,
    }),
  latitud: z
    .number({ message: "La latitud es obligatoria" })
    .min(-90, "La latitud debe estar entre -90 y 90")
    .max(90, "La latitud debe estar entre -90 y 90")
    .openapi({ example: -39.8142 }),
  longitud: z
    .number({ message: "La longitud es obligatoria" })
    .min(-180, "La longitud debe estar entre -180 y 180")
    .max(180, "La longitud debe estar entre -180 y 180")
    .openapi({ example: -73.2459 }),
  descripcion: z.string().trim().optional().nullable().openapi({
    example: "Unidad operativa de rescate en mantención preventiva",
  }),
  clase: z.string().trim().max(100).optional().nullable(),
  tipoRecurso: z.string().trim().max(100).optional().nullable(),
  detalles: DetallesRecursoSchema.optional().default({}).openapi({
    description: "Especificaciones técnicas detalladas según el tipo de maquinaria",
  }),
  cuadranteId: z
    .string()
    .uuid("Formato de UUID de cuadrante inválido")
    .optional()
    .nullable()
    .openapi({
      example: "30000000-0000-4000-8000-000000000001",
    }),
});

export type ActualizarRecursoInput = z.infer<typeof ActualizarRecursoInputSchema>;

/**
 * Esquema de respuesta con información completa de un recurso para consulta unitaria y edición.
 */
export const RecursoDetalleResponseSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string(),
  tipo: z.string().openapi({
    description: "Tipo legible (ej. 'Vehículo o Maquinaria' o 'Material o Insumo')",
    example: "Vehículo o Maquinaria",
  }),
  clase: z.string().nullable().optional().openapi({
    description: "Clase del recurso (ej. 'Camión Aljibe', 'Motobomba')",
    example: "Camión Aljibe",
  }),
  tipoRecurso: z.string().nullable().optional().openapi({
    description: "Variante o tipo específico dentro de la clase (ej. '10.000 L', '4x4')",
    example: "10.000 L",
  }),
  esIndividual: z.boolean(),
  estado: EstadoRecursoSchema,
  cantidadInventario: z.number().int(),
  cantidadEnUso: z.number().int(),
  cantidadDisponible: z.number().int(),
  cantidadMinima: z.number().int(),
  latitud: z.number(),
  longitud: z.number(),
  descripcion: z.string().nullable(),
  detalles: z.record(z.string(), z.unknown()),
  cuadrante: z
    .object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable()
    .openapi({
      description: "Datos de la cuadrante territorial de procedencia",
    }),
  cuadranteId: z.string().uuid().nullable().optional(),
  creadoPorId: z.string().uuid(),
  actualizadoPorId: z.string().uuid().nullable().optional(),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});

export type RecursoDetalleResponse = z.infer<typeof RecursoDetalleResponseSchema>;


export const ListarRecursosQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().openapi({
    description: "Número de página para paginación (estándar SGRAI, inicia en 1)",
    example: 1,
  }),
  limit: z.coerce.number().int().min(1).max(100).optional().openapi({
    description: "Cantidad de elementos por página (estándar SGRAI, máximo 100)",
    example: 10,
  }),
  pagina: z.coerce.number().int().min(1).default(1).openapi({
    description: "Alias legado de 'page' (retrocompatibilidad, inicia en 1)",
    example: 1,
  }),
  limite: z.coerce.number().int().min(1).max(100).default(10).openapi({
    description: "Alias legado de 'limit' (retrocompatibilidad, máximo 100)",
    example: 10,
  }),
  cuadranteId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de cuadrante territorial",
    example: "30000000-0000-4000-8000-000000000001",
  }),
  estado: EstadoRecursoSchema.optional().openapi({
    description: "Filtrar por estado de disponibilidad operativa",
    example: "DISPONIBLE",
  }),
  esIndividual: z
    .preprocess((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return undefined;
    }, z.boolean().optional())
    .openapi({
      description: "Filtrar por tipo (true: individual/vehículo, false: a granel/material)",
      example: true,
    }),
  busqueda: z.string().trim().optional().openapi({
    description: "Búsqueda textual por nombre o descripción del recurso",
    example: "Camioneta",
  }),
  clase: z.string().trim().optional().openapi({
    description: "Filtrar por clase del recurso (ej. 'Camión Aljibe')",
    example: "Camión Aljibe",
  }),
  soloLectura: z
    .preprocess((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return undefined;
    }, z.boolean().optional())
    .openapi({
      description: "Parámetro indicador de modo solo lectura para perfiles como Supervisor (HU-50)",
      example: true,
    }),
  ordenarPor: z
    .enum(["nombre", "tipo", "cantidadDisponible", "estado", "creadoEn"])
    .optional()
    .openapi({
      description: "Campo de ordenamiento del inventario de recursos",
      example: "nombre",
    }),
  orden: z.enum(["asc", "desc"]).optional().openapi({
    description: "Dirección de ordenamiento ('asc' | 'desc')",
    example: "asc",
  }),
});

export type ListarRecursosQuery = z.infer<typeof ListarRecursosQuerySchema>;

/**
 * Esquema de respuesta para cada fila de recurso en la tabla de inventario.
 */
export const RecursoItemResponseSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string(),
  tipo: z.string().openapi({
    description: "Tipo legible (ej. 'Vehículo o Maquinaria' o 'Material o Insumo')",
    example: "Vehículo o Maquinaria",
  }),
  clase: z.string().nullable().optional().openapi({
    description: "Clase del recurso (ej. 'Camión Aljibe', 'Motobomba')",
    example: "Camión Aljibe",
  }),
  tipoRecurso: z.string().nullable().optional().openapi({
    description: "Variante o tipo específico dentro de la clase (ej. '10.000 L', '4x4')",
    example: "10.000 L",
  }),
  esIndividual: z.boolean(),
  estado: EstadoRecursoSchema,
  cantidadInventario: z.number().int(),
  cantidadEnUso: z.number().int(),
  cantidadDisponible: z.number().int().openapi({
    description: "Cantidad libre disponible (cantidadInventario - cantidadEnUso)",
    example: 1,
  }),
  cantidadMinima: z.number().int(),
  latitud: z.number(),
  longitud: z.number(),
  descripcion: z.string().nullable(),
  detalles: z.record(z.string(), z.unknown()),
  cuadrante: z
    .object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable()
    .openapi({
      description: "Datos de la cuadrante territorial de procedencia",
    }),
  asignacionTemporal: z
    .object({
      id: z.string().uuid(),
      solicitudApoyoId: z.string().uuid(),
      solicitudCodigo: z.string(),
      incidenteId: z.string().uuid(),
      incidenteCodigo: z.string().nullable(),
      cuadranteOrigenId: z.string().uuid().nullable(),
      cuadranteOrigenNombre: z.string(),
      cuadranteDestinoId: z.string().uuid(),
      cuadranteDestinoNombre: z.string(),
      esConsumible: z.boolean(),
      cantidadAsignada: z.number().int(),
      cantidadEnCuadrilla: z.number().int(),
      cantidadConsumida: z.number().int(),
      cantidadDisponiblePrestamo: z.number().int(),
      estado: z.string(),
      fechaEstimadaRetorno: z.string().nullable(),
    })
    .nullable()
    .optional(),
  prestamosSalientes: z
    .array(
      z.object({
        id: z.string().uuid(),
        solicitudApoyoId: z.string().uuid(),
        solicitudCodigo: z.string(),
        cuadranteDestinoId: z.string().uuid(),
        cuadranteDestinoNombre: z.string(),
        cantidadAsignada: z.number().int(),
        estado: z.string(),
      })
    )
    .optional(),
  creadoPorId: z.string().uuid(),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});

export type RecursoItemResponse = z.infer<typeof RecursoItemResponseSchema>;

/**
 * Respuesta completa paginada para GET /api/recursos.
 */
export const ListarRecursosPaginadosResponseSchema = z.object({
  data: z.array(RecursoItemResponseSchema).openapi({
    description: "Listado de recursos en la página solicitada (vacío si no hay recursos)",
  }),
  meta: z.object({
    total: z.number().int().openapi({ description: "Total general de registros coincidentes" }),
    page: z.number().int().optional().openapi({ description: "Página actual (estándar SGRAI)" }),
    limit: z.number().int().optional().openapi({ description: "Límite de elementos por página (estándar SGRAI)" }),
    totalPages: z.number().int().optional().openapi({ description: "Cantidad total de páginas disponibles (estándar SGRAI)" }),
    hasNext: z.boolean().optional().openapi({ description: "¿Existe página siguiente?" }),
    hasPrev: z.boolean().optional().openapi({ description: "¿Existe página anterior?" }),
    pagina: z.number().int().optional().openapi({ description: "Alias legado de 'page'" }),
    limite: z.number().int().optional().openapi({ description: "Alias legado de 'limit'" }),
    totalPaginas: z.number().int().optional().openapi({ description: "Alias legado de 'totalPages'" }),
  }),
});

export type ListarRecursosPaginadosResponse = z.infer<
  typeof ListarRecursosPaginadosResponseSchema
>;

/**
 * Esquema de respuesta para la eliminación lógica de un recurso (HU-9).
 */
export const EliminarRecursoResponseSchema = z.object({
  message: z.string().openapi({ example: "Recurso eliminado exitosamente del inventario activo." }),
  id: z.string().uuid().openapi({ example: "40000000-0000-4000-8000-000000000001" }),
  nombre: z.string().openapi({ example: "Camioneta Rescate 4x4" }),
  eliminadoEn: z.string().openapi({ example: "2026-09-30T19:30:00.000Z" }),
  eliminadoPorId: z.string().uuid().openapi({ example: "00000000-0000-4000-8000-000000000001" }),
});

export type EliminarRecursoResponse = z.infer<typeof EliminarRecursoResponseSchema>;

