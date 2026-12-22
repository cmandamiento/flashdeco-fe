"use client";

import { ChevronRight, Paperclip, Plus } from "lucide-react";
import { useState } from "react";
import { useProviders } from "@/components/EventPlanItemFields";
import { EventPlanItemSheet } from "@/components/EventPlanItemSheet";
import { ProviderPayments } from "@/components/ProviderPayments";
import { RichTextContent } from "@/components/RichTextContent";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  activeItems,
  daysBetween,
  providerCost,
  todayIso,
  type EventPlan,
  type EventPlanItem,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";

const money = (value: number) => `S/. ${formatMoney(value)}`;

function Field({ label, value }: { label: string; value?: React.ReactNode }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Evento con contrato: se consulta y se hace seguimiento, no se rearma. */
export function EventPlanSignedView({
  plan,
  onChange,
}: {
  plan: EventPlan;
  onChange: (plan: EventPlan) => void;
}) {
  const providers = useProviders();
  // null = cerrado; "new" = adicional nuevo; otro = id del ítem.
  const [openId, setOpenId] = useState<string | null>(null);

  const payments = plan.provider_payments ?? [];
  const paidFor = (item: EventPlanItem) =>
    payments
      .filter((p) => p.item_id === item.id)
      .reduce((sum, p) => sum + p.amount, 0);
  const pendingFor = (item: EventPlanItem) =>
    item.is_third_party && !item.voided_at
      ? Math.max(0, (item.provider_price ?? 0) - paidFor(item))
      : 0;

  const third = activeItems(plan).filter((item) => item.is_third_party);
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const pending = third.reduce((sum, item) => sum + pendingFor(item), 0);
  const clientThird = third.reduce((sum, item) => sum + item.price, 0);
  const profit = clientThird - providerCost(plan);

  const canAdd = plan.status === "CONTRACT";
  // Sección 4 del contrato: cambios hasta 7 días antes del evento (se avisa).
  const late = canAdd && daysBetween(todayIso(), plan.date) < 7;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Datos del evento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Cliente" value={plan.clientName} />
            <Field label="DNI" value={plan.client_dni} />
            <Field
              label="Teléfono"
              value={
                plan.phone && (
                  <a href={`tel:${plan.phone}`} className="underline">
                    {plan.phone}
                  </a>
                )
              }
            />
            <Field label="Fecha" value={plan.date.split("-").reverse().join("/")} />
            <Field label="Temática" value={plan.category?.name} />
            <Field label="Invitados" value={plan.contract?.guests} />
            <div className="col-span-full">
              <Field label="Dirección del evento" value={plan.address} />
            </div>
          </dl>
          {plan.description && <RichTextContent html={plan.description} />}
        </CardContent>
      </Card>

      {(third.length > 0 || paid > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Proveedores</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <dl className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Costo total", providerCost(plan)],
                  ["Ya pagado", paid],
                  ["Por pagar", pending],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-semibold whitespace-nowrap sm:text-base">
                    {money(value)}
                  </dd>
                </div>
              ))}
            </dl>
            {third.length > 0 && (
              <p className="border-t pt-3 text-muted-foreground">
                Por estos servicios cobras {money(clientThird)} al cliente: tu
                ganancia es{" "}
                <strong
                  className={profit < 0 ? "text-destructive" : "text-foreground"}
                >
                  {money(profit)}
                </strong>
                .
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Ítems</CardTitle>
          {canAdd && (
            <Button size="sm" variant="outline" onClick={() => setOpenId("new")}>
              <Plus className="size-4" />
              Agregar adicional
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {late && (
            <Alert>
              <AlertDescription>
                Faltan menos de 7 días para el evento: según el contrato, ya
                venció el plazo para pedir cambios.
              </AlertDescription>
            </Alert>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ítem</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Cliente</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Costo</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Pagado</TableHead>
                <TableHead className="text-right">Por pagar</TableHead>
                <TableHead className="w-6" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {plan.items.map((item) => {
                const voided = !!item.voided_at;
                const draft = canAdd && !voided && !plan.agreed_ids?.includes(item.id!);
                const thirdParty = !!item.is_third_party;
                return (
                  <TableRow
                    key={item.id}
                    className={`cursor-pointer ${voided ? "opacity-50" : ""}`}
                    onClick={() => setOpenId(item.id!)}
                  >
                    <TableCell className="whitespace-normal">
                      <button
                        type="button"
                        className={`cursor-pointer text-left font-medium ${voided ? "line-through" : ""}`}
                      >
                        {item.title}
                      </button>
                      <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        {thirdParty
                          ? (item.provider_name ?? "Proveedor sin nombre")
                          : "Propio"}
                        {!!item.provider_files?.length && (
                          <Paperclip className="size-3" aria-label="Tiene contrato adjunto" />
                        )}
                        {voided ? (
                          <Badge variant="outline">Anulado</Badge>
                        ) : draft ? (
                          <Badge variant="secondary">Sin adenda</Badge>
                        ) : (
                          item.added_at && <Badge variant="secondary">Adicional</Badge>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-right sm:table-cell">
                      {money(item.price)}
                    </TableCell>
                    <TableCell className="hidden text-right sm:table-cell">
                      {thirdParty ? money(item.provider_price ?? 0) : "—"}
                    </TableCell>
                    <TableCell className="hidden text-right sm:table-cell">
                      {paidFor(item) > 0 ? money(paidFor(item)) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {!thirdParty || voided ? (
                        "—"
                      ) : pendingFor(item) > 0 ? (
                        <span className="text-amber-700">{money(pendingFor(item))}</span>
                      ) : item.provider_price ? (
                        <span className="text-emerald-700">Pagado</span>
                      ) : (
                        "Sin precio"
                      )}
                    </TableCell>
                    <TableCell>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <ProviderPayments plan={plan} onChange={onChange} />
        </CardContent>
      </Card>

      {openId && (
        <EventPlanItemSheet
          key={openId}
          plan={plan}
          item={plan.items.find((i) => i.id === openId) ?? null}
          providers={providers}
          onChange={onChange}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
