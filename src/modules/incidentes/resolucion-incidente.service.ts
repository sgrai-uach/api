import { notificarIncidenteActualizado } from "@/lib/socket";
import { emitirActualizacionSeguimientoCiudadano } from "./aviso-incidente.service";
import {
  resolverIncidenteRepo,
  type ResolverIncidenteRepoResult,
} from "./resolucion-incidente.repository";
import type { ResolverIncidenteResponse } from "./resolucion-incidente.schema";

export type ResolverIncidenteRepoFn = (
  incidenteId: string
) => Promise<ResolverIncidenteRepoResult>;

/**
 * HU-86 - Servicio de dominio para declarar formalmente un incidente como RESUELTO.
 *
 * 1. Ejecuta la validación y persistencia atómica en el repositorio.
 * 2. Emite `incidente:actualizado` hacia las salas operativas del Centro de Mando.
 *    El fallo de Socket.io/Redis es no bloqueante para la transacción ya confirmada.
 */
export class ResolucionIncidenteService {
  constructor(private repo: ResolverIncidenteRepoFn = resolverIncidenteRepo) {}

  async resolver(incidenteId: string): Promise<ResolverIncidenteResponse> {
    const resultado = await this.repo(incidenteId);

    try {
      notificarIncidenteActualizado(
        {
          id: resultado.id,
          codigo: resultado.codigo,
          nuevoEstado: "RESUELTO",
          prioridad: resultado.prioridad,
          fechaCierre: resultado.fechaCierre,
          actualizadoEn: resultado.actualizadoEn,
        },
        resultado.salasUnidad
      );

      emitirActualizacionSeguimientoCiudadano({
        codigoSeguimiento: resultado.codigoSeguimiento,
        estado: "RESUELTO",
        actualizadoEn: resultado.actualizadoEn,
      });
    } catch (socketError) {
      console.error(
        "Error no bloqueante al emitir notificación WebSocket incidente:actualizado:",
        socketError
      );
    }

    return {
      message: "Incidente declarado RESUELTO exitosamente.",
      data: {
        id: resultado.id,
        codigo: resultado.codigo,
        estado: "RESUELTO",
        fechaCierre: resultado.fechaCierre,
        actualizadoEn: resultado.actualizadoEn,
      },
    };
  }
}

export const resolucionIncidenteService = new ResolucionIncidenteService();
