import { emitirNotificacionOperativa } from "@/lib/socket";
import { NotFoundError } from "@/modules/seguridad/errors";
import {
  listarNotificacionesUsuarioRepo,
  marcarNotificacionLeidaRepo,
  marcarTodasNotificacionesLeidasRepo,
} from "./notificacion-operativa.repository";
import type {
  ListarNotificacionesResponse,
  NotificacionOperativaItem,
} from "./notificacion-operativa.schema";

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
