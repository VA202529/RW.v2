import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  Calendar,
  ClipboardList,
  Users,
  ShoppingBag,
  MoreHorizontal,
  Scissors,
  Megaphone,
  Star,
  Clock,
  BarChart3,
  ChevronRight,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/admin", label: "Agenda", icon: Calendar, exact: true },
  { to: "/admin/boekingen", label: "Boekingen", icon: ClipboardList },
  { to: "/admin/klanten", label: "Klanten", icon: Users },
  { to: "/admin/webshop", label: "Webshop", icon: ShoppingBag },
];

const MORE_ITEMS = [
  { to: "/admin/diensten", label: "Diensten", icon: Scissors, desc: "Services, prijzen en duur" },
  { to: "/admin/aankondigingen", label: "Aankondigingen", icon: Megaphone, desc: "Updates naar klanten" },
  { to: "/admin/reviews", label: "Reviews", icon: Star, desc: "Klantbeoordelingen beheren" },
  { to: "/admin/beschikbaarheid", label: "Beschikbaarheid", icon: Clock, desc: "Openingsuren en blokkades" },
  { to: "/admin/statistieken", label: "Statistieken", icon: BarChart3, desc: "Cijfers en trends" },
];

export function BottomTabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_ITEMS.some((i) => pathname.startsWith(i.to));

  return (
    <>
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-sidebar/95 backdrop-blur-xl"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.exact
              ? pathname === t.to || pathname === t.to + "/"
              : pathname === t.to || pathname.startsWith(t.to + "/");
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className={cn(
                  "relative flex min-w-0 flex-col items-center justify-center gap-1 px-1 pt-2 pb-2 min-h-[56px] press",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("h-5 w-5 shrink-0", active && "fill-primary/20")} strokeWidth={active ? 2.5 : 2} />
                <span className="w-full truncate text-center text-[10px] font-medium leading-none">{t.label}</span>
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary" />}
              </Link>
            );
          })}
          <button
            onClick={() => setMoreOpen(true)}
            aria-label="Meer menu openen"
            className={cn(
              "flex min-w-0 flex-col items-center justify-center gap-1 px-1 pt-2 pb-2 min-h-[56px] press",
              moreActive ? "text-primary" : "text-muted-foreground",
            )}
          >
            <MoreHorizontal className="h-5 w-5 shrink-0" strokeWidth={moreActive ? 2.5 : 2} />
            <span className="w-full truncate text-center text-[10px] font-medium leading-none">Meer</span>
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="md:hidden rounded-t-3xl border-border bg-card p-0 max-h-[80svh] flex flex-col gap-0"
        >
          <div className="pt-2.5 pb-1 flex justify-center shrink-0">
            <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
          </div>
          <SheetHeader className="px-5 pb-3 pt-1 text-left shrink-0">
            <SheetTitle className="text-base">Meer</SheetTitle>
          </SheetHeader>
          <div
            className="flex-1 overflow-y-auto overscroll-contain px-4 pt-1 space-y-2"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
          >
            {MORE_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex items-center gap-3.5 rounded-2xl border p-3.5 press",
                    active ? "border-primary/50 bg-primary/10" : "border-border bg-background",
                  )}
                >
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/15 grid place-items-center">
                    <Icon className="h-[18px] w-[18px] text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{item.label}</div>
                    <div className="text-xs text-muted-foreground truncate">{item.desc}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              );
            })}

            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-background p-3.5">
              <div className="h-10 w-10 shrink-0 rounded-full bg-primary/20 grid place-items-center text-xs font-bold text-primary">
                RW
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">Reggie W.</div>
                <div className="text-xs text-muted-foreground break-all">owner@rwcutzz.nl</div>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
