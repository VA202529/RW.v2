import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { getBookingSummary } from "@/lib/api/client";
import { bookingReturnState } from "@/lib/booking-return";
import { routeHead } from "@/seo/metadata";

export const Route = createFileRoute("/boeken/succes")({
  validateSearch: (search: Record<string, unknown>) => ({
    booking_id: typeof search.booking_id === "string" ? search.booking_id.toLowerCase() : undefined,
  }),
  head: () =>
    routeHead({
      title: "Afspraakstatus | RW CUTZZ",
      description: "Bekijk de status van je afspraak.",
      path: "/boeken/succes",
      robots: "noindex, follow",
    }),
  component: Success,
});

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

declare global {
  interface Window {
    rwCutzzInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function InstallPromptBanner() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || isInstalled()) return undefined;

    if (window.rwCutzzInstallPrompt) {
      setPromptEvent(window.rwCutzzInstallPrompt);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const installPrompt = event as BeforeInstallPromptEvent;
      window.rwCutzzInstallPrompt = installPrompt;
      setPromptEvent(installPrompt);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  }, []);

  async function promptInstall() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice.catch(() => undefined);
    window.rwCutzzInstallPrompt = null;
    setPromptEvent(null);
  }

  if (!promptEvent) return null;

  return (
    <div className="mt-10 rounded border border-brand-accent/30 bg-brand-surface p-4 text-left">
      <p className="text-sm font-bold text-brand-text">Sneller boeken vanaf je beginscherm</p>
      <p className="mt-1 text-xs text-brand-muted">
        Installeer RW CUTZZ als app op je telefoon voor snelle toegang.
      </p>
      <button
        type="button"
        onClick={promptInstall}
        className="mt-4 w-full bg-brand-accent px-5 py-3 text-xs font-bold uppercase tracking-widest text-white transition hover:glow-accent sm:w-auto"
      >
        Zet RW CUTZZ op je beginscherm
      </button>
    </div>
  );
}

function Success() {
  const { booking_id: id } = Route.useSearch();
  const valid = Boolean(id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id));
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["booking-return", id],
    enabled: valid && typeof window !== "undefined",
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      let token: string | undefined;
      try {
        token = sessionStorage.getItem("rwcutzz.booking." + id) ?? undefined;
      } catch {
        // Storage can be disabled. The endpoint still verifies the signed-in customer.
      }
      const result = await getBookingSummary({ booking_id: id!, cancellation_token: token });
      if (result?.status !== 200 || result.booking_id !== id) {
        throw new Error("Onbekende afspraakstatus");
      }
      return result;
    },
  });
  const state = valid && !isError
    ? isPending ? "checking" : bookingReturnState(data)
    : "unknown";
  const confirmed = state === "confirmed" || state === "confirmed-no-deposit";
  const titles = {
    checking: "Afspraak wordt gecontroleerd",
    confirmed: "Afspraak bevestigd",
    "confirmed-no-deposit": "Afspraak bevestigd zonder verplichte aanbetaling",
    required: "Betaling vereist",
    pending: "Betaling in afwachting",
    failed: "Betaling niet gelukt",
    canceled: "Betaling geannuleerd",
    cancelled: "Afspraak geannuleerd",
    expired: "Reservering verlopen",
    paid: "Betaling ontvangen, afspraak wordt gecontroleerd",
    unknown: "Afspraakstatus onbekend",
  };
  return (
    <div className="min-h-screen bg-brand-bg flex flex-col">
      <SiteHeader />
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-2xl mx-auto text-center">
          {confirmed && <CheckCircle2 aria-hidden="true" className="w-16 h-16 text-brand-accent mx-auto mb-4" />}
          <h1 aria-live="polite" className="font-display text-4xl md:text-5xl font-extrabold tracking-tighter mb-4">
            {titles[state]}
          </h1>
          <p className="text-brand-muted mb-8">
            {confirmed ? "Bekijk je afspraakgegevens in je account." : "Controleer je afspraakstatus opnieuw als je betaling nog wordt verwerkt."}
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            {valid && !confirmed && state !== "checking" && (
              <button type="button" className="border border-brand-text/20 px-6 py-3" onClick={() => void refetch()}>
                Controleer opnieuw
              </button>
            )}
            <Link
              to="/account"
              className="border border-brand-text/20 px-6 py-3 text-xs font-bold uppercase tracking-widest"
            >
              Bekijk je afspraken
            </Link>
          </div>
          <p className="mt-10 text-xs text-brand-muted">
            💡 Tip: zet RW CUTZZ op je beginscherm voor sneller boeken.
          </p>
          <InstallPromptBanner />
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
