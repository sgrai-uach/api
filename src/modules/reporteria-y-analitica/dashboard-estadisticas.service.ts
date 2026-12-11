import { obtenerDatosDashboardEstadisticasRepo } from "./dashboard-estadisticas.repository";
import type {
  AlertaBajoStockItem,
  ConsumoInventarioDelegacionItem,
  ConteoEstadosIncidente,
  DashboardEstadisticasQuery,
  DashboardEstadisticasResponse,
  IncidenteMensualItem,
  IncidenteTipologiaItem,
  TiempoDelegacionItem,
} from "./dashboard-estadisticas.schema";
import {
  ZONA_HORARIA_CHILE,
  calcularPorcentaje,
  calcularPromedioPonderado,
  determinarEstadoOperativoRecursoDashboard,
  generarMesesEnRango,
  redondearDecimal,
  resolverRangoTemporalDashboard,
} from "./dashboard-estadisticas.utils";

export async function obtenerDashboardEstadisticasService(
  query: DashboardEstadisticasQuery,
  ahora: Date = new Date()
): Promise<DashboardEstadisticasResponse> {
  const rango = resolverRangoTemporalDashboard(query, ahora);
  const busquedaNormalizada = query.busqueda?.trim() || undefined;

  const crudo = await obtenerDatosDashboardEstadisticasRepo({
    fechaDesde: rango.fechaDesde,
    fechaHasta: rango.fechaHasta,
    delegacionId: query.delegacionId,
    estado: query.estado,
    eventoAtpId: query.eventoAtpId,
    busqueda: busquedaNormalizada,
  });

  // 1. Inventario y alertas BAJO_STOCK
  const porEstadoInventario = {
    DISPONIBLE: 0,
    ASIGNADO: 0,
    BAJO_STOCK: 0,
    EN_MANTENCION: 0,
    NO_DISPONIBLE: 0,
  };

  let totalUnidadesInventario = 0;
  let totalUnidadesEnUso = 0;
  let totalUnidadesDisponible = 0;
  const alertasBajoStock: AlertaBajoStockItem[] = [];
  const mapaDelegacionInv = new Map<
    string,
    {
      delegacionId: string | null;
      delegacionNombre: string;
      totalRecursos: number;
      unidadesInventario: number;
      unidadesEnUso: number;
      unidadesDisponible: number;
      recursosBajoStock: number;
    }
  >();

  for (const recurso of crudo.recursos) {
    const inventario = Math.max(0, recurso.cantidad_inventario);
    const enUso = Math.max(0, recurso.cantidad_en_uso);
    const disponible = Math.max(0, inventario - enUso);
    const minimo = Math.max(0, recurso.cantidad_minima);

    const estadoOp = determinarEstadoOperativoRecursoDashboard(
      recurso.estado,
      inventario,
      enUso,
      minimo
    );

    porEstadoInventario[estadoOp] += 1;
    totalUnidadesInventario += inventario;
    totalUnidadesEnUso += enUso;
    totalUnidadesDisponible += disponible;

    const claveDel = recurso.delegacion_id ?? "SIN_DELEGACION";
    const nombreDel = recurso.delegacion_nombre?.trim() || "Sin delegación";
    const acc = mapaDelegacionInv.get(claveDel) ?? {
      delegacionId: recurso.delegacion_id,
      delegacionNombre: nombreDel,
      totalRecursos: 0,
      unidadesInventario: 0,
      unidadesEnUso: 0,
      unidadesDisponible: 0,
      recursosBajoStock: 0,
    };

    acc.totalRecursos += 1;
    acc.unidadesInventario += inventario;
    acc.unidadesEnUso += enUso;
    acc.unidadesDisponible += disponible;
    if (estadoOp === "BAJO_STOCK") {
      acc.recursosBajoStock += 1;
    }
    mapaDelegacionInv.set(claveDel, acc);

    if (estadoOp === "BAJO_STOCK") {
      alertasBajoStock.push({
        id: recurso.id,
        nombre: recurso.nombre,
        esIndividual: recurso.es_individual,
        delegacionId: recurso.delegacion_id,
        delegacionNombre: recurso.delegacion_nombre,
        cantidadInventario: inventario,
        cantidadEnUso: enUso,
        cantidadDisponible: disponible,
        cantidadMinima: minimo,
        porcentajeUso: calcularPorcentaje(enUso, inventario),
        estadoOperativo: estadoOp,
      });
    }
  }

  alertasBajoStock.sort((a, b) => {
    if (a.cantidadDisponible !== b.cantidadDisponible) {
      return a.cantidadDisponible - b.cantidadDisponible;
    }
    return b.porcentajeUso - a.porcentajeUso;
  });

  const consumoPorDelegacion: ConsumoInventarioDelegacionItem[] = Array.from(
    mapaDelegacionInv.values()
  )
    .map((d) => ({
      ...d,
      porcentajeConsumo: calcularPorcentaje(d.unidadesEnUso, d.unidadesInventario),
    }))
    .sort((a, b) => b.porcentajeConsumo - a.porcentajeConsumo);

  const porcentajeConsumoGlobal = calcularPorcentaje(
    totalUnidadesEnUso,
    totalUnidadesInventario
  );

  // 2. Incidentes mensuales por estado y tipología
  const mesesRango = generarMesesEnRango(rango.fechaDesde, rango.fechaHasta);
  const mapaEstadoPorMes = new Map(
    crudo.incidentesMensualesEstado.map((item) => [item.mes, item])
  );
  const mapaTipologiaPorMes = new Map<
    string,
    Array<{ tipologia: string; cantidad: number }>
  >();

  const mapaTipologiaGlobal = new Map<
    string,
    { tipoIncidenteId: string | null; tipologia: string; total: number }
  >();

  for (const fila of crudo.incidentesMensualesTipologia) {
    const listaMes = mapaTipologiaPorMes.get(fila.mes) ?? [];
    listaMes.push({ tipologia: fila.tipologia, cantidad: fila.cantidad });
    mapaTipologiaPorMes.set(fila.mes, listaMes);

    const claveGlobal = `${fila.tipo_incidente_id ?? "NONE"}::${fila.tipologia}`;
    const prevGlobal = mapaTipologiaGlobal.get(claveGlobal);
    if (prevGlobal) {
      prevGlobal.total += fila.cantidad;
    } else {
      mapaTipologiaGlobal.set(claveGlobal, {
        tipoIncidenteId: fila.tipo_incidente_id,
        tipologia: fila.tipologia,
        total: fila.cantidad,
      });
    }
  }

  // Asegurar que si hay meses en BD fuera de mesesRango no se pierdan, aunque normalmente coinciden
  const clavesMeses = new Set(mesesRango.map((m) => m.mes));
  for (const fila of crudo.incidentesMensualesEstado) {
    if (!clavesMeses.has(fila.mes)) {
      mesesRango.push({ mes: fila.mes, etiqueta: fila.mes });
    }
  }

  const incidentesPorEstado: ConteoEstadosIncidente = {
    REPORTADO: 0,
    VERIFICANDO: 0,
    EN_ATENCION: 0,
    RESUELTO: 0,
    NO_ABORDABLE: 0,
  };

  let totalIncidentes = 0;

  const incidentesMensuales: IncidenteMensualItem[] = mesesRango.map(({ mes, etiqueta }) => {
    const estadoMes = mapaEstadoPorMes.get(mes);
    const porEstado: ConteoEstadosIncidente = {
      REPORTADO: estadoMes?.reportado ?? 0,
      VERIFICANDO: estadoMes?.verificando ?? 0,
      EN_ATENCION: estadoMes?.en_atencion ?? 0,
      RESUELTO: estadoMes?.resuelto ?? 0,
      NO_ABORDABLE: estadoMes?.no_abordable ?? 0,
    };

    const totalMes = estadoMes?.total ?? 0;
    totalIncidentes += totalMes;
    incidentesPorEstado.REPORTADO += porEstado.REPORTADO;
    incidentesPorEstado.VERIFICANDO += porEstado.VERIFICANDO;
    incidentesPorEstado.EN_ATENCION += porEstado.EN_ATENCION;
    incidentesPorEstado.RESUELTO += porEstado.RESUELTO;
    incidentesPorEstado.NO_ABORDABLE += porEstado.NO_ABORDABLE;

    const tipologiasMes = [...(mapaTipologiaPorMes.get(mes) ?? [])].sort(
      (a, b) => b.cantidad - a.cantidad
    );

    return {
      mes,
      etiqueta,
      total: totalMes,
      porEstado,
      porTipologia: tipologiasMes,
    };
  });

  const incidentesPorTipologia: IncidenteTipologiaItem[] = Array.from(
    mapaTipologiaGlobal.values()
  )
    .sort((a, b) => b.total - a.total || a.tipologia.localeCompare(b.tipologia, "es"))
    .map((item) => ({
      tipoIncidenteId: item.tipoIncidenteId,
      tipologia: item.tipologia,
      total: item.total,
      porcentaje: calcularPorcentaje(item.total, totalIncidentes),
    }));

  // 3. Tiempos promedio de respuesta y resolución por delegación
  const tiemposPorDelegacion: TiempoDelegacionItem[] = crudo.tiemposDelegacion
    .map((d) => ({
      delegacionId: d.delegacion_id,
      delegacionCodigo: d.delegacion_codigo,
      delegacionNombre: d.delegacion_nombre?.trim() || "Sin delegación",
      totalIncidentes: d.total_incidentes,
      incidentesConRespuesta: d.incidentes_con_respuesta,
      incidentesResueltos: d.incidentes_resueltos,
      tiempoPromedioRespuestaMin:
        d.promedio_respuesta_min !== null ? redondearDecimal(d.promedio_respuesta_min, 1) : null,
      tiempoPromedioResolucionMin:
        d.promedio_resolucion_min !== null ? redondearDecimal(d.promedio_resolucion_min, 1) : null,
    }))
    .sort(
      (a, b) =>
        b.totalIncidentes - a.totalIncidentes ||
        a.delegacionNombre.localeCompare(b.delegacionNombre, "es")
    );

  const tiempoPromedioRespuestaMin = calcularPromedioPonderado(
    crudo.tiemposDelegacion.map((d) => ({
      promedio: d.promedio_respuesta_min,
      cantidad: d.incidentes_con_respuesta,
    }))
  );

  const tiempoPromedioResolucionMin = calcularPromedioPonderado(
    crudo.tiemposDelegacion.map((d) => ({
      promedio: d.promedio_resolucion_min,
      cantidad: d.incidentes_resueltos,
    }))
  );

  const incidentesActivos =
    incidentesPorEstado.REPORTADO +
    incidentesPorEstado.VERIFICANDO +
    incidentesPorEstado.EN_ATENCION;

  return {
    message: "Estadísticas del dashboard obtenidas exitosamente.",
    data: {
      filtrosAplicados: {
        periodo: rango.periodo,
        fechaDesde: rango.fechaDesde,
        fechaHasta: rango.fechaHasta,
        zonaHoraria: ZONA_HORARIA_CHILE,
        delegacionId: query.delegacionId ?? null,
        estado: query.estado ?? null,
        eventoAtpId: query.eventoAtpId ?? null,
        busqueda: busquedaNormalizada ?? null,
      },
      kpis: {
        totalIncidentes,
        incidentesActivos,
        incidentesResueltos: incidentesPorEstado.RESUELTO,
        incidentesNoAbordables: incidentesPorEstado.NO_ABORDABLE,
        tasaResolucionPorcentaje: calcularPorcentaje(
          incidentesPorEstado.RESUELTO,
          totalIncidentes
        ),
        misionesTotales: crudo.conteoMisiones.misiones_totales,
        misionesCompletadas: crudo.conteoMisiones.misiones_completadas,
        tiempoPromedioRespuestaMin,
        tiempoPromedioResolucionMin,
        consumoInventarioPorcentaje: porcentajeConsumoGlobal,
        recursosBajoStockTotal: alertasBajoStock.length,
      },
      inventario: {
        totalRecursos: crudo.recursos.length,
        totalUnidadesInventario,
        totalUnidadesEnUso,
        totalUnidadesDisponible,
        porcentajeConsumo: porcentajeConsumoGlobal,
        porEstado: porEstadoInventario,
        consumoPorDelegacion,
        alertasBajoStock,
      },
      incidentesMensuales,
      incidentesPorEstado,
      incidentesPorTipologia,
      tiemposPorDelegacion,
      actualizadoEn: ahora.toISOString(),
    },
  };
}
