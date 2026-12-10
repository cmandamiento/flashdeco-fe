"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { API_BASE_URL } from "@/lib/config";
import { getAuthHeaders } from "@/lib/auth";
import {
  paidAmount,
  providerCost,
  type EventPlan,
} from "@/lib/eventPlans";
import { formatMoney, parseOrderExpenses, sumExpenses } from "@/lib/orderExpenses";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Order = {
  id: number;
  clientName: string;
  phone: string | null;
  date: string;
  address: string;
  description: string | null;
  price: number;
  deposit: number | null;
  balance: number | null;
  status: string;
  reference: string | null;
  result: string | null;
  expenses?: { concept: string; price: number }[];
  expenses_total?: number;
  net_profit?: number;
  category: { id: number; name: string; description: string | null } | null;
  /** Evento del planner: finalizado, o cancelado con adelantos retenidos. */
  plan?: "finished" | "cancelled";
};

function planToRow(plan: EventPlan): Order {
  const cancelled = plan.status === "CANCELLED";
  // Cancelado: solo lo que se retiene; el resto se devuelve.
  const price = cancelled
    ? Math.min(paidAmount(plan), plan.penalty ?? 0)
    : plan.total;
  const expenses = cancelled ? 0 : providerCost(plan);
  return {
    id: plan.id,
    clientName: plan.clientName,
    phone: plan.phone,
    date: plan.date,
    address: plan.address,
    description: plan.description,
    price,
    deposit: null,
    balance: null,
    status: "COMPLETE",
    reference: null,
    result: null,
    expenses_total: expenses,
    net_profit: price - expenses,
    category: plan.category,
    plan: cancelled ? "cancelled" : "finished",
  };
}

const MONTHES = [
  { value: 1, label: "Enero" },
  { value: 2, label: "Febrero" },
  { value: 3, label: "Marzo" },
  { value: 4, label: "Abril" },
  { value: 5, label: "Mayo" },
  { value: 6, label: "Junio" },
  { value: 7, label: "Julio" },
  { value: 8, label: "Agosto" },
  { value: 9, label: "Septiembre" },
  { value: 10, label: "Octubre" },
  { value: 11, label: "Noviembre" },
  { value: 12, label: "Diciembre" },
];

function orderExpensesTotal(row: Order): number {
  if (typeof row.expenses_total === "number") return row.expenses_total;
  return sumExpenses(parseOrderExpenses(row.expenses));
}

function orderNetProfit(row: Order): number {
  if (typeof row.net_profit === "number") return row.net_profit;
  return (row.price ?? 0) - orderExpensesTotal(row);
}

export default function FinanzasPage() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const options = {
        headers: getAuthHeaders(),
        credentials: "omit" as const,
      };
      const [res, plansRes] = await Promise.all([
        fetch(
          `${API_BASE_URL}/orders?month=${month}&year=${year}&status=COMPLETE`,
          options,
        ),
        fetch(`${API_BASE_URL}/event-plans`, options),
      ]);
      // Un total incompleto engañaría: si falla cualquiera, se muestra el error.
      if (!res.ok || !plansRes.ok) throw new Error("Error al cargar los datos");
      const data: Order[] = await res.json();
      const plans: EventPlan[] = await plansRes.json();
      const period = `${year}-${String(month).padStart(2, "0")}`;
      const planRows = plans
        .filter(
          (p) =>
            p.date.startsWith(period) &&
            (p.status === "FINISHED" ||
              (p.status === "CANCELLED" &&
                Math.min(paidAmount(p), p.penalty ?? 0) > 0)),
        )
        .map(planToRow);
      setOrders(
        [...data, ...planRows].sort((a, b) => b.date.localeCompare(a.date)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión");
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const formatDate = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      return date.toLocaleDateString("es-PE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const totalPrice = orders.reduce((sum, o) => sum + (o.price || 0), 0);
  const totalExpenses = orders.reduce(
    (sum, o) => sum + orderExpensesTotal(o),
    0,
  );
  const totalNetProfit = orders.reduce((sum, o) => sum + orderNetProfit(o), 0);
  const years = Array.from({ length: 10 }, (_, i) => now.getFullYear() - i);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Finanzas"
        description="Pedidos y eventos completados por mes"
        backHref="/"
      />

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm">Mes:</span>
              <Select
                value={String(month)}
                onValueChange={(v) => setMonth(Number(v))}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTHES.map((m) => (
                    <SelectItem key={m.value} value={String(m.value)}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm">Año:</span>
              <Select
                value={String(year)}
                onValueChange={(v) => setYear(Number(v))}
              >
                <SelectTrigger className="w-28">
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
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {loading ? (
            <p className="py-6 text-muted-foreground">Cargando...</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center">#</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead className="text-right">Importe (S/)</TableHead>
                    <TableHead className="text-right">Gastos (S/)</TableHead>
                    <TableHead className="text-right">Ganancia neta (S/)</TableHead>
                    <TableHead className="text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No hay ingresos en {MONTHES[month - 1]?.label}{" "}
                        {year}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {orders.map((row, index) => {
                        const expensesTotal = orderExpensesTotal(row);
                        const net = orderNetProfit(row);
                        return (
                          <TableRow key={`${row.plan ?? "order"}-${row.id}`}>
                            <TableCell className="text-center text-muted-foreground">
                              {index + 1}
                            </TableCell>
                            <TableCell>
                              {row.clientName}
                              {row.plan && (
                                <span className="block text-xs text-violet-700">
                                  {row.plan === "cancelled"
                                    ? "Event planner · penalidad por cancelación"
                                    : "Event planner"}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>{formatDate(row.date)}</TableCell>
                            <TableCell>{row.category?.name ?? "—"}</TableCell>
                            <TableCell className="text-right">
                              {formatMoney(row.price ?? 0)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatMoney(expensesTotal)}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatMoney(net)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button variant="outline" size="sm" asChild>
                                <Link
                                  href={
                                    row.plan
                                      ? `/event-planner/${row.id}`
                                      : `/pedidos/${row.id}`
                                  }
                                >
                                  <Eye className="size-4" />
                                  Ver
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      <TableRow className="bg-muted/50 font-bold">
                        <TableCell />
                        <TableCell colSpan={3} className="text-right">
                          Total ({orders.length}):
                        </TableCell>
                        <TableCell className="text-right">
                          {formatMoney(totalPrice)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatMoney(totalExpenses)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatMoney(totalNetProfit)}
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
