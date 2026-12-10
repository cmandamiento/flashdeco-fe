import { jsPDF } from "jspdf";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import { CONTRACT_TEMPLATE } from "@/lib/contractTemplate";
import {
  daysBetween,
  documentNumber,
  PENALTY_TIERS,
  penaltyAmount,
  type EventAddendum,
  type EventDocumentItem,
  type EventPlan,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import {
  buildPdfLinesFromHtml,
  drawPdfRichTextLine,
  hasRenderableDescription,
} from "@/lib/pdfRichText";
import {
  applyBrandFooter,
  getImageAsDataUrl,
  longDate,
  parseIsoDate,
} from "@/lib/quotePdfBrand";

const FOOTER_H = 20;
const LEFT = 18;
const TOP = 14;
const FONT = 10;
const LINE = 4.8;

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Texto con **negritas** a HTML para el renderizador de texto enriquecido. */
const inline = (text: string) =>
  escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const date = (iso: string) => longDate(parseIsoDate(iso));
/** "26 de diciembre de 2026 a las 14:00" */
const moment = (iso: string, time: string) => `${date(iso)} a las ${time}`;
const money = (value: number) => `S/ ${formatMoney(value)}`;
const contractNumber = (plan: EventPlan) =>
  documentNumber("CON", plan.contract!.issued_at.slice(0, 4), plan.id);

type Provider = {
  name: string;
  dni: string;
  address: string;
  bank_account: string;
  cci: string;
  yape: string;
};

/** Datos del prestador; sin ellos no se genera ningún documento. */
async function getProvider(): Promise<Provider> {
  const res = await fetch(`${API_BASE_URL}/contract/provider`, {
    headers: getAuthHeaders(),
    credentials: "omit",
  });
  if (!res.ok) throw new Error("No se pudieron cargar los datos del contrato.");
  return res.json();
}

/** Documento A4 con salto de página automático. */
async function createDocument(provider: Provider) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth() - LEFT * 2;
  const bottom = pdf.internal.pageSize.getHeight() - FOOTER_H - 6;
  let y = TOP;

  const ensure = (height: number) => {
    if (y + height > bottom) {
      pdf.addPage();
      y = TOP;
    }
  };

  const gap = (height = 2.5) => {
    y += height;
  };

  const html = (source: string, indent = 0) => {
    pdf.setFontSize(FONT);
    for (const line of buildPdfLinesFromHtml(
      source,
      pdf,
      width - indent,
      FONT,
    )) {
      ensure(LINE);
      drawPdfRichTextLine(pdf, LEFT + indent, y + 3.4, line, FONT);
      y += LINE;
    }
  };

  const paragraph = (text: string) => {
    html(`<p>${inline(text)}</p>`);
    gap();
  };

  const list = (items: string[]) => {
    html(`<ul>${items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`);
    gap();
  };

  const heading = (text: string, size = 11, center = false) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(text, width) as string[];
    // El título no debe quedar solo al final de una página.
    ensure(lines.length * 5.5 + 12);
    gap(1.5);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(size);
    for (const line of lines) {
      if (center) {
        pdf.text(line, LEFT + width / 2, y + 4, { align: "center" });
      } else {
        pdf.text(line, LEFT, y + 4);
      }
      y += 5.5;
    }
    gap();
  };

  const table = (rows: [string, string][], boldLast = false) => {
    const rowH = 7;
    ensure(rowH * rows.length);
    pdf.setDrawColor(180, 180, 180);
    pdf.setLineWidth(0.2);
    rows.forEach(([label, value], i) => {
      const bold = boldLast && i === rows.length - 1;
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(FONT);
      pdf.rect(LEFT, y, width - 55, rowH);
      pdf.rect(LEFT + width - 55, y, 55, rowH);
      pdf.text(label, LEFT + 2, y + 4.7);
      pdf.text(value, LEFT + width - 2, y + 4.7, { align: "right" });
      y += rowH;
    });
    gap(4);
  };

  /** Imágenes referenciales, tres por fila. */
  const pictures = async (
    urls: string[],
    onRow?: (height: number) => void,
    inset = 0,
  ) => {
    const cellW = (width - inset * 2) / 3;
    for (let k = 0; k < urls.length; k += 3) {
      const row = [];
      for (const [column, url] of urls.slice(k, k + 3).entries()) {
        try {
          const data = await getImageAsDataUrl(url);
          const props = pdf.getImageProperties(data);
          const ratio = Math.min((cellW - 4) / props.width, 38 / props.height);
          row.push({
            data,
            column,
            w: props.width * ratio,
            h: props.height * ratio,
          });
        } catch {
          // El documento se genera aunque una imagen falle.
        }
      }
      if (row.length === 0) continue;
      // La fila mide lo que su imagen más alta.
      const rowH = Math.max(...row.map((image) => image.h)) + 4;
      ensure(rowH);
      onRow?.(rowH);
      for (const { data, column, w, h } of row) {
        pdf.addImage(data, "JPEG", LEFT + inset + column * cellW, y + 2, w, h);
      }
      y += rowH;
    }
  };

  const services = async (items: EventDocumentItem[]) => {
    for (const [index, item] of items.entries()) {
      ensure(LINE * 3);
      paragraph(`**${index + 1}. ${item.title} — ${money(item.price)}**`);
      if (hasRenderableDescription(item.description)) {
        html(item.description!, 4);
        gap();
      }
      await pictures(item.images);
    }
  };

  /**
   * Cuadro de la sección "Servicios contratados": cada ítem lleva debajo su
   * descripción y sus imágenes referenciales.
   */
  const servicesTable = async (items: EventDocumentItem[], total: number) => {
    const widths = [width - 85, 15, 35, 35];
    const border = () => {
      pdf.setDrawColor(180, 180, 180);
      pdf.setLineWidth(0.2);
    };
    const row = (cells: string[], bold = false, keepWithNext = 0) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(FONT);
      const name = pdf.splitTextToSize(cells[0], widths[0] - 4) as string[];
      const rowH = name.length * LINE + 2.2;
      ensure(rowH + keepWithNext);
      border();
      let x = LEFT;
      widths.forEach((w, i) => {
        pdf.rect(x, y, w, rowH);
        if (i === 0) pdf.text(name, x + 2, y + 4.7);
        else pdf.text(cells[i], x + w - 2, y + 4.7, { align: "right" });
        x += w;
      });
      y += rowH;
    };
    // Bordes laterales de un tramo del detalle; se llama tras `ensure`.
    const sides = (height: number) => {
      border();
      // Al empezar una página se cierra el cuadro por arriba.
      if (y === TOP) pdf.line(LEFT, y, LEFT + width, y);
      pdf.line(LEFT, y, LEFT, y + height);
      pdf.line(LEFT + width, y, LEFT + width, y + height);
    };
    const space = (height: number) => {
      ensure(height);
      sides(height);
      y += height;
    };

    row(["Descripción", "Cant.", "P. unitario", "Subtotal"], true);
    for (const item of items) {
      const described = hasRenderableDescription(item.description);
      const detailed = described || item.images.length > 0;
      // El título no debe quedar solo al final de una página.
      row(
        [item.title, "1", money(item.price), money(item.price)],
        detailed,
        described ? LINE * 3 : item.images.length > 0 ? 44 : 0,
      );
      if (!detailed) continue;
      space(1.5);
      if (described) {
        pdf.setFontSize(FONT);
        for (const line of buildPdfLinesFromHtml(
          item.description!,
          pdf,
          width - 8,
          FONT,
        )) {
          ensure(LINE);
          sides(LINE);
          drawPdfRichTextLine(pdf, LEFT + 4, y + 3.4, line, FONT);
          y += LINE;
        }
      }
      await pictures(item.images, sides, 2);
      space(1.5);
      border();
      pdf.line(LEFT, y, LEFT + width, y);
    }
    row(["TOTAL", "", "", money(total)], true);
    gap(4);
  };

  const penaltyTable = (total: number) => {
    table([
      ["Anticipación de la cancelación", "Penalidad"],
      ...PENALTY_TIERS.map((t): [string, string] => [
        t.label,
        `${t.upTo ? "Hasta " : ""}${t.percent}% (${money(penaltyAmount(total, t.percent))})`,
      ]),
    ]);
  };

  const signatures = (clientName: string, clientDni: string) => {
    ensure(45);
    y += 22;
    const colW = width / 2 - 8;
    [
      ["EL PRESTADOR", provider.name, provider.dni],
      ["EL CLIENTE", clientName, clientDni],
    ].forEach(([role, name, dni], i) => {
      const x = LEFT + i * (colW + 16);
      pdf.setDrawColor(0, 0, 0);
      pdf.line(x, y, x + colW, y);
      pdf.setFontSize(9);
      pdf.setFont("helvetica", "bold");
      pdf.text(role, x, y + 5);
      pdf.setFont("helvetica", "normal");
      const lines = pdf.splitTextToSize(name, colW) as string[];
      pdf.text(lines, x, y + 10);
      pdf.text(`DNI: ${dni}`, x, y + 10 + lines.length * 4.2);
    });
    y += 24;
  };

  try {
    const logo = await getImageAsDataUrl("/logo-flash.png", "image/png");
    pdf.addImage(logo, "PNG", LEFT + width / 2 - 20, y - 4, 40, 40 * (653 / 1319), undefined, "FAST");
    y += 19;
  } catch {
    // El documento se genera aunque no cargue el logo.
  }

  const save = (name: string) => {
    applyBrandFooter(pdf, FOOTER_H);
    pdf.save(name);
  };

  return {
    heading,
    paragraph,
    list,
    html,
    gap,
    ensure,
    table,
    services,
    servicesTable,
    penaltyTable,
    signatures,
    save,
  };
}

export async function generateContractPdf(plan: EventPlan) {
  const contract = plan.contract;
  if (!contract) throw new Error("Este evento no tiene contrato.");
  const provider = await getProvider();
  const doc = await createDocument(provider);
  const values: Record<string, string> = {
    prestador: provider.name,
    prestador_dni: provider.dni,
    prestador_domicilio: provider.address,
    cuenta_bcp: provider.bank_account,
    cci: provider.cci,
    yape: provider.yape,
    numero: contractNumber(plan),
    fecha_emision: date(contract.issued_at),
    cliente: contract.client_name,
    dni: contract.client_dni,
    domicilio: contract.client_address,
    tipo_evento: contract.title,
    fecha_evento: date(contract.date),
    lugar: contract.address,
    horario: `De ${contract.schedule.start} a ${contract.schedule.end}`,
    montaje: moment(
      contract.schedule.setup_date ?? contract.date,
      contract.schedule.setup,
    ),
    desmontaje: moment(
      contract.schedule.teardown_date ?? contract.date,
      contract.schedule.teardown,
    ),
    tematica: contract.category ?? "-",
    invitados: String(contract.guests),
    total: formatMoney(contract.total),
  };

  const blocks = CONTRACT_TEMPLATE.trim().split(/\n\s*\n/);
  // El último título, su texto y las firmas van en la misma página.
  const closing = blocks.findLastIndex((block) => block.startsWith("## "));
  for (const [index, block] of blocks.entries()) {
    if (index === closing) doc.ensure(75);
    if (block === "{{servicios}}") {
      await doc.servicesTable(contract.items, contract.total);
      continue;
    }
    if (block === "{{tabla_penalidades}}") {
      doc.penaltyTable(contract.total);
      continue;
    }
    if (block === "{{firmas}}") {
      doc.signatures(contract.client_name, contract.client_dni);
      continue;
    }
    const text = block.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? "");
    const title = text.match(/^(#{1,3}) ([\s\S]*)$/);
    if (title) {
      const level = title[1].length;
      doc.heading(
        title[2].replace(/\n/g, " "),
        [13.5, 11, 10.5][level - 1],
        level === 1,
      );
    } else if (text.startsWith("- ")) {
      doc.list(
        text
          .slice(2)
          .split("\n- ")
          .map((item) => item.replace(/\n\s*/g, " ")),
      );
    } else {
      doc.paragraph(text.replace(/\n\s*/g, " "));
    }
  }

  doc.save(`contrato-${contractNumber(plan)}.pdf`);
}

export async function generateAddendumPdf(
  plan: EventPlan,
  addendum: EventAddendum,
) {
  const contract = plan.contract;
  if (!contract) throw new Error("Este evento no tiene contrato.");
  const provider = await getProvider();
  const doc = await createDocument(provider);
  const number = contractNumber(plan);
  const difference = addendum.total - addendum.previous_total;

  doc.heading(
    `ADENDA N.º ${addendum.number} AL CONTRATO ${number}`,
    13.5,
    true,
  );
  doc.paragraph(`**Fecha de emisión:** ${date(addendum.issued_at)}`);
  doc.paragraph(
    `Entre **${provider.name}** (EL PRESTADOR), con DNI N.º ${provider.dni}, y **${contract.client_name}** (EL CLIENTE), con DNI N.º ${contract.client_dni}, se acuerdan los siguientes cambios al contrato ${number} del ${date(contract.issued_at)}.`,
  );

  if (addendum.added.length > 0) {
    doc.heading("Servicios que se agregan");
    await doc.services(addendum.added);
  }
  if (addendum.removed.length > 0) {
    doc.heading("Servicios que se retiran");
    doc.list(
      addendum.removed.map(
        (item) =>
          `${item.title} — ${money(item.price)}. Motivo: ${item.void_reason ?? "-"}`,
      ),
    );
  }
  if (addendum.moved) {
    const { previous, schedule } = addendum;
    doc.heading("Reprogramación");
    // "(antes: …)" solo en lo que cambió.
    const before = (current: string, old: string) =>
      current === old ? current : `${current} (antes: ${old})`;
    doc.list([
      `**Fecha:** ${before(date(addendum.date), date(previous.date))}`,
      `**Lugar:** ${before(addendum.address, previous.address)}`,
      `**Horario:** ${before(
        `de ${schedule.start} a ${schedule.end}`,
        `de ${previous.schedule.start} a ${previous.schedule.end}`,
      )}`,
      `**Montaje:** ${before(
        moment(schedule.setup_date ?? addendum.date, schedule.setup),
        moment(
          previous.schedule.setup_date ?? previous.date,
          previous.schedule.setup,
        ),
      )}`,
      `**Desmontaje:** ${before(
        moment(schedule.teardown_date ?? addendum.date, schedule.teardown),
        moment(
          previous.schedule.teardown_date ?? previous.date,
          previous.schedule.teardown,
        ),
      )}`,
    ]);
  }

  doc.heading("Nuevo importe");
  doc.table(
    [
      ["Total anterior", money(addendum.previous_total)],
      ["Diferencia", `${difference < 0 ? "- " : ""}${money(Math.abs(difference))}`],
      ["Nuevo total", money(addendum.total)],
      ["Pagado a la fecha", money(addendum.paid)],
      ["Saldo pendiente", money(Math.max(0, addendum.total - addendum.paid))],
    ],
    true,
  );
  doc.paragraph(
    daysBetween(addendum.issued_at, addendum.date) > 3
      ? "El saldo pendiente se abonará hasta tres (3) días calendario antes de la realización del evento."
      : "El saldo pendiente se abonará al aprobar la presente adenda.",
  );

  // El título no se separa de su tabla.
  doc.ensure(50);
  doc.heading("Penalidad por cancelación sobre el nuevo total");
  doc.penaltyTable(addendum.total);
  // El cierre y las firmas van juntos.
  doc.ensure(60);
  doc.paragraph(
    "Las demás cláusulas del contrato se mantienen vigentes. En señal de aceptación, ambas partes firman la presente adenda.",
  );
  doc.signatures(contract.client_name, contract.client_dni);

  doc.save(`adenda-${addendum.number}-${number}.pdf`);
}
