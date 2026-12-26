import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  ACCIONES_AUDITORIA,
  MODULOS_AUDITORIA,
  SEVERIDADES_AUDITORIA,
} from "@/lib/logging/security-logger";
import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "@/lib/shared/pagination.schema";
import {
  FechaIsoCortaSchema,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";

extendZodWithOpenApi(z);

export const ModuloAuditoriaSchema = z.enum(MODULOS_AUDITORIA).openapi({
  description: "Módulo funcional al que pertenece el evento de auditoría",
  example: "ROLES_PERMISOS",
});

export const AccionAuditoriaSchema = z.enum(ACCIONES_AUDITORIA).openapi({
  description: "Tipo de acción registrada en el evento de auditoría",
  example: "CAMBIAR_PERMISOS",
});

export const SeveridadAuditoriaSchema = z.enum(SEVERIDADES_AUDITORIA).openapi({
  description: "Nivel de severidad del evento de auditoría",
  example: "WARN",
});

const AuditoriaFiltrosBaseFields = {
  modulo: ModuloAuditoriaSchema.optional(),
  accion: AccionAuditoriaSchema.optional(),
  severidad: SeveridadAuditoriaSchema.optional(),
  evento: z
    .string()
    .trim()
    .min(1)
    .max(80, "El código de evento no puede superar 80 caracteres")
    .optional()
    .openapi({
      description: "Código exacto de evento (ej. PERMISOS_ROL_ACTUALIZADOS)",
      example: "PERMISOS_ROL_ACTUALIZADOS",
    }),
  usuarioId: z
    .string()
    .uuid("El identificador de usuario debe ser un UUID válido.")
    .optional()
    .openapi({
      description: "UUID del usuario responsable del evento",
    }),
  fechaDesde: FechaIsoCortaSchema.optional().openapi({
    description: "Inicio inclusivo del rango de fechas (YYYY-MM-DD, America/Santiago)",
    example: "2026-12-01",
  }),
  fechaHasta: FechaIsoCortaSchema.optional().openapi({
    description: "Fin inclusivo del rango de fechas (YYYY-MM-DD, America/Santiago)",
    example: "2026-12-31",
  }),
  busqueda: z
    .string()
    .trim()
    .max(120, "La búsqueda no puede superar los 120 caracteres.")
    .optional()
    .openapi({
      description: "Búsqueda libre sobre resumen, evento, entidad, ruta, IP o actor",
      example: "Administrador",
    }),
};

export const OrdenarPorAuditoriaSchema = z.enum([
  "creadoEn",
  "severidad",
  "modulo",
  "evento",
]);

export const ListarAuditoriaQuerySchema = PaginationQuerySchema.extend({
  ...AuditoriaFiltrosBaseFields,
  ordenarPor: OrdenarPorAuditoriaSchema.optional().openapi({
    description: "Campo de ordenamiento del registro de auditoría",
    example: "creadoEn",
  }),
  orden: z.enum(["asc", "desc"]).optional().openapi({
    description: "Dirección de ordenamiento ('asc' | 'desc')",
    example: "desc",
  }),
})
  .superRefine(validarRangoFechasSupervisor)
  .openapi("ListarAuditoriaQuery");

export type ListarAuditoriaQuery = z.infer<typeof ListarAuditoriaQuerySchema>;

export const ExportarAuditoriaQuerySchema = z
  .object(AuditoriaFiltrosBaseFields)
  .superRefine(validarRangoFechasSupervisor)
  .openapi("ExportarAuditoriaQuery");

export type ExportarAuditoriaQuery = z.infer<typeof ExportarAuditoriaQuerySchema>;

export const AuditoriaUsuarioSchema = z
  .object({
    id: z.string().uuid(),
    nombre: z.string(),
    email: z.string(),
    rolNombre: z.string().nullable(),
  })
  .openapi("AuditoriaUsuarioItem");

export const AuditoriaEventoItemSchema = z
  .object({
    id: z.string().uuid(),
    evento: z.string(),
    modulo: z.string(),
    accion: z.string(),
    severidad: z.string(),
    entidadTipo: z.string().nullable(),
    entidadId: z.string().nullable(),
    entidadNombre: z.string().nullable(),
    resumen: z.string().nullable(),
    usuario: AuditoriaUsuarioSchema.nullable(),
    ip: z.string().nullable(),
    userAgent: z.string().nullable(),
    ruta: z.string().nullable(),
    metodo: z.string().nullable(),
    codigoHttp: z.number().int().nullable(),
    detalle: z.record(z.string(), z.unknown()).nullable(),
    creadoEn: z.string(),
  })
  .openapi("AuditoriaEventoItem");

export type AuditoriaEventoItem = z.infer<typeof AuditoriaEventoItemSchema>;

export const AuditoriaResumenSchema = z
  .object({
    totalEventos: z.number().int().nonnegative(),
    eventosCriticosOAltos: z.number().int().nonnegative(),
    eventosAdvertencia: z.number().int().nonnegative(),
    eventosUltimas24h: z.number().int().nonnegative(),
  })
  .openapi("AuditoriaResumen");

export type AuditoriaResumen = z.infer<typeof AuditoriaResumenSchema>;

export const ListarAuditoriaResponseSchema = z
  .object({
    data: z.array(AuditoriaEventoItemSchema),
    meta: PaginationMetaSchema,
    resumen: AuditoriaResumenSchema,
  })
  .openapi("ListarAuditoriaResponse");

export type ListarAuditoriaResponse = z.infer<typeof ListarAuditoriaResponseSchema>;

export const OpcionEtiquetaSchema = z.object({
  valor: z.string(),
  etiqueta: z.string(),
});

export const FiltrosAuditoriaResponseSchema = z
  .object({
    data: z.object({
      modulos: z.array(OpcionEtiquetaSchema),
      acciones: z.array(OpcionEtiquetaSchema),
      severidades: z.array(OpcionEtiquetaSchema),
      eventos: z.array(z.string()),
      usuarios: z.array(AuditoriaUsuarioSchema),
    }),
  })
  .openapi("FiltrosAuditoriaResponse");

export type FiltrosAuditoriaResponse = z.infer<typeof FiltrosAuditoriaResponseSchema>;
