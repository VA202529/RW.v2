import { businessConfig, formatLegalAddress } from "../config/business";
import type { ManageBookingSummary } from "./api/types";
import { euros } from "./format";

const date = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Amsterdam",
});

export function bookingReceipt(booking: ManageBookingSummary) {
  const receipt = booking.receipt;
  if (!receipt || booking.payment_status !== "paid") {
    throw new Error("Geen geverifieerde betaling");
  }
  return [
    `Betaalbewijs · ${businessConfig.businessName}`,
    formatLegalAddress(),
    `Contact ${businessConfig.email}`,
    "",
    `Document ${receipt.id}`,
    `Betaald op ${date.format(new Date(receipt.paid_at))}`,
    `Afspraak ${booking.booking_id}`,
    `Dienst ${booking.service_name}`,
    `Afspraakdatum ${date.format(new Date(booking.starts_at))}`,
    `Aanbetaling ${euros(booking.deposit_cents)}`,
    `Ontvangen betaling ${euros(receipt.amount_cents)}`,
    `Resterend bij afspraak ${receipt.remaining_cents == null ? "Niet vastgelegd" : euros(receipt.remaining_cents)}`,
    "Betaalstatus Betaald",
    "",
  ].join("\r\n");
}
