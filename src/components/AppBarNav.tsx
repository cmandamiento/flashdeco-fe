"use client";

import { Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { HeaderAccount } from "@/components/HeaderAccount";
import { HeaderNotifications } from "@/components/HeaderNotifications";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { removeToken } from "@/lib/auth";
import { NAV_ACTIONS, NAV_ICONS, type NavAction } from "@/lib/navActions";
import { cn } from "@/lib/utils";

/** Accesos directos del encabezado en escritorio. */
const HEADER_LINKS = [
  { label: "Inicio", href: "/" },
  { label: "Eventos", href: "/calendario" },
  { label: "Cotizaciones", href: "/event-planner" },
  { label: "Clientes", href: "/clientes" },
];

export function AppBarNav() {
  const router = useRouter();
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);

  const logout = () => {
    removeToken();
    router.push("/login");
    router.refresh();
  };

  const handleAction = async (action: NavAction) => {
    setSheetOpen(false);
    if (action.isLogout) {
      logout();
    } else {
      router.push(action.href);
    }
  };

  return (
    <>
      <header className="border-b border-[#f2d7de] bg-[#fdf1f4]">
        <div className="relative flex min-h-20 items-center gap-3 px-4 py-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setSheetOpen(true)}
            className="size-10 rounded-xl border-[#f2d7de] bg-white text-[#9d5c70] hover:bg-white/70 hover:text-[#9d5c70]"
            aria-label="abrir menú"
          >
            <Menu className="size-5" />
          </Button>
          {/* En móvil va centrado; en escritorio, junto al menú. */}
          <Link
            href="/"
            className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center md:static md:translate-x-0 md:translate-y-0"
          >
            <Image
              src="/logo-flash.png"
              alt="FlashDeco"
              width={162}
              height={80}
              className="h-12 w-auto min-[360px]:h-16 md:h-20"
              priority
            />
          </Link>
          <nav className="hidden flex-1 justify-center gap-1 md:flex">
            {HEADER_LINKS.map((link) => {
              const selected =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "rounded-xl px-3 py-2 text-sm font-medium text-[#6b4450] transition-colors hover:bg-white/70",
                    selected && "bg-white text-[#9d5c70] shadow-xs",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <HeaderNotifications />
            <HeaderAccount onLogout={logout} />
          </div>
        </div>
      </header>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="min-w-[280px] w-[280px] p-0">
          <SheetHeader className="border-b px-4 py-4">
            <SheetTitle>Menú</SheetTitle>
          </SheetHeader>
          <nav className="overflow-auto py-2">
            <ul className="flex flex-col">
              {NAV_ACTIONS.map((action: NavAction) => {
                const selected =
                  pathname === action.href && !action.isLogout;
                return (
                  <li key={action.title}>
                    <button
                      type="button"
                      onClick={() => handleAction(action)}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent",
                        selected && "bg-accent",
                      )}
                    >
                      <span className="mt-0.5 shrink-0 text-primary">
                        {NAV_ICONS[action.iconKey]}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {action.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {action.description}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
