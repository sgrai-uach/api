import {
  CATEGORIAS_AFECTACION_PERSONAS_SENAPRED,
  TIPOS_EVENTO_SENAPRED,
  type InformeAlfaOficialConsolidado,
} from "./senapred-alfa37g.schema";

const BOM_UTF8 = "\uFEFF";
const DELIMITADOR = ";";

/**
 * Escapa una celda según RFC 4180 y protege contra CSV Formula Injection.
 */
export function escaparCeldaCsv(
  valor: string | number | boolean | null | undefined
): string {
  if (valor === null || valor === undefined) {
    return "";
  }

  let texto = String(valor);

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

export function generarCsvInformeAlfaOficial(
  informe: InformeAlfaOficialConsolidado
): Buffer {
  const lineas: string[] = [];

  lineas.push(
    filaCsv(["INFORME ALFA - SISTEMA DE EVALUACION DE DANOS Y NECESIDADES (SENAPRED)"])
  );
  lineas.push(filaCsv(["N Informe", informe.numeroInforme]));
  lineas.push(
    filaCsv([
      "Evento ATP",
      `${informe.eventoAtp.codigo} - ${informe.eventoAtp.nombre} (${informe.eventoAtp.nivelAlerta})`,
    ])
  );
  lineas.push(filaCsv(["Folio Auditoria", informe.auditoriaId]));
  lineas.push("");

  // 1. IDENTIFICACION
  lineas.push(filaCsv(["1. IDENTIFICACION"]));
  lineas.push(filaCsv(["Region", informe.identificacion.region]));
  lineas.push(filaCsv(["Provincia", informe.identificacion.provincia]));
  lineas.push(filaCsv(["Comuna", informe.identificacion.comuna]));
  lineas.push(filaCsv(["Fuente", informe.identificacion.fuente]));
  lineas.push(filaCsv(["Contacto", informe.identificacion.contacto]));
  lineas.push("");

  // 2. OCURRENCIA DEL EVENTO
  lineas.push(filaCsv(["2. OCURRENCIA DEL EVENTO"]));
  lineas.push(filaCsv(["Fecha", informe.ocurrencia.fecha]));
  lineas.push(filaCsv(["Hora", informe.ocurrencia.hora]));
  lineas.push("");

  // 3. TIPO DE EVENTO
  lineas.push(filaCsv(["3. TIPO DE EVENTO", "Seleccionado"]));
  for (const tipo of TIPOS_EVENTO_SENAPRED) {
    lineas.push(filaCsv([tipo, informe.tipoEvento === tipo ? "X" : ""]));
  }
  if (informe.tipoEvento === "OTRO") {
    lineas.push(filaCsv(["Especificacion OTRO", informe.tipoEventoOtro || ""]));
  }
  lineas.push("");

  // 4. AFECTACION A PERSONAS
  lineas.push(
    filaCsv([
      "4. AFECTACION A PERSONAS",
      "Adultas H",
      "Adultas M",
      "NNA H",
      "NNA M",
      "Total",
    ])
  );
  let sumAH = 0;
  let sumAM = 0;
  let sumNH = 0;
  let sumNM = 0;
  let sumTot = 0;
  for (const cat of CATEGORIAS_AFECTACION_PERSONAS_SENAPRED) {
    const f = informe.afectacionPersonas[cat];
    sumAH += f.adultasH;
    sumAM += f.adultasM;
    sumNH += f.nnaH;
    sumNM += f.nnaM;
    sumTot += f.total;
    lineas.push(filaCsv([cat, f.adultasH, f.adultasM, f.nnaH, f.nnaM, f.total]));
  }
  lineas.push(filaCsv(["TOTAL GENERAL", sumAH, sumAM, sumNH, sumNM, sumTot]));
  lineas.push("");

  // 5. DANO A VIVIENDAS
  lineas.push(filaCsv(["5. DANO A VIVIENDAS", "Cantidad"]));
  lineas.push(filaCsv(["Dano Menor", informe.danoViviendas.danoMenor]));
  lineas.push(filaCsv(["Dano Mayor", informe.danoViviendas.danoMayor]));
  lineas.push(filaCsv(["Destruida", informe.danoViviendas.destruida]));
  lineas.push(
    filaCsv([
      "Total Viviendas Afectadas",
      informe.danoViviendas.danoMenor +
        informe.danoViviendas.danoMayor +
        informe.danoViviendas.destruida,
    ])
  );
  lineas.push("");

  // 6 - 9
  lineas.push(filaCsv(["6. DECISIONES (Acciones y soluciones inmediatas)", informe.decisiones]));
  lineas.push(
    filaCsv(["7. RECURSOS INVOLUCRADOS (HUMANO - MATERIAL)", informe.recursosInvolucrados])
  );
  lineas.push(filaCsv(["8. EVALUACION DE NECESIDADES", informe.evaluacionNecesidades]));
  lineas.push(filaCsv(["9. OBSERVACIONES", informe.observaciones]));
  lineas.push("");

  // 10. RESPONSABLE DEL INFORME
  lineas.push(filaCsv(["10. RESPONSABLE DEL INFORME"]));
  lineas.push(filaCsv(["Identificacion", informe.responsable.identificacion]));
  lineas.push(filaCsv(["Fecha", informe.responsable.fecha]));
  lineas.push(filaCsv(["Hora", informe.responsable.hora]));

  const contenido = `${BOM_UTF8}${lineas.join("\r\n")}\r\n`;
  return Buffer.from(contenido, "utf8");
}
