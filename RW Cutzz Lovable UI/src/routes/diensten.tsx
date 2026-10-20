import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { EmptyState } from "@/components/EmptyState";
import { getServices } from "@/lib/api/client";
import { euros, depositCents } from "@/lib/format";

export const Route = createFileRoute("/diensten")({
  head: () => ({
    meta: [
      { title: "Diensten & prijzen — RW CUTZZ" },
      {
        name: "description",
        content:
          "Alle knip- en groomingdiensten van RW CUTZZ met prijzen, duur en aanbetaling. Boek direct online.",
      },
      { property: "og:title", content: "Diensten & prijzen — RW CUTZZ" },
      {
        property: "og:description",
        content: "Bekijk alle barberdiensten van RW CUTZZ en boek online.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Diensten,
});

function Diensten() {
  const { data: services = [], isLoading } = useQuery({
    queryKey: ["services"],
    queryFn: getServices,
  });

  return (
    <div className="min-h-screen flex flex-col bg-brand-bg text-brand-text overflow-x-hidden">
      <SiteHeader />

      <section className="pt-28 md:pt-32 lg:pt-36 pb-8 md:pb-10 px-5 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto">
          <p className="text-brand-accent text-[10px] sm:text-xs font-bold tracking-[0.25em] uppercase mb-3">
            Diensten
          </p>
          <h1 className="font-display font-extrabold tracking-tight leading-[1.05] text-[clamp(1.9rem,6vw,3.75rem)] text-balance max-w-[18ch]">
            Barberdiensten in Amsterdam-Noord
          </h1>
          <p className="mt-4 max-w-xl text-brand-muted text-sm sm:text-base leading-relaxed">
            Vakwerk met oog voor detail. Kies je dienst en boek online — je aanbetaling zet je
            tijdslot vast.
          </p>
        </div>
      </section>

      <section className="flex-1 pb-16 md:pb-20 px-5 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto">
          {isLoading ? (
            <div className="grid gap-5 md:gap-6 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-52 bg-brand-surface animate-pulse rounded-lg" />
              ))}
            </div>
          ) : services.length === 0 ? (
            <EmptyState title="Nog geen diensten beschikbaar." />
          ) : (
            <div className="grid gap-5 md:gap-6 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
              {services.map((s) => {
                const dep = depositCents(s.price_cents, s.deposit_type, s.deposit_value);
                return (
                  <article
                    key={s.id}
                    className="bg-brand-surface border border-brand-text/10 p-5 sm:p-6 flex flex-col gap-3 rounded-lg hover:border-brand-accent/40 transition"
                  >
                    <div className="flex justify-between items-start gap-3">
                      <h2 className="font-display text-lg sm:text-xl leading-tight">{s.name}</h2>
                      <span className="shrink-0 text-[11px] bg-brand-bg px-2 py-1 rounded text-brand-muted">
                        {s.duration_minutes} min
                      </span>
                    </div>
                    <p className="text-sm text-brand-muted flex-1">{s.description}</p>
                    <div className="flex flex-wrap items-end gap-3 justify-between pt-3 border-t border-brand-text/10">
                      <div>
                        <p className="text-2xl font-bold font-display text-brand-accent">
                          {euros(s.price_cents)}
                        </p>
                        <p className="text-[11px] text-brand-muted">Aanbetaling {euros(dep)}</p>
                      </div>
                      <Link
                        to="/boeken"
                        search={{ service: s.id }}
                        className="border border-brand-accent px-4 py-2 text-[10px] font-bold uppercase tracking-widest hover:bg-brand-accent hover:text-white transition"
                      >
                        Boek direct
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
