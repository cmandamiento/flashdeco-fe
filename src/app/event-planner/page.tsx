"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { EventPlanStatusBadge } from "@/components/EventPlanStatusBadge";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import { activeItems, type EventPlan } from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";

function formatDate(dateStr: string) {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function EventPlannerPage() {
  const [plans, setPlans] = useState<EventPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<EventPlan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPlans = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/event-plans`, {
        headers: getAuthHeaders(),
        credentials: "omit",
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setPlans(Array.isArray(data) ? data : []);
      setError("");
    } catch {
      setError("No se pudieron cargar los eventos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/event-plans/${toDelete.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "omit",
      });
      if (!res.ok) throw new Error();
      toast.success("Evento eliminado.");
      setToDelete(null);
      fetchPlans();
    } catch {
      toast.error("No se pudo eliminar el evento.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Event planner"
        description="Planifica eventos con sus ítems y cotización"
        action={
          <Button asChild>
            <Link href="/event-planner/nuevo">
              <Plus className="size-4" />
              Nuevo evento
            </Link>
          </Button>
        }
      />

      {error && <p className="mb-4 text-destructive">{error}</p>}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Temática</TableHead>
                <TableHead className="text-center">Ítems</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Acción</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    Cargando...
                  </TableCell>
                </TableRow>
              ) : plans.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    Aún no hay eventos planificados
                  </TableCell>
                </TableRow>
              ) : (
                plans.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell className="font-medium">
                      <Link href={`/event-planner/${plan.id}`} className="hover:underline">
                        {plan.title}
                      </Link>
                    </TableCell>
                    <TableCell>{plan.clientName}</TableCell>
                    <TableCell>{formatDate(plan.date)}</TableCell>
                    <TableCell>
                      <EventPlanStatusBadge status={plan.status ?? "QUOTE"} />
                    </TableCell>
                    <TableCell>{plan.category?.name ?? "—"}</TableCell>
                    <TableCell className="text-center">{activeItems(plan).length}</TableCell>
                    <TableCell className="text-right">S/. {formatMoney(plan.total)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" asChild aria-label="Editar">
                          <Link href={`/event-planner/${plan.id}`}>
                            <Pencil className="size-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Eliminar"
                          // Con contrato o pagos se cancela, no se elimina.
                          disabled={
                            (plan.status ?? "QUOTE") !== "QUOTE" &&
                            !(
                              plan.status === "CANCELLED" &&
                              !plan.payments?.length
                            )
                          }
                          onClick={() => setToDelete(plan)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={toDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleting) setToDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar evento</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            ¿Seguro que deseas eliminar «{toDelete?.title}»? Esta acción no se puede deshacer.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Eliminando..." : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
