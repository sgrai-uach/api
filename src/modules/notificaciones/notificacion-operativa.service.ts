import { emitirNotificacionOperativa } from "@/lib/socket";
import { NotFoundError } from "@/modules/seguridad/errors";
import {
  crearNotificacionUsuarioRepo,
  listarNotificacionesUsuarioRepo,
  marcarNotificacionLeidaRepo,
  marcarTodasNotificacionesLeidasRepo,
} from "./notificacion-operativa.repository";
import type {
  CrearNotificacionUsuarioInput,
  ListarNotificacionesResponse,
  NotificacionOperativaItem,
  SeveridadNotificacion,
} from "./notificacion-operativa.schema";

const TIPO_POR_SEVERIDAD: Record<SeveridadNotificacion, string> = {
  success: "TOAST_SUCCESS",
  error: "TOAST_ERROR",
  warning: "TOAST_WARNING",
  info: "TOAST_INFO",
};

export function despacharNotificacionesSocket(
  notificaciones: NotificacionOperativaItem[]
): void {
  for (const notif of notificaciones) {
    try {
      emitirNotificacionOperativa(notif.usuarioDestinoId, notif);
    } catch (err) {
      console.warn("[NotificacionOperativa] Error emitiendo por Socket.IO:", err);
    }
  }
}

export async function crearNotificacionUsuarioService(
  usuarioId: string,
  input: CrearNotificacionUsuarioInput
): Promise<{ data: NotificacionOperativaItem; duplicada: boolean }> {
  const tipo = input.tipo ?? TIPO_POR_SEVERIDAD[input.severidad];
  const origenRaw = input.metadatos?.origen;
  const origen =
    typeof origenRaw === "string" && origenRaw.trim() ? origenRaw.trim() : "TOAST_WEB";

  const metadatosNormalizados: Record<string, unknown> = {
    ...(input.metadatos ?? {}),
    origen,
    severidad: input.severidad,
    ...(input.dedupKey ? { dedupKey: input.dedupKey } : {}),
  };

  const { notificacion, duplicada } = await crearNotificacionUsuarioRepo(usuarioId, {
    tipo,
    titulo: input.titulo,
    mensaje: input.mensaje,
    entidadTipo: input.entidadTipo ?? null,
    entidadId: input.entidadId ?? null,
    dedupKey: input.dedupKey,
    metadatos: metadatosNormalizados,
  });

  if (!duplicada) {
    despacharNotificacionesSocket([notificacion]);
  }

  return { data: notificacion, duplicada };
}

export async function listarNotificacionesUsuarioService(
  usuarioId: string,
  opciones: { soloNoLeidas?: boolean; limit: number }
): Promise<ListarNotificacionesResponse> {
  return listarNotificacionesUsuarioRepo(usuarioId, opciones);
}

export async function marcarNotificacionLeidaService(
  notificacionId: string,
  usuarioId: string
): Promise<NotificacionOperativaItem> {
  const actualizada = await marcarNotificacionLeidaRepo(notificacionId, usuarioId);
  if (!actualizada) {
    throw new NotFoundError("Notificación no encontrada o no pertenece al usuario.");
  }
  return actualizada;
}

export async function marcarTodasNotificacionesLeidasService(
  usuarioId: string
): Promise<{ actualizadas: number }> {
  const actualizadas = await marcarTodasNotificacionesLeidasRepo(usuarioId);
  return { actualizadas };
}
