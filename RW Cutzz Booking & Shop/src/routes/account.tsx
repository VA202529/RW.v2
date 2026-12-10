import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { EmptyState } from "@/components/EmptyState";
import { StarRating } from "@/components/StarRating";
import {
  getAccountData,
  getBookingSummary,
  cancelBooking,
  cancelOrder,
  updateNotificationPrefs,
  updateCustomerPhone,
  deleteAccount,
  dutchError,
} from "@/lib/api/client";
import { euros, dutchDate, dutchDateShort } from "@/lib/format";
import { useMockAuth } from "@/lib/auth";
import { bookingReceipt } from "@/lib/booking-receipt";
import { downloadFile } from "@/lib/download";
import { routeHead } from "@/seo/metadata";

export const Route = createFileRoute("/account")({
  head: () =>
    routeHead({
      title: "Account | RW CUTZZ",
      description: "Je RW CUTZZ account.",
      path: "/account",
      robots: "noindex, follow",
    }),
  component: Account,
});

function ReceiptButton({ bookingId }: { bookingId: string }) {
  const [loading, setLoading] = useState(false);
  return (
    <button type="button" disabled={loading} className="min-h-11 rounded border border-brand-text/20 px-3 text-xs" onClick={async () => {
      setLoading(true);
      try {
        const booking = await getBookingSummary({ booking_id: bookingId });
        if (booking.booking_id !== bookingId || !booking.receipt) {
          toast.info("Voor deze afspraak is geen betaalbewijs beschikbaar.");
          return;
        }
        downloadFile("rw-cutzz-betaalbewijs.txt", bookingReceipt(booking), "text/plain;charset=utf-8");
      } catch {
        toast.error("Het betaalbewijs kon niet worden opgehaald.");
      } finally {
        setLoading(false);
      }
    }}>{loading ? "Betaalbewijs ophalen…" : "Betaalbewijs"}</button>
  );
}

function Account() {
  const { signedIn, signIn, signOut, sendMagicLink, hasBackend } = useMockAuth();

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col overflow-x-hidden">
      <SiteHeader />
      <section className="flex-1 pt-28 sm:pt-32 pb-16 sm:pb-20 px-5 sm:px-6 md:px-8 max-w-5xl mx-auto w-full min-w-0">
        {!signedIn ? (
          <SignInBlock onDemo={signIn} onMagicLink={sendMagicLink} hasBackend={hasBackend} />
        ) : (
          <Dashboard onSignOut={signOut} />
        )}
      </section>
      <SiteFooter />
    </div>
  );
}

function SignInBlock({
  onDemo,
  onMagicLink,
  hasBackend,
}: {
  onDemo: () => void;
  onMagicLink: (email: string) => Promise<void>;
  hasBackend: boolean;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <div className="max-w-md mx-auto text-center bg-brand-surface border border-brand-text/10 rounded-lg p-5 sm:p-7 shadow-[0_18px_60px_rgba(0,0,0,0.25)]">
      <p className="text-xs uppercase tracking-widest text-brand-muted mb-3">Mijn RW CUTZZ</p>
      <h1 className="font-display text-[clamp(2rem,11vw,3rem)] font-extrabold leading-[0.95] mb-4">
        Inloggen
      </h1>
      <p className="text-sm sm:text-base text-brand-muted mb-8">
        We sturen je een magische link — geen wachtwoord nodig.
      </p>

      {sent ? (
        <p className="text-sm bg-brand-bg p-5 sm:p-6 rounded-lg border border-brand-text/10 break-words">
          Check je mail — we hebben een link gestuurd naar <strong>{email}</strong>.
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
              toast.error("Vul een geldig e-mailadres in.");
              return;
            }
            onMagicLink(email)
              .then(() => setSent(true))
              .catch(() => toast.error("Inloglink sturen lukte niet."));
          }}
          className="grid gap-3"
        >
          <input
            type="email"
            required
            placeholder="jij@voorbeeld.nl"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-w-0 bg-brand-bg border border-brand-text/15 px-4 py-3.5 rounded text-sm focus:outline-none focus:border-brand-accent"
          />
          <button
            type="submit"
            className="w-full min-h-12 bg-brand-accent text-white px-6 py-3 text-xs font-bold uppercase tracking-widest hover:glow-accent transition rounded"
          >
            Stuur inloglink
          </button>
        </form>
      )}

      {!hasBackend && (
        <>
          <div className="my-6 text-xs text-brand-muted">— of —</div>
          <button
            onClick={onDemo}
            className="text-xs underline text-brand-muted hover:text-brand-accent"
          >
            Bekijk demo dashboard (mock)
          </button>
        </>
      )}
    </div>
  );
}

function Dashboard({ onSignOut }: { onSignOut: () => void }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["account"], queryFn: getAccountData });

  if (isLoading) {
    return (
      <div className="h-96 bg-brand-surface animate-pulse rounded flex items-center justify-center text-sm text-brand-muted">
        Accountgegevens laden...
      </div>
    );
  }

  if (!data?.customer) {
    return <EmptyState title="We konden je accountgegevens niet laden." />;
  }

  const {
    customer,
    upcoming_bookings = [],
    past_bookings = [],
    credit_cents = 0,
    orders = [],
    reviews = [],
    notification_prefs = {
      whatsapp_opt_in: false,
      marketing_email_opt_in: false,
    },
  } = data;

  const visiblePastBookings = past_bookings.filter((booking) =>
    ["confirmed", "cancelled", "no_show"].includes(booking.status),
  );
  const upcomingCount = upcoming_bookings?.length ?? 0;
  const pastCount = visiblePastBookings?.length ?? 0;
  const orderCount = orders?.length ?? 0;
  const reviewCount = reviews?.length ?? 0;
  const visitCount = visiblePastBookings.filter((booking) => booking.status === "confirmed").length;

  return (
    <div className="grid gap-8 sm:gap-10 min-w-0">
      <header className="bg-brand-surface border border-brand-text/10 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:justify-between sm:items-start gap-5 min-w-0">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-brand-muted">Welkom terug</p>
          <h1 className="font-display text-[clamp(2rem,10vw,3.5rem)] font-extrabold leading-[0.95] break-words">
            {customer.full_name}
          </h1>
          <p className="text-sm text-brand-muted mt-1">Je bent {visitCount} keer geweest</p>
        </div>
        <button
          onClick={onSignOut}
          className="w-full sm:w-auto min-h-11 text-xs font-bold uppercase tracking-widest border border-brand-text/20 px-4 py-2 rounded hover:border-brand-accent hover:text-brand-accent transition"
        >
          Uitloggen
        </button>
      </header>

      {/* Upcoming */}
      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Aankomende afspraken</h2>
        {upcomingCount === 0 ? (
          <EmptyState title="Geen aankomende afspraken." />
        ) : (
          <div className="grid gap-3">
            {upcoming_bookings.map((b) => (
              <div
                key={b.id}
                className="bg-brand-surface border border-brand-text/10 rounded-lg p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0"
              >
                <div className="min-w-0">
                  <p className="font-display text-xl break-words">{b.service_name}</p>
                  <p className="text-sm text-brand-muted">{dutchDate(b.starts_at)}</p>
                  <p className="text-xs text-brand-muted mt-1">
                    Nog te betalen in de zaak: {euros(b.remaining_cents)}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex gap-2">
                  <ReceiptButton bookingId={b.id} />
                  <button
                    onClick={() => (window.location.href = `/annuleer?booking=${encodeURIComponent(b.id)}`)}
                    className="min-h-11 rounded border border-brand-text/20 px-3 py-2 text-[10px] font-bold uppercase tracking-widest hover:border-brand-accent hover:text-brand-accent transition"
                  >
                    Verzetten
                  </button>
                  <button
                    onClick={async () => {
                      const choice = confirm(
                        "Bewaren als tegoed? (OK = tegoed, Annuleren = terugbetaling aanvragen)",
                      );
                      try {
                        await cancelBooking({
                          booking_id: b.id,
                          action: choice ? "credit" : "refund",
                        });
                        toast.success(choice ? "Bewaard als tegoed" : "Afspraak geannuleerd");
                        qc.invalidateQueries({ queryKey: ["account"] });
                      } catch (e) {
                        toast.error(dutchError(e));
                      }
                    }}
                    className="min-h-11 rounded border border-brand-text/20 px-3 py-2 text-[10px] font-bold uppercase tracking-widest hover:border-red-500 hover:text-red-500 transition"
                  >
                    Annuleren
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Credit */}
      {credit_cents > 0 && (
        <section className="bg-brand-accent text-white p-5 sm:p-6 rounded-lg">
          <p className="text-xs uppercase tracking-widest opacity-80">Tegoed</p>
          <p className="text-2xl font-bold font-display">{euros(credit_cents)}</p>
          <p className="text-xs opacity-80 mt-1">
            Dit wordt automatisch verrekend bij je volgende boeking of bestelling.
          </p>
        </section>
      )}

      {/* History */}
      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Bezoekhistorie</h2>
        {pastCount === 0 ? (
          <EmptyState title="Nog geen bezoeken." />
        ) : (
          <ul className="divide-y divide-brand-text/10 border border-brand-text/10 rounded-lg bg-brand-surface overflow-hidden">
            {visiblePastBookings.map((b) => (
              <li
                key={b.id}
                className="p-4 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium break-words">{b.service_name}</p>
                  <p className="text-xs text-brand-muted">{dutchDateShort(b.starts_at)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-widest text-brand-muted">
                    {bookingStatusLabel(b.status)}
                  </span>
                  <ReceiptButton bookingId={b.id} />
                  {b.status === "confirmed" && !b.has_review && (
                    <button
                      onClick={() => (window.location.href = `/review/${b.id}?token=demo`)}
                      className="text-[10px] font-bold uppercase tracking-widest text-brand-accent"
                    >
                      Review
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Orders */}
      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Bestellingen</h2>
        {orderCount === 0 ? (
          <EmptyState title="Nog geen bestellingen." />
        ) : (
          <div className="grid gap-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className="bg-brand-surface border border-brand-text/10 rounded-lg p-4 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-sm break-words">{o.items_summary}</p>
                  <p className="text-xs text-brand-muted">
                    {dutchDateShort(o.created_at)} · {euros(o.total_cents)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-widest">
                    {o.status === "paid" && "Betaald"}
                    {o.status === "ready_for_pickup" && "Klaar voor afhalen 📦"}
                    {o.status === "picked_up" && "Opgehaald ✓"}
                    {o.status === "cancelled" && "Geannuleerd"}
                  </span>
                  {o.cancellable && (
                    <button
                      onClick={async () => {
                        if (!confirm("Bestelling annuleren?")) return;
                        try {
                          await cancelOrder({ order_id: o.id });
                          toast.success("Bestelling geannuleerd");
                          qc.invalidateQueries({ queryKey: ["account"] });
                        } catch (e) {
                          toast.error(dutchError(e));
                        }
                      }}
                      className="text-[10px] font-bold uppercase tracking-widest text-red-600"
                    >
                      Annuleer
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reviews */}
      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Mijn reviews</h2>
        {reviewCount === 0 ? (
          <EmptyState title="Nog geen reviews geschreven." />
        ) : (
          <div className="grid gap-3">
            {reviews.map((r, i) => (
              <div
                key={i}
                className="bg-brand-surface border border-brand-text/10 rounded-lg p-4 min-w-0"
              >
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{r.service_name}</p>
                    <StarRating value={r.rating} readOnly size={14} />
                  </div>
                  <span className="text-[10px] uppercase tracking-widest text-brand-muted">
                    {r.is_visible ? "Gepubliceerd ✓" : "In behandeling"}
                  </span>
                </div>
                <p className="text-sm text-brand-muted mt-2 break-words">{r.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Prefs */}
      <NotificationPrefs
        initial={notification_prefs}
        phone={customer.phone_e164}
        onUpdated={() => qc.invalidateQueries({ queryKey: ["account"] })}
      />

      <section className="bg-brand-surface border border-red-500/20 rounded-lg p-4 sm:p-5">
        <button
          onClick={async () => {
            if (
              !confirm(
                "Weet je het zeker? Je boekingshistorie wordt geanonimiseerd. Dit kan niet ongedaan worden gemaakt.",
              )
            )
              return;
            try {
              await deleteAccount();
              toast.success("Account verwijderd");
              onSignOut();
              window.location.href = "/";
            } catch (e) {
              toast.error(dutchError(e));
            }
          }}
          className="w-full sm:w-auto min-h-11 text-xs text-red-500 font-bold uppercase tracking-widest underline underline-offset-4"
        >
          Verwijder mijn gegevens
        </button>
      </section>
    </div>
  );
}

function bookingStatusLabel(status: string) {
  const labels: Record<string, string> = {
    confirmed: "Voltooid",
    completed: "Voltooid",
    cancelled: "Geannuleerd",
    superseded: "Verlopen",
    no_show: "Niet verschenen",
  };
  return labels[status] ?? status;
}

function NotificationPrefs({
  initial,
  phone,
  onUpdated,
}: {
  initial: { whatsapp_opt_in: boolean; marketing_email_opt_in: boolean };
  phone?: string;
  onUpdated: () => void;
}) {
  const [mk, setMk] = useState(initial.marketing_email_opt_in);
  const [newPhone, setNewPhone] = useState("");

  async function save(next: { marketing_email_opt_in: boolean }) {
    try {
      await updateNotificationPrefs(next);
      toast.success("Voorkeuren opgeslagen");
    } catch (e) {
      toast.error(dutchError(e));
    }
  }

  return (
    <section>
      <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Notificatievoorkeuren</h2>
      <div className="bg-brand-surface border border-brand-text/10 rounded-lg p-4 sm:p-5 grid gap-4 min-w-0">
        {!phone && (
          <div className="grid gap-2">
            <label className="text-xs uppercase tracking-widest text-brand-muted">
              Telefoonnummer
            </label>
            <div className="grid gap-2 sm:flex">
              <input
                type="tel"
                placeholder="+31612345678"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full min-w-0 flex-1 bg-brand-bg border border-brand-text/15 px-3 py-3 rounded text-sm"
              />
              <button
                onClick={async () => {
                  try {
                    await updateCustomerPhone({ phone_e164: newPhone });
                    toast.success("Telefoon opgeslagen");
                    onUpdated();
                  } catch (e) {
                    toast.error(dutchError(e));
                  }
                }}
                className="w-full sm:w-auto min-h-11 bg-brand-accent text-white px-4 py-2 text-xs font-bold uppercase tracking-widest rounded"
              >
                Opslaan
              </button>
            </div>
          </div>
        )}
        <label className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 rounded border border-brand-text/10 bg-brand-bg/40 p-3">
          <span className="text-sm">Nieuwsbrief en aanbiedingen</span>
          <input
            type="checkbox"
            checked={mk}
            onChange={(e) => {
              setMk(e.target.checked);
              save({ marketing_email_opt_in: e.target.checked });
            }}
          />
        </label>
      </div>
    </section>
  );
}
