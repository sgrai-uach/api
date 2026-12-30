import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  IntegranteFamiliaSchema,
  NivelCompromisoViviendaSchema,
  validarCoherenciaFamilia,
} from "@/modules/shared/familia-afectada.schema";
import {
  validarRutChileno,
  normalizarRutChileno,
  normalizarRutSiValido,
  validarTelefonoChileno,
  normalizarTelefonoChileno,
  normalizarTelefonoSiValido,
} from "@/lib/shared/chilean-formats";
import {
  DatosFichaFibeSchema,
  NivelDanoViviendaFibeSchema,
  type NivelDanoViviendaFibe,
} from "./fibe.schema";

extendZodWithOpenApi(z);

export const EstadoEventoAsistenciaSocialSchema = z.enum([
  "PENDIENTE",
  "ASIGNADO",
  "EN_EVALUACION_FIBE",
  "FINALIZADO",
  "DESCARTADO",
]);

export type EstadoEventoAsistenciaSocial = z.infer<typeof EstadoEventoAsistenciaSocialSchema>;

export const PrioridadEventoAsistenciaSocialSchema = z.enum([
  "BAJA",
  "MEDIA",
  "ALTA",
  "CRITICA",
]);

export type PrioridadEventoAsistenciaSocial = z.infer<typeof PrioridadEventoAsistenciaSocialSchema>;

export const NivelCompromisoViviendaSocialSchema = NivelCompromisoViviendaSchema;

export type NivelCompromisoViviendaSocial = z.infer<typeof NivelCompromisoViviendaSocialSchema>;

export { NivelDanoViviendaFibeSchema, type NivelDanoViviendaFibe };

/**
 * Desglose preliminar individual por grupo familiar / hogar afectado (homologado con H38/H39).
 * Estos datos son preliminares y NO constituyen una FIBE formal.
 */
export const FamiliaAfectadaSocialSchema = z
  .object({
    id: z.string().trim().max(100).optional(),
    referencia: z.string().trim().max(120, "La referencia del hogar no puede superar 120 caracteres").optional(),
    nucleoFamiliarTotal: z.coerce
      .number()
      .int("El total de integrantes debe ser un número entero")
      .min(1, "Cada familia debe registrar al menos 1 integrante"),
    cantidadNinos: z.coerce.number().int().min(0, "La cantidad de niños no puede ser negativa").default(0),
    cantidadAdultosMayores: z.coerce
      .number()
      .int()
      .min(0, "La cantidad de adultos mayores no puede ser negativa")
      .default(0),
    personasDiscapacitadas: z.coerce
      .number()
      .int()
      .min(0, "La cantidad de personas con discapacidad no puede ser negativa")
      .default(0),
    personasElectrodependientes: z.coerce
      .number()
      .int()
      .min(0, "La cantidad de personas electrodependientes no puede ser negativa")
      .default(0),
    mascotasAfectadas: z.coerce
      .number()
      .int()
      .min(0, "La cantidad de mascotas afectadas no puede ser negativa")
      .default(0),
    nivelCompromisoVivienda: NivelCompromisoViviendaSocialSchema.nullable().optional(),
    contactoNombre: z
      .string()
      .trim()
      .max(150, "El nombre de contacto preliminar de la familia no puede superar 150 caracteres")
      .nullable()
      .optional(),
    contactoTelefono: z
      .string()
      .trim()
      .max(50, "El teléfono de contacto preliminar de la familia no puede superar 50 caracteres")
      .transform((val) => (val.trim() ? normalizarTelefonoSiValido(val) : val))
      .nullable()
      .optional(),
    contactoRut: z
      .string()
      .trim()
      .max(20, "El RUT de contacto preliminar de la familia no puede superar 20 caracteres")
      .transform((val) => (val.trim() ? normalizarRutSiValido(val) : val))
      .nullable()
      .optional(),
    integrantes: z.array(IntegranteFamiliaSchema).max(500).optional(),
  })
  .superRefine((f, ctx) => {
    validarCoherenciaFamilia(f as Record<string, unknown>, ctx, [], {
      minimoIntegrantes: 1,
      validarRutSiExiste: true,
    });
  });

export type FamiliaAfectadaSocial = z.infer<typeof FamiliaAfectadaSocialSchema>;

/**
 * Desglose demográfico y condición habitacional consolidada del evento social (homologado con H38/H39).
 */
export const DetallesEvaluacionSocialSchema = z.object({
  familias: z.array(FamiliaAfectadaSocialSchema).optional(),
  nucleoFamiliarTotal: z.coerce.number().int().min(0).optional(),
  familiasAfectadas: z.coerce.number().int().min(0).optional(),
  cantidadNinos: z.coerce.number().int().min(0).optional(),
  cantidadAdultosMayores: z.coerce.number().int().min(0).optional(),
  personasDiscapacitadas: z.coerce.number().int().min(0).optional(),
  personasElectrodependientes: z.coerce.number().int().min(0).optional(),
  mascotasAfectadas: z.coerce.number().int().min(0).optional(),
  nivelCompromisoVivienda: NivelCompromisoViviendaSocialSchema.nullable().optional(),
  danosEstimados: z
    .string()
    .trim()
    .max(500, "Los daños estimados no pueden superar los 500 caracteres")
    .nullable()
    .optional(),
});

export type DetallesEvaluacionSocial = z.infer<typeof DetallesEvaluacionSocialSchema>;

/**
 * Esquema de entrada para crear un evento excepcional de asistencia social (H28).
 * Diseñado para cubrir casos excepcionales de requerimiento de levantamiento de FIBE
 * sin necesidad de estar vinculado a un registro previo en la entidad Incidente.
 */
export const CrearEventoAsistenciaSocialInputSchema = z.object({
  descripcion: z
    .string()
    .trim()
    .min(5, "La descripción de la excepcionalidad debe tener al menos 5 caracteres")
    .max(1500, "La descripción no puede superar los 1500 caracteres")
    .openapi({
      description: "Descripción de la situación de excepcionalidad y motivos del levantamiento de FIBE",
      example: "Familia de 4 integrantes con vivienda inundada por desborde secundario fuera de radio de incidente.",
    }),
  tipoAfectacion: z
    .string()
    .trim()
    .min(2, "El tipo de afectación debe tener al menos 2 caracteres")
    .max(50, "El tipo de afectación no puede superar los 50 caracteres")
    .openapi({
      description: "Clasificación principal del tipo de daño o vulnerabilidad habitacional",
      example: "VIVIENDA_ANEGADA",
    }),
  direccionTexto: z
    .string()
    .trim()
    .min(3, "La dirección o referencia del lugar debe tener al menos 3 caracteres")
    .max(255, "La dirección no puede superar los 255 caracteres")
    .openapi({
      description: "Dirección física o punto de referencia territorial en Valdivia",
      example: "Calle Los Alerces 1420, Sector Collico",
    }),
  latitud: z
    .coerce
    .number()
    .min(-90, "La latitud debe estar entre -90 y 90 grados")
    .max(90, "La latitud debe estar entre -90 y 90 grados")
    .openapi({
      description: "Coordenada latitud en formato WGS84 capturada en mapa",
      example: -39.8234,
    }),
  longitud: z
    .coerce
    .number()
    .min(-180, "La longitud debe estar entre -180 y 180 grados")
    .max(180, "La longitud debe estar entre -180 y 180 grados")
    .openapi({
      description: "Coordenada longitud en formato WGS84 capturada en mapa",
      example: -73.2189,
    }),
  personasAfectadas: z
    .coerce
    .number()
    .int("La cantidad de personas afectadas debe ser un número entero")
    .min(0, "La cantidad de personas afectadas no puede ser negativa")
    .default(0)
    .openapi({
      description: "Número estimado de personas afectadas en el inmueble",
      example: 4,
    }),
  familiasAfectadas: z
    .coerce
    .number()
    .int("La cantidad de familias afectadas debe ser un número entero")
    .min(0, "La cantidad de familias afectadas no puede ser negativa")
    .default(0)
    .openapi({
      description: "Número estimado de grupos familiares afectados",
      example: 1,
    }),
  prioridad: PrioridadEventoAsistenciaSocialSchema.default("MEDIA").openapi({
    description: "Nivel de urgencia o prioridad social preliminar",
    example: "ALTA",
  }),
  contactoNombre: z
    .string()
    .trim()
    .max(150, "El nombre de contacto no puede superar 150 caracteres")
    .optional()
    .nullable()
    .openapi({
      description: "Nombre de la persona de contacto o jefe/a de hogar",
      example: "María González",
    }),
  contactoTelefono: z
    .string()
    .trim()
    .max(50, "El teléfono de contacto no puede superar 50 caracteres")
    .transform((val) => (val === "" ? null : val))
    .refine(
      (val) => val === null || validarTelefonoChileno(val),
      {
        message:
          "El teléfono de contacto debe ser un número chileno válido (ej. +56912345678 o +56632288600).",
      }
    )
    .transform((val) => (typeof val === "string" ? normalizarTelefonoChileno(val) : val))
    .nullable()
    .optional()
    .openapi({
      description: "Teléfono de contacto preliminar en formato E.164",
      example: "+56912345678",
    }),
  contactoRut: z
    .string()
    .trim()
    .max(20, "El RUT de contacto no puede superar 20 caracteres")
    .transform((val) => (val === "" ? null : val))
    .refine(
      (val) => val === null || validarRutChileno(val),
      {
        message: "El RUT de contacto ingresado no es válido según Módulo 11.",
      }
    )
    .transform((val) => (typeof val === "string" ? normalizarRutChileno(val) : val))
    .nullable()
    .optional()
    .openapi({
      description: "RUT preliminar del contacto o afectado (formato canónico XXXXXXXX-Y)",
      example: "12345678-5",
    }),
  cuadranteId: z
    .string()
    .uuid("El UUID de cuadrante es inválido")
    .optional()
    .nullable()
    .openapi({
      description: "Identificador de la cuadrante territorial correspondiente",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  incidenteId: z
    .string()
    .uuid("El UUID de incidente debe ser válido si se proporciona")
    .optional()
    .nullable()
    .openapi({
      description: "Identificador opcional de incidente previo (nulo para casos excepcionales independientes)",
      example: null,
    }),
  eventoAtpId: z
    .string()
    .uuid("El UUID de Evento ATP debe ser válido si se proporciona")
    .optional()
    .nullable()
    .openapi({
      description: "Evento ATP al que se vincula el caso de asistencia social (H60)",
      example: "50000000-0000-4000-8000-000000000001",
    }),
  asistenteSocialId: z
    .string()
    .uuid("El identificador del asistente social debe ser un UUID válido")
    .optional()
    .nullable()
    .openapi({
      description:
        "Identificador opcional de un usuario con rol ASISTENTE_SOCIAL disponible para asignación inmediata al crear el evento (H31 Opción A)",
      example: null,
    }),

  detallesEvaluacion: DetallesEvaluacionSocialSchema.nullable()
    .optional()
    .openapi({
      description:
        "Desglose demográfico por familia y condición habitacional opcional (homologado con H38/H39). Si incluye familias, sus totales sobrescriben personasAfectadas y familiasAfectadas.",
    }),
});

export type CrearEventoAsistenciaSocialInput = z.infer<
  typeof CrearEventoAsistenciaSocialInputSchema
>;

/**
 * Parámetros de consulta (Query Params) para listar los eventos de asistencia social.
 */
export const ListarEventosAsistenciaSocialQuerySchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1).openapi({
    description: "Número de página actual (inicia en 1)",
    example: 1,
  }),
  limite: z.coerce.number().int().min(1).max(100).default(10).openapi({
    description: "Cantidad de elementos por página (máximo 100)",
    example: 10,
  }),
  estado: EstadoEventoAsistenciaSocialSchema.optional().openapi({
    description: "Filtrar por estado del ciclo de vida (ej. PENDIENTE)",
    example: "PENDIENTE",
  }),
  cuadranteId: z
    .string()
    .uuid("UUID de cuadrante territorial inválido")
    .optional()
    .openapi({
      description: "Filtrar por cuadrante municipal territorial",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  prioridad: PrioridadEventoAsistenciaSocialSchema.optional().openapi({
    description: "Filtrar por prioridad o urgencia social",
    example: "ALTA",
  }),
  busqueda: z
    .string()
    .trim()
    .optional()
    .openapi({
      description: "Búsqueda textual insensible a mayúsculas por código, descripción, dirección o contacto",
      example: "Collico",
    }),
  incidenteId: z
    .string()
    .uuid("UUID de incidente inválido")
    .optional()
    .openapi({
      description: "Filtrar por UUID de incidente vinculado",
      example: "a1000000-0000-4000-8000-000000000006",
    }),
  asistenteSocialId: z
    .string()
    .uuid("UUID de asistente social inválido")
    .optional()
    .openapi({
      description: "Filtrar por UUID del asistente social asignado",
      example: "00000000-0000-4000-8000-000000000019",
    }),
  eventoAtpId: z
    .string()
    .uuid("El UUID de Evento ATP es inválido")
    .optional()
    .openapi({
      description: "Filtrar casos vinculados a un Evento ATP específico (H60)",
      example: "50000000-0000-4000-8000-000000000001",
    }),
  ordenarPor: z
    .enum(["codigo", "prioridad", "personasAfectadas", "estado", "creadoEn"])
    .optional()
    .openapi({
      description: "Campo de ordenamiento del listado de asistencia social",
      example: "creadoEn",
    }),
  orden: z.enum(["asc", "desc"]).optional().openapi({
    description: "Dirección de ordenamiento ('asc' | 'desc')",
    example: "desc",
  }),
});

export type ListarEventosAsistenciaSocialQuery = z.infer<
  typeof ListarEventosAsistenciaSocialQuerySchema
>;

/**
 * Esquema de respuesta para un evento de asistencia social.
 */
export const EventoAsistenciaSocialResponseSchema = z.object({
  id: z.string().uuid().openapi({ example: "70000000-0000-4000-8000-000000000001" }),
  codigo: z.string().openapi({ example: "AS-2026-0001" }),
  descripcion: z.string().openapi({ example: "Familia de 4 integrantes con vivienda inundada." }),
  tipoAfectacion: z.string().openapi({ example: "VIVIENDA_ANEGADA" }),
  personasAfectadas: z.number().int().openapi({ example: 4 }),
  familiasAfectadas: z.number().int().openapi({ example: 1 }),
  direccionTexto: z.string().openapi({ example: "Calle Los Alerces 1420, Sector Collico" }),
  latitud: z.number().openapi({ example: -39.8234 }),
  longitud: z.number().openapi({ example: -73.2189 }),
  prioridad: PrioridadEventoAsistenciaSocialSchema.openapi({ example: "ALTA" }),
  estado: EstadoEventoAsistenciaSocialSchema.openapi({ example: "PENDIENTE" }),
  fechaCierre: z
    .string()
    .datetime()
    .nullable()
    .optional()
    .openapi({
      description: "Fecha y hora del cierre formal del caso social (HU-72)",
      example: "2026-11-20T15:30:00.000Z",
    }),
  observacionesCierre: z
    .string()
    .nullable()
    .optional()
    .openapi({
      description: "Resumen opcional del dictamen final registrado al cierre (HU-72)",
      example: "Se completa la evaluación FIBE en terreno y se consolida el expediente en el archivo DGRD.",
    }),
  contactoNombre: z.string().nullable().openapi({ example: "María González" }),
  contactoTelefono: z.string().nullable().openapi({ example: "+56912345678" }),
  contactoRut: z.string().nullable().openapi({ example: "12345678-5" }),
  cuadranteId: z.string().uuid().nullable().openapi({ example: "30000000-0000-4000-8000-000000000001" }),
  cuadranteNombre: z.string().nullable().openapi({ example: "Cuadrante Costa" }),
  incidenteId: z.string().uuid().nullable().openapi({ example: null }),
  incidenteCodigo: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "Código del incidente vinculado si aplica", example: "INC-2026-0006" }),
  eventoAtpId: z.string().uuid().nullable().optional().openapi({ example: null }),
  asistenteSocialId: z.string().uuid().nullable().openapi({ example: null }),
  asistenteSocialNombre: z.string().nullable().openapi({ example: null }),
  detallesEvaluacion: DetallesEvaluacionSocialSchema.nullable().openapi({
    description: "Desglose demográfico por familia y condición habitacional (null en modo aproximado)",
  }),
  datosFibe: DatosFichaFibeSchema.nullable().optional().openapi({
    description:
      "Estructura completa de la Ficha Básica de Emergencia (FIBE) alineada al formulario oficial (Cabecera, Secciones 1–6 y Firmas)",
  }),
  folioFibe: z
    .string()
    .nullable()
    .optional()
    .openapi({
      description: "Folio oficial de la Ficha Básica de Emergencia (FIBE) registrado en terreno",
      example: "FIBE-2026-0001",
    }),
  nivelDanoVivienda: NivelDanoViviendaFibeSchema.nullable()
    .optional()
    .openapi({
      description: "Nivel de daño en vivienda confirmado en la evaluación FIBE",
      example: "MODERADO",
    }),
  observacionesFibe: z
    .string()
    .nullable()
    .optional()
    .openapi({
      description: "Observaciones sociales registradas durante el levantamiento FIBE",
      example: "Grupo familiar con adulto mayor postrado; requiere reposición de enseres.",
    }),
  fibeRegistradaEn: z
    .string()
    .datetime()
    .nullable()
    .optional()
    .openapi({
      description: "Fecha y hora de registro oficial de la Ficha FIBE",
      example: "2026-10-05T14:30:00.000Z",
    }),
  fibeRegistradaPorId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .openapi({
      description: "UUID del funcionario que registró la Ficha FIBE",
      example: "00000000-0000-4000-8000-000000000019",
    }),
  creadoPor: z
    .object({
      id: z.string().uuid().openapi({ example: "00000000-0000-4000-8000-000000000003" }),
      nombre: z.string().openapi({ example: "Encargado de Operaciones" }),
    })
    .openapi({ description: "Funcionario responsable de la creación del evento" }),
  asignadoPor: z
    .object({
      id: z.string().uuid().openapi({ example: "00000000-0000-4000-8000-000000000003" }),
      nombre: z.string().openapi({ example: "Encargado de Operaciones" }),
    })
    .nullable()
    .optional()
    .openapi({ description: "Funcionario que realizó la asignación del asistente social" }),
  asignadoEn: z
    .string()
    .datetime()
    .nullable()
    .optional()
    .openapi({ example: "2026-10-05T12:15:00.000Z" }),
  creadoEn: z.string().datetime().openapi({ example: "2026-10-05T12:00:00.000Z" }),
  actualizadoEn: z.string().datetime().openapi({ example: "2026-10-05T12:00:00.000Z" }),
});

export type EventoAsistenciaSocialResponse = z.infer<
  typeof EventoAsistenciaSocialResponseSchema
>;

/**
 * Esquema de respuesta para el listado paginado de eventos de asistencia social.
 */
export const ListarEventosAsistenciaSocialResponseSchema = z.object({
  data: z.array(EventoAsistenciaSocialResponseSchema),
  total: z.number().int().openapi({ example: 1 }),
  pagina: z.number().int().openapi({ example: 1 }),
  limite: z.number().int().openapi({ example: 10 }),
  totalPaginas: z.number().int().openapi({ example: 1 }),
});

export type ListarEventosAsistenciaSocialResponse = z.infer<
  typeof ListarEventosAsistenciaSocialResponseSchema
>;

/**
 * Identificador de ruta para las operaciones sobre un caso social específico (HU-72).
 */
export const CasoSocialIdParamSchema = z
  .string()
  .uuid("El identificador del caso social no es un UUID válido.");

/**
 * Esquema de entrada para el cierre oficial de un caso de asistencia social (HU-72).
 * Solo admite la transición EN_EVALUACION_FIBE -> FINALIZADO.
 */
export const FinalizarCasoSocialInputSchema = z.object({
  estado: z.literal("FINALIZADO", {
    message: "Solo se admite el estado 'FINALIZADO' para cerrar un caso social.",
  }),
  observacionesCierre: z
    .string()
    .trim()
    .max(2000, "El resumen de dictamen final no puede superar los 2000 caracteres")
    .optional()
    .nullable()
    .openapi({
      description: "Resumen opcional del dictamen final de la evaluación social",
      example: "Se completa la evaluación FIBE en terreno y se consolida el expediente en el archivo DGRD.",
    }),
});

export type FinalizarCasoSocialInput = z.infer<
  typeof FinalizarCasoSocialInputSchema
>;

/**
 * Esquema de respuesta para el cierre oficial de un caso social (HU-72).
 */
export const FinalizarCasoSocialResponseSchema = z.object({
  message: z.string().openapi({
    example: "Caso de asistencia social finalizado exitosamente.",
  }),
  data: EventoAsistenciaSocialResponseSchema,
});

/**
 * Parámetros de ruta para operaciones sobre un evento de asistencia social específico (H31).
 */
export const EventoAsistenciaSocialIdParamSchema = z.object({
  id: z.string().uuid("El identificador del evento de asistencia social debe ser un UUID válido").openapi({
    description: "UUID del evento de asistencia social",
    example: "70000000-0000-4000-8000-000000000001",
  }),
});

export type EventoAsistenciaSocialIdParam = z.infer<typeof EventoAsistenciaSocialIdParamSchema>;

/**
 * Esquema de entrada para asignar un asistente social a un evento pendiente (H31).
 */
export const AsignarAsistenteSocialInputSchema = z.object({
  asistenteSocialId: z
    .string()
    .uuid("El identificador del asistente social debe ser un UUID válido")
    .openapi({
      description: "UUID del usuario con rol ASISTENTE_SOCIAL en estado disponible",
      example: "00000000-0000-4000-8000-000000000006",
    }),
});

export type AsignarAsistenteSocialInput = z.infer<typeof AsignarAsistenteSocialInputSchema>;

/**
 * Esquema de respuesta al asignar un asistente social a un evento (H31).
 */
export const AsignarAsistenteSocialResponseSchema = z.object({
  message: z.string().openapi({
    example: "Asistente social asignado exitosamente al evento de asistencia social.",
  }),
  data: EventoAsistenciaSocialResponseSchema,
});

export type FinalizarCasoSocialResponse = z.infer<
  typeof FinalizarCasoSocialResponseSchema
>;

export type AsignarAsistenteSocialResponse = z.infer<typeof AsignarAsistenteSocialResponseSchema>;

/**
 * Resumen compacto de un evento de asistencia social vinculado a un incidente (HU-25).
 */
export const EventoAsistenciaSocialResumenSchema = z
  .object({
    id: z.string().uuid(),
    codigo: z.string().openapi({ example: "AS-2026-0001" }),
    estado: EstadoEventoAsistenciaSocialSchema,
    asistenteSocialId: z.string().uuid().nullable(),
    asistenteSocialNombre: z.string().nullable(),
    personasAfectadas: z.number().int().min(0),
    familiasAfectadas: z.number().int().min(0),
    prioridad: PrioridadEventoAsistenciaSocialSchema,
    actualizadoEn: z.string(),
  })
  .openapi("EventoAsistenciaSocialResumen");

export type EventoAsistenciaSocialResumen = z.infer<
  typeof EventoAsistenciaSocialResumenSchema
>;

/**
 * Parámetro de ruta para derivar un incidente resuelto a asistencia social (HU-25).
 */
export const IncidenteAsistenciaSocialParamSchema = z.object({
  id: z
    .string()
    .uuid("El identificador del incidente debe ser un UUID válido")
    .openapi({
      description: "UUID del incidente resuelto",
      example: "a1000000-0000-4000-8000-000000000006",
    }),
});

export type IncidenteAsistenciaSocialParam = z.infer<
  typeof IncidenteAsistenciaSocialParamSchema
>;

/**
 * Cuerpo de entrada para asignar un asistente social a un incidente resuelto (HU-25).
 */
export const DerivarAsistenciaSocialIncidenteInputSchema = z
  .object({
    asistenteSocialId: z
      .string()
      .uuid("El identificador del asistente social debe ser un UUID válido")
      .openapi({
        description: "UUID del usuario con rol ASISTENTE_SOCIAL en estado disponible",
        example: "00000000-0000-4000-8000-000000000019",
      }),
    observaciones: z
      .string()
      .trim()
      .max(1000, "Las observaciones no pueden superar los 1000 caracteres")
      .nullable()
      .optional()
      .openapi({
        description:
          "Observaciones operativas del Encargado para orientar el levantamiento de la Ficha Básica de Emergencia (FIBE) por la DGRD",
        example: "Priorizar visita domiciliaria para levantamiento de FIBE.",
      }),
    prioridad: PrioridadEventoAsistenciaSocialSchema.optional().openapi({
      description:
        "Prioridad social opcional; si se omite se hereda la prioridad vigente del incidente",
      example: "ALTA",
    }),
  })
  .openapi("DerivarAsistenciaSocialIncidenteInput");

export type DerivarAsistenciaSocialIncidenteInput = z.infer<
  typeof DerivarAsistenciaSocialIncidenteInputSchema
>;

/**
 * Hito de bitácora operativa registrado al derivar un incidente resuelto a Asistencia Social (HU-25).
 */
export const HitoDerivacionSocialSchema = z
  .object({
    id: z.string().uuid(),
    misionId: z.string().uuid(),
    hito: z.string().openapi({ example: "DERIVACION_ASISTENCIA_SOCIAL" }),
    descripcion: z.string().openapi({
      example:
        "Incidente INC-2026-0006 derivado a Asistencia Social (DGRD / FIBE) mediante evento AS-2026-0001, asignado a Claudia Rojas Vidal.",
    }),
    registradoPorId: z.string().uuid().nullable(),
    metadatos: z.record(z.string(), z.unknown()).nullable().optional(),
    creadoEn: z.string().datetime(),
  })
  .openapi("HitoDerivacionSocial");

export type HitoDerivacionSocial = z.infer<typeof HitoDerivacionSocialSchema>;

/**
 * Respuesta canónica de POST /api/incidentes/{id}/asistencia-social (HU-25).
 */
export const DerivarAsistenciaSocialIncidenteResponseSchema = z
  .object({
    message: z.string().openapi({
      example:
        "Incidente derivado a Asistencia Social y profesional asignado para levantamiento de ficha FIBE.",
    }),
    accion: z.enum(["CREADO", "ACTUALIZADO"]).openapi({
      description:
        "Indica si se creó un nuevo registro en evento_asistencia_social o se actualizó uno previo en PENDIENTE/ASIGNADO",
      example: "CREADO",
    }),
    data: EventoAsistenciaSocialResponseSchema,
    hito: HitoDerivacionSocialSchema.nullable().openapi({
      description:
        "Hito registrado en mision_hito (null si el incidente resuelto no registraba misiones previas)",
    }),
  })
  .openapi("DerivarAsistenciaSocialIncidenteResponse");

export type DerivarAsistenciaSocialIncidenteResponse = z.infer<
  typeof DerivarAsistenciaSocialIncidenteResponseSchema
>;

/**
 * Esquema de entrada para registrar o actualizar la Ficha Básica de Emergencia (FIBE)
 * de un caso de asistencia social (HU-71).
 */
export const FamiliaFibeIntegrantesInputSchema = z
  .object({
    id: z.string().trim().max(100).optional(),
    referencia: z.string().trim().max(120).optional(),
    integrantes: z
      .array(IntegranteFamiliaSchema)
      .max(500, "No puede registrar más de 500 integrantes por familia en un expediente FIBE"),
  })
  .openapi("FamiliaFibeIntegrantesInput");

export type FamiliaFibeIntegrantesInput = z.infer<
  typeof FamiliaFibeIntegrantesInputSchema
>;

export const RegistrarFichaFibeInputSchema = z
  .object({
    folioFibe: z
      .string()
      .trim()
      .min(1, "El folio oficial de Ficha FIBE es obligatorio")
      .max(50, "El folio oficial de Ficha FIBE no puede superar los 50 caracteres")
      .regex(
        /^(?=.*[A-Za-z0-9])[A-Za-z0-9.-]+$/,
        "El folio oficial de Ficha FIBE debe ser alfanumérico (se permiten puntos y guiones, sin espacios)"
      )
      .transform((valor) => valor.toUpperCase())
      .openapi({
        description:
          "Folio oficial único de la Ficha Básica de Emergencia (FIBE) recopilada en terreno (alfanumérico, puntos y guiones)",
        example: "01.05.000001",
      }),
    personasAfectadas: z
      .preprocess(
        (val) =>
          val === "" || val === null || typeof val === "boolean"
            ? Number.NaN
            : val,
        z.coerce
          .number()
          .int("La cantidad de integrantes familiares evaluados debe ser un número entero")
          .min(1, "La cantidad de integrantes familiares evaluados debe ser al menos 1")
          .max(5000, "La cantidad de integrantes familiares evaluados excede el máximo permitido")
      )
      .optional()
      .openapi({
        description:
          "Cantidad oficial de integrantes familiares evaluados (1 a 5000); si se omite, conserva el valor actual del evento social",
        example: 4,
      }),
    nivelDanoVivienda: NivelDanoViviendaFibeSchema.optional().openapi({
      description:
        "Nivel de daño en vivienda confirmado en la Ficha FIBE (LEVE, MODERADO, MAYOR_NO_HABITABLE, DESTRUCCION_TOTAL); si se omite, reutiliza el valor preliminar del evento social si existe",
      example: "MODERADO",
    }),
    observacionesSociales: z
      .string()
      .trim()
      .max(2000, "Las observaciones sociales no pueden superar los 2000 caracteres")
      .nullable()
      .optional()
      .openapi({
        description: "Observaciones sociales de la emergencia recopiladas en terreno (opcional)",
        example: "Vivienda con filtración severa en techumbre; se coordina entrega de kit básico.",
      }),
    integrantes: z
      .array(IntegranteFamiliaSchema)
      .max(500, "No puede registrar más de 500 integrantes en un expediente FIBE")
      .optional()
      .openapi({
        description:
          "Desglose de integrantes del hogar con sexo (H/M), edad y clasificación SENAPRED opcional para alimentar el Informe ALFA",
      }),
    familias: z
      .array(FamiliaFibeIntegrantesInputSchema)
      .max(50, "No puede registrar más de 50 familias en un expediente FIBE")
      .optional()
      .openapi({
        description:
          "Desglose por familia/hogar cuando el expediente FIBE abarca múltiples familias",
      }),
    datosFibe: DatosFichaFibeSchema.nullable().optional().openapi({
      description:
        "Formulario FIBE completo alineado al documento oficial (Cabecera, Secciones 1–6 y Declaración/Firmas)",
    }),
  })
  .superRefine((datos, ctx) => {
    if (datos.integrantes !== undefined && datos.familias !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["familias"],
        message:
          "No envíe 'integrantes' y 'familias' simultáneamente; utilice 'familias' para expedientes multifamiliares.",
      });
      return;
    }

    if (datos.familias !== undefined) {
      const totalIntegrantes = datos.familias.reduce(
        (acc, fam) => acc + fam.integrantes.length,
        0
      );
      if (totalIntegrantes > 500) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["familias"],
          message:
            "El total acumulado de integrantes entre todas las familias no puede superar 500.",
        });
      }
      if (
        datos.personasAfectadas !== undefined &&
        totalIntegrantes > 0 &&
        datos.personasAfectadas !== totalIntegrantes
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["personasAfectadas"],
          message:
            "La cantidad de personas afectadas debe coincidir con el total de integrantes declarados en las familias.",
        });
      }
    }

    if (
      datos.integrantes !== undefined &&
      datos.integrantes.length > 0 &&
      datos.personasAfectadas !== undefined &&
      datos.personasAfectadas < datos.integrantes.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["personasAfectadas"],
        message:
          "La cantidad de personas afectadas no puede ser menor al número de integrantes declarados.",
      });
    }
  })
  .openapi("RegistrarFichaFibeInput");

export type RegistrarFichaFibeInput = z.infer<typeof RegistrarFichaFibeInputSchema>;

/**
 * Esquema de respuesta canónica para PATCH /api/eventos-atp/asistencia-social/{id}/fibe (HU-71).
 */
export const RegistrarFichaFibeResponseSchema = z
  .object({
    message: z.string().openapi({
      example: "Ficha FIBE registrada exitosamente en el expediente de asistencia social.",
    }),
    data: EventoAsistenciaSocialResponseSchema,
  })
  .openapi("RegistrarFichaFibeResponse");

export type RegistrarFichaFibeResponse = z.infer<typeof RegistrarFichaFibeResponseSchema>;
