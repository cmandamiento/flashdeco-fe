import { Badge } from "@/components/ui/badge";
import { EVENT_STATUS, type EventStatus } from "@/lib/eventPlans";

export function EventPlanStatusBadge({ status }: { status: EventStatus }) {
  const { label, className } = EVENT_STATUS[status] ?? EVENT_STATUS.QUOTE;
  return (
    <Badge variant="outline" className={className}>
      {label}
    </Badge>
  );
}
