import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  validarRutChileno,
  normalizarRutChileno,
  normalizarRutSiValido,
  validarTelefonoChileno,
  normalizarTelefonoChileno,
  normalizarTelefonoSiValido,
} from "@/lib/shared/chilean-formats";
import { normalizarTipoAfectacion } from "./aviso-incidente.utils";

extendZodWithOpenApi(z);

export const TIPOS_AFECTACION = [
  "Anegamiento",
  "Inundación",
  "Caída de árbol",
  "Corte de energía",
  "Deslizamiento",
  "Deslizamiento de tierra",
  "Daño estructural",
  "Corte de agua potable",
  "Anegamiento de calzada",
  "Incendio estructural / forestal",
  "Otro",
] as const;

export const TipoAfectacionEnum = z.enum(TIPOS_AFECTACION);
export type TipoAfectacion = z.infer<typeof TipoAfectacionEnum>;

function normalizarClaveTipo(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Construye un validador de tipoAfectacion que acepta el catálogo base y las tipologías activas de BD.
 */
export function crearTipoAfectacionDinamicoSchema(tiposActivos: readonly string[] = []) {
  const mapaPermitidos = new Map<string, string>();
  for (const tipo of TIPOS_AFECTACION) {
    mapaPermitidos.set(normalizarClaveTipo(tipo), tipo);
  }
  for (const tipo of tiposActivos) {
    const limpio = tipo.trim();
    if (limpio) {
      mapaPermitidos.set(normalizarClaveTipo(limpio), limpio);
    }
  }

  return z
    .string()
    .trim()
    .min(1, "Debe especificar un tipo de afectación.")
    .max(120, "El tipo de afectación no puede exceder 120 caracteres.")
    .transform((val) => {
      const claveDirecta = normalizarClaveTipo(val);
      if (mapaPermitidos.has(claveDirecta)) {
        return mapaPermitidos.get(claveDirecta)!;
      }
      const normalizado = normalizarTipoAfectacion(val);
      const claveNormalizada = normalizarClaveTipo(normalizado);
      if (mapaPermitidos.has(claveNormalizada)) {
        return mapaPermitidos.get(claveNormalizada)!;
      }
      return normalizado;
    })
    .refine((val) => mapaPermitidos.has(normalizarClaveTipo(val)), {
      message: "El tipo de afectación ingresado no corresponde a una tipología activa del catálogo.",
    });
}

export const ESTADOS_INCIDENTE = [
  "REPORTADO",
  "DERIVADO_CUADRANTE",
  "VERIFICANDO",
  "EN_ATENCION",
  "NO_ABORDABLE",
  "RESUELTO",
] as const;

export const EstadoIncidenteEnum = z.enum(ESTADOS_INCIDENTE);
export type EstadoIncidente = z.infer<typeof EstadoIncidenteEnum>;

export const ESTADOS_SEGUIMIENTO_CIUDADANO = [
  "PENDIENTE_VERIFICACION",
  "REPORTADO",
  "DERIVADO_CUADRANTE",
  "VERIFICANDO",
  "EN_ATENCION",
  "NO_ABORDABLE",
  "RESUELTO",
] as const;

export const EstadoSeguimientoCiudadanoEnum = z.enum(ESTADOS_SEGUIMIENTO_CIUDADANO);
export type EstadoSeguimientoCiudadano = z.infer<typeof EstadoSeguimientoCiudadanoEnum>;

/**
 * Catálogo de estados con títulos y explicaciones en lenguaje claro,
 * sin jerga técnica, para que cualquier ciudadano comprenda la atención de su emergencia.
 */
export const DETALLE_ESTADOS_SEGUIMIENTO: Record<
  EstadoSeguimientoCiudadano,
  { etiqueta: string; descripcion: string }
> = {
  PENDIENTE_VERIFICACION: {
    etiqueta: "Pendiente de Revisión (Call Center)",
    descripcion:
      "Hemos recibido tu reporte ciudadano. Actualmente está pendiente de revisión y validación por parte del Call Center municipal.",
  },
  REPORTADO: {
    etiqueta: "Pendiente de Derivación",
    descripcion:
      "Tu reporte fue validado por el Call Center y se encuentra pendiente de derivación al cuadrante territorial correspondiente.",
  },
  DERIVADO_CUADRANTE: {
    etiqueta: "Derivado a Cuadrante",
    descripcion:
      "Tu reporte fue derivado al cuadrante territorial correspondiente y está siendo revisado para despachar una patrulla de evaluación.",
  },
  VERIFICANDO: {
    etiqueta: "En Verificación",
    descripcion:
      "Una patrulla municipal de respuesta rápida se dirige o se encuentra en el lugar evaluando la situación y los riesgos en terreno.",
  },
  EN_ATENCION: {
    etiqueta: "En Atención",
    descripcion:
      "El incidente fue confirmado en terreno y una cuadrilla operativa municipal está trabajando en el lugar para atender la emergencia.",
  },
  NO_ABORDABLE: {
    etiqueta: "No Abordable",
    descripcion:
      "El caso fue evaluado por el equipo municipal, pero no corresponde al ámbito de acción municipal o fue cerrado sin intervención en terreno. Revisa la justificación entregada más abajo.",
  },
  RESUELTO: {
    etiqueta: "Resuelto",
    descripcion:
      "Los trabajos de mitigación y respuesta municipal han finalizado con éxito en el lugar de la emergencia.",
  },
} as const;

export const CrearAvisoIncidenteInputSchema = z.object({
  tipoAfectacion: z.preprocess(
    (val) => normalizarTipoAfectacion(val),
    TipoAfectacionEnum
  ),
  direccion: z
    .string()
    .trim()
    .min(5, "La dirección debe tener al menos 5 caracteres"),
  referenciaUbicacion: z.string().trim().optional(),
  descripcion: z.string().trim().optional(),
  informanteNombre: z
    .string()
    .trim()
    .min(3, "El nombre del informante debe tener al menos 3 caracteres"),
  informanteRut: z
    .string()
    .trim()
    .refine(validarRutChileno, {
      message: "El RUT ingresado no es válido (debe cumplir con el dígito verificador).",
    })
    .transform(normalizarRutChileno),
  informanteTelefono: z
    .string()
    .trim()
    .transform((val) => (val === "" ? undefined : val))
    .refine((val) => val === undefined || validarTelefonoChileno(val), {
      message: "El teléfono debe ser un número chileno válido (ej. +56912345678 o +56632288600).",
    })
    .transform((val) => (val ? normalizarTelefonoChileno(val) : undefined))
    .optional(),
  latitud: z
    .number()
    .min(-90, "La latitud debe estar entre -90 y 90")
    .max(90, "La latitud debe estar entre -90 y 90")
    .optional(),
  longitud: z
    .number()
    .min(-180, "La longitud debe estar entre -180 y 180")
    .max(180, "La longitud debe estar entre -180 y 180")
    .optional(),
  origenReporte: z.string().trim().optional(),
});

export type CrearAvisoIncidenteInput = z.infer<typeof CrearAvisoIncidenteInputSchema>;

export const AvisoIncidenteResponseSchema = z.object({
  id: z.string().uuid(),
  codigoSeguimiento: z.string().describe("Código de seguimiento numérico para el informante"),
  esDuplicado: z.boolean().describe("Indica si el aviso fue detectado como duplicado de otro reporte reciente"),
  mensaje: z.string(),
  tipoAfectacion: z.string(),
  direccion: z.string(),
  estado: z.string(),
  creadoEn: z.string(),
  avisoOriginalId: z.string().uuid().nullable().optional(),
});

export type AvisoIncidenteResponse = z.infer<typeof AvisoIncidenteResponseSchema>;

export const ConsultaSeguimientoResponseSchema = z.object({
  codigoSeguimiento: z.string().describe("Código numérico de 8 dígitos entregado al informante"),
  estado: EstadoSeguimientoCiudadanoEnum.describe(
    "Estado del reporte o incidente en el flujo de seguimiento ciudadano"
  ),
  estadoEtiqueta: z.string().describe("Nombre comprensible para el ciudadano: ej. 'En Atención'"),
  estadoDescripcion: z.string().describe("Explicación amigable y clara del estado actual sin jerga técnica"),
  tipoAfectacion: z.string().describe("Categoría de afectación reportada"),
  direccionAproximada: z.string().describe("Ubicación referencial de la emergencia"),
  descripcion: z.string().nullable().describe("Detalle o notas proporcionadas por el informante"),
  motivoNoAbordable: z
    .string()
    .nullable()
    .optional()
    .describe("Justificación oficial entregada cuando el reporte o incidente fue cerrado como No Abordable"),
  creadoEn: z.string().describe("Fecha y hora en que se ingresó el reporte"),
  actualizadoEn: z.string().describe("Fecha y hora de la última actualización de estado"),
  esDuplicado: z.boolean().default(false).describe("Indica si el reporte fue asociado a otro existente en la zona"),
});

export type ConsultaSeguimientoResponse = z.infer<typeof ConsultaSeguimientoResponseSchema>;

// Enums para ingreso manual y ciclo de vida de incidentes
export const ORIGENES_REPORTE = ["LLAMADA_TELEFONICA", "FUNCIONARIO_TERRENO"] as const;
export const OrigenReporteEnum = z.enum(ORIGENES_REPORTE);
export type OrigenReporte = z.infer<typeof OrigenReporteEnum>;

export const PRIORIDADES_INCIDENTE = ["BAJA", "MEDIA", "ALTA", "CRITICA"] as const;
export const PrioridadIncidenteEnum = z.enum(PRIORIDADES_INCIDENTE);
export type PrioridadIncidente = z.infer<typeof PrioridadIncidenteEnum>;


export const DatosGrupoFamiliarSchema = z.object({
  tamanoGrupoFamiliar: z.number().int().min(0).max(50).default(1),
  adultosMayores: z.number().int().min(0).max(30).default(0),
  ninos: z.number().int().min(0).max(30).default(0),
  personasConDiscapacidad: z.number().int().min(0).max(30).default(0),
  personasPostradas: z.boolean().default(false),
  viviendaAfectada: z.boolean().default(false),
});

export type DatosGrupoFamiliar = z.infer<typeof DatosGrupoFamiliarSchema>;

export const CrearIncidenteManualInputSchema = z.object({
  origenReporte: OrigenReporteEnum.describe(
    "Origen del reporte manual: LLAMADA_TELEFONICA o FUNCIONARIO_TERRENO"
  ),
  tipoAfectacion: TipoAfectacionEnum.describe("Tipo de afectación catalogada"),
  descripcion: z
    .string()
    .trim()
    .min(5, "La descripción del incidente debe tener al menos 5 caracteres"),
  direccion: z
    .string()
    .trim()
    .min(5, "La dirección debe tener al menos 5 caracteres"),
  referenciaUbicacion: z
    .string()
    .trim()
    .optional()
    .describe("Descripción adicional del entorno o referencias (especialmente sectores rurales)"),
  latitud: z
    .number()
    .min(-90, "La latitud debe estar entre -90 y 90")
    .max(90, "La latitud debe estar entre -90 y 90")
    .optional(),
  longitud: z
    .number()
    .min(-180, "La longitud debe estar entre -180 y 180")
    .max(180, "La longitud debe estar entre -180 y 180")
    .optional(),
  informanteNombre: z
    .string()
    .trim()
    .min(3, "El nombre del informante o funcionario debe tener al menos 3 caracteres"),
  informanteRut: z
    .string()
    .trim()
    .refine(validarRutChileno, {
      message: "El RUT ingresado no es válido (debe cumplir con el dígito verificador).",
    })
    .transform(normalizarRutChileno),
  informanteTelefono: z
    .string()
    .trim()
    .transform((val) => (val === "" ? undefined : val))
    .refine((val) => val === undefined || validarTelefonoChileno(val), {
      message: "El teléfono debe ser un número chileno válido (ej. +56912345678 o +56632288600).",
    })
    .transform((val) => (val ? normalizarTelefonoChileno(val) : undefined))
    .optional(),
  asteriskCallId: z
    .string()
    .trim()
    .optional()
    .describe("ID de llamada telefónica entrante de la central Asterisk para vinculación futura"),
  asteriskCallerPhone: z
    .string()
    .trim()
    .transform((val) => (val ? normalizarTelefonoSiValido(val) : undefined))
    .optional()
    .describe("Número de teléfono detectado por CallerID de Asterisk"),
  prioridad: PrioridadIncidenteEnum.default("MEDIA").describe(
    "Nivel de prioridad del incidente"
  ),
  datosGrupoFamiliar: DatosGrupoFamiliarSchema.optional().describe(
    "Campos cerrados del grupo familiar para cálculo automático de prioridad base"
  ),
  requiereAsistenciaSocial: z
    .boolean()
    .default(false)
    .describe("Indica si requiere derivación a Asistencia Social para levantamiento de FIBE"),
  forzarCreacion: z
    .boolean()
    .default(false)
    .describe("Si es true, permite continuar y persistir el incidente aun existiendo posibles duplicados cercanos"),
});

export type CrearIncidenteManualInput = z.infer<typeof CrearIncidenteManualInputSchema>;

export function crearAvisoIncidenteInputSchemaConCatalogo(tiposActivos: readonly string[] = []) {
  return CrearAvisoIncidenteInputSchema.extend({
    tipoAfectacion: crearTipoAfectacionDinamicoSchema(tiposActivos),
  });
}

export function crearIncidenteManualInputSchemaConCatalogo(tiposActivos: readonly string[] = []) {
  return CrearIncidenteManualInputSchema.extend({
    tipoAfectacion: crearTipoAfectacionDinamicoSchema(tiposActivos),
  });
}

export function verificarDuplicadoInputSchemaConCatalogo(tiposActivos: readonly string[] = []) {
  return VerificarDuplicadoInputSchema.extend({
    tipoAfectacion: crearTipoAfectacionDinamicoSchema(tiposActivos),
  });
}

export const VerificarDuplicadoInputSchema = z.object({
  tipoAfectacion: TipoAfectacionEnum.describe("Tipo de afectación a comparar"),
  direccion: z
    .string()
    .trim()
    .min(5, "La dirección debe tener al menos 5 caracteres para verificar duplicados"),
  informanteRut: z
    .string()
    .trim()
    .transform((val) => (val ? normalizarRutSiValido(val) : undefined))
    .optional()
    .describe("RUT del informante para detección adicional de duplicados por RUT"),
  latitud: z
    .number()
    .min(-90, "La latitud debe estar entre -90 y 90")
    .max(90, "La latitud debe estar entre -90 y 90")
    .optional(),
  longitud: z
    .number()
    .min(-180, "La longitud debe estar entre -180 y 180")
    .max(180, "La longitud debe estar entre -180 y 180")
    .optional(),
  radioMetros: z.number().positive().default(300).describe("Radio de búsqueda en metros"),
  horasVentana: z.number().positive().default(24).describe("Ventana de tiempo retrospectiva en horas"),
});

export type VerificarDuplicadoInput = z.infer<typeof VerificarDuplicadoInputSchema>;

export const CoincidenciaDuplicadoSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string(),
  tipoAfectacion: z.string(),
  direccion: z.string(),
  estado: z.string(),
  distanciaMetros: z.number(),
  criterioCoincidencia: z.enum(["ESPACIAL", "RUT", "DIRECCION"]).optional(),
  creadoEn: z.string(),
  origen: z.enum(["aviso", "incidente"]),
});

export type CoincidenciaDuplicado = z.infer<typeof CoincidenciaDuplicadoSchema>;

export const VerificarDuplicadoResponseSchema = z.object({
  hayDuplicados: z.boolean(),
  coincidencias: z.array(CoincidenciaDuplicadoSchema),
});

export type VerificarDuplicadoResponse = z.infer<typeof VerificarDuplicadoResponseSchema>;

export const IncidenteResponseSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string(),
  codigoSeguimiento: z.string().optional(),
  tipoAfectacion: z.string(),
  descripcion: z.string(),
  direccion: z.string(),
  referenciaUbicacion: z.string().nullable().optional(),
  latitud: z.number(),
  longitud: z.number(),
  estado: EstadoIncidenteEnum,
  prioridad: PrioridadIncidenteEnum,
  prioridadBase: PrioridadIncidenteEnum.nullable().optional(),
  puntajePrioridadBase: z.number().int().nullable().optional(),
  datosGrupoFamiliar: DatosGrupoFamiliarSchema.nullable().optional(),
  requiereAsistenciaSocial: z.boolean(),
  avisoOrigenId: z.string().uuid().nullable().optional(),
  creadoPorId: z.string().uuid().nullable().optional(),
  creadoEn: z.string(),
});

export type IncidenteResponse = z.infer<typeof IncidenteResponseSchema>;

export const CrearIncidenteManualResponseSchema = z.object({
  mensaje: z.string(),
  incidente: IncidenteResponseSchema,
  aviso: AvisoIncidenteResponseSchema,
});

export type CrearIncidenteManualResponse = z.infer<typeof CrearIncidenteManualResponseSchema>;
