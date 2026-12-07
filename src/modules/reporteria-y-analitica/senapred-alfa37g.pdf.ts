import type { InformeAlfa37gConsolidado } from "./senapred-alfa37g.schema";

const PAGE_WIDTH = 595; // A4 pt
const PAGE_HEIGHT = 842;
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;
const TOP_START_Y = 785;
const BOTTOM_LIMIT_Y = 58;

const COLOR_TEAL = "0.106 0.435 0.490"; // #1B6F7D
const COLOR_TEAL_DARK = "0.078 0.314 0.353"; // #14505A
const COLOR_BG_LIGHT = "0.925 0.937 0.953"; // #ECEFF3
const COLOR_BORDER = "0.800 0.824 0.851"; // #CCD2D9
const COLOR_TEXT_DARK = "0.169 0.169 0.169"; // #2B2B2B
const COLOR_TEXT_MUTED = "0.373 0.404 0.431"; // #5F676E

/**
 * Convierte texto Unicode a bytes WinAnsi (CP1252) y escapa caracteres especiales PDF.
 */
function encodePdfWinAnsi(text: string): string {
  const bytes: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 32;
    if (code === 0x2013) {
      bytes.push(0x96); // –
    } else if (code === 0x2014) {
      bytes.push(0x97); // —
    } else if (code === 0x2022) {
      bytes.push(0x95); // •
    } else if (code === 0x201c || code === 0x201d) {
      bytes.push(0x22);
    } else if (code === 0x2018 || code === 0x2019) {
      bytes.push(0x27);
    } else if (code >= 0x20 && code <= 0xff) {
      if (code === 0x28 || code === 0x29 || code === 0x5c) {
        bytes.push(0x5c, code); // escapar (, ), \
      } else {
        bytes.push(code);
      }
    } else if (code === 0x0a || code === 0x0d || code === 0x09) {
      bytes.push(0x20);
    } else {
      bytes.push(0x3f); // ?
    }
  }
  return Buffer.from(bytes).toString("latin1");
}

function truncarTexto(texto: string, maxChars: number): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= maxChars) return limpio;
  return `${limpio.slice(0, Math.max(1, maxChars - 3))}...`;
}

class PdfDocumentBuilder {
  private pages: string[][] = [];
  private currentCommands: string[] = [];
  private y = TOP_START_Y;
  private readonly folioAuditoria: string;

  constructor(folioAuditoria: string) {
    this.folioAuditoria = folioAuditoria;
    this.startPage(true);
  }

  private startPage(esPrimera: boolean): void {
    if (this.currentCommands.length > 0) {
      this.pages.push(this.currentCommands);
    }
    this.currentCommands = [];

    if (esPrimera) {
      // Franja institucional superior
      this.drawRect(0, PAGE_HEIGHT - 64, PAGE_WIDTH, 64, COLOR_TEAL_DARK, true);
      this.drawRect(0, PAGE_HEIGHT - 68, PAGE_WIDTH, 4, COLOR_TEAL, true);
      this.drawText(
        "ILUSTRE MUNICIPALIDAD DE VALDIVIA — DGRD",
        MARGIN_LEFT,
        PAGE_HEIGHT - 26,
        11,
        "F2",
        "1 1 1"
      );
      this.drawText(
        "INFORME ALFA 37G — REPORTE CONSOLIDADO PARA SENAPRED",
        MARGIN_LEFT,
        PAGE_HEIGHT - 44,
        13,
        "F2",
        "1 1 1"
      );
      this.y = PAGE_HEIGHT - 86;
    } else {
      this.drawRect(0, PAGE_HEIGHT - 34, PAGE_WIDTH, 34, COLOR_TEAL_DARK, true);
      this.drawText(
        "INFORME ALFA 37G — SENAPRED (CONTINUACIÓN)",
        MARGIN_LEFT,
        PAGE_HEIGHT - 22,
        10,
        "F2",
        "1 1 1"
      );
      this.y = PAGE_HEIGHT - 54;
    }
  }

  ensureSpace(requiredHeight: number): void {
    if (this.y - requiredHeight < BOTTOM_LIMIT_Y) {
      this.startPage(false);
    }
  }

  drawRect(
    x: number,
    y: number,
    w: number,
    h: number,
    colorRgb: string,
    fill = true,
    strokeColorRgb?: string
  ): void {
    if (fill) {
      this.currentCommands.push(
        `${colorRgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
      );
    }
    if (strokeColorRgb) {
      this.currentCommands.push(
        `${strokeColorRgb} RG 0.6 w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
      );
    }
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, colorRgb = COLOR_BORDER): void {
    this.currentCommands.push(
      `${colorRgb} RG 0.6 w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  }

  drawText(
    text: string,
    x: number,
    y: number,
    fontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_TEXT_DARK
  ): void {
    const encoded = encodePdfWinAnsi(text);
    this.currentCommands.push(
      `BT /${font} ${fontSize} Tf ${colorRgb} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${encoded}) Tj ET`
    );
  }

  drawSectionHeader(title: string): void {
    this.ensureSpace(32);
    this.y -= 6;
    this.drawRect(MARGIN_LEFT, this.y - 18, CONTENT_WIDTH, 20, COLOR_TEAL, true);
    this.drawText(title, MARGIN_LEFT + 8, this.y - 12, 10, "F2", "1 1 1");
    this.y -= 26;
  }

  drawKeyValueGrid(pairs: Array<[string, string]>): void {
    const rowHeight = 16;
    const colWidth = CONTENT_WIDTH / 2;

    for (let i = 0; i < pairs.length; i += 2) {
      this.ensureSpace(rowHeight + 4);
      const left = pairs[i];
      const right = pairs[i + 1];

      this.drawRect(
        MARGIN_LEFT,
        this.y - rowHeight,
        CONTENT_WIDTH,
        rowHeight,
        i % 4 === 0 ? COLOR_BG_LIGHT : "1 1 1",
        true,
        COLOR_BORDER
      );

      if (left) {
        this.drawText(`${left[0]}:`, MARGIN_LEFT + 6, this.y - 11, 8.5, "F2", COLOR_TEXT_DARK);
        this.drawText(
          truncarTexto(left[1], 36),
          MARGIN_LEFT + 102,
          this.y - 11,
          8.5,
          "F1",
          COLOR_TEXT_DARK
        );
      }

      if (right) {
        this.drawLine(
          MARGIN_LEFT + colWidth,
          this.y,
          MARGIN_LEFT + colWidth,
          this.y - rowHeight
        );
        this.drawText(
          `${right[0]}:`,
          MARGIN_LEFT + colWidth + 6,
          this.y - 11,
          8.5,
          "F2",
          COLOR_TEXT_DARK
        );
        this.drawText(
          truncarTexto(right[1], 34),
          MARGIN_LEFT + colWidth + 102,
          this.y - 11,
          8.5,
          "F1",
          COLOR_TEXT_DARK
        );
      }

      this.y -= rowHeight;
    }
    this.y -= 6;
  }

  drawTable(
    headers: string[],
    colWidths: number[],
    rows: string[][],
    emptyMessage = "Sin registros para el período y filtros seleccionados."
  ): void {
    const headerH = 18;
    const rowH = 16;

    const drawHeader = () => {
      this.ensureSpace(headerH + rowH);
      this.drawRect(MARGIN_LEFT, this.y - headerH, CONTENT_WIDTH, headerH, COLOR_BG_LIGHT, true, COLOR_BORDER);
      let cursorX = MARGIN_LEFT;
      headers.forEach((h, idx) => {
        const w = colWidths[idx] ?? 80;
        this.drawText(truncarTexto(h, Math.floor(w / 4.8)), cursorX + 5, this.y - 12, 8.5, "F2", COLOR_TEAL_DARK);
        cursorX += w;
      });
      this.y -= headerH;
    };

    drawHeader();

    if (rows.length === 0) {
      this.ensureSpace(rowH + 6);
      this.drawRect(MARGIN_LEFT, this.y - rowH, CONTENT_WIDTH, rowH, "1 1 1", true, COLOR_BORDER);
      this.drawText(emptyMessage, MARGIN_LEFT + 6, this.y - 11, 8.5, "F1", COLOR_TEXT_MUTED);
      this.y -= rowH + 6;
      return;
    }

    rows.forEach((row, rIdx) => {
      if (this.y - rowH < BOTTOM_LIMIT_Y) {
        this.startPage(false);
        drawHeader();
      }

      this.drawRect(
        MARGIN_LEFT,
        this.y - rowH,
        CONTENT_WIDTH,
        rowH,
        rIdx % 2 === 1 ? COLOR_BG_LIGHT : "1 1 1",
        true,
        COLOR_BORDER
      );

      let cursorX = MARGIN_LEFT;
      row.forEach((cell, idx) => {
        const w = colWidths[idx] ?? 80;
        this.drawText(
          truncarTexto(cell, Math.max(8, Math.floor(w / 4.6))),
          cursorX + 5,
          this.y - 11,
          8.5,
          "F1",
          COLOR_TEXT_DARK
        );
        cursorX += w;
      });

      this.y -= rowH;
    });

    this.y -= 8;
  }

  drawNote(text: string): void {
    this.ensureSpace(20);
    this.drawText(truncarTexto(text, 108), MARGIN_LEFT, this.y - 10, 8, "F1", COLOR_TEXT_MUTED);
    this.y -= 16;
  }

  build(): Buffer {
    if (this.currentCommands.length > 0) {
      this.pages.push(this.currentCommands);
    }

    const totalPages = this.pages.length;
    const finalizedStreams = this.pages.map((cmds, idx) => {
      const footerCmds = [
        `${COLOR_BORDER} RG 0.6 w ${MARGIN_LEFT} 38 m ${PAGE_WIDTH - MARGIN_RIGHT} 38 l S`,
        `BT /F1 7.5 Tf ${COLOR_TEXT_MUTED} rg ${MARGIN_LEFT} 26 Td (${encodePdfWinAnsi(
          `SGRAI Valdivia · Informe Alfa 37G · Auditoria ${this.folioAuditoria}`
        )}) Tj ET`,
        `BT /F1 7.5 Tf ${COLOR_TEXT_MUTED} rg ${PAGE_WIDTH - MARGIN_RIGHT - 72} 26 Td (${encodePdfWinAnsi(
          `Pagina ${idx + 1} de ${totalPages}`
        )}) Tj ET`,
      ];
      return [...cmds, ...footerCmds].join("\n");
    });

    // Objetos PDF:
    // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
    // Luego pares (Page, ContentStream) por cada página
    const objects: string[] = [];
    const pageObjIds: number[] = [];

    for (let i = 0; i < totalPages; i++) {
      pageObjIds.push(5 + i * 2);
    }

    objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
    objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] /Count ${totalPages} >>\nendobj\n`;
    objects[3] =
      "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n";
    objects[4] =
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n";

    for (let i = 0; i < totalPages; i++) {
      const pageId = 5 + i * 2;
      const contentId = pageId + 1;
      const streamData = finalizedStreams[i] ?? "";
      const streamBytes = Buffer.byteLength(streamData, "latin1");

      objects[pageId] = `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`;
      objects[contentId] = `${contentId} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamData}\nendstream\nendobj\n`;
    }

    const header = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const chunks: string[] = [header];
    const offsets: number[] = [0];
    let currentOffset = Buffer.byteLength(header, "latin1");

    for (let id = 1; id < objects.length; id++) {
      const objStr = objects[id];
      offsets[id] = currentOffset;
      chunks.push(objStr);
      currentOffset += Buffer.byteLength(objStr, "latin1");
    }

    const xrefOffset = currentOffset;
    const xrefLines: string[] = [`xref\n0 ${objects.length}\n0000000000 65535 f \n`];
    for (let id = 1; id < objects.length; id++) {
      xrefLines.push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }

    const trailer = `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(xrefLines.join(""), trailer);

    return Buffer.from(chunks.join(""), "latin1");
  }
}

export function generarPdfInformeAlfa37g(
  informe: InformeAlfa37gConsolidado
): Buffer {
  const { metadatos, resumenEventos, catastroPersonas, evaluacionHabitacional, despliegueRecursos } =
    informe;

  const pdf = new PdfDocumentBuilder(metadatos.auditoriaId);

  // SECCION I
  pdf.drawSectionHeader("SECCION I. IDENTIFICACION Y ALCANCE TERRITORIAL (ALFA 37G)");
  pdf.drawKeyValueGrid([
    ["Region / Provincia", `${metadatos.jurisdiccion.region} / ${metadatos.jurisdiccion.provincia}`],
    ["Comuna", metadatos.jurisdiccion.comuna],
    ["Periodo Desde", metadatos.filtros.fechaDesde],
    ["Periodo Hasta", metadatos.filtros.fechaHasta],
    ["Delegacion", metadatos.filtros.delegacionNombre],
    [
      "Evento ATP",
      metadatos.filtros.eventoAtpCodigo
        ? `${metadatos.filtros.eventoAtpCodigo} - ${metadatos.filtros.eventoAtpNombre ?? ""}`
        : "Consolidado general (todos)",
    ],
    ["Emitido por", `${metadatos.solicitante.nombre} (${metadatos.solicitante.rol})`],
    ["Fecha Emision", metadatos.emitidoEnTextoChile],
    ["Folio Auditoria", metadatos.auditoriaId],
    ["Formato", "PDF Formal (Alfa 37G)"],
  ]);

  // SECCION II
  pdf.drawSectionHeader("SECCION II. RESUMEN COMUNAL DE EVENTOS");
  pdf.drawKeyValueGrid([
    ["Total Incidentes", String(resumenEventos.totalIncidentes)],
    ["Reportados / Verif.", `${resumenEventos.porEstadoIcs.reportado} / ${resumenEventos.porEstadoIcs.verificando}`],
    ["En Atencion / Resueltos", `${resumenEventos.porEstadoIcs.enAtencion} / ${resumenEventos.porEstadoIcs.resuelto}`],
    ["No Abordables", String(resumenEventos.porEstadoIcs.noAbordable)],
    ["Prioridad Critica / Alta", `${resumenEventos.porPrioridad.critica} / ${resumenEventos.porPrioridad.alta}`],
    ["Prioridad Media / Baja", `${resumenEventos.porPrioridad.media} / ${resumenEventos.porPrioridad.baja}`],
    ["Operativos Prevencion", String(resumenEventos.operativosPrevencion)],
    ["Operativos Recuperacion", String(resumenEventos.operativosRecuperacion)],
  ]);

  pdf.drawTable(
    ["Tipologia de Incidente", "Cantidad"],
    [395, 120],
    resumenEventos.porTipologia.map((t) => [t.tipologia, String(t.cantidad)]),
    "Sin incidentes registrados por tipología en el período."
  );

  pdf.drawTable(
    ["Delegacion Municipal", "Total Incidentes", "Activos", "Resueltos/Cerrados"],
    [235, 95, 90, 95],
    resumenEventos.porDelegacion.map((d) => [
      d.delegacionNombre,
      String(d.totalIncidentes),
      String(d.activos),
      String(d.resueltos),
    ]),
    "Sin incidentes agrupados por delegación en el período."
  );

  // SECCION III
  pdf.drawSectionHeader("SECCION III. CATASTRO DE PERSONAS Y FAMILIAS AFECTADAS");
  pdf.drawKeyValueGrid([
    ["Personas Afectadas", String(catastroPersonas.personasAfectadas)],
    ["Familias Afectadas", String(catastroPersonas.familiasAfectadas)],
    ["Ninos / Ninas (<14)", String(catastroPersonas.ninos)],
    ["Adultos Mayores (>=65)", String(catastroPersonas.adultosMayores)],
    ["Discapacidad", String(catastroPersonas.personasDiscapacitadas)],
    ["Electrodependientes", String(catastroPersonas.personasElectrodependientes)],
    ["Mascotas Afectadas", String(catastroPersonas.mascotasAfectadas)],
    ["Casos FIBE / Eval. Terreno", `${catastroPersonas.casosAsistenciaSocialFibe} / ${catastroPersonas.incidentesConEvaluacionTerreno}`],
  ]);
  pdf.drawNote(
    "Nota metodologica: Cuando un incidente posee ficha de Asistencia Social (FIBE), sus cifras prevalecen sobre el reporte preliminar de terreno para evitar doble conteo."
  );

  // SECCION IV
  pdf.drawSectionHeader("SECCION IV. EVALUACION HABITACIONAL (TAXONOMIA SENAPRED)");
  pdf.drawKeyValueGrid([
    ["Viviendas Sin Dano", String(evaluacionHabitacional.viviendasSinDano)],
    ["Dano Menor (Habitable)", String(evaluacionHabitacional.viviendasDanoMenor)],
    ["Dano Mayor (No Hab.)", String(evaluacionHabitacional.viviendasDanoMayor)],
    ["Destruida / Inhabitable", String(evaluacionHabitacional.viviendasDestruidasInhabitables)],
    ["Total con Dano", String(evaluacionHabitacional.totalViviendasConDano)],
    ["Total Evaluadas", String(evaluacionHabitacional.totalViviendasEvaluadas)],
  ]);

  pdf.drawTable(
    ["Delegacion", "Sin Dano", "Dano Menor", "Dano Mayor", "Destruida", "Total"],
    [165, 65, 75, 75, 70, 65],
    evaluacionHabitacional.porDelegacion.map((h) => [
      h.delegacionNombre,
      String(h.sinDano),
      String(h.danoMenor),
      String(h.danoMayor),
      String(h.destruidaInhabitable),
      String(h.totalEvaluadas),
    ]),
    "Sin evaluaciones habitacionales registradas en el período."
  );

  // SECCION V
  pdf.drawSectionHeader("SECCION V. DESPLIEGUE DE RECURSOS TACTICOS Y CUADRILLAS");
  pdf.drawKeyValueGrid([
    ["Misiones Desplegadas", String(despliegueRecursos.totalMisiones)],
    ["Cuadrillas Movilizadas", String(despliegueRecursos.totalCuadrillasMovilizadas)],
    ["Patrullas Movilizadas", String(despliegueRecursos.totalPatrullasMovilizadas)],
    ["Horas-Hombre Totales", String(despliegueRecursos.totalHorasHombre)],
  ]);

  pdf.drawTable(
    ["Cuadrilla Operativa", "Delegacion", "Misiones", "Horas-Hombre"],
    [205, 140, 80, 90],
    despliegueRecursos.cuadrillas.map((c) => [
      c.nombre,
      c.delegacionNombre,
      String(c.misionesAsignadas),
      String(c.horasHombre),
    ]),
    "Sin cuadrillas movilizadas en el período."
  );

  pdf.drawTable(
    ["Recurso Logistico", "Delegacion", "Movilizado", "Consumido", "Estado"],
    [185, 115, 70, 65, 80],
    despliegueRecursos.recursosMovilizados.map((r) => [
      r.nombre,
      r.delegacionNombre,
      String(r.cantidadMovilizada),
      String(r.cantidadConsumida),
      r.estadoActual,
    ]),
    "Sin recursos logísticos movilizados ni consumidos en el período."
  );

  // SECCION VI
  pdf.drawSectionHeader("SECCION VI. VALIDACION Y FIRMA INSTITUCIONAL");
  pdf.ensureSpace(74);
  pdf.drawRect(MARGIN_LEFT, pdf["y"] - 64, CONTENT_WIDTH, 60, COLOR_BG_LIGHT, true, COLOR_BORDER);
  pdf.drawText(
    "Certifico que la informacion consolidada en este Informe Alfa 37G corresponde a los registros operativos vigentes en SGRAI DGRD Valdivia.",
    MARGIN_LEFT + 8,
    pdf["y"] - 18,
    8,
    "F1",
    COLOR_TEXT_DARK
  );
  pdf.drawLine(MARGIN_LEFT + 20, pdf["y"] - 44, MARGIN_LEFT + 230, pdf["y"] - 44, COLOR_TEXT_DARK);
  pdf.drawLine(MARGIN_LEFT + 285, pdf["y"] - 44, MARGIN_LEFT + 495, pdf["y"] - 44, COLOR_TEXT_DARK);
  pdf.drawText(
    `Responsable: ${truncarTexto(metadatos.solicitante.nombre, 28)}`,
    MARGIN_LEFT + 20,
    pdf["y"] - 56,
    8,
    "F2",
    COLOR_TEXT_DARK
  );
  pdf.drawText(
    "Timbre y Recepcion SENAPRED",
    MARGIN_LEFT + 285,
    pdf["y"] - 56,
    8,
    "F2",
    COLOR_TEXT_DARK
  );

  return pdf.build();
}
