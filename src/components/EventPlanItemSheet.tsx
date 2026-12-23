"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  ItemImages,
  ProviderDetails,
  ProviderFields,
} from "@/components/EventPlanItemFields";
import { ProviderPayments } from "@/components/ProviderPayments";
import { RichTextContent } from "@/components/RichTextContent";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SimpleRichTextEditor } from "@/components/ui/simple-rich-text-editor";
import { Textarea } from "@/components/ui/textarea";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import {
  createEventPlanItemRow,
  eventPlanAction,
  eventPlanItemsToRows,
  itemRowToPayload,
  type EventPlan,
  type EventPlanItem,
  type EventPlanItemRow,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import type { Provider } from "@/lib/providers";

const snapshotOf = ({ newFiles, newProviderFiles, key: _key, ...row }: EventPlanItemRow) =>
  JSON.stringify([row, newFiles.length, newProviderFiles.length]);

/**
 * Gestión de un ítem de un contrato. `item` null = adicional nuevo.
 * Se monta al abrirse y guarda solo este ítem.
 */
export function EventPlanItemSheet({
  plan,
  item,
  providers,
  onChange,
  onClose,
}: {
  plan: EventPlan;
  item: EventPlanItem | null;
  providers: Provider[];
  onChange: (plan: EventPlan) => void;
  onClose: () => void;
}) {
  const [initial] = useState(() =>
    item ? eventPlanItemsToRows([item])[0] : createEventPlanItemRow(),
  );
  const [row, setRow] = useState(initial);
  const [saved] = useState(() => snapshotOf(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Confirmación en línea: descartar cambios, quitar adicional o anular.
  const [ask, setAsk] = useState<"discard" | "delete" | "void" | null>(null);
  const [reason, setReason] = useState("");

  const dirty = snapshotOf(row) !== saved;
  const voided = item?.voided_at != null;
  const agreed = !!item?.id && !!plan.agreed_ids?.includes(item.id);
  const inContract = plan.status === "CONTRACT";
  // Adicional sin adenda: todavía se puede cambiar lo que ve el cliente.
  const draft = inContract && !voided && !agreed;
  const editable = plan.status !== "CANCELLED" && !voided;
  // Los pagos se guardan al confirmarlos: sin cambios en el ítem no hay nada pendiente.
  const done = !!item && editable && !dirty;

  const update = (patch: Partial<EventPlanItemRow>) =>
    setRow((current) => ({ ...current, ...patch }));

  const run = async (action: () => Promise<EventPlan>, message: string) => {
    setBusy(true);
    setError("");
    try {
      onChange(await action());
      toast.success(message);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión");
    } finally {
      setBusy(false);
    }
  };

  // La API recibe todos los ítems; un adicional que no va en la lista se quita.
  const putItems = async (items: unknown[]) => {
    const res = await fetch(`${API_BASE_URL}/event-plans/${plan.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "omit",
      body: JSON.stringify({ items }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.detail || "No se pudo guardar");
    return data as EventPlan;
  };

  const save = () => {
    if (!row.title.trim()) {
      setError("El ítem necesita un título.");
      return;
    }
    run(
      async () => {
        const payload = await itemRowToPayload(row);
        return putItems(
          item
            ? plan.items.map((i) => (i.id === item.id ? payload : i))
            : [...plan.items, payload],
        );
      },
      item ? "Ítem guardado." : "Adicional agregado.",
    );
  };

  const requestClose = () => {
    if (busy) return;
    if (dirty) setAsk("discard");
    else onClose();
  };

  return (
    <Sheet open onOpenChange={(open) => !open && requestClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-xl">
        <SheetHeader className="border-b pr-10">
          <SheetTitle>{item ? item.title : "Nuevo adicional"}</SheetTitle>
          <SheetDescription>
            {voided
              ? `Anulado: ${item?.void_reason}`
              : draft
                ? "Adicional que aún no está en una adenda."
                : `Precio al cliente S/. ${formatMoney(item?.price ?? 0)}`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          {draft && (
            <>
              <div className="grid grid-cols-[1fr_140px] gap-3">
                <div className="space-y-2">
                  <Label htmlFor="sheet-title">Título</Label>
                  <Input
                    id="sheet-title"
                    value={row.title}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sheet-price">Precio (S/.)</Label>
                  <Input
                    id="sheet-price"
                    type="number"
                    min={0}
                    step={0.01}
                    value={row.price}
                    onChange={(e) => update({ price: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Descripción</Label>
                <SimpleRichTextEditor
                  value={row.description}
                  onChange={(description) => update({ description })}
                  placeholder="Detalle del ítem..."
                />
              </div>
              <ItemImages row={row} readOnly={false} onChange={update} />
            </>
          )}

          {item?.id && (
            <ProviderPayments
              plan={plan}
              itemId={item.id}
              agreed={item.provider_price ?? 0}
              onChange={onChange}
            />
          )}

          <fieldset disabled={!editable} className="contents">
            <div className="flex items-center gap-2">
              <Checkbox
                id="sheet-third"
                checked={row.isThirdParty}
                onCheckedChange={(checked) =>
                  update({ isThirdParty: checked === true })
                }
              />
              <Label htmlFor="sheet-third">¿Es un tercero?</Label>
            </div>
            {row.isThirdParty && (
              <ProviderDetails row={row}>
                <ProviderFields row={row} providers={providers} onChange={update} />
              </ProviderDetails>
            )}
            <div className="space-y-2">
              <Label htmlFor="sheet-notes">Mis notas</Label>
              <Textarea
                id="sheet-notes"
                rows={2}
                value={row.notes}
                onChange={(e) => update({ notes: e.target.value })}
              />
            </div>
          </fieldset>

          {!draft && item && (item.description || item.images.length > 0) && (
            <div className="space-y-2 border-t pt-4 text-sm">
              <p className="font-medium">Lo pactado con el cliente</p>
              {item.description && <RichTextContent html={item.description} />}
              {item.images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {item.images.map((src) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer">
                      <img
                        src={src}
                        alt="Referencia"
                        className="aspect-square w-full rounded-md border object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {inContract && item && (
            <div className="border-t pt-4">
              {draft ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setAsk("delete")}
                >
                  Quitar adicional
                </Button>
              ) : voided ? (
                agreed && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(
                        () => eventPlanAction(plan.id, `items/${item.id}/restore`),
                        "Ítem restaurado.",
                      )
                    }
                  >
                    Restaurar ítem
                  </Button>
                )
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  disabled={dirty}
                  title={dirty ? "Guarda los cambios primero" : undefined}
                  onClick={() => setAsk("void")}
                >
                  Anular ítem
                </Button>
              )}
            </div>
          )}
        </div>

        <SheetFooter className="border-t">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {ask === "void" && (
            <div className="space-y-2">
              <Label htmlFor="sheet-reason">Motivo de la anulación</Label>
              <Input
                id="sheet-reason"
                autoFocus
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                El ítem queda en el historial y deja de sumar al total.
              </p>
            </div>
          )}
          {ask === "discard" && (
            <p className="text-sm">Hay cambios sin guardar.</p>
          )}
          {ask === "delete" && (
            <p className="text-sm">El adicional se eliminará del evento.</p>
          )}
          <div className="flex justify-end gap-2">
            {(ask || !done) && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={ask ? () => setAsk(null) : requestClose}
              >
                {ask ? "Volver" : "Cerrar"}
              </Button>
            )}
            {ask === "discard" && (
              <Button type="button" variant="destructive" onClick={onClose}>
                Descartar cambios
              </Button>
            )}
            {ask === "delete" && item && (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() =>
                  run(
                    () => putItems(plan.items.filter((i) => i.id !== item.id)),
                    "Adicional eliminado.",
                  )
                }
              >
                Quitar
              </Button>
            )}
            {ask === "void" && item && (
              <Button
                type="button"
                variant="destructive"
                disabled={busy || !reason.trim()}
                onClick={() =>
                  run(
                    () =>
                      eventPlanAction(plan.id, `items/${item.id}/void`, { reason }),
                    "Ítem anulado.",
                  )
                }
              >
                Anular ítem
              </Button>
            )}
            {!ask && done && (
              <Button type="button" onClick={onClose}>
                Listo
              </Button>
            )}
            {!ask && editable && !done && (
              <Button type="button" disabled={busy || !dirty} onClick={save}>
                {busy && <Loader2 className="size-4 animate-spin" />}
                {busy ? "Guardando..." : "Guardar"}
              </Button>
            )}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
