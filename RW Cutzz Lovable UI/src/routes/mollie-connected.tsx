import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/mollie-connected")({
  head: () => ({
    meta: [
      { title: "Mollie gekoppeld — RW CUTZZ" },
      {
        name: "description",
        content: "Bevestiging dat de Mollie-betaalkoppeling van RW CUTZZ actief is.",
      },
      { property: "og:title", content: "Mollie gekoppeld — RW CUTZZ" },
      { property: "og:description", content: "De betaalkoppeling is succesvol geactiveerd." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    robots: "noindex",
  }),
  component: MollieConnected,
});

function MollieConnected() {
  return (
    <div className="min-h-screen flex flex-col bg-brand-bg text-brand-text overflow-x-hidden">
      <SiteHeader />
      <section className="flex-1 flex items-center justify-center px-5 sm:px-6 pt-28 pb-20">
        <div className="max-w-md w-full text-center bg-brand-surface border border-brand-text/10 rounded-lg p-8">
          <CheckCircle2 className="w-12 h-12 text-brand-accent mx-auto" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-5">
            Mollie is gekoppeld
          </h1>
          <p className="text-sm text-brand-muted mt-3">
            De betaalkoppeling is actief. Je kunt dit venster sluiten of terug naar de site.
          </p>
          <Link
            to="/"
            className="inline-flex mt-6 bg-brand-accent text-white px-6 py-3 text-xs font-bold uppercase tracking-widest hover:glow-accent transition rounded"
          >
            Naar de homepage
          </Link>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
