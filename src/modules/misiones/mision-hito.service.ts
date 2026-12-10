import { db } from "@/lib/db";
import * as socketLib from "@/lib/socket";
import {
  ZONA_HORARIA_CHILE,
  obtenerEtiquetaHito,
  type MisionHitoTimelineItem,
  type RegistrarHitoMisionInput,
  type RegistradoPorHito,
} from "./mision-hito.schema";
import {
  obtenerHitosPorMisionIdRepo,
  obtenerResumenRegistradorHitoRepo,
  registrarHitoMisionEnTrx,
  type MisionHitoFilaConUsuario,
} from "./mision-hito.repository";

const formateadorChile = new Intl.DateTimeFormat("es-CL", {
  timeZone: ZONA_HORARIA_CHILE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * Convierte una marca temporal UTC o Date a representación canónica ISO 8601
 * y representación localizada oficial de Chile (`America/Santiago`).
 */
export function formatearFechaHoraChile(fecha: Date | string): {
  creadoEn: string;
  fechaLocal: string;
  horaLocal: string;
  fechaHoraChile: string;
  zonaHoraria: typeof ZONA_HORARIA_CHILE;
} {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  const fechaValida = Number.isNaN(d.getTime()) ? new Date() : d;

  const partes = formateadorChile.formatToParts(fechaValida);
  const mapa: Record<string, string> = {};
  for (const parte of partes) {
    if (parte.type !== "literal") {
      mapa[parte.type] = parte.value;
    }
  }

  const fechaLocal = `${mapa.day}-${mapa.month}-${mapa.year}`;
  const horaLocal = `${mapa.hour}:${mapa.minute}:${mapa.second}`;

  return {
    creadoEn: fechaValida.toISOString(),
    fechaLocal,
    horaLocal,
    fechaHoraChile: `${fechaLocal} ${horaLocal}`,
    zonaHoraria: ZONA_HORARIA_CHILE,
  };
}

function parsearMetadatosHito(raw: unknown): Record<string, unknown> | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }

  return null;
}

function normalizarCoordenada(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined || valor === "") {
    return null;
  }
  const num = Number(valor);
  return Number.isFinite(num) ? num : null;
}

/**
 * Transforma una fila de `mision_hito` (con JOIN a `usuario` y `rol`) al contrato
 * `MisionHitoTimelineItem` utilizado por la API REST y WebSockets.
 */
export function mapearFilaHitoATimelineItem(
  fila: MisionHitoFilaConUsuario
): MisionHitoTimelineItem {
  const fechas = formatearFechaHoraChile(fila.creado_en);
  const latitud = normalizarCoordenada(fila.latitud);
  const longitud = normalizarCoordenada(fila.longitud);
  const tieneCoordenadas = latitud !== null && longitud !== null;

  const registradoPorId = fila.registrado_por_id ?? null;
  const registradoPor: RegistradoPorHito | null =
    registradoPorId && fila.registrador_nombre
      ? {
          id: registradoPorId,
          nombre: fila.registrador_nombre,
          email: fila.registrador_email ?? null,
          rolNombre: fila.registrador_rol_nombre ?? null,
        }
      : null;

  return {
    id: fila.id,
    misionId: fila.mision_id,
    hito: fila.hito,
    etiqueta: obtenerEtiquetaHito(fila.hito),
    descripcion: fila.descripcion,
    registradoPorId,
    registradoPor,
    latitud,
    longitud,
    tieneCoordenadas,
    metadatos: parsearMetadatosHito(fila.metadatos),
    ...fechas,
  };
}

/**
 * Consulta la línea de tiempo cronológica de hitos de una misión desde `mision_hito`.
 * Retorna `null` si la misión no existe, o `[]` si existe pero aún no tiene hitos.
 */
export async function listarHitosMisionService(
  misionId: string
): Promise<MisionHitoTimelineItem[] | null> {
  const filas = await obtenerHitosPorMisionIdRepo(misionId);
  if (filas === null) {
    return null;
  }

  return filas.map(mapearFilaHitoATimelineItem);
}

export interface HitoParaEmisionInput {
  id: string;
  misionId: string;
  hito: string;
  descripcion: string;
  registradoPorId?: string | null;
  registradoPor?: RegistradoPorHito | null;
  latitud?: number | string | null;
  longitud?: number | string | null;
  metadatos?: Record<string, unknown> | string | null;
  creadoEn: Date | string;
}

/**
 * Construye el payload canónico `MisionHitoTimelineItem` a partir de un hito ya persistido
 * tras un commit exitoso y emite `mision:hito_registrado` sin propagar fallos del broker.
 */
export async function emitirMisionHitoRegistrado(
  entrada: HitoParaEmisionInput
): Promise<MisionHitoTimelineItem> {
  const registradoPorId = entrada.registradoPorId ?? null;
  let registradoPor: RegistradoPorHito | null = entrada.registradoPor ?? null;

  if (!registradoPor && registradoPorId) {
    registradoPor = await obtenerResumenRegistradorHitoRepo(registradoPorId);
  }

  const latitud = normalizarCoordenada(entrada.latitud);
  const longitud = normalizarCoordenada(entrada.longitud);
  const fechas = formatearFechaHoraChile(entrada.creadoEn);

  const payload: MisionHitoTimelineItem = {
    id: entrada.id,
    misionId: entrada.misionId,
    hito: entrada.hito,
    etiqueta: obtenerEtiquetaHito(entrada.hito),
    descripcion: entrada.descripcion,
    registradoPorId,
    registradoPor,
    latitud,
    longitud,
    tieneCoordenadas: latitud !== null && longitud !== null,
    metadatos: parsearMetadatosHito(entrada.metadatos),
    ...fechas,
  };

  try {
    if (typeof socketLib.notificarMisionHitoRegistrado === "function") {
      socketLib.notificarMisionHitoRegistrado(payload);
    }
  } catch (error) {
    console.error("Error no bloqueante al emitir evento WebSocket mision:hito_registrado:", error);
  }

  return payload;
}

/**
 * Registra un nuevo hito en `mision_hito` fuera de una transacción externa
 * y emite de inmediato `mision:hito_registrado` vía Socket.io/Redis.
 */
export async function registrarHitoMisionService(
  input: RegistrarHitoMisionInput
): Promise<MisionHitoTimelineItem> {
  const fila = await registrarHitoMisionEnTrx(db, input);
  const item = mapearFilaHitoATimelineItem(fila);

  try {
    if (typeof socketLib.notificarMisionHitoRegistrado === "function") {
      socketLib.notificarMisionHitoRegistrado(item);
    }
  } catch (error) {
    console.error("Error no bloqueante al emitir evento WebSocket mision:hito_registrado:", error);
  }

  return item;
}
