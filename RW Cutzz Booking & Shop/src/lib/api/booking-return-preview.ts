import { ApiError, type ManageBookingSummary } from "./types";

const cases: Record<string, Pick<ManageBookingSummary, "booking_status" | "checkout_state" | "deposit_cents">> = {
  "01": { booking_status: "confirmed", checkout_state: "paid", deposit_cents: 500 },
  "02": { booking_status: "pending_payment", checkout_state: "required", deposit_cents: 500 },
  "03": { booking_status: "pending_payment", checkout_state: "pending", deposit_cents: 500 },
  "04": { booking_status: "superseded", checkout_state: "failed", deposit_cents: 500 },
  "05": { booking_status: "superseded", checkout_state: "canceled", deposit_cents: 500 },
  "06": { booking_status: "superseded", checkout_state: "expired", deposit_cents: 500 },
  "07": { booking_status: "pending_payment", checkout_state: "paid", deposit_cents: 500 },
  "08": { booking_status: "confirmed", checkout_state: "required", deposit_cents: 0 },
  "09": { booking_status: "cancelled", checkout_state: "refunded", deposit_cents: 500 },
};

export async function previewBookingSummary(id: string): Promise<ManageBookingSummary> {
  const match = /^00000000-0000-4000-8000-0000000000(0[1-9])$/.exec(id);
  await new Promise(resolve => setTimeout(resolve, 450));
  if (!match) throw new ApiError("Voorbeeldafspraak onbekend", { status: 404 });

  const booking = cases[match[1]];
  return {
    ...booking,
    status: 200,
    booking_id: id,
    service_id: "preview",
    service_name: "Voorbeeldafspraak",
    starts_at: "2030-01-03T11:00:00+01:00",
    ends_at: "2030-01-03T11:30:00+01:00",
    duration_minutes: 30,
    remaining_cents: 2500,
    paid_deposit_cents: booking.checkout_state === "paid" ? 500 : 0,
    before_cancellation_deadline: false,
    can_cancel: false,
    can_reschedule: false,
    already_cancelled: booking.booking_status === "cancelled",
  };
}
