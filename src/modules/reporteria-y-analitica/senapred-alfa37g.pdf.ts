import type { InformeAlfa37gConsolidado } from "./senapred-alfa37g.schema";
import { formatearEstadoRecursoLegible } from "./senapred-alfa37g.utils";

const PAGE_WIDTH = 595; // A4 pt
const PAGE_HEIGHT = 842;
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 515 pt
const TOP_START_Y = 785;
const BOTTOM_LIMIT_Y = 58;

const COLOR_TEAL = "0.106 0.435 0.490"; // #1B6F7D
const COLOR_TEAL_DARK = "0.078 0.314 0.353"; // #14505A
const COLOR_INFO_BG = "0.878 0.949 0.945"; // #E0F2F1
const COLOR_BG_LIGHT = "0.925 0.937 0.953"; // #ECEFF3
const COLOR_BORDER = "0.800 0.824 0.851"; // #CCD2D9
const COLOR_TEXT_DARK = "0.169 0.169 0.169"; // #2B2B2B
const COLOR_TEXT_MUTED = "0.373 0.404 0.431"; // #5F676E

/**
 * Estima el ancho en puntos PDF de una cadena en Helvetica / Helvetica-Bold
 * utilizando métricas proporcionales por categoría de glifo.
 */
export function medirAnchoTextoPt(
  texto: string,
  fontSize: number,
  font: "F1" | "F2" = "F1"
): number {
  let unidades = 0;

  for (const ch of texto) {
    if ("iljI!.,:;|'·".includes(ch)) {
      unidades += 278;
    } else if ("ftr()[]/- ".includes(ch)) {
      unidades += 320;
    } else if ("mwMW@%—".includes(ch)) {
      unidades += 850;
    } else if (ch >= "A" && ch <= "Z") {
      unidades += 690;
    } else if ("ÁÉÍÓÚÜÑ".includes(ch)) {
      unidades += 700;
    } else {
      unidades += 556;
    }
  }

  const factorBold = font === "F2" ? 1.07 : 1.0;
  return (unidades / 1000) * fontSize * factorBold;
}

/**
 * Divide un texto en líneas que caben dentro de `maxWidthPt` sin truncar con "...".
 * Solo parte palabras individuales sin espacios cuando exceden el ancho completo.
 */
export function envolverTextoLineas(
  texto: string,
  maxWidthPt: number,
  fontSize: number,
  font: "F1" | "F2" = "F1"
): string[] {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (!limpio) {
    return [""];
  }

  const anchoSeguro = Math.max(24, maxWidthPt);
  const palabras = limpio.split(" ");
  const lineas: string[] = [];
  let actual = "";

  const partirPalabraLarga = (palabra: string): string[] => {
    const fragmentos: string[] = [];
    let buffer = "";
    for (const ch of palabra) {
      const candidato = buffer + ch;
      if (buffer && medirAnchoTextoPt(candidato, fontSize, font) > anchoSeguro) {
        fragmentos.push(buffer);
        buffer = ch;
      } else {
        buffer = candidato;
      }
    }
    if (buffer) {
      fragmentos.push(buffer);
    }
    return fragmentos;
  };

  for (const palabra of palabras) {
    if (medirAnchoTextoPt(palabra, fontSize, font) > anchoSeguro) {
      if (actual) {
        lineas.push(actual);
        actual = "";
      }
      const trozos = partirPalabraLarga(palabra);
      for (let i = 0; i < trozos.length - 1; i++) {
        lineas.push(trozos[i]!);
      }
      actual = trozos[trozos.length - 1] ?? "";
      continue;
    }

    const candidato = actual ? `${actual} ${palabra}` : palabra;
    if (medirAnchoTextoPt(candidato, fontSize, font) <= anchoSeguro) {
      actual = candidato;
    } else {
      if (actual) {
        lineas.push(actual);
      }
      actual = palabra;
    }
  }

  if (actual) {
    lineas.push(actual);
  }

  return lineas.length > 0 ? lineas : [""];
}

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

export type KeyValueGridRow =
  | {
      kind?: "pair";
      left: [string, string];
      right?: [string, string];
    }
  | {
      kind: "full";
      full: [string, string];
    };

interface BuilderContext {
  folioAuditoria: string;
  emitidoEnTextoChile: string;
  fechaDesde: string;
  fechaHasta: string;
}

class PdfDocumentBuilder {
  private pages: string[][] = [];
  private currentCommands: string[] = [];
  private y = TOP_START_Y;
  private readonly ctx: BuilderContext;

  constructor(ctx: BuilderContext) {
    this.ctx = ctx;
    this.startPage(true);
  }

  private startPage(esPrimera: boolean): void {
    if (this.currentCommands.length > 0) {
      this.pages.push(this.currentCommands);
    }
    this.currentCommands = [];

    if (esPrimera) {
      // Franja institucional superior
      this.drawRect(0, PAGE_HEIGHT - 58, PAGE_WIDTH, 58, COLOR_TEAL_DARK, true);
      this.drawRect(0, PAGE_HEIGHT - 61, PAGE_WIDTH, 3, COLOR_TEAL, true);
      this.drawText(
        "ILUSTRE MUNICIPALIDAD DE VALDIVIA — DGRD",
        MARGIN_LEFT,
        PAGE_HEIGHT - 23,
        10.5,
        "F2",
        "1 1 1"
      );
      this.drawText(
        "INFORME ALFA 37G — REPORTE CONSOLIDADO PARA SENAPRED",
        MARGIN_LEFT,
        PAGE_HEIGHT - 41,
        12.5,
        "F2",
        "1 1 1"
      );

      // Banda destacada con Fecha y Hora de Emisión + Período informado
      const bannerY = PAGE_HEIGHT - 91;
      this.drawRect(
        MARGIN_LEFT,
        bannerY,
        CONTENT_WIDTH,
        22,
        COLOR_INFO_BG,
        true,
        COLOR_TEAL
      );
      this.drawText(
        `FECHA DE EMISIÓN: ${this.ctx.emitidoEnTextoChile} (Hora de Chile)`,
        MARGIN_LEFT + 8,
        bannerY + 7.5,
        9,
        "F2",
        COLOR_TEAL_DARK
      );

      const textoPeriodo = `Período informado: ${this.ctx.fechaDesde} al ${this.ctx.fechaHasta}`;
      const anchoPeriodo = medirAnchoTextoPt(textoPeriodo, 8.5, "F2");
      this.drawText(
        textoPeriodo,
        MARGIN_LEFT + CONTENT_WIDTH - anchoPeriodo - 8,
        bannerY + 7.5,
        8.5,
        "F2",
        COLOR_TEAL_DARK
      );

      this.y = bannerY - 10;
    } else {
      this.drawRect(0, PAGE_HEIGHT - 34, PAGE_WIDTH, 34, COLOR_TEAL_DARK, true);
      this.drawText(
        "INFORME ALFA 37G — SENAPRED (CONTINUACIÓN)",
        MARGIN_LEFT,
        PAGE_HEIGHT - 22,
        9.5,
        "F2",
        "1 1 1"
      );
      const textoEmitido = `Emitido: ${this.ctx.emitidoEnTextoChile}`;
      const anchoEmitido = medirAnchoTextoPt(textoEmitido, 8.5, "F1");
      this.drawText(
        textoEmitido,
        MARGIN_LEFT + CONTENT_WIDTH - anchoEmitido,
        PAGE_HEIGHT - 22,
        8.5,
        "F1",
        "1 1 1"
      );
      this.y = PAGE_HEIGHT - 50;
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
    this.ensureSpace(34);
    this.y -= 6;
    this.drawRect(MARGIN_LEFT, this.y - 19, CONTENT_WIDTH, 20, COLOR_TEAL, true);
    this.drawText(title, MARGIN_LEFT + 8, this.y - 12.5, 9.5, "F2", "1 1 1");
    this.y -= 24;
  }

  drawKeyValueGrid(rows: KeyValueGridRow[]): void {
    const colWidth = CONTENT_WIDTH / 2; // 257.5 pt
    const fontSize = 8.5;
    const lineHeight = 11;
    const padX = 6;
    const labelValueGap = 8;

    let maxLeftLabelW = 0;
    let maxRightLabelW = 0;

    for (const row of rows) {
      if (row.kind === "full") continue;
      maxLeftLabelW = Math.max(
        maxLeftLabelW,
        medirAnchoTextoPt(`${row.left[0]}:`, fontSize, "F2")
      );
      if (row.right) {
        maxRightLabelW = Math.max(
          maxRightLabelW,
          medirAnchoTextoPt(`${row.right[0]}:`, fontSize, "F2")
        );
      }
    }

    const leftLabelBoxW = Math.min(maxLeftLabelW + labelValueGap, colWidth * 0.62);
    const rightLabelBoxW = Math.min(maxRightLabelW + labelValueGap, colWidth * 0.62);

    rows.forEach((row, idx) => {
      const bg = idx % 2 === 0 ? COLOR_BG_LIGHT : "1 1 1";

      if (row.kind === "full") {
        const [label, valor] = row.full;
        const labelText = `${label}:`;
        const labelW = Math.min(
          medirAnchoTextoPt(labelText, fontSize, "F2") + labelValueGap,
          165
        );
        const valMaxW = CONTENT_WIDTH - padX * 2 - labelW;
        const valLines = envolverTextoLineas(valor, valMaxW, fontSize, "F1");
        const rowH = Math.max(18, valLines.length * lineHeight + 7);

        this.ensureSpace(rowH + 2);
        this.drawRect(MARGIN_LEFT, this.y - rowH, CONTENT_WIDTH, rowH, bg, true, COLOR_BORDER);
        this.drawText(labelText, MARGIN_LEFT + padX, this.y - 12, fontSize, "F2", COLOR_TEXT_DARK);
        valLines.forEach((linea, lIdx) => {
          this.drawText(
            linea,
            MARGIN_LEFT + padX + labelW,
            this.y - 12 - lIdx * lineHeight,
            fontSize,
            "F1",
            COLOR_TEXT_DARK
          );
        });

        this.y -= rowH;
        return;
      }

      const leftLabelText = `${row.left[0]}:`;
      const leftLabelLines = envolverTextoLineas(
        leftLabelText,
        leftLabelBoxW - 4,
        fontSize,
        "F2"
      );
      const leftValMaxW = colWidth - padX * 2 - leftLabelBoxW;
      const leftValLines = envolverTextoLineas(row.left[1], leftValMaxW, fontSize, "F1");

      let rightLabelLines: string[] = [];
      let rightValLines: string[] = [];
      if (row.right) {
        const rightLabelText = `${row.right[0]}:`;
        rightLabelLines = envolverTextoLineas(
          rightLabelText,
          rightLabelBoxW - 4,
          fontSize,
          "F2"
        );
        const rightValMaxW = colWidth - padX * 2 - rightLabelBoxW;
        rightValLines = envolverTextoLineas(row.right[1], rightValMaxW, fontSize, "F1");
      }

      const maxLines = Math.max(
        leftLabelLines.length,
        leftValLines.length,
        rightLabelLines.length,
        rightValLines.length,
        1
      );
      const rowH = Math.max(18, maxLines * lineHeight + 7);

      this.ensureSpace(rowH + 2);
      this.drawRect(MARGIN_LEFT, this.y - rowH, CONTENT_WIDTH, rowH, bg, true, COLOR_BORDER);

      leftLabelLines.forEach((linea, lIdx) => {
        this.drawText(
          linea,
          MARGIN_LEFT + padX,
          this.y - 12 - lIdx * lineHeight,
          fontSize,
          "F2",
          COLOR_TEXT_DARK
        );
      });
      leftValLines.forEach((linea, lIdx) => {
        this.drawText(
          linea,
          MARGIN_LEFT + padX + leftLabelBoxW,
          this.y - 12 - lIdx * lineHeight,
          fontSize,
          "F1",
          COLOR_TEXT_DARK
        );
      });

      if (row.right) {
        this.drawLine(
          MARGIN_LEFT + colWidth,
          this.y,
          MARGIN_LEFT + colWidth,
          this.y - rowH
        );
        rightLabelLines.forEach((linea, lIdx) => {
          this.drawText(
            linea,
            MARGIN_LEFT + colWidth + padX,
            this.y - 12 - lIdx * lineHeight,
            fontSize,
            "F2",
            COLOR_TEXT_DARK
          );
        });
        rightValLines.forEach((linea, lIdx) => {
          this.drawText(
            linea,
            MARGIN_LEFT + colWidth + padX + rightLabelBoxW,
            this.y - 12 - lIdx * lineHeight,
            fontSize,
            "F1",
            COLOR_TEXT_DARK
          );
        });
      }

      this.y -= rowH;
    });

    this.y -= 8;
  }

  drawTable(
    headers: string[],
    colWidths: number[],
    rows: string[][],
    emptyMessage = "Sin registros para el período y filtros seleccionados."
  ): void {
    const fontSize = 8.5;
    const lineHeight = 11;
    const padX = 5;

    const headerLinesPorCol = headers.map((h, idx) =>
      envolverTextoLineas(h, (colWidths[idx] ?? 80) - padX * 2, fontSize, "F2")
    );
    const maxHeaderLines = Math.max(...headerLinesPorCol.map((l) => l.length), 1);
    const headerH = Math.max(19, maxHeaderLines * lineHeight + 8);

    const drawHeader = () => {
      this.ensureSpace(headerH + 20);
      this.drawRect(
        MARGIN_LEFT,
        this.y - headerH,
        CONTENT_WIDTH,
        headerH,
        COLOR_BG_LIGHT,
        true,
        COLOR_BORDER
      );
      let cursorX = MARGIN_LEFT;
      headerLinesPorCol.forEach((lines, idx) => {
        const w = colWidths[idx] ?? 80;
        lines.forEach((linea, lIdx) => {
          this.drawText(
            linea,
            cursorX + padX,
            this.y - 12 - lIdx * lineHeight,
            fontSize,
            "F2",
            COLOR_TEAL_DARK
          );
        });
        cursorX += w;
      });
      this.y -= headerH;
    };

    drawHeader();

    if (rows.length === 0) {
      const emptyLines = envolverTextoLineas(
        emptyMessage,
        CONTENT_WIDTH - padX * 2,
        fontSize,
        "F1"
      );
      const emptyH = Math.max(18, emptyLines.length * lineHeight + 7);
      this.ensureSpace(emptyH + 6);
      this.drawRect(MARGIN_LEFT, this.y - emptyH, CONTENT_WIDTH, emptyH, "1 1 1", true, COLOR_BORDER);
      emptyLines.forEach((linea, lIdx) => {
        this.drawText(
          linea,
          MARGIN_LEFT + padX,
          this.y - 12 - lIdx * lineHeight,
          fontSize,
          "F1",
          COLOR_TEXT_MUTED
        );
      });
      this.y -= emptyH + 8;
      return;
    }

    rows.forEach((row, rIdx) => {
      const cellLinesPorCol = row.map((cell, idx) =>
        envolverTextoLineas(cell, (colWidths[idx] ?? 80) - padX * 2, fontSize, "F1")
      );
      const maxLines = Math.max(...cellLinesPorCol.map((l) => l.length), 1);
      const rowH = Math.max(18, maxLines * lineHeight + 7);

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
      cellLinesPorCol.forEach((lines, idx) => {
        const w = colWidths[idx] ?? 80;
        lines.forEach((linea, lIdx) => {
          this.drawText(
            linea,
            cursorX + padX,
            this.y - 12 - lIdx * lineHeight,
            fontSize,
            "F1",
            COLOR_TEXT_DARK
          );
        });
        cursorX += w;
      });

      this.y -= rowH;
    });

    this.y -= 8;
  }

  drawNote(text: string): void {
    const lines = envolverTextoLineas(text, CONTENT_WIDTH, 8, "F1");
    const lineHeight = 11;
    const totalH = lines.length * lineHeight + 6;
    this.ensureSpace(totalH);

    lines.forEach((linea, idx) => {
      this.drawText(
        linea,
        MARGIN_LEFT,
        this.y - 10 - idx * lineHeight,
        8,
        "F1",
        COLOR_TEXT_MUTED
      );
    });
    this.y -= totalH;
  }

  build(): Buffer {
    if (this.currentCommands.length > 0) {
      this.pages.push(this.currentCommands);
    }

    const totalPages = this.pages.length;
    const finalizedStreams = this.pages.map((cmds, idx) => {
      const textoPagina = `Página ${idx + 1} de ${totalPages}`;
      const anchoPagina = medirAnchoTextoPt(textoPagina, 7.5, "F1");

      const footerCmds = [
        `${COLOR_BORDER} RG 0.6 w ${MARGIN_LEFT} 38 m ${PAGE_WIDTH - MARGIN_RIGHT} 38 l S`,
        `BT /F1 7.5 Tf ${COLOR_TEXT_MUTED} rg ${MARGIN_LEFT} 26 Td (${encodePdfWinAnsi(
          `SGRAI Valdivia · Informe Alfa 37G · Auditoría ${this.ctx.folioAuditoria}`
        )}) Tj ET`,
        `BT /F1 7.5 Tf ${COLOR_TEXT_MUTED} rg ${PAGE_WIDTH - MARGIN_RIGHT - anchoPagina} 26 Td (${encodePdfWinAnsi(
          textoPagina
        )}) Tj ET`,
      ];
      return [...cmds, ...footerCmds].join("\n");
    });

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
      const objStr = objects[id]!;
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
  const {
    metadatos,
    resumenEventos,
    catastroPersonas,
    evaluacionHabitacional,
    despliegueRecursos,
  } = informe;

  const pdf = new PdfDocumentBuilder({
    folioAuditoria: metadatos.auditoriaId,
    emitidoEnTextoChile: metadatos.emitidoEnTextoChile,
    fechaDesde: metadatos.filtros.fechaDesde,
    fechaHasta: metadatos.filtros.fechaHasta,
  });

  // SECCIÓN I
  pdf.drawSectionHeader("SECCIÓN I. IDENTIFICACIÓN Y ALCANCE TERRITORIAL (ALFA 37G)");
  pdf.drawKeyValueGrid([
    {
      left: ["Región", metadatos.jurisdiccion.region],
      right: ["Provincia", metadatos.jurisdiccion.provincia],
    },
    {
      left: ["Comuna", metadatos.jurisdiccion.comuna],
      right: ["Formato", "PDF Formal (Alfa 37G)"],
    },
    {
      left: ["Período Desde", metadatos.filtros.fechaDesde],
      right: ["Período Hasta", metadatos.filtros.fechaHasta],
    },
    {
      left: ["Delegación", metadatos.filtros.delegacionNombre],
      right: [
        "Evento ATP",
        metadatos.filtros.eventoAtpCodigo
          ? `${metadatos.filtros.eventoAtpCodigo} — ${metadatos.filtros.eventoAtpNombre ?? ""}`
          : "Consolidado general (todos)",
      ],
    },
  ]);

  // SECCIÓN II
  pdf.drawSectionHeader("SECCIÓN II. RESUMEN COMUNAL DE EVENTOS");
  pdf.drawKeyValueGrid([
    {
      left: ["Total Incidentes", String(resumenEventos.totalIncidentes)],
      right: [
        "Reportados / Verif.",
        `${resumenEventos.porEstadoIcs.reportado} / ${resumenEventos.porEstadoIcs.verificando}`,
      ],
    },
    {
      left: [
        "En Atención / Resueltos",
        `${resumenEventos.porEstadoIcs.enAtencion} / ${resumenEventos.porEstadoIcs.resuelto}`,
      ],
      right: ["No Abordables", String(resumenEventos.porEstadoIcs.noAbordable)],
    },
    {
      left: [
        "Prioridad Crítica / Alta",
        `${resumenEventos.porPrioridad.critica} / ${resumenEventos.porPrioridad.alta}`,
      ],
      right: [
        "Prioridad Media / Baja",
        `${resumenEventos.porPrioridad.media} / ${resumenEventos.porPrioridad.baja}`,
      ],
    },
    {
      left: ["Operativos Prevención", String(resumenEventos.operativosPrevencion)],
      right: ["Operativos Recuperación", String(resumenEventos.operativosRecuperacion)],
    },
  ]);

  pdf.drawTable(
    ["Tipología de Incidente", "Cantidad"],
    [420, 95],
    resumenEventos.porTipologia.map((t) => [t.tipologia, String(t.cantidad)]),
    "Sin incidentes registrados por tipología en el período."
  );

  pdf.drawTable(
    ["Delegación Municipal", "Total Incidentes", "Activos", "Resueltos / Cerrados"],
    [245, 90, 80, 100],
    resumenEventos.porDelegacion.map((d) => [
      d.delegacionNombre,
      String(d.totalIncidentes),
      String(d.activos),
      String(d.resueltos),
    ]),
    "Sin incidentes agrupados por delegación en el período."
  );

  // SECCIÓN III
  pdf.drawSectionHeader("SECCIÓN III. CATASTRO DE PERSONAS Y FAMILIAS AFECTADAS");
  pdf.drawKeyValueGrid([
    {
      left: ["Personas Afectadas", String(catastroPersonas.personasAfectadas)],
      right: ["Familias Afectadas", String(catastroPersonas.familiasAfectadas)],
    },
    {
      left: ["Niños / Niñas (<14)", String(catastroPersonas.ninos)],
      right: ["Adultos Mayores (>=65)", String(catastroPersonas.adultosMayores)],
    },
    {
      left: ["Discapacidad", String(catastroPersonas.personasDiscapacitadas)],
      right: [
        "Electrodependientes",
        String(catastroPersonas.personasElectrodependientes),
      ],
    },
    {
      left: ["Mascotas Afectadas", String(catastroPersonas.mascotasAfectadas)],
      right: [
        "Casos FIBE / Eval. Terreno",
        `${catastroPersonas.casosAsistenciaSocialFibe} / ${catastroPersonas.incidentesConEvaluacionTerreno}`,
      ],
    },
  ]);
  pdf.drawNote(
    "Nota metodológica: Cuando un incidente posee ficha de Asistencia Social (FIBE), sus cifras prevalecen sobre el reporte preliminar de terreno para evitar doble conteo."
  );

  // SECCIÓN IV
  pdf.drawSectionHeader("SECCIÓN IV. EVALUACIÓN HABITACIONAL (TAXONOMÍA SENAPRED)");
  pdf.drawKeyValueGrid([
    {
      left: ["Viviendas Sin Daño", String(evaluacionHabitacional.viviendasSinDano)],
      right: [
        "Daño Menor (Habitable)",
        String(evaluacionHabitacional.viviendasDanoMenor),
      ],
    },
    {
      left: [
        "Daño Mayor (No Hab.)",
        String(evaluacionHabitacional.viviendasDanoMayor),
      ],
      right: [
        "Destruida / Inhabitable",
        String(evaluacionHabitacional.viviendasDestruidasInhabitables),
      ],
    },
    {
      left: ["Total con Daño", String(evaluacionHabitacional.totalViviendasConDano)],
      right: [
        "Total Evaluadas",
        String(evaluacionHabitacional.totalViviendasEvaluadas),
      ],
    },
  ]);

  pdf.drawTable(
    ["Delegación", "Sin Daño", "Daño Menor", "Daño Mayor", "Destruida", "Total"],
    [185, 62, 68, 68, 72, 60],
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

  // SECCIÓN V
  pdf.drawSectionHeader("SECCIÓN V. DESPLIEGUE DE RECURSOS TÁCTICOS Y CUADRILLAS");
  pdf.drawKeyValueGrid([
    {
      left: ["Misiones Desplegadas", String(despliegueRecursos.totalMisiones)],
      right: [
        "Cuadrillas Movilizadas",
        String(despliegueRecursos.totalCuadrillasMovilizadas),
      ],
    },
    {
      left: [
        "Patrullas Movilizadas",
        String(despliegueRecursos.totalPatrullasMovilizadas),
      ],
      right: ["Horas-Hombre Totales", String(despliegueRecursos.totalHorasHombre)],
    },
  ]);

  pdf.drawTable(
    ["Cuadrilla Operativa", "Delegación", "Misiones", "Horas-Hombre"],
    [205, 165, 65, 80],
    despliegueRecursos.cuadrillas.map((c) => [
      c.nombre,
      c.delegacionNombre,
      String(c.misionesAsignadas),
      String(c.horasHombre),
    ]),
    "Sin cuadrillas movilizadas en el período."
  );

  pdf.drawTable(
    ["Recurso Logístico", "Delegación", "Movilizado", "Consumido", "Estado"],
    [180, 145, 58, 58, 74],
    despliegueRecursos.recursosMovilizados.map((r) => [
      r.nombre,
      r.delegacionNombre,
      String(r.cantidadMovilizada),
      String(r.cantidadConsumida),
      formatearEstadoRecursoLegible(r.estadoActual),
    ]),
    "Sin recursos logísticos movilizados ni consumidos en el período."
  );

  // SECCIÓN VI — DATOS DE EMISIÓN Y TRAZABILIDAD
  pdf.drawSectionHeader("SECCIÓN VI. DATOS DE EMISIÓN Y TRAZABILIDAD");
  pdf.drawKeyValueGrid([
    {
      left: ["Emitido por", metadatos.solicitante.nombre],
      right: ["RUT", metadatos.solicitante.rut || "No registrado"],
    },
    {
      left: ["Rol Institucional", metadatos.solicitante.rol],
      right: ["Correo Institucional", metadatos.solicitante.email || "No registrado"],
    },
    {
      left: [
        "Delegación del Emisor",
        metadatos.solicitante.delegacionNombre || "Nivel Central / Comunal",
      ],
      right: ["Fecha y Hora de Emisión", metadatos.emitidoEnTextoChile],
    },
    {
      kind: "full",
      full: ["Folio de Auditoría", metadatos.auditoriaId],
    },
    {
      kind: "full",
      full: ["Archivo Generado", metadatos.nombreArchivo],
    },
  ]);

  return pdf.build();
}
