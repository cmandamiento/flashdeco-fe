"use client";

import { EventPlanForm } from "@/components/EventPlanForm";
import { PageHeader } from "@/components/PageHeader";

export default function NuevoEventoPage() {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title="Nuevo evento"
        description="Planifica el evento agregando sus ítems"
        backHref="/event-planner"
      />
      <EventPlanForm />
    </div>
  );
}
