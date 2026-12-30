import fs from "node:fs";
import path from "node:path";
import type {
  AfectacionEnseresFibe,
  AfectacionViviendaFibe,
  DatosFichaFibe,
  DondeDuermeFibe,
  NecesidadBasicaCategoriaFibe,
  OcupacionSitioFibe,
  TipoViviendaFibe,
} from "./fibe.schema";

const PAGE_WIDTH = 842; // A4 Landscape pt
const PAGE_HEIGHT = 595;

const FRAME_LEFT = 22;
const FRAME_RIGHT = 824;
const FRAME_TOP = 577;
const FRAME_BOTTOM = 18;
const FRAME_WIDTH = FRAME_RIGHT - FRAME_LEFT;

const COLOR_BLACK = "0 0 0";
const COLOR_DARK_BAR = "0.12 0.14 0.16";
const COLOR_LIGHT_FILL = "0.91 0.93 0.95";
const COLOR_ACTIVE_FILL = "0.85 0.92 0.94";
const COLOR_MUTED = "0.42 0.45 0.48";
const COLOR_BORDER_LIGHT = "0.65 0.68 0.72";
const COLOR_WHITE = "1 1 1";

interface JpegAsset {
  bytes: Buffer;
  width: number;
  height: number;
}

function medirAnchoTextoPt(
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

function envolverTextoLineas(
  texto: string,
  maxWidthPt: number,
  fontSize: number,
  font: "F1" | "F2" = "F1"
): string[] {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (!limpio) return [];

  const anchoSeguro = Math.max(20, maxWidthPt);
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
  return { width: 400, height: 366 };
}

function cargarLogoMdsfJpeg(): JpegAsset | null {
  const candidatos = [
    path.join(process.cwd(), "src/modules/eventos-atp/assets/logo-mdsf.jpg"),
    path.join(process.cwd(), "api/src/modules/eventos-atp/assets/logo-mdsf.jpg"),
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

class FibePdfCanvas {
  private pages: string[][] = [[]];

  private get cmds(): string[] {
    return this.pages[this.pages.length - 1]!;
  }

  newPage(): void {
    this.pages.push([]);
  }

  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    lineWidth = 0.6,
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
    lineWidth = 0.6,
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

  textVertical90(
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
      `q 0 1 -1 0 ${x.toFixed(2)} ${y.toFixed(2)} cm BT /${font} ${fontSize.toFixed(
        2
      )} Tf ${colorRgb} rg 0 0 Td (${encoded}) Tj ET Q`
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

  textRight(
    texto: string,
    rightX: number,
    y: number,
    fontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_BLACK
  ): void {
    if (!texto) return;
    const w = medirAnchoTextoPt(texto, fontSize, font);
    this.text(texto, rightX - w, y, fontSize, font, colorRgb);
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
    const limite = Math.max(12, maxWidth);
    while (size > 4.4 && medirAnchoTextoPt(texto, size, font) > limite) {
      size -= 0.25;
    }
    let finalTxt = texto;
    if (medirAnchoTextoPt(finalTxt, size, font) > limite) {
      while (
        finalTxt.length > 3 &&
        medirAnchoTextoPt(`${finalTxt}...`, size, font) > limite
      ) {
        finalTxt = finalTxt.slice(0, -1);
      }
      finalTxt = `${finalTxt}...`;
    }
    this.text(finalTxt, x, y, size, font, colorRgb);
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
    const limite = Math.max(10, width - 3);
    while (size > 4.4 && medirAnchoTextoPt(texto, size, font) > limite) {
      size -= 0.25;
    }
    this.textCentered(texto, x + width / 2, y, size, font, colorRgb);
  }

  image(name: string, x: number, y: number, w: number, h: number): void {
    this.cmds.push(
      `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /${name} Do Q`
    );
  }

  sectionBar(title: string, x: number, y: number, barW: number, totalW: number): void {
    this.rect(x, y, barW, 12, 0, COLOR_DARK_BAR);
    this.text(title, x + 5, y + 3.2, 7.2, "F2", COLOR_WHITE);
    this.line(x + barW, y + 0.3, x + totalW, y + 0.3, 0.9, COLOR_DARK_BAR);
  }

  checkbox(
    x: number,
    y: number,
    size: number,
    checked: boolean,
    labelInside?: string
  ): void {
    this.rect(x, y, size, size, 0.55, checked ? COLOR_ACTIVE_FILL : undefined);
    if (labelInside) {
      this.textCentered(labelInside, x + size / 2, y + 1.8, size - 2.2, "F2");
    } else if (checked) {
      this.textCentered("X", x + size / 2, y + 1.8, size - 2.0, "F2");
    }
  }

  siNoToggle(x: number, y: number, value: boolean): void {
    const w = 14;
    const h = 9.5;
    this.rect(x, y, w, h, 0.55, value ? COLOR_ACTIVE_FILL : undefined);
    this.textCentered(
      "Sí",
      x + w / 2,
      y + 2.3,
      6.0,
      value ? "F2" : "F1",
      value ? COLOR_BLACK : COLOR_MUTED
    );
    this.rect(x + w, y, w, h, 0.55, !value ? COLOR_ACTIVE_FILL : undefined);
    this.textCentered(
      "No",
      x + w * 1.5,
      y + 2.3,
      6.0,
      !value ? "F2" : "F1",
      !value ? COLOR_BLACK : COLOR_MUTED
    );
  }

  wrappedLines(
    texto: string,
    x: number,
    startY: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number,
    fontSize: number,
    font: "F1" | "F2" = "F1",
    colorRgb = COLOR_BLACK
  ): void {
    const lineas = envolverTextoLineas(texto, maxWidth, fontSize, font);
    const visibles = lineas.slice(0, maxLines);
    if (lineas.length > maxLines && visibles.length > 0) {
      const ult = visibles[visibles.length - 1]!;
      visibles[visibles.length - 1] =
        ult.length > 3 ? `${ult.slice(0, ult.length - 3)}...` : `${ult}...`;
    }
    visibles.forEach((linea, idx) => {
      this.text(linea, x, startY - idx * lineHeight, fontSize, font, colorRgb);
    });
  }

  buildBuffer(logo: JpegAsset | null): Buffer {
    // Estructura de objetos:
    // 1: Catalog, 2: Pages, 3: Font F1, 4: Font F2, [5: Logo Im1]
    // luego por página: PageObj, ContentObj
    const objs: Buffer[] = [];
    objs[1] = Buffer.from(
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
      "latin1"
    );
    objs[3] = Buffer.from(
      "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
      "latin1"
    );
    objs[4] = Buffer.from(
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
      "latin1"
    );

    let nextId = 5;
    let logoObjId: number | null = null;
    if (logo) {
      logoObjId = nextId++;
      objs[logoObjId] = Buffer.concat([
        Buffer.from(
          `${logoObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>\nstream\n`,
          "latin1"
        ),
        logo.bytes,
        Buffer.from("\nendstream\nendobj\n", "latin1"),
      ]);
    }

    const xobjectResource = logoObjId ? ` /XObject << /Im1 ${logoObjId} 0 R >>` : "";
    const pageKids: string[] = [];

    for (const pageCmds of this.pages) {
      const pageId = nextId++;
      const contentId = nextId++;
      pageKids.push(`${pageId} 0 R`);

      const contentBytes = Buffer.from(pageCmds.join("\n"), "latin1");
      objs[pageId] = Buffer.from(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjectResource} >> /Contents ${contentId} 0 R >>\nendobj\n`,
        "latin1"
      );
      objs[contentId] = Buffer.concat([
        Buffer.from(
          `${contentId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`,
          "latin1"
        ),
        contentBytes,
        Buffer.from("\nendstream\nendobj\n", "latin1"),
      ]);
    }

    objs[2] = Buffer.from(
      `2 0 obj\n<< /Type /Pages /Kids [${pageKids.join(" ")}] /Count ${this.pages.length} >>\nendobj\n`,
      "latin1"
    );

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

function separarFechaIso(fecha?: string | null): { dia: string; mes: string; anio: string } {
  if (!fecha) return { dia: "", mes: "", anio: "" };
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha.trim());
  if (!match) return { dia: "", mes: "", anio: "" };
  return { dia: match[3]!, mes: match[2]!, anio: match[1]! };
}

function codigoTipoVivienda(v: TipoViviendaFibe): string {
  switch (v) {
    case "CASA":
      return "1";
    case "DEPARTAMENTO":
      return "2";
    case "MEDIAGUA":
      return "3";
    case "OTRO":
      return "4";
  }
}

function codigoOcupacionSitio(v: OcupacionSitioFibe): string {
  switch (v) {
    case "PROPIO":
      return "1";
    case "ARRENDADO":
      return "2";
    case "CEDIDO_O_ALLEGADO":
      return "3";
    case "OCUPACION_IRREGULAR":
      return "4";
    case "OTRO":
      return "5";
  }
}

function codigoDondeDuerme(v: DondeDuermeFibe): string {
  switch (v) {
    case "DOMICILIO":
      return "1";
    case "RECINTO_TRANSITORIO":
      return "2";
    case "OTRO_DOMICILIO":
      return "3";
    case "VIA_PUBLICA":
      return "4";
  }
}

function codigoAfectacionEnseres(v: AfectacionEnseresFibe): string {
  switch (v) {
    case "NO_AFECTADOS":
      return "1";
    case "POCO_AFECTADOS":
      return "2";
    case "MEDIANAMENTE_AFECTADOS":
      return "3";
    case "MUY_AFECTADOS":
      return "4";
  }
}

function codigoAfectacionVivienda(v: AfectacionViviendaFibe): string {
  switch (v) {
    case "NO_AFECTADA":
      return "1";
    case "POCO_AFECTADA":
      return "2";
    case "MEDIANAMENTE_AFECTADA":
      return "3";
    case "MUY_AFECTADA":
      return "4";
    case "DESTRUIDA":
      return "5";
  }
}

const NECESIDADES_COL1: ReadonlyArray<{
  key: NecesidadBasicaCategoriaFibe;
  label: string;
}> = [
  { key: "ALIMENTOS", label: "Alimentos" },
  { key: "AGUA", label: "Agua" },
  { key: "ALIMENTACION_LACTANTES", label: "Alimentación lactantes" },
  { key: "COLCHONES_FRAZADAS", label: "Colchones/Frazadas" },
  { key: "ARTICULOS_HIGIENE_PERSONAL", label: "Artículos higiene personal" },
  { key: "SOLUCION_HABITACIONAL_TRANSITORIA", label: "Sol. habitac. transitoria" },
];

const NECESIDADES_COL2: ReadonlyArray<{
  key: NecesidadBasicaCategoriaFibe;
  label: string;
}> = [
  { key: "PANALES", label: "Pañales" },
  { key: "VESTUARIO", label: "Vestuario" },
  { key: "CALEFACCION", label: "Calefacción" },
  { key: "ARTICULOS_ASEO", label: "Artículos de aseo" },
  { key: "MATERIALES_COCINA", label: "Materiales de cocina" },
  { key: "MATERIALES_CONSTRUCCION", label: "Materiales construcción" },
];

function dibujarEncabezadoFibe(
  c: FibePdfCanvas,
  logo: JpegAsset | null,
  folioFibe: string,
  encabezado: DatosFichaFibe["encabezado"]
): void {
  c.rect(FRAME_LEFT, FRAME_BOTTOM, FRAME_WIDTH, FRAME_TOP - FRAME_BOTTOM, 1.0);
  c.textVertical90("ORIGINAL - MUNICIPIO", 15, 225, 6.2, "F2", COLOR_MUTED);

  if (logo) {
    c.image("Im1", 28, 533, 42, 38.4);
  } else {
    c.rect(28, 533, 42, 38.4, 0.7, COLOR_LIGHT_FILL);
    c.textCentered("MDSF", 49, 550, 7.5, "F2");
  }

  c.text("Ficha Básica de Emergencia (FIBE)", 78, 555, 15.0, "F2");
  c.textRight(`Folio ${folioFibe}`, 816, 555, 13.5, "F2");

  // Subfila: Nombre Emergencia + 3 fechas
  c.text("Nombre Emergencia:", 78, 535, 6.8, "F2");
  c.rect(150, 530, 232, 15, 0.55);
  c.textFittedLeft(
    encabezado.nombreEmergencia ?? "",
    154,
    224,
    535,
    7.2,
    "F1"
  );

  const dibujarFechaCajas = (
    label: string,
    labelX: number,
    boxX: number,
    iso?: string | null
  ) => {
    const f = separarFechaIso(iso);
    c.text(label, labelX, 535, 6.2, "F2");
    c.rect(boxX, 531, 18, 13, 0.55);
    c.textCentered(f.dia, boxX + 9, 535, 6.8, "F1");
    c.textCentered("Día", boxX + 9, 525.5, 4.5, "F1", COLOR_MUTED);

    c.rect(boxX + 20, 531, 18, 13, 0.55);
    c.textCentered(f.mes, boxX + 29, 535, 6.8, "F1");
    c.textCentered("Mes", boxX + 29, 525.5, 4.5, "F1", COLOR_MUTED);

    c.rect(boxX + 40, 531, 28, 13, 0.55);
    c.textCentered(f.anio, boxX + 54, 535, 6.8, "F1");
    c.textCentered("Año", boxX + 54, 525.5, 4.5, "F1", COLOR_MUTED);
  };

  dibujarFechaCajas("Fecha Evento:", 390, 442, encabezado.fechaEvento);
  dibujarFechaCajas("Fecha Encuestaje:", 520, 586, encabezado.fechaEncuestaje);
  dibujarFechaCajas("Fecha Digitación:", 664, 728, encabezado.fechaDigitacion);
}

function dibujarTablaComposicionHogar(
  c: FibePdfCanvas,
  integrantesSlice: DatosFichaFibe["composicionHogar"]["integrantes"],
  numeroInicial: number,
  topBarY: number
): number {
  const x0 = 26;
  const totalW = 794;
  c.sectionBar(
    numeroInicial === 1
      ? "2. COMPOSICIÓN DEL HOGAR"
      : "2. COMPOSICIÓN DEL HOGAR (CONTINUACIÓN)",
    x0,
    topBarY,
    185,
    totalW
  );

  const cols = [
    { key: "n", label: "N°", w: 18 },
    { key: "doc", label: "C.I/Documento Identidad*", w: 86 },
    { key: "nom", label: "Nombre(s)*", w: 96 },
    { key: "ap1", label: "Primer Apellido*", w: 76 },
    { key: "ap2", label: "Segundo Apellido*", w: 76 },
    { key: "nac", label: "Nacionalidad*", w: 46 },
    { key: "gen", label: "Género*", w: 50 },
    { key: "edad", label: "Edad*", w: 26 },
    { key: "est", label: "Estudia*", w: 34 },
    { key: "trab", label: "Trabaja*", w: 34 },
    { key: "perd", label: "Pérd. Trab.*", w: 40 },
    { key: "rub", label: "Rubro*", w: 28 },
    { key: "disc", label: "Discap.*", w: 40 },
    { key: "dep", label: "Depend.*", w: 40 },
    { key: "par", label: "Parentesco*", w: 104 },
  ] as const;

  const hdrY = topBarY - 13;
  const hdrH = 12;
  let curX = x0;
  for (const col of cols) {
    c.rect(curX, hdrY, col.w, hdrH, 0.55, COLOR_LIGHT_FILL);
    c.textFittedCentered(col.label, curX, col.w, hdrY + 3.5, 5.4, "F2");
    curX += col.w;
  }

  const rowH = 12.0;
  const numFilas = 10;

  for (let i = 0; i < numFilas; i++) {
    const ry = hdrY - (i + 1) * rowH;
    const item = integrantesSlice[i];
    curX = x0;

    for (const col of cols) {
      c.rect(curX, ry, col.w, rowH, 0.45);
      const midY = ry + 3.6;

      if (col.key === "n") {
        c.textCentered(String(numeroInicial + i), curX + col.w / 2, midY, 5.8, "F2");
      } else if (col.key === "nac") {
        const hw = col.w / 2;
        c.line(curX + hw, ry, curX + hw, ry + rowH, 0.35, COLOR_BORDER_LIGHT);
        if (item?.nacionalidad === "CH") {
          c.rect(curX + 0.5, ry + 0.5, hw - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        } else if (item?.nacionalidad === "EXT") {
          c.rect(curX + hw + 0.5, ry + 0.5, hw - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        }
        c.textCentered(
          "CH",
          curX + hw * 0.5,
          midY,
          5.0,
          item?.nacionalidad === "CH" ? "F2" : "F1",
          item ? (item.nacionalidad === "CH" ? COLOR_BLACK : COLOR_MUTED) : COLOR_MUTED
        );
        c.textCentered(
          "EXT",
          curX + hw * 1.5,
          midY,
          5.0,
          item?.nacionalidad === "EXT" ? "F2" : "F1",
          item ? (item.nacionalidad === "EXT" ? COLOR_BLACK : COLOR_MUTED) : COLOR_MUTED
        );
      } else if (col.key === "gen") {
        const w1 = 15;
        const w2 = 15;
        const w3 = col.w - w1 - w2;
        c.line(curX + w1, ry, curX + w1, ry + rowH, 0.35, COLOR_BORDER_LIGHT);
        c.line(
          curX + w1 + w2,
          ry,
          curX + w1 + w2,
          ry + rowH,
          0.35,
          COLOR_BORDER_LIGHT
        );
        if (item?.genero === "F") {
          c.rect(curX + 0.5, ry + 0.5, w1 - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        } else if (item?.genero === "M") {
          c.rect(curX + w1 + 0.5, ry + 0.5, w2 - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        } else if (item?.genero === "OTRO") {
          c.rect(curX + w1 + w2 + 0.5, ry + 0.5, w3 - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        }
        c.textCentered(
          "F",
          curX + w1 / 2,
          midY,
          5.0,
          item?.genero === "F" ? "F2" : "F1",
          item?.genero === "F" ? COLOR_BLACK : COLOR_MUTED
        );
        c.textCentered(
          "M",
          curX + w1 + w2 / 2,
          midY,
          5.0,
          item?.genero === "M" ? "F2" : "F1",
          item?.genero === "M" ? COLOR_BLACK : COLOR_MUTED
        );
        c.textCentered(
          "Otro",
          curX + w1 + w2 + w3 / 2,
          midY,
          4.6,
          item?.genero === "OTRO" ? "F2" : "F1",
          item?.genero === "OTRO" ? COLOR_BLACK : COLOR_MUTED
        );
      } else if (
        col.key === "est" ||
        col.key === "trab" ||
        col.key === "perd" ||
        col.key === "disc" ||
        col.key === "dep"
      ) {
        const hw = col.w / 2;
        c.line(curX + hw, ry, curX + hw, ry + rowH, 0.35, COLOR_BORDER_LIGHT);
        const val =
          item === undefined
            ? null
            : col.key === "est"
              ? item.estudia
              : col.key === "trab"
                ? item.trabaja
                : col.key === "perd"
                  ? item.perdidaTrabajo
                  : col.key === "disc"
                    ? item.discapacidad
                    : item.dependencia;

        if (val === true) {
          c.rect(curX + 0.5, ry + 0.5, hw - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        } else if (val === false) {
          c.rect(curX + hw + 0.5, ry + 0.5, hw - 1, rowH - 1, 0, COLOR_ACTIVE_FILL);
        }
        c.textCentered(
          "Sí",
          curX + hw * 0.5,
          midY,
          5.0,
          val === true ? "F2" : "F1",
          val === true ? COLOR_BLACK : COLOR_MUTED
        );
        c.textCentered(
          "No",
          curX + hw * 1.5,
          midY,
          5.0,
          val === false ? "F2" : "F1",
          val === false ? COLOR_BLACK : COLOR_MUTED
        );
      } else if (item) {
        let texto = "";
        if (col.key === "doc") texto = item.documentoIdentidad;
        else if (col.key === "nom") texto = item.nombres;
        else if (col.key === "ap1") texto = item.primerApellido;
        else if (col.key === "ap2") texto = item.segundoApellido;
        else if (col.key === "edad") texto = String(item.edad);
        else if (col.key === "rub") texto = item.rubro;
        else if (col.key === "par") texto = item.parentesco;

        if (col.key === "edad" || col.key === "rub") {
          c.textFittedCentered(texto, curX, col.w, midY, 5.8, "F1");
        } else {
          c.textFittedLeft(texto, curX + 2.5, col.w - 5, midY, 5.8, "F1");
        }
      } else if (col.key === "par" && numeroInicial + i === 1) {
        c.textFittedLeft("Jefatura hogar", curX + 2.5, col.w - 5, midY, 5.4, "F1", COLOR_MUTED);
      }

      curX += col.w;
    }
  }

  return hdrY - numFilas * rowH;
}

export function construirNombreArchivoFichaFibePdf(
  folioFibe: string,
  codigoEvento?: string | null
): string {
  const limpiar = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);

  const folioSlug = limpiar(folioFibe) || "sin-folio";
  const codigoSlug = codigoEvento ? limpiar(codigoEvento) : "";
  return codigoSlug
    ? `ficha-fibe-${folioSlug}-${codigoSlug}.pdf`
    : `ficha-fibe-${folioSlug}.pdf`;
}

export function construirDatosFibeFallbackParaPdf(evento: {
  codigo: string;
  descripcion: string;
  direccionTexto: string;
  personasAfectadas: number;
  contactoNombre?: string | null;
  contactoTelefono?: string | null;
  contactoRut?: string | null;
  cuadranteNombre?: string | null;
  nivelDanoVivienda?: string | null;
  observacionesFibe?: string | null;
  asistenteSocialNombre?: string | null;
  creadoEn?: string | null;
  fibeRegistradaEn?: string | null;
}): DatosFichaFibe {
  const fechaEv = evento.creadoEn ? evento.creadoEn.slice(0, 10) : null;
  const fechaReg = evento.fibeRegistradaEn ? evento.fibeRegistradaEn.slice(0, 10) : fechaEv;
  const total = Math.max(1, Number(evento.personasAfectadas || 1));

  const afectacionVivienda: AfectacionViviendaFibe =
    evento.nivelDanoVivienda === "NO_AFECTADA" || evento.nivelDanoVivienda === "SIN_DANO"
      ? "NO_AFECTADA"
      : evento.nivelDanoVivienda === "MODERADO"
        ? "MEDIANAMENTE_AFECTADA"
        : evento.nivelDanoVivienda === "MAYOR_NO_HABITABLE" ||
            evento.nivelDanoVivienda === "GRAVE_INHABITABLE"
          ? "MUY_AFECTADA"
          : evento.nivelDanoVivienda === "DESTRUCCION_TOTAL"
            ? "DESTRUIDA"
            : "POCO_AFECTADA";

  const partesNombre = (evento.contactoNombre ?? "Encuestado/a Sin Nombre")
    .trim()
    .split(/\s+/);

  const integrantes = Array.from({ length: total }, (_, idx) => ({
    numero: idx + 1,
    documentoIdentidad: idx === 0 ? evento.contactoRut || "S/I" : "S/I",
    nombres: idx === 0 ? partesNombre[0] || "Jefatura" : `Integrante ${idx + 1}`,
    primerApellido: idx === 0 ? partesNombre[1] || "Hogar" : "-",
    segundoApellido: idx === 0 ? partesNombre.slice(2).join(" ") || "-" : "-",
    nacionalidad: "CH" as const,
    genero: "F" as const,
    edad: 30,
    estudia: false,
    trabaja: idx === 0,
    perdidaTrabajo: false,
    rubro: "1",
    discapacidad: false,
    dependencia: false,
    parentesco: idx === 0 ? "Jefatura hogar" : "Otro familiar",
  }));

  return {
    encabezado: {
      nombreEmergencia: evento.descripcion.slice(0, 120),
      fechaEvento: fechaEv,
      fechaEncuestaje: fechaReg,
      fechaDigitacion: fechaReg,
    },
    direccionHogar: {
      region: "Región de Los Ríos",
      comuna: "Valdivia",
      ciudadLocalidad: "Valdivia",
      poblacionSectorVilla: evento.cuadranteNombre ?? null,
      unidadVecinal: null,
      calle: evento.direccionTexto,
      numero: "S/N",
      departamento: null,
      block: null,
      telefono1: evento.contactoTelefono ?? null,
      telefono2: null,
      utmHuso: "18H",
      utmEste: null,
      utmNorte: null,
      zona: "URBANA",
    },
    composicionHogar: {
      integrantes,
      numeroEmbarazadas: 0,
      numeroEnfermosCronicos: 0,
      observaciones: evento.observacionesFibe ?? null,
    },
    necesidadesEspeciales: {
      cuidadoEspecial: {
        noSeRequiere: true,
        atencionSaludGeneral: 0,
        apoyoSaludMental: 0,
        ayudaTecnicaDiscapacidad: 0,
        otroCantidad: 0,
        otroDetalle: null,
      },
      dependencias: {
        noPresenta: true,
        electroDependencia: 0,
        oxigenoDependencia: 0,
        insulinaDependencia: 0,
        otroCantidad: 0,
        otroDetalle: null,
      },
      necesidadesBasicasPrioritarias: [],
    },
    informacionVivienda: {
      tipoVivienda: "CASA",
      tipoViviendaOtro: null,
      tieneSeguroHogar: false,
      masDeUnaViviendaEnSitio: false,
      ocupacionSitio: "PROPIO",
      ocupacionSitioOtro: null,
      perdidaServicios: {
        aguaPotable: false,
        electricidad: false,
        alcantarillado: false,
        gas: false,
      },
      dondeDuermeActualmente: "DOMICILIO",
    },
    apreciacionDano: {
      afectacionEnseres: "NO_AFECTADOS",
      afectacionVivienda,
      danoSignificativoVivienda:
        afectacionVivienda === "MUY_AFECTADA" || afectacionVivienda === "DESTRUIDA",
      viviendaPuedeSerHabitada:
        afectacionVivienda !== "MUY_AFECTADA" && afectacionVivienda !== "DESTRUIDA",
    },
    redesParticipacion: {
      puedeRecibirAyudaCortoPlazo: false,
      tiposAyuda: [],
      participacionOrganizaciones: {
        noHaParticipado: true,
        juntaVecinosOTerritorial: false,
        clubDeportivoORecreativo: false,
        organizacionReligiosaOIglesia: false,
        agrupacionJuvenilAdultoMayorOMujeres: false,
        otro: false,
        otroDetalle: null,
      },
    },
    firmas: {
      encuestadoRut: evento.contactoRut || "S/I",
      encuestadoNombreCompleto: evento.contactoNombre || "No registrado",
      encuestadoCorreo: null,
      encuestadoDeclaraJuramento: true,
      encuestadorRut: "S/I",
      encuestadorNombreCompleto: evento.asistenteSocialNombre || "Asistente Social DGRD",
      encuestadorFirmaConfirmada: true,
    },
  };
}

export function generarPdfFichaFibeOficial(params: {
  folioFibe: string;
  datosFibe: DatosFichaFibe;
}): Buffer {
  const { folioFibe, datosFibe } = params;
  const c = new FibePdfCanvas();
  const logo = cargarLogoMdsfJpeg();

  // =========================================================================
  // PÁGINA 1: ENCABEZADO + SECCIONES 1..6 + FIRMAS
  // =========================================================================
  dibujarEncabezadoFibe(c, logo, folioFibe, datosFibe.encabezado);

  // -------------------------------------------------------------------------
  // 1. DIRECCIÓN DEL HOGAR
  // -------------------------------------------------------------------------
  const dir = datosFibe.direccionHogar;
  c.sectionBar("1. DIRECCIÓN DEL HOGAR", 26, 509, 155, 794);

  const dibujarCampoCaja = (
    x: number,
    y: number,
    w: number,
    label: string,
    valor: string | null | undefined
  ) => {
    c.rect(x, y + 8, w, 13, 0.5);
    c.textFittedLeft(valor ?? "", x + 2.5, w - 5, y + 12.2, 6.6, "F1");
    c.textFittedLeft(label, x, w, y + 1.5, 5.2, "F2");
  };

  // Fila 1 de Dirección (y = 483..505)
  dibujarCampoCaja(26, 483, 108, "Región*", dir.region);
  dibujarCampoCaja(138, 483, 102, "Comuna*", dir.comuna);
  dibujarCampoCaja(244, 483, 114, "Ciudad/Localidad*", dir.ciudadLocalidad);
  dibujarCampoCaja(362, 483, 132, "Población/Sector/Villa", dir.poblacionSectorVilla);
  dibujarCampoCaja(498, 483, 82, "Unidad Vecinal", dir.unidadVecinal);
  dibujarCampoCaja(584, 483, 236, "Avenida/Calle/Camino/Pasaje*", dir.calle);

  // Fila 2 de Dirección (y = 456..478)
  dibujarCampoCaja(26, 456, 70, "Número*", dir.numero);
  dibujarCampoCaja(100, 456, 72, "Departamento", dir.departamento);
  dibujarCampoCaja(176, 456, 56, "Block", dir.block);
  dibujarCampoCaja(236, 456, 104, "Teléfono #1", dir.telefono1);
  dibujarCampoCaja(344, 456, 104, "Teléfono #2", dir.telefono2);

  // Localización UTM WGS84
  c.text("Localización", 454, 470, 5.0, "F2");
  c.text("UTM WGS84", 454, 464, 5.0, "F2");
  c.rect(496, 464, 34, 13, 0.5);
  c.textFittedCentered(dir.utmHuso ?? "", 496, 34, 468, 6.2, "F1");
  c.text("Huso", 532, 468, 5.0, "F1");

  c.rect(552, 464, 70, 13, 0.5);
  c.textFittedCentered(dir.utmEste ?? "", 552, 70, 468, 6.2, "F1");
  c.text("Este", 624, 468, 5.0, "F1");

  c.rect(642, 464, 76, 13, 0.5);
  c.textFittedCentered(dir.utmNorte ?? "", 642, 76, 468, 6.2, "F1");
  c.text("Norte", 720, 468, 5.0, "F1");

  // Zona*
  c.text("Zona*", 742, 468, 5.2, "F2");
  c.checkbox(760, 465, 8.5, dir.zona === "URBANA");
  c.text("Urbana", 770, 467, 5.2, "F1");
  c.checkbox(794, 465, 8.5, dir.zona === "RURAL");
  c.text("Rural", 804, 467, 5.2, "F1");

  // -------------------------------------------------------------------------
  // 2. COMPOSICIÓN DEL HOGAR (10 primeras filas)
  // -------------------------------------------------------------------------
  const integrantes = datosFibe.composicionHogar.integrantes;
  const tablaBottomY = dibujarTablaComposicionHogar(
    c,
    integrantes.slice(0, 10),
    1,
    438
  );

  // Pie de Sección 2
  const pieSec2Y = tablaBottomY - 19;
  c.rect(26, pieSec2Y + 3, 18, 12, 0.5);
  c.textCentered(
    String(datosFibe.composicionHogar.numeroEmbarazadas),
    35,
    pieSec2Y + 6.5,
    6.4,
    "F2"
  );
  c.text("N° Embarazadas*", 47, pieSec2Y + 6.5, 5.4, "F2");

  c.rect(108, pieSec2Y + 3, 18, 12, 0.5);
  c.textCentered(
    String(datosFibe.composicionHogar.numeroEnfermosCronicos),
    117,
    pieSec2Y + 6.5,
    6.4,
    "F2"
  );
  c.text("N° Enfermos crónicos*", 129, pieSec2Y + 6.5, 5.4, "F2");

  c.text("Observaciones:", 204, pieSec2Y + 9.5, 5.4, "F2");
  c.rect(254, pieSec2Y + 1, 294, 15, 0.45);
  c.wrappedLines(
    datosFibe.composicionHogar.observaciones ?? "",
    257,
    pieSec2Y + 10.5,
    288,
    6.2,
    2,
    5.4,
    "F1"
  );

  c.text(
    "Rubro: 1. No aplica · 2. Agricultura/Silv. · 3. Pesca · 4. Minería · 5. Industria",
    554,
    pieSec2Y + 11,
    4.6,
    "F1",
    COLOR_MUTED
  );
  c.text(
    "6. Construcción · 7. Comercio · 8. Transporte · 9. Aloj./Comida · 10. Otros servicios",
    554,
    pieSec2Y + 4.5,
    4.6,
    "F1",
    COLOR_MUTED
  );

  // -------------------------------------------------------------------------
  // BLOQUE INFERIOR: IZQUIERDA (3, 4, FIRMAS) | DERECHA (5, 6)
  // -------------------------------------------------------------------------
  const leftX = 26;
  const leftW = 492;
  const rightX = 524;
  const rightW = 296;

  // === 3. NECESIDADES ESPECIALES ===
  c.sectionBar("3. NECESIDADES ESPECIALES", leftX, 255, 160, leftW);
  const ne = datosFibe.necesidadesEspeciales;

  // Subcol 1: Cuidado especial (x: 26..168)
  c.wrappedLines(
    "En su hogar, ¿alguien necesita cuidado especial en alguna(s) de las siguientes áreas?*",
    leftX,
    247,
    140,
    5.8,
    2,
    5.0,
    "F2"
  );
  const filasCuidado: Array<{ label: string; qty: number; esNo?: boolean; checked?: boolean }> = [
    { label: "Atención de salud general", qty: ne.cuidadoEspecial.atencionSaludGeneral },
    { label: "Apoyo en salud mental", qty: ne.cuidadoEspecial.apoyoSaludMental },
    { label: "Ayuda técnica discapacidad", qty: ne.cuidadoEspecial.ayudaTecnicaDiscapacidad },
    {
      label: ne.cuidadoEspecial.otroDetalle
        ? `Otro: ${ne.cuidadoEspecial.otroDetalle}`
        : "Otro:",
      qty: ne.cuidadoEspecial.otroCantidad,
    },
    {
      label: "No se requiere cuidado",
      qty: 0,
      esNo: true,
      checked: ne.cuidadoEspecial.noSeRequiere,
    },
  ];
  c.text("N°*", leftX + 128, 235, 4.8, "F2");
  filasCuidado.forEach((f, idx) => {
    const fy = 224 - idx * 10.5;
    const activo = f.esNo ? Boolean(f.checked) : f.qty > 0;
    c.checkbox(leftX, fy, 7.5, activo);
    c.textFittedLeft(f.label, leftX + 10, 110, fy + 1.5, 5.1, "F1");
    if (!f.esNo) {
      c.rect(leftX + 122, fy, 18, 8.5, 0.45);
      c.textCentered(f.qty > 0 ? String(f.qty) : "", leftX + 131, fy + 1.8, 5.5, "F2");
    }
  });

  // Subcol 2: Dependencias (x: 172..312)
  const depX = 172;
  c.wrappedLines(
    "En su hogar, ¿alguien presenta alguna de las siguientes dependencias?*",
    depX,
    247,
    138,
    5.8,
    2,
    5.0,
    "F2"
  );
  const filasDep: Array<{ label: string; qty: number; esNo?: boolean; checked?: boolean }> = [
    { label: "Electro dependencia", qty: ne.dependencias.electroDependencia },
    { label: "Oxígeno dependencia", qty: ne.dependencias.oxigenoDependencia },
    { label: "Insulina dependencia", qty: ne.dependencias.insulinaDependencia },
    {
      label: ne.dependencias.otroDetalle
        ? `Otro: ${ne.dependencias.otroDetalle}`
        : "Otro:",
      qty: ne.dependencias.otroCantidad,
    },
    {
      label: "No se presenta dependencia",
      qty: 0,
      esNo: true,
      checked: ne.dependencias.noPresenta,
    },
  ];
  c.text("N°*", depX + 124, 235, 4.8, "F2");
  filasDep.forEach((f, idx) => {
    const fy = 224 - idx * 10.5;
    const activo = f.esNo ? Boolean(f.checked) : f.qty > 0;
    c.checkbox(depX, fy, 7.5, activo);
    c.textFittedLeft(f.label, depX + 10, 108, fy + 1.5, 5.1, "F1");
    if (!f.esNo) {
      c.rect(depX + 118, fy, 18, 8.5, 0.45);
      c.textCentered(f.qty > 0 ? String(f.qty) : "", depX + 127, fy + 1.8, 5.5, "F2");
    }
  });

  // Subcol 3: Necesidades básicas prioritarias (x: 316..518)
  const necX = 316;
  c.wrappedLines(
    "Enumere según su prioridad un máximo de tres necesidades básicas producto de la emergencia:",
    necX,
    247,
    202,
    5.8,
    2,
    5.0,
    "F2"
  );
  const buscarNecesidad = (cat: NecesidadBasicaCategoriaFibe) =>
    ne.necesidadesBasicasPrioritarias.find((n) => n.categoria === cat);

  NECESIDADES_COL1.forEach((item, idx) => {
    const ny = 224 - idx * 10.5;
    const hit = buscarNecesidad(item.key);
    c.checkbox(
      necX,
      ny,
      8.0,
      Boolean(hit),
      hit ? String(hit.prioridad) : undefined
    );
    c.textFittedLeft(item.label, necX + 10.5, 86, ny + 1.8, 5.0, hit ? "F2" : "F1");
  });

  const nec2X = 416;
  NECESIDADES_COL2.forEach((item, idx) => {
    const ny = 224 - idx * 10.5;
    const hit = buscarNecesidad(item.key);
    c.checkbox(
      nec2X,
      ny,
      8.0,
      Boolean(hit),
      hit ? String(hit.prioridad) : undefined
    );
    if (item.key === "PANALES") {
      c.text("Pañales", nec2X + 10.5, ny + 1.8, 5.0, hit ? "F2" : "F1");
      const esAdulto =
        hit?.tipoPanales === "ADULTO" || hit?.tipoPanales === "AMBOS";
      const esNino =
        hit?.tipoPanales === "NINO" || hit?.tipoPanales === "AMBOS";
      c.checkbox(nec2X + 41, ny + 0.5, 7.0, esAdulto);
      c.text("Adulto", nec2X + 50, ny + 1.8, 4.7, "F1");
      c.checkbox(nec2X + 74, ny + 0.5, 7.0, esNino);
      c.text("Niño", nec2X + 83, ny + 1.8, 4.7, "F1");
    } else {
      c.textFittedLeft(item.label, nec2X + 10.5, 90, ny + 1.8, 5.0, hit ? "F2" : "F1");
    }
  });

  // === 4. INFORMACIÓN DE LA VIVIENDA ===
  c.sectionBar("4. INFORMACIÓN DE LA VIVIENDA", leftX, 166, 175, leftW);
  const viv = datosFibe.informacionVivienda;

  // Subcol 1: Tipo de vivienda* (x: 26..118)
  c.text("Tipo de vivienda*", leftX, 155, 5.3, "F2");
  c.rect(leftX + 66, 150, 14, 12, 0.55);
  c.textCentered(codigoTipoVivienda(viv.tipoVivienda), leftX + 73, 153.5, 6.8, "F2");
  const tiposViv = [
    "1. Casa",
    "2. Departamento",
    "3. Mediagua",
    viv.tipoVivienda === "OTRO" && viv.tipoViviendaOtro
      ? `4. Otro: ${viv.tipoViviendaOtro}`
      : "4. Otro: ______",
  ];
  tiposViv.forEach((lbl, idx) => {
    c.textFittedLeft(lbl, leftX, 88, 142 - idx * 10, 5.0, "F1");
  });

  // Subcol 2: Seguro hogar / Más de una vivienda (x: 118..210)
  const v2X = 118;
  c.wrappedLines("En caso de emergencia, ¿tiene seguro de hogar?*", v2X, 156, 88, 5.6, 2, 4.9, "F2");
  c.siNoToggle(v2X + 18, 137, viv.tieneSeguroHogar);
  c.wrappedLines("¿Hay más de una vivienda en el sitio?*", v2X, 127, 88, 5.6, 2, 4.9, "F2");
  c.siNoToggle(v2X + 18, 108, viv.masDeUnaViviendaEnSitio);

  // Subcol 3: Ocupación del Sitio* (x: 212..314)
  const v3X = 212;
  c.text("Ocupación del Sitio*", v3X, 155, 5.3, "F2");
  c.rect(v3X + 76, 150, 14, 12, 0.55);
  c.textCentered(codigoOcupacionSitio(viv.ocupacionSitio), v3X + 83, 153.5, 6.8, "F2");
  const ocups = [
    "1. Propio",
    "2. Arrendado",
    "3. Cedido o Allegado",
    "4. Ocupación Irregular",
    viv.ocupacionSitio === "OTRO" && viv.ocupacionSitioOtro
      ? `5. Otro: ${viv.ocupacionSitioOtro}`
      : "5. Otro: ______",
  ];
  ocups.forEach((lbl, idx) => {
    c.textFittedLeft(lbl, v3X, 98, 142 - idx * 8.5, 4.9, "F1");
  });

  // Subcol 4: Pérdida de servicios* (x: 316..420)
  const v4X = 316;
  c.wrappedLines(
    "Producto de la emergencia, ¿perdió alguno de los siguientes servicios?*",
    v4X,
    156,
    102,
    5.6,
    2,
    4.9,
    "F2"
  );
  const srvs: Array<[string, boolean]> = [
    ["Agua Potable*", viv.perdidaServicios.aguaPotable],
    ["Electricidad*", viv.perdidaServicios.electricidad],
    ["Alcantarillado*", viv.perdidaServicios.alcantarillado],
    ["Gas*", viv.perdidaServicios.gas],
  ];
  srvs.forEach(([lbl, val], idx) => {
    const sy = 136 - idx * 10.2;
    c.text(lbl, v4X, sy + 2.2, 5.0, "F1");
    c.siNoToggle(v4X + 64, sy, val);
  });

  // Subcol 5: ¿Dónde duerme? (x: 424..518)
  const v5X = 424;
  c.wrappedLines(
    "¿Dónde está durmiendo el grupo familiar actualmente?*",
    v5X,
    156,
    76,
    5.6,
    2,
    4.9,
    "F2"
  );
  c.rect(v5X + 78, 146, 14, 12, 0.55);
  c.textCentered(codigoDondeDuerme(viv.dondeDuermeActualmente), v5X + 85, 149.5, 6.8, "F2");
  const duermeOpts = [
    "1. Domicilio",
    "2. Albergue",
    "3. Otro domicilio",
    "4. Vía pública",
  ];
  duermeOpts.forEach((lbl, idx) => {
    c.textFittedLeft(lbl, v5X, 92, 136 - idx * 9.5, 4.9, "F1");
  });

  // === FIRMAS Y DECLARACIÓN JURADA (y = 22..96) ===
  c.line(leftX, 97, leftX + leftW, 97, 0.6);
  const f = datosFibe.firmas;

  // Bloque Encuestado/a (x: 26..266)
  c.text("RUT Encuestado/a*", leftX, 88, 5.0, "F2");
  c.rect(leftX + 64, 85, 100, 10, 0.45);
  c.textCentered(f.encuestadoRut, leftX + 114, 87.5, 5.8, "F1");

  c.line(leftX, 71, leftX + 94, 71, 0.5);
  c.text(
    f.encuestadoDeclaraJuramento ? "Declaración confirmada" : "",
    leftX + 4,
    73,
    5.2,
    "F1",
    COLOR_MUTED
  );
  c.text("Firma Encuestado/a*", leftX + 14, 65, 5.0, "F2");

  c.line(leftX + 104, 71, leftX + 236, 71, 0.5);
  c.textFittedCentered(f.encuestadoCorreo ?? "", leftX + 104, 132, 73, 5.4, "F1");
  c.text("Correo Electrónico Encuestado/a", leftX + 118, 65, 5.0, "F1");

  c.line(leftX, 53, leftX + 236, 53, 0.5);
  c.textFittedCentered(f.encuestadoNombreCompleto, leftX, 236, 55, 5.8, "F2");
  c.text("Nombre Completo Encuestado/a", leftX + 66, 47, 5.0, "F1");

  // Bloque Encuestador/a (x: 274..518)
  const enc2X = 274;
  c.text("RUT Encuestador/a*", enc2X, 88, 5.0, "F2");
  c.rect(enc2X + 66, 85, 100, 10, 0.45);
  c.textCentered(f.encuestadorRut, enc2X + 116, 87.5, 5.8, "F1");

  c.line(enc2X + 36, 71, enc2X + 204, 71, 0.5);
  c.text(
    f.encuestadorFirmaConfirmada ? "Firma confirmada" : "",
    enc2X + 86,
    73,
    5.2,
    "F1",
    COLOR_MUTED
  );
  c.text("Firma Encuestador/a*", enc2X + 88, 65, 5.0, "F2");

  c.line(enc2X, 53, enc2X + 240, 53, 0.5);
  c.textFittedCentered(f.encuestadorNombreCompleto, enc2X, 240, 55, 5.8, "F2");
  c.text("Nombre Completo Encuestador/a", enc2X + 70, 47, 5.0, "F1");

  // Texto legal de declaración jurada (y = 22..42)
  c.wrappedLines(
    "El encuestado declara bajo juramento que los datos contenidos en este documento son verídicos a la fecha de la declaración, autorizando su uso y tratamiento exclusivo para fines de evaluación y respuesta ante emergencias por la Ilustre Municipalidad de Valdivia (DGRD) y el Ministerio de Desarrollo Social y Familia conforme a la normativa vigente.",
    leftX,
    39,
    leftW,
    5.5,
    3,
    4.6,
    "F1",
    COLOR_MUTED
  );

  // === 5. APRECIACIÓN DE DAÑO (COLUMNA DERECHA ARRIBA) ===
  c.sectionBar(
    "5. APRECIACIÓN DE DAÑO (Uso exclusivo del Encuestador)",
    rightX,
    255,
    245,
    rightW
  );
  const ad = datosFibe.apreciacionDano;

  // Enseres (x: 524..668)
  c.wrappedLines(
    "¿Qué tan afectados resultaron los enseres?*",
    rightX,
    246,
    115,
    5.8,
    2,
    5.2,
    "F2"
  );
  c.rect(rightX + 120, 236, 16, 14, 0.55);
  c.textCentered(codigoAfectacionEnseres(ad.afectacionEnseres), rightX + 128, 240, 7.2, "F2");
  [
    "1. No afectados",
    "2. Poco afectados",
    "3. Medianamente afectados",
    "4. Muy afectados",
  ].forEach((lbl, idx) => {
    c.text(lbl, rightX, 226 - idx * 8.8, 5.1, "F1");
  });

  // Vivienda (x: 674..820)
  const ad2X = 674;
  c.wrappedLines(
    "¿Qué tan afectada resultó la vivienda?*",
    ad2X,
    246,
    115,
    5.8,
    2,
    5.2,
    "F2"
  );
  c.rect(ad2X + 122, 236, 16, 14, 0.55);
  c.textCentered(codigoAfectacionVivienda(ad.afectacionVivienda), ad2X + 130, 240, 7.2, "F2");
  [
    "1. No afectada",
    "2. Poco afectada",
    "3. Medianamente afectada",
    "4. Muy afectada",
    "5. Destruida",
  ].forEach((lbl, idx) => {
    c.text(lbl, ad2X, 226 - idx * 8.5, 5.1, "F1");
  });

  // Preguntas Sí/No Sección 5
  c.wrappedLines(
    "¿Se observa daño significativo en la vivienda?*",
    rightX,
    180,
    105,
    5.6,
    2,
    5.0,
    "F2"
  );
  c.siNoToggle(rightX + 108, 173, ad.danoSignificativoVivienda);

  c.wrappedLines(
    "¿La vivienda puede ser habitada?*",
    ad2X,
    180,
    98,
    5.6,
    2,
    5.0,
    "F2"
  );
  c.siNoToggle(ad2X + 104, 173, ad.viviendaPuedeSerHabitada);

  // === 6. REDES Y PARTICIPACIÓN (COLUMNA DERECHA ABAJO) ===
  c.sectionBar("6. REDES Y PARTICIPACIÓN", rightX, 155, 165, rightW);
  const rp = datosFibe.redesParticipacion;

  c.wrappedLines(
    "En su grupo familiar, ¿tienen la posibilidad de recibir ayuda en el corto plazo por parte de algún vecino, amigo, familiar u otro?*",
    rightX,
    147,
    256,
    5.6,
    2,
    5.0,
    "F2"
  );
  c.siNoToggle(rightX + 264, 138, rp.puedeRecibirAyudaCortoPlazo);

  c.text("¿Qué tipo de ayuda podría recibir de ellos?", rightX, 128, 5.0, "F2");
  const tiposAyuda: Array<{ key: DatosFichaFibe["redesParticipacion"]["tiposAyuda"][number]; label: string }> = [
    { key: "CUIDADO_INTEGRANTE", label: "En el cuidado de algún integrante" },
    { key: "AYUDA_ECONOMICA", label: "Ayuda económica" },
    { key: "RECUPERACION_ENSERES", label: "En la recuperación de enseres" },
    { key: "USO_TECNOLOGIAS", label: "En el uso de tecnologías" },
    { key: "REPARACION_VIVIENDA", label: "En la reparación de la vivienda" },
    { key: "EMPLEO", label: "Con el empleo" },
  ];
  tiposAyuda.forEach((t, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = rightX + col * 148;
    const ty = 116 - row * 10;
    c.checkbox(tx, ty, 7.5, rp.tiposAyuda.includes(t.key));
    c.textFittedLeft(t.label, tx + 10, 134, ty + 1.5, 4.9, "F1");
  });

  c.wrappedLines(
    "En los últimos 3 meses, ¿usted o alguien de su familia ha participado en algunas de las siguientes organizaciones o grupos organizados?",
    rightX,
    88,
    294,
    5.5,
    2,
    4.9,
    "F2"
  );

  const org = rp.participacionOrganizaciones;
  const orgItems: Array<{ label: string; checked: boolean }> = [
    {
      label: "Juntas de vecinos u otra organización territorial",
      checked: org.juntaVecinosOTerritorial,
    },
    {
      label: "Club deportivo o recreativo",
      checked: org.clubDeportivoORecreativo,
    },
    {
      label: "Organización religiosa o iglesia",
      checked: org.organizacionReligiosaOIglesia,
    },
    {
      label: "Agrupación juvenil, adulto mayor o mujeres",
      checked: org.agrupacionJuvenilAdultoMayorOMujeres,
    },
    { label: "No ha participado", checked: org.noHaParticipado },
    {
      label: org.otro && org.otroDetalle ? `Otro: ${org.otroDetalle}` : "Otro: _________",
      checked: org.otro,
    },
  ];
  orgItems.forEach((item, idx) => {
    const oy = 70 - idx * 9.2;
    c.checkbox(rightX, oy, 7.2, item.checked);
    c.textFittedLeft(item.label, rightX + 10, rightW - 14, oy + 1.5, 4.9, "F1");
  });

  // =========================================================================
  // PÁGINAS ADICIONALES SI HAY MÁS DE 10 INTEGRANTES EN EL HOGAR
  // =========================================================================
  for (let offset = 10; offset < integrantes.length; offset += 10) {
    c.newPage();
    dibujarEncabezadoFibe(c, logo, folioFibe, datosFibe.encabezado);
    dibujarTablaComposicionHogar(
      c,
      integrantes.slice(offset, offset + 10),
      offset + 1,
      505
    );
  }

  return c.buildBuffer(logo);
}
