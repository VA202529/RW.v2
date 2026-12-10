import assert from "node:assert/strict";
import test from "node:test";
import { feeDraft, financePeriod } from "../supabase/functions/_shared/finance-period.ts";

test("reporting periods cross year and leap-month boundaries without normalizing invalid dates", () => {
  assert.deepEqual(financePeriod("month", "2030-12-01"), { from: "2030-12-01", to: "2031-01-01" });
  assert.deepEqual(financePeriod("month", "2032-02-01"), { from: "2032-02-01", to: "2032-03-01" });
  assert.deepEqual(financePeriod("week", "2030-12-30"), { from: "2030-12-30", to: "2031-01-06" });
  assert.equal(financePeriod("month", "2031-02-29"), null);
});

test("fee and credit concepts never create an amount payable or accept unknown references", () => {
  const period = financePeriod("month", "2030-01-01");
  const fees = { payment_ids: ["tr_fixture"], known_fee_units: 12500, already_withheld_units: 12500 };
  const draft = feeDraft(period, fees);
  assert.equal(draft.state, "draft");
  assert.equal(draft.amount_due_units, null);
  const correction = { reference: "tr_fixture", note: "Synthetische credit", amount_units: -12500 };
  assert.equal(feeDraft(period, fees, correction).kind, "credit_document");
  assert.equal(feeDraft(period, fees, { ...correction, reference: "tr_unknown" }), null);
});
