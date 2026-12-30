import { calcularDisponibilidadOperativa } from "@/modules/recursos-y-personal/recurso.utils";
import type { EstadoRecurso } from "@/lib/db/types";
import type {
  DashboardEstadisticasQuery,
  EstadoRecursoDashboard,
  PeriodoDashboard,
} from "./dashboard-estadisticas.schema";

export const ZONA_HORARIA_CHILE = "America/Santiago";

const MESES_CORTOS_ES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

export interface RangoTemporalResuelto {
  periodo: PeriodoDashboard;
  fechaDesde: string;
  fechaHasta: string;
}

/**
 * Obtiene la fecha calendario actual (YYYY-MM-DD) en zona horaria America/Santiago.
 */
export function obtenerFechaActualChile(ahora: Date = new Date()): string {
  const formateador = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA_CHILE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formateador.format(ahora);
}

/**
 * Calcula las fechas de inicio y fin inclusivo (YYYY-MM-DD) para un preset temporal.
 */
export function calcularRangoPorPeriodo(
  periodo: Exclude<PeriodoDashboard, "personalizado">,
  fechaReferenciaYmd: string
): { fechaDesde: string; fechaHasta: string } {
  const [anioStr, mesStr] = fechaReferenciaYmd.split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr);

  if (periodo === "mes_actual") {
    return {
      fechaDesde: `${anioStr}-${mesStr}-01`,
      fechaHasta: fechaReferenciaYmd,
    };
  }

  if (periodo === "trimestre") {
    // Últimos 3 meses calendario finalizando en la fecha de referencia
    let mesInicio = mes - 2;
    let anioInicio = anio;
    if (mesInicio <= 0) {
      mesInicio += 12;
      anioInicio -= 1;
    }
    const mesInicioStr = String(mesInicio).padStart(2, "0");
    return {
      fechaDesde: `${anioInicio}-${mesInicioStr}-01`,
      fechaHasta: fechaReferenciaYmd,
    };
  }

  // anio
  return {
    fechaDesde: `${anioStr}-01-01`,
    fechaHasta: fechaReferenciaYmd,
  };
}

/**
 * Resuelve el rango efectivo de fechas y el período aplicado para el dashboard.
 */
export function resolverRangoTemporalDashboard(
  query: Pick<DashboardEstadisticasQuery, "periodo" | "fechaDesde" | "fechaHasta">,
  ahora: Date = new Date()
): RangoTemporalResuelto {
  const hoy = obtenerFechaActualChile(ahora);

  if (query.fechaDesde || query.fechaHasta) {
    const fechaHasta = query.fechaHasta ?? hoy;
    const fechaDesde =
      query.fechaDesde ?? calcularRangoPorPeriodo("mes_actual", fechaHasta).fechaDesde;

    if (query.periodo === "personalizado") {
      return { periodo: "personalizado", fechaDesde, fechaHasta };
    }

    for (const preset of ["mes_actual", "trimestre", "anio"] as const) {
      const rangoPreset = calcularRangoPorPeriodo(preset, hoy);
      if (rangoPreset.fechaDesde === fechaDesde && rangoPreset.fechaHasta === fechaHasta) {
        return { periodo: preset, fechaDesde, fechaHasta };
      }
    }

    return { periodo: "personalizado", fechaDesde, fechaHasta };
  }

  const periodoEfectivo: Exclude<PeriodoDashboard, "personalizado"> =
    query.periodo && query.periodo !== "personalizado" ? query.periodo : "mes_actual";
  const rango = calcularRangoPorPeriodo(periodoEfectivo, hoy);

  return {
    periodo: periodoEfectivo,
    fechaDesde: rango.fechaDesde,
    fechaHasta: rango.fechaHasta,
  };
}

/**
 * Formatea un mes YYYY-MM a etiqueta legible corta en español (ej. "Sep 2026").
 */
export function formatearEtiquetaMes(mesYm: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(mesYm.trim());
  if (!match) {
    return mesYm;
  }
  const anio = match[1];
  const mesStr = match[2];
  const mesNum = Number(mesStr);
  const nombreMes = MESES_CORTOS_ES[mesNum - 1] ?? mesStr;
  return `${nombreMes} ${anio}`;
}

/**
 * Genera la lista ordenada de todos los meses (YYYY-MM) comprendidos entre fechaDesde y fechaHasta.
 */
export function generarMesesEnRango(
  fechaDesde: string,
  fechaHasta: string
): Array<{ mes: string; etiqueta: string }> {
  const [anioDesdeStr, mesDesdeStr] = fechaDesde.split("-");
  const [anioHastaStr, mesHastaStr] = fechaHasta.split("-");

  let anio = Number(anioDesdeStr);
  let mes = Number(mesDesdeStr);
  const anioFin = Number(anioHastaStr);
  const mesFin = Number(mesHastaStr);

  if (
    !Number.isFinite(anio) ||
    !Number.isFinite(mes) ||
    !Number.isFinite(anioFin) ||
    !Number.isFinite(mesFin)
  ) {
    return [];
  }

  const meses: Array<{ mes: string; etiqueta: string }> = [];
  let iteraciones = 0;

  while ((anio < anioFin || (anio === anioFin && mes <= mesFin)) && iteraciones < 24) {
    const mesStr = String(mes).padStart(2, "0");
    const claveMes = `${anio}-${mesStr}`;
    meses.push({
      mes: claveMes,
      etiqueta: formatearEtiquetaMes(claveMes),
    });

    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
    iteraciones += 1;
  }

  return meses;
}

export function redondearDecimal(valor: number, decimales = 1): number {
  if (!Number.isFinite(valor)) {
    return 0;
  }
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}

export function calcularPorcentaje(parte: number, total: number, decimales = 1): number {
  if (!Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return redondearDecimal((parte / total) * 100, decimales);
}

/**
 * Calcula un promedio global ponderado por tamaño muestral para evitar distorsión por promedio simple de promedios.
 */
export function calcularPromedioPonderado(
  muestras: Array<{ promedio: number | null; cantidad: number }>
): number | null {
  let sumaPonderada = 0;
  let totalMuestras = 0;

  for (const item of muestras) {
    if (
      item.promedio !== null &&
      Number.isFinite(item.promedio) &&
      item.cantidad > 0
    ) {
      sumaPonderada += item.promedio * item.cantidad;
      totalMuestras += item.cantidad;
    }
  }

  if (totalMuestras <= 0) {
    return null;
  }

  return redondearDecimal(sumaPonderada / totalMuestras, 1);
}

/**
 * Clasifica el estado operativo de un recurso aplicando las reglas canónicas de inventario SGRAI.
 */
export function determinarEstadoOperativoRecursoDashboard(
  estadoBase: EstadoRecurso,
  cantidadInventario: number,
  cantidadEnUso: number,
  cantidadMinima: number
): EstadoRecursoDashboard {
  const calculado = calcularDisponibilidadOperativa(
    estadoBase,
    cantidadInventario,
    cantidadEnUso,
    cantidadMinima
  );

  if (
    estadoBase === "BAJO_STOCK" &&
    calculado === "DISPONIBLE" &&
    cantidadInventario > 0
  ) {
    return "BAJO_STOCK";
  }

  return calculado;
}
