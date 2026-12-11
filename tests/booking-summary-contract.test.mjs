import assert from "node:assert/strict";
import { after, mock, test } from "node:test";

const bookingId = "00000000-0000-4000-8000-000000000001";
const ownerId = "00000000-0000-4000-8000-000000000002";
let handler;
let caller;
let paid;
let attempt;
let booking;
let calls;
globalThis.Deno = { serve: fn => { handler = fn; } };
after(() => { delete globalThis.Deno; });

function rows(table) {
  calls.push(table);
  let settledOnly = false;
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: async () => ({ data: table === "bookings" ? booking : settledOnly ? paid : attempt }),
    in: () => { settledOnly = true; return query; },
  };
  return query;
}

mock.module("../supabase/functions/_shared/auth.ts", {
  namedExports: { authUserId: async () => caller },
});
mock.module("../supabase/functions/_shared/supabase.ts", {
  namedExports: {
    serviceClient: () => ({
      from: rows,
      rpc: async (_fn, { p_token }) => ({ data: p_token === "guest-fixture" ? "stored-hash" : "bad-hash" }),
    }),
  },
});
await import("../supabase/functions/get-booking-summary/index.ts");

function reset() {
  caller = null;
  paid = null;
  attempt = null;
  calls = [];
  booking = {
    id: bookingId, status: "pending_payment", deposit_cents: 500,
    cancel_token: "stored-hash", customers: { auth_user_id: ownerId },
  };
}

function request(body) {
  return handler(new Request("http://localhost/booking-summary", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }));
}

test("malformed booking ID is rejected before reading booking data", async () => {
  reset();
  assert.equal((await request({ booking_id: "bad", payment_status: "paid" })).status, 400);
  assert.deepEqual(calls, []);
});

test("wrong account and invalid guest token cannot read payment or appointment data", async () => {
  reset();
  caller = "00000000-0000-4000-8000-000000000003";
  const response = await request({ booking_id: bookingId, cancellation_token: "wrong" });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { status: 403, code: "FORBIDDEN" });
  assert.deepEqual(calls, ["bookings"]);
});

test("same booking is available to its owner with a sanitized payment status", async () => {
  reset();
  caller = ownerId;
  attempt = { status: "failed", provider_status: "canceled" };
  const response = await request({ booking_id: bookingId });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(result.checkout_state, "canceled");
  assert.equal(result.booking_status, "pending_payment");
  assert.equal("cancel_token" in result, false);
  assert.equal("provider_status" in result, false);
});

test("guest token can retrieve a paid reservation before booking finalization", async () => {
  reset();
  paid = { status: "paid", amount_cents: 500, payment_provider: "mollie" };
  const response = await request({ booking_id: bookingId, cancellation_token: "guest-fixture" });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.checkout_state, "paid");
  assert.equal(result.booking_status, "pending_payment");
});

test("a request cannot declare a booking or payment confirmed", async () => {
  reset();
  const response = await request({
    booking_id: bookingId, cancellation_token: "guest-fixture",
    booking_status: "confirmed", payment_status: "paid",
  });
  const result = await response.json();
  assert.equal(result.booking_status, "pending_payment");
  assert.equal(result.checkout_state, "required");
});

test("only owner of provider-verified payment receives a paid document", async () => {
  reset();
  paid = {
    id: "fixture-payment", status: "paid", amount_cents: 500, payment_provider: "mollie",
    provider_status: "paid", mollie_payment_id: "fixture-mollie", paid_at: "2030-01-03T10:00:00Z",
  };
  caller = ownerId;
  assert.equal((await (await request({ booking_id: bookingId })).json()).receipt.id, "fixture-payment");

  caller = "00000000-0000-4000-8000-000000000003";
  assert.equal((await request({ booking_id: bookingId })).status, 403);
  const guest = await request({ booking_id: bookingId, cancellation_token: "guest-fixture" });
  assert.equal((await guest.json()).receipt, null);

  caller = ownerId;
  for (const invalid of [{ status: "refunded" }, { provider_status: "refund_pending" }, { mollie_payment_id: null }]) {
    const original = paid;
    paid = { ...original, ...invalid };
    assert.equal((await (await request({ booking_id: bookingId })).json()).receipt, null);
    paid = original;
  }
});

test("summary uses the stored price and actual payment, leaving unknown historical prices empty", async () => {
  reset();
  caller = ownerId;
  booking.status = "confirmed";
  booking.services = { name: "Test", price_cents: 4800 };
  paid = {
    id: "fixture-payment", status: "paid", amount_cents: 600, payment_provider: "mollie",
    provider_status: "paid", mollie_payment_id: "fixture-mollie", paid_at: "2030-01-03T10:00:00Z",
    service_price_snapshot: 3000,
  };
  const lookup = async () => (await request({ booking_id: bookingId })).json();
  const historical = await lookup();
  assert.equal(historical.total_cents, 3000);
  assert.equal(historical.remaining_cents, 2400);
  assert.equal(historical.receipt.remaining_cents, 2400);
  paid.service_price_snapshot = null;
  const unknown = await lookup();
  assert.equal(unknown.total_cents, null);
  assert.equal(unknown.remaining_cents, null);
  assert.equal(unknown.receipt.remaining_cents, null);
  paid.provider_status = "refund_pending";
  const refund = await lookup();
  assert.equal(refund.checkout_state, "refund_pending");
  assert.equal(refund.receipt, null);
});
