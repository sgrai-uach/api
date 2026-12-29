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
]);

export type TipoNotificacionOperativa = z.infer<typeof TipoNotificacionOperativaSchema>;

export const ListarNotificacionesQuerySchema = z.object({
  soloNoLeidas: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const NotificacionOperativaItemSchema = z.object({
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
});

export type NotificacionOperativaItem = z.infer<typeof NotificacionOperativaItemSchema>;

export const ListarNotificacionesResponseSchema = z.object({
  data: z.array(NotificacionOperativaItemSchema),
  totalNoLeidas: z.number().int().nonnegative(),
});

export type ListarNotificacionesResponse = z.infer<typeof ListarNotificacionesResponseSchema>;
