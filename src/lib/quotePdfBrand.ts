import type { jsPDF } from "jspdf";
import { API_BASE_URL } from "@/lib/config";

export function getImageAsDataUrl(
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
      // JPEG no tiene transparencia: sin fondo blanco saldría negro.
      if (outputFormat !== "image/png") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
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

export const PINK_HEADER_BG: [number, number, number] = [251, 213, 220];
export const PINK_LABEL_BG: [number, number, number] = [253, 237, 240];
export const FOOTER_WINE: [number, number, number] = [139, 42, 75];
export const FOOTER_SOFT_PINK: [number, number, number] = [247, 214, 224];
export const PINK_TEXT: [number, number, number] = [136, 19, 55];

export const GRAY_TEXT: [number, number, number] = [110, 110, 110];
export const DARK_TEXT: [number, number, number] = [38, 38, 38];
export const CARD_BORDER: [number, number, number] = [240, 205, 216];

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export function longDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, "0")} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}

export function shortDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Solo dígitos y sin prefijo de país de Perú (51 / +51). */
export function localPhone(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.startsWith("51") && digits.length > 9 ? digits.slice(2) : digits;
}

/** Convierte "YYYY-MM-DD" a Date local. */
export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Escribe texto con color/tamaño/estilo y restaura el color negro. */
export function pdfText(
  pdf: jsPDF,
  str: string,
  x: number,
  baseline: number,
  size: number,
  color: [number, number, number],
  bold = false,
) {
  pdf.setFont("helvetica", bold ? "bold" : "normal");
  pdf.setFontSize(size);
  pdf.setTextColor(...color);
  pdf.text(str, x, baseline);
  pdf.setTextColor(0, 0, 0);
}

const WHATSAPP_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z";

/** Rasteriza el logo de WhatsApp (blanco, fondo transparente) a un PNG. */
export function makeWhatsAppIcon(): string | null {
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


/** Dibuja el pie de marca en todas las páginas del documento. */
export function applyBrandFooter(pdf: jsPDF, footerH: number) {
  const waIcon = makeWhatsAppIcon();
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    drawBrandFooter(pdf, footerH, waIcon);
  }
}

export type BrandHeaderOptions = {
  y: number;
  leftX: number;
  tableWidth: number;
  /** Ej. "COT-2026-001" (se muestra como "N.º COT-2026-001"). */
  number: string;
  issued: Date;
  client: { name: string; dni?: string | null; phone?: string | null };
  eventRows: { label: string; value: string }[];
  /** Días de validez de la cotización (por defecto 10). */
  validityDays?: number;
  /** Tarjetas una debajo de otra (por defecto lado a lado). */
  stackCards?: boolean;
  /** Tarjetas más bajas (cliente en una sola fila). Solo aplica con stackCards. */
  compact?: boolean;
};

/** Encabezado de marca (logo, título, fechas y tarjetas). Devuelve la nueva posición Y. */
export async function drawBrandHeader(
  pdf: jsPDF,
  opts: BrandHeaderOptions,
): Promise<number> {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const text = (
    str: string,
    x: number,
    baseline: number,
    size: number,
    color: [number, number, number],
    bold = false,
  ) => pdfText(pdf, str, x, baseline, size, color, bold);
  const issued = opts.issued;
  const validityDays = opts.validityDays ?? 10;
  const validUntil = new Date(issued);
  validUntil.setDate(validUntil.getDate() + validityDays);
  let y = opts.y;
  const leftX = opts.leftX;
  const tableWidth = opts.tableWidth;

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
  const quoteNo = `N.º ${opts.number}`;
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
  const validityLabel = `${validityDays} días`;
  text(validityLabel, col2X + 15, y + 10.5, 11.5, DARK_TEXT, true);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11.5);
  const tenW = pdf.getTextWidth(validityLabel);
  text(`(hasta el ${shortDate(validUntil)})`, col2X + 15 + tenW + 2, y + 10.5, 8.5, GRAY_TEXT);
  y += 18;

  // Tarjetas: información del cliente / detalle del evento
  const stacked = opts.stackCards === true;
  const compact = stacked && opts.compact === true;
  const gap = 6;
  const cardW = stacked ? tableWidth : (tableWidth - gap) / 2;
  const barH = compact ? 8 : 9;
  const wrap = (str: string, w: number, size: number, bold = true) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    return pdf.splitTextToSize(str || "-", w) as string[];
  };
  const lineStep = 5;

  // En modo compacto: cliente, DNI y teléfono en una sola fila.
  const dniX = leftX + cardW * 0.6;
  const phoneX = leftX + cardW * 0.8;
  const clientLines = wrap(
    opts.client.name,
    compact ? dniX - leftX - 8 : cardW - 10,
    compact ? 10.5 : 11.5,
    !compact,
  );
  const leftBody = compact
    ? 4.5 + 4.5 + (clientLines.length - 1) * lineStep + 2
    : 5 + 3.5 + clientLines.length * lineStep + 4 + 1 + 4 + 3.5 + lineStep + 3;
  const evtRows: { label: string; lines: string[] }[] = opts.eventRows.map((r) => ({
    label: r.label,
    lines: wrap(r.value, cardW - 42, 10.5),
  }));
  const minRowH = compact ? 7.5 : 9;
  const rowHs = evtRows.map((r) =>
    Math.max(minRowH, r.lines.length * lineStep + (compact ? 2.5 : 4)),
  );
  const rightBody = rowHs.reduce((a, b) => a + b, 0) + (compact ? 1.5 : 3);
  const sharedH = barH + Math.max(leftBody, rightBody);
  const clientH = stacked ? barH + leftBody : sharedH;
  const eventH = stacked ? barH + rightBody : sharedH;

  const mergedH = barH + leftBody + 1.5 + rightBody;

  const drawCard = (x: number, top: number, h: number, title: string) => {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(x, top, cardW, h, 3, 3, "F");
    pdf.setFillColor(...PINK_HEADER_BG);
    pdf.roundedRect(x, top, cardW, barH + 4, 3, 3, "F");
    pdf.setFillColor(255, 255, 255);
    pdf.rect(x + 0.2, top + barH, cardW - 0.4, 5, "F");
    pdf.setDrawColor(...CARD_BORDER);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(x, top, cardW, h, 3, 3, "S");
    text(title, x + 6, top + (compact ? 5.6 : 6.2), compact ? 10.5 : 12, PINK_TEXT, true);
  };

  // Cliente
  const cx = leftX;
  // En modo compacto, cliente y evento comparten una sola tarjeta.
  drawCard(cx, y, compact ? mergedH : clientH, compact ? "Detalles del evento" : "Información del cliente");
  if (compact) {
    const baseY = y + barH + 4.5;
    text("Cliente", cx + 5, baseY, 8.5, PINK_TEXT, true);
    text("DNI", dniX, baseY, 8.5, PINK_TEXT, true);
    text("Teléfono", phoneX, baseY, 8.5, PINK_TEXT, true);
    clientLines.forEach((l, k) => {
      text(l, cx + 5, baseY + 4.5 + k * lineStep, 10.5, DARK_TEXT);
    });
    text(opts.client.dni || "-", dniX, baseY + 4.5, 10.5, DARK_TEXT);
    text(
      localPhone(opts.client.phone) || "-",
      phoneX,
      baseY + 4.5,
      10.5,
      DARK_TEXT,
    );
  } else {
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
    text(opts.client.dni || "-", cx + 5, cy2 + 7, 11.5, DARK_TEXT, true);
    text("Teléfono", cx + half + 5, cy2 + 1.5, 8.5, PINK_TEXT, true);
    text(localPhone(opts.client.phone) || "-", cx + half + 5, cy2 + 7, 11.5, DARK_TEXT, true);
  }

  // Evento (al lado o debajo del cliente)
  const ex = stacked ? leftX : leftX + cardW + gap;
  const eventTop = compact ? y + barH + leftBody : stacked ? y + clientH + 3 : y;
  if (compact) {
    pdf.setDrawColor(...CARD_BORDER);
    pdf.setLineWidth(0.3);
    pdf.line(ex + 5, eventTop + 0.5, ex + cardW - 5, eventTop + 0.5);
  } else {
    drawCard(ex, eventTop, eventH, "Detalle del evento");
  }
  let ry = compact ? eventTop + 1.5 : eventTop + barH + 3;
  evtRows.forEach((row, i) => {
    const off = compact ? 5 : 6;
    text(row.label, ex + 5, ry + off, 8.5, PINK_TEXT, true);
    row.lines.forEach((l, k) => {
      text(l, ex + 37, ry + off + k * lineStep, 10.5, DARK_TEXT);
    });
    ry += rowHs[i];
    if (i < evtRows.length - 1) {
      pdf.setDrawColor(...CARD_BORDER);
      pdf.setLineWidth(0.3);
      pdf.line(ex + 5, ry, ex + cardW - 5, ry);
    }
  });
  y = compact ? y + mergedH + 3 : eventTop + eventH + (stacked ? 4 : 6);
  return y;

}
