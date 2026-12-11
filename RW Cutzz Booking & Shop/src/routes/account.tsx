import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { SupportAssistant } from "@/components/SupportAssistant";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { EmptyState } from "@/components/EmptyState";
import { StarRating } from "@/components/StarRating";
import {
  getAccountData,
  getBookingSummary,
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
import { businessConfig, formatActiveAddress } from "@/config/business";
import type { AccountBooking } from "@/lib/api/types";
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
  const { accountId, signIn, signOut, sendMagicLink, hasBackend } = useMockAuth();

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col overflow-x-hidden">
      <SiteHeader />
      <section className="flex-1 pt-28 sm:pt-32 pb-16 sm:pb-20 px-5 sm:px-6 md:px-8 max-w-5xl mx-auto w-full min-w-0">
        {!accountId ? (
          <SignInBlock onDemo={signIn} onMagicLink={sendMagicLink} hasBackend={hasBackend} />
        ) : (
          <Dashboard key={accountId} accountId={accountId} onSignOut={signOut} />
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

function Dashboard({ accountId, onSignOut }: { accountId: string; onSignOut: () => void }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["account", accountId], queryFn: getAccountData });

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
    ["confirmed", "completed", "no_show", "refunded_conflict"].includes(booking.status),
  );
  const cancelledBookings = past_bookings.filter((booking) => booking.status === "cancelled");
  const payments = [...upcoming_bookings, ...past_bookings]
    .filter((booking) => booking.payment_status !== null)
    .sort((left, right) => (right.paid_at ?? "").localeCompare(left.paid_at ?? ""));
  const upcomingCount = upcoming_bookings?.length ?? 0;
  const pastCount = visiblePastBookings?.length ?? 0;
  const orderCount = orders?.length ?? 0;
  const reviewCount = reviews?.length ?? 0;
  const visitCount = customer.visit_count;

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

      {accountId !== "demo" && <SupportAssistant authenticated />}

      {/* Upcoming */}
      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Aankomende afspraken</h2>
        {upcomingCount === 0 ? (
          <EmptyState title="Geen aankomende afspraken." />
        ) : (
          <div className="grid gap-3">
            {upcoming_bookings.map((b, index) => (
              <div
                key={b.id}
                className="bg-brand-surface border border-brand-text/10 rounded-lg p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0"
              >
                <div className="min-w-0">
                  {index === 0 && <p className="text-xs font-semibold">Eerstvolgende afspraak</p>}
                  <BookingDetails booking={b} showCurrentLocation />
                </div>
                <div className="flex flex-wrap gap-2">
                  {b.payment_status === "paid" && <ReceiptButton bookingId={b.id} />}
                  <a href={`/annuleer?booking=${encodeURIComponent(b.id)}`}
                     className="flex min-h-11 items-center rounded border border-brand-text/20 px-3 text-xs">
                    Afspraak beheren
                  </a>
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
                  <BookingDetails booking={b} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-widest text-brand-muted">
                    {bookingStatusLabel(b.status)}
                  </span>
                  {b.payment_status === "paid" && <ReceiptButton bookingId={b.id} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {cancelledBookings.length > 0 && (
        <section>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Geannuleerde afspraken</h2>
          <ul className="divide-y divide-brand-text/10 border border-brand-text/10 rounded-lg bg-brand-surface">
            {cancelledBookings.map((booking) => (
              <li key={booking.id} className="p-4 min-w-0">
                <BookingDetails booking={booking} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Betaalgeschiedenis</h2>
        {payments.length === 0 ? <EmptyState title="Geen betalingen bij je afspraken." /> : (
          <ul className="divide-y divide-brand-text/10 border border-brand-text/10 rounded-lg bg-brand-surface">
            {payments.map((booking) => (
              <li key={booking.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{booking.service_name}</p>
                  <p className="text-sm">{paymentStatusLabel(booking.payment_status)}
                    {booking.payment_status === "paid" && booking.payment_amount_cents != null &&
                      ` · ${euros(booking.payment_amount_cents)}`}
                    {booking.paid_at && ` · ${dutchDateShort(booking.paid_at)}`}
                  </p>
                </div>
                {booking.payment_status === "paid" && <ReceiptButton bookingId={booking.id} />}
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
                          qc.invalidateQueries({ queryKey: ["account", accountId] });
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
        onUpdated={() => qc.invalidateQueries({ queryKey: ["account", accountId] })}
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

function BookingDetails({ booking, showCurrentLocation = false }: { booking: AccountBooking; showCurrentLocation?: boolean }) {
  const localTime = new Intl.DateTimeFormat("nl-NL", { timeStyle: "short", timeZone: "Europe/Amsterdam" });
  const ends = Date.parse(booking.ends_at);
  const duration = Math.round((ends - Date.parse(booking.starts_at)) / 60000);
  const paid = booking.payment_status === "paid";
  return (
    <>
      <p className="font-display text-xl break-words">{booking.service_name}</p>
      <p className="text-sm">{dutchDate(booking.starts_at)}
        {duration > 0 && ` – ${localTime.format(ends)} (${duration} min)`}</p>
      {showCurrentLocation && (
        <a className="text-sm underline" href={businessConfig.activeLocation.mapsUrl}>
          Huidige salonlocatie · {formatActiveAddress()}
        </a>
      )}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt>Afspraakstatus</dt><dd>{bookingStatusLabel(booking.status)}</dd>
        <dt>Betaalstatus</dt><dd>{paymentStatusLabel(booking.payment_status)}</dd>
        <dt>Totaalprijs</dt><dd>{booking.total_cents == null ? "Niet vastgelegd" : euros(booking.total_cents)}</dd>
        <dt>Aanbetaling</dt><dd>{euros(booking.deposit_cents)}</dd>
        {paid && booking.payment_amount_cents != null && <><dt>Ontvangen</dt><dd>{euros(booking.payment_amount_cents)}</dd></>}
        {booking.remaining_cents != null && <><dt>Resterend</dt><dd>{euros(booking.remaining_cents)}</dd></>}
      </dl>
    </>
  );
}

function paymentStatusLabel(status: string | null) {
  const labels: Record<string, string> = {
    paid: "Betaald", pending: "In afwachting", failed: "Mislukt", refunded: "Terugbetaald",
    partially_refunded: "Deels terugbetaald", refund_pending: "Terugbetaling in afwachting",
  };
  return status ? labels[status] ?? "Onbekende betaalstatus" : "Geen betaling geregistreerd";
}

function bookingStatusLabel(status: string) {
  const labels: Record<string, string> = {
    confirmed: "Bevestigd",
    refunded_conflict: "Betaling in beoordeling",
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
