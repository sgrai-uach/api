import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const ZONA_HORARIA_CHILE = "America/Santiago" as const;

export const HITO_MISION_CODIGOS = {
  PLANIFICACION: "PLANIFICACION",
  MISION_PLANIFICADA: "MISION_PLANIFICADA",
  DESPACHADA: "DESPACHADA",
  PATRULLA_EN_TRANSITO: "PATRULLA_EN_TRANSITO",
  CUADRILLA_DESPACHADA: "CUADRILLA_DESPACHADA",
  MISION_ACEPTADA: "MISION_ACEPTADA",
  LLEGADA_TERRENO: "LLEGADA_TERRENO",
  REPORTE_PARCIAL: "REPORTE_PARCIAL",
  REPORTE_EMITIDO: "REPORTE_EMITIDO",
  APOYO_SOLICITADO: "APOYO_SOLICITADO",
  REPORTE_TERRENO_REGISTRADO: "REPORTE_TERRENO_REGISTRADO",
  TIPOLOGIA_RECLASIFICADA: "TIPOLOGIA_RECLASIFICADA",
  TIPOLOGIA_CONFIRMADA: "TIPOLOGIA_CONFIRMADA",
  PRIORIDAD_ASIGNADA: "PRIORIDAD_ASIGNADA",
  PRIORIDAD_RECTIFICADA: "PRIORIDAD_RECTIFICADA",
  EVALUACION_COMPLETADA: "EVALUACION_COMPLETADA",
  EVALUACION_FINALIZADA: "EVALUACION_FINALIZADA",
  VERIFICACION_COMPLETADA: "VERIFICACION_COMPLETADA",
  VERIFICACION_FINALIZADA: "VERIFICACION_FINALIZADA",
  RECHAZADA: "RECHAZADA",
  REASIGNACION_PATRULLA: "REASIGNACION_PATRULLA",
  MISION_COMPLETADA: "MISION_COMPLETADA",
  MISION_CERRADA: "MISION_CERRADA",
  DERIVACION_ASISTENCIA_SOCIAL: "DERIVACION_ASISTENCIA_SOCIAL",
  REPORTE_CIERRE_RECUPERACION: "REPORTE_CIERRE_RECUPERACION",
  OPERATIVO_CONCLUIDO: "OPERATIVO_CONCLUIDO",
  CREACION: "CREACION",
  DESPLIEGUE_INICIO: "DESPLIEGUE_INICIO",
  CIERRE_MISION: "CIERRE_MISION",
} as const;

export const ETIQUETAS_HITO_MISION: Record<string, string> = {
  PLANIFICACION: "Misión Planificada",
  MISION_PLANIFICADA: "Misión Planificada",
  DESPACHADA: "Despacho",
  PATRULLA_EN_TRANSITO: "Patrulla en Tránsito",
  CUADRILLA_DESPACHADA: "Despacho de Cuadrilla",
  MISION_ACEPTADA: "Misión Aceptada",
  LLEGADA_TERRENO: "Llegada a Terreno",
  REPORTE_PARCIAL: "Reporte Parcial",
  REPORTE_EMITIDO: "Reporte Emitido",
  APOYO_SOLICITADO: "Apoyo Adicional Solicitado",
  REPORTE_TERRENO_REGISTRADO: "Reporte de Terreno Registrado",
  TIPOLOGIA_RECLASIFICADA: "Tipología Reclasificada",
  TIPOLOGIA_CONFIRMADA: "Tipología Confirmada",
  PRIORIDAD_ASIGNADA: "Prioridad Asignada",
  PRIORIDAD_RECTIFICADA: "Prioridad Rectificada",
  EVALUACION_COMPLETADA: "Evaluación Completada",
  EVALUACION_FINALIZADA: "Evaluación Finalizada",
  VERIFICACION_COMPLETADA: "Cierre de Verificación",
  VERIFICACION_FINALIZADA: "Verificación Finalizada",
  RECHAZADA: "Misión Rechazada",
  REASIGNACION_PATRULLA: "Reasignación de Patrulla",
  MISION_COMPLETADA: "Misión Completada",
  MISION_CERRADA: "Cierre de Misión",
  DERIVACION_ASISTENCIA_SOCIAL: "Derivación a Asistencia Social",
  REPORTE_CIERRE_RECUPERACION: "Reporte de Cierre de Recuperación",
  OPERATIVO_CONCLUIDO: "Operativo Concluido",
  CREACION: "Misión Planificada",
  DESPLIEGUE_INICIO: "Despliegue en Terreno",
  CIERRE_MISION: "Cierre de Misión",
  ACTUALIZACION_ESTADO: "Actualización de Estado",
  PATRULLA_DESPACHADA: "Patrulla Verificadora Despachada",
  MISION_DESPACHADA: "Misión Despachada",
  APOYO_LOGISTICO_SOLICITADO: "Apoyo Logístico Solicitado",
  SOLICITUD_DE_APOYO: "Solicitud de Apoyo",
};

const PREPOSICIONES_CONECTORES = new Set(["a", "al", "con", "de", "del", "en", "para", "por", "y"]);

/**
 * Convierte un código canónico en `UPPER_SNAKE_CASE` a una etiqueta legible en español.
 */
export function obtenerEtiquetaHito(codigo: string): string {
  const normalizado = codigo.trim().toUpperCase();
  if (ETIQUETAS_HITO_MISION[normalizado]) {
    return ETIQUETAS_HITO_MISION[normalizado];
  }

  return normalizado
    .split("_")
    .filter(Boolean)
    .map((palabra, idx) => {
      const minuscula = palabra.toLowerCase();
      if (idx > 0 && PREPOSICIONES_CONECTORES.has(minuscula)) {
        return minuscula;
      }
      return minuscula.charAt(0).toUpperCase() + minuscula.slice(1);
    })
    .join(" ");
}

export const RegistradoPorHitoSchema = z
  .object({
    id: z.string().uuid().openapi({ description: "UUID del funcionario responsable" }),
    nombre: z.string().openapi({ description: "Nombre completo del funcionario", example: "María González" }),
    email: z.string().email().nullable().openapi({ description: "Correo institucional", example: "maria.gonzalez@valdivia.cl" }),
    rolNombre: z.string().nullable().openapi({ description: "Nombre del rol institucional", example: "Encargado" }),
  })
  .openapi("RegistradoPorHito");

export type RegistradoPorHito = z.infer<typeof RegistradoPorHitoSchema>;

export const MisionHitoTimelineItemSchema = z
  .object({
    id: z.string().uuid().openapi({ description: "Identificador único UUID del hito en mision_hito" }),
    misionId: z.string().uuid().openapi({ description: "UUID de la misión asociada" }),
    hito: z.string().min(1).max(50).openapi({
      description: "Código canónico en UPPER_SNAKE_CASE del hito operativo",
      example: "MISION_ACEPTADA",
    }),
    etiqueta: z.string().openapi({
      description: "Nombre legible en español del tipo de hito para renderizado en timeline",
      example: "Misión Aceptada",
    }),
    descripcion: z.string().openapi({
      description: "Detalle descriptivo del hito registrado en bitácora",
      example: "Misión Aceptada por Patrulla",
    }),
    registradoPorId: z.string().uuid().nullable().openapi({
      description: "UUID del funcionario que generó el hito (null si es automático de sistema o usuario eliminado)",
    }),
    registradoPor: RegistradoPorHitoSchema.nullable().openapi({
      description: "Datos resueltos del funcionario responsable cuando está disponible",
    }),
    latitud: z.number().min(-90).max(90).nullable().openapi({
      description: "Latitud WGS84 reportada al momento del hito (null si no aplica)",
      example: -39.819588,
    }),
    longitud: z.number().min(-180).max(180).nullable().openapi({
      description: "Longitud WGS84 reportada al momento del hito (null si no aplica)",
      example: -73.245209,
    }),
    tieneCoordenadas: z.boolean().openapi({
      description: "Indica si el hito cuenta con paridad válida de latitud y longitud para enlazar al mapa",
      example: true,
    }),
    metadatos: z.record(z.string(), z.unknown()).nullable().openapi({
      description: "Metadatos JSON estructurados asociados al hito (si existen)",
    }),
    creadoEn: z.string().openapi({
      description: "Marca temporal canónica ISO 8601 UTC de creación del hito",
      example: "2026-11-30T23:45:00.000Z",
    }),
    fechaLocal: z.string().openapi({
      description: "Fecha formateada en hora local chilena (DD-MM-YYYY)",
      example: "30-11-2026",
    }),
    horaLocal: z.string().openapi({
      description: "Hora exacta formateada en hora local chilena 24h (HH:mm:ss)",
      example: "20:45:00",
    }),
    fechaHoraChile: z.string().openapi({
      description: "Fecha y hora exacta en hora local chilena (DD-MM-YYYY HH:mm:ss)",
      example: "30-11-2026 20:45:00",
    }),
    zonaHoraria: z.literal(ZONA_HORARIA_CHILE).openapi({
      description: "Identificador IANA de la zona horaria chilena aplicada",
      example: ZONA_HORARIA_CHILE,
    }),
  })
  .openapi("MisionHitoTimelineItem");

export type MisionHitoTimelineItem = z.infer<typeof MisionHitoTimelineItemSchema>;

export const ListarHitosMisionResponseSchema = z
  .object({
    message: z.string().openapi({
      example: "Hitos cronológicos de la misión obtenidos exitosamente.",
    }),
    data: z.array(MisionHitoTimelineItemSchema),
  })
  .openapi("ListarHitosMisionResponse");

export type ListarHitosMisionResponse = z.infer<typeof ListarHitosMisionResponseSchema>;

export const RegistrarHitoMisionInputSchema = z
  .object({
    misionId: z.string().uuid("El identificador de la misión debe ser un UUID válido."),
    hito: z
      .string()
      .trim()
      .min(1, "El código de hito es obligatorio.")
      .max(50, "El código de hito no puede exceder los 50 caracteres."),
    descripcion: z
      .string()
      .trim()
      .min(1, "La descripción del hito es obligatoria.")
      .max(2000, "La descripción del hito no puede exceder los 2000 caracteres."),
    registradoPorId: z.string().uuid().nullable().optional(),
    latitud: z.number().finite().min(-90).max(90).nullable().optional(),
    longitud: z.number().finite().min(-180).max(180).nullable().optional(),
    metadatos: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .refine(
    (data) => {
      const tieneLat = data.latitud !== undefined && data.latitud !== null;
      const tieneLng = data.longitud !== undefined && data.longitud !== null;
      return tieneLat === tieneLng;
    },
    {
      message: "Debe proporcionar tanto latitud como longitud en paridad.",
      path: ["longitud"],
    }
  );

export type RegistrarHitoMisionInput = z.infer<typeof RegistrarHitoMisionInputSchema>;
