import { jsPDF } from "jspdf";
import {
  activeItems,
  documentNumber,
  type EventPlan,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import {
  FOOTER_WINE,
  PINK_HEADER_BG,
  PINK_LABEL_BG,
  PINK_TEXT,
  applyBrandFooter,
  drawBrandHeader,
  getImageAsDataUrl,
  longDate,
  parseIsoDate,
  pdfText,
} from "@/lib/quotePdfBrand";
import {
  buildPdfLinesFromHtml,
  drawPdfRichTextLine,
  hasRenderableDescription,
  measureRichTextBlockHeight,
} from "@/lib/pdfRichText";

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

  y = await drawBrandHeader(pdf, {
    y,
    leftX,
    tableWidth,
    number: documentNumber("COT", new Date().getFullYear(), plan.id),
    issued: new Date(),
    client: { name: plan.clientName, dni: plan.client_dni, phone: plan.phone },
    eventRows: [
      { label: "Evento", value: plan.title },
      { label: "Fecha del evento", value: longDate(parseIsoDate(plan.date)) },
      { label: "Dirección", value: plan.address },
    ],
  });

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
  pdfText(pdf, sectionTitle, leftX + 7, y + 6.2, 12, [255, 255, 255], true);
  pdf.setDrawColor(...FOOTER_WINE);
  pdf.setLineWidth(0.3);
  pdf.line(leftX + secW + 4, y + 4.5, leftX + tableWidth, y + 4.5);
  y += 9 + 4;
  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.2);

  // Ítems
  const items = activeItems(plan);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rich = hasRenderableDescription(item.description)
      ? layoutRichBlock(item.description!)
      : null;
    const images = Array.isArray(item.images) ? item.images : [];
    const perRow = 2;
    const imgAreaH = 70;
    // Alto mínimo útil para una fila de imágenes; si no cabe, pasa a la página siguiente.
    const minImgH = 40;
    const hasImages = images.length > 0;
    const pageBottom = pageHeight - bottomMargin;

    // Título + descripción van juntos; la imagen se adapta al espacio restante
    // (así no queda una página en blanco cuando el ítem es alto).
    const keepTogether =
      rowH + (rich ? rich.h : 0) + (hasImages ? minImgH : 0);
    ensureSpace(Math.min(keepTogether, pageBottom - topMargin));

    // Título y precio: una sola fila, sin separador vertical.
    pdf.rect(leftX, y, tableWidth, rowH);
    drawCell(leftX, y, tableWidth - priceColW, rowH, `${i + 1}. ${item.title}`, true, "left", fontSize, { border: false });
    drawCell(leftX + tableWidth - priceColW, y, priceColW, rowH, `S/. ${formatMoney(item.price)}`, true, "right", fontSize, { border: false });
    y += rowH;

    // La descripción se une a la imagen solo si la primera fila cabe en esta página.
    const descJoinsImage = hasImages && y + (rich?.h ?? 0) + minImgH <= pageBottom;

    if (rich) {
      if (descJoinsImage) {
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
      if (pageBottom - y < minImgH) {
        pdf.addPage();
        y = topMargin;
      }
      const areaH = Math.min(imgAreaH, pageBottom - y);
      const chunk = images.slice(k, k + perRow);
      // Una sola imagen en la fila ocupa todo el ancho; dos se reparten la fila.
      const cellW = tableWidth / chunk.length;
      const joinedToDescription = firstRow && rich != null && descJoinsImage;
      // Recuadro de la fila completo, sin divisor vertical entre imágenes.
      // Si continúa la descripción, se omite el borde superior.
      pdf.line(leftX, y, leftX, y + areaH);
      pdf.line(leftX + tableWidth, y, leftX + tableWidth, y + areaH);
      pdf.line(leftX, y + areaH, leftX + tableWidth, y + areaH);
      if (!joinedToDescription) pdf.line(leftX, y, leftX + tableWidth, y);
      for (let c = 0; c < chunk.length; c++) {
        const x = leftX + c * cellW;
        try {
          const dataUrl = await getImageAsDataUrl(chunk[c]);
          const props = pdf.getImageProperties(dataUrl);
          const ratio = Math.min((cellW - 6) / props.width, (areaH - 6) / props.height);
          const w = props.width * ratio;
          const h = props.height * ratio;
          pdf.addImage(dataUrl, "JPEG", x + (cellW - w) / 2, y + (areaH - h) / 2, w, h);
        } catch {
          // Si una imagen falla, se deja el recuadro vacío.
        }
      }
      y += areaH;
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

  applyBrandFooter(pdf, footerH);

  pdf.save(`cotizacion-evento-${plan.id}.pdf`);
}
