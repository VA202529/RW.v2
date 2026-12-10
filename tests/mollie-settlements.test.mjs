import assert from "node:assert/strict";
import test from "node:test";
import { euroUnits, readSettlement } from "../supabase/functions/_shared/mollie-settlements.ts";

const amount = (value) => ({ currency: "EUR", value });
const path = "/settlements/stl_fixture";
const fixture = {
  [path]: { id: "stl_fixture", status: "paidout", settledAt: "2030-01-02T18:00:00Z",
    amount: amount("66.50"), periods: { 2030: { 1: { costs: [{ amountGross: amount("1.2345") }] } } } },
  [path + "/payments?limit=250"]: {
    _embedded: { payments: [{ id: "tr_one", amount: amount("50.00"), applicationFee: { amount: amount("2.00") } }] },
    _links: { next: { href: "https://api.mollie.com/v2" + path + "/payments?from=tr_two" } },
  },
  [path + "/payments?from=tr_two"]: { _embedded: { payments: [{ id: "tr_two", amount: amount("30.00") }] } },
  [path + "/refunds?limit=250"]: { _embedded: { refunds: [{ id: "re_one", amount: amount("5") }] } },
  [path + "/chargebacks?limit=250"]: { _embedded: { chargebacks: [{ id: "ch_one", amount: amount("-4") }] } },
};

test("settlement preserves provider payout, refunds, offsets and sub-cent costs", async () => {
  const result = await readSettlement("stl_fixture", async (path) => fixture[path]);
  assert.equal(result.gross_units, 800000);
  assert.equal(result.mollie_cost_units, 12345);
  assert.equal(result.application_fee_units, 20000);
  assert.equal(result.application_fee_unknown_count, 1);
  assert.equal(result.refund_units, 50000);
  assert.equal(result.chargeback_units, 40000);
  assert.equal(result.payout_units, 665000);
  assert.equal(result.unexplained_units, -12655);
  assert.throws(() => euroUnits({ currency: "USD", value: "10.00" }));
});

test("settlement pagination fails closed on off-origin links", async () => {
  const calls = [];
  await assert.rejects(readSettlement("stl_fixture", async (route) => {
    calls.push(route);
    const page = fixture[route];
    if (route === path + "/payments?limit=250") {
      return { ...page, _links: { next: { href: "https://fixture.invalid" + path } } };
    }
    return page;
  }), /INVALID_SETTLEMENT_CURSOR/);
  assert.ok(calls.every((route) => route.startsWith(path)));
});
