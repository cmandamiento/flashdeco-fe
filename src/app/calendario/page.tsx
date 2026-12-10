"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import type { EventPlan } from "@/lib/eventPlans";
import { cn } from "@/lib/utils";

type Order = {
  id: number;
  clientName: string;
  date: string;
  status: "PENDING" | "COMPLETE" | "CANCELLED";
  category: { name: string } | null;
};

type EventKind = "pending" | "complete" | "quote" | "contract";

type CalendarEvent = {
  key: string;
  date: string;
  title: string;
  detail: string | null;
  href: string;
  kind: EventKind;
};

type TypeFilter = "all" | "orders" | "plans";

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const KINDS: Record<EventKind, { label: string; chip: string; dot: string }> = {
  pending: {
    label: "Pedido pendiente",
    chip: "bg-amber-100 text-amber-800",
    dot: "bg-amber-500",
  },
  complete: {
    label: "Completado",
    chip: "bg-green-100 text-green-800",
    dot: "bg-green-600",
  },
  quote: {
    label: "Cotización",
    chip: "bg-violet-100 text-violet-800",
    dot: "bg-violet-500",
  },
  contract: {
    label: "Contrato",
    chip: "bg-sky-100 text-sky-800",
    dot: "bg-sky-500",
  },
};

const pad = (n: number) => String(n).padStart(2, "0");

const toDateKey = (year: number, month: number, day: number) =>
  `${year}-${pad(month)}-${pad(day)}`;

async function fetchList<T>(path: string, signal: AbortSignal): Promise<T[]> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: getAuthHeaders(),
    credentials: "omit",
    signal,
  });
  if (!res.ok) throw new Error();
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

function CalendarioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const todayKey = toDateKey(currentYear, currentMonth, now.getDate());

  // Los filtros viven en la URL para conservarlos al volver desde un evento.
  const monthParam = Number(searchParams.get("month"));
  const yearParam = Number(searchParams.get("year"));
  const typeParam = searchParams.get("type");
  const month =
    Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12
      ? monthParam
      : currentMonth;
  const year =
    Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100
      ? yearParam
      : currentYear;
  const type: TypeFilter =
    typeParam === "orders" || typeParam === "plans" ? typeParam : "all";

  const setFilters = (next: {
    month?: number;
    year?: number;
    type?: TypeFilter;
  }) => {
    const m = next.month ?? month;
    const y = next.year ?? year;
    const t = next.type ?? type;
    const params = new URLSearchParams();
    if (m !== currentMonth || y !== currentYear) {
      params.set("month", String(m));
      params.set("year", String(y));
    }
    if (t !== "all") params.set("type", t);
    const qs = params.toString();
    router.replace(qs ? `/calendario?${qs}` : "/calendario", { scroll: false });
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setFilters({ month: d.getMonth() + 1, year: d.getFullYear() });
  };

  const requestKey = `${year}-${pad(month)}`;
  const [data, setData] = useState<{
    key: string;
    orders: Order[];
    plans: EventPlan[];
    error: boolean;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchList<Order>(
        `/orders?month=${month}&year=${year}`,
        controller.signal,
      ),
      fetchList<EventPlan>("/event-plans", controller.signal),
    ])
      .then(([orders, plans]) =>
        setData({ key: requestKey, orders, plans, error: false }),
      )
      .catch(() => {
        if (controller.signal.aborted) return;
        setData({ key: requestKey, orders: [], plans: [], error: true });
      });
    return () => controller.abort();
  }, [month, year, requestKey]);

  const loading = data?.key !== requestKey;

  const events: CalendarEvent[] = [];
  if (data && !loading) {
    if (type !== "plans") {
      for (const order of data.orders) {
        if (order.status === "CANCELLED") continue;
        events.push({
          key: `order-${order.id}`,
          date: order.date,
          title: order.clientName,
          detail: order.category?.name ?? null,
          href: `/pedidos/${order.id}`,
          kind: order.status === "COMPLETE" ? "complete" : "pending",
        });
      }
    }
    if (type !== "orders") {
      // El endpoint no filtra por mes.
      for (const plan of data.plans) {
        if (!plan.date.startsWith(requestKey)) continue;
        if (plan.status === "CANCELLED") continue;
        events.push({
          key: `plan-${plan.id}`,
          date: plan.date,
          title: plan.title,
          detail: plan.clientName,
          href: `/event-planner/${plan.id}`,
          kind:
            plan.status === "FINISHED"
              ? "complete"
              : plan.status === "CONTRACT"
                ? "contract"
                : "quote",
        });
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date));
  }

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    eventsByDate.set(event.date, [
      ...(eventsByDate.get(event.date) ?? []),
      event,
    ]);
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  // getDay() empieza en domingo; la grilla empieza en lunes.
  const leadingBlanks = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const trailingBlanks = (7 - ((leadingBlanks + daysInMonth) % 7)) % 7;

  const firstYear = Math.min(year, currentYear - 5);
  const lastYear = Math.max(year, currentYear + 3);
  const years = Array.from(
    { length: lastYear - firstYear + 1 },
    (_, i) => firstYear + i,
  );

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader title="Calendario" description="Eventos de cada mes" />

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Select
              value={String(month)}
              onValueChange={(v) => setFilters({ month: Number(v) })}
            >
              <SelectTrigger className="w-36" aria-label="Mes">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((label, i) => (
                  <SelectItem key={label} value={String(i + 1)}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={String(year)}
              onValueChange={(v) => setFilters({ year: Number(v) })}
            >
              <SelectTrigger className="w-24" aria-label="Año">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                setFilters({ month: currentMonth, year: currentYear })
              }
              disabled={month === currentMonth && year === currentYear}
            >
              Hoy
            </Button>
            <Select
              value={type}
              onValueChange={(v) => setFilters({ type: v as TypeFilter })}
            >
              <SelectTrigger className="w-44 sm:ml-auto" aria-label="Mostrar">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="orders">Pedidos</SelectItem>
                <SelectItem value="plans">Event planner</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!loading && data?.error && (
            <Alert variant="destructive">
              <AlertDescription>
                No se pudieron cargar los eventos.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="bg-muted py-2 text-center text-xs font-semibold text-muted-foreground"
              >
                {day}
              </div>
            ))}
            {Array.from({ length: leadingBlanks }, (_, i) => (
              <div key={`lead-${i}`} className="bg-muted/60" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const dateKey = toDateKey(year, month, day);
              const dayEvents = eventsByDate.get(dateKey) ?? [];
              return (
                <div
                  key={dateKey}
                  className="min-h-14 min-w-0 bg-background p-1 sm:min-h-28"
                >
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs",
                      dateKey === todayKey &&
                        "bg-[#ff879c] font-semibold text-white",
                    )}
                  >
                    {day}
                  </span>
                  {/* En móvil solo puntos; el detalle está en la lista inferior. */}
                  <div className="mt-1 flex flex-wrap gap-1 sm:hidden">
                    {dayEvents.map((event) => (
                      <span
                        key={event.key}
                        className={cn(
                          "size-2 rounded-full",
                          KINDS[event.kind].dot,
                        )}
                      />
                    ))}
                  </div>
                  <div className="mt-1 hidden space-y-1 sm:block">
                    {dayEvents.map((event) => (
                      <Link
                        key={event.key}
                        href={event.href}
                        title={`${KINDS[event.kind].label}: ${event.title}`}
                        className={cn(
                          "block truncate rounded px-1.5 py-0.5 text-xs hover:opacity-80",
                          KINDS[event.kind].chip,
                        )}
                      >
                        {event.title}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
            {Array.from({ length: trailingBlanks }, (_, i) => (
              <div key={`trail-${i}`} className="bg-muted/60" />
            ))}
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            {Object.values(KINDS).map((kind) => (
              <span key={kind.label} className="flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", kind.dot)} />
                {kind.label}
              </span>
            ))}
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Cargando...</p>
          ) : events.length === 0 ? (
            !data?.error && (
              <p className="text-sm text-muted-foreground">
                No hay eventos en {MONTHS[month - 1]} {year}
              </p>
            )
          ) : (
            <ul className="divide-y rounded-md border sm:hidden">
              {events.map((event) => (
                <li key={event.key}>
                  <Link
                    href={event.href}
                    className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50"
                  >
                    <span className="w-6 text-center font-semibold">
                      {Number(event.date.slice(8, 10))}
                    </span>
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        KINDS[event.kind].dot,
                      )}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {event.title}
                      </span>
                      {event.detail && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {event.detail}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CalendarioPage() {
  return (
    <Suspense fallback={null}>
      <CalendarioContent />
    </Suspense>
  );
}
