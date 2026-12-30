import { verificarAlgunPermiso } from "@/modules/seguridad/auth.service";
import { resolverCuadranteObligatorio } from "@/modules/seguridad/alcance-territorial.service";
import {
  PERMISO_ASIGNAR_MISION,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_VER_MAPA,
} from "@/modules/seguridad/permisos.constants";
import {
  LIMITE_MAXIMO_MAPA,
  parsearBbox,
  type MapaCapaMeta,
} from "./mapa.schema";
import {
  aIsoString,
  construirMapaCapaMeta,
  estaDentroDeBbox,
  mapearCuadranteMapa,
} from "./mapa.utils";
import {
  notificarTelemetriaPosicion,
  notificarTelemetriaInactiva,
} from "@/lib/socket";
import {
  TelemetriaPosicionPayloadSchema,
  DetenerTelemetriaPayloadSchema,
  type PosicionUnidadActivaDTO,
  type TipoUnidadTelemetria,
  type ListarPosicionesQuery,
  type ActualizarUbicacionPersonalDTO,
} from "./telemetria.schema";
import {
  guardarPosicionUnidad,
  eliminarPosicionUnidad,
  obtenerTodasLasPosicionesActivas,
  adquirirTurnoPersistenciaBD,
} from "./telemetria-cache.service";
import {
  verificarHabilitacionTelemetriaUnidadRepo,
  verificarPertenenciaUnidadRepo,
  sincronizarUbicacionPersonalRepo,
  actualizarUbicacionPersonalDirectaRepo,
  persistirUltimaPosicionUnidadRepo,
  listarUnidadesEnTerrenoMapaRepo,
  type ResultadoActualizacionUbicacionPersonal,
} from "./telemetria.repository";

const THROTTLE_SYNC_PERSONAL_MS = 30_000;
const ultimaSyncPersonalMap = new Map<string, number>();

async function sincronizarUbicacionPersonalConThrottle(
  usuarioId: string,
  lat: number,
  lng: number,
  timestamp: string
): Promise<void> {
  const ahora = Date.now();
  const ultima = ultimaSyncPersonalMap.get(usuarioId) ?? 0;
  if (ahora - ultima < THROTTLE_SYNC_PERSONAL_MS) {
    return;
  }
  ultimaSyncPersonalMap.set(usuarioId, ahora);
  try {
    if (typeof sincronizarUbicacionPersonalRepo === "function") {
      await sincronizarUbicacionPersonalRepo({ usuarioId, lat, lng, timestamp });
    }
  } catch (err) {
    console.warn("[Telemetria]: No se pudo sincronizar personal.ultima_ubicacion:", err);
  }
}

export interface ContextoSocketTelemetria {
  usuarioId?: string;
  rolCodigo?: string;
}

export interface ResultadoProcesamientoTelemetria {
  ok: boolean;
  codigo?: string;
  error?: string;
  omitidaPorObsoleta?: boolean;
  data?: PosicionUnidadActivaDTO;
}

/**
 * Procesa una trama entrante de telemetría GPS (`telemetria:posicion`) aplicando:
 * 1. Exigencia de sesión JWT autenticada (evita spoofing anónimo).
 * 2. Validación estricta de payload WGS84 / timestamp con Zod.
 * 3. Verificación en BD de pertenencia a la unidad y misión activa en estado EN_CURSO (CA-1 / CA-4).
 * 4. Persistencia volátil en Redis (TTL 300s) con control de monotonicidad temporal.
 * 5. Retransmisión a la sala 'mapa' (local + broker Redis Pub/Sub multi-instancia).
 */
export async function procesarTelemetriaPosicionService(
  rawPayload: unknown,
  contexto: ContextoSocketTelemetria
): Promise<ResultadoProcesamientoTelemetria> {
  if (!contexto.usuarioId) {
    return {
      ok: false,
      codigo: "NO_AUTENTICADO",
      error: "Se requiere autenticación JWT válida para transmitir telemetría GPS.",
    };
  }

  const validacion = TelemetriaPosicionPayloadSchema.safeParse(rawPayload);
  if (!validacion.success) {
    const detalle = validacion.error.issues.map((i) => i.message).join(" ");
    console.warn("[Socket Telemetria]: Payload inválido recibido:", validacion.error.issues);
    return {
      ok: false,
      codigo: "PAYLOAD_INVALIDO",
      error: detalle || "Payload de telemetría inválido.",
    };
  }

  const dto = validacion.data;
  const habilitacion = await verificarHabilitacionTelemetriaUnidadRepo({
    usuarioId: contexto.usuarioId,
    unidadId: dto.unidadId,
    tipoUnidad: dto.tipoUnidad,
  });

  if (!habilitacion.habilitada) {
    // Si la unidad volvió a DISPONIBLE o ya no tiene misión EN_CURSO, purgar cualquier marcador residual
    if (
      habilitacion.codigo === "UNIDAD_DISPONIBLE" ||
      habilitacion.codigo === "MISION_NO_EN_CURSO"
    ) {
      await detenerTelemetriaUnidadService(dto.tipoUnidad, dto.unidadId, habilitacion.codigo);
    }

    return {
      ok: false,
      codigo: habilitacion.codigo,
      error: habilitacion.mensaje,
    };
  }

  // Normalizar clave Redis para ASISTENTE_SOCIAL siempre a `personal.id` (BUG-H19-API-04)
  const dtoParaCache =
    dto.tipoUnidad === "ASISTENTE_SOCIAL"
      ? { ...dto, unidadId: habilitacion.misionActivaId }
      : dto;

  const { actualizada, posicion } = await guardarPosicionUnidad(dtoParaCache);
  if (!actualizada) {
    return {
      ok: true,
      omitidaPorObsoleta: true,
      data: posicion,
    };
  }

  notificarTelemetriaPosicion(posicion);
  void sincronizarUbicacionPersonalConThrottle(
    contexto.usuarioId,
    dto.lat,
    dto.lng,
    dto.timestamp
  );

  try {
    const debePersistir = await adquirirTurnoPersistenciaBD(
      dto.tipoUnidad,
      dto.unidadId
    );
    if (debePersistir) {
      await persistirUltimaPosicionUnidadRepo({
        tipoUnidad: dto.tipoUnidad,
        unidadId: dto.unidadId,
        lat: dto.lat,
        lng: dto.lng,
        timestamp: posicion.timestamp,
      });
    }
  } catch (err) {
    console.warn(
      "[Socket Telemetria]: Error no bloqueante al persistir última posición en BD:",
      err
    );
  }

  return {
    ok: true,
    omitidaPorObsoleta: false,
    data: posicion,
  };
}

/**
 * Purga inmediatamente la posición de una unidad desde la caché Redis y notifica
 * a la sala 'mapa' (`telemetria:inactiva`) cuando la unidad finaliza su misión o vuelve a DISPONIBLE.
 */
export async function detenerTelemetriaUnidadService(
  tipoUnidad: TipoUnidadTelemetria,
  unidadId: string,
  motivo = "MISION_FINALIZADA"
): Promise<{ eliminada: boolean }> {
  const eliminada = await eliminarPosicionUnidad(tipoUnidad, unidadId);

  if (eliminada) {
    notificarTelemetriaInactiva({
      unidadId,
      tipoUnidad,
      motivo,
      detenidoEn: new Date().toISOString(),
    });
  }

  return { eliminada };
}

/**
 * Procesa el evento explícito `telemetria:detener` emitido desde la PWA al cerrar o pausar misión.
 */
export async function procesarDetencionTelemetriaClienteService(
  rawPayload: unknown,
  contexto: ContextoSocketTelemetria
): Promise<{ ok: boolean; codigo?: string; error?: string }> {
  if (!contexto.usuarioId) {
    return {
      ok: false,
      codigo: "NO_AUTENTICADO",
      error: "Se requiere autenticación JWT válida para detener telemetría GPS.",
    };
  }

  const validacion = DetenerTelemetriaPayloadSchema.safeParse(rawPayload);
  if (!validacion.success) {
    return {
      ok: false,
      codigo: "PAYLOAD_INVALIDO",
      error: "Payload inválido para detener telemetría.",
    };
  }

  const { unidadId, tipoUnidad, motivo } = validacion.data;
  const pertenencia = await verificarPertenenciaUnidadRepo({
    usuarioId: contexto.usuarioId,
    unidadId,
    tipoUnidad,
  });

  if (!pertenencia.autorizada) {
    return {
      ok: false,
      codigo: pertenencia.codigo,
      error: pertenencia.mensaje,
    };
  }

  await detenerTelemetriaUnidadService(tipoUnidad, unidadId, motivo ?? "PAUSA_CLIENTE_PWA");
  return { ok: true };
}

function esCoordenadaPersistidaValida(
  latRaw: number | string | null | undefined,
  lngRaw: number | string | null | undefined
): boolean {
  if (
    latRaw === null ||
    latRaw === undefined ||
    latRaw === "" ||
    lngRaw === null ||
    lngRaw === undefined ||
    lngRaw === ""
  ) {
    return false;
  }
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Consulta las últimas posiciones GPS vigentes en Redis/caché aplicando verificación RBAC
 * (`geolocalizacion:mapa:leer` o `misiones:leer` o perfil Administrador).
 * Cuando `incluirUltimaPersistida` es true, fusiona unidades en terreno usando su
 * última posición persistida en PostgreSQL si no emiten telemetría activa en Redis,
 * retornando además los metadatos reales `meta` previos al tope de 2000 elementos.
 */
export async function listarPosicionesMapaService(
  usuarioId?: string | null,
  filtros?: ListarPosicionesQuery
): Promise<{ data: PosicionUnidadActivaDTO[]; meta: MapaCapaMeta }> {
  const actor = await verificarAlgunPermiso(usuarioId, [
    PERMISO_VER_MAPA,
    PERMISO_ASIGNAR_MISION,
    PERMISO_KANBAN_INCIDENTES,
  ]);

  const cuadranteEfectivo = await resolverCuadranteObligatorio(
    actor,
    filtros?.cuadranteId,
    { ruta: "/api/geolocalizacion/posiciones", metodo: "GET" }
  );
  const filtrosEfectivos = cuadranteEfectivo
    ? { ...filtros, cuadranteId: cuadranteEfectivo }
    : filtros;

  const bbox = parsearBbox(filtrosEfectivos?.bbox);

  if (!filtrosEfectivos?.incluirUltimaPersistida) {
    let posiciones = await obtenerTodasLasPosicionesActivas(filtrosEfectivos);

    if (filtrosEfectivos?.cuadranteId && posiciones.length > 0) {
      const unidadesCuadrante = await listarUnidadesEnTerrenoMapaRepo({
        tipoUnidad: filtrosEfectivos.tipoUnidad,
        unidadId: filtrosEfectivos.unidadId,
        cuadranteId: filtrosEfectivos.cuadranteId,
      });
      const permitidas = new Set(
        unidadesCuadrante.map((u) => `${u.tipo_unidad}:${u.unidad_id}`)
      );
      posiciones = posiciones.filter((p) =>
        permitidas.has(`${p.tipoUnidad}:${p.unidadId}`)
      );
    }

    if (bbox) {
      posiciones = posiciones.filter((p) => estaDentroDeBbox(p.lat, p.lng, bbox));
    }

    const data = posiciones.slice(0, LIMITE_MAXIMO_MAPA);
    return {
      data,
      meta: construirMapaCapaMeta(posiciones.length, data.length),
    };
  }

  const [posicionesRedis, unidadesTerreno] = await Promise.all([
    obtenerTodasLasPosicionesActivas({
      tipoUnidad: filtrosEfectivos?.tipoUnidad,
      unidadId: filtrosEfectivos?.unidadId,
    }),
    listarUnidadesEnTerrenoMapaRepo({
      tipoUnidad: filtrosEfectivos?.tipoUnidad,
      unidadId: filtrosEfectivos?.unidadId,
      cuadranteId: filtrosEfectivos?.cuadranteId,
    }),
  ]);

  const redisPorUnidad = new Map<string, PosicionUnidadActivaDTO>();
  for (const pos of posicionesRedis) {
    redisPorUnidad.set(`${pos.tipoUnidad}:${pos.unidadId}`, pos);
  }

  const resultado: PosicionUnidadActivaDTO[] = [];

  for (const unidad of unidadesTerreno) {
    const clave = `${unidad.tipo_unidad}:${unidad.unidad_id}`;
    const enVivo = redisPorUnidad.get(clave);
    const cuadrante = mapearCuadranteMapa(
      unidad.cuadrante_id,
      unidad.cuadrante_codigo,
      unidad.cuadrante_nombre
    );
    const misionActiva = unidad.mision_id
      ? {
          id: unidad.mision_id,
          codigo: unidad.mision_codigo ?? "",
          tipoMision: unidad.mision_tipo ?? "",
          estado: unidad.mision_estado ?? "",
        }
      : null;

    let item: PosicionUnidadActivaDTO | null = null;

    if (enVivo) {
      item = {
        ...enVivo,
        senalActiva: true,
        codigo: unidad.codigo ?? null,
        nombre: unidad.nombre,
        estado: unidad.estado,
        cuadrante,
        misionActiva,
      };
    } else if (esCoordenadaPersistidaValida(unidad.latitud, unidad.longitud)) {
      const fecha = aIsoString(
        unidad.ultima_actualizacion_ubicacion ?? unidad.actualizado_en
      );
      item = {
        unidadId: unidad.unidad_id,
        tipoUnidad: unidad.tipo_unidad,
        lat: Number(unidad.latitud),
        lng: Number(unidad.longitud),
        timestamp: fecha,
        rumbo: null,
        precision: null,
        velocidad: null,
        recibidoEn: fecha,
        senalActiva: false,
        codigo: unidad.codigo ?? null,
        nombre: unidad.nombre,
        estado: unidad.estado,
        cuadrante,
        misionActiva,
      };
    }

    if (!item) continue;
    if (bbox && !estaDentroDeBbox(item.lat, item.lng, bbox)) continue;
    resultado.push(item);
  }

  resultado.sort((a, b) => {
    if (Boolean(a.senalActiva) !== Boolean(b.senalActiva)) {
      return a.senalActiva ? -1 : 1;
    }
    return new Date(b.recibidoEn).getTime() - new Date(a.recibidoEn).getTime();
  });

  const data = resultado.slice(0, LIMITE_MAXIMO_MAPA);
  return {
    data,
    meta: construirMapaCapaMeta(resultado.length, data.length),
  };
}

/**
 * Alias retrocompatible de consulta de posiciones que retorna directamente el arreglo.
 */
export async function listarPosicionesActivasService(
  usuarioId?: string | null,
  filtros?: ListarPosicionesQuery
): Promise<PosicionUnidadActivaDTO[]> {
  const { data } = await listarPosicionesMapaService(usuarioId, filtros);
  return data;
}

/**
 * Actualiza directamente `personal.ultima_ubicacion` para el funcionario autenticado
 * (útil para Asistentes Sociales en terreno) y emite actualización en tiempo real a la sala 'mapa'.
 */
export async function actualizarUbicacionPersonalService(
  usuarioId: string,
  input: ActualizarUbicacionPersonalDTO
): Promise<ResultadoActualizacionUbicacionPersonal> {
  const timestamp = input.timestamp ?? new Date().toISOString();
  const resultado = await actualizarUbicacionPersonalDirectaRepo({
    usuarioId,
    lat: input.lat,
    lng: input.lng,
    timestamp,
  });

  if (!resultado.ok) {
    return resultado;
  }

  ultimaSyncPersonalMap.set(usuarioId, Date.now());

  if (resultado.data.esAsistenteSocialAsignable) {
    const { posicion } = await guardarPosicionUnidad({
      unidadId: resultado.data.personalId,
      tipoUnidad: "ASISTENTE_SOCIAL",
      lat: resultado.data.lat,
      lng: resultado.data.lng,
      timestamp: resultado.data.ultimaActualizacionUbicacion,
    });
    notificarTelemetriaPosicion(posicion);
  }

  return resultado;
}

