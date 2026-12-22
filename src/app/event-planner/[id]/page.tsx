"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EventPlanForm } from "@/components/EventPlanForm";
import { EventPlanSignedView } from "@/components/EventPlanSignedView";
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

  // Desde el contrato la página es de consulta y seguimiento.
  const signed =
    !!eventPlan && (eventPlan.status ?? "QUOTE") !== "QUOTE" && !editingContract;

  const statusPanel = eventPlan && (
    <EventPlanStatusPanel
      plan={eventPlan}
      dirty={dirty}
      onChange={handlePlanChange}
      onEditContract={() => toggleEditContract(true)}
    />
  );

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
        title={signed ? "Evento" : "Editar evento"}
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
      {editingContract && (
        <p className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Estás editando un contrato sin firmar. El cambio se aplica al pulsar
          «Guardar contrato».
        </p>
      )}
      {!signed && !editingContract && statusPanel}
      {signed ? (
        <div className="flex flex-col gap-6 [&>#contrato]:mb-0">
          {/* El contrato va al final: aquí solo se avisa lo que falta. */}
          {eventPlan.pending_changes && (
            <a
              href="#contrato"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 underline"
            >
              Hay cambios sin adenda: generarla abajo.
            </a>
          )}
          <EventPlanSignedView plan={eventPlan} onChange={setEventPlan} />
          {statusPanel}
        </div>
      ) : (
        <EventPlanForm
          key={version}
          eventPlan={eventPlan}
          onDirtyChange={setDirty}
          editingContract={editingContract}
          onContractSaved={handleContractSaved}
          onCancelEdit={() => toggleEditContract(false)}
        />
      )}
    </div>
  );
}
