import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const TipoNotificacionOperativaSchema = z.enum([
  "INCIDENTE_DERIVADO",
  "SOLICITUD_APOYO_CREADA",
  "SOLICITUD_APOYO_APROBADA",
  "SOLICITUD_APOYO_RECHAZADA",
  "RECURSO_ASIGNADO_TEMPORALMENTE_ORIGEN",
  "RECURSO_RETORNADO_AUTOMATICAMENTE",
  "SOLICITUD_APOYO_CANCELADA",
  "TOAST_SUCCESS",
  "TOAST_ERROR",
  "TOAST_WARNING",
  "TOAST_INFO",
]);

export type TipoNotificacionOperativa = z.infer<typeof TipoNotificacionOperativaSchema>;

export const SeveridadNotificacionSchema = z.enum(["success", "error", "warning", "info"]);
export type SeveridadNotificacion = z.infer<typeof SeveridadNotificacionSchema>;

export const CrearNotificacionUsuarioSchema = z
  .object({
    tipo: z.string().trim().min(1).max(60).optional(),
    severidad: SeveridadNotificacionSchema.default("info"),
    titulo: z.string().trim().min(1, "El título es obligatorio.").max(200),
    mensaje: z.string().trim().min(1, "El mensaje es obligatorio.").max(2000),
    entidadTipo: z.string().trim().min(1).max(50).nullable().optional(),
    entidadId: z.string().uuid("El ID de entidad debe ser un UUID válido.").nullable().optional(),
    dedupKey: z.string().trim().min(1).max(180).optional(),
    metadatos: z
      .record(z.string(), z.unknown())
      .optional()
      .default({})
      .refine(
        (val) => Buffer.byteLength(JSON.stringify(val), "utf8") <= 8192,
        "Los metadatos exceden el tamaño máximo permitido (8 KB)."
      ),
  })
  .openapi("CrearNotificacionUsuarioInput");

export type CrearNotificacionUsuarioInput = z.infer<typeof CrearNotificacionUsuarioSchema>;

export const ListarNotificacionesQuerySchema = z.object({
  soloNoLeidas: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const NotificacionOperativaItemSchema = z
  .object({
    id: z.string().uuid(),
    usuarioDestinoId: z.string().uuid(),
    cuadranteId: z.string().uuid().nullable(),
    tipo: z.string(),
    titulo: z.string(),
    mensaje: z.string(),
    entidadTipo: z.string().nullable(),
    entidadId: z.string().uuid().nullable(),
    metadatos: z.record(z.string(), z.unknown()),
    leida: z.boolean(),
    leidaEn: z.string().nullable(),
    creadoEn: z.string(),
  })
  .openapi("NotificacionOperativaItem");

export type NotificacionOperativaItem = z.infer<typeof NotificacionOperativaItemSchema>;

export const CrearNotificacionUsuarioResponseSchema = z
  .object({
    data: NotificacionOperativaItemSchema,
    duplicada: z.boolean(),
  })
  .openapi("CrearNotificacionUsuarioResponse");

export const ListarNotificacionesResponseSchema = z.object({
  data: z.array(NotificacionOperativaItemSchema),
  totalNoLeidas: z.number().int().nonnegative(),
});

export type ListarNotificacionesResponse = z.infer<typeof ListarNotificacionesResponseSchema>;
