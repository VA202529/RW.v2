import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  FileText,
  Mail,
  Receipt,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { GenericBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import {
  currentPlatformPeriod,
  emptyPlatformPeriod,
  mollieAdminPayments,
  platformInvoices,
  type MollieAdminPayment,
  type PlatformInvoice,
  type PlatformPeriodSummary,
} from "@/lib/mock-data";

export const Route = createFileRoute("/admin/facturen")({
  head: () => ({
    meta: [
      { title: "Facturen — RW CUTZZ Admin" },
      {
        name: "description",
        content:
          "Bekijk platformkosten, BTW en maandfacturen van je RW CUTZZ betalingen op één plek.",
      },
      { property: "og:title", content: "Facturen — RW CUTZZ Admin" },
      {
        property: "og:description",
        content: "Platformkosten en maandfacturen van RW CUTZZ in één overzicht.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FacturenPage,
});

/* ── formatting helpers (display only — geen berekeningen) ───────────────── */

const euro = new Intl.NumberFormat("nl-NL", {
  style: "currency",
  currency: "EUR",
});

const fmt = (cents: number) => euro.format(cents / 100);

const MONTHS = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

function monthLabel(iso: string) {
  const d = new Date(iso);
  const m = MONTHS[d.getMonth()];
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${d.getFullYear()}`;
}

function dayLabel(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

function timeLabel(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Statuslabels: alleen bestaande backendstatussen. `null` = nog geen record. */
function statusPresentation(status: string | null) {
  if (!status) return { label: "In opbouw", tone: "info" as const };
  if (status === "open") return { label: "Open", tone: "warning" as const };
  return { label: status, tone: "muted" as const };
}

function paymentTone(status: string) {
  if (status === "paid") return "success" as const;
  if (status === "refunded") return "info" as const;
  if (status === "failed" || status === "canceled" || status === "expired")
    return "danger" as const;
  return "muted" as const;
}

const PAYMENT_LABELS: Record<string, string> = {
  paid: "Betaald",
  refunded: "Terugbetaald",
  failed: "Mislukt",
  canceled: "Geannuleerd",
  expired: "Verlopen",
  open: "Open",
};

/* ── preview state switcher (alleen voor deze design-handoff) ────────────── */

type PreviewState = "data" | "empty" | "loading" | "error";

/* ── page ────────────────────────────────────────────────────────────────── */

function FacturenPage() {
  const [preview, setPreview] = useState<PreviewState>("data");
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [showAllTx, setShowAllTx] = useState(false);

  const loading = preview === "loading" || refreshing;
  const error = preview === "error";
  const period: PlatformPeriodSummary =
    preview === "empty" ? emptyPlatformPeriod : currentPlatformPeriod;

  const transactions = useMemo<MollieAdminPayment[]>(
    () => (preview === "empty" ? [] : mollieAdminPayments),
    [preview],
  );
  const history: PlatformInvoice[] = preview === "empty" ? [] : platformInvoices;
  const visibleTx = showAllTx ? transactions : transactions.slice(0, 6);

  const refresh = () => {
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 900);
  };

  const sendInvoice = () => {
    setSending(true);
    window.setTimeout(() => {
      setSending(false);
      toast.success("Maandfactuur verstuurd");
    }, 1100);
  };

  const refreshButton = (
    <Button
      variant="outline"
      size="sm"
      onClick={refresh}
      disabled={loading}
      className="gap-2"
    >
      <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
      Vernieuwen
    </Button>
  );

  return (
    <>
      <AppHeader
        title="Facturen"
        large
        subtitle="Platformkosten en maandfacturen"
        action={
          <button
            onClick={refresh}
            disabled={loading}
            aria-label="Vernieuwen"
            className="h-10 w-10 grid place-items-center rounded-full press hover:bg-accent"
          >
            <RefreshCw className={cn("h-5 w-5", refreshing && "animate-spin")} />
          </button>
        }
      />
      <PageHeader
        title="Facturen"
        description="Platformkosten en maandfacturen"
        actions={refreshButton}
      />

      <div className="w-full max-w-full overflow-x-hidden">
        <div className="p-4 lg:p-8 space-y-5 lg:space-y-6 max-w-[1400px] mx-auto pb-28 md:pb-10">
          <PreviewSwitcher value={preview} onChange={setPreview} />

          {error ? (
            <ErrorState onRetry={() => setPreview("data")} />
          ) : loading ? (
            <LoadingState />
          ) : (
            <>
              {/* 1 + 2 + 3 + 4 + 5 — huidige periode */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4 lg:gap-5 items-start">
                <div className="md:col-span-3">
                  <CurrentPeriodCard period={period} />
                </div>
                <div className="md:col-span-2">
                  <BreakdownCard
                    period={period}
                    onSend={sendInvoice}
                    sending={sending}
                  />
                </div>
              </div>

              {/* 6 — historie */}
              <HistorySection invoices={history} />

              {/* 7 — transactiedetails */}
              <TransactionsSection
                transactions={visibleTx}
                total={transactions.length}
                expanded={showAllTx}
                onToggle={() => setShowAllTx((v) => !v)}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ── preview switcher ────────────────────────────────────────────────────── */

function PreviewSwitcher({
  value,
  onChange,
}: {
  value: PreviewState;
  onChange: (v: PreviewState) => void;
}) {
  const opts: { v: PreviewState; label: string }[] = [
    { v: "data", label: "Data" },
    { v: "empty", label: "Leeg" },
    { v: "loading", label: "Laden" },
    { v: "error", label: "Fout" },
  ];
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0">
        Preview
      </span>
      <div className="flex gap-1 overflow-x-auto no-scrollbar min-w-0">
        {opts.map((o) => (
          <button
            key={o.v}
            onClick={() => onChange(o.v)}
            className={cn(
              "shrink-0 rounded-full border px-3 h-7 text-[11px] font-medium press",
              value === o.v
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-card text-muted-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── current period ──────────────────────────────────────────────────────── */

function CurrentPeriodCard({ period }: { period: PlatformSummaryProp }) {
  const status = statusPresentation(period.invoice_status);
  const empty = period.transaction_count === 0;

  return (
    <section className="rounded-2xl border border-border bg-card overflow-hidden">
      <div className="p-5 lg:p-6 border-b border-border">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Huidige factuurperiode
            </div>
            <h2 className="text-xl lg:text-2xl font-black tracking-tight mt-1 truncate">
              {monthLabel(period.period_start)}
            </h2>
          </div>
          <span className="shrink-0">
            <GenericBadge tone={status.tone}>{status.label}</GenericBadge>
          </span>
        </div>

        <div className="mt-5">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Totaal incl. BTW
          </div>
          <div className="text-[34px] sm:text-[40px] leading-none font-black tracking-tight tabular-nums mt-1.5 break-words">
            {fmt(period.total_cents)}
          </div>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
            {empty
              ? "Er zijn deze maand nog geen betaalde transacties waarop platformkosten zijn geregistreerd."
              : `${period.transaction_count} betaalde transacties · ${fmt(
                  period.paid_amount_cents,
                )} aan aanbetalingen ontvangen`}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-3 divide-x divide-border">
        <Metric label="Application fees" value={fmt(period.fee_ex_vat_cents)} hint="excl. BTW" />
        <Metric label="BTW 21%" value={fmt(period.vat_cents)} hint="over fees" />
        <Metric
          label="Transacties"
          value={String(period.transaction_count)}
          hint="betaald · live"
          className="col-span-2 sm:col-span-1 border-t sm:border-t-0 border-border"
        />
      </dl>
    </section>
  );
}

type PlatformSummaryProp = PlatformPeriodSummary;

function Metric({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("p-4 lg:p-5 min-w-0", className)}>
      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground truncate">
        {label}
      </dt>
      <dd className="text-lg lg:text-xl font-bold tracking-tight tabular-nums mt-1 break-words">
        {value}
      </dd>
      {hint && <div className="text-[11px] text-muted-foreground mt-0.5">{hint}</div>}
    </div>
  );
}

/* ── breakdown + acties ──────────────────────────────────────────────────── */

function BreakdownCard({
  period,
  onSend,
  sending,
}: {
  period: PlatformSummaryProp;
  onSend: () => void;
  sending: boolean;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 lg:p-6 space-y-5">
      <div>
        <h3 className="text-sm font-semibold">Opbouw factuurbedrag</h3>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Bedragen worden door het platform berekend
        </p>
      </div>

      <dl className="space-y-2.5 text-sm">
        <Row label="Application fees (excl. BTW)" value={fmt(period.fee_ex_vat_cents)} />
        <Row label="BTW 21%" value={fmt(period.vat_cents)} />
        <div className="pt-2.5 border-t border-border">
          <Row label="Totaal incl. BTW" value={fmt(period.total_cents)} strong />
        </div>
      </dl>

      <div className="rounded-xl border border-border bg-background/60 p-4 space-y-1.5">
        <div className="flex items-center gap-2 text-sm font-medium">
          <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
          Factuurdocument
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Er wordt nog geen PDF gegenereerd voor deze periode.
        </p>
        <Button variant="outline" size="sm" disabled className="w-full mt-1">
          PDF nog niet beschikbaar
        </Button>
      </div>

      <Button onClick={onSend} disabled={sending} className="w-full gap-2">
        {sending ? (
          <>
            <RefreshCw className="h-4 w-4 animate-spin" />
            Bezig met versturen…
          </>
        ) : (
          <>
            <Mail className="h-4 w-4" />
            Maandfactuur mailen
          </>
        )}
      </Button>
    </section>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 min-w-0">
      <dt
        className={cn(
          "min-w-0 truncate",
          strong ? "font-semibold" : "text-muted-foreground",
        )}
      >
        {label}
      </dt>
      <dd
        className={cn(
          "shrink-0 tabular-nums",
          strong ? "text-base font-black" : "font-medium",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/* ── historie ────────────────────────────────────────────────────────────── */

function HistorySection({ invoices }: { invoices: PlatformInvoice[] }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">Factuurhistorie</h3>
        <span className="text-[11px] text-muted-foreground shrink-0">
          {invoices.length} periodes
        </span>
      </div>

      {invoices.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
          <Receipt className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
          <div className="text-sm font-medium">Nog geen eerdere facturen</div>
          <p className="text-xs text-muted-foreground mt-1">
            Zodra een maand is afgesloten verschijnt deze hier.
          </p>
        </div>
      ) : (
        <>
          {/* mobile + tablet cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-3">
            {invoices.map((inv) => {
              const st = statusPresentation(inv.status);
              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border border-border bg-card p-4 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {monthLabel(inv.period_start)}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {inv.transaction_count} transacties
                      </div>
                    </div>
                    <span className="shrink-0">
                      <GenericBadge tone={st.tone}>{st.label}</GenericBadge>
                    </span>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3 min-w-0">
                    <div className="text-[11px] text-muted-foreground min-w-0 truncate">
                      Fees {fmt(inv.fee_ex_vat_cents)} · BTW {fmt(inv.vat_cents)}
                    </div>
                    <div className="text-base font-black tabular-nums shrink-0">
                      {fmt(inv.total_cents)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* desktop table */}
          <div className="hidden lg:block rounded-2xl border border-border bg-card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="text-left font-medium px-5 py-3">Periode</th>
                  <th className="text-right font-medium px-4 py-3">Fees excl. BTW</th>
                  <th className="text-right font-medium px-4 py-3">BTW 21%</th>
                  <th className="text-right font-medium px-4 py-3">Totaal</th>
                  <th className="text-right font-medium px-4 py-3">Transacties</th>
                  <th className="text-right font-medium px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => {
                  const st = statusPresentation(inv.status);
                  return (
                    <tr key={inv.id} className="border-b border-border last:border-0">
                      <td className="px-5 py-3.5 font-medium">
                        {monthLabel(inv.period_start)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                        {fmt(inv.fee_ex_vat_cents)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                        {fmt(inv.vat_cents)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold">
                        {fmt(inv.total_cents)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                        {inv.transaction_count}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <GenericBadge tone={st.tone}>{st.label}</GenericBadge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/* ── transacties ─────────────────────────────────────────────────────────── */

function TransactionsSection({
  transactions,
  total,
  expanded,
  onToggle,
}: {
  transactions: MollieAdminPayment[];
  total: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">Transacties deze maand</h3>
        <span className="text-[11px] text-muted-foreground shrink-0">{total} totaal</span>
      </div>

      {total === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
          <TrendingUp className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
          <div className="text-sm font-medium">Nog geen application fees deze maand</div>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            Er zijn deze maand nog geen betaalde transacties waarop platformkosten zijn
            geregistreerd.
          </p>
        </div>
      ) : (
        <>
          {/* mobile / tablet cards */}
          <div className="space-y-2.5 lg:hidden">
            {transactions.map((t) => (
              <TxCard key={t.id} tx={t} />
            ))}
          </div>

          {/* desktop table */}
          <div className="hidden lg:block rounded-2xl border border-border bg-card overflow-hidden">
            <table className="w-full text-sm table-fixed">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="text-left font-medium px-5 py-3 w-[92px]">Datum</th>
                  <th className="text-left font-medium px-4 py-3">Klant</th>
                  <th className="text-left font-medium px-4 py-3 w-[190px]">Betaling</th>
                  <th className="text-right font-medium px-4 py-3 w-[110px]">Bedrag</th>
                  <th className="text-right font-medium px-4 py-3 w-[110px]">Fee</th>
                  <th className="text-right font-medium px-5 py-3 w-[140px]">Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5 text-muted-foreground whitespace-nowrap">
                      {dayLabel(t.paid_at ?? t.created_at)}
                    </td>
                    <td className="px-4 py-3.5 min-w-0">
                      <div className="font-medium truncate">{t.customer_name ?? "Onbekend"}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {t.service_name ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 min-w-0">
                      <div className="text-[11px] font-mono text-muted-foreground truncate">
                        {t.mollie_payment_id ?? "—"}
                      </div>
                      {t.payment_mode !== "live" && (
                        <div className="text-[10px] uppercase tracking-wider text-warning mt-0.5">
                          {t.payment_mode}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {fmt(t.amount_cents)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-medium">
                      {fmt(t.platform_fee_cents)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <GenericBadge tone={paymentTone(t.status)}>
                        {PAYMENT_LABELS[t.status] ?? t.status}
                      </GenericBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {total > 6 && (
            <button
              onClick={onToggle}
              className="w-full h-11 rounded-xl border border-border bg-card text-xs font-medium text-muted-foreground press flex items-center justify-center gap-1.5"
            >
              {expanded ? "Toon minder" : `Toon alle ${total} transacties`}
              <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
            </button>
          )}
        </>
      )}
    </section>
  );
}

function TxCard({ tx }: { tx: MollieAdminPayment }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full text-left p-4 press flex items-start gap-3 min-w-0"
      >
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="text-sm font-semibold truncate min-w-0 flex-1">
              {tx.customer_name ?? "Onbekend"}
            </div>
            <span className="shrink-0">
              <GenericBadge tone={paymentTone(tx.status)}>
                {PAYMENT_LABELS[tx.status] ?? tx.status}
              </GenericBadge>
            </span>
          </div>
          <div className="text-xs text-muted-foreground truncate">
            {dayLabel(tx.paid_at ?? tx.created_at)} · {tx.service_name ?? "—"}
          </div>
          <div className="flex items-baseline justify-between gap-3 pt-1 min-w-0">
            <span className="text-[11px] text-muted-foreground truncate">
              Bedrag {fmt(tx.amount_cents)}
            </span>
            <span className="text-sm font-bold tabular-nums shrink-0">
              {fmt(tx.platform_fee_cents)}
            </span>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground shrink-0 mt-0.5 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <dl className="px-4 pb-4 pt-0 space-y-2 text-[11px] border-t border-border mt-0">
          <Detail label="Betaling" value={tx.mollie_payment_id ?? "—"} mono />
          <Detail label="Modus" value={tx.payment_mode ?? "—"} />
          <Detail
            label="Betaald op"
            value={
              tx.paid_at ? `${dayLabel(tx.paid_at)} · ${timeLabel(tx.paid_at)}` : "Niet betaald"
            }
          />
          <Detail label="E-mail" value={tx.customer_email ?? "—"} wrap />
        </dl>
      )}
    </div>
  );
}

function Detail({
  label,
  value,
  mono,
  wrap,
}: {
  label: string;
  value: string;
  mono?: boolean;
  wrap?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 pt-2 min-w-0">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd
        className={cn(
          "text-right min-w-0",
          mono && "font-mono",
          wrap ? "break-all" : "truncate",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/* ── loading / error ─────────────────────────────────────────────────────── */

function LoadingState() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 lg:gap-5">
        <div className="md:col-span-3 rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="h-3 w-32 rounded skeleton" />
          <div className="h-7 w-40 rounded skeleton" />
          <div className="h-10 w-48 rounded skeleton" />
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="h-12 rounded skeleton" />
            <div className="h-12 rounded skeleton" />
            <div className="h-12 rounded skeleton" />
          </div>
        </div>
        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="h-4 w-36 rounded skeleton" />
          <div className="h-4 w-full rounded skeleton" />
          <div className="h-4 w-full rounded skeleton" />
          <div className="h-20 w-full rounded skeleton" />
          <div className="h-10 w-full rounded skeleton" />
        </div>
      </div>
      <div className="space-y-3">
        <div className="h-4 w-32 rounded skeleton" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[76px] rounded-2xl border border-border bg-card skeleton" />
        ))}
      </div>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-8 lg:p-12 text-center">
      <div className="h-12 w-12 rounded-full bg-destructive/15 text-destructive grid place-items-center mx-auto">
        <AlertCircle className="h-5 w-5" />
      </div>
      <div className="text-sm font-semibold mt-3">
        Factuurgegevens konden niet worden geladen
      </div>
      <p className="text-xs text-muted-foreground mt-1.5 max-w-sm mx-auto leading-relaxed">
        Probeer het opnieuw. Blijft dit gebeuren, controleer dan later nog een keer.
      </p>
      <Button variant="outline" size="sm" className="mt-4 gap-2" onClick={onRetry}>
        <RefreshCw className="h-4 w-4" />
        Opnieuw proberen
      </Button>
    </div>
  );
}
