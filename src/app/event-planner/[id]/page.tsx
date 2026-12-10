"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EventPlanForm } from "@/components/EventPlanForm";
import { EventPlanStatusPanel } from "@/components/EventPlanStatusPanel";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import type { EventPlan } from "@/lib/eventPlans";
import { generateContractPdf } from "@/lib/eventContractPdf";
import { generateEventPlanQuotePdf } from "@/lib/eventPlanQuote";

export default function EditarEventoPage() {
  const params = useParams();
  const id = Number(params?.id);
  const [eventPlan, setEventPlan] = useState<EventPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Remonta el formulario cuando una acción cambia el evento en el servidor.
  const [version, setVersion] = useState(0);
  const [editingContract, setEditingContract] = useState(false);

  const handlePlanChange = useCallback((plan: EventPlan) => {
    setEventPlan(plan);
    setDirty(false);
    setVersion((v) => v + 1);
  }, []);

  const toggleEditContract = (editing: boolean) => {
    setEditingContract(editing);
    setDirty(false);
    setVersion((v) => v + 1);
    window.scrollTo({ top: 0 });
  };

  const handleContractSaved = async (plan: EventPlan) => {
    setEventPlan(plan);
    toggleEditContract(false);
    try {
      await generateContractPdf(plan);
    } catch {
      toast.error("No se pudo descargar el PDF.");
    }
  };

  const handleGenerateQuote = async () => {
    if (!eventPlan || generating) return;
    setGenerating(true);
    try {
      await (eventPlan.contract
        ? generateContractPdf(eventPlan)
        : generateEventPlanQuotePdf(eventPlan));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (!Number.isInteger(id)) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/event-plans/${id}`, {
      headers: getAuthHeaders(),
      credentials: "omit",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Evento no encontrado");
        const data = await res.json();
        if (!cancelled) setEventPlan(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error al cargar");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-muted-foreground">Cargando evento...</p>
      </div>
    );
  }

  if (error || !eventPlan) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-destructive">{error || "Evento no encontrado"}</p>
        <Button variant="outline" className="mt-4" asChild>
          <Link href="/event-planner">Volver a Event planner</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title="Editar evento"
        description={eventPlan.title}
        backHref="/event-planner"
        action={
          editingContract ? undefined : (
          <Button onClick={handleGenerateQuote} disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Generando...
              </>
            ) : (
              <>
                <Printer className="size-4" />
                {eventPlan.contract
                  ? "Descargar contrato"
                  : "Generar cotización"}
              </>
            )}
          </Button>
          )
        }
      />
      {editingContract ? (
        <p className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Estás editando un contrato sin firmar. El cambio se aplica al pulsar
          «Guardar contrato».
        </p>
      ) : (
        <EventPlanStatusPanel
          plan={eventPlan}
          dirty={dirty}
          onChange={handlePlanChange}
          onEditContract={() => toggleEditContract(true)}
        />
      )}
      <EventPlanForm
        key={version}
        eventPlan={eventPlan}
        onDirtyChange={setDirty}
        onPlanChange={handlePlanChange}
        editingContract={editingContract}
        onContractSaved={handleContractSaved}
        onCancelEdit={() => toggleEditContract(false)}
      />
    </div>
  );
}
