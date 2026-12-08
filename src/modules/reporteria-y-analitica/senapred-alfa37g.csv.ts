import type { InformeAlfa37gConsolidado } from "./senapred-alfa37g.schema";
import { formatearEstadoRecursoLegible } from "./senapred-alfa37g.utils";

const BOM_UTF8 = "\uFEFF";
const DELIMITADOR = ";";

/**
 * Escapa una celda según RFC 4180 y protege contra CSV Formula Injection.
 */
export function escaparCeldaCsv(valor: string | number | boolean | null | undefined): string {
  if (valor === null || valor === undefined) {
    return "";
  }

  let texto = String(valor);

  // Mitigación CSV Formula Injection
  if (typeof valor === "string" && /^[=+\-@\t\r]/.test(texto)) {
    texto = `'${texto}`;
  }

  if (
    texto.includes(DELIMITADOR) ||
    texto.includes('"') ||
    texto.includes("\n") ||
    texto.includes("\r")
  ) {
    return `"${texto.replace(/"/g, '""')}"`;
  }

  return texto;
}

function filaCsv(celdas: Array<string | number | boolean | null | undefined>): string {
  return celdas.map(escaparCeldaCsv).join(DELIMITADOR);
}

export function generarCsvInformeAlfa37g(
  informe: InformeAlfa37gConsolidado
): Buffer {
  const {
    metadatos,
    resumenEventos,
    catastroPersonas,
    evaluacionHabitacional,
    despliegueRecursos,
  } = informe;

  const lineas: string[] = [];

  lineas.push(filaCsv(["INFORME ALFA 37G - SENAPRED (DGRD ILUSTRE MUNICIPALIDAD DE VALDIVIA)"]));
  lineas.push("");

  // SECCION I
  lineas.push(filaCsv(["SECCION I - IDENTIFICACION Y ALCANCE"]));
  lineas.push(filaCsv(["Campo", "Valor"]));
  lineas.push(filaCsv(["Fecha y Hora de Emision (Chile)", metadatos.emitidoEnTextoChile]));
  lineas.push(filaCsv(["Region", metadatos.jurisdiccion.region]));
  lineas.push(filaCsv(["Provincia", metadatos.jurisdiccion.provincia]));
  lineas.push(filaCsv(["Comuna", metadatos.jurisdiccion.comuna]));
  lineas.push(filaCsv(["Organismo", metadatos.jurisdiccion.organismo]));
  lineas.push(filaCsv(["Fecha Desde", metadatos.filtros.fechaDesde]));
  lineas.push(filaCsv(["Fecha Hasta", metadatos.filtros.fechaHasta]));
  lineas.push(filaCsv(["Delegacion Municipal", metadatos.filtros.delegacionNombre]));
  lineas.push(
    filaCsv([
      "Evento ATP Asociado",
      metadatos.filtros.eventoAtpCodigo
        ? `${metadatos.filtros.eventoAtpCodigo} - ${metadatos.filtros.eventoAtpNombre ?? ""}`
        : "Consolidado general (todos)",
    ])
  );
  lineas.push(
    filaCsv(["Solicitante", `${metadatos.solicitante.nombre} (${metadatos.solicitante.rol})`])
  );
  lineas.push(filaCsv(["Fecha Emision (Chile)", metadatos.emitidoEnTextoChile]));
  lineas.push(filaCsv(["Folio Auditoria", metadatos.auditoriaId]));
  lineas.push("");

  // SECCION II
  lineas.push(filaCsv(["SECCION II - RESUMEN COMUNAL DE EVENTOS"]));
  lineas.push(filaCsv(["Indicador", "Cantidad"]));
  lineas.push(filaCsv(["Total Incidentes", resumenEventos.totalIncidentes]));
  lineas.push(filaCsv(["Estado REPORTADO", resumenEventos.porEstadoIcs.reportado]));
  lineas.push(filaCsv(["Estado VERIFICANDO", resumenEventos.porEstadoIcs.verificando]));
  lineas.push(filaCsv(["Estado EN_ATENCION", resumenEventos.porEstadoIcs.enAtencion]));
  lineas.push(filaCsv(["Estado RESUELTO", resumenEventos.porEstadoIcs.resuelto]));
  lineas.push(filaCsv(["Estado NO_ABORDABLE", resumenEventos.porEstadoIcs.noAbordable]));
  lineas.push(filaCsv(["Prioridad CRITICA", resumenEventos.porPrioridad.critica]));
  lineas.push(filaCsv(["Prioridad ALTA", resumenEventos.porPrioridad.alta]));
  lineas.push(filaCsv(["Prioridad MEDIA", resumenEventos.porPrioridad.media]));
  lineas.push(filaCsv(["Prioridad BAJA", resumenEventos.porPrioridad.baja]));
  lineas.push(filaCsv(["Operativos de Prevencion", resumenEventos.operativosPrevencion]));
  lineas.push(filaCsv(["Operativos de Recuperacion", resumenEventos.operativosRecuperacion]));
  lineas.push("");

  lineas.push(filaCsv(["DESGLOSE POR TIPOLOGIA DE INCIDENTE", "Cantidad"]));
  for (const tip of resumenEventos.porTipologia) {
    lineas.push(filaCsv([tip.tipologia, tip.cantidad]));
  }
  lineas.push("");

  lineas.push(
    filaCsv(["DESGLOSE DE EVENTOS POR DELEGACION", "Total Incidentes", "Activos", "Resueltos/Cerrados"])
  );
  for (const del of resumenEventos.porDelegacion) {
    lineas.push(filaCsv([del.delegacionNombre, del.totalIncidentes, del.activos, del.resueltos]));
  }
  lineas.push("");

  // SECCION III
  lineas.push(filaCsv(["SECCION III - CATASTRO DE PERSONAS Y FAMILIAS AFECTADAS"]));
  lineas.push(filaCsv(["Variable Demografica / Social", "Cantidad"]));
  lineas.push(filaCsv(["Personas Afectadas", catastroPersonas.personasAfectadas]));
  lineas.push(filaCsv(["Familias Afectadas", catastroPersonas.familiasAfectadas]));
  lineas.push(filaCsv(["Ninos y Ninas (<14)", catastroPersonas.ninos]));
  lineas.push(filaCsv(["Adultos Mayores (>=65)", catastroPersonas.adultosMayores]));
  lineas.push(filaCsv(["Personas con Discapacidad", catastroPersonas.personasDiscapacitadas]));
  lineas.push(filaCsv(["Personas Electrodependientes", catastroPersonas.personasElectrodependientes]));
  lineas.push(filaCsv(["Mascotas Afectadas", catastroPersonas.mascotasAfectadas]));
  lineas.push(filaCsv(["Casos Asistencia Social / FIBE", catastroPersonas.casosAsistenciaSocialFibe]));
  lineas.push(filaCsv(["Incidentes con Evaluacion en Terreno", catastroPersonas.incidentesConEvaluacionTerreno]));
  lineas.push("");

  // SECCION IV
  lineas.push(filaCsv(["SECCION IV - EVALUACION HABITACIONAL (TAXONOMIA SENAPRED)"]));
  lineas.push(filaCsv(["Categoria Habitacional", "Cantidad Viviendas"]));
  lineas.push(filaCsv(["Sin Dano", evaluacionHabitacional.viviendasSinDano]));
  lineas.push(filaCsv(["Dano Menor (Habitable)", evaluacionHabitacional.viviendasDanoMenor]));
  lineas.push(filaCsv(["Dano Mayor (No Habitable)", evaluacionHabitacional.viviendasDanoMayor]));
  lineas.push(filaCsv(["Destruida / Inhabitable", evaluacionHabitacional.viviendasDestruidasInhabitables]));
  lineas.push(filaCsv(["Total Viviendas con Dano", evaluacionHabitacional.totalViviendasConDano]));
  lineas.push(filaCsv(["Total Viviendas Evaluadas", evaluacionHabitacional.totalViviendasEvaluadas]));
  lineas.push("");

  lineas.push(
    filaCsv(["VIVIENDAS POR DELEGACION", "Sin Dano", "Dano Menor", "Dano Mayor", "Destruida/Inhabitable", "Total"])
  );
  for (const h of evaluacionHabitacional.porDelegacion) {
    lineas.push(
      filaCsv([
        h.delegacionNombre,
        h.sinDano,
        h.danoMenor,
        h.danoMayor,
        h.destruidaInhabitable,
        h.totalEvaluadas,
      ])
    );
  }
  lineas.push("");

  // SECCION V
  lineas.push(filaCsv(["SECCION V - DESPLIEGUE DE RECURSOS TACTICOS Y CUADRILLAS MOVILIZADAS"]));
  lineas.push(filaCsv(["Resumen Operativo", "Cantidad"]));
  lineas.push(filaCsv(["Total Misiones Desplegadas", despliegueRecursos.totalMisiones]));
  lineas.push(filaCsv(["Cuadrillas Movilizadas", despliegueRecursos.totalCuadrillasMovilizadas]));
  lineas.push(filaCsv(["Patrullas Verificadoras Movilizadas", despliegueRecursos.totalPatrullasMovilizadas]));
  lineas.push(filaCsv(["Horas-Hombre Totales", despliegueRecursos.totalHorasHombre]));
  lineas.push("");

  lineas.push(filaCsv(["CUADRILLAS MOVILIZADAS", "Delegacion", "Misiones", "Horas-Hombre"]));
  for (const c of despliegueRecursos.cuadrillas) {
    lineas.push(filaCsv([c.nombre, c.delegacionNombre, c.misionesAsignadas, c.horasHombre]));
  }
  lineas.push("");

  lineas.push(
    filaCsv(["RECURSOS LOGISTICOS MOVILIZADOS Y CONSUMIDOS", "Delegacion", "Cantidad Movilizada", "Cantidad Consumida", "Estado Actual"])
  );
  for (const r of despliegueRecursos.recursosMovilizados) {
    lineas.push(
      filaCsv([
        r.nombre,
        r.delegacionNombre,
        r.cantidadMovilizada,
        r.cantidadConsumida,
        formatearEstadoRecursoLegible(r.estadoActual),
      ])
    );
  }
  lineas.push("");

  // SECCION VI
  lineas.push(filaCsv(["SECCION VI - DATOS DE EMISION Y TRAZABILIDAD"]));
  lineas.push(filaCsv(["Emitido por", metadatos.solicitante.nombre]));
  lineas.push(filaCsv(["RUT Emisor", metadatos.solicitante.rut || "No registrado"]));
  lineas.push(filaCsv(["Rol Institucional", metadatos.solicitante.rol]));
  lineas.push(filaCsv(["Correo Institucional", metadatos.solicitante.email || "No registrado"]));
  lineas.push(
    filaCsv([
      "Delegacion del Emisor",
      metadatos.solicitante.delegacionNombre || "Nivel Central / Comunal",
    ])
  );
  lineas.push(filaCsv(["Fecha y Hora de Emision (Chile)", metadatos.emitidoEnTextoChile]));
  lineas.push(filaCsv(["Folio Auditoria", metadatos.auditoriaId]));
  lineas.push(filaCsv(["Nombre Archivo", metadatos.nombreArchivo]));
  lineas.push(filaCsv(["Timestamp ISO", metadatos.emitidoEnIso]));

  const contenido = `${BOM_UTF8}${lineas.join("\r\n")}\r\n`;
  return Buffer.from(contenido, "utf8");
}
