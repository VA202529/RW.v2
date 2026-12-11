import type { serviceClient } from "../../supabase.ts";
import { isDateKey } from "../../finance-period.ts";

export const PUBLIC_INTENTS = ["services", "hours", "slots", "location", "booking", "terms", "privacy", "contact"] as const;
type PublicIntent = typeof PUBLIC_INTENTS[number];

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const tz = "Europe/Amsterdam";

export function fallbackPublicIntent(message: string): PublicIntent {
  if (/privacy/.test(message)) return "privacy";
  if (/voorwaarden|no.show|annuler/.test(message)) return "terms";
  if (/waar|adres|locatie|route/.test(message)) return "location";
  if (/beschikbaar|tijdslot|vrije tijd/.test(message)) return "slots";
  if (/open|openingstijd|gesloten/.test(message)) return "hours";
  if (/boek|reserver/.test(message)) return "booking";
  if (/dienst|prijs|kost|aanbetal/.test(message)) return "services";
  return "contact";
}

function help(answer: string, label: string, href: string) {
  return { answer, links: [{ label, href }] };
}

export async function publicSupport(
  db: ReturnType<typeof serviceClient>,
  intent: PublicIntent,
  input: { date?: string; service_id?: string; message: string },
) {
  if (intent === "location") return help("Bekijk het actuele adres en de route op de contactpagina.", "Adres en route", "/contact");
  if (intent === "terms") return help("De voorwaardenpagina bevat het actuele boekings- en annuleringsbeleid.", "Voorwaarden", "/voorwaarden");
  if (intent === "privacy") return help("Op de privacypagina staat hoe RW CUTZZ je gegevens verwerkt.", "Privacybeleid", "/privacy");
  if (intent === "booking") return help("Kies een behandeling en een vrij tijdslot. Vóór betaling zie je het bedrag van de aanbetaling.", "Afspraak boeken", "/boeken");
  if (intent === "contact") return help("Neem rechtstreeks contact op met RW CUTZZ als je vraag niet is opgelost.", "Contact", "/contact");

  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: tz }).format(new Date());
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const date = input.date ?? (/\bmorgen\b/i.test(input.message) ? tomorrow : today);
  if (!isDateKey(date)) throw Error("INVALID_SUPPORT_DATE");

  if (intent === "hours") {
    const { data, error } = await db.rpc("rwcutzz_resolve_working_intervals", { p_date: date });
    if (error || !Array.isArray(data)) throw Error("HOURS_UNAVAILABLE");
    const hours = data.map((interval) => `${interval.opens_at.slice(0, 5)}–${interval.closes_at.slice(0, 5)}`);
    return help(hours.length ? `Openingstijden voor ${date}: ${hours.join(", ")}.`
      : `Volgens de actuele planning is er geen openingstijd op ${date}.`, "Contact", "/contact");
  }

  const { data: services, error } = await db.from("services").select("id,name,price_cents,deposit_amount")
    .eq("is_active", true).order("price_cents").limit(15);
  if (error || !Array.isArray(services)) throw Error("SERVICES_UNAVAILABLE");

  if (intent === "services") {
    const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
    return help(services.length ? services.map((s) => `${s.name}: ${euro.format(s.price_cents / 100)}` +
      (typeof s.deposit_amount === "number" && s.deposit_amount > 0 ? ` (aanbetaling ${euro.format(s.deposit_amount / 100)})` : "")).join("\n")
      : "Er zijn momenteel geen online diensten beschikbaar.", "Bekijk de diensten", "/diensten");
  }
  const service = input.service_id && UUID.test(input.service_id)
    ? services.find((s) => s.id === input.service_id)
    : services.find((s) => input.message.toLowerCase().includes(s.name.toLowerCase()));
  if (!service) return help("Kies een dienst in de kalender om de beschikbare tijden te zien.", "Open boekingskalender", "/boeken");

  const { data, error: slotsError } = await db.rpc("rwcutzz_available_slots", {
    p_service_id: service.id, p_from: date, p_to: date, p_public: true, p_exclude_booking_id: null,
  });
  if (slotsError || !data || data.status !== 200 || !Array.isArray(data.slots)) throw Error("SLOTS_UNAVAILABLE");
  const timeFormatter = new Intl.DateTimeFormat("nl-NL", { timeZone: tz, timeStyle: "short" });
  const times = data.slots.slice(0, 8).map((slot: string | {starts_at: string}) =>
    timeFormatter.format(new Date(typeof slot === "string" ? slot : slot.starts_at)));
  return help(times.length ? `Vrije tijden voor ${service.name} op ${date}: ${times.join(", ")}.`
    : `Geen vrije tijden voor ${service.name} op ${date}.`, "Bekijk de kalender", `/boeken?service=${service.id}`);
}
