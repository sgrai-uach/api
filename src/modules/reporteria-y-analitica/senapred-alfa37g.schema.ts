import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  FechaIsoCortaSchema,
  FiltrosSupervisorBaseFields,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";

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
    description: "Formato de archivo descargable del Informe Alfa 37G (por defecto 'pdf')",
    example: "pdf",
  });

export type FormatoSenapred = z.infer<typeof FormatoSenapredSchema>;

const optionalUuidQuery = (campoNombre: string) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z
      .string()
      .uuid(`El identificador de ${campoNombre} debe ser un UUID válido`)
      .optional()
  );

export const ExportarSenapredAlfa37gQuerySchema = z
  .object({
    fechaDesde: FechaIsoCortaSchema.refine((v) => v.trim().length > 0, {
      message: "fechaDesde es obligatorio en formato YYYY-MM-DD",
    }).openapi({
      description:
        "Fecha de inicio inclusiva del período a reportar en zona America/Santiago (YYYY-MM-DD). Obligatoria.",
      example: "2026-10-01",
    }),
    fechaHasta: FechaIsoCortaSchema.refine((v) => v.trim().length > 0, {
      message: "fechaHasta es obligatorio en formato YYYY-MM-DD",
    }).openapi({
      description:
        "Fecha de término inclusiva del período a reportar en zona America/Santiago (YYYY-MM-DD). Máximo 366 días respecto a fechaDesde. Obligatoria.",
      example: "2026-10-31",
    }),
    delegacionId: optionalUuidQuery("delegación").openapi({
      description: FiltrosSupervisorBaseFields.delegacionId.description ?? "UUID opcional de delegación municipal",
      example: "30000000-0000-4000-8000-000000000001",
    }),
    eventoAtpId: optionalUuidQuery("Evento ATP").openapi({
      description: FiltrosSupervisorBaseFields.eventoAtpId.description ?? "UUID opcional de Evento ATP asociado",
      example: "50000000-0000-4000-8000-000000000001",
    }),
    formato: FormatoSenapredSchema.optional().default("pdf"),
  })
  .superRefine(validarRangoFechasSupervisor)
  .openapi("ExportarSenapredAlfa37gQuery");

export type ExportarSenapredAlfa37gQuery = z.infer<typeof ExportarSenapredAlfa37gQuerySchema>;

export interface MetadatosEmisionAlfa37g {
  tipoReporte: "SENAPRED_ALFA_37G";
  formato: FormatoSenapred;
  auditoriaId: string;
  emitidoEnIso: string;
  emitidoEnTextoChile: string;
  nombreArchivo: string;
  solicitante: {
    id: string;
    nombre: string;
    rol: string;
    rut?: string | null;
    email?: string | null;
    delegacionNombre?: string | null;
  };
  jurisdiccion: {
    region: string;
    provincia: string;
    comuna: string;
    organismo: string;
  };
  filtros: {
    fechaDesde: string;
    fechaHasta: string;
    delegacionId: string | null;
    delegacionNombre: string;
    eventoAtpId: string | null;
    eventoAtpCodigo: string | null;
    eventoAtpNombre: string | null;
    eventoAtpTipoAmenaza: string | null;
    eventoAtpNivelAlerta: string | null;
  };
}

export interface ResumenEventosAlfa37g {
  totalIncidentes: number;
  porEstadoIcs: {
    reportado: number;
    verificando: number;
    enAtencion: number;
    resuelto: number;
    noAbordable: number;
  };
  porPrioridad: {
    critica: number;
    alta: number;
    media: number;
    baja: number;
  };
  porTipologia: Array<{
    tipologia: string;
    cantidad: number;
  }>;
  porDelegacion: Array<{
    delegacionId: string | null;
    delegacionNombre: string;
    totalIncidentes: number;
    resueltos: number;
    activos: number;
  }>;
  operativosPrevencion: number;
  operativosRecuperacion: number;
}

export interface CatastroPersonasAlfa37g {
  personasAfectadas: number;
  familiasAfectadas: number;
  ninos: number;
  adultosMayores: number;
  personasDiscapacitadas: number;
  personasElectrodependientes: number;
  mascotasAfectadas: number;
  casosAsistenciaSocialFibe: number;
  incidentesConEvaluacionTerreno: number;
}

export interface EvaluacionHabitacionalDelegacionItem {
  delegacionNombre: string;
  sinDano: number;
  danoMenor: number;
  danoMayor: number;
  destruidaInhabitable: number;
  totalEvaluadas: number;
}

export interface EvaluacionHabitacionalAlfa37g {
  viviendasSinDano: number;
  viviendasDanoMenor: number;
  viviendasDanoMayor: number;
  viviendasDestruidasInhabitables: number;
  totalViviendasEvaluadas: number;
  totalViviendasConDano: number;
  porDelegacion: EvaluacionHabitacionalDelegacionItem[];
}

export interface CuadrillaMovilizadaAlfa37g {
  cuadrillaId: string;
  nombre: string;
  delegacionNombre: string;
  misionesAsignadas: number;
  horasHombre: number;
}

export interface RecursoMovilizadoAlfa37g {
  recursoId: string;
  nombre: string;
  delegacionNombre: string;
  cantidadMovilizada: number;
  cantidadConsumida: number;
  estadoActual: string;
}

export interface DespliegueRecursosAlfa37g {
  totalMisiones: number;
  misionesPorTipo: Array<{
    tipoMision: string;
    cantidad: number;
  }>;
  misionesPorEstado: Array<{
    estado: string;
    cantidad: number;
  }>;
  totalPatrullasMovilizadas: number;
  totalCuadrillasMovilizadas: number;
  totalHorasHombre: number;
  cuadrillas: CuadrillaMovilizadaAlfa37g[];
  recursosMovilizados: RecursoMovilizadoAlfa37g[];
}

export interface ResumenMetricasAuditoriaAlfa37g {
  totalIncidentes: number;
  operativosPrevencion: number;
  operativosRecuperacion: number;
  personasAfectadas: number;
  familiasAfectadas: number;
  viviendasConDano: number;
  viviendasDanoMenor: number;
  viviendasDanoMayor: number;
  viviendasDestruidasInhabitables: number;
  totalMisiones: number;
  totalCuadrillasMovilizadas: number;
  totalPatrullasMovilizadas: number;
  totalHorasHombre: number;
}

export interface InformeAlfa37gConsolidado {
  metadatos: MetadatosEmisionAlfa37g;
  resumenEventos: ResumenEventosAlfa37g;
  catastroPersonas: CatastroPersonasAlfa37g;
  evaluacionHabitacional: EvaluacionHabitacionalAlfa37g;
  despliegueRecursos: DespliegueRecursosAlfa37g;
  resumenMetricas: ResumenMetricasAuditoriaAlfa37g;
}
