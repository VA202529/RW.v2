import assert from "node:assert/strict";
import test from "node:test";
import { holdDeadline, holdSecondsRemaining } from "../RW Cutzz Booking & Shop/src/lib/booking-hold-clock.ts";

const deadline = "2026-12-10T12:05:00Z";

test("the server sample and monotonic request time bound the five-minute hold", () => {
  const end = holdDeadline(deadline, "2026-12-10T12:00:00Z", 12000);
  assert.equal(holdSecondsRemaining(end, 12000), 300);
  assert.equal(holdSecondsRemaining(end, 14500), 298);
  assert.equal(holdSecondsRemaining(end, 311001), 1);
  assert.equal(holdSecondsRemaining(end, 312000), 0);
});

test("a second tab or reload derives its own deadline from the remaining server time", () => {
  const first = holdDeadline(deadline, "2026-12-10T12:00:00Z", 10000);
  const reopened = holdDeadline(deadline, "2026-12-10T12:04:30Z", 500);
  assert.equal(holdSecondsRemaining(first, 280000), 30);
  assert.equal(holdSecondsRemaining(reopened, 500), 30);
  assert.equal(holdSecondsRemaining(reopened, 30500), 0);
});

test("expired holds remain expired and an invalid deadline is rejected", () => {
  const expired = holdDeadline(deadline, "2026-12-10T12:06:00Z", 12000);
  assert.equal(holdSecondsRemaining(expired, 12000), 0);
  assert.throws(() => holdDeadline("invalid", deadline, 12000), /deadline/);
});
