import { jsPDF } from "jspdf";
import { API_BASE_URL } from "@/lib/config";
import type { EventPlan } from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import {
  buildPdfLinesFromHtml,
  drawPdfRichTextLine,
  hasRenderableDescription,
  measureRichTextBlockHeight,
} from "@/lib/pdfRichText";

function getImageAsDataUrl(
  url: string,
  outputFormat: "image/jpeg" | "image/png" = "image/jpeg",
) {
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    const isRemote = /^https?:\/\//i.test(url);
    if (isRemote) img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No se pudo procesar la imagen referencial."));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(
        outputFormat === "image/png"
          ? canvas.toDataURL("image/png")
          : canvas.toDataURL("image/jpeg", 0.92),
      );
    };
    img.onerror = () =>
      reject(new Error("No se pudo cargar la imagen referencial para el PDF."));
    img.src = isRemote
      ? `${API_BASE_URL}/image-proxy?url=${encodeURIComponent(url)}`
      : url;
  });
}

const PINK_HEADER_BG: [number, number, number] = [251, 213, 220];
const PINK_LABEL_BG: [number, number, number] = [253, 237, 240];
const FOOTER_WINE: [number, number, number] = [139, 42, 75];
const FOOTER_SOFT_PINK: [number, number, number] = [247, 214, 224];
const PINK_TEXT: [number, number, number] = [136, 19, 55];

const WHATSAPP_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z";

/** Rasteriza el logo de WhatsApp (blanco, fondo transparente) a un PNG. */
function makeWhatsAppIcon(): string | null {
  try {
    if (typeof document === "undefined") return null;
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = "#ffffff";
    ctx.fill(new Path2D(WHATSAPP_PATH));
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/** Pie de página de marca: ola vino, contacto y nube. Se dibuja en cada página. */
function drawBrandFooter(pdf: jsPDF, footerH: number, waIcon: string | null) {
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const top = H - footerH;

  const wave = (offset: number, color: [number, number, number]) => {
    const x0 = 0;
    const y0 = top + offset;
    const ey = top + offset - 2;
    pdf.setFillColor(...color);
    pdf.lines(
      [
        [W * 0.3 - x0, 7 + 0, W * 0.65 - x0, 7 + 0, W - x0, ey - y0],
        [0, H - ey],
        [-W, 0],
      ],
      x0,
      y0,
      [1, 1],
      "F",
      true,
    );
  };
  wave(1, FOOTER_SOFT_PINK);
  wave(4, FOOTER_WINE);

  const white: [number, number, number] = [255, 255, 255];
  const cy = H - 7;
  pdf.setTextColor(...white);
  pdf.setDrawColor(...white);
  pdf.setFillColor(...white);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  const textY = cy + 1.2;

  // WhatsApp
  let x = 14;
  if (waIcon) {
    pdf.addImage(waIcon, "PNG", x, cy - 3.4, 6.8, 6.8);
  } else {
    pdf.setLineWidth(0.5);
    pdf.circle(x + 3, cy, 3, "S");
    pdf.triangle(x + 0.4, cy + 3.4, x + 0.6, cy + 1.2, x + 2.2, cy + 2.6, "F");
    // Auricular: arco curvado con dos extremos redondeados.
    const sx = x + 1.7;
    const sy = cy - 1.5;
    pdf.setLineCap("round");
    pdf.setLineWidth(0.7);
    pdf.lines([[-0.2, 2.1, 1.0, 3.2, 3, 3]], sx, sy, [1, 1], "S");
    pdf.setLineCap("butt");
    pdf.circle(sx, sy, 0.75, "F");
    pdf.circle(sx + 3, sy + 3, 0.75, "F");
  }
  x += 8;
  const phone = "921 338 812";
  pdf.text(phone, x, textY);
  x += pdf.getTextWidth(phone) + 5;

  pdf.setLineWidth(0.3);
  pdf.line(x, cy - 4, x, cy + 4);
  x += 5;

  // Instagram
  pdf.setLineWidth(0.5);
  pdf.roundedRect(x, cy - 3, 6, 6, 1.7, 1.7, "S");
  pdf.circle(x + 3, cy, 1.3, "S");
  pdf.circle(x + 4.7, cy - 1.7, 0.35, "F");
  x += 8;
  const handle = "@flashdeco.pe";
  pdf.text(handle, x, textY);
  x += pdf.getTextWidth(handle) + 5;

  pdf.setLineWidth(0.3);
  pdf.line(x, cy - 4, x, cy + 4);
  x += 5;

  // Eslogan + corazón
  const tag = "Decoración & Eventos";
  pdf.text(tag, x, textY);
  x += pdf.getTextWidth(tag) + 2.5;
  pdf.circle(x + 0.9, cy - 0.6, 0.9, "F");
  pdf.circle(x + 2.5, cy - 0.6, 0.9, "F");
  pdf.triangle(x + 0.05, cy - 0.1, x + 3.35, cy - 0.1, x + 1.7, cy + 1.9, "F");

  // Nube (contorno blanco, interior rosa)
  const cloud = (r: number, color: [number, number, number]) => {
    pdf.setFillColor(...color);
    pdf.circle(W - 22, H - 6 + 0, 5.5 + r, "F");
    pdf.circle(W - 14, H - 8, 6.5 + r, "F");
    pdf.circle(W - 6, H - 5, 5.5 + r, "F");
  };
  cloud(0.6, white);
  cloud(0, FOOTER_SOFT_PINK);

  pdf.setTextColor(0, 0, 0);
  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.2);
}

/**
 * Genera y descarga el PDF de cotización de un evento.
 * Solo incluye precios al cliente: nunca datos de proveedor ni ganancia.
 */
export async function generateEventPlanQuotePdf(plan: EventPlan) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const leftX = 10;
  const topMargin = 10;
  const footerH = 20;
  const bottomMargin = footerH + 6;
  const tableWidth = pageWidth - leftX * 2;
  let y = topMargin;

  const rowH = 10;
  const fontSize = 12;
  const pad = 1.5;
  const priceColW = 40;

  const ensureSpace = (h: number) => {
    if (y + h > pageHeight - bottomMargin) {
      pdf.addPage();
      y = topMargin;
    }
  };

  const drawCell = (
    x: number,
    top: number,
    w: number,
    h: number,
    text: string,
    bold = false,
    align: "left" | "center" | "right" = "left",
    size = fontSize,
    opts: { fill?: boolean | "header"; border?: boolean } = {},
  ) => {
    if (opts.fill) {
      // Tonos rosados de la marca: fondo suave y texto rosa oscuro legible.
      const [r, g, b] = opts.fill === "header" ? PINK_HEADER_BG : PINK_LABEL_BG;
      pdf.setFillColor(r, g, b);
      pdf.rect(x, top, w, h, "FD");
    } else if (opts.border !== false) {
      pdf.rect(x, top, w, h);
    }
    pdf.setFontSize(size);
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    if (opts.fill) pdf.setTextColor(...PINK_TEXT);
    const textX =
      align === "left" ? x + pad : align === "center" ? x + w / 2 : x + w - pad;
    pdf.text(text || "", textX, top + h / 2 + size * 0.12, { align });
    pdf.setTextColor(0, 0, 0);
  };

  const richLineHeight = 5.5;
  const richPadding = 2;

  const layoutRichBlock = (html: string) => {
    pdf.setFontSize(fontSize);
    const lines = buildPdfLinesFromHtml(
      html,
      pdf,
      tableWidth - richPadding * 2,
      fontSize,
    );
    return {
      lines,
      h: measureRichTextBlockHeight(lines.length, richLineHeight, richPadding),
    };
  };

  // Dibuja el texto del bloque (sin borde) empezando en la posición actual.
  const drawRichText = (lines: ReturnType<typeof layoutRichBlock>["lines"]) => {
    let ly = y + richPadding + richLineHeight * 0.8;
    for (const line of lines) {
      drawPdfRichTextLine(pdf, leftX + richPadding, ly, line, fontSize);
      ly += richLineHeight;
    }
  };

  const drawRichBlock = (html: string) => {
    const { lines, h } = layoutRichBlock(html);
    ensureSpace(h);
    pdf.rect(leftX, y, tableWidth, h);
    drawRichText(lines);
    y += h;
  };

  // ───────── Encabezado ─────────
  const GRAY_TEXT: [number, number, number] = [110, 110, 110];
  const DARK_TEXT: [number, number, number] = [38, 38, 38];
  const CARD_BORDER: [number, number, number] = [240, 205, 216];
  const MONTHS = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
    "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  const longDate = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
  const shortDate = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const [ey, em, ed] = plan.date.split("-").map(Number);
  const eventDate = new Date(ey, (em || 1) - 1, ed || 1);
  const issued = new Date();
  const validUntil = new Date(issued);
  validUntil.setDate(validUntil.getDate() + 10);

  const text = (
    str: string,
    x: number,
    baseline: number,
    size: number,
    color: [number, number, number],
    bold = false,
  ) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(str, x, baseline);
    pdf.setTextColor(0, 0, 0);
  };

  // Olas decorativas en la esquina superior derecha
  pdf.setFillColor(...FOOTER_SOFT_PINK);
  pdf.lines(
    [
      [22, 3, 52, 8, 66, 36],
      [0, -36],
    ],
    pageWidth - 66,
    0,
    [1, 1],
    "F",
    true,
  );
  pdf.setFillColor(...PINK_HEADER_BG);
  pdf.lines(
    [
      [14, 2, 34, 6, 44, 24],
      [0, -24],
    ],
    pageWidth - 44,
    0,
    [1, 1],
    "F",
    true,
  );

  // Logo + eslogan
  const logoW = 50;
  const logoH = logoW * (653 / 1319);
  try {
    const logo = await getImageAsDataUrl("/logo-flash.png", "image/png");
    pdf.addImage(logo, "PNG", leftX + 4, y + 2, logoW, logoH);
  } catch {
    // El PDF se genera aun si no se puede cargar el logo.
  }
  const taglineY = y + 2 + logoH + 3;
  const tagline = "Decoración & Eventos";
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  const tagW = pdf.getTextWidth(tagline);
  const tagX = leftX + 4 + (logoW - tagW) / 2;
  text(tagline, tagX, taglineY, 8.5, GRAY_TEXT);
  pdf.setDrawColor(...FOOTER_WINE);
  pdf.setLineWidth(0.2);
  pdf.line(leftX + 4, taglineY - 1, tagX - 2, taglineY - 1);
  pdf.line(tagX + tagW + 2, taglineY - 1, leftX + 4 + logoW, taglineY - 1);

  // Divisor vertical + título + número
  const divX = leftX + 4 + logoW + 8;
  pdf.setDrawColor(...FOOTER_WINE);
  pdf.setLineWidth(0.3);
  pdf.line(divX, y + 6, divX, y + 2 + logoH + 3);
  const titleX = divX + 8;
  text("Cotización", titleX, y + 20, 30, DARK_TEXT, true);
  const quoteNo = `N.º COT-${issued.getFullYear()}-${String(plan.id).padStart(3, "0")}`;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  const noW = pdf.getTextWidth(quoteNo) + 10;
  pdf.setFillColor(...PINK_HEADER_BG);
  pdf.roundedRect(titleX, y + 25, noW, 8, 4, 4, "F");
  text(quoteNo, titleX + 5, y + 30.4, 11, PINK_TEXT);

  y += 2 + logoH + 9;
  pdf.setDrawColor(...CARD_BORDER);
  pdf.setLineWidth(0.3);
  pdf.line(leftX, y, leftX + tableWidth, y);
  y += 6;

  // Fecha de emisión y validez
  const iconBox = (x: number, top: number) => {
    pdf.setFillColor(...PINK_LABEL_BG);
    pdf.roundedRect(x, top, 12, 12, 2.5, 2.5, "F");
    pdf.setDrawColor(...FOOTER_WINE);
    pdf.setLineWidth(0.4);
  };
  iconBox(leftX + 4, y);
  pdf.roundedRect(leftX + 6.5, y + 3.3, 7, 6.2, 1, 1, "S");
  pdf.line(leftX + 6.5, y + 5.6, leftX + 13.5, y + 5.6);
  pdf.line(leftX + 8.6, y + 2.6, leftX + 8.6, y + 4);
  pdf.line(leftX + 11.4, y + 2.6, leftX + 11.4, y + 4);
  text("Fecha de emisión", leftX + 19, y + 4.5, 9, GRAY_TEXT);
  text(longDate(issued), leftX + 19, y + 10.5, 11.5, DARK_TEXT, true);

  const col2X = leftX + tableWidth / 2 + 4;
  pdf.setDrawColor(...CARD_BORDER);
  pdf.setLineWidth(0.3);
  pdf.line(col2X - 5, y + 1, col2X - 5, y + 11);
  iconBox(col2X, y);
  pdf.circle(col2X + 6, y + 6, 3.3, "S");
  pdf.setLineWidth(0.5);
  pdf.lines([[1.2, 1.3], [2.2, -2.6]], col2X + 4.4, y + 6, [1, 1], "S");
  text("Validez de la cotización", col2X + 15, y + 4.5, 9, GRAY_TEXT);
  text("10 días", col2X + 15, y + 10.5, 11.5, DARK_TEXT, true);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11.5);
  const tenW = pdf.getTextWidth("10 días");
  text(`(hasta el ${shortDate(validUntil)})`, col2X + 15 + tenW + 2, y + 10.5, 8.5, GRAY_TEXT);
  y += 18;

  // Tarjetas: información del cliente / detalle del evento
  const gap = 6;
  const cardW = (tableWidth - gap) / 2;
  const barH = 9;
  const wrap = (str: string, w: number, size: number) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(size);
    return pdf.splitTextToSize(str || "-", w) as string[];
  };
  const lineStep = 5;

  const clientLines = wrap(plan.clientName, cardW - 10, 11.5);
  const leftBody = 5 + 3.5 + clientLines.length * lineStep + 4 + 1 + 4 + 3.5 + lineStep + 3;
  const evtRows: { label: string; lines: string[] }[] = [
    { label: "Evento", lines: wrap(plan.title, cardW - 42, 10.5) },
    { label: "Fecha del evento", lines: [longDate(eventDate)] },
    { label: "Dirección", lines: wrap(plan.address, cardW - 42, 10.5) },
  ];
  const rowHs = evtRows.map((r) => Math.max(9, r.lines.length * lineStep + 4));
  const rightBody = rowHs.reduce((a, b) => a + b, 0) + 3;
  const cardH = barH + Math.max(leftBody, rightBody);
  ensureSpace(cardH + 4);

  const drawCard = (x: number, title: string) => {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(x, y, cardW, cardH, 3, 3, "F");
    pdf.setFillColor(...PINK_HEADER_BG);
    pdf.roundedRect(x, y, cardW, barH + 4, 3, 3, "F");
    pdf.setFillColor(255, 255, 255);
    pdf.rect(x + 0.2, y + barH, cardW - 0.4, 5, "F");
    pdf.setDrawColor(...CARD_BORDER);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(x, y, cardW, cardH, 3, 3, "S");
    text(title, x + 6, y + 6.2, 12, PINK_TEXT, true);
  };

  // Cliente
  const cx = leftX;
  drawCard(cx, "Información del cliente");
  let cy2 = y + barH + 5;
  text("Cliente", cx + 5, cy2, 8.5, PINK_TEXT, true);
  cy2 += 4.8;
  for (const l of clientLines) {
    text(l, cx + 5, cy2, 11.5, DARK_TEXT, true);
    cy2 += lineStep;
  }
  cy2 += -1;
  pdf.setDrawColor(...CARD_BORDER);
  pdf.setLineWidth(0.3);
  pdf.line(cx + 5, cy2, cx + cardW - 5, cy2);
  cy2 += 4.5;
  const half = cardW / 2;
  pdf.line(cx + half, cy2 - 1, cx + half, cy2 + 10);
  text("DNI", cx + 5, cy2 + 1.5, 8.5, PINK_TEXT, true);
  text(plan.client_dni ?? "-", cx + 5, cy2 + 7, 11.5, DARK_TEXT, true);
  text("Teléfono", cx + half + 5, cy2 + 1.5, 8.5, PINK_TEXT, true);
  text((plan.phone ?? "").replace(/\D/g, "") || "-", cx + half + 5, cy2 + 7, 11.5, DARK_TEXT, true);

  // Evento
  const ex = leftX + cardW + gap;
  drawCard(ex, "Detalle del evento");
  let ry = y + barH + 3;
  evtRows.forEach((row, i) => {
    text(row.label, ex + 5, ry + 6, 8.5, PINK_TEXT, true);
    row.lines.forEach((l, k) => {
      text(l, ex + 37, ry + 6 + k * lineStep, 10.5, DARK_TEXT);
    });
    ry += rowHs[i];
    if (i < evtRows.length - 1) {
      pdf.setDrawColor(...CARD_BORDER);
      pdf.setLineWidth(0.3);
      pdf.line(ex + 5, ry, ex + cardW - 5, ry);
    }
  });
  y += cardH + 6;

  if (hasRenderableDescription(plan.description)) {
    ensureSpace(rowH * 2);
    drawCell(leftX, y, tableWidth, rowH, "Descripción", true, "left", fontSize, { fill: true });
    y += rowH;
    drawRichBlock(plan.description!);
    y += 6;
  }

  // Cabecera de sección "Propuesta del servicio"
  ensureSpace(rowH + 4);
  const sectionTitle = "Propuesta del servicio";
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  const secW = pdf.getTextWidth(sectionTitle) + 14;
  pdf.setFillColor(...FOOTER_WINE);
  pdf.roundedRect(leftX, y, secW, 9, 4.5, 4.5, "F");
  text(sectionTitle, leftX + 7, y + 6.2, 12, [255, 255, 255], true);
  pdf.setDrawColor(...FOOTER_WINE);
  pdf.setLineWidth(0.3);
  pdf.line(leftX + secW + 4, y + 4.5, leftX + tableWidth, y + 4.5);
  y += 9 + 4;
  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.2);

  // Ítems
  for (let i = 0; i < plan.items.length; i++) {
    const item = plan.items[i];
    const rich = hasRenderableDescription(item.description)
      ? layoutRichBlock(item.description!)
      : null;
    const images = Array.isArray(item.images) ? item.images : [];
    const perRow = 2;
    const imgAreaH = 70;
    const hasImages = images.length > 0;

    // La descripción y la primera fila de imágenes van juntas (sin línea entre ellas).
    const keepTogether =
      rowH + (rich ? rich.h : 0) + (hasImages ? imgAreaH : 0);
    ensureSpace(Math.min(keepTogether, pageHeight - topMargin - bottomMargin));

    // Título y precio: una sola fila, sin separador vertical.
    pdf.rect(leftX, y, tableWidth, rowH);
    drawCell(leftX, y, tableWidth - priceColW, rowH, `${i + 1}. ${item.title}`, true, "left", fontSize, { border: false });
    drawCell(leftX + tableWidth - priceColW, y, priceColW, rowH, `S/. ${formatMoney(item.price)}`, true, "right", fontSize, { border: false });
    y += rowH;

    if (rich) {
      if (hasImages) {
        // Lados izquierdo y derecho; el borde inferior lo omite para unirse a la imagen.
        pdf.line(leftX, y, leftX, y + rich.h);
        pdf.line(leftX + tableWidth, y, leftX + tableWidth, y + rich.h);
      } else {
        pdf.rect(leftX, y, tableWidth, rich.h);
      }
      drawRichText(rich.lines);
      y += rich.h;
    }

    let firstRow = true;
    for (let k = 0; k < images.length; k += perRow) {
      ensureSpace(imgAreaH);
      const chunk = images.slice(k, k + perRow);
      // Una sola imagen en la fila ocupa todo el ancho; dos se reparten la fila.
      const cellW = tableWidth / chunk.length;
      const joinedToDescription = firstRow && rich != null;
      // Recuadro de la fila completo, sin divisor vertical entre imágenes.
      // Si continúa la descripción, se omite el borde superior.
      pdf.line(leftX, y, leftX, y + imgAreaH);
      pdf.line(leftX + tableWidth, y, leftX + tableWidth, y + imgAreaH);
      pdf.line(leftX, y + imgAreaH, leftX + tableWidth, y + imgAreaH);
      if (!joinedToDescription) pdf.line(leftX, y, leftX + tableWidth, y);
      for (let c = 0; c < chunk.length; c++) {
        const x = leftX + c * cellW;
        try {
          const dataUrl = await getImageAsDataUrl(chunk[c]);
          const props = pdf.getImageProperties(dataUrl);
          const ratio = Math.min((cellW - 6) / props.width, (imgAreaH - 6) / props.height);
          const w = props.width * ratio;
          const h = props.height * ratio;
          pdf.addImage(dataUrl, "JPEG", x + (cellW - w) / 2, y + (imgAreaH - h) / 2, w, h);
        } catch {
          // Si una imagen falla, se deja el recuadro vacío.
        }
      }
      y += imgAreaH;
      firstRow = false;
    }
  }

  // Total
  ensureSpace(rowH);
  drawCell(leftX, y, tableWidth - priceColW, rowH, "Total", true, "right");
  drawCell(leftX + tableWidth - priceColW, y, priceColW, rowH, `S/. ${formatMoney(plan.total)}`, true, "right");
  y += rowH + 8;

  const terms = [
    "La presente cotización tiene carácter informativo y no constituye un contrato ni implica la reserva de la fecha del evento. Los precios y servicios detallados tienen una validez de diez (10) días calendario a partir de su fecha de emisión. Transcurrido dicho plazo, estarán sujetos a actualización y disponibilidad.",
    "La reserva del evento se hará efectiva únicamente previa confirmación y abono del adelanto correspondiente.",
  ];
  const referentialNote = "Las imágenes mostradas son referenciales";
  const lineH = 6;
  pdf.setFontSize(fontSize);
  pdf.setFont("helvetica", "normal");
  const paragraphs = terms.map(
    (t) => pdf.splitTextToSize(t, tableWidth) as string[],
  );
  const termsH =
    lineH + 2 + paragraphs.reduce((sum, p) => sum + p.length * lineH + 3, 0) + lineH;
  ensureSpace(termsH);
  pdf.setFont("helvetica", "bold");
  pdf.text("Términos y condiciones de la cotización", leftX, y);
  y += lineH + 2;
  pdf.setFont("helvetica", "normal");
  for (const lines of paragraphs) {
    pdf.text(lines, leftX, y);
    y += lines.length * lineH + 3;
  }
  pdf.setFont("helvetica", "bold");
  pdf.text(referentialNote, leftX, y);

  const waIcon = makeWhatsAppIcon();
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    drawBrandFooter(pdf, footerH, waIcon);
  }

  pdf.save(`cotizacion-evento-${plan.id}.pdf`);
}
