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

function formatDateForPdf(dateStr: string) {
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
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
  const bottomMargin = 12;
  const tableWidth = pageWidth - leftX * 2;
  let y = topMargin;

  const rowH = 10;
  const fontSize = 12;
  const pad = 1.5;
  const rightColW = 55;
  const leftColW = tableWidth - rightColW;
  const labelCol = 40;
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
  ) => {
    pdf.rect(x, top, w, h);
    pdf.setFontSize(size);
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    const textX =
      align === "left" ? x + pad : align === "center" ? x + w / 2 : x + w - pad;
    pdf.text(text || "", textX, top + h / 2 + size * 0.12, { align });
  };

  const drawRichBlock = (html: string) => {
    const lineHeight = 5.5;
    const padding = 2;
    pdf.setFontSize(fontSize);
    const lines = buildPdfLinesFromHtml(html, pdf, tableWidth - padding * 2, fontSize);
    const h = measureRichTextBlockHeight(lines.length, lineHeight, padding);
    ensureSpace(h);
    pdf.rect(leftX, y, tableWidth, h);
    let ly = y + padding + lineHeight * 0.8;
    for (const line of lines) {
      drawPdfRichTextLine(pdf, leftX + padding, ly, line, fontSize);
      ly += lineHeight;
    }
    y += h;
  };

  // Encabezado con logo
  const logoW = 34;
  const logoH = 14;
  const headerH = Math.max(rowH + 2, logoH + 4);
  drawCell(leftX, y, leftColW, headerH, "Cotización", true);
  drawCell(leftX + leftColW, y, rightColW, headerH, "");
  try {
    const logo = await getImageAsDataUrl("/logo-flash.png", "image/png");
    pdf.addImage(logo, "PNG", leftX + tableWidth - logoW - 2, y + (headerH - logoH) / 2, logoW, logoH);
  } catch {
    // El PDF se genera aun si no se puede cargar el logo.
  }
  y += headerH;

  drawCell(leftX, y, labelCol, rowH, "Evento", true);
  drawCell(leftX + labelCol, y, tableWidth - labelCol, rowH, plan.title);
  y += rowH;
  drawCell(leftX, y, labelCol, rowH, "DNI", true);
  drawCell(leftX + labelCol, y, tableWidth - labelCol, rowH, plan.client_dni ?? "-");
  y += rowH;
  drawCell(leftX, y, labelCol, rowH, "Cliente", true);
  drawCell(leftX + labelCol, y, tableWidth - labelCol, rowH, plan.clientName);
  y += rowH;

  const halfW = tableWidth / 2;
  drawCell(leftX, y, labelCol, rowH, "Fecha", true);
  drawCell(leftX + labelCol, y, halfW - labelCol, rowH, formatDateForPdf(plan.date), false, "center");
  drawCell(leftX + halfW, y, 35, rowH, "Teléfono", true);
  drawCell(
    leftX + halfW + 35,
    y,
    halfW - 35,
    rowH,
    (plan.phone ?? "").replace(/\D/g, "") || "-",
    false,
    "right",
  );
  y += rowH;
  drawCell(leftX, y, labelCol, rowH, "Dirección", true);
  drawCell(leftX + labelCol, y, tableWidth - labelCol, rowH, plan.address);
  y += rowH;

  if (hasRenderableDescription(plan.description)) {
    ensureSpace(rowH * 2);
    drawCell(leftX, y, tableWidth, rowH, "Descripción", true);
    y += rowH;
    drawRichBlock(plan.description!);
  }

  // Ítems
  for (let i = 0; i < plan.items.length; i++) {
    const item = plan.items[i];
    ensureSpace(rowH * 2);
    y += 3;
    drawCell(leftX, y, tableWidth - priceColW, rowH, `${i + 1}. ${item.title}`, true);
    drawCell(leftX + tableWidth - priceColW, y, priceColW, rowH, `S/. ${formatMoney(item.price)}`, true, "right");
    y += rowH;

    if (hasRenderableDescription(item.description)) {
      drawRichBlock(item.description!);
    }

    const images = Array.isArray(item.images) ? item.images : [];
    const perRow = 2;
    const imgAreaH = 70;
    const gap = 2;
    const cellW = (tableWidth - gap * (perRow - 1)) / perRow;
    for (let k = 0; k < images.length; k += perRow) {
      ensureSpace(imgAreaH);
      const chunk = images.slice(k, k + perRow);
      for (let c = 0; c < chunk.length; c++) {
        const x = leftX + c * (cellW + gap);
        pdf.rect(x, y, cellW, imgAreaH);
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
    }
  }

  // Total
  y += 3;
  ensureSpace(rowH);
  drawCell(leftX, y, tableWidth - priceColW, rowH, "Total", true, "right");
  drawCell(leftX + tableWidth - priceColW, y, priceColW, rowH, `S/. ${formatMoney(plan.total)}`, true, "right");
  y += rowH + 8;

  const terms = [
    "La presente cotización tiene carácter informativo y no constituye un contrato ni implica la reserva de la fecha del evento. Los precios y servicios detallados tienen una validez de diez (10) días calendario a partir de su fecha de emisión. Transcurrido dicho plazo, estarán sujetos a actualización y disponibilidad.",
    "La reserva del evento se hará efectiva únicamente previa confirmación y abono del adelanto correspondiente.",
  ];
  const lineH = 6;
  pdf.setFontSize(fontSize);
  pdf.setFont("helvetica", "normal");
  const paragraphs = terms.map(
    (t) => pdf.splitTextToSize(t, tableWidth) as string[],
  );
  const termsH =
    lineH + 2 + paragraphs.reduce((sum, p) => sum + p.length * lineH + 3, 0);
  ensureSpace(termsH);
  pdf.setFont("helvetica", "bold");
  pdf.text("Términos y condiciones de la cotización", leftX, y);
  y += lineH + 2;
  pdf.setFont("helvetica", "normal");
  for (const lines of paragraphs) {
    pdf.text(lines, leftX, y);
    y += lines.length * lineH + 3;
  }

  pdf.save(`cotizacion-evento-${plan.id}.pdf`);
}
