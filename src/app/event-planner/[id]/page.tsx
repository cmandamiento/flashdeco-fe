"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { EventPlanForm } from "@/components/EventPlanForm";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import type { EventPlan } from "@/lib/eventPlans";

export default function EditarEventoPage() {
  const params = useParams();
  const id = Number(params?.id);
  const [eventPlan, setEventPlan] = useState<EventPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
      />
      <EventPlanForm eventPlan={eventPlan} />
    </div>
  );
}
