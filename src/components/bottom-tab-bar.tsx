import { useEffect, useState } from "react";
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
  Receipt,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isNavActive } from "@/lib/nav";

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
  { to: "/admin/facturen", label: "Facturen", icon: Receipt, desc: "Application fees en maandfacturen" },
];

type BottomTabBarProps = {
  path: string;
  onNavigate: (to: string) => void;
};

export function BottomTabBar({ path, onNavigate }: BottomTabBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_ITEMS.some((item) => isNavActive(path, item));

  useEffect(() => {
    setMoreOpen(false);
  }, [path]);

  function navigateAndClose(to: string) {
    setMoreOpen(false);
    onNavigate(to);
  }

  return (
    <>
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-sidebar/95 backdrop-blur-xl"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5">
          {TABS.map((tab) => {
            const active = isNavActive(path, tab);
            const Icon = tab.icon;
            return (
              <button
                key={tab.to}
                type="button"
                onClick={() => navigateAndClose(tab.to)}
                className={cn(
                  "relative flex min-w-0 flex-col items-center justify-center gap-1 px-1 pt-2 pb-2 min-h-[56px] press",
                  active ? "text-primary" : "text-muted-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className={cn("h-5 w-5 shrink-0", active && "fill-primary/20")} strokeWidth={active ? 2.5 : 2} />
                <span className="w-full truncate text-center text-[10px] font-medium leading-none">{tab.label}</span>
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary" />}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Meer menu openen"
            aria-expanded={moreOpen}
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

      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Sluit menu"
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setMoreOpen(false)}
          />
          <section
            className="absolute inset-x-0 bottom-0 max-h-[80svh] rounded-t-3xl border border-border bg-card shadow-2xl animate-sheet-in flex flex-col"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
            role="dialog"
            aria-modal="true"
            aria-label="Meer navigatie"
          >
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            </div>
            <div className="flex items-center justify-between px-5 pb-3 pt-1 border-b border-border">
              <h2 className="text-base font-semibold">Meer</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="h-10 w-10 grid place-items-center rounded-full press hover:bg-accent"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className="flex-1 overflow-y-auto overscroll-contain px-4 pt-3 space-y-2"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
            >
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(path, item);
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => navigateAndClose(item.to)}
                    className={cn(
                      "w-full text-left flex items-center gap-3.5 rounded-2xl border p-3.5 press",
                      active ? "border-primary/50 bg-primary/10" : "border-border bg-background",
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/15 grid place-items-center">
                      <Icon className="h-[18px] w-[18px] text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{item.label}</div>
                      <div className="text-xs text-muted-foreground truncate">{item.desc}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
