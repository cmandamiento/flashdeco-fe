"use client";

import { ChevronDown, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";

export function HeaderAccount({ onLogout }: { onLogout: () => void }) {
  const [username, setUsername] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/auth/me`, {
      headers: getAuthHeaders(),
      credentials: "omit",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.username) setUsername(data.username);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex shrink-0 items-center gap-3 rounded-xl p-1 text-left hover:bg-white/70"
        aria-label="Mi cuenta"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-[#f3ccd8] text-sm font-bold text-[#9d5c70] uppercase">
          {username.slice(0, 2) || "FD"}
        </span>
        <span className="hidden leading-tight lg:block">
          <span className="block text-sm font-semibold text-[#6b4450]">
            Mi cuenta
          </span>
          <span className="block max-w-32 truncate text-xs text-[#9c8a90]">
            {username}
          </span>
        </span>
        <ChevronDown className="hidden size-4 text-[#9d5c70] lg:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onSelect={onLogout}>
          <LogOut className="size-4" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
