import assert from "node:assert/strict";
import test from "node:test";
import { bookingReturnState } from "../RW Cutzz Booking & Shop/src/lib/booking-return.ts";

const cases = [
  ["missing response", undefined, "unknown"],
  ["forbidden response", { status: 403, booking_status: "confirmed" }, "unknown"],
  ["pending checkout", { booking_status: "pending_payment", checkout_state: "pending" }, "pending"],
  ["no checkout started", { booking_status: "pending_payment", checkout_state: "required" }, "required"],
  ["payment failed", { booking_status: "superseded", checkout_state: "failed" }, "failed"],
  ["payment canceled", { booking_status: "superseded", checkout_state: "canceled" }, "canceled"],
  ["hold expired", { booking_status: "pending_payment", checkout_state: "expired" }, "expired"],
  ["webhook has not finalized the booking", { booking_status: "pending_payment", checkout_state: "paid" }, "paid"],
  ["confirmed with payment", { booking_status: "confirmed", checkout_state: "paid" }, "confirmed"],
  ["confirmed without payment evidence", { booking_status: "confirmed" }, "unknown"],
  ["confirmed without required deposit", { booking_status: "confirmed", deposit_cents: 0 }, "confirmed-no-deposit"],
  ["canceled booking with existing payment", { booking_status: "cancelled", checkout_state: "paid" }, "cancelled"],
  ["refund awaiting review", { booking_status: "refunded_conflict", checkout_state: "refund_pending", payment_status: "paid" }, "refund_pending"],
  ["cancelled appointment awaiting refund", { booking_status: "cancelled", checkout_state: "refund_pending" }, "refund_pending"],
  ["refunded conflict", { booking_status: "refunded_conflict", checkout_state: "refunded" }, "refunded"],
  ["partial refund stays distinct", { booking_status: "refunded_conflict", checkout_state: "partially_refunded" }, "partially_refunded"],
];

for (const [label, response, expected] of cases) {
  test(label, () => {
    const booking = response && { status: 200, deposit_cents: 500, ...response };
    assert.equal(bookingReturnState(booking), expected);
  });
}
