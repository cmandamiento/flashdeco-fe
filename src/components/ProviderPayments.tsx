"use client";

import { Loader2, Paperclip, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  eventPlanAction,
  todayIso,
  type EventPlan,
  type EventPlanItem,
  type ProviderPayment,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import { uploadImageFiles } from "@/lib/uploadImages";

const shortDate = (date: string) => date.split("-").reverse().join("/");
const sum = (payments: ProviderPayment[]) =>
  payments.reduce((total, p) => total + p.amount, 0);

/**
 * Pagos a proveedores dentro de un ítem. Sin `itemId` muestra los de ítems
 * que ya no existen.
 */
export function ProviderPayments({
  plan,
  itemId,
  agreed = 0,
  onChange,
}: {
  plan: EventPlan;
  itemId?: string;
  /** Precio del proveedor, para calcular el saldo. */
  agreed?: number;
  onChange: (plan: EventPlan) => void;
}) {
  const [target, setTarget] = useState<EventPlanItem | null>(null);
  const [removing, setRemoving] = useState<ProviderPayment | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const canEdit = plan.status === "CONTRACT" || plan.status === "FINISHED";
  const item = plan.items.find((i) => i.id === itemId);
  const rows = (plan.provider_payments ?? []).filter((p) =>
    itemId
      ? p.item_id === itemId
      : !plan.items.some((i) => i.id === p.item_id),
  );
  const payable = canEdit && !!item?.is_third_party && !item.voided_at;
  const pending = Math.round((agreed - sum(rows)) * 100) / 100;

  const openPayment = (next: EventPlanItem) => {
    setError("");
    setAmount("");
    setDate(todayIso());
    setNote("");
    setImage(null);
    setTarget(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    // El diálogo está dentro del formulario del evento en React: sin esto,
    // confirmar el pago también guardaría el evento.
    event.stopPropagation();
    if (!target?.id) return;
    setBusy(true);
    setError("");
    try {
      const [url] = image ? await uploadImageFiles([image]) : [];
      onChange(
        await eventPlanAction(plan.id, "provider-payments", {
          item_id: target.id,
          amount: Number(amount),
          date,
          note,
          image: url,
        }),
      );
      setTarget(null);
      toast.success("Pago a proveedor registrado.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      onChange(
        await eventPlanAction(
          plan.id,
          `provider-payments/${removing.id}`,
          undefined,
          "DELETE",
        ),
      );
      setRemoving(null);
      toast.success("Pago eliminado.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar.");
    } finally {
      setBusy(false);
    }
  };

  if (rows.length === 0 && !payable) return null;

  return (
    <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-sm">
          <p className="font-medium">
            {itemId ? "Pagos al proveedor" : "Pagos de ítems que ya no están"}
          </p>
          {item?.is_third_party && (
            <p className="text-muted-foreground">
              Pagado S/. {formatMoney(sum(rows))} ·{" "}
              {pending >= 0
                ? `Saldo S/. ${formatMoney(pending)}`
                : `Excede en S/. ${formatMoney(-pending)}`}
            </p>
          )}
        </div>
        {payable && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="bg-white"
            onClick={() => openPayment(item)}
          >
            Registrar pago
          </Button>
        )}
      </div>
      {rows.length > 0 && (
        <ul className="divide-y rounded-md border bg-white text-sm">
          {rows.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                {shortDate(p.date)}
                {!itemId &&
                  ` · ${p.provider_name ?? "Proveedor"} (${p.item_title})`}
                {p.note && (
                  <span className="text-muted-foreground"> · {p.note}</span>
                )}
                {p.image && (
                  <a
                    href={p.image}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 inline-flex items-center gap-1 text-primary underline"
                  >
                    <Paperclip className="size-3" />
                    Evidencia
                  </a>
                )}
              </span>
              <span className="font-medium">S/. {formatMoney(p.amount)}</span>
              {canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Eliminar pago a proveedor"
                  onClick={() => setRemoving(p)}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={target != null}
        onOpenChange={(open) => {
          if (!open && !busy) setTarget(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar pago a proveedor</DialogTitle>
            <DialogDescription>
              {target?.provider_name ?? "Proveedor sin nombre"} · {target?.title}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="provider-amount">Monto (S/.)</Label>
              <Input
                id="provider-amount"
                type="number"
                min={0.01}
                step={0.01}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="provider-date">Fecha</Label>
              <Input
                id="provider-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="provider-note">Nota (opcional)</Label>
              <Input
                id="provider-note"
                placeholder="Ej. Yape"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="provider-image">Imagen de evidencia (opcional)</Label>
              <Input
                id="provider-image"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={(e) => setImage(e.target.files?.[0] ?? null)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTarget(null)}
                disabled={busy}
              >
                Volver
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="size-4 animate-spin" />}
                {busy ? "Guardando..." : "Confirmar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={removing != null}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar pago a proveedor</DialogTitle>
            <DialogDescription>
              Se eliminará el pago de S/. {formatMoney(removing?.amount ?? 0)}
              {removing && ` del ${shortDate(removing.date)}`}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRemoving(null)}
              disabled={busy}
            >
              Volver
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={remove}
              disabled={busy}
            >
              {busy ? "Eliminando..." : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
