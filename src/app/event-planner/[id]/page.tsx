"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { EventPlanForm } from "@/components/EventPlanForm";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import type { EventPlan } from "@/lib/eventPlans";
import { generateEventPlanQuotePdf } from "@/lib/eventPlanQuote";

export default function EditarEventoPage() {
  const params = useParams();
  const id = Number(params?.id);
  const [eventPlan, setEventPlan] = useState<EventPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);

  const handleGenerateQuote = async () => {
    if (!eventPlan || generating) return;
    setGenerating(true);
    try {
      await generateEventPlanQuotePdf(eventPlan);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar la cotización.");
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
          <Button onClick={handleGenerateQuote} disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Generando...
              </>
            ) : (
              <>
                <Printer className="size-4" />
                Generar cotización
              </>
            )}
          </Button>
        }
      />
      <EventPlanForm eventPlan={eventPlan} />
    </div>
  );
}
