import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  FiltrosSupervisorBaseFields,
  MAX_DIAS_RANGO_FECHAS_SUPERVISOR,
  esFechaCalendarioIsoValida,
  validarRangoFechasSupervisor,
} from "@/lib/shared/supervisor-filters.schema";
import { obtenerFechaActualChile } from "./dashboard-estadisticas.utils";

extendZodWithOpenApi(z);

export const PeriodoDashboardEnum = z
  .enum(["mes_actual", "trimestre", "anio", "personalizado"])
  .openapi({
    description: "Período predefinido o personalizado de análisis temporal",
    example: "mes_actual",
  });

export const EstadoIncidenteDashboardEnum = z
  .enum(["REPORTADO", "VERIFICANDO", "EN_ATENCION", "NO_ABORDABLE", "RESUELTO"])
  .openapi({
    description: "Estado operativo canónico del incidente",
    example: "EN_ATENCION",
  });

export const EstadoRecursoDashboardEnum = z
  .enum(["DISPONIBLE", "ASIGNADO", "BAJO_STOCK", "EN_MANTENCION", "NO_DISPONIBLE"])
  .openapi({
    description: "Estado operativo calculado del recurso logístico",
    example: "BAJO_STOCK",
  });

/**
 * Valida el rango efectivo [fechaDesde, hoy] en America/Santiago cuando el cliente
 * envía fechaDesde sin fechaHasta, evitando evadir el límite de 366 días o fechas futuras.
 */
export function validarRangoEfectivoDashboard(
  datos: { fechaDesde?: string; fechaHasta?: string },
  ctx: z.RefinementCtx
): void {
  if (!datos.fechaDesde || datos.fechaHasta || !esFechaCalendarioIsoValida(datos.fechaDesde)) {
    return;
  }

  const hoy = obtenerFechaActualChile();
  const desdeMs = Date.parse(`${datos.fechaDesde}T00:00:00Z`);
  const hastaMs = Date.parse(`${hoy}T00:00:00Z`);

  if (desdeMs > hastaMs) {
    ctx.addIssue({
      code: "custom",
      path: ["fechaDesde"],
      message: "fechaDesde no puede ser posterior a la fecha actual cuando no se especifica fechaHasta.",
    });
    return;
  }

  const diferenciaDias = (hastaMs - desdeMs) / 86_400_000;
  if (diferenciaDias > MAX_DIAS_RANGO_FECHAS_SUPERVISOR) {
    ctx.addIssue({
      code: "custom",
      path: ["fechaDesde"],
      message: `El rango entre fechaDesde y la fecha actual no puede superar los ${MAX_DIAS_RANGO_FECHAS_SUPERVISOR} días.`,
    });
  }
}

export const DashboardEstadisticasQuerySchema = z
  .object({
    ...FiltrosSupervisorBaseFields,
    periodo: PeriodoDashboardEnum.optional(),
    estado: EstadoIncidenteDashboardEnum.optional(),
  })
  .superRefine(validarRangoFechasSupervisor)
  .superRefine(validarRangoEfectivoDashboard)
  .openapi("DashboardEstadisticasQuery");

export const FiltrosAplicadosDashboardSchema = z
  .object({
    periodo: PeriodoDashboardEnum,
    fechaDesde: z.string().openapi({ example: "2026-12-01" }),
    fechaHasta: z.string().openapi({ example: "2026-12-07" }),
    zonaHoraria: z.string().openapi({ example: "America/Santiago" }),
    delegacionId: z.string().uuid().nullable(),
    estado: EstadoIncidenteDashboardEnum.nullable(),
    eventoAtpId: z.string().uuid().nullable(),
    busqueda: z.string().nullable(),
  })
  .openapi("FiltrosAplicadosDashboard");

export const DashboardKpisSchema = z
  .object({
    totalIncidentes: z.number().int().nonnegative().openapi({ example: 42 }),
    incidentesActivos: z.number().int().nonnegative().openapi({ example: 11 }),
    incidentesResueltos: z.number().int().nonnegative().openapi({ example: 28 }),
    incidentesNoAbordables: z.number().int().nonnegative().openapi({ example: 3 }),
    tasaResolucionPorcentaje: z.number().nonnegative().openapi({ example: 66.7 }),
    misionesTotales: z.number().int().nonnegative().openapi({ example: 56 }),
    misionesCompletadas: z.number().int().nonnegative().openapi({ example: 39 }),
    tiempoPromedioRespuestaMin: z.number().nonnegative().nullable().openapi({ example: 24.5 }),
    tiempoPromedioResolucionMin: z.number().nonnegative().nullable().openapi({ example: 186.2 }),
    consumoInventarioPorcentaje: z.number().nonnegative().openapi({ example: 38.5 }),
    recursosBajoStockTotal: z.number().int().nonnegative().openapi({ example: 4 }),
  })
  .openapi("DashboardKpis");

export const AlertaBajoStockItemSchema = z
  .object({
    id: z.string().uuid(),
    nombre: z.string().openapi({ example: "Sacos de Arena" }),
    esIndividual: z.boolean(),
    delegacionId: z.string().uuid().nullable(),
    delegacionNombre: z.string().nullable().openapi({ example: "Delegación Norte" }),
    cantidadInventario: z.number().int().nonnegative().openapi({ example: 40 }),
    cantidadEnUso: z.number().int().nonnegative().openapi({ example: 32 }),
    cantidadDisponible: z.number().int().nonnegative().openapi({ example: 8 }),
    cantidadMinima: z.number().int().nonnegative().openapi({ example: 10 }),
    porcentajeUso: z.number().nonnegative().openapi({ example: 80 }),
    estadoOperativo: EstadoRecursoDashboardEnum,
  })
  .openapi("AlertaBajoStockItem");

export const ConsumoInventarioDelegacionItemSchema = z
  .object({
    delegacionId: z.string().uuid().nullable(),
    delegacionNombre: z.string().openapi({ example: "Delegación Norte" }),
    totalRecursos: z.number().int().nonnegative().openapi({ example: 10 }),
    unidadesInventario: z.number().int().nonnegative().openapi({ example: 150 }),
    unidadesEnUso: z.number().int().nonnegative().openapi({ example: 75 }),
    unidadesDisponible: z.number().int().nonnegative().openapi({ example: 75 }),
    porcentajeConsumo: z.number().nonnegative().openapi({ example: 50 }),
    recursosBajoStock: z.number().int().nonnegative().openapi({ example: 2 }),
  })
  .openapi("ConsumoInventarioDelegacionItem");

export const InventarioPorEstadoSchema = z.object({
  DISPONIBLE: z.number().int().nonnegative(),
  ASIGNADO: z.number().int().nonnegative(),
  BAJO_STOCK: z.number().int().nonnegative(),
  EN_MANTENCION: z.number().int().nonnegative(),
  NO_DISPONIBLE: z.number().int().nonnegative(),
});

export const ResumenInventarioDashboardSchema = z
  .object({
    totalRecursos: z.number().int().nonnegative().openapi({ example: 35 }),
    totalUnidadesInventario: z.number().int().nonnegative().openapi({ example: 520 }),
    totalUnidadesEnUso: z.number().int().nonnegative().openapi({ example: 200 }),
    totalUnidadesDisponible: z.number().int().nonnegative().openapi({ example: 320 }),
    porcentajeConsumo: z.number().nonnegative().openapi({ example: 38.5 }),
    porEstado: InventarioPorEstadoSchema,
    consumoPorDelegacion: z.array(ConsumoInventarioDelegacionItemSchema),
    alertasBajoStock: z.array(AlertaBajoStockItemSchema),
  })
  .openapi("ResumenInventarioDashboard");

export const ConteoEstadosIncidenteSchema = z.object({
  REPORTADO: z.number().int().nonnegative(),
  VERIFICANDO: z.number().int().nonnegative(),
  EN_ATENCION: z.number().int().nonnegative(),
  RESUELTO: z.number().int().nonnegative(),
  NO_ABORDABLE: z.number().int().nonnegative(),
});

export const IncidenteMensualTipologiaSchema = z.object({
  tipologia: z.string().openapi({ example: "Inundación" }),
  cantidad: z.number().int().nonnegative().openapi({ example: 6 }),
});

export const IncidenteMensualItemSchema = z
  .object({
    mes: z.string().openapi({ example: "2026-10" }),
    etiqueta: z.string().openapi({ example: "Oct 2026" }),
    total: z.number().int().nonnegative().openapi({ example: 14 }),
    porEstado: ConteoEstadosIncidenteSchema,
    porTipologia: z.array(IncidenteMensualTipologiaSchema),
  })
  .openapi("IncidenteMensualItem");

export const IncidenteTipologiaItemSchema = z
  .object({
    tipoIncidenteId: z.string().uuid().nullable(),
    tipologia: z.string().openapi({ example: "Inundación" }),
    total: z.number().int().nonnegative().openapi({ example: 18 }),
    porcentaje: z.number().nonnegative().openapi({ example: 42.9 }),
  })
  .openapi("IncidenteTipologiaItem");

export const TiempoDelegacionItemSchema = z
  .object({
    delegacionId: z.string().uuid().nullable(),
    delegacionCodigo: z.string().nullable().openapi({ example: "DEL_NORTE" }),
    delegacionNombre: z.string().openapi({ example: "Delegación Norte" }),
    totalIncidentes: z.number().int().nonnegative().openapi({ example: 15 }),
    incidentesConRespuesta: z.number().int().nonnegative().openapi({ example: 14 }),
    incidentesResueltos: z.number().int().nonnegative().openapi({ example: 10 }),
    tiempoPromedioRespuestaMin: z.number().nonnegative().nullable().openapi({ example: 19.4 }),
    tiempoPromedioResolucionMin: z.number().nonnegative().nullable().openapi({ example: 162.5 }),
  })
  .openapi("TiempoDelegacionItem");

export const DashboardEstadisticasDataSchema = z
  .object({
    filtrosAplicados: FiltrosAplicadosDashboardSchema,
    kpis: DashboardKpisSchema,
    inventario: ResumenInventarioDashboardSchema,
    incidentesMensuales: z.array(IncidenteMensualItemSchema),
    incidentesPorEstado: ConteoEstadosIncidenteSchema,
    incidentesPorTipologia: z.array(IncidenteTipologiaItemSchema),
    tiemposPorDelegacion: z.array(TiempoDelegacionItemSchema),
    actualizadoEn: z.string().datetime().openapi({ example: "2026-12-07T18:15:00.000Z" }),
  })
  .openapi("DashboardEstadisticasData");

export const DashboardEstadisticasResponseSchema = z
  .object({
    message: z.string().openapi({
      example: "Estadísticas del dashboard obtenidas exitosamente.",
    }),
    data: DashboardEstadisticasDataSchema,
  })
  .openapi("DashboardEstadisticasResponse");

export type PeriodoDashboard = z.infer<typeof PeriodoDashboardEnum>;
export type EstadoIncidenteDashboard = z.infer<typeof EstadoIncidenteDashboardEnum>;
export type EstadoRecursoDashboard = z.infer<typeof EstadoRecursoDashboardEnum>;
export type DashboardEstadisticasQuery = z.infer<typeof DashboardEstadisticasQuerySchema>;
export type DashboardEstadisticasData = z.infer<typeof DashboardEstadisticasDataSchema>;
export type DashboardEstadisticasResponse = z.infer<typeof DashboardEstadisticasResponseSchema>;
export type ConteoEstadosIncidente = z.infer<typeof ConteoEstadosIncidenteSchema>;
export type IncidenteMensualItem = z.infer<typeof IncidenteMensualItemSchema>;
export type IncidenteTipologiaItem = z.infer<typeof IncidenteTipologiaItemSchema>;
export type TiempoDelegacionItem = z.infer<typeof TiempoDelegacionItemSchema>;
export type AlertaBajoStockItem = z.infer<typeof AlertaBajoStockItemSchema>;
export type ConsumoInventarioDelegacionItem = z.infer<typeof ConsumoInventarioDelegacionItemSchema>;
