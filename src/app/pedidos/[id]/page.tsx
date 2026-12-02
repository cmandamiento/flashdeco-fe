"use client";

import {
  ArrowLeft,
  Calendar,
  Image as ImageIcon,
  MapPin,
  Phone,
  Loader2,
  Printer,
  Tags,
  TriangleAlert,
  User,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { jsPDF } from "jspdf";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { API_BASE_URL } from "@/lib/config";
import { getAuthHeaders } from "@/lib/auth";
import { parseOrderImageList } from "@/lib/orderImages";
import { formatMoney, parseOrderExpenses, sumExpenses } from "@/lib/orderExpenses";
import {
  applyBrandFooter,
  drawBrandHeader,
  longDate,
  parseIsoDate,
} from "@/lib/quotePdfBrand";
import { RichTextContent } from "@/components/RichTextContent";
import { cn } from "@/lib/utils";
import {
  buildPdfLinesFromHtml,
  drawPdfRichTextLine,
  hasRenderableDescription,
  measureRichTextBlockHeight,
} from "@/lib/pdfRichText";

type Order = {
  id: number;
  client_dni: string | null;
  clientName: string;
  phone: string | null;
  date: string;
  address: string;
  description: string | null;
  price: number;
  deposit: number | null;
  balance: number | null;
  status: string;
  reference: string | string[] | null;
  result: string | string[] | null;
  observations: string | null;
  expenses?: { concept: string; price: number }[];
  expenses_total?: number;
  net_profit?: number;
  category: { id: number; name: string; description: string | null } | null;
};

export default function VerPedidoPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [printingQuote, setPrintingQuote] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/orders/${id}`, {
          headers: getAuthHeaders(),
          credentials: "omit",
        });
        if (!res.ok) throw new Error("Pedido no encontrado");
        const data = await res.json();
        if (!cancelled) setOrder(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return <div className="p-6">Cargando...</div>;
  }

  if (error || !order) {
    return (
      <div className="p-6">
        <p className="text-destructive">{error || "Pedido no encontrado"}</p>
        <Button asChild className="mt-4">
          <Link href="/listar-pedidos">
            <ArrowLeft className="size-4" />
            Volver a pedidos
          </Link>
        </Button>
      </div>
    );
  }

  const referenceImages = parseOrderImageList(order.reference);
  const resultImages = parseOrderImageList(order.result);
  const orderExpenses = parseOrderExpenses(order.expenses);
  const expensesTotal =
    typeof order.expenses_total === "number"
      ? order.expenses_total
      : sumExpenses(orderExpenses);
  const netProfit =
    typeof order.net_profit === "number"
      ? order.net_profit
      : order.price - expensesTotal;

  const formatDate = (dateStr: string) => {
    const [year, month, day] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString("es-PE", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const getStatusBadgeClassName = (status: string) => {
    switch (status) {
      case "PENDING":
        return "border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-200";
      case "COMPLETE":
        return "border-green-500/30 bg-green-500/15 text-green-800 dark:text-green-200";
      case "CANCELLED":
        return "";
      default:
        return "";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "PENDING":
        return "Pendiente";
      case "COMPLETE":
        return "Completado";
      case "CANCELLED":
        return "Cancelado";
      default:
        return status;
    }
  };

  const openWhatsApp = (phone: string) => {
    const cleanPhone = phone.replace(/\D/g, "");
    const whatsappUrl = `https://wa.me/${cleanPhone}`;
    window.open(whatsappUrl, "_blank");
  };

  const getImageAsDataUrl = (
    url: string,
    outputFormat: "image/jpeg" | "image/png" = "image/jpeg",
  ) =>
    new Promise<string>((resolve, reject) => {
      const img = new Image();
      const isRemote = /^https?:\/\//i.test(url);
      if (isRemote) {
        img.crossOrigin = "anonymous";
      }
      const imageSrc = isRemote
        ? `${API_BASE_URL}/image-proxy?url=${encodeURIComponent(url)}`
        : url;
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
        if (outputFormat === "image/png") {
          resolve(canvas.toDataURL("image/png"));
          return;
        }
        resolve(canvas.toDataURL("image/jpeg", 0.92));
      };
      img.onerror = () =>
        reject(
          new Error("No se pudo cargar la imagen referencial para el PDF."),
        );
      img.src = imageSrc;
    });

  const handlePrintQuote = async () => {
    if (!order || printingQuote) return;
    setPrintingQuote(true);
    try {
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
      const moneyRowH = 8;
      const moneyFontSize = 10;
      const cellFontSize = 12;
      const valueXPadding = 1.5;

      const ensureSpace = (neededHeight: number) => {
        if (y + neededHeight > pageHeight - bottomMargin) {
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
        fontSize = cellFontSize,
      ) => {
        pdf.rect(x, top, w, h);
        pdf.setFontSize(fontSize);
        pdf.setFont("helvetica", bold ? "bold" : "normal");
        const textX =
          align === "left"
            ? x + valueXPadding
            : align === "center"
              ? x + w / 2
              : x + w - valueXPadding;
        pdf.text(text || "", textX, top + h / 2 + fontSize * 0.12, {
          align:
            align === "left" ? "left" : align === "center" ? "center" : "right",
        });
      };

      y = await drawBrandHeader(pdf, {
        y,
        leftX,
        tableWidth,
        number: `COT-${new Date().getFullYear()}-${String(order.id).padStart(3, "0")}`,
        issued: new Date(),
        validityDays: 5,
        stackCards: true,
        compact: true,
        client: {
          name: order.clientName,
          dni: order.client_dni,
          phone: order.phone,
        },
        eventRows: [
          ...(order.category
            ? [{ label: "Temática", value: order.category.name }]
            : []),
          { label: "Fecha del evento", value: longDate(parseIsoDate(order.date)) },
          { label: "Dirección", value: order.address },
        ],
      });

      if (hasRenderableDescription(order.description)) {
        const descFontSize = cellFontSize;
        const descLineHeight = 5.5;
        const descPadding = 2;
        const descContentWidth = tableWidth - descPadding * 2;
        pdf.setFontSize(descFontSize);
        const descLines = buildPdfLinesFromHtml(
          order.description!,
          pdf,
          descContentWidth,
          descFontSize,
        );
        const descContentH = measureRichTextBlockHeight(
          descLines.length,
          descLineHeight,
          descPadding,
        );

        ensureSpace(rowH + descContentH);
        drawCell(leftX, y, tableWidth, rowH, "Descripción", true);
        y += rowH;
        pdf.rect(leftX, y, tableWidth, descContentH);
        let descY = y + descPadding + descLineHeight * 0.8;
        for (const line of descLines) {
          drawPdfRichTextLine(
            pdf,
            leftX + descPadding,
            descY,
            line,
            descFontSize,
          );
          descY += descLineHeight;
        }
        y += descContentH;
        pdf.setFontSize(cellFontSize);
      }

      const disclaimer =
        "El adelanto confirma tu reserva y permite iniciar la preparación de tu decoración. Por ello, no es reembolsable si la cancelación se realiza dentro de las 96 horas o 4 días previos al evento.";
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(cellFontSize);
      const disclaimerLines = pdf.splitTextToSize(disclaimer, tableWidth);
      const disclaimerLineHeight = 6;
      const disclaimerHeight = disclaimerLines.length * disclaimerLineHeight;
      const baseImgH = referenceImages.length > 1 ? 90 : 120;
      const minImgH = 70;
      // La etiqueta y la primera imagen deben ir juntas: si no cabe la altura
      // completa en la página actual, la imagen se reduce hasta un mínimo
      // antes de saltar de página.
      ensureSpace(rowH + minImgH);
      // Se reserva espacio para Total / A cuenta / Pendiente y el aviso final,
      // de modo que todo quede en la misma página que la imagen.
      const totalsReserve = moneyRowH * 3 + 8 + disclaimerHeight + 2;
      const firstImgH = Math.max(
        minImgH,
        Math.min(
          baseImgH,
          pageHeight - bottomMargin - (y + rowH) - totalsReserve,
        ),
      );
      drawCell(
        leftX,
        y,
        tableWidth,
        rowH,
        referenceImages.length > 1
          ? "Imágenes referenciales"
          : "Imagen Referencial",
        true,
      );
      y += rowH;

      if (referenceImages.length === 0) {
        drawCell(leftX, y, tableWidth, firstImgH, "", false);
        y += firstImgH;
      } else {
        for (let i = 0; i < referenceImages.length; i++) {
          const imgAreaH = i === 0 ? firstImgH : baseImgH;
          const gapAfter = i < referenceImages.length - 1 ? 2 : 0;
          if (i > 0) ensureSpace(imgAreaH + gapAfter);
          drawCell(leftX, y, tableWidth, imgAreaH, "", false);
          const dataUrl = await getImageAsDataUrl(referenceImages[i]);
          const imgProps = pdf.getImageProperties(dataUrl);
          const maxW = tableWidth - 10;
          const maxH = imgAreaH - 8;
          const ratio = Math.min(maxW / imgProps.width, maxH / imgProps.height);
          const imgW = imgProps.width * ratio;
          const imgH = imgProps.height * ratio;
          const imgX = leftX + (tableWidth - imgW) / 2;
          const imgY = y + (imgAreaH - imgH) / 2;
          pdf.addImage(dataUrl, "JPEG", imgX, imgY, imgW, imgH);
          y += imgAreaH;
          if (gapAfter > 0) {
            y += gapAfter;
          }
        }
      }

      const moneyLabelW = tableWidth - 55;
      const moneyValueW = 55;
      ensureSpace(moneyRowH * 3);
      drawCell(leftX, y, moneyLabelW, moneyRowH, "Total", false, "right", moneyFontSize);
      drawCell(
        leftX + moneyLabelW,
        y,
        moneyValueW,
        moneyRowH,
        `S/. ${order.price.toFixed(2)}`,
        false,
        "right",
        moneyFontSize,
      );
      y += moneyRowH;
      drawCell(leftX, y, moneyLabelW, moneyRowH, "A cuenta", false, "right", moneyFontSize);
      drawCell(
        leftX + moneyLabelW,
        y,
        moneyValueW,
        moneyRowH,
        `S/. ${(order.deposit ?? 0).toFixed(2)}`,
        false,
        "right",
        moneyFontSize,
      );
      y += moneyRowH;
      drawCell(leftX, y, moneyLabelW, moneyRowH, "Pendiente", false, "right", moneyFontSize);
      drawCell(
        leftX + moneyLabelW,
        y,
        moneyValueW,
        moneyRowH,
        `S/. ${(order.balance ?? 0).toFixed(2)}`,
        false,
        "right",
        moneyFontSize,
      );
      y += moneyRowH + 8;

      ensureSpace(disclaimerHeight);
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(cellFontSize);
      pdf.text(disclaimerLines, leftX, y);

      applyBrandFooter(pdf, footerH);
      pdf.save(`cotizacion-pedido-${order.id}.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      setPrintingQuote(false);
    }
  };

  return (
    <div className="mx-auto max-w-[800px] p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <Button
          variant="outline"
          onClick={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.push("/listar-pedidos");
            }
          }}
        >
          <ArrowLeft className="size-4" />
          Volver a pedidos
        </Button>
        <Button onClick={handlePrintQuote} disabled={printingQuote}>
          {printingQuote ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Generando...
            </>
          ) : (
            <>
              <Printer className="size-4" />
              Imprimir cotización
            </>
          )}
        </Button>
      </div>

      <Card className="shadow-md">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-center gap-3 text-center">
            <h1 className="text-3xl font-bold">Recibo N° {order.id}</h1>
            <Badge
              variant={order.status === "CANCELLED" ? "destructive" : "outline"}
              className={cn(
                "px-3 py-1 text-sm font-bold",
                getStatusBadgeClassName(order.status),
              )}
            >
              {getStatusLabel(order.status)}
            </Badge>
          </div>

          {order.status === "COMPLETE" &&
            order.observations &&
            order.observations.trim() !== "" && (
              <Alert className="border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                <TriangleAlert className="text-amber-600 dark:text-amber-400" />
                <AlertTitle>
                  Hubo observaciones con este cliente:
                </AlertTitle>
                <AlertDescription className="whitespace-pre-wrap text-amber-900 dark:text-amber-100">
                  {order.observations}
                </AlertDescription>
              </Alert>
            )}

          <Separator />

          <div className="mb-3 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <User className="size-5 text-primary" />
                <span className="text-sm text-muted-foreground">Cliente</span>
              </div>
              <p className="text-lg font-medium">{order.clientName}</p>
            </div>

            {order.phone && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Phone className="size-5 text-primary" />
                  <span className="text-sm text-muted-foreground">Teléfono</span>
                </div>
                <button
                  type="button"
                  onClick={() => openWhatsApp(order.phone!)}
                  className="text-left text-lg font-medium text-primary hover:underline"
                >
                  {order.phone}
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="size-5 text-primary" />
                <span className="text-sm text-muted-foreground">
                  Fecha del evento
                </span>
              </div>
              <p className="text-lg font-medium">{formatDate(order.date)}</p>
            </div>

            {order.category && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Tags className="size-5 text-primary" />
                  <span className="text-sm text-muted-foreground">Temática</span>
                </div>
                <p className="text-lg font-medium">{order.category.name}</p>
              </div>
            )}

            <div className="col-span-full flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="size-5 text-primary" />
                <span className="text-sm text-muted-foreground">Dirección</span>
              </div>
              <p className="font-medium">{order.address}</p>
            </div>

            {order.description && (
              <div className="col-span-full flex flex-col gap-2">
                <span className="text-sm text-muted-foreground">Descripción</span>
                <RichTextContent html={order.description} />
              </div>
            )}
          </div>

          {referenceImages.length > 0 && (
            <>
              <Separator />
              <div>
                <div className="mb-4 flex items-center gap-2">
                  <ImageIcon className="size-5 text-primary" />
                  <h2 className="text-lg font-bold">
                    {referenceImages.length > 1
                      ? "Imágenes referenciales"
                      : "Imagen referencial"}
                  </h2>
                </div>
                <div className="flex flex-col gap-4">
                  {referenceImages.map((src, index) => (
                    <img
                      key={`${src}-${index}`}
                      src={src}
                      alt={`Referencia ${index + 1}`}
                      className="max-h-[500px] w-full rounded-lg border object-contain"
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {resultImages.length > 0 && (
            <>
              <Separator />
              <div>
                <div className="mb-4 flex items-center gap-2">
                  <ImageIcon className="size-5 text-primary" />
                  <h2 className="text-lg font-bold">
                    {resultImages.length > 1
                      ? "Fotos de resultado"
                      : "Foto de resultado"}
                  </h2>
                </div>
                <div className="flex flex-col gap-4">
                  {resultImages.map((src, index) => (
                    <img
                      key={`${src}-${index}`}
                      src={src}
                      alt={`Resultado ${index + 1}`}
                      className="max-h-[500px] w-full rounded-lg border object-contain"
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          <Separator />

          <div>
            <h2 className="mb-4 text-lg font-bold">Detalle de pago</h2>
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground">Cotización:</span>
                <span className="text-lg font-bold">
                  S/. {order.price.toFixed(2)}
                </span>
              </div>

              {order.deposit != null && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-muted-foreground">A cuenta:</span>
                  <span className="font-medium text-green-600 dark:text-green-400">
                    S/. {order.deposit.toFixed(2)}
                  </span>
                </div>
              )}

              {order.balance != null && (
                <>
                  <Separator />
                  <div className="flex items-center justify-between rounded-md bg-muted px-4 py-3">
                    <span className="text-lg font-bold">Pendiente:</span>
                    <span className="text-2xl font-bold text-primary">
                      S/. {order.balance.toFixed(2)}
                    </span>
                  </div>
                </>
              )}

              {orderExpenses.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <span className="font-medium">Gastos</span>
                    <ul className="space-y-1 text-sm">
                      {orderExpenses.map((item, index) => (
                        <li
                          key={`${item.concept}-${index}`}
                          className="flex justify-between gap-4"
                        >
                          <span className="text-muted-foreground">
                            {item.concept}
                          </span>
                          <span>S/. {formatMoney(item.price)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex justify-between border-t pt-2 text-sm">
                      <span className="text-muted-foreground">Total gastos</span>
                      <span className="font-medium">
                        S/. {formatMoney(expensesTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">Ganancia neta</span>
                      <span className="font-bold text-primary">
                        S/. {formatMoney(netProfit)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
