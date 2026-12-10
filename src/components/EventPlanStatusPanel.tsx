"use client";

import { FileDown, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EventPlanStatusBadge } from "@/components/EventPlanStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  addDays,
  balanceOf,
  daysBetween,
  eventPlanAction,
  paidAmount,
  suggestedPenalty,
  todayIso,
  type EventPlan,
  type EventSchedule,
  type EventStatus,
} from "@/lib/eventPlans";
import {
  generateAddendumPdf,
  generateContractPdf,
} from "@/lib/eventContractPdf";
import { formatMoney } from "@/lib/orderExpenses";

type Action =
  | { type: "payment" }
  | { type: "deletePayment"; paymentId: string }
  | { type: "reschedule" }
  | { type: "addendum" }
  | { type: "status"; status: EventStatus; title: string; help: string };

const EMPTY_SCHEDULE: EventSchedule = {
  start: "",
  end: "",
  setup: "",
  teardown: "",
  setup_date: "",
  teardown_date: "",
};

const SCHEDULE_FIELDS: {
  key: keyof EventSchedule;
  label: string;
  type: "time" | "date";
}[] = [
  { key: "start", label: "Inicio del evento", type: "time" },
  { key: "end", label: "Fin del evento", type: "time" },
  { key: "setup_date", label: "Día de montaje", type: "date" },
  { key: "setup", label: "Hora de montaje", type: "time" },
  { key: "teardown_date", label: "Día de desmontaje", type: "date" },
  { key: "teardown", label: "Hora de desmontaje", type: "time" },
];

const shortDate = (date: string) => date.split("-").reverse().join("/");

export function EventPlanStatusPanel({
  plan,
  dirty,
  onChange,
}: {
  plan: EventPlan;
  /** Hay cambios sin guardar en el formulario: las acciones los perderían. */
  dirty: boolean;
  onChange: (plan: EventPlan) => void;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [address, setAddress] = useState("");
  const [schedule, setSchedule] = useState(EMPTY_SCHEDULE);
  const [dni, setDni] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [guests, setGuests] = useState("");
  const [penalty, setPenalty] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const status = plan.status ?? "QUOTE";
  const payments = plan.payments ?? [];
  const paid = paidAmount(plan);
  const balance = balanceOf(plan);
  const addendums = plan.addendums ?? [];
  // Cancelado: lo que se retiene según la penalidad acordada.
  const toRefund = Math.max(0, paid - (plan.penalty ?? 0));
  const toCollect = Math.max(0, Math.round(((plan.penalty ?? 0) - paid) * 100) / 100);
  const generating = status === "QUOTE";
  const due = status === "CANCELLED" ? toCollect : balance;

  const open = (next: Action) => {
    setError("");
    setNote("");
    // El contrato pide 50% de adelanto; luego, el saldo.
    setAmount(
      next.type === "payment"
        ? String(generating ? Math.round(plan.total * 50) / 100 : due)
        : "",
    );
    setDni(plan.client_dni ?? "");
    setClientAddress("");
    setGuests("");
    setDate(next.type === "reschedule" ? plan.date : todayIso());
    setPenalty(String(suggestedPenalty(plan.total, plan.date, todayIso())));
    setAddress(plan.address);
    // Por defecto, montaje y desmontaje son el mismo día del evento.
    setSchedule({
      ...EMPTY_SCHEDULE,
      setup_date: plan.date,
      teardown_date: plan.date,
      ...plan.schedule,
    });
    setAction(next);
  };

  const download = (generate: () => Promise<void>) =>
    generate().catch(() => toast.error("No se pudo descargar el PDF."));

  const eventDate = action?.type === "reschedule" ? date : plan.date;

  const confirm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!action) return;
    setBusy(true);
    setError("");
    try {
      const request = {
        payment: () =>
          eventPlanAction(plan.id, "payments", {
            amount: Number(amount),
            date,
            note,
            ...(generating && {
              schedule,
              dni,
              client_address: clientAddress,
              guests: Number(guests),
            }),
          }),
        deletePayment: () =>
          eventPlanAction(
            plan.id,
            `payments/${(action as { paymentId: string }).paymentId}`,
            undefined,
            "DELETE",
          ),
        reschedule: () =>
          eventPlanAction(plan.id, "reschedule", {
            date,
            address,
            schedule,
          }),
        addendum: () => eventPlanAction(plan.id, "addendums"),
        status: () =>
          eventPlanAction(plan.id, "status", {
            status: (action as { status: EventStatus }).status,
            reason: note,
            cancel_date: date,
            penalty: Number(penalty),
          }),
      }[action.type];
      const updated = await request();
      const generated = action.type === "payment" && generating;
      onChange(updated);
      setAction(null);
      toast.success(generated ? "Contrato generado." : "Evento actualizado.");
      if (generated) {
        await download(() => generateContractPdf(updated));
      } else if (action.type === "addendum") {
        const latest = updated.addendums?.at(-1);
        if (latest) await download(() => generateAddendumPdf(updated, latest));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión");
    } finally {
      setBusy(false);
    }
  };

  const cancelEvent: Action = {
    type: "status",
    status: "CANCELLED",
    title: "Cancelar evento",
    help:
      status === "CONTRACT"
        ? "Se aplica la penalidad de la sección 4 del contrato. Puedes ajustar el monto."
        : "La cotización quedará descartada.",
  };
  const backToQuote: Action = {
    type: "status",
    status: "QUOTE",
    title: "Volver a cotización",
    help: "Úsalo solo si registraste el contrato por error. Se borran los pagos y los ítems anulados.",
  };

  const dialogTitle =
    action?.type === "payment"
      ? status === "QUOTE"
        ? "Generar contrato"
        : "Registrar pago"
      : action?.type === "addendum"
        ? "Generar adenda"
        : action?.type === "deletePayment"
        ? "Eliminar pago"
        : action?.type === "reschedule"
          ? "Reprogramar"
          : (action?.title ?? "");

  const needsReason = action?.type === "status" && action.status === "CANCELLED";

  return (
    <>
    {status === "QUOTE" ? (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900">
        <p>
          Este evento aún está en cotización.
          {dirty && " Guarda los cambios para generar el contrato."}
        </p>
        <div className="ml-auto flex items-center gap-3">
        <Button
          size="sm"
          disabled={dirty || plan.total <= 0}
          onClick={() => open({ type: "payment" })}
        >
          Generar contrato
        </Button>
        <button
          type="button"
          className="cursor-pointer text-xs text-muted-foreground hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          disabled={dirty}
          onClick={() => open(cancelEvent)}
        >
          Cancelar evento
        </button>
        </div>
      </div>
    ) : (
    <Card className="mb-6">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <EventPlanStatusBadge status={status} />
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              Total <strong>S/. {formatMoney(plan.total)}</strong>
            </span>
            {payments.length > 0 && (
              <>
                <span>
                  Pagado <strong>S/. {formatMoney(paid)}</strong>
                </span>
                {status !== "CANCELLED" && (
                  <span>
                    Saldo <strong>S/. {formatMoney(balance)}</strong>
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {payments.length > 0 && (
          <ul className="divide-y rounded-md border text-sm">
            {payments.map((payment, index) => (
              <li key={payment.id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  Pago {index + 1} · {shortDate(payment.date)}
                  {payment.note && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {payment.note}
                    </span>
                  )}
                </span>
                <span className="font-medium">
                  S/. {formatMoney(payment.amount)}
                </span>
                {status === "CONTRACT" && payments.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Eliminar pago"
                    disabled={dirty}
                    onClick={() =>
                      open({ type: "deletePayment", paymentId: payment.id })
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {plan.schedule && (
          <p className="text-sm text-muted-foreground">
            Evento {plan.schedule.start} – {plan.schedule.end} · Montaje{" "}
            {shortDate(plan.schedule.setup_date ?? plan.date)}{" "}
            {plan.schedule.setup} · Desmontaje{" "}
            {shortDate(plan.schedule.teardown_date ?? plan.date)}{" "}
            {plan.schedule.teardown}
          </p>
        )}

        {status === "CANCELLED" && plan.penalty != null && (
          <p className="text-sm font-medium">
            Penalidad S/. {formatMoney(plan.penalty)}
            {toRefund > 0 && ` · Devolver al cliente S/. ${formatMoney(toRefund)}`}
            {toCollect > 0 && ` · Por cobrar S/. ${formatMoney(toCollect)}`}
          </p>
        )}

        {addendums.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {addendums.map((addendum) => (
              <Button
                key={addendum.number}
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  download(() => generateAddendumPdf(plan, addendum))
                }
              >
                <FileDown className="size-4" />
                Adenda {addendum.number}
              </Button>
            ))}
          </div>
        )}

        {plan.pending_changes && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <span>Hay cambios que aún no están en una adenda.</span>
            <Button
              size="sm"
              disabled={dirty}
              onClick={() => open({ type: "addendum" })}
            >
              Generar adenda
            </Button>
          </div>
        )}

        {plan.cancel_reason && (
          <p className="text-sm text-muted-foreground">
            Motivo de cancelación: {plan.cancel_reason}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {status === "CONTRACT" && (
            <>
              {balance > 0 ? (
                <Button
                  size="sm"
                  disabled={dirty}
                  onClick={() => open({ type: "payment" })}
                >
                  Registrar pago
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={dirty}
                  onClick={() =>
                    open({
                      type: "status",
                      status: "FINISHED",
                      title: "Finalizar evento",
                      help: "El evento se realizó y está pagado.",
                    })
                  }
                >
                  Finalizar
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={dirty}
                onClick={() => open({ type: "reschedule" })}
              >
                Reprogramar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={dirty}
                onClick={() => open(backToQuote)}
              >
                Volver a cotización
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={dirty}
                onClick={() => open(cancelEvent)}
              >
                Cancelar evento
              </Button>
            </>
          )}
          {status === "CANCELLED" && toCollect > 0 && (
            <Button
              size="sm"
              disabled={dirty}
              onClick={() => open({ type: "payment" })}
            >
              Registrar cobro
            </Button>
          )}
          {status === "FINISHED" && (
            <Button
              size="sm"
              variant="ghost"
              disabled={dirty}
              onClick={() =>
                open({
                  type: "status",
                  status: "CONTRACT",
                  title: "Reabrir contrato",
                  help: "El evento volverá a estado Contrato.",
                })
              }
            >
              Reabrir contrato
            </Button>
          )}
          {status === "CANCELLED" && payments.length === 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={dirty}
              onClick={() =>
                open({
                  type: "status",
                  status: "QUOTE",
                  title: "Reactivar cotización",
                  help: "El evento volverá a ser una cotización.",
                })
              }
            >
              Reactivar cotización
            </Button>
          )}
        </div>
        {dirty && (
          <p className="text-xs text-muted-foreground">
            Guarda los cambios del evento para usar estas acciones.
          </p>
        )}
      </CardContent>
    </Card>
    )}

      <Dialog
        open={action != null}
        onOpenChange={(isOpen) => {
          if (!isOpen && !busy) setAction(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>
              {action?.type === "payment" &&
                (generating
                  ? "Después de generar el contrato, precios, descripciones e imágenes quedan bloqueados."
                  : `Saldo pendiente: S/. ${formatMoney(due)}`)}
              {action?.type === "addendum" &&
                "Los cambios pendientes quedarán cerrados en un anexo al contrato."}
              {action?.type === "deletePayment" &&
                "Úsalo para corregir un pago mal registrado."}
              {action?.type === "reschedule" &&
                "Cambia la fecha, dirección u horarios del contrato."}
              {action?.type === "status" && action.help}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirm} className="flex flex-col gap-4">
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {action?.type === "payment" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="pay-amount">
                    {status === "QUOTE" ? "Adelanto" : "Monto"} (S/.)
                  </Label>
                  <Input
                    id="pay-amount"
                    type="number"
                    min={0.01}
                    max={generating ? plan.total : due}
                    step={0.01}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pay-date">Fecha</Label>
                  <Input
                    id="pay-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pay-note">Nota (opcional)</Label>
                  <Input
                    id="pay-note"
                    placeholder="Ej. Yape"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </>
            )}
            {action?.type === "reschedule" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="new-date">Fecha</Label>
                  <Input
                    id="new-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => {
                      const next = e.target.value;
                      // Montaje y desmontaje se mueven junto con el evento.
                      if (next && date) {
                        const days = daysBetween(date, next);
                        setSchedule({
                          ...schedule,
                          setup_date: addDays(schedule.setup_date, days),
                          teardown_date: addDays(schedule.teardown_date, days),
                        });
                      }
                      setDate(next);
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-address">Dirección</Label>
                  <Input
                    id="new-address"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              </>
            )}
            {action?.type === "payment" && generating && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="client-dni">DNI del cliente</Label>
                    <Input
                      id="client-dni"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{8}"
                      maxLength={8}
                      value={dni}
                      onChange={(e) =>
                        setDni(e.target.value.replace(/\D/g, ""))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="guests">Invitados</Label>
                    <Input
                      id="guests"
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={guests}
                      onChange={(e) => setGuests(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-address">Domicilio del cliente</Label>
                  <Input
                    id="client-address"
                    required
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                  />
                </div>
              </>
            )}
            {needsReason && status === "CONTRACT" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="cancel-date">Fecha del aviso</Label>
                    <Input
                      id="cancel-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => {
                        setDate(e.target.value);
                        if (e.target.value) {
                          setPenalty(
                            String(
                              suggestedPenalty(
                                plan.total,
                                plan.date,
                                e.target.value,
                              ),
                            ),
                          );
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="penalty">Penalidad (S/.)</Label>
                    <Input
                      id="penalty"
                      type="number"
                      min={0}
                      max={plan.total}
                      step={0.01}
                      required
                      value={penalty}
                      onChange={(e) => setPenalty(e.target.value)}
                    />
                  </div>
                </div>
                <p className="text-sm font-medium">
                  Pagado: S/. {formatMoney(paid)} ·{" "}
                  {paid >= Number(penalty)
                    ? `Debes devolver S/. ${formatMoney(paid - Number(penalty))}`
                    : `El cliente debe S/. ${formatMoney(Number(penalty) - paid)}`}
                </p>
              </>
            )}
            {(action?.type === "reschedule" ||
              (action?.type === "payment" && status === "QUOTE")) && (
              <div className="grid grid-cols-2 gap-3">
                {SCHEDULE_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-2">
                    <Label htmlFor={`time-${field.key}`}>{field.label}</Label>
                    <Input
                      id={`time-${field.key}`}
                      type={field.type}
                      required
                      max={
                        field.key === "setup_date" ? eventDate : undefined
                      }
                      min={
                        field.key === "teardown_date" ? eventDate : undefined
                      }
                      value={schedule[field.key]}
                      onChange={(e) =>
                        setSchedule({
                          ...schedule,
                          [field.key]: e.target.value,
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
            {needsReason && (
              <div className="space-y-2">
                <Label htmlFor="reason">
                  Motivo{status === "QUOTE" && " (opcional)"}
                </Label>
                <Input
                  id="reason"
                  required={status === "CONTRACT"}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAction(null)}
                disabled={busy}
              >
                Volver
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando..." : "Confirmar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
