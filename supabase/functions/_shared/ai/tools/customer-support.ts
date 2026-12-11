import type { serviceClient } from "../../supabase.ts";

export const CUSTOMER_INTENTS = ["appointments", "payments", "documents", "location", "manage", "contact"] as const;
type CustomerIntent = typeof CUSTOMER_INTENTS[number];

type Booking = {
  id: string;
  service_name: string;
  starts_at: string;
  status: string;
  payment_status?: string;
  deposit_cents: number;
  payment_amount_cents?: number | null;
  remaining_cents?: number | null;
};

const date = new Intl.DateTimeFormat("nl-NL", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Amsterdam" });
const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });

export function fallbackCustomerIntent(message: string): CustomerIntent {
  if (/bewijs|document|factuur/.test(message)) return "documents";
  if (/annul|verzet|wijzig|beheer|beher/.test(message)) return "manage";
  if (/betaal|betal/.test(message)) return "payments";
  if (/adres|locatie|route/.test(message)) return "location";
  if (/afspraak|wanneer|historie|hoe laat|moet ik komen/.test(message)) return "appointments";
  return "contact";
}

export async function customerSupport(db: ReturnType<typeof serviceClient>, actor: string, intent: CustomerIntent) {
  function reply(answer: string, label = "Mijn account", href = "/account") {
    return { answer, links: [{ label, href }] };
  }
  if (intent === "contact") return reply("Stel je vraag rechtstreeks aan RW CUTZZ.", "Contact", "/contact");
  if (intent === "location") return reply("Je vindt het actuele adres en de route op de contactpagina.", "Adres en route", "/contact");
  if (intent === "documents") return reply("Je kunt het betaalbewijs bij een geverifieerde betaling downloaden vanuit je account. Heb je een factuur nodig? Neem dan contact op met RW CUTZZ.");

  const { data, error } = await db.rpc("wp2_get_account", { p_auth_user_id: actor });
  if (error || (data?.status !== 200 && data?.status !== 404)) throw Error("ACCOUNT_UNAVAILABLE");
  if (data.status === 404) return reply("Er is geen gekoppeld klantaccount gevonden. Voor een gastboeking kun je de beheerlink in je bevestiging gebruiken.");

  const upcoming: Booking[] = data.upcoming ?? [];
  const past: Booking[] = data.past ?? [];
  const next = upcoming[0];
  if (intent === "manage") {
    const id = next?.id;
    return id && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)
      ? reply("Open je eerstvolgende afspraak om de beschikbare beheeropties te bekijken.", "Afspraak beheren", `/annuleer?booking=${encodeURIComponent(id)}`)
      : reply("Er is geen aankomende afspraak om te beheren.");
  }

  if (intent === "payments") {
    const labels: Record<string, string> = {
      paid: "betaald", pending: "in behandeling", failed: "mislukt",
      refunded: "terugbetaald", partially_refunded: "deels terugbetaald", refund_pending: "in beoordeling",
    };
    const recent = [...upcoming, ...past].filter((b) => b.payment_status).slice(0, 5);
    return reply(recent.length ? recent.map((b) => {
      const paid = b.payment_status === "paid" && b.payment_amount_cents != null;
      const remaining = b.remaining_cents != null ? `; resterend ${money.format(b.remaining_cents / 100)}` : "";
      return `${b.service_name} op ${date.format(new Date(b.starts_at))}: ${labels[b.payment_status ?? ""] ?? "onbekend"}` +
        (paid ? `, ontvangen ${money.format(b.payment_amount_cents! / 100)}` : "") +
        `; aanbetaling ${money.format(b.deposit_cents / 100)}${remaining}.`;
    }).join("\n") : "Er zijn geen geregistreerde betalingen bij je afspraken gevonden.");
  }

  return reply(upcoming.length ? upcoming.slice(0, 5).map((b) =>
    `${b.service_name}: ${date.format(new Date(b.starts_at))}.`).join("\n")
    : "Er zijn geen aankomende afspraken in je account.");
}
