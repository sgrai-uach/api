import { notificarIncidenteActualizado } from "@/lib/socket";
import type { ActorAlcanceTerritorial } from "@/modules/seguridad/alcance-territorial.service";
import type { DevolucionRecursoInput } from "@/modules/solicitudes-apoyo/solicitud-apoyo.schema";
import { emitirPostDevolucionTemporales } from "@/modules/solicitudes-apoyo/solicitud-apoyo.service";
import { emitirActualizacionSeguimientoCiudadano } from "./aviso-incidente.service";
import {
  resolverIncidenteRepo,
  type ResolverIncidenteRepoResult,
} from "./resolucion-incidente.repository";
import type { ResolverIncidenteResponse } from "./resolucion-incidente.schema";

export type ResolverIncidenteRepoFn = (
  incidenteId: string,
  opciones?: {
    actor?: ActorAlcanceTerritorial;
    devolucionesRecursos?: DevolucionRecursoInput[];
  }
) => Promise<ResolverIncidenteRepoResult>;

/**
 * HU-86 - Servicio de dominio para declarar formalmente un incidente como RESUELTO.
 *
 * 1. Ejecuta la validación y persistencia atómica en el repositorio (incluye devolución
 *    automática de asignaciones temporales de recursos).
 * 2. Emite `incidente:actualizado` hacia las salas operativas del Centro de Mando y
 *    los eventos/notificaciones de retorno temporal.
 */
export class ResolucionIncidenteService {
  constructor(private repo: ResolverIncidenteRepoFn = resolverIncidenteRepo) {}

  async resolver(
    incidenteId: string,
    opciones?: {
      actor?: ActorAlcanceTerritorial;
      devolucionesRecursos?: DevolucionRecursoInput[];
    }
  ): Promise<ResolverIncidenteResponse> {
    const resultado = opciones ? await this.repo(incidenteId, opciones) : await this.repo(incidenteId);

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

      if (resultado.devolucionTemporales) {
        emitirPostDevolucionTemporales(resultado.devolucionTemporales);
      }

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
