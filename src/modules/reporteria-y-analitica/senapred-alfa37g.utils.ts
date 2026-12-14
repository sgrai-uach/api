import type { NivelCompromisoVivienda } from "@/modules/shared/familia-afectada.schema";
import { ZONA_HORARIA_CHILE, redondearDecimal } from "./dashboard-estadisticas.utils";
import type {
  DatosCrudosAlfa37g,
  DelegacionFiltroRepo,
  EventoAtpFiltroRepo,
} from "./senapred-alfa37g.repository";
import type {
  EvaluacionHabitacionalDelegacionItem,
  FormatoSenapred,
  InformeAlfa37gConsolidado,
} from "./senapred-alfa37g.schema";

export const ESTADOS_MISION_DESPLEGADA = new Set([
  "DESPACHADA",
  "EN_CURSO",
  "COMPLETADA",
]);

export interface DesgloseAfectacionExtraida {
  personasAfectadas: number;
  familiasAfectadas: number;
  ninos: number;
  adultosMayores: number;
  personasDiscapacitadas: number;
  personasElectrodependientes: number;
  mascotasAfectadas: number;
  viviendasSinDano: number;
  viviendasDanoMenor: number;
  viviendasDanoMayor: number;
  viviendasDestruidasInhabitables: number;
}

function enteroNoNegativo(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.trunc(val));
  }
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.trunc(parsed));
    }
  }
  return fallback;
}

function parsearObjetoJsonSeguro(valor: unknown): Record<string, unknown> {
  if (!valor) return {};
  if (typeof valor === "string") {
    try {
      const parsed = JSON.parse(valor) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof valor === "object" && !Array.isArray(valor)) {
    return valor as Record<string, unknown>;
  }
  return {};
}

function normalizarNivelCompromiso(raw: unknown): NivelCompromisoVivienda {
  const texto = String(raw ?? "SIN_DANO").trim().toUpperCase();
  if (texto === "LEVE" || texto === "DANO_MENOR") return "LEVE";
  if (texto === "MODERADO" || texto === "DANO_MAYOR") return "MODERADO";
  if (texto === "GRAVE_INHABITABLE" || texto === "DESTRUIDA" || texto === "INHABITABLE") {
    return "GRAVE_INHABITABLE";
  }
  return "SIN_DANO";
}

function sumarViviendaPorNivel(
  acum: Pick<
    DesgloseAfectacionExtraida,
    | "viviendasSinDano"
    | "viviendasDanoMenor"
    | "viviendasDanoMayor"
    | "viviendasDestruidasInhabitables"
  >,
  nivel: NivelCompromisoVivienda,
  cantidad: number
): void {
  if (cantidad <= 0) return;
  if (nivel === "LEVE") {
    acum.viviendasDanoMenor += cantidad;
  } else if (nivel === "MODERADO") {
    acum.viviendasDanoMayor += cantidad;
  } else if (nivel === "GRAVE_INHABITABLE") {
    acum.viviendasDestruidasInhabitables += cantidad;
  } else {
    acum.viviendasSinDano += cantidad;
  }
}

/**
 * Extrae cifras demográficas y habitacionales normalizadas desde `detalles_evaluacion`
 * aplicando el mapeo SGRAI -> Taxonomía SENAPRED Informe Alfa 37G.
 */
export function extraerAfectacionDesdeDetalles(
  detallesEvaluacion: unknown,
  personasFallback = 0,
  familiasFallback = 0
): DesgloseAfectacionExtraida {
  const obj = parsearObjetoJsonSeguro(detallesEvaluacion);
  const familiasRaw = Array.isArray(obj.familias) ? obj.familias : null;

  if ((!familiasRaw || familiasRaw.length === 0) && obj.evaluacionPrioridadPrevia) {
    const previaObj = parsearObjetoJsonSeguro(obj.evaluacionPrioridadPrevia);
    const tienePreviaConFamilias =
      Array.isArray(previaObj.familias) && previaObj.familias.length > 0;
    const tienePreviaConCampos =
      tienePreviaConFamilias ||
      previaObj.nivelCompromisoVivienda !== undefined ||
      previaObj.nivel_compromiso_vivienda !== undefined ||
      previaObj.cantidadNinos !== undefined ||
      previaObj.cantidad_ninos !== undefined ||
      previaObj.cantidadAdultosMayores !== undefined ||
      previaObj.cantidad_adultos_mayores !== undefined ||
      previaObj.familiasAfectadas !== undefined ||
      previaObj.familias_afectadas !== undefined;

    if (tienePreviaConCampos) {
      const desglosePrevio = extraerAfectacionDesdeDetalles(
        { ...previaObj, evaluacionPrioridadPrevia: undefined },
        personasFallback,
        familiasFallback
      );

      if (
        obj.personasAfectadasModificadas === true &&
        (obj.personasAfectadas !== undefined || obj.personas_afectadas !== undefined)
      ) {
        desglosePrevio.personasAfectadas = enteroNoNegativo(
          obj.personasAfectadas ?? obj.personas_afectadas,
          desglosePrevio.personasAfectadas
        );
        if (desglosePrevio.personasAfectadas > 0 && desglosePrevio.familiasAfectadas === 0) {
          desglosePrevio.familiasAfectadas = 1;
        }
      }

      return desglosePrevio;
    }
  }

  const resultado: DesgloseAfectacionExtraida = {
    personasAfectadas: 0,
    familiasAfectadas: 0,
    ninos: 0,
    adultosMayores: 0,
    personasDiscapacitadas: 0,
    personasElectrodependientes: 0,
    mascotasAfectadas: 0,
    viviendasSinDano: 0,
    viviendasDanoMenor: 0,
    viviendasDanoMayor: 0,
    viviendasDestruidasInhabitables: 0,
  };

  if (familiasRaw && familiasRaw.length > 0) {
    const nivelRaiz = normalizarNivelCompromiso(
      obj.nivelCompromisoVivienda ?? obj.nivel_compromiso_vivienda
    );

    for (const item of familiasRaw) {
      const fam = parsearObjetoJsonSeguro(item);
      resultado.familiasAfectadas += 1;
      resultado.personasAfectadas += enteroNoNegativo(
        fam.nucleoFamiliarTotal ?? fam.nucleo_familiar_total,
        0
      );
      resultado.ninos += enteroNoNegativo(fam.cantidadNinos ?? fam.cantidad_ninos, 0);
      resultado.adultosMayores += enteroNoNegativo(
        fam.cantidadAdultosMayores ?? fam.cantidad_adultos_mayores,
        0
      );
      resultado.personasDiscapacitadas += enteroNoNegativo(
        fam.personasDiscapacitadas ?? fam.personas_discapacitadas,
        0
      );
      resultado.personasElectrodependientes += enteroNoNegativo(
        fam.personasElectrodependientes ?? fam.personas_electrodependientes,
        0
      );
      resultado.mascotasAfectadas += enteroNoNegativo(
        fam.mascotasAfectadas ?? fam.mascotas_afectadas,
        0
      );

      const nivelFam =
        fam.nivelCompromisoVivienda ?? fam.nivel_compromiso_vivienda
          ? normalizarNivelCompromiso(
              fam.nivelCompromisoVivienda ?? fam.nivel_compromiso_vivienda
            )
          : nivelRaiz;
      sumarViviendaPorNivel(resultado, nivelFam, 1);
    }

    if (resultado.personasAfectadas === 0 && personasFallback > 0) {
      resultado.personasAfectadas = enteroNoNegativo(personasFallback, 0);
    }
    return resultado;
  }

  const personas = enteroNoNegativo(
    obj.nucleoFamiliarTotal ??
      obj.nucleo_familiar_total ??
      obj.personasAfectadas ??
      obj.personas_afectadas,
    enteroNoNegativo(personasFallback, 0)
  );
  const familiasFallbackPositivo = enteroNoNegativo(familiasFallback, 0);
  const familiasPorDefecto =
    familiasFallbackPositivo > 0
      ? familiasFallbackPositivo
      : personas > 0
        ? 1
        : 0;
  const familiasRawCampo = obj.familiasAfectadas ?? obj.familias_afectadas;
  const familiasParsed = enteroNoNegativo(familiasRawCampo, familiasPorDefecto);
  const familias =
    familiasParsed === 0 && familiasRawCampo === undefined && personas > 0
      ? 1
      : familiasParsed;
  const viviendas = enteroNoNegativo(
    obj.viviendasAfectadas ?? obj.viviendas_afectadas,
    familias > 0 ? familias : personas > 0 ? 1 : 0
  );

  resultado.personasAfectadas = personas;
  resultado.familiasAfectadas = familias;
  resultado.ninos = enteroNoNegativo(obj.cantidadNinos ?? obj.cantidad_ninos, 0);
  resultado.adultosMayores = enteroNoNegativo(
    obj.cantidadAdultosMayores ?? obj.cantidad_adultos_mayores,
    0
  );
  resultado.personasDiscapacitadas = enteroNoNegativo(
    obj.personasDiscapacitadas ?? obj.personas_discapacitadas,
    0
  );
  resultado.personasElectrodependientes = enteroNoNegativo(
    obj.personasElectrodependientes ?? obj.personas_electrodependientes,
    0
  );
  resultado.mascotasAfectadas = enteroNoNegativo(
    obj.mascotasAfectadas ?? obj.mascotas_afectadas,
    0
  );

  const nivel = normalizarNivelCompromiso(
    obj.nivelCompromisoVivienda ?? obj.nivel_compromiso_vivienda
  );
  sumarViviendaPorNivel(resultado, nivel, viviendas);

  return resultado;
}

export function formatearFechaHoraChile(fecha: Date): string {
  return new Intl.DateTimeFormat("es-CL", {
    timeZone: ZONA_HORARIA_CHILE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(fecha);
}

function sanitizarSlugArchivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function construirNombreArchivoAlfa37g(params: {
  fechaDesde: string;
  fechaHasta: string;
  formato: FormatoSenapred;
  delegacionCodigo?: string | null;
  delegacionNombre?: string | null;
  eventoAtpCodigo?: string | null;
}): string {
  const partesAlcance: string[] = [];

  if (params.eventoAtpCodigo) {
    partesAlcance.push(sanitizarSlugArchivo(params.eventoAtpCodigo));
  }
  if (params.delegacionCodigo || params.delegacionNombre) {
    partesAlcance.push(
      sanitizarSlugArchivo(params.delegacionCodigo || params.delegacionNombre || "")
    );
  }

  const alcance =
    partesAlcance.filter(Boolean).join("-") || "comuna-valdivia";

  return `informe-alfa-37g-${alcance}-${params.fechaDesde}_a_${params.fechaHasta}.${params.formato}`;
}

export function formatearEstadoRecursoLegible(estado: string): string {
  const normalizado = estado.trim().toUpperCase();
  if (normalizado === "DISPONIBLE") return "Disponible";
  if (normalizado === "ASIGNADO") return "Asignado";
  if (normalizado === "EN_MANTENCION") return "En mantención";
  if (normalizado === "BAJO_STOCK") return "Bajo stock";
  if (normalizado === "NO_DISPONIBLE") return "No disponible";

  const legible = estado.trim().replace(/_/g, " ").toLowerCase();
  if (!legible) return "Desconocido";
  return legible.charAt(0).toUpperCase() + legible.slice(1);
}

export interface ContextoConsolidacionAlfa37g {
  fechaDesde: string;
  fechaHasta: string;
  formato: FormatoSenapred;
  nombreArchivo: string;
  auditoriaId: string;
  emitidoEn: Date;
  solicitante: {
    id: string;
    nombre: string;
    rol: string;
    rut?: string | null;
    email?: string | null;
    delegacionNombre?: string | null;
  };
  delegacion: DelegacionFiltroRepo | null;
  eventoAtp: EventoAtpFiltroRepo | null;
}

export function consolidarInformeAlfa37g(
  crudos: DatosCrudosAlfa37g,
  contexto: ContextoConsolidacionAlfa37g
): InformeAlfa37gConsolidado {
  // 1. Resumen Comunal de Eventos
  const porEstadoIcs = {
    reportado: 0,
    verificando: 0,
    enAtencion: 0,
    resuelto: 0,
    noAbordable: 0,
  };
  const porPrioridad = {
    critica: 0,
    alta: 0,
    media: 0,
    baja: 0,
  };
  const mapaTipologias = new Map<string, number>();
  const mapaDelegacionesEventos = new Map<
    string,
    {
      delegacionId: string | null;
      delegacionNombre: string;
      totalIncidentes: number;
      resueltos: number;
      activos: number;
    }
  >();
  const incidenteDelegacionNombre = new Map<string, string>();

  for (const inc of crudos.incidentes) {
    const estado = inc.estado.trim().toUpperCase();
    if (estado === "REPORTADO") porEstadoIcs.reportado += 1;
    else if (estado === "VERIFICANDO") porEstadoIcs.verificando += 1;
    else if (estado === "EN_ATENCION") porEstadoIcs.enAtencion += 1;
    else if (estado === "RESUELTO") porEstadoIcs.resuelto += 1;
    else if (estado === "NO_ABORDABLE") porEstadoIcs.noAbordable += 1;

    const prio = inc.prioridad.trim().toUpperCase();
    if (prio === "CRITICA") porPrioridad.critica += 1;
    else if (prio === "ALTA") porPrioridad.alta += 1;
    else if (prio === "MEDIA") porPrioridad.media += 1;
    else if (prio === "BAJA") porPrioridad.baja += 1;

    const tip = inc.tipologia.trim() || "Sin tipología";
    mapaTipologias.set(tip, (mapaTipologias.get(tip) ?? 0) + 1);

    const delNombre = inc.delegacion_nombre?.trim() || "Sin delegación asignada";
    const delClave = inc.delegacion_id ?? "__sin_delegacion__";
    incidenteDelegacionNombre.set(inc.id, delNombre);

    const actualDel = mapaDelegacionesEventos.get(delClave) ?? {
      delegacionId: inc.delegacion_id,
      delegacionNombre: delNombre,
      totalIncidentes: 0,
      resueltos: 0,
      activos: 0,
    };
    actualDel.totalIncidentes += 1;
    if (estado === "RESUELTO" || estado === "NO_ABORDABLE") {
      actualDel.resueltos += 1;
    } else {
      actualDel.activos += 1;
    }
    mapaDelegacionesEventos.set(delClave, actualDel);
  }

  // 2. Catastro de Personas, Familias y Viviendas (Regla anti-doble conteo)
  // Seleccionar el último reporte de terreno por incidente
  const ultimoReportePorIncidente = new Map<
    string,
    (typeof crudos.reportesTerrenoPorIncidente)[number]
  >();
  for (const rep of crudos.reportesTerrenoPorIncidente) {
    const previo = ultimoReportePorIncidente.get(rep.incidente_id);
    const tiempoRep = rep.creado_en.getTime();
    const tiempoPrevio = previo ? previo.creado_en.getTime() : -Infinity;
    if (
      !previo ||
      tiempoRep > tiempoPrevio ||
      (tiempoRep === tiempoPrevio && rep.version_reporte > previo.version_reporte)
    ) {
      ultimoReportePorIncidente.set(rep.incidente_id, rep);
    }
  }

  // Incidentes cubiertos por un evento de asistencia social (tienen precedencia)
  const incidentesConCasoSocial = new Set<string>();
  for (const caso of crudos.casosAsistenciaSocial) {
    if (caso.incidente_id) {
      incidentesConCasoSocial.add(caso.incidente_id);
    }
  }

  const catastro = {
    personasAfectadas: 0,
    familiasAfectadas: 0,
    ninos: 0,
    adultosMayores: 0,
    personasDiscapacitadas: 0,
    personasElectrodependientes: 0,
    mascotasAfectadas: 0,
    casosAsistenciaSocialFibe: crudos.casosAsistenciaSocial.length,
    incidentesConEvaluacionTerreno: ultimoReportePorIncidente.size,
  };

  const habitacional = {
    viviendasSinDano: 0,
    viviendasDanoMenor: 0,
    viviendasDanoMayor: 0,
    viviendasDestruidasInhabitables: 0,
  };
  const mapaHabDelegacion = new Map<string, EvaluacionHabitacionalDelegacionItem>();

  const acumularAfectacion = (
    desglose: DesgloseAfectacionExtraida,
    delegacionNombre: string
  ) => {
    catastro.personasAfectadas += desglose.personasAfectadas;
    catastro.familiasAfectadas += desglose.familiasAfectadas;
    catastro.ninos += desglose.ninos;
    catastro.adultosMayores += desglose.adultosMayores;
    catastro.personasDiscapacitadas += desglose.personasDiscapacitadas;
    catastro.personasElectrodependientes += desglose.personasElectrodependientes;
    catastro.mascotasAfectadas += desglose.mascotasAfectadas;

    habitacional.viviendasSinDano += desglose.viviendasSinDano;
    habitacional.viviendasDanoMenor += desglose.viviendasDanoMenor;
    habitacional.viviendasDanoMayor += desglose.viviendasDanoMayor;
    habitacional.viviendasDestruidasInhabitables +=
      desglose.viviendasDestruidasInhabitables;

    const totalViv =
      desglose.viviendasSinDano +
      desglose.viviendasDanoMenor +
      desglose.viviendasDanoMayor +
      desglose.viviendasDestruidasInhabitables;

    if (totalViv > 0) {
      const actual = mapaHabDelegacion.get(delegacionNombre) ?? {
        delegacionNombre,
        sinDano: 0,
        danoMenor: 0,
        danoMayor: 0,
        destruidaInhabitable: 0,
        totalEvaluadas: 0,
      };
      actual.sinDano += desglose.viviendasSinDano;
      actual.danoMenor += desglose.viviendasDanoMenor;
      actual.danoMayor += desglose.viviendasDanoMayor;
      actual.destruidaInhabitable += desglose.viviendasDestruidasInhabitables;
      actual.totalEvaluadas += totalViv;
      mapaHabDelegacion.set(delegacionNombre, actual);
    }
  };

  // Primero: casos de asistencia social (precedencia autoritativa)
  for (const caso of crudos.casosAsistenciaSocial) {
    const desglose = extraerAfectacionDesdeDetalles(
      caso.detalles_evaluacion,
      caso.personas_afectadas,
      caso.familias_afectadas
    );
    const delNombre =
      caso.delegacion_nombre?.trim() ||
      (caso.incidente_id ? incidenteDelegacionNombre.get(caso.incidente_id) : undefined) ||
      "Sin delegación asignada";
    acumularAfectacion(desglose, delNombre);
  }

  // Segundo: últimos reportes de terreno de incidentes NO cubiertos por asistencia social
  for (const [incidenteId, rep] of ultimoReportePorIncidente.entries()) {
    if (incidentesConCasoSocial.has(incidenteId)) {
      continue;
    }
    const desglose = extraerAfectacionDesdeDetalles(
      rep.detalles_evaluacion,
      rep.personas_afectadas,
      0
    );
    const delNombre =
      incidenteDelegacionNombre.get(incidenteId) || "Sin delegación asignada";
    acumularAfectacion(desglose, delNombre);
  }

  const totalViviendasConDano =
    habitacional.viviendasDanoMenor +
    habitacional.viviendasDanoMayor +
    habitacional.viviendasDestruidasInhabitables;
  const totalViviendasEvaluadas = habitacional.viviendasSinDano + totalViviendasConDano;

  // 3. Despliegue de Recursos Tácticos y Cuadrillas Movilizadas
  const mapaMisionesTipo = new Map<string, number>();
  const mapaMisionesEstado = new Map<string, number>();
  const mapaCuadrillas = new Map<
    string,
    {
      cuadrillaId: string;
      nombre: string;
      delegacionNombre: string;
      misionesAsignadas: number;
      horasHombre: number;
    }
  >();
  const patrullasUnicas = new Set<string>();
  const mapaRecursos = new Map<
    string,
    {
      recursoId: string;
      nombre: string;
      delegacionNombre: string;
      cantidadMovilizada: number;
      cantidadConsumida: number;
      estadoActual: string;
    }
  >();

  const catalogoRecursosMap = new Map(
    crudos.catalogoRecursos.map((r) => [r.id, r])
  );

  const misionesDesplegadas = crudos.misiones.filter((m) =>
    ESTADOS_MISION_DESPLEGADA.has(m.estado.trim().toUpperCase())
  );

  let totalHorasHombre = 0;

  for (const mis of misionesDesplegadas) {
    mapaMisionesTipo.set(
      mis.tipo_mision,
      (mapaMisionesTipo.get(mis.tipo_mision) ?? 0) + 1
    );
    mapaMisionesEstado.set(mis.estado, (mapaMisionesEstado.get(mis.estado) ?? 0) + 1);

    const horas = Number.isFinite(mis.horas_hombre) ? Math.max(0, mis.horas_hombre) : 0;
    totalHorasHombre += horas;

    if (mis.patrulla_id) {
      patrullasUnicas.add(mis.patrulla_id);
    }

    if (mis.cuadrilla_id) {
      const actual = mapaCuadrillas.get(mis.cuadrilla_id) ?? {
        cuadrillaId: mis.cuadrilla_id,
        nombre: mis.cuadrilla_nombre?.trim() || "Cuadrilla sin nombre",
        delegacionNombre:
          mis.cuadrilla_delegacion_nombre?.trim() || "Sin delegación",
        misionesAsignadas: 0,
        horasHombre: 0,
      };
      actual.misionesAsignadas += 1;
      actual.horasHombre = redondearDecimal(actual.horasHombre + horas, 2);
      mapaCuadrillas.set(mis.cuadrilla_id, actual);
    }

    // Materiales consumidos desde reporte_terreno (soporta camelCase recursoId y snake_case recurso_id)
    if (Array.isArray(mis.materiales_consumidos)) {
      for (const item of mis.materiales_consumidos) {
        const mat = parsearObjetoJsonSeguro(item);
        const recId =
          typeof mat.recursoId === "string"
            ? mat.recursoId
            : typeof mat.recurso_id === "string"
              ? mat.recurso_id
              : "";
        const cant = enteroNoNegativo(mat.cantidad, 0);
        if (!recId || cant <= 0) continue;

        const info = catalogoRecursosMap.get(recId);
        const nombreFallback =
          typeof mat.nombre === "string" && mat.nombre.trim()
            ? mat.nombre.trim()
            : `Recurso ${recId.slice(0, 8)}`;
        const actual = mapaRecursos.get(recId) ?? {
          recursoId: recId,
          nombre: info?.nombre || nombreFallback,
          delegacionNombre: info?.delegacion_nombre?.trim() || "Sin delegación",
          cantidadMovilizada: 0,
          cantidadConsumida: 0,
          estadoActual: info?.estado || "DISPONIBLE",
        };
        actual.cantidadConsumida += cant;
        mapaRecursos.set(recId, actual);
      }
    }
  }

  for (const rec of [
    ...crudos.recursosCuadrillas,
    ...crudos.recursosRecuperacion,
    ...crudos.recursosPrevencion,
  ]) {
    const actual = mapaRecursos.get(rec.recurso_id) ?? {
      recursoId: rec.recurso_id,
      nombre: rec.nombre,
      delegacionNombre: rec.delegacion_nombre?.trim() || "Sin delegación",
      cantidadMovilizada: 0,
      cantidadConsumida: 0,
      estadoActual: rec.estado,
    };
    actual.cantidadMovilizada += Math.max(0, rec.cantidad);
    actual.cantidadConsumida += Math.max(0, rec.cantidad_consumida ?? 0);
    mapaRecursos.set(rec.recurso_id, actual);
  }

  for (const rec of mapaRecursos.values()) {
    if (rec.cantidadMovilizada < rec.cantidadConsumida) {
      rec.cantidadMovilizada = rec.cantidadConsumida;
    }
  }

  totalHorasHombre = redondearDecimal(totalHorasHombre, 2);

  const cuadrillas = Array.from(mapaCuadrillas.values()).sort(
    (a, b) => b.misionesAsignadas - a.misionesAsignadas || a.nombre.localeCompare(b.nombre)
  );
  const recursosMovilizados = Array.from(mapaRecursos.values()).sort(
    (a, b) =>
      b.cantidadMovilizada + b.cantidadConsumida - (a.cantidadMovilizada + a.cantidadConsumida) ||
      a.nombre.localeCompare(b.nombre)
  );

  const resumenEventos = {
    totalIncidentes: crudos.incidentes.length,
    porEstadoIcs,
    porPrioridad,
    porTipologia: Array.from(mapaTipologias.entries())
      .map(([tipologia, cantidad]) => ({ tipologia, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad || a.tipologia.localeCompare(b.tipologia)),
    porDelegacion: Array.from(mapaDelegacionesEventos.values()).sort(
      (a, b) => b.totalIncidentes - a.totalIncidentes || a.delegacionNombre.localeCompare(b.delegacionNombre)
    ),
    operativosPrevencion: crudos.operativosPrevencion,
    operativosRecuperacion: crudos.operativosRecuperacion,
  };

  const evaluacionHabitacional = {
    ...habitacional,
    totalViviendasEvaluadas,
    totalViviendasConDano,
    porDelegacion: Array.from(mapaHabDelegacion.values()).sort(
      (a, b) => b.totalEvaluadas - a.totalEvaluadas || a.delegacionNombre.localeCompare(b.delegacionNombre)
    ),
  };

  const despliegueRecursos = {
    totalMisiones: misionesDesplegadas.length,
    misionesPorTipo: Array.from(mapaMisionesTipo.entries())
      .map(([tipoMision, cantidad]) => ({ tipoMision, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad),
    misionesPorEstado: Array.from(mapaMisionesEstado.entries())
      .map(([estado, cantidad]) => ({ estado, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad),
    totalPatrullasMovilizadas: patrullasUnicas.size,
    totalCuadrillasMovilizadas: cuadrillas.length,
    totalHorasHombre,
    cuadrillas,
    recursosMovilizados,
  };

  const resumenMetricas = {
    totalIncidentes: resumenEventos.totalIncidentes,
    operativosPrevencion: resumenEventos.operativosPrevencion,
    operativosRecuperacion: resumenEventos.operativosRecuperacion,
    personasAfectadas: catastro.personasAfectadas,
    familiasAfectadas: catastro.familiasAfectadas,
    viviendasConDano: totalViviendasConDano,
    viviendasDanoMenor: habitacional.viviendasDanoMenor,
    viviendasDanoMayor: habitacional.viviendasDanoMayor,
    viviendasDestruidasInhabitables: habitacional.viviendasDestruidasInhabitables,
    totalMisiones: despliegueRecursos.totalMisiones,
    totalCuadrillasMovilizadas: despliegueRecursos.totalCuadrillasMovilizadas,
    totalPatrullasMovilizadas: despliegueRecursos.totalPatrullasMovilizadas,
    totalHorasHombre,
  };

  return {
    metadatos: {
      tipoReporte: "SENAPRED_ALFA_37G",
      formato: contexto.formato,
      auditoriaId: contexto.auditoriaId,
      emitidoEnIso: contexto.emitidoEn.toISOString(),
      emitidoEnTextoChile: formatearFechaHoraChile(contexto.emitidoEn),
      nombreArchivo: contexto.nombreArchivo,
      solicitante: {
        id: contexto.solicitante.id,
        nombre: contexto.solicitante.nombre,
        rol: contexto.solicitante.rol,
        rut: contexto.solicitante.rut ?? null,
        email: contexto.solicitante.email ?? null,
        delegacionNombre: contexto.solicitante.delegacionNombre ?? null,
      },
      jurisdiccion: {
        region: "Región de Los Ríos",
        provincia: "Provincia de Valdivia",
        comuna: "Valdivia",
        organismo:
          "Ilustre Municipalidad de Valdivia — Dirección de Gestión del Riesgo de Desastres (DGRD)",
      },
      filtros: {
        fechaDesde: contexto.fechaDesde,
        fechaHasta: contexto.fechaHasta,
        delegacionId: contexto.delegacion?.id ?? null,
        delegacionNombre:
          contexto.delegacion?.nombre ?? "Todas las delegaciones comunales",
        eventoAtpId: contexto.eventoAtp?.id ?? null,
        eventoAtpCodigo: contexto.eventoAtp?.codigo ?? null,
        eventoAtpNombre: contexto.eventoAtp?.nombre ?? null,
        eventoAtpTipoAmenaza: contexto.eventoAtp?.tipo_amenaza ?? null,
        eventoAtpNivelAlerta: contexto.eventoAtp?.nivel_alerta ?? null,
      },
    },
    resumenEventos,
    catastroPersonas: catastro,
    evaluacionHabitacional,
    despliegueRecursos,
    resumenMetricas,
  };
}
