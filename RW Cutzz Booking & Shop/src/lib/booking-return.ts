import type { ManageBookingSummary } from "./api/types";

export function bookingReturnState(booking?: ManageBookingSummary | null) {
  if (!booking || booking.status !== 200) return "unknown";
  if (booking.checkout_state === "refund_pending") return "refund_pending";
  if (booking.booking_status === "cancelled") return "cancelled";
  if (booking.checkout_state === "refunded" || booking.checkout_state === "partially_refunded") {
    return booking.checkout_state;
  }

  const paid = booking.checkout_state === "paid" || booking.payment_status === "paid";
  if (booking.booking_status === "confirmed") {
    if (booking.deposit_cents === 0) return "confirmed-no-deposit";
    return paid ? "confirmed" : "unknown";
  }

  if (booking.booking_status !== "pending_payment" && booking.booking_status !== "superseded") {
    return "unknown";
  }
  if (paid) return "paid";
  if (booking.checkout_state === "failed" || booking.checkout_state === "canceled") {
    return booking.checkout_state;
  }
  if (booking.booking_status === "superseded" || booking.checkout_state === "expired") {
    return "expired";
  }
  if (booking.checkout_state === "pending" || booking.checkout_state === "required") {
    return booking.checkout_state;
  }
  return "unknown";
}
