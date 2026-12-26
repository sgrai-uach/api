import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "@/lib/shared/pagination.schema";

extendZodWithOpenApi(z);

export const EstadoEventoPrevencionSchema = z.enum([
  "PLANIFICADA",
  "EN_EJECUCION",
  "COMPLETADA",
  "CANCELADA",
]);

export type EstadoEventoPrevencion = z.infer<typeof EstadoEventoPrevencionSchema>;

export const EstadoCompromisoCogridSchema = z.enum([
  "PENDIENTE",
  "CUMPLIDO",
  "NO_CUMPLIDO",
]);

export type EstadoCompromisoCogrid = z.infer<typeof EstadoCompromisoCogridSchema>;

export const PrioridadEventoPrevencionSchema = z.enum([
  "BAJA",
  "MEDIA",
  "ALTA",
  "CRITICA",
]);

export type PrioridadEventoPrevencion = z.infer<typeof PrioridadEventoPrevencionSchema>;

/**
 * Recurso logístico solicitado para apoyar la intervención preventiva.
 */
export const ItemRecursoPrevencionSchema = z.object({
  recursoId: z.string().uuid("El identificador del recurso debe ser un UUID válido").openapi({
    description: "UUID del recurso logístico en inventario",
    example: "00000000-0000-4000-8000-000000000001",
  }),
  cantidad: z.number().int().min(1, "La cantidad asignada debe ser mayor a 0").openapi({
    description: "Cantidad de unidades del recurso requeridas",
    example: 5,
  }),
});

export type ItemRecursoPrevencion = z.infer<typeof ItemRecursoPrevencionSchema>;

/**
 * Esquema de entrada para registrar un nuevo Evento de Prevención (HU-30).
 */
export const CrearEventoPrevencionInputSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(3, "El nombre del evento debe tener al menos 3 caracteres")
    .max(150, "El nombre no puede superar los 150 caracteres")
    .openapi({
      description: "Título o nombre descriptivo de la operación preventiva",
      example: "Inspección preventiva y limpieza de colectores en Angachilla",
    }),
  descripcion: z
    .string()
    .trim()
    .min(5, "La descripción debe tener al menos 5 caracteres")
    .max(1000, "La descripción no puede superar los 1000 caracteres")
    .openapi({
      description: "Instrucciones de mitigación, detalle de vulnerabilidad y objetivos",
      example: "Monitoreo preventivo del caudal y despeje de rejillas por alerta temprana de temporal",
    }),
  sector: z.string().trim().max(150).optional().nullable().openapi({
    description: "Sector, población o referencia barrial dentro de Valdivia",
    example: "Humedal Angachilla",
  }),
  direccionTexto: z.string().trim().max(255).optional().nullable().openapi({
    description: "Dirección física o punto de referencia en terreno",
    example: "Pasaje Los Robles s/n con Av. Simpson",
  }),
  prioridad: PrioridadEventoPrevencionSchema.default("MEDIA").openapi({
    description: "Nivel de urgencia o prioridad operativa",
    example: "ALTA",
  }),
  cuadranteId: z.string().uuid("El UUID de la cuadrante es obligatorio y debe ser válido").openapi({
    description: "Identificador de la cuadrante territorial correspondiente (Norte, Sur, Costa o Calle Calle)",
    example: "30000000-0000-4000-8000-000000000001",
  }),
  puntoCriticoId: z.string().uuid("El UUID del punto crítico debe ser válido").optional().nullable().openapi({
    description: "Identificador opcional del punto crítico preexistente en el inventario",
    example: "40000000-0000-4000-8000-000000000001",
  }),
  latitud: z.number().min(-90).max(90).openapi({
    description: "Latitud geográfica en formato WGS84",
    example: -39.8456,
  }),
  longitud: z.number().min(-180).max(180).openapi({
    description: "Longitud geográfica en formato WGS84",
    example: -73.2389,
  }),
  patrullaId: z
    .string()
    .uuid("El UUID de la patrulla verificadora debe ser válido")
    .optional()
    .nullable()
    .openapi({
      description: "Identificador opcional de patrulla verificadora disponible si se despacha inmediatamente",
      example: "50000000-0000-4000-8000-000000000001",
    }),
  recursos: z.array(ItemRecursoPrevencionSchema).default([]).openapi({
    description: "Listado opcional de insumos o herramientas para la misión inicial si se asigna patrulla",
  }),
  fechaEstimadaFin: z
    .string()
    .datetime({ message: "La fecha estimada de finalización debe tener formato ISO 8601 válido" })
    .optional()
    .nullable()
    .openapi({
      description: "Fecha y hora estimada de finalización de las tareas preventivas (ISO 8601)",
      example: "2026-11-25T18:00:00.000Z",
    }),
  eventoAtpId: z.string().uuid("El UUID de Evento ATP debe ser válido").optional().nullable().openapi({
    description: "Evento ATP al que se vincula el evento de prevención (H60)",
    example: "50000000-0000-4000-8000-000000000001",
  }),
  esCompromisoCogrid: z.boolean().optional().openapi({
    description: "Etiqueta que marca el evento preventivo como compromiso de revisión/mantención COGRID",
    example: true,
  }),
  estadoCompromisoCogrid: EstadoCompromisoCogridSchema.optional().nullable().openapi({
    description: "Estado de cumplimiento del compromiso COGRID",
    example: "PENDIENTE",
  }),
  observacionCogrid: z.string().trim().max(1000).optional().nullable().openapi({
    description: "Observación de verificación del compromiso COGRID",
  }),
});

export type CrearEventoPrevencionInput = z.infer<typeof CrearEventoPrevencionInputSchema>;

/**
 * Resumen del recurso asignado devuelto en la respuesta.
 */
export const RecursoAsignadoPrevencionResponseSchema = z.object({
  recursoId: z.string().uuid().openapi({ example: "00000000-0000-4000-8000-000000000001" }),
  nombre: z.string().openapi({ example: "Sacos de Arena 25kg" }),
  cantidadAsignada: z.number().openapi({ example: 5 }),
});

/**
 * Resumen de la misión táctica generada para el evento.
 */
export const MisionPrevencionResumenSchema = z.object({
  id: z.string().uuid().openapi({ example: "60000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "MIS-2026-0045" }),
  titulo: z.string().openapi({ example: "Inspección preventiva y limpieza de colectores en Angachilla" }),
  estado: z.string().openapi({ example: "DESPACHADA" }),
  tipoMision: z.string().openapi({ example: "PREVENCION" }),
});

/**
 * Resumen de la patrulla verificadora asignada.
 */
export const PatrullaAsignadaPrevencionResumenSchema = z.object({
  id: z.string().uuid().openapi({ example: "50000000-0000-4000-8000-000000000001" }),
  nombre: z.string().openapi({ example: "Patrulla Verificadora Alfa" }),
  estado: z.string().openapi({ example: "EN_PREVENCION" }),
});

/**
 * Esquema representativo del evento de prevención creado.
 */
export const EventoPrevencionResponseSchema = z.object({
  id: z.string().uuid().openapi({ description: "Identificador único UUID del evento de prevención" }),
  codigo: z.string().openapi({ description: "Código institucional único (ej. PREV-2026-0001)", example: "PREV-2026-0001" }),
  nombre: z.string().openapi({ example: "Inspección preventiva y limpieza de colectores en Angachilla" }),
  descripcion: z.string().openapi({ example: "Monitoreo preventivo del caudal y despeje de rejillas" }),
  sector: z.string().nullable().openapi({ example: "Humedal Angachilla" }),
  direccionTexto: z.string().nullable().openapi({ example: "Pasaje Los Robles s/n" }),
  prioridad: PrioridadEventoPrevencionSchema.openapi({ example: "ALTA" }),
  estado: EstadoEventoPrevencionSchema.openapi({ example: "PLANIFICADA" }),
  latitud: z.number().openapi({ example: -39.8456 }),
  longitud: z.number().openapi({ example: -73.2389 }),
  puntoCritico: z
    .object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable()
    .openapi({ description: "Punto crítico territorial asociado (si fue designado)" }),
  cuadrante: z
    .object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable()
    .openapi({ description: "Cuadrante territorial asignada" }),
  mision: MisionPrevencionResumenSchema.nullable().openapi({ description: "Misión táctica despachada a la patrulla (null si solo se planifica el evento)" }),
  patrulla: PatrullaAsignadaPrevencionResumenSchema.nullable().openapi({ description: "Patrulla asignada en estado EN_PREVENCION (null si aún no hay despacho)" }),
  recursos: z.array(RecursoAsignadoPrevencionResponseSchema).openapi({ description: "Recursos asignados al evento" }),
  fechaEstimadaFin: z.string().nullable().optional().openapi({ description: "Fecha estimada de finalización ISO 8601" }),
  eventoAtpId: z.string().uuid().nullable().openapi({ description: "Evento ATP vinculado (H60)" }),
  esCompromisoCogrid: z.boolean().optional().openapi({ description: "Marca de compromiso COGRID" }),
  estadoCompromisoCogrid: EstadoCompromisoCogridSchema.nullable().optional().openapi({ description: "Estado del compromiso COGRID" }),
  observacionCogrid: z.string().nullable().optional().openapi({ description: "Observación del compromiso COGRID" }),
  creadoPorId: z.string().uuid().openapi({ description: "Identificador del Encargado que creó el evento" }),
  actualizadoPorId: z.string().uuid().nullable().optional().openapi({ description: "Identificador del usuario que realizó la última edición" }),
  creadoEn: z.string().openapi({ description: "Fecha de registro ISO 8601" }),
  actualizadoEn: z.string().openapi({ description: "Fecha de actualización ISO 8601" }),
});

export type EventoPrevencionResponse = z.infer<typeof EventoPrevencionResponseSchema>;

/**
 * Respuesta HTTP 201 Created para POST /api/eventos-atp/prevencion
 */
export const CrearEventoPrevencionResponseSchema = z.object({
  message: z.string().openapi({ example: "Evento de prevención creado y patrulla despachada exitosamente." }),
  data: EventoPrevencionResponseSchema,
});

export type CrearEventoPrevencionResponse = z.infer<typeof CrearEventoPrevencionResponseSchema>;

/**
 * Parámetros de consulta para listado paginado de eventos de prevención bajo estándar H34 (H76).
 */
export const ListarEventosPrevencionQuerySchema = PaginationQuerySchema.extend({
  cuadranteId: z.string().uuid("El UUID de la cuadrante debe ser válido").optional().openapi({
    description: "Filtrar por UUID de cuadrante municipal asignada",
    example: "30000000-0000-4000-8000-000000000001",
  }),
  estado: EstadoEventoPrevencionSchema.optional().openapi({
    description: "Filtrar por estado operativo del evento preventivo",
    example: "PLANIFICADA",
  }),
  busqueda: z.string().trim().optional().openapi({
    description: "Búsqueda textual insensible a mayúsculas por código, nombre, sector o punto crítico asociado",
    example: "Angachilla",
  }),
  eventoAtpId: z.string().uuid("El UUID de Evento ATP es inválido").optional().openapi({
    description: "Filtrar eventos de prevención vinculados a un Evento ATP",
    example: "50000000-0000-4000-8000-000000000001",
  }),
  esCompromisoCogrid: z
    .preprocess((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return undefined;
    }, z.boolean().optional())
    .openapi({
      description: "Filtrar eventos marcados como compromiso COGRID",
    }),
  ordenarPor: z
    .enum(["codigo", "prioridad", "estado", "creadoEn"])
    .optional()
    .openapi({
      description: "Campo de ordenamiento de eventos preventivos",
      example: "creadoEn",
    }),
  orden: z.enum(["asc", "desc"]).optional().openapi({
    description: "Dirección de ordenamiento ('asc' | 'desc')",
    example: "desc",
  }),
});

export type ListarEventosPrevencionQuery = z.infer<typeof ListarEventosPrevencionQuerySchema>;

/**
 * Geometría GeoJSON Point (EPSG:4326) para coordenadas PostGIS.
 */
export const GeoJsonPointSchema = z
  .object({
    type: z.literal("Point"),
    coordinates: z.tuple([z.number(), z.number()]),
  })
  .openapi({
    description: "Geometría PostGIS Point en formato GeoJSON (EPSG:4326)",
    example: { type: "Point", coordinates: [-73.2389, -39.8456] },
  });

/**
 * Detalle georreferenciado PostGIS del punto crítico asociado para el drawer lateral (H76).
 */
export const PuntoCriticoDetallePrevencionSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string().openapi({ example: "PC-VAL-001" }),
  nombre: z.string().openapi({ example: "Colector Humedal Angachilla" }),
  descripcion: z.string().nullable().openapi({ example: "Zona baja propensa a anegamiento por lluvias" }),
  tipoRiesgo: z.string().nullable().openapi({ example: "Inundación" }),
  prioridad: PrioridadEventoPrevencionSchema.openapi({ example: "ALTA" }),
  latitud: z.number().openapi({ example: -39.8456 }),
  longitud: z.number().openapi({ example: -73.2389 }),
  ubicacionGeoJson: GeoJsonPointSchema.nullable().openapi({
    description: "Geometría PostGIS Point en formato GeoJSON (EPSG:4326)",
    example: { type: "Point", coordinates: [-73.2389, -39.8456] },
  }),
});

/**
 * Resumen de la misión táctica en el listado de prevención (H76).
 */
export const MisionPrevencionListadoResumenSchema = MisionPrevencionResumenSchema.extend({
  fechaInicio: z.string().nullable().openapi({ description: "Fecha de inicio de la misión (ISO 8601)" }),
  fechaCierre: z.string().nullable().openapi({ description: "Fecha de cierre de la misión (ISO 8601)" }),
});

/**
 * Resumen de cuadrilla operativa asignada (si aplica).
 */
export const CuadrillaAsignadaPrevencionResumenSchema = z.object({
  id: z.string().uuid().openapi({ example: "70000000-0000-4000-8000-000000000001" }),
  nombre: z.string().openapi({ example: "Cuadrilla Mitigación Sur" }),
  estado: z.string().openapi({ example: "EN_MISION" }),
});

/**
 * Ítem del listado paginado de eventos de prevención (H76).
 */
export const EventoPrevencionListadoItemSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string().openapi({ example: "PREV-2026-0001" }),
  nombre: z.string().openapi({ example: "Limpieza de sumideros en Angachilla" }),
  descripcion: z.string(),
  sector: z.string().nullable(),
  direccionTexto: z.string().nullable(),
  prioridad: PrioridadEventoPrevencionSchema,
  estado: EstadoEventoPrevencionSchema,
  latitud: z.number(),
  longitud: z.number(),
  ubicacionGeoJson: GeoJsonPointSchema.nullable().openapi({
    description: "Geometría PostGIS Point del evento en formato GeoJSON (EPSG:4326)",
  }),
  puntoCritico: PuntoCriticoDetallePrevencionSchema.nullable().openapi({
    description: "Detalle completo y PostGIS del punto crítico asociado (si existe)",
  }),
  cuadrante: z
    .object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable(),
  mision: MisionPrevencionListadoResumenSchema.nullable(),
  patrulla: PatrullaAsignadaPrevencionResumenSchema.nullable(),
  cuadrilla: CuadrillaAsignadaPrevencionResumenSchema.nullable(),
  recursos: z.array(RecursoAsignadoPrevencionResponseSchema),
  fechaEstimadaFin: z.string().nullable().optional(),
  fechaCierre: z.string().nullable().optional().openapi({
    description: "Fecha de cierre formal del evento preventivo (H78)",
  }),
  observacionesCierre: z.string().nullable().optional().openapi({
    description: "Resumen formal de obras concluidas al cierre (H78)",
  }),
  cerradoPorId: z.string().uuid().nullable().optional().openapi({
    description: "Usuario que declaró el cierre del evento (H78)",
  }),
  eventoAtpId: z.string().uuid().nullable().optional().openapi({ description: "Evento ATP vinculado" }),
  creadoPorId: z.string().uuid(),
  actualizadoPorId: z.string().uuid().nullable().optional(),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});

export type EventoPrevencionListadoItem = z.infer<typeof EventoPrevencionListadoItemSchema>;

/**
 * Respuesta HTTP 200 OK estándar H34 para GET /api/eventos-atp/prevencion (H76).
 */
export const ListarEventosPrevencionResponseSchema = z.object({
  message: z.string().openapi({ example: "Eventos de prevención obtenidos exitosamente." }),
  data: z.array(EventoPrevencionListadoItemSchema),
  meta: PaginationMetaSchema,
});

export type ListarEventosPrevencionResponse = z.infer<typeof ListarEventosPrevencionResponseSchema>;


/**
 * Parámetro de ruta para identificar un evento de prevención por UUID (H77).
 */
export const EventoPrevencionIdParamSchema = z.object({
  id: z.string().uuid("El identificador del evento de prevención debe ser un UUID válido").openapi({
    description: "UUID del evento de prevención",
    example: "80000000-0000-4000-8000-000000000001",
  }),
});

/**
 * Esquema de entrada para editar tareas, prioridad, fecha estimada y recursos de un evento de prevención activo (H77).
 */
export const EditarEventoPrevencionInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(3, "El nombre del evento debe tener al menos 3 caracteres")
      .max(150, "El nombre no puede superar los 150 caracteres")
      .optional()
      .openapi({
        description: "Nuevo título o nombre descriptivo de la operación preventiva",
        example: "Limpieza urgente de colectores en Angachilla por alerta meteorológica",
      }),
    descripcion: z
      .string()
      .trim()
      .min(5, "La descripción de tareas debe tener al menos 5 caracteres")
      .max(1000, "La descripción de tareas no puede superar los 1000 caracteres")
      .optional()
      .openapi({
        description: "Nueva descripción de las tareas planificadas de mitigación",
        example: "Despeje prioritario de rejillas y refuerzo con sacos de arena antes del frente de lluvia.",
      }),
    prioridad: PrioridadEventoPrevencionSchema.optional().openapi({
      description: "Nueva prioridad territorial u operativa del evento",
      example: "CRITICA",
    }),
    fechaEstimadaFin: z
      .string()
      .datetime({
        offset: true,
        message: "La fecha estimada de finalización debe tener formato ISO 8601 válido",
      })
      .nullable()
      .optional()
      .openapi({
        description: "Nueva fecha y hora estimada de finalización (ISO 8601) o null para limpiar",
        example: "2026-11-26T20:00:00.000Z",
      }),
    recursos: z
      .array(ItemRecursoPrevencionSchema)
      .optional()
      .openapi({
        description:
          "Dotación completa de recursos materiales vinculados al evento (reemplaza la lista anterior)",
      }),
    esCompromisoCogrid: z.boolean().optional(),
    estadoCompromisoCogrid: EstadoCompromisoCogridSchema.nullable().optional(),
    observacionCogrid: z.string().trim().max(1000).nullable().optional(),
  })
  .refine(
    (data) =>
      data.nombre !== undefined ||
      data.descripcion !== undefined ||
      data.prioridad !== undefined ||
      data.fechaEstimadaFin !== undefined ||
      data.recursos !== undefined ||
      data.esCompromisoCogrid !== undefined ||
      data.estadoCompromisoCogrid !== undefined ||
      data.observacionCogrid !== undefined,
    {
      message:
        "Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad, fechaEstimadaFin o recursos).",
    }
  );

export type EditarEventoPrevencionInput = z.infer<typeof EditarEventoPrevencionInputSchema>;

/**
 * Esquema del evento de prevención actualizado devuelto en PATCH (H77).
 */
export const EventoPrevencionEditadoSchema = EventoPrevencionResponseSchema.extend({
  mision: MisionPrevencionResumenSchema.nullable().openapi({
    description: "Misión táctica asociada al evento (si existe)",
  }),
  patrulla: PatrullaAsignadaPrevencionResumenSchema.nullable().openapi({
    description: "Patrulla asignada a la misión (si existe)",
  }),
});

export type EventoPrevencionEditado = z.infer<typeof EventoPrevencionEditadoSchema>;

/**
 * Respuesta HTTP 200 OK para PATCH /api/eventos-atp/prevencion/{id} (H77).
 */
export const EditarEventoPrevencionResponseSchema = z.object({
  message: z.string().openapi({
    example: "Evento de prevención actualizado exitosamente.",
  }),
  data: EventoPrevencionEditadoSchema,
});

export type EditarEventoPrevencionResponse = z.infer<typeof EditarEventoPrevencionResponseSchema>;

/**
 * Esquema de entrada para asignar patrulla verificadora y recursos logísticos
 * a un evento de prevención existente (HU-33).
 */
export const AsignarRecursosPrevencionInputSchema = z.object({
  patrullaId: z
    .string()
    .uuid("El UUID de la patrulla verificadora es obligatorio y debe ser válido")
    .openapi({
      description: "Identificador de la patrulla verificadora disponible a asignar",
      example: "50000000-0000-4000-8000-000000000001",
    }),
  recursos: z
    .array(ItemRecursoPrevencionSchema)
    .min(1, "Debe asignar al menos un recurso al evento de prevención")
    .openapi({
      description: "Listado de insumos o activos individuales solicitados para la obra preventiva",
    }),
});

export type AsignarRecursosPrevencionInput = z.infer<typeof AsignarRecursosPrevencionInputSchema>;

/**
 * Detalle del recurso asignado devuelto tras validar inventario híbrido §3.6 (HU-33).
 */
export const RecursoAsignadoPrevencionDetalleSchema = z.object({
  recursoId: z.string().uuid().openapi({ example: "00000000-0000-4000-8000-000000000001" }),
  nombre: z.string().openapi({ example: "Sacos de Arena 25kg" }),
  esIndividual: z.boolean().openapi({ example: false }),
  cantidadAsignada: z.number().openapi({ example: 10 }),
  cantidadEnUso: z.number().openapi({ example: 10 }),
  estadoRecurso: z.string().openapi({ example: "DISPONIBLE" }),
});

export type RecursoAsignadoPrevencionDetalle = z.infer<
  typeof RecursoAsignadoPrevencionDetalleSchema
>;

/**
 * Datos de respuesta para POST /api/eventos-atp/prevencion/{id}/recursos (HU-33).
 */
export const AsignarRecursosPrevencionResponseDataSchema = z.object({
  evento: z.object({
    id: z.string().uuid().openapi({ example: "80000000-0000-4000-8000-000000000001" }),
    codigo: z.string().openapi({ example: "PREV-2026-0001" }),
    nombre: z.string().openapi({ example: "Limpieza preventiva de colectores en Angachilla" }),
    estado: EstadoEventoPrevencionSchema.openapi({ example: "PLANIFICADA" }),
  }),
  mision: MisionPrevencionResumenSchema.openapi({
    description: "Misión táctica preventiva despachada a terreno",
  }),
  patrulla: PatrullaAsignadaPrevencionResumenSchema.openapi({
    description: "Patrulla verificadora transicionada a EN_PREVENCION",
  }),
  recursos: z.array(RecursoAsignadoPrevencionDetalleSchema).openapi({
    description: "Recursos asignados con su nuevo cantidadEnUso y estado operativo",
  }),
  asignadoEn: z.string().openapi({ description: "Fecha de asignación ISO 8601" }),
});

export type AsignarRecursosPrevencionResponseData = z.infer<
  typeof AsignarRecursosPrevencionResponseDataSchema
>;

export const AsignarRecursosPrevencionResponseSchema = z.object({
  message: z.string().openapi({
    example: "Patrulla y recursos logísticos asignados exitosamente al evento de prevención.",
  }),
  data: AsignarRecursosPrevencionResponseDataSchema,
});

export type AsignarRecursosPrevencionResponse = z.infer<
  typeof AsignarRecursosPrevencionResponseSchema
>;

/**
 * Detalle completo de un evento de prevención para GET /api/eventos-atp/prevencion/{id} (HU-33).
 */
export const EventoPrevencionDetalleResponseDataSchema = z.object({
  id: z.string().uuid().openapi({ example: "80000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "PREV-2026-0001" }),
  nombre: z.string().openapi({ example: "Limpieza preventiva de colectores en Angachilla" }),
  descripcion: z.string().openapi({ example: "Despeje preventivo de rejillas" }),
  sector: z.string().nullable().openapi({ example: "Humedal Angachilla" }),
  direccionTexto: z.string().nullable().openapi({ example: "Pasaje Los Robles s/n" }),
  prioridad: PrioridadEventoPrevencionSchema.openapi({ example: "ALTA" }),
  estado: EstadoEventoPrevencionSchema.openapi({ example: "PLANIFICADA" }),
  latitud: z.number().openapi({ example: -39.8456 }),
  longitud: z.number().openapi({ example: -73.2389 }),
  ubicacionGeoJson: z.unknown().nullable().openapi({
    description: "Geometría PostGIS Point del evento en formato GeoJSON (EPSG:4326)",
  }),
  puntoCritico: PuntoCriticoDetallePrevencionSchema.nullable().openapi({
    description: "Detalle completo y PostGIS del punto crítico asociado (si existe)",
  }),
  cuadrante: z
    .object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable(),
  misiones: z
    .array(
      z.object({
        id: z.string().uuid(),
        codigo: z.string(),
        titulo: z.string(),
        estado: z.string(),
        tipoMision: z.string(),
        patrulla: PatrullaAsignadaPrevencionResumenSchema.nullable().optional(),
        cuadrilla: CuadrillaAsignadaPrevencionResumenSchema.nullable().optional(),
        fechaInicio: z.string().nullable(),
        fechaCierre: z.string().nullable(),
        creadoEn: z.string(),
      })
    )
    .openapi({ description: "Misiones tácticas preventivas vinculadas al evento" }),
  recursosAsignados: z
    .array(
      z.object({
        id: z.string().uuid(),
        recursoId: z.string().uuid(),
        nombre: z.string(),
        esIndividual: z.boolean(),
        cantidadAsignada: z.number(),
        misionId: z.string().uuid().nullable().optional(),
        creadoEn: z.string(),
      })
    )
    .openapi({ description: "Historial de insumos y activos asignados al evento" }),
  fechaEstimadaFin: z.string().nullable().optional(),
  fechaCierre: z.string().nullable().optional().openapi({
    description: "Fecha de cierre formal del evento preventivo (H78)",
  }),
  observacionesCierre: z.string().nullable().optional().openapi({
    description: "Resumen formal de obras concluidas al cierre (H78)",
  }),
  cerradoPorId: z.string().uuid().nullable().optional().openapi({
    description: "Usuario que declaró el cierre del evento (H78)",
  }),
  creadoPorId: z.string().uuid(),
  actualizadoPorId: z.string().uuid().nullable().optional(),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});

export type EventoPrevencionDetalleResponseData = z.infer<
  typeof EventoPrevencionDetalleResponseDataSchema
>;

export const EventoPrevencionDetalleResponseSchema = z.object({
  message: z.string().openapi({
    example: "Detalle del evento de prevención obtenido exitosamente.",
  }),
  data: EventoPrevencionDetalleResponseDataSchema,
});

export type EventoPrevencionDetalleResponse = z.infer<
  typeof EventoPrevencionDetalleResponseSchema
>;

// ==========================================
// ESQUEMAS PARA CIERRE DE EVENTO DE PREVENCIÓN (H78)
// ==========================================

/**
 * Consumo reportado para un recurso asignado al momento de cerrar el evento preventivo (H78).
 * Los activos individuales (herramientas, vehículos) no son consumibles y se reintegran íntegros.
 */
export const ConsumoRecursoCierrePrevencionSchema = z.object({
  recursoId: z
    .string()
    .trim()
    .toLowerCase()
    .uuid("El identificador del recurso debe ser un UUID válido")
    .openapi({
      description: "UUID del recurso asignado al evento de prevención",
      example: "00000000-0000-4000-8000-000000000001",
    }),
  cantidadConsumida: z
    .number()
    .int("La cantidad consumida debe ser un número entero")
    .min(0, "La cantidad consumida no puede ser negativa")
    .openapi({
      description:
        "Unidades consumidas o entregadas en terreno. El remanente se restituye al inventario disponible.",
      example: 7,
    }),
});

export type ConsumoRecursoCierrePrevencion = z.infer<
  typeof ConsumoRecursoCierrePrevencionSchema
>;

/**
 * Cuerpo de solicitud para declarar concluido un evento de prevención en ejecución (H78).
 */
export const CerrarEventoPrevencionInputSchema = z
  .object({
    resumenCierre: z
      .string()
      .trim()
      .min(10, "El resumen de cierre debe tener al menos 10 caracteres")
      .max(2000, "El resumen de cierre no puede superar los 2000 caracteres")
      .openapi({
        description: "Resumen formal de las obras y tareas de mitigación concluidas",
        example:
          "Se completó la limpieza de sumideros y el dragado del canal; cuadrilla y herramientas liberadas.",
      }),
    consumos: z
      .array(ConsumoRecursoCierrePrevencionSchema)
      .optional()
      .default([])
      .openapi({
        description:
          "Detalle opcional de unidades consumidas por recurso. Los recursos no incluidos se asumen consumidos por completo (remanente 0).",
      }),
    estadoCompromisoCogrid: EstadoCompromisoCogridSchema.optional(),
    observacionCogrid: z.string().trim().max(1000).optional(),
  })
  .superRefine((val, ctx) => {
    const vistos = new Set<string>();
    val.consumos.forEach((item, index) => {
      if (vistos.has(item.recursoId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["consumos", index, "recursoId"],
          message: `El recurso '${item.recursoId}' está duplicado en la lista de consumos.`,
        });
      }
      vistos.add(item.recursoId);
    });
  });

export type CerrarEventoPrevencionInput = z.infer<
  typeof CerrarEventoPrevencionInputSchema
>;

/**
 * Recurso restituido o consumido al cierre del evento preventivo (H78).
 */
export const RecursoRestituidoPrevencionSchema = z.object({
  recursoId: z.string().uuid(),
  nombre: z.string(),
  esIndividual: z.boolean(),
  cantidadAsignada: z.number().int(),
  cantidadConsumida: z.number().int(),
  cantidadDevuelta: z.number().int(),
  cantidadInventario: z.number().int(),
  cantidadEnUso: z.number().int(),
  estadoRecurso: z.string(),
});

export type RecursoRestituidoPrevencion = z.infer<
  typeof RecursoRestituidoPrevencionSchema
>;

/**
 * Misión táctica cerrada durante el cierre del evento preventivo (H78).
 */
export const MisionCerradaPrevencionSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string(),
  estado: z.string(),
});

export type MisionCerradaPrevencion = z.infer<typeof MisionCerradaPrevencionSchema>;

/**
 * Unidad operativa (patrulla o cuadrilla) liberada a DISPONIBLE (H78).
 */
export const UnidadLiberadaPrevencionSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string(),
  estado: z.string(),
});

export type UnidadLiberadaPrevencion = z.infer<typeof UnidadLiberadaPrevencionSchema>;

/**
 * Evento de prevención cerrado formalmente con su auditoría de conclusión (H78).
 */
export const EventoPrevencionCerradoSchema = EventoPrevencionResponseSchema.extend({
  fechaCierre: z.string().nullable().openapi({
    description: "Fecha y hora de cierre formal (ISO 8601)",
  }),
  observacionesCierre: z.string().nullable().openapi({
    description: "Resumen formal de obras concluidas registrado al cierre",
  }),
  cerradoPorId: z.string().uuid().nullable().openapi({
    description: "Usuario que declaró el cierre del evento",
  }),
});

export type EventoPrevencionCerrado = z.infer<typeof EventoPrevencionCerradoSchema>;

/**
 * Datos de respuesta para POST /api/eventos-atp/prevencion/{id}/cerrar (H78).
 */
export const CerrarEventoPrevencionResponseDataSchema = z.object({
  evento: EventoPrevencionCerradoSchema,
  recursosRestituidos: z.array(RecursoRestituidoPrevencionSchema).openapi({
    description: "Balance de asignación, consumo y restitución por recurso",
  }),
  misionesCerradas: z.array(MisionCerradaPrevencionSchema).openapi({
    description: "Misiones tácticas preventivas cerradas en la transacción",
  }),
  patrullaLiberada: UnidadLiberadaPrevencionSchema.nullable().openapi({
    description:
      "Patrulla verificadora liberada a DISPONIBLE (si aplica). Campo legado equivalente a la primera entrada de patrullasLiberadas.",
  }),
  patrullasLiberadas: z.array(UnidadLiberadaPrevencionSchema).openapi({
    description: "Patrullas verificadoras liberadas a DISPONIBLE (si aplica)",
  }),
  cuadrillasLiberadas: z.array(UnidadLiberadaPrevencionSchema).openapi({
    description: "Cuadrillas operativas liberadas a DISPONIBLE (si aplica)",
  }),
});

export type CerrarEventoPrevencionResponseData = z.infer<
  typeof CerrarEventoPrevencionResponseDataSchema
>;

export const CerrarEventoPrevencionResponseSchema = z.object({
  message: z.string().openapi({
    example: "Evento de prevención finalizado exitosamente.",
  }),
  data: CerrarEventoPrevencionResponseDataSchema,
});

export type CerrarEventoPrevencionResponse = z.infer<
  typeof CerrarEventoPrevencionResponseSchema
>;
