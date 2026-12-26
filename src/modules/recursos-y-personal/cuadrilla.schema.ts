import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * Estados operativos posibles para una cuadrilla táctica municipal.
 */
export const EstadoCuadrillaSchema = z.enum([
  "DISPONIBLE",
  "EN_MISION",
  "NO_DISPONIBLE",
]);

export type EstadoCuadrilla = z.infer<typeof EstadoCuadrillaSchema>;

export const CuadrillaIdParamSchema = z.object({
  id: z.string().uuid("El identificador de cuadrilla debe ser un UUID válido"),
});

export type CuadrillaIdParam = z.infer<typeof CuadrillaIdParamSchema>;

/**
 * Esquema de entrada para registrar una nueva cuadrilla operativa (H79).
 */
export const CrearCuadrillaInputSchema = z
  .object({
    nombre: z
      .string({ message: "El nombre de la cuadrilla es obligatorio" })
      .trim()
      .min(3, "El nombre de la cuadrilla debe tener al menos 3 caracteres")
      .max(100, "El nombre de la cuadrilla no puede exceder 100 caracteres")
      .openapi({
        example: "Cuadrilla Vías y Calles",
        description: "Nombre único identificador de la cuadrilla operativa municipal",
      }),
    cuadranteId: z
      .string({ message: "El cuadrante municipal base es obligatorio" })
      .uuid("El identificador de cuadrante debe ser un UUID válido")
      .openapi({
        example: "30000000-0000-4000-8000-000000000001",
        description: "Identificador de la cuadrante municipal base adscrita",
      }),
    usuarioDelegadoId: z
      .string({ message: "El delegado de cuadrilla es obligatorio" })
      .uuid("El identificador del delegado debe ser un UUID válido")
      .openapi({
        example: "00000000-0000-4000-8000-000000000005",
        description: "Identificador del usuario asignado como delegado de cuadrilla",
      }),
  })
  .openapi({
    title: "CrearCuadrillaInput",
    description: "Cuerpo de solicitud para dar de alta una nueva cuadrilla operativa",
  });

export type CrearCuadrillaInput = z.infer<typeof CrearCuadrillaInputSchema>;

/**
 * Esquema de recurso asignado a la cuadrilla.
 */
export const ItemRecursoCuadrillaInputSchema = z
  .object({
    recursoId: z
      .string({ message: "El identificador del recurso es obligatorio" })
      .uuid("El identificador de recurso debe ser un UUID válido")
      .openapi({
        example: "e1000000-0000-4000-8000-000000000001",
        description: "UUID del recurso logístico, maquinaria o vehículo a dotar",
      }),
    cantidad: z
      .number({ message: "La cantidad asignada debe ser un número" })
      .int("La cantidad asignada debe ser un entero")
      .positive("La cantidad asignada debe ser mayor a 0")
      .default(1)
      .openapi({
        example: 1,
        description: "Cantidad de unidades del recurso a asignar",
      }),
  })
  .openapi({
    title: "ItemRecursoCuadrillaInput",
    description: "Recurso logístico a dotar en la cuadrilla",
  });

export type ItemRecursoCuadrillaInput = z.infer<typeof ItemRecursoCuadrillaInputSchema>;

/**
 * Esquema de trabajador operativo asignado a la cuadrilla.
 */
export const ItemTrabajadorCuadrillaInputSchema = z
  .object({
    personalId: z
      .string({ message: "El identificador de personal es obligatorio" })
      .uuid("El identificador de personal debe ser un UUID válido")
      .openapi({
        example: "40000000-0000-4000-8000-000000000001",
        description: "UUID de la ficha operativa de personal del funcionario",
      }),
  })
  .openapi({
    title: "ItemTrabajadorCuadrillaInput",
    description: "Funcionario operativo asignado a la cuadrilla",
  });

export type ItemTrabajadorCuadrillaInput = z.infer<typeof ItemTrabajadorCuadrillaInputSchema>;

/**
 * Esquema de entrada para modificar los datos y dotación de una cuadrilla (H81).
 */
export const EditarCuadrillaInputSchema = z
  .object({
    nombre: z
      .string({ message: "El nombre de la cuadrilla es obligatorio" })
      .trim()
      .min(3, "El nombre de la cuadrilla debe tener al menos 3 caracteres")
      .max(100, "El nombre de la cuadrilla no puede exceder 100 caracteres")
      .openapi({
        example: "Cuadrilla Vías y Calles Central",
        description: "Nombre único actualizado de la cuadrilla",
      }),
    cuadranteId: z
      .string({ message: "El cuadrante municipal base es obligatorio" })
      .uuid("El identificador de cuadrante debe ser un UUID válido")
      .openapi({
        example: "30000000-0000-4000-8000-000000000001",
        description: "Identificador de la cuadrante municipal base adscrita",
      }),
    usuarioDelegadoId: z
      .string({ message: "El delegado de cuadrilla es obligatorio" })
      .uuid("El identificador del delegado debe ser un UUID válido")
      .openapi({
        example: "00000000-0000-4000-8000-000000000005",
        description: "Identificador del usuario asignado como líder/delegado de la cuadrilla",
      }),
    recursos: z
      .array(ItemRecursoCuadrillaInputSchema)
      .default([])
      .openapi({
        description: "Listado de recursos materiales, vehículos y maquinarias que conforman la dotación",
      }),
    trabajadores: z
      .array(ItemTrabajadorCuadrillaInputSchema)
      .default([])
      .openapi({
        description: "Listado de trabajadores operativos asignados a la cuadrilla",
      }),
  })
  .openapi({
    title: "EditarCuadrillaInput",
    description: "Cuerpo de solicitud para actualizar los datos, delegado y dotación de una cuadrilla",
  });

export type EditarCuadrillaInput = z.infer<typeof EditarCuadrillaInputSchema>;

export const CuadrillaCuadranteSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  nombre: z.string().nullable().optional(),
  codigo: z.string().nullable().optional(),
});

export const CuadrillaDelegadoSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  nombre: z.string().nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  rut: z.string().nullable().optional(),
});

export const CuadrillaRecursoDetalleSchema = z.object({
  id: z.string().uuid(),
  recursoId: z.string().uuid(),
  nombre: z.string(),
  cantidadAsignada: z.number(),
  esIndividual: z.boolean(),
  descripcion: z.string().nullable().optional(),
  detalles: z.record(z.string(), z.unknown()).nullable().optional(),
  especificaciones: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const CuadrillaTrabajadorDetalleSchema = z.object({
  id: z.string().uuid(),
  personalId: z.string().uuid(),
  usuarioId: z.string().uuid(),
  nombre: z.string(),
  rut: z.string().nullable().optional(),
  cargo: z.string().nullable().optional(),
  especialidad: z.string().nullable().optional(),
  telefono: z.string().nullable().optional(),
  asignadoEn: z.string(),
});

export const MisionActivaIncidenteSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "40000000-0000-4000-8000-000000000001", description: "Identificador único del incidente" }),
    codigo: z.string().openapi({ example: "INC-2026-0042", description: "Código oficial del incidente" }),
    tipo: z.string().nullable().optional().openapi({ example: "Inundación", description: "Tipo o afectación del incidente" }),
    direccion: z.string().nullable().optional().openapi({ example: "Av. Los Robles 450, Isla Teja", description: "Dirección o punto de referencia" }),
    latitud: z.number().nullable().optional().openapi({ example: -39.8152, description: "Coordenada latitud" }),
    longitud: z.number().nullable().optional().openapi({ example: -73.2458, description: "Coordenada longitud" }),
  })
  .openapi({
    title: "MisionActivaIncidente",
    description: "Datos esenciales del incidente asignado a la misión en ejecución",
  });

export const MisionActivaCuadrillaSchema = z
  .object({
    id: z.string().uuid().openapi({ example: "50000000-0000-4000-8000-000000000001", description: "Identificador de la misión" }),
    codigo: z.string().openapi({ example: "MIS-2026-0012", description: "Código de la misión" }),
    titulo: z.string().openapi({ example: "Atención anegamiento en Isla Teja", description: "Título de la misión" }),
    tipoMision: z.string().openapi({ example: "ATENCION_CUADRILLA", description: "Tipo de misión táctica" }),
    estado: z.string().openapi({ example: "EN_CURSO", description: "Estado de la misión (DESPACHADA o EN_CURSO)" }),
    fechaDespacho: z.string().nullable().optional().openapi({ example: "2026-11-08T09:30:00.000Z", description: "Fecha y hora de despacho a terreno" }),
    tiempoTranscurridoMinutos: z.number().int().nonnegative().nullable().optional().openapi({ example: 45, description: "Minutos transcurridos desde el despacho de la misión" }),
    incidente: MisionActivaIncidenteSchema.nullable().optional(),
  })
  .openapi({
    title: "MisionActivaCuadrilla",
    description: "Detalle de la misión táctica activa que la cuadrilla se encuentra atendiendo",
  });

export type MisionActivaCuadrilla = z.infer<typeof MisionActivaCuadrillaSchema>;

/**
 * Esquema de respuesta completo para una cuadrilla operativa con dotación.
 */
export const CuadrillaResponseSchema = z
  .object({
    id: z.string().uuid(),
    nombre: z.string(),
    estado: EstadoCuadrillaSchema,
    cuadrante: CuadrillaCuadranteSchema.nullable().optional(),
    delegado: CuadrillaDelegadoSchema.nullable().optional(),
    recursos: z.array(CuadrillaRecursoDetalleSchema).default([]),
    trabajadores: z.array(CuadrillaTrabajadorDetalleSchema).default([]),
    totalRecursos: z.number().optional(),
    totalTrabajadores: z.number().optional(),
    misionActiva: MisionActivaCuadrillaSchema.nullable().optional(),
    activo: z.boolean().default(true).optional(),
    creadoEn: z.string(),
    actualizadoEn: z.string().nullable().optional(),
    actualizadoPorId: z.string().uuid().nullable().optional(),
    creadoPorId: z.string().uuid().nullable().optional(),
    eliminadoEn: z.string().nullable().optional(),
    eliminadoPorId: z.string().uuid().nullable().optional(),
  })
  .openapi({
    title: "CuadrillaResponse",
    description: "Información detallada de la cuadrilla operativa y su dotación",
  });

export type CuadrillaResponse = z.infer<typeof CuadrillaResponseSchema>;

/**
 * Esquema individual dentro del listado de cuadrillas (incluye conteos agregados).
 */
export const CuadrillaItemResponseSchema = CuadrillaResponseSchema.extend({
  totalRecursos: z.number().openapi({ example: 1, description: "Cantidad total de recursos asignados" }),
  totalTrabajadores: z.number().openapi({ example: 1, description: "Cantidad total de trabajadores asignados" }),
  activo: z.boolean().default(true).optional().openapi({ example: true, description: "Indica si la cuadrilla se encuentra activa operativamente" }),
  eliminadoEn: z.string().nullable().optional().openapi({ example: null, description: "Fecha de baja lógica de la cuadrilla" }),
}).openapi({
  title: "CuadrillaItemResponse",
  description: "Ítem de cuadrilla con datos consolidados y conteos para listado",
});

export type CuadrillaItemResponse = z.infer<typeof CuadrillaItemResponseSchema>;

/**
 * Esquema de consulta para listado paginado de cuadrillas con filtros bajo estándar H34 (H80).
 */
export const ListarCuadrillasQuerySchema = z
  .object({
    pagina: z.coerce
      .number()
      .int("El número de página debe ser un número entero")
      .positive("El número de página debe ser mayor a 0")
      .optional()
      .openapi({
        param: {
          name: "pagina",
          in: "query",
          required: false,
          description: "Número de página a consultar (base 1)",
        },
        example: 1,
      }),
    page: z.coerce
      .number()
      .int("El número de página debe ser un número entero")
      .positive("El número de página debe ser mayor a 0")
      .optional()
      .openapi({
        param: {
          name: "page",
          in: "query",
          required: false,
          description: "Alias de 'pagina' (base 1)",
        },
        example: 1,
      }),
    limite: z.coerce
      .number()
      .int("El límite debe ser un número entero")
      .positive("El límite debe ser mayor a 0")
      .max(100, "El límite por página no puede superar 100")
      .optional()
      .openapi({
        param: {
          name: "limite",
          in: "query",
          required: false,
          description: "Registros por página (máx. 100)",
        },
        example: 10,
      }),
    limit: z.coerce
      .number()
      .int("El límite debe ser un número entero")
      .positive("El límite debe ser mayor a 0")
      .max(100, "El límite por página no puede superar 100")
      .optional()
      .openapi({
        param: {
          name: "limit",
          in: "query",
          required: false,
          description: "Alias de 'limite' (máx. 100)",
        },
        example: 10,
      }),
    busqueda: z
      .string()
      .trim()
      .optional()
      .openapi({
        param: {
          name: "busqueda",
          in: "query",
          required: false,
          description: "Búsqueda textual libre por nombre de cuadrilla, delegado o RUT",
        },
        example: "Vías",
      }),
    q: z
      .string()
      .trim()
      .optional()
      .openapi({
        param: {
          name: "q",
          in: "query",
          required: false,
          description: "Alias de 'busqueda' textual libre",
        },
        example: "Vías",
      }),
    cuadranteId: z
      .string()
      .uuid("El identificador de cuadrante debe ser un UUID válido")
      .optional()
      .openapi({
        param: {
          name: "cuadranteId",
          in: "query",
          required: false,
          description: "UUID de cuadrante municipal para filtrado territorial",
        },
        example: "30000000-0000-4000-8000-000000000001",
      }),
    estado: z
      .enum(["DISPONIBLE", "EN_MISION", "NO_DISPONIBLE", "INACTIVAS", "TODAS"])
      .optional()
      .openapi({
        param: {
          name: "estado",
          in: "query",
          required: false,
          description:
            "Filtro por estado operativo (DISPONIBLE, EN_MISION, NO_DISPONIBLE) o vistas especiales (INACTIVAS, TODAS)",
        },
        example: "DISPONIBLE",
      }),
    ordenarPor: z
      .enum(["nombre", "estado", "creadoEn"])
      .optional()
      .openapi({
        description: "Campo de ordenamiento del listado de cuadrillas",
        example: "nombre",
      }),
    orden: z.enum(["asc", "desc"]).optional().openapi({
      description: "Dirección de ordenamiento ('asc' | 'desc')",
      example: "asc",
    }),
    activo: z
      .union([z.boolean(), z.enum(["true", "false", "all"])])
      .optional()
      .openapi({
        param: {
          name: "activo",
          in: "query",
          required: false,
          description: "Filtro de vigencia: true (activas), false (inactivas) o all (todas)",
        },
        example: "true",
      }),
    incluir_inactivas: z.coerce.boolean().optional().openapi({
      param: {
        name: "incluir_inactivas",
        in: "query",
        required: false,
        description: "Incluye cuadrillas con baja lógica en el listado",
      },
      example: false,
    }),
    incluirInactivas: z.coerce.boolean().optional().openapi({
      param: {
        name: "incluirInactivas",
        in: "query",
        required: false,
        description: "Alias de 'incluir_inactivas'",
      },
      example: false,
    }),
  })
  .openapi({
    title: "ListarCuadrillasQuery",
    description: "Parámetros de consulta para listado paginado de cuadrillas bajo estándar H34 (H80)",
  });

export type ListarCuadrillasQuery = z.infer<typeof ListarCuadrillasQuerySchema>;

export const PaginacionMetaSchema = z.object({
  // Claves en español para compatibilidad con sgrai-web
  total: z.number(),
  pagina: z.number(),
  limite: z.number(),
  paginasTotales: z.number(),
  // Claves del estándar H34
  page: z.number(),
  limit: z.number(),
  totalPages: z.number(),
  hasNext: z.boolean(),
  hasPrev: z.boolean(),
});

export const ListarCuadrillasResponseSchema = z
  .object({
    message: z.string().openapi({ example: "Listado de cuadrillas obtenido exitosamente" }),
    data: z.array(CuadrillaItemResponseSchema),
    meta: PaginacionMetaSchema,
  })
  .openapi({
    title: "ListarCuadrillasResponse",
    description: "Respuesta paginada del listado de cuadrillas operativas con filtros",
  });

export type ListarCuadrillasResponse = z.infer<typeof ListarCuadrillasResponseSchema>;

export const DetalleCuadrillaResponseSchema = z
  .object({
    message: z.string().openapi({ example: "Detalle de cuadrilla operativa obtenido exitosamente" }),
    data: CuadrillaResponseSchema,
  })
  .openapi({
    title: "DetalleCuadrillaResponse",
    description: "Respuesta de éxito con el detalle unitario de la cuadrilla operativa",
  });

export type DetalleCuadrillaResponse = z.infer<typeof DetalleCuadrillaResponseSchema>;

export const CrearCuadrillaResponseSchema = z
  .object({
    message: z.string().openapi({ example: "Cuadrilla operativa creada exitosamente" }),
    data: CuadrillaResponseSchema,
  })
  .openapi({
    title: "CrearCuadrillaResponse",
    description: "Respuesta de éxito tras registrar una nueva cuadrilla operativa",
  });

export type CrearCuadrillaResponse = z.infer<typeof CrearCuadrillaResponseSchema>;

export const EditarCuadrillaResponseSchema = z
  .object({
    message: z.string().openapi({ example: "Cuadrilla operativa actualizada exitosamente" }),
    data: CuadrillaResponseSchema,
  })
  .openapi({
    title: "EditarCuadrillaResponse",
    description: "Respuesta de éxito tras actualizar la cuadrilla operativa",
  });

export type EditarCuadrillaResponse = z.infer<typeof EditarCuadrillaResponseSchema>;

export const DesactivarCuadrillaResponseSchema = z
  .object({
    message: z.string().openapi({ example: "Cuadrilla operativa desactivada exitosamente" }),
    data: z.object({
      id: z.string().uuid(),
      nombre: z.string(),
      activo: z.boolean().openapi({ example: false }),
      estado: z.string().openapi({ example: "NO_DISPONIBLE" }),
      recursosDesvinculados: z.number().openapi({ example: 2 }),
      trabajadoresDesvinculados: z.number().openapi({ example: 3 }),
      delegadoRevertido: z.boolean().openapi({ example: true }),
      eliminadoEn: z.string(),
      eliminadoPorId: z.string().uuid().nullable().optional(),
    }),
  })
  .openapi({
    title: "DesactivarCuadrillaResponse",
    description: "Respuesta de confirmación tras desactivar mediante baja lógica una cuadrilla operativa",
  });

export type DesactivarCuadrillaResponse = z.infer<typeof DesactivarCuadrillaResponseSchema>;

