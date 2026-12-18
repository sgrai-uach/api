import fs from "node:fs";
import path from "node:path";
import type {
  CategoriaAfectacionPersonasSenapred,
  InformeAlfaOficialConsolidado,
  TipoEventoSenapred,
} from "./senapred-alfa37g.schema";

const PAGE_WIDTH = 842; // A4 Landscape pt
const PAGE_HEIGHT = 595;

const FRAME_LEFT = 22;
const FRAME_RIGHT = 820;
const FRAME_TOP = 576;
const FRAME_BOTTOM = 24;
const FRAME_WIDTH = FRAME_RIGHT - FRAME_LEFT; // 798 pt

const COLOR_BLACK = "0 0 0";
const COLOR_MUTED = "0.35 0.35 0.35";

const ETIQUETAS_TIPO_EVENTO_COL1: ReadonlyArray<{
  clave: TipoEventoSenapred;
  etiqueta: string;
}> = [
  { clave: "ACCIDENTE_MINERO", etiqueta: "ACCIDENTE MINERO" },
  { clave: "ACCIDENTE_MEDIO_DE_TRANSPORTE", etiqueta: "ACCIDENTE MEDIO DE TRANSPORTE" },
  {
    clave: "ACCIDENTE_CON_MATERIALES_PELIGROSOS",
    etiqueta: "ACCIDENTE CON MATERIALES PELIGROSOS",
  },
  { clave: "ACCIDENTE_RECREACIONAL", etiqueta: "ACCIDENTE RECREACIONAL" },
  {
    clave: "ACCIDENTE_DE_INFRAESTRUCTURA_POR_COLAPSO",
    etiqueta: "ACCIDENTE DE INFRAESTRUCTURA POR COLAPSO",
  },
  { clave: "ACTIVIDAD_VOLCANICA", etiqueta: "ACTIVIDAD VOLCÁNICA" },
  { clave: "BIOLOGICO", etiqueta: "BIOLÓGICO" },
  { clave: "DEFICIT_HIDRICO", etiqueta: "DÉFICIT HÍDRICO" },
  { clave: "INCENDIO_ESTRUCTURAL", etiqueta: "INCENDIO ESTRUCTURAL" },
  { clave: "INCENDIO_FORESTAL", etiqueta: "INCENDIO FORESTAL" },
];

const ETIQUETAS_TIPO_EVENTO_COL2: ReadonlyArray<{
  clave: TipoEventoSenapred;
  etiqueta: string;
}> = [
  {
    clave: "INACCESIBILIDAD_AL_AGUA_POTABLE",
    etiqueta: "INACCESIBILIDAD AL AGUA POTABLE",
  },
  {
    clave: "INTERRUPCION_DE_SERVICIO_DE_AGUA_POTABLE",
    etiqueta: "INTERRUPCIÓN DE SERVICIO DE AGUA POTABLE",
  },
  {
    clave: "INTERRUPCION_DE_SERVICIO_BASICO",
    etiqueta: "INTERRUPCIÓN DE SERVICIO BÁSICO",
  },
  {
    clave: "INTERRUPCION_DE_CONECTIVIDAD",
    etiqueta: "INTERRUPCIÓN DE CONECTIVIDAD",
  },
  { clave: "METEOROLOGICO", etiqueta: "METEOROLÓGICO" },
  { clave: "REMOCION_EN_MASA", etiqueta: "REMOCIÓN EN MASA" },
  { clave: "SISMO", etiqueta: "SISMO" },
  { clave: "TSUNAMI", etiqueta: "TSUNAMI" },
  { clave: "VACIAMIENTO_DE_LAGO", etiqueta: "VACIAMIENTO DE LAGO" },
];

const FILAS_AFECTACION_PERSONAS: ReadonlyArray<{
  clave: CategoriaAfectacionPersonasSenapred;
  etiqueta: string;
}> = [
  { clave: "AFECTADAS", etiqueta: "AFECTADAS" },
  { clave: "AISLADAS", etiqueta: "AISLADAS" },
  { clave: "ALBERGADAS", etiqueta: "ALBERGADAS" },
  { clave: "DAMNIFICADAS", etiqueta: "DAMNIFICADAS" },
  { clave: "DAMNIFICADAS_LABORALES", etiqueta: "DAMNIFICADAS LABORALES" },
  { clave: "DESAPARECIDAS", etiqueta: "DESAPARECIDAS" },
  { clave: "EVACUADAS", etiqueta: "EVACUADAS" },
  { clave: "EXTRAVIADAS", etiqueta: "EXTRAVIADAS" },
  { clave: "FALLECIDAS", etiqueta: "FALLECIDAS" },
  { clave: "LESIONADAS", etiqueta: "LESIONADAS" },
];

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

export function envolverTextoLineas(
  texto: string,
  maxWidthPt: number,
  fontSize: number,
  font: "F1" | "F2" = "F1"
): string[] {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (!limpio) {
    return [];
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
    if (buffer) fragmentos.push(buffer);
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
      if (actual) lineas.push(actual);
      actual = palabra;
    }
  }

  if (actual) lineas.push(actual);
  return lineas;
}

function encodePdfWinAnsi(text: string): string {
  const bytes: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 32;
    if (code === 0x2013) bytes.push(0x96);
    else if (code === 0x2014) bytes.push(0x97);
    else if (code === 0x2022) bytes.push(0x95);
    else if (code === 0x201c || code === 0x201d) bytes.push(0x22);
    else if (code === 0x2018 || code === 0x2019) bytes.push(0x27);
    else if (code >= 0x20 && code <= 0xff) {
      if (code === 0x28 || code === 0x29 || code === 0x5c) {
        bytes.push(0x5c, code);
      } else {
        bytes.push(code);
      }
    } else if (code === 0x0a || code === 0x0d || code === 0x09) {
      bytes.push(0x20);
    } else {
      bytes.push(0x3f);
    }
  }
  return Buffer.from(bytes).toString("latin1");
}

interface JpegAsset {
  bytes: Buffer;
  width: number;
  height: number;
}

function leerDimensionesJpeg(buffer: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1]!;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return { width, height };
    }
    const len = buffer.readUInt16BE(offset + 2);
    offset += 2 + len;
  }
  return { width: 330, height: 299 };
}

function cargarLogoSenapredJpeg(): JpegAsset | null {
  const candidatos = [
    path.join(
      process.cwd(),
      "src/modules/reporteria-y-analitica/assets/senapred-logo-color.jpg"
    ),
    path.join(
      process.cwd(),
      "api/src/modules/reporteria-y-analitica/assets/senapred-logo-color.jpg"
    ),
  ];

  for (const ruta of candidatos) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ ruta)) {
        const bytes = fs.readFileSync(/*turbopackIgnore: true*/ ruta);
        const { width, height } = leerDimensionesJpeg(bytes);
        return { bytes, width, height };
      }
    } catch {
      // continuar con siguiente candidato
    }
  }
  return null;
}

class LandscapeAlfaPdfCanvas {
  private cmds: string[] = [];

  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    lineWidth = 0.7,
    fillRgb?: string,
    strokeRgb = COLOR_BLACK
  ): void {
    if (fillRgb) {
      this.cmds.push(
        `${fillRgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
      );
    }
    if (lineWidth > 0) {
      this.cmds.push(
        `${strokeRgb} RG ${lineWidth.toFixed(2)} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(
          2
        )} ${h.toFixed(2)} re S`
      );
    }
  }

  line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    lineWidth = 0.7,
    strokeRgb = COLOR_BLACK
  ): void {
    this.cmds.push(
      `${strokeRgb} RG ${lineWidth.toFixed(2)} w ${x1.toFixed(2)} ${y1.toFixed(
        2
      )} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  }

  text(
    texto: string,
    x: number,
    y: number,
    fontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_BLACK
  ): void {
    if (!texto) return;
    const encoded = encodePdfWinAnsi(texto);
    this.cmds.push(
      `BT /${font} ${fontSize.toFixed(2)} Tf ${colorRgb} rg ${x.toFixed(2)} ${y.toFixed(
        2
      )} Td (${encoded}) Tj ET`
    );
  }

  textCentered(
    texto: string,
    centerX: number,
    y: number,
    fontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_BLACK
  ): void {
    if (!texto) return;
    const w = medirAnchoTextoPt(texto, fontSize, font);
    this.text(texto, centerX - w / 2, y, fontSize, font, colorRgb);
  }

  textFittedCentered(
    texto: string,
    x: number,
    width: number,
    y: number,
    baseFontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_BLACK
  ): void {
    if (!texto) return;
    let size = baseFontSize;
    const maxW = Math.max(20, width - 4);
    while (size > 5.8 && medirAnchoTextoPt(texto, size, font) > maxW) {
      size -= 0.4;
    }
    this.textCentered(texto, x + width / 2, y, size, font, colorRgb);
  }

  textFittedLeft(
    texto: string,
    x: number,
    maxWidth: number,
    y: number,
    baseFontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_BLACK
  ): void {
    if (!texto) return;
    let size = baseFontSize;
    const limite = Math.max(20, maxWidth);
    while (size > 5.6 && medirAnchoTextoPt(texto, size, font) > limite) {
      size -= 0.3;
    }
    this.text(texto, x, y, size, font, colorRgb);
  }

  image(name: string, x: number, y: number, w: number, h: number): void {
    this.cmds.push(
      `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /${name} Do Q`
    );
  }

  drawRuledParagraph(
    texto: string,
    x: number,
    topLineY: number,
    width: number,
    lineSpacing: number,
    numLines: number,
    centerLines = true
  ): void {
    for (let i = 0; i < numLines; i++) {
      const ly = topLineY - i * lineSpacing;
      this.line(x, ly, x + width, ly, 0.65);
    }

    const limpio = texto.replace(/\s+/g, " ").trim();
    if (!limpio) return;

    let fontSize = 8.4;
    let lineas = envolverTextoLineas(limpio, width - 8, fontSize, "F1");
    while (lineas.length > numLines && fontSize > 5.2) {
      fontSize -= 0.4;
      lineas = envolverTextoLineas(limpio, width - 8, fontSize, "F1");
    }

    const visibles = lineas.slice(0, numLines);
    if (lineas.length > numLines && visibles.length > 0) {
      const ultima = visibles[visibles.length - 1]!;
      visibles[visibles.length - 1] =
        ultima.length > 3 ? `${ultima.slice(0, ultima.length - 3)}...` : `${ultima}...`;
    }
    visibles.forEach((linea, idx) => {
      const textY = topLineY - idx * lineSpacing + 2.5;
      if (centerLines) {
        this.textCentered(linea, x + width / 2, textY, fontSize, "F1");
      } else {
        this.text(linea, x + 2, textY, fontSize, "F1");
      }
    });
  }

  buildBuffer(logo: JpegAsset | null): Buffer {
    const contentStream = this.cmds.join("\n");
    const contentBytes = Buffer.from(contentStream, "latin1");

    const objs: Buffer[] = [];
    objs[1] = Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1");
    objs[2] = Buffer.from("2 0 obj\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\nendobj\n", "latin1");
    objs[3] = Buffer.from(
      "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
      "latin1"
    );
    objs[4] = Buffer.from(
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
      "latin1"
    );

    const xobjectResource = logo ? " /XObject << /Im1 7 0 R >>" : "";
    objs[5] = Buffer.from(
      `5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjectResource} >> /Contents 6 0 R >>\nendobj\n`,
      "latin1"
    );
    objs[6] = Buffer.concat([
      Buffer.from(`6 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`, "latin1"),
      contentBytes,
      Buffer.from("\nendstream\nendobj\n", "latin1"),
    ]);

    if (logo) {
      objs[7] = Buffer.concat([
        Buffer.from(
          `7 0 obj\n<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>\nstream\n`,
          "latin1"
        ),
        logo.bytes,
        Buffer.from("\nendstream\nendobj\n", "latin1"),
      ]);
    }

    const header = Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1");
    const chunks: Buffer[] = [header];
    const offsets: number[] = [0];
    let offset = header.length;

    for (let id = 1; id < objs.length; id++) {
      const objBuf = objs[id]!;
      offsets[id] = offset;
      chunks.push(objBuf);
      offset += objBuf.length;
    }

    const xrefOffset = offset;
    const xrefLines = [`xref\n0 ${objs.length}\n0000000000 65535 f \n`];
    for (let id = 1; id < objs.length; id++) {
      xrefLines.push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }
    const trailer = `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(Buffer.from(xrefLines.join("") + trailer, "latin1"));

    return Buffer.concat(chunks);
  }
}

export function generarPdfInformeAlfaOficial(
  informe: InformeAlfaOficialConsolidado
): Buffer {
  const c = new LandscapeAlfaPdfCanvas();
  const logo = cargarLogoSenapredJpeg();

  // Marco exterior completo del formulario
  c.rect(FRAME_LEFT, FRAME_BOTTOM, FRAME_WIDTH, FRAME_TOP - FRAME_BOTTOM, 1.2);

  // =========================================================================
  // ENCABEZADO: Logo SENAPRED + INFORME ALFA + Título + N° [ 36 A/2026 ]
  // =========================================================================
  if (logo) {
    c.image("Im1", FRAME_LEFT + 6, 514, 58, 53);
  } else {
    c.rect(FRAME_LEFT + 6, 514, 28, 53, 0, "0.00 0.32 0.65");
    c.rect(FRAME_LEFT + 34, 514, 30, 53, 0, "0.84 0.17 0.12");
    c.text("SENAPRED", FRAME_LEFT + 36, 556, 5.2, "F2", "1 1 1");
  }

  c.text("INFORME ALFA", 98, 554, 11.5, "F2");
  c.textCentered("SISTEMA DE EVALUACIÓN DE DAÑOS Y NECESIDADES", 412, 554, 12.2, "F2");

  c.text("N°", 648, 553, 10.5, "F2");
  c.rect(666, 543, 146, 25, 0.9);
  c.textFittedCentered(informe.numeroInforme, 666, 146, 551, 10.5, "F2");

  // =========================================================================
  // 1. IDENTIFICACIÓN
  // =========================================================================
  c.text("1. IDENTIFICACIÓN:", 98, 534, 9.2, "F2");

  // Fila 1: REGIÓN | PROVINCIA | COMUNA
  c.text("REGIÓN:", 220, 534, 8.0, "F2");
  c.line(258, 531, 392, 531, 0.65);
  c.textFittedCentered(informe.identificacion.region, 258, 134, 534, 8.5, "F1");

  c.text("PROVINCIA:", 398, 534, 8.0, "F2");
  c.line(448, 531, 610, 531, 0.65);
  c.textFittedCentered(informe.identificacion.provincia, 448, 162, 534, 8.5, "F1");

  c.text("COMUNA:", 624, 534, 8.0, "F2");
  c.line(666, 531, 812, 531, 0.65);
  c.textFittedCentered(informe.identificacion.comuna, 666, 146, 534, 8.5, "F1");

  // Fila 2: FUENTE | CONTACTO
  c.text("FUENTE:", 220, 517, 8.0, "F2");
  c.line(258, 514, 610, 514, 0.65);
  c.textFittedCentered(informe.identificacion.fuente, 258, 352, 517, 8.3, "F1");

  c.text("CONTACTO:", 616, 517, 8.0, "F2");
  c.line(666, 514, 812, 514, 0.65);
  c.textFittedCentered(informe.identificacion.contacto, 666, 146, 517, 8.3, "F2");

  // =========================================================================
  // 2. OCURRENCIA DEL EVENTO
  // =========================================================================
  c.text("2. OCURRENCIA DEL EVENTO:", 30, 496, 9.2, "F2");

  c.text("FECHA:", 60, 478, 8.0, "F2");
  c.line(94, 475, 162, 475, 0.65);
  c.textFittedCentered(informe.ocurrencia.fecha, 94, 68, 478, 8.8, "F2");

  c.text("HORA:", 178, 478, 8.0, "F2");
  c.line(208, 475, 272, 475, 0.65);
  c.textFittedCentered(informe.ocurrencia.hora, 208, 64, 478, 8.8, "F2");

  // =========================================================================
  // BANDA CENTRAL: 3. TIPO DE EVENTO | 4. AFECTACIÓN A PERSONAS | 5. DAÑO A VIVIENDAS
  // =========================================================================
  // 3. TIPO DE EVENTO
  c.text("3. TIPO DE EVENTO:", 30, 454, 9.2, "F2");

  const boxSize = 14.5;
  const rowStep = 16.5;
  const startTipoY = 426;

  // Subcolumna 1
  const col1LabelX = 30;
  const col1BoxX = 200;
  ETIQUETAS_TIPO_EVENTO_COL1.forEach((item, idx) => {
    const boxY = startTipoY - idx * rowStep;
    c.textFittedLeft(item.etiqueta, col1LabelX, col1BoxX - col1LabelX - 4, boxY + 4, 6.7, "F2");
    c.rect(col1BoxX, boxY, boxSize, boxSize, 0.7);
    if (informe.tipoEvento === item.clave) {
      c.textCentered("X", col1BoxX + boxSize / 2, boxY + 4, 9.0, "F2");
    }
  });

  // OTRO al pie de subcolumna 1
  const otroY = startTipoY - ETIQUETAS_TIPO_EVENTO_COL1.length * rowStep + 2;
  c.text("OTRO:", col1LabelX, otroY + 2, 6.8, "F2");
  c.line(86, otroY, 214, otroY, 0.65);
  if (informe.tipoEvento === "OTRO" && informe.tipoEventoOtro) {
    c.textFittedCentered(informe.tipoEventoOtro, 86, 128, otroY + 2.5, 7.5, "F2");
  }

  // Subcolumna 2
  const col2LabelX = 224;
  const col2BoxX = 396;
  ETIQUETAS_TIPO_EVENTO_COL2.forEach((item, idx) => {
    const boxY = startTipoY - idx * rowStep;
    c.textFittedLeft(item.etiqueta, col2LabelX, col2BoxX - col2LabelX - 4, boxY + 4, 6.7, "F2");
    c.rect(col2BoxX, boxY, boxSize, boxSize, 0.7);
    if (informe.tipoEvento === item.clave) {
      c.textCentered("X", col2BoxX + boxSize / 2, boxY + 4, 9.0, "F2");
    }
  });

  // 4. AFECTACIÓN A PERSONAS
  const sec4X = 420;
  c.text("4. AFECTACIÓN A PERSONAS:", sec4X, 454, 9.2, "F2");

  const catColW = 96;
  const numColW = 34;
  const tablaX = sec4X + catColW; // 516
  const tablaW = numColW * 5; // 170
  const hdrTopY = 446;
  const hdrH1 = 15;
  const hdrH2 = 15;

  // Cabeceras ADULTAS | NNA* | TOTAL
  c.rect(tablaX, hdrTopY - hdrH1, numColW * 2, hdrH1, 0.75);
  c.textCentered("ADULTAS", tablaX + numColW, hdrTopY - 11, 7.5, "F2");

  c.rect(tablaX + numColW * 2, hdrTopY - hdrH1, numColW * 2, hdrH1, 0.75);
  c.textCentered("NNA*", tablaX + numColW * 3, hdrTopY - 11, 7.5, "F2");

  c.rect(tablaX + numColW * 4, hdrTopY - (hdrH1 + hdrH2), numColW, hdrH1 + hdrH2, 0.75);
  c.textCentered("TOTAL", tablaX + numColW * 4.5, hdrTopY - 18, 7.5, "F2");

  // Subcabeceras H | M | H | M
  const subHdrY = hdrTopY - hdrH1 - hdrH2;
  c.rect(tablaX, subHdrY, numColW, hdrH2, 0.75);
  c.textCentered("H", tablaX + numColW * 0.5, subHdrY + 4, 7.5, "F2");
  c.rect(tablaX + numColW, subHdrY, numColW, hdrH2, 0.75);
  c.textCentered("M", tablaX + numColW * 1.5, subHdrY + 4, 7.5, "F2");
  c.rect(tablaX + numColW * 2, subHdrY, numColW, hdrH2, 0.75);
  c.textCentered("H", tablaX + numColW * 2.5, subHdrY + 4, 7.5, "F2");
  c.rect(tablaX + numColW * 3, subHdrY, numColW, hdrH2, 0.75);
  c.textCentered("M", tablaX + numColW * 3.5, subHdrY + 4, 7.5, "F2");

  const filaH = 16.0;
  FILAS_AFECTACION_PERSONAS.forEach((filaMeta, idx) => {
    const rowY = subHdrY - (idx + 1) * filaH;
    c.textFittedLeft(filaMeta.etiqueta, sec4X, catColW - 4, rowY + 4.5, 6.7, "F2");

    for (let col = 0; col < 5; col++) {
      c.rect(tablaX + col * numColW, rowY, numColW, filaH, 0.65);
    }

    const filaData = informe.afectacionPersonas[filaMeta.clave];
    if (filaData.total > 0) {
      const vals = [
        filaData.adultasH,
        filaData.adultasM,
        filaData.nnaH,
        filaData.nnaM,
        filaData.total,
      ];
      vals.forEach((v, colIdx) => {
        c.textCentered(
          String(v),
          tablaX + colIdx * numColW + numColW / 2,
          rowY + 4.5,
          8.2,
          "F1"
        );
      });
    }
  });

  const notaSec4Y = subHdrY - FILAS_AFECTACION_PERSONAS.length * filaH - 9;
  c.textCentered(
    "CONSIDERAR SOLO UNA CLASIFICACIÓN POR PERSONA // SE DEBE DESAGREGAR POR SEXO // *NNA: NIÑO, NIÑA O ADOLESCENTE",
    sec4X + (catColW + tablaW) / 2 - 12,
    notaSec4Y,
    4.9,
    "F1"
  );

  // 5. DAÑO A VIVIENDAS
  const sec5X = 696;
  c.text("5. DAÑO A VIVIENDAS:", sec5X, 454, 9.2, "F2");

  const vivRows: Array<{ label: string; valor: number }> = [
    { label: "DAÑO MENOR", valor: informe.danoViviendas.danoMenor },
    { label: "DAÑO MAYOR", valor: informe.danoViviendas.danoMayor },
    { label: "DESTRUIDA", valor: informe.danoViviendas.destruida },
  ];
  const vivBoxX = 768;
  const vivBoxW = 44;
  const vivBoxH = 16.5;
  vivRows.forEach((item, idx) => {
    const vy = 426 - idx * 17.0;
    c.text(item.label, sec5X, vy + 4.5, 7.0, "F2");
    c.rect(vivBoxX, vy, vivBoxW, vivBoxH, 0.75);
    c.textCentered(String(item.valor), vivBoxX + vivBoxW / 2, vy + 4.5, 8.5, "F2");
  });

  // =========================================================================
  // DIVISOR HORIZONTAL GRUESO
  // =========================================================================
  const divY = 238;
  c.line(FRAME_LEFT, divY, FRAME_RIGHT, divY, 1.6);

  // =========================================================================
  // 6. DECISIONES: Acciones y soluciones inmediatas
  // =========================================================================
  c.text("6. DECISIONES: Acciones y soluciones inmediatas", 28, 224, 9.0, "F2");
  c.text(
    "¿Cuáles son las medidas o acciones operativas de respuesta que se han realizado? // ¿Cuáles son las medidas o acciones operativas de respuesta que se llevarán a cabo o que se requieren implementar?",
    28,
    212,
    6.4,
    "F1"
  );
  c.drawRuledParagraph(informe.decisiones, 28, 195, FRAME_WIDTH - 14, 16, 2, true);

  // =========================================================================
  // BLOQUE INFERIOR (2 COLUMNAS): 7 & 9 IZQUIERDA | 8 & 10 DERECHA
  // =========================================================================
  const leftX = 28;
  const leftW = 468;
  const rightX = 528;
  const rightW = 284;

  // 7. RECURSOS INVOLUCRADOS (HUMANO - MATERIAL)
  c.text("7. RECURSOS INVOLUCRADOS (HUMANO - MATERIAL):", leftX, 152, 9.0, "F2");
  c.drawRuledParagraph(informe.recursosInvolucrados, leftX, 134, leftW, 17, 3, true);

  // 8. EVALUACIÓN DE NECESIDADES
  c.text("8. EVALUACIÓN DE NECESIDADES:", rightX, 152, 9.0, "F2");
  c.drawRuledParagraph(informe.evaluacionNecesidades, rightX, 134, rightW, 17, 3, true);

  // 9. OBSERVACIONES
  c.text("9. OBSERVACIONES:", leftX, 82, 9.0, "F2");
  c.drawRuledParagraph(informe.observaciones, leftX, 64, leftW, 17, 2, true);

  // 10. RESPONSABLE DEL INFORME
  c.text("10. RESPONSABLE DEL INFORME:", rightX, 82, 9.0, "F2");

  c.text("IDENTIFICACIÓN:", rightX, 64, 7.6, "F2");
  c.line(rightX + 74, 61, rightX + rightW, 61, 0.65);
  c.textFittedCentered(
    informe.responsable.identificacion,
    rightX + 74,
    rightW - 74,
    64,
    8.6,
    "F2"
  );

  c.text("FECHA:", rightX, 46, 7.6, "F2");
  c.line(rightX + 36, 43, rightX + 162, 43, 0.65);
  c.textFittedCentered(informe.responsable.fecha, rightX + 36, 126, 46, 8.6, "F2");

  c.text("HORA:", rightX + 174, 46, 7.6, "F2");
  c.line(rightX + 206, 43, rightX + rightW, 43, 0.65);
  c.textFittedCentered(informe.responsable.hora, rightX + 206, rightW - 206, 46, 8.6, "F2");

  // Pie de trazabilidad discreto fuera del marco
  c.text(
    `SGRAI Valdivia · Evento ATP: ${informe.eventoAtp.codigo} · Emitido: ${informe.emitidoEnTextoChile} · Folio Auditoría: ${informe.auditoriaId}`,
    FRAME_LEFT,
    12,
    6.5,
    "F1",
    COLOR_MUTED
  );

  return c.buildBuffer(logo);
}
