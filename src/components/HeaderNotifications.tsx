"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";

type Alert = { href: string; clientName: string; days: number };
type Dated = { id: number; clientName: string; date: string; status?: string };

const DAY_LABELS = ["Hoy", "Mañana", "En 2 días"];

function daysUntil(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = new Date(year, month - 1, day).getTime() - today.getTime();
  return Math.round(diff / (1000 * 60 * 60 * 24));
}

async function fetchList(path: string): Promise<Dated[]> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: getAuthHeaders(),
    credentials: "omit",
  });
  const data = res.ok ? await res.json() : [];
  return Array.isArray(data) ? data : [];
}

/** Campana con pedidos pendientes y contratos de hoy, mañana y pasado mañana. */
export function HeaderNotifications() {
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<Alert[]>([]);

  // Se recarga al navegar, por si un pedido cambió de estado.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchList("/orders?status=PENDING"),
      fetchList("/event-plans"),
    ])
      .then(([orders, plans]) => {
        if (cancelled) return;
        const dated = [
          ...orders.map((o) => ({ ...o, href: `/pedidos/${o.id}` })),
          ...plans
            .filter((p) => p.status === "CONTRACT")
            .map((p) => ({ ...p, href: `/event-planner/${p.id}` })),
        ];
        setAlerts(
          dated
            .map((e) => ({
              href: e.href,
              clientName: e.clientName,
              days: daysUntil(e.date),
            }))
            .filter((a) => a.days >= 0 && a.days <= 2)
            .sort((a, b) => a.days - b.days),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="relative flex size-10 shrink-0 items-center justify-center rounded-xl text-[#9d5c70] hover:bg-white/70"
        aria-label={`Notificaciones (${alerts.length})`}
      >
        <Bell className="size-5" />
        {alerts.length > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#d0738c] px-1 text-[10px] font-semibold text-white">
            {alerts.length}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Próximos 2 días</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {alerts.length === 0 ? (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">
            No tienes eventos próximos
          </p>
        ) : (
          alerts.map((alert) => (
            <DropdownMenuItem key={alert.href} asChild>
              <Link href={alert.href}>
                <span className="min-w-0 flex-1 truncate">
                  {alert.clientName}
                </span>
                <span className="text-xs text-muted-foreground">
                  {DAY_LABELS[alert.days]}
                </span>
              </Link>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
