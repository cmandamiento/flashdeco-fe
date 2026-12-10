import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EventSchedule } from "@/lib/eventPlans";

export const EMPTY_SCHEDULE: EventSchedule = {
  start: "",
  end: "",
  setup: "",
  teardown: "",
  setup_date: "",
  teardown_date: "",
};

const FIELDS: {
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

/** Horas del evento y día y hora de montaje y desmontaje. */
export function ScheduleFields({
  schedule,
  eventDate,
  onChange,
}: {
  schedule: EventSchedule;
  eventDate: string;
  onChange: (schedule: EventSchedule) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {FIELDS.map((field) => (
        <div key={field.key} className="space-y-2">
          <Label htmlFor={`time-${field.key}`}>{field.label}</Label>
          <Input
            id={`time-${field.key}`}
            type={field.type}
            required
            max={field.key === "setup_date" ? eventDate : undefined}
            min={field.key === "teardown_date" ? eventDate : undefined}
            value={schedule[field.key]}
            onChange={(e) =>
              onChange({ ...schedule, [field.key]: e.target.value })
            }
          />
        </div>
      ))}
    </div>
  );
}
