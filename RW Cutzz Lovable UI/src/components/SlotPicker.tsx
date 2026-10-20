import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, addDays } from "date-fns";
import { nl } from "date-fns/locale";
import { getSlots } from "@/lib/api/client";
import { EmptyState } from "./EmptyState";

export function SlotPicker({
  serviceId,
  value,
  onChange,
}: {
  serviceId: string;
  value?: string;
  onChange: (isoSlot: string) => void;
}) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  const calendarCells = useMemo(() => {
    const first = new Date(monthCursor);
    const offset = (first.getDay() + 6) % 7;
    const start = addDays(first, -offset);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [monthCursor]);

  const from = new Date(date);
  from.setHours(0, 0, 0, 0);
  const to = new Date(date);
  to.setHours(23, 59, 59, 999);

  const { data: slots = [], isLoading } = useQuery({
    queryKey: ["slots", serviceId, date],
    queryFn: () =>
      getSlots({ service_id: serviceId, from: from.toISOString(), to: to.toISOString() }),
  });

  const weekdays = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs uppercase tracking-widest text-brand-muted">Datum</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const d = new Date(monthCursor);
                d.setMonth(d.getMonth() - 1);
                setMonthCursor(d);
              }}
              className="w-8 h-8 border border-brand-text/10 rounded hover:border-brand-accent/40 transition"
              aria-label="Vorige maand"
            >
              ‹
            </button>
            <span className="text-sm font-medium capitalize min-w-[110px] text-center">
              {format(monthCursor, "MMMM yyyy", { locale: nl })}
            </span>
            <button
              type="button"
              onClick={() => {
                const d = new Date(monthCursor);
                d.setMonth(d.getMonth() + 1);
                setMonthCursor(d);
              }}
              className="w-8 h-8 border border-brand-text/10 rounded hover:border-brand-accent/40 transition"
              aria-label="Volgende maand"
            >
              ›
            </button>
          </div>
        </div>

        <div className="bg-brand-surface border border-brand-text/10 rounded p-3">
          <div className="grid grid-cols-7 gap-1 mb-2">
            {weekdays.map((w) => (
              <div
                key={w}
                className="text-[10px] uppercase tracking-widest text-brand-muted text-center py-1"
              >
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((d) => {
              const key = d.toISOString().slice(0, 10);
              const active = key === date;
              const past = d < today;
              const otherMonth = d.getMonth() !== monthCursor.getMonth();
              return (
                <button
                  type="button"
                  key={key}
                  disabled={past}
                  onClick={() => setDate(key)}
                  className={`aspect-square flex items-center justify-center text-sm rounded border transition ${
                    active
                      ? "bg-brand-accent text-white border-brand-accent glow-accent font-bold"
                      : "border-transparent hover:border-brand-accent/40"
                  } ${past ? "opacity-25 cursor-not-allowed" : ""} ${
                    otherMonth && !active ? "text-brand-muted/50" : ""
                  }`}
                >
                  {format(d, "d")}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs uppercase tracking-widest text-brand-muted">Tijd</p>
          <span className="text-xs text-brand-muted">
            {format(new Date(date), "EEEE d MMMM", { locale: nl })}
          </span>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-11 bg-brand-surface animate-pulse rounded" />
            ))}
          </div>
        ) : slots.length === 0 ? (
          <EmptyState title="Geen beschikbare tijden op deze dag." />
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {slots.map((s) => {
              const active = s === value;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChange(s)}
                  className={`py-3 text-sm font-medium border rounded transition ${
                    active
                      ? "bg-brand-accent text-white border-brand-accent glow-accent"
                      : "bg-brand-surface border-brand-text/10 hover:border-brand-accent/40"
                  }`}
                >
                  {format(new Date(s), "HH:mm")}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
