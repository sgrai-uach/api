import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  FechaIsoCortaSchema,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";
import {
  CLASIFICACIONES_AFECTACION_PERSONA_SENAPRED,
  type ClasificacionAfectacionPersonaSenapred,
} from "@/modules/shared/familia-afectada.schema";

extendZodWithOpenApi(z);

export const FORMATOS_SENAPRED_PERMITIDOS = ["pdf", "csv"] as const;

export const FormatoSenapredSchema = z
  .preprocess(
    (val) => {
      if (val === undefined || val === null || val === "") {
        return "pdf";
      }
      return typeof val === "string" ? val.trim().toLowerCase() : val;
    },
    z.enum(FORMATOS_SENAPRED_PERMITIDOS, {
      message: "El formato de exportación debe ser 'pdf' o 'csv'.",
    })
  )
  .openapi("FormatoSenapred", {
    type: "string",
    enum: [...FORMATOS_SENAPRED_PERMITIDOS],
    description: "Formato de archivo descargable del Informe ALFA (por defecto 'pdf')",
    example: "pdf",
  });

export type FormatoSenapred = z.infer<typeof FormatoSenapredSchema>;

export const TIPOS_EVENTO_SENAPRED = [
  "ACCIDENTE_MINERO",
  "ACCIDENTE_MEDIO_DE_TRANSPORTE",
  "ACCIDENTE_CON_MATERIALES_PELIGROSOS",
  "ACCIDENTE_RECREACIONAL",
  "ACCIDENTE_DE_INFRAESTRUCTURA_POR_COLAPSO",
  "ACTIVIDAD_VOLCANICA",
  "BIOLOGICO",
  "DEFICIT_HIDRICO",
  "INCENDIO_ESTRUCTURAL",
  "INCENDIO_FORESTAL",
  "INACCESIBILIDAD_AL_AGUA_POTABLE",
  "INTERRUPCION_DE_SERVICIO_DE_AGUA_POTABLE",
  "INTERRUPCION_DE_SERVICIO_BASICO",
  "INTERRUPCION_DE_CONECTIVIDAD",
  "METEOROLOGICO",
  "REMOCION_EN_MASA",
  "SISMO",
  "TSUNAMI",
  "VACIAMIENTO_DE_LAGO",
  "OTRO",
] as const;

export const TipoEventoSenapredSchema = z
  .enum(TIPOS_EVENTO_SENAPRED)
  .openapi("TipoEventoSenapred", {
    description: "Clasificación oficial del evento en la Sección 3 del Informe ALFA SENAPRED",
    example: "METEOROLOGICO",
  });

export type TipoEventoSenapred = z.infer<typeof TipoEventoSenapredSchema>;

export const CATEGORIAS_AFECTACION_PERSONAS_SENAPRED =
  CLASIFICACIONES_AFECTACION_PERSONA_SENAPRED;

export type CategoriaAfectacionPersonasSenapred = ClasificacionAfectacionPersonaSenapred;

const enteroNoNegativoSchema = z.coerce
  .number({ message: "Debe ser un número válido." })
  .int("Debe ser un número entero.")
  .min(0, "El valor no puede ser negativo.")
  .max(999999, "El valor excede el máximo permitido.");

export const FilaAfectacionPersonasInputSchema = z
  .object({
    adultasH: enteroNoNegativoSchema.default(0),
    adultasM: enteroNoNegativoSchema.default(0),
    nnaH: enteroNoNegativoSchema.default(0),
    nnaM: enteroNoNegativoSchema.default(0),
  })
  .openapi("FilaAfectacionPersonasInput");

export type FilaAfectacionPersonasInput = z.infer<
  typeof FilaAfectacionPersonasInputSchema
>;

export const FilaAfectacionPersonasSchema = FilaAfectacionPersonasInputSchema.extend({
  total: enteroNoNegativoSchema.default(0),
}).openapi("FilaAfectacionPersonas");

export type FilaAfectacionPersonas = z.infer<typeof FilaAfectacionPersonasSchema>;

export const MatrizAfectacionPersonasInputSchema = z
  .object({
    AFECTADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    AISLADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    ALBERGADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    DAMNIFICADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    DAMNIFICADAS_LABORALES: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    DESAPARECIDAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    EVACUADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    EXTRAVIADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    FALLECIDAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
    LESIONADAS: FilaAfectacionPersonasInputSchema.default({
      adultasH: 0,
      adultasM: 0,
      nnaH: 0,
      nnaM: 0,
    }),
  })
  .openapi("MatrizAfectacionPersonasInput");

export type MatrizAfectacionPersonasInput = z.infer<
  typeof MatrizAfectacionPersonasInputSchema
>;

export const MatrizAfectacionPersonasSchema = z
  .object({
    AFECTADAS: FilaAfectacionPersonasSchema,
    AISLADAS: FilaAfectacionPersonasSchema,
    ALBERGADAS: FilaAfectacionPersonasSchema,
    DAMNIFICADAS: FilaAfectacionPersonasSchema,
    DAMNIFICADAS_LABORALES: FilaAfectacionPersonasSchema,
    DESAPARECIDAS: FilaAfectacionPersonasSchema,
    EVACUADAS: FilaAfectacionPersonasSchema,
    EXTRAVIADAS: FilaAfectacionPersonasSchema,
    FALLECIDAS: FilaAfectacionPersonasSchema,
    LESIONADAS: FilaAfectacionPersonasSchema,
  })
  .openapi("MatrizAfectacionPersonas");

export type MatrizAfectacionPersonas = z.infer<typeof MatrizAfectacionPersonasSchema>;

export const DanoViviendasSenapredSchema = z
  .object({
    danoMenor: enteroNoNegativoSchema.default(0),
    danoMayor: enteroNoNegativoSchema.default(0),
    destruida: enteroNoNegativoSchema.default(0),
  })
  .openapi("DanoViviendasSenapred");

export type DanoViviendasSenapred = z.infer<typeof DanoViviendasSenapredSchema>;

const optionalUuidQuery = (campoNombre: string) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z
      .string()
      .uuid(`El identificador de ${campoNombre} debe ser un UUID válido`)
      .optional()
  );

const optionalFechaIsoCortaQuery = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  FechaIsoCortaSchema.optional()
);

function validarCorteFechasOpcional(
  datos: { fechaDesde?: string; fechaHasta?: string },
  ctx: z.RefinementCtx
) {
  if (datos.fechaDesde && datos.fechaHasta) {
    validarRangoFechasSupervisor(
      { fechaDesde: datos.fechaDesde, fechaHasta: datos.fechaHasta },
      ctx
    );
  }
}

export const BorradorInformeAlfaQuerySchema = z
  .object({
    eventoAtpId: z
      .string({ message: "eventoAtpId es obligatorio para generar el Informe ALFA." })
      .trim()
      .uuid("El identificador de Evento ATP debe ser un UUID válido")
      .openapi({
        description: "UUID del Evento ATP al cual se vincula el Informe ALFA (obligatorio)",
        example: "50000000-0000-4000-8000-000000000001",
      }),
    fechaDesde: optionalFechaIsoCortaQuery.openapi({
      description:
        "Fecha de inicio opcional de corte parcial en zona America/Santiago (YYYY-MM-DD)",
      example: "2026-07-07",
    }),
    fechaHasta: optionalFechaIsoCortaQuery.openapi({
      description:
        "Fecha de término opcional de corte parcial en zona America/Santiago (YYYY-MM-DD)",
      example: "2026-07-09",
    }),
    delegacionId: optionalUuidQuery("delegación").openapi({
      description: "UUID opcional de delegación municipal",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  })
  .superRefine(validarCorteFechasOpcional)
  .openapi("BorradorInformeAlfaQuery");

export type BorradorInformeAlfaQuery = z.infer<typeof BorradorInformeAlfaQuerySchema>;

export const ExportarSenapredAlfa37gQuerySchema = BorradorInformeAlfaQuerySchema.extend({
  formato: FormatoSenapredSchema.optional().default("pdf"),
}).openapi("ExportarSenapredAlfa37gQuery");

export type ExportarSenapredAlfa37gQuery = z.infer<
  typeof ExportarSenapredAlfa37gQuerySchema
>;

export const ReferenciaSgraiBorradorSchema = z
  .object({
    totalIncidentes: z.number().int().min(0),
    casosAsistenciaSocial: z.number().int().min(0),
    casosFibeRegistrados: z.number().int().min(0),
    casosFibePendientes: z.number().int().min(0),
    personasTotalSgrai: z.number().int().min(0),
    personasDesagregadasAuto: z.number().int().min(0),
    personasSinDesgloseSexoEdad: z.number().int().min(0),
    ninosTotalSgrai: z.number().int().min(0),
    personasEnViviendaDanoMenor: z.number().int().min(0),
    personasEnViviendaDanoMayorODestruida: z.number().int().min(0),
    cuadrillasMovilizadas: z.number().int().min(0),
    patrullasMovilizadas: z.number().int().min(0),
    asistentesSocialesMovilizados: z.number().int().min(0),
    operativosPrevencion: z.number().int().min(0),
    operativosRecuperacion: z.number().int().min(0),
  })
  .openapi("ReferenciaSgraiBorrador");

export type ReferenciaSgraiBorrador = z.infer<typeof ReferenciaSgraiBorradorSchema>;

export const BorradorInformeAlfaDataSchema = z
  .object({
    eventoAtp: z.object({
      id: z.string().uuid(),
      codigo: z.string(),
      nombre: z.string(),
      descripcion: z.string(),
      tipoAmenaza: z.string(),
      nivelAlerta: z.string(),
      estado: z.string(),
      fechaInicio: z.string(),
      fechaTermino: z.string(),
    }),
    filtros: z.object({
      delegacionId: z.string().uuid().nullable(),
      delegacionNombre: z.string(),
      fechaDesde: z.string().nullable(),
      fechaHasta: z.string().nullable(),
    }),
    numeroInformeSugerido: z.string(),
    correlativoSugerido: z.number().int().min(1),
    anioInforme: z.number().int().min(2020),
    identificacion: z.object({
      region: z.string(),
      provincia: z.string(),
      comuna: z.string(),
      fuente: z.string(),
      contacto: z.string(),
    }),
    ocurrencia: z.object({
      fecha: z.string(),
      hora: z.string(),
    }),
    tipoEvento: TipoEventoSenapredSchema,
    tipoEventoOtro: z.string().nullable(),
    afectacionPersonas: MatrizAfectacionPersonasSchema,
    danoViviendas: DanoViviendasSenapredSchema,
    decisiones: z.string(),
    recursosInvolucrados: z.string(),
    evaluacionNecesidades: z.string(),
    observaciones: z.string(),
    responsable: z.object({
      identificacion: z.string(),
      fecha: z.string(),
      hora: z.string(),
    }),
    referenciaSgrai: ReferenciaSgraiBorradorSchema,
  })
  .openapi("BorradorInformeAlfaData");

export type BorradorInformeAlfaData = z.infer<typeof BorradorInformeAlfaDataSchema>;

export const BorradorInformeAlfaResponseSchema = z
  .object({
    message: z.string(),
    data: BorradorInformeAlfaDataSchema,
  })
  .openapi("BorradorInformeAlfaResponse");

export type BorradorInformeAlfaResponse = z.infer<
  typeof BorradorInformeAlfaResponseSchema
>;

export const EmitirInformeAlfaBodySchema = z
  .object({
    eventoAtpId: z
      .string({ message: "eventoAtpId es obligatorio." })
      .trim()
      .uuid("El identificador de Evento ATP debe ser un UUID válido"),
    formato: FormatoSenapredSchema.optional().default("pdf"),
    fechaDesde: optionalFechaIsoCortaQuery,
    fechaHasta: optionalFechaIsoCortaQuery,
    delegacionId: optionalUuidQuery("delegación"),
    numeroInforme: z
      .string()
      .trim()
      .min(1, "El número de informe (N°) es obligatorio.")
      .max(30, "El número de informe no puede superar 30 caracteres.")
      .openapi({ example: "36 A/2026" }),
    contacto: z
      .string()
      .trim()
      .max(160, "El contacto no puede superar 160 caracteres.")
      .default(""),
    fechaOcurrencia: z
      .string()
      .trim()
      .min(1, "La fecha de ocurrencia del evento es obligatoria.")
      .max(30)
      .openapi({ example: "7/7/2026" }),
    horaOcurrencia: z
      .string()
      .trim()
      .min(1, "La hora de ocurrencia del evento es obligatoria.")
      .max(20)
      .openapi({ example: "5:00 AM" }),
    tipoEvento: TipoEventoSenapredSchema,
    tipoEventoOtro: z
      .string()
      .trim()
      .max(120, "La especificación de otro tipo de evento no puede superar 120 caracteres.")
      .nullable()
      .optional(),
    afectacionPersonas: MatrizAfectacionPersonasInputSchema,
    danoViviendas: DanoViviendasSenapredSchema,
    decisiones: z.string().trim().max(1000).default(""),
    recursosInvolucrados: z.string().trim().max(1000).default(""),
    evaluacionNecesidades: z.string().trim().max(1000).default(""),
    observaciones: z.string().trim().max(1000).default(""),
    responsableNombre: z
      .string()
      .trim()
      .min(1, "La identificación del responsable del informe es obligatoria.")
      .max(150),
  })
  .superRefine((datos, ctx) => {
    validarCorteFechasOpcional(datos, ctx);
    if (datos.tipoEvento === "OTRO" && (!datos.tipoEventoOtro || !datos.tipoEventoOtro.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tipoEventoOtro"],
        message: "Debe especificar el tipo de evento cuando selecciona 'OTRO'.",
      });
    }
  })
  .openapi("EmitirInformeAlfaBody");

export type EmitirInformeAlfaBody = z.infer<typeof EmitirInformeAlfaBodySchema>;

export interface ResumenMetricasAuditoriaAlfa37g {
  numeroInforme: string;
  totalPersonasAfectadas: number;
  totalNnaAfectados: number;
  viviendasDanoMenor: number;
  viviendasDanoMayor: number;
  viviendasDestruidas: number;
  totalViviendasAfectadas: number;
  tipoEvento: TipoEventoSenapred;
}

export interface InformeAlfaOficialConsolidado {
  auditoriaId: string;
  formato: FormatoSenapred;
  nombreArchivo: string;
  emitidoEnIso: string;
  emitidoEnTextoChile: string;
  numeroInforme: string;
  anioInforme: number;
  correlativoAnual: number | null;
  eventoAtp: {
    id: string;
    codigo: string;
    nombre: string;
    tipoAmenaza: string;
    nivelAlerta: string;
  };
  identificacion: {
    region: string;
    provincia: string;
    comuna: string;
    fuente: string;
    contacto: string;
  };
  ocurrencia: {
    fecha: string;
    hora: string;
  };
  tipoEvento: TipoEventoSenapred;
  tipoEventoOtro: string | null;
  afectacionPersonas: MatrizAfectacionPersonas;
  danoViviendas: DanoViviendasSenapred;
  decisiones: string;
  recursosInvolucrados: string;
  evaluacionNecesidades: string;
  observaciones: string;
  responsable: {
    identificacion: string;
    fecha: string;
    hora: string;
  };
  filtros: {
    fechaDesde: string | null;
    fechaHasta: string | null;
    delegacionId: string | null;
    delegacionNombre: string;
  };
  resumenMetricas: ResumenMetricasAuditoriaAlfa37g;
}
