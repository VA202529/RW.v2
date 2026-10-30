import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261020100000_smart_planning_safety.sql", import.meta.url), "utf8");
const slots = readFileSync(new URL("../supabase/functions/get-slots/index.ts", import.meta.url), "utf8");
const cancellation = readFileSync(new URL("../supabase/functions/admin-update-booking-status/index.ts", import.meta.url), "utf8");
const ai = readFileSync(new URL("../supabase/functions/_shared/ai/tools/admin.ts", import.meta.url), "utf8");

test("smart planning keeps precedence and adds weekday-specific intervals", () => {
  assert.match(migration, /availability_period_rule_weekday_intervals/);
  assert.match(migration, /day_override/);
  assert.match(migration, /period_rule/);
  assert.match(migration, /rwcutzz_preview_availability_range/);
});

test("booking horizon is enforced at the public edge boundary", () => {
  assert.match(migration, /rwcutzz_booking_horizon_days/);
  assert.match(slots, /rwcutzz_public_date_in_horizon/);
  assert.match(slots, /OUTSIDE_BOOKING_HORIZON/);
  assert.match(migration, /rwcutzz_online_booking_horizon/);
});

test("cancellation requires a short-lived confirmation and idempotency key", () => {
  assert.match(migration, /admin_action_confirmations/);
  assert.match(cancellation, /preview_cancel/);
  assert.match(cancellation, /confirm_cancel/);
  assert.match(cancellation, /idempotency_key/);
  assert.match(cancellation, /CANCEL_CONFIRMATION_REQUIRED/);
  assert.match(cancellation, /confirmedCancellation/);
});

test("AI planning access remains read-only", () => {
  assert.match(ai, /get_planning_range/);
  assert.match(ai, /readOnly: true/);
  assert.doesNotMatch(ai, /upsert_period_rule/);
});
