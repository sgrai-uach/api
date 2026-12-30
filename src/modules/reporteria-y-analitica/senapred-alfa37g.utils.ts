import {
  normalizarIntegrantesFamilia,
  type ClasificacionAfectacionPersonaSenapred,
} from "@/modules/shared/familia-afectada.schema";
import { ZONA_HORARIA_CHILE } from "./dashboard-estadisticas.utils";
import type {
  DatosCrudosAlfa37g,
  CuadranteFiltroRepo,
  EventoAtpFiltroRepo,
} from "./senapred-alfa37g.repository";
import {
  CATEGORIAS_AFECTACION_PERSONAS_SENAPRED,
  type BorradorInformeAlfaData,
  type CategoriaAfectacionPersonasSenapred,
  type DanoViviendasSenapred,
  type FilaAfectacionPersonas,
  type FormatoSenapred,
  type MatrizAfectacionPersonas,
  type MatrizAfectacionPersonasInput,
  type TipoEventoSenapred,
} from "./senapred-alfa37g.schema";

export const ESTADOS_MISION_DESPLEGADA = new Set([
  "DESPACHADA",
  "EN_CURSO",
  "COMPLETADA",
]);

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

export type NivelViviendaSenapredInterno =
  | "SIN_DANO"
  | "DANO_MENOR"
  | "DANO_MAYOR"
  | "DESTRUIDA";

export function normalizarNivelDanoViviendaSenapred(
  nivelFibe: string | null | undefined,
  nivelCompromiso: unknown
): NivelViviendaSenapredInterno {
  const fibeNorm = String(nivelFibe ?? "").trim().toUpperCase();
  if (fibeNorm === "NO_AFECTADA" || fibeNorm === "SIN_DANO") return "SIN_DANO";
  if (fibeNorm === "LEVE" || fibeNorm === "DANO_MENOR") return "DANO_MENOR";
  if (
    fibeNorm === "MODERADO" ||
    fibeNorm === "MAYOR_NO_HABITABLE" ||
    fibeNorm === "DANO_MAYOR"
  ) {
    return "DANO_MAYOR";
  }
  if (
    fibeNorm === "DESTRUCCION_TOTAL" ||
    fibeNorm === "GRAVE_INHABITABLE" ||
    fibeNorm === "DESTRUIDA"
  ) {
    return "DESTRUIDA";
  }

  const compNorm = String(nivelCompromiso ?? "SIN_DANO").trim().toUpperCase();
  if (compNorm === "LEVE" || compNorm === "DANO_MENOR") return "DANO_MENOR";
  if (
    compNorm === "MODERADO" ||
    compNorm === "MAYOR_NO_HABITABLE" ||
    compNorm === "DANO_MAYOR"
  ) {
    return "DANO_MAYOR";
  }
  if (
    compNorm === "GRAVE_INHABITABLE" ||
    compNorm === "DESTRUCCION_TOTAL" ||
    compNorm === "DESTRUIDA" ||
    compNorm === "INHABITABLE"
  ) {
    return "DESTRUIDA";
  }
  return "SIN_DANO";
}

export function mapearTipoAmenazaAtpASenapred(
  tipoAmenaza: string | null | undefined
): TipoEventoSenapred {
  const norm = String(tipoAmenaza ?? "").trim().toUpperCase();
  if (norm === "METEOROLOGICA" || norm === "INUNDACION" || norm === "MAREJADAS") {
    return "METEOROLOGICO";
  }
  if (norm === "REMOCION_EN_MASA") {
    return "REMOCION_EN_MASA";
  }
  if (norm === "INCENDIO_FORESTAL") {
    return "INCENDIO_FORESTAL";
  }
  if (norm === "SISMICA") {
    return "SISMO";
  }
  return "OTRO";
}

export function crearMatrizAfectacionVacia(): MatrizAfectacionPersonas {
  const filaVacia = (): FilaAfectacionPersonas => ({
    adultasH: 0,
    adultasM: 0,
    nnaH: 0,
    nnaM: 0,
    total: 0,
  });

  return {
    AFECTADAS: filaVacia(),
    AISLADAS: filaVacia(),
    ALBERGADAS: filaVacia(),
    DAMNIFICADAS: filaVacia(),
    DAMNIFICADAS_LABORALES: filaVacia(),
    DESAPARECIDAS: filaVacia(),
    EVACUADAS: filaVacia(),
    EXTRAVIADAS: filaVacia(),
    FALLECIDAS: filaVacia(),
    LESIONADAS: filaVacia(),
  };
}

export function normalizarMatrizAfectacionPersonas(
  input: MatrizAfectacionPersonasInput
): MatrizAfectacionPersonas {
  const matriz = crearMatrizAfectacionVacia();

  for (const cat of CATEGORIAS_AFECTACION_PERSONAS_SENAPRED) {
    const f = input[cat];
    const adultasH = enteroNoNegativo(f?.adultasH, 0);
    const adultasM = enteroNoNegativo(f?.adultasM, 0);
    const nnaH = enteroNoNegativo(f?.nnaH, 0);
    const nnaM = enteroNoNegativo(f?.nnaM, 0);
    matriz[cat] = {
      adultasH,
      adultasM,
      nnaH,
      nnaM,
      total: adultasH + adultasM + nnaH + nnaM,
    };
  }

  return matriz;
}

export interface ExtraccionAfectacionAlfa {
  matriz: MatrizAfectacionPersonas;
  danoViviendas: DanoViviendasSenapred;
  personasTotal: number;
  personasDesagregadasAuto: number;
  personasSinDesgloseSexoEdad: number;
  ninosTotal: number;
  personasEnViviendaDanoMenor: number;
  personasEnViviendaDanoMayorODestruida: number;
}

function sumarViviendaSenapred(
  dano: DanoViviendasSenapred,
  nivel: NivelViviendaSenapredInterno,
  cantidad: number
): void {
  if (cantidad <= 0) return;
  if (nivel === "DANO_MENOR") dano.danoMenor += cantidad;
  else if (nivel === "DANO_MAYOR") dano.danoMayor += cantidad;
  else if (nivel === "DESTRUIDA") dano.destruida += cantidad;
}

function categoriaPorDefectoSegunVivienda(
  nivel: NivelViviendaSenapredInterno
): CategoriaAfectacionPersonasSenapred {
  return nivel === "DANO_MAYOR" || nivel === "DESTRUIDA"
    ? "DAMNIFICADAS"
    : "AFECTADAS";
}

export function extraerAfectacionInformeAlfa(
  detallesEvaluacion: unknown,
  nivelDanoFibe: string | null | undefined,
  personasFallback = 0,
  familiasFallback = 0
): ExtraccionAfectacionAlfa {
  const obj = parsearObjetoJsonSeguro(detallesEvaluacion);
  const familiasRaw = Array.isArray(obj.familias) ? obj.familias : null;

  if (
    (!familiasRaw || familiasRaw.length === 0) &&
    obj.evaluacionPrioridadPrevia &&
    !nivelDanoFibe
  ) {
    const previaObj = parsearObjetoJsonSeguro(obj.evaluacionPrioridadPrevia);
    if (
      (Array.isArray(previaObj.familias) && previaObj.familias.length > 0) ||
      previaObj.nivelCompromisoVivienda !== undefined ||
      previaObj.nivel_compromiso_vivienda !== undefined
    ) {
      return extraerAfectacionInformeAlfa(
        { ...previaObj, evaluacionPrioridadPrevia: undefined },
        nivelDanoFibe,
        personasFallback,
        familiasFallback
      );
    }
  }

  const matriz = crearMatrizAfectacionVacia();
  const danoViviendas: DanoViviendasSenapred = {
    danoMenor: 0,
    danoMayor: 0,
    destruida: 0,
  };
  let personasTotal = 0;
  let personasDesagregadasAuto = 0;
  let personasSinDesgloseSexoEdad = 0;
  let ninosTotal = 0;
  let personasEnViviendaDanoMenor = 0;
  let personasEnViviendaDanoMayorODestruida = 0;

  if (familiasRaw && familiasRaw.length > 0) {
    const nivelRaiz = normalizarNivelDanoViviendaSenapred(
      nivelDanoFibe,
      obj.nivelCompromisoVivienda ?? obj.nivel_compromiso_vivienda
    );

    for (const item of familiasRaw) {
      const fam = parsearObjetoJsonSeguro(item);
      const nivelFam = nivelDanoFibe
        ? normalizarNivelDanoViviendaSenapred(nivelDanoFibe, null)
        : fam.nivelCompromisoVivienda ?? fam.nivel_compromiso_vivienda
          ? normalizarNivelDanoViviendaSenapred(
              null,
              fam.nivelCompromisoVivienda ?? fam.nivel_compromiso_vivienda
            )
          : nivelRaiz;

      sumarViviendaSenapred(danoViviendas, nivelFam, 1);

      const integrantes = normalizarIntegrantesFamilia(fam.integrantes);
      if (integrantes.length > 0) {
        const catDefault = categoriaPorDefectoSegunVivienda(nivelFam);
        for (const intg of integrantes) {
          const cat: ClasificacionAfectacionPersonaSenapred =
            intg.clasificacionSenapred ?? catDefault;
          const esNna = intg.edad < 18;
          if (esNna) {
            ninosTotal += 1;
            if (intg.sexo === "H") matriz[cat].nnaH += 1;
            else matriz[cat].nnaM += 1;
          } else {
            if (intg.sexo === "H") matriz[cat].adultasH += 1;
            else matriz[cat].adultasM += 1;
          }
          matriz[cat].total += 1;
          personasTotal += 1;
          personasDesagregadasAuto += 1;
          if (nivelFam === "DANO_MAYOR" || nivelFam === "DESTRUIDA") {
            personasEnViviendaDanoMayorODestruida += 1;
          } else {
            personasEnViviendaDanoMenor += 1;
          }
        }
      } else {
        const persFam = enteroNoNegativo(
          fam.nucleoFamiliarTotal ?? fam.nucleo_familiar_total,
          0
        );
        const ninosFam = enteroNoNegativo(fam.cantidadNinos ?? fam.cantidad_ninos, 0);
        personasTotal += persFam;
        personasSinDesgloseSexoEdad += persFam;
        ninosTotal += ninosFam;
        if (nivelFam === "DANO_MAYOR" || nivelFam === "DESTRUIDA") {
          personasEnViviendaDanoMayorODestruida += persFam;
        } else {
          personasEnViviendaDanoMenor += persFam;
        }
      }
    }

    if (personasTotal === 0 && personasFallback > 0) {
      const fb = enteroNoNegativo(personasFallback, 0);
      personasTotal = fb;
      personasSinDesgloseSexoEdad = fb;
      if (nivelRaiz === "DANO_MAYOR" || nivelRaiz === "DESTRUIDA") {
        personasEnViviendaDanoMayorODestruida = fb;
      } else {
        personasEnViviendaDanoMenor = fb;
      }
    }

    return {
      matriz,
      danoViviendas,
      personasTotal,
      personasDesagregadasAuto,
      personasSinDesgloseSexoEdad,
      ninosTotal,
      personasEnViviendaDanoMenor,
      personasEnViviendaDanoMayorODestruida,
    };
  }

  const personas = enteroNoNegativo(
    obj.nucleoFamiliarTotal ??
      obj.nucleo_familiar_total ??
      obj.personasAfectadas ??
      obj.personas_afectadas,
    enteroNoNegativo(personasFallback, 0)
  );
  const familias = enteroNoNegativo(
    obj.familiasAfectadas ?? obj.familias_afectadas,
    enteroNoNegativo(familiasFallback, personas > 0 ? 1 : 0)
  );
  const viviendas = enteroNoNegativo(
    obj.viviendasAfectadas ?? obj.viviendas_afectadas,
    familias > 0 ? familias : personas > 0 ? 1 : 0
  );
  const nivel = normalizarNivelDanoViviendaSenapred(
    nivelDanoFibe,
    obj.nivelCompromisoVivienda ?? obj.nivel_compromiso_vivienda
  );

  sumarViviendaSenapred(danoViviendas, nivel, viviendas);
  personasTotal = personas;
  personasSinDesgloseSexoEdad = personas;
  ninosTotal = enteroNoNegativo(obj.cantidadNinos ?? obj.cantidad_ninos, 0);
  if (nivel === "DANO_MAYOR" || nivel === "DESTRUIDA") {
    personasEnViviendaDanoMayorODestruida = personas;
  } else {
    personasEnViviendaDanoMenor = personas;
  }

  return {
    matriz,
    danoViviendas,
    personasTotal,
    personasDesagregadasAuto,
    personasSinDesgloseSexoEdad,
    ninosTotal,
    personasEnViviendaDanoMenor,
    personasEnViviendaDanoMayorODestruida,
  };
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

export function formatearFechaCortaChile(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("es-CL", {
    timeZone: ZONA_HORARIA_CHILE,
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).formatToParts(fecha);
  const dia = Number(partes.find((p) => p.type === "day")?.value ?? "1");
  const mes = Number(partes.find((p) => p.type === "month")?.value ?? "1");
  const anio = partes.find((p) => p.type === "year")?.value ?? "2026";
  return `${dia}/${mes}/${anio}`;
}

export function formatearHora24hSinSufijoChile(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("es-CL", {
    timeZone: ZONA_HORARIA_CHILE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    hourCycle: "h23",
  }).formatToParts(fecha);
  const hora = partes.find((p) => p.type === "hour")?.value ?? "00";
  const min = partes.find((p) => p.type === "minute")?.value ?? "00";
  return `${hora}:${min}`;
}

export function formatearHoraAmPmChile(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA_CHILE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(fecha);
  const hora = partes.find((p) => p.type === "hour")?.value ?? "12";
  const min = partes.find((p) => p.type === "minute")?.value ?? "00";
  const periodo = (partes.find((p) => p.type === "dayPeriod")?.value ?? "AM").toUpperCase();
  return `${hora}:${min} ${periodo}`;
}

export function formatearHora24hChile(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("es-CL", {
    timeZone: ZONA_HORARIA_CHILE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(fecha);
  const hora = partes.find((p) => p.type === "hour")?.value ?? "00";
  const min = partes.find((p) => p.type === "minute")?.value ?? "00";
  return `${hora}:${min} hr`;
}

export function obtenerAnioChile(fecha: Date): number {
  const anio = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA_CHILE,
    year: "numeric",
  }).format(fecha);
  const parsed = Number(anio);
  return Number.isFinite(parsed) && parsed >= 2020 ? parsed : fecha.getUTCFullYear();
}

export function extraerCorrelativoDesdeNumeroInforme(
  numeroInforme: string,
  anioFallback: number
): { correlativoAnual: number | null; anioInforme: number } {
  const limpio = numeroInforme.trim();
  const match = /^(\d{1,6})\s*[A-Za-z]?\/(\d{4})$/.exec(limpio);
  if (match) {
    return {
      correlativoAnual: Number(match[1]),
      anioInforme: Number(match[2]),
    };
  }
  const soloNum = /^(\d{1,6})\b/.exec(limpio);
  return {
    correlativoAnual: soloNum ? Number(soloNum[1]) : null,
    anioInforme: anioFallback,
  };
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

export function construirNombreArchivoInformeAlfa(params: {
  numeroInforme: string;
  eventoAtpCodigo: string;
  formato: FormatoSenapred;
}): string {
  const numSlug = sanitizarSlugArchivo(params.numeroInforme) || "borrador";
  const atpSlug = sanitizarSlugArchivo(params.eventoAtpCodigo) || "atp";
  return `informe-alfa-${numSlug}-${atpSlug}.${params.formato}`;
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

function formatearNivelAlertaLegible(nivel: string): string {
  const norm = nivel.trim().toUpperCase();
  if (norm === "AMARILLA") return "Alerta Amarilla";
  if (norm === "ROJA") return "Alerta Roja";
  if (norm === "VERDE") return "Alerta Verde";
  return `Alerta ${nivel}`;
}

export interface ContextoBorradorInformeAlfa {
  eventoAtp: EventoAtpFiltroRepo;
  cuadrante: CuadranteFiltroRepo | null;
  fechaDesde: string | null;
  fechaHasta: string | null;
  correlativoSugerido: number;
  ahora: Date;
  solicitante: {
    id: string;
    nombre: string;
    rol: string;
    telefono?: string | null;
  };
}

export function construirBorradorInformeAlfa(
  crudos: DatosCrudosAlfa37g,
  contexto: ContextoBorradorInformeAlfa
): BorradorInformeAlfaData {
  // 1. Último reporte de terreno por incidente
  const ultimoReportePorIncidente = new Map<
    string,
    (typeof crudos.reportesTerrenoPorIncidente)[number]
  >();
  for (const rep of crudos.reportesTerrenoPorIncidente) {
    const previo = ultimoReportePorIncidente.get(rep.incidente_id);
    const tRep = rep.creado_en.getTime();
    const tPrev = previo ? previo.creado_en.getTime() : -Infinity;
    if (
      !previo ||
      tRep > tPrev ||
      (tRep === tPrev && rep.version_reporte > previo.version_reporte)
    ) {
      ultimoReportePorIncidente.set(rep.incidente_id, rep);
    }
  }

  // 2. Anti-doble conteo: asistencia social prevalece sobre reporte_terreno por incidente_id
  const incidentesConCasoSocial = new Set<string>();
  for (const caso of crudos.casosAsistenciaSocial) {
    if (caso.incidente_id) {
      incidentesConCasoSocial.add(caso.incidente_id);
    }
  }

  const matrizTotal = crearMatrizAfectacionVacia();
  const danoViviendasTotal: DanoViviendasSenapred = {
    danoMenor: 0,
    danoMayor: 0,
    destruida: 0,
  };
  let personasTotalSgrai = 0;
  let personasDesagregadasAuto = 0;
  let personasSinDesgloseSexoEdad = 0;
  let ninosTotalSgrai = 0;
  let personasEnViviendaDanoMenor = 0;
  let personasEnViviendaDanoMayorODestruida = 0;

  const acumularExtraccion = (ext: ExtraccionAfectacionAlfa) => {
    for (const cat of CATEGORIAS_AFECTACION_PERSONAS_SENAPRED) {
      matrizTotal[cat].adultasH += ext.matriz[cat].adultasH;
      matrizTotal[cat].adultasM += ext.matriz[cat].adultasM;
      matrizTotal[cat].nnaH += ext.matriz[cat].nnaH;
      matrizTotal[cat].nnaM += ext.matriz[cat].nnaM;
      matrizTotal[cat].total += ext.matriz[cat].total;
    }
    danoViviendasTotal.danoMenor += ext.danoViviendas.danoMenor;
    danoViviendasTotal.danoMayor += ext.danoViviendas.danoMayor;
    danoViviendasTotal.destruida += ext.danoViviendas.destruida;

    personasTotalSgrai += ext.personasTotal;
    personasDesagregadasAuto += ext.personasDesagregadasAuto;
    personasSinDesgloseSexoEdad += ext.personasSinDesgloseSexoEdad;
    ninosTotalSgrai += ext.ninosTotal;
    personasEnViviendaDanoMenor += ext.personasEnViviendaDanoMenor;
    personasEnViviendaDanoMayorODestruida += ext.personasEnViviendaDanoMayorODestruida;
  };

  for (const caso of crudos.casosAsistenciaSocial) {
    acumularExtraccion(
      extraerAfectacionInformeAlfa(
        caso.detalles_evaluacion,
        caso.nivel_dano_vivienda,
        caso.personas_afectadas,
        caso.familias_afectadas
      )
    );
  }

  for (const [incidenteId, rep] of ultimoReportePorIncidente.entries()) {
    if (incidentesConCasoSocial.has(incidenteId)) continue;
    acumularExtraccion(
      extraerAfectacionInformeAlfa(
        rep.detalles_evaluacion,
        null,
        rep.personas_afectadas,
        0
      )
    );
  }

  // 3. Misiones, cuadrillas, patrullas, asistentes sociales y recursos
  const misionesDesplegadas = crudos.misiones.filter((m) =>
    ESTADOS_MISION_DESPLEGADA.has(m.estado.trim().toUpperCase())
  );
  const cuadrillasNombres = new Set<string>();
  const patrullasUnicas = new Set<string>();
  const asistentesUnicos = new Set<string>();

  for (const mis of misionesDesplegadas) {
    if (mis.patrulla_id) patrullasUnicas.add(mis.patrulla_id);
    if (mis.cuadrilla_nombre?.trim()) cuadrillasNombres.add(mis.cuadrilla_nombre.trim());
  }

  let casosFibeRegistrados = 0;
  let casosFibePendientes = 0;
  const fechasFibe: Date[] = [];

  for (const caso of crudos.casosAsistenciaSocial) {
    if (caso.asistente_social_id) asistentesUnicos.add(caso.asistente_social_id);
    if (caso.folio_fibe?.trim()) {
      casosFibeRegistrados += 1;
      if (caso.fibe_registrada_en) fechasFibe.push(caso.fibe_registrada_en);
    } else {
      casosFibePendientes += 1;
    }
  }

  const recursosNombres = new Set<string>();
  for (const rec of [
    ...crudos.recursosCuadrillas,
    ...crudos.recursosRecuperacion,
    ...crudos.recursosPrevencion,
  ]) {
    if (rec.nombre?.trim()) recursosNombres.add(rec.nombre.trim());
  }

  const catalogoPorId = new Map(
    crudos.catalogoRecursos.map((r) => [r.id, r.nombre])
  );
  for (const mis of misionesDesplegadas) {
    let mats: unknown = mis.materiales_consumidos;
    if (typeof mats === "string") {
      try {
        mats = JSON.parse(mats);
      } catch {
        mats = [];
      }
    }
    if (!Array.isArray(mats)) continue;
    for (const item of mats) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const mat = item as Record<string, unknown>;
      const recId =
        typeof mat.recursoId === "string"
          ? mat.recursoId
          : typeof mat.recurso_id === "string"
            ? mat.recurso_id
            : "";
      const nombre =
        (recId ? catalogoPorId.get(recId) : undefined)?.trim() ||
        (typeof mat.nombre === "string" ? mat.nombre.trim() : "");
      if (nombre) {
        recursosNombres.add(nombre);
      }
    }
  }

  // 4. Redacción automática de Secciones 6, 7, 8 y 9
  const accionesSet = new Set<string>();
  for (const rep of ultimoReportePorIncidente.values()) {
    const acc = rep.acciones_realizadas?.trim();
    if (acc) accionesSet.add(acc);
  }

  const partesDecisiones: string[] = [];
  if (misionesDesplegadas.length > 0 || crudos.incidentes.length > 0) {
    partesDecisiones.push(
      `Despliegue de equipos en terreno atendiendo ${crudos.incidentes.length} incidente(s) vinculado(s) al evento`
    );
  }
  if (accionesSet.size > 0) {
    partesDecisiones.push(Array.from(accionesSet).slice(0, 3).join("; "));
  }
  if (crudos.operativosPrevencion > 0 || crudos.operativosRecuperacion > 0) {
    partesDecisiones.push(
      `operativos de prevención (${crudos.operativosPrevencion}) y recuperación (${crudos.operativosRecuperacion}) en sectores críticos`
    );
  }
  if (crudos.casosAsistenciaSocial.length > 0) {
    partesDecisiones.push(
      `despliegue de trabajadoras sociales para levantamiento de ficha FIBE (${crudos.casosAsistenciaSocial.length} caso(s))`
    );
  }
  const decisiones =
    partesDecisiones.length > 0
      ? `${partesDecisiones.join(", ")}.`
      : "Monitoreo preventivo y coordinación de equipos municipales en terreno.";

  const partesRecursos: string[] = [];
  if (cuadrillasNombres.size > 0) {
    partesRecursos.push(
      `Cuadrillas municipales operarias en terreno (${Array.from(cuadrillasNombres).slice(0, 4).join(", ")})`
    );
  }
  if (patrullasUnicas.size > 0) {
    partesRecursos.push(`${patrullasUnicas.size} patrulla(s) verificadora(s)`);
  }
  if (asistentesUnicos.size > 0) {
    partesRecursos.push(`${asistentesUnicos.size} asistente(s) social(es)`);
  }
  if (recursosNombres.size > 0) {
    partesRecursos.push(
      `equipamiento y recursos: ${Array.from(recursosNombres).slice(0, 6).join(", ")}`
    );
  }
  const recursosInvolucrados =
    partesRecursos.length > 0
      ? `${partesRecursos.join(", ")}.`
      : "Personal municipal DGRD y unidades operativas disponibles.";

  const apoyosSet = new Set<string>();
  for (const rep of ultimoReportePorIncidente.values()) {
    const det = rep.detalle_apoyo_requerido?.trim();
    if (det) apoyosSet.add(det);
  }
  const evaluacionNecesidades =
    apoyosSet.size > 0 ? Array.from(apoyosSet).slice(0, 4).join(" / ") : "";

  const totalViviendasAfectadas =
    danoViviendasTotal.danoMenor +
    danoViviendasTotal.danoMayor +
    danoViviendasTotal.destruida;
  const alertaTexto = formatearNivelAlertaLegible(contexto.eventoAtp.nivel_alerta);
  let textoFibe = "";
  if (fechasFibe.length > 0) {
    fechasFibe.sort((a, b) => a.getTime() - b.getTime());
    const minF = formatearFechaCortaChile(fechasFibe[0]!);
    const maxF = formatearFechaCortaChile(fechasFibe[fechasFibe.length - 1]!);
    const rangoFibe = minF === maxF ? `día ${minF}` : `días ${minF} al ${maxF}`;
    textoFibe = `, conforme a información FIBE ${rangoFibe}`;
    if (casosFibePendientes > 0) {
      textoFibe += `, quedando ${casosFibePendientes} caso(s) FIBE pendiente(s)`;
    }
  } else if (casosFibePendientes > 0) {
    textoFibe = `, con ${casosFibePendientes} caso(s) FIBE pendiente(s) de registro`;
  }
  const observaciones = `${alertaTexto} ${contexto.eventoAtp.nombre} en la comuna de Valdivia, viviendas afectadas ${totalViviendasAfectadas}${textoFibe}.`;

  // 5. Correlativo e Identificación
  const anioInforme = obtenerAnioChile(contexto.ahora);
  const correlativoSugerido = Math.max(1, contexto.correlativoSugerido);
  const numeroInformeSugerido = `${correlativoSugerido} A/${anioInforme}`;
  const contacto = contexto.solicitante.telefono?.trim()
    ? `${contexto.solicitante.nombre} - ${contexto.solicitante.telefono.trim()}`
    : contexto.solicitante.nombre;

  return {
    eventoAtp: {
      id: contexto.eventoAtp.id,
      codigo: contexto.eventoAtp.codigo,
      nombre: contexto.eventoAtp.nombre,
      descripcion: contexto.eventoAtp.descripcion,
      tipoAmenaza: contexto.eventoAtp.tipo_amenaza,
      nivelAlerta: contexto.eventoAtp.nivel_alerta,
      estado: contexto.eventoAtp.estado,
      fechaInicio: contexto.eventoAtp.fecha_inicio.toISOString(),
      fechaTermino: contexto.eventoAtp.fecha_termino.toISOString(),
    },
    filtros: {
      cuadranteId: contexto.cuadrante?.id ?? null,
      cuadranteNombre:
        contexto.cuadrante?.nombre ?? "Todos los cuadrantes comunales",
      fechaDesde: contexto.fechaDesde,
      fechaHasta: contexto.fechaHasta,
    },
    numeroInformeSugerido,
    correlativoSugerido,
    anioInforme,
    identificacion: {
      region: "De Los Ríos",
      provincia: "Valdivia",
      comuna: "Valdivia",
      fuente: "Dirección de Gestión de Riesgos de Desastres - Municipalidad de Valdivia",
      contacto,
    },
    ocurrencia: {
      fecha: formatearFechaCortaChile(contexto.eventoAtp.fecha_inicio),
      hora: formatearHora24hSinSufijoChile(contexto.eventoAtp.fecha_inicio),
    },
    tipoEvento: mapearTipoAmenazaAtpASenapred(contexto.eventoAtp.tipo_amenaza),
    tipoEventoOtro:
      mapearTipoAmenazaAtpASenapred(contexto.eventoAtp.tipo_amenaza) === "OTRO"
        ? contexto.eventoAtp.nombre
        : null,
    afectacionPersonas: matrizTotal,
    danoViviendas: danoViviendasTotal,
    decisiones,
    recursosInvolucrados,
    evaluacionNecesidades,
    observaciones,
    responsable: {
      identificacion: contexto.solicitante.nombre,
      fecha: formatearFechaCortaChile(contexto.ahora),
      hora: formatearHora24hChile(contexto.ahora),
    },
    referenciaSgrai: {
      totalIncidentes: crudos.incidentes.length,
      casosAsistenciaSocial: crudos.casosAsistenciaSocial.length,
      casosFibeRegistrados,
      casosFibePendientes,
      personasTotalSgrai,
      personasDesagregadasAuto,
      personasSinDesgloseSexoEdad,
      ninosTotalSgrai,
      personasEnViviendaDanoMenor,
      personasEnViviendaDanoMayorODestruida,
      cuadrillasMovilizadas: cuadrillasNombres.size,
      patrullasMovilizadas: patrullasUnicas.size,
      asistentesSocialesMovilizados: asistentesUnicos.size,
      operativosPrevencion: crudos.operativosPrevencion,
      operativosRecuperacion: crudos.operativosRecuperacion,
    },
  };
}
