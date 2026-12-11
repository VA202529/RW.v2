import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

const paid = "tr_Example001";
const unavailable = "tr_Example002";
const late = "tr_Example003";

function load(path, globals, result = "") {
  const source = readFileSync(new URL("../supabase/functions/" + path, import.meta.url), "utf8")
    .replace(/^import .*;\r?\n/gm, "")
    .replace(/^export /gm, "");
  return new Function(...Object.keys(globals), stripTypeScriptTypes(source) + result)(
    ...Object.values(globals),
  );
}

function fixture() {
  const calls = { provider: [], rpc: [], alerts: [] };
  let confirmed = false;
  const provider = { offline: false, override: {} };
  const db = {
    from(table) {
      switch (table) {
        case "message_log": {
          const query = { select: () => query, eq: () => query,
            limit: async () => ({ data: [{ id: "confirmation-already-sent" }] }) };
          return query;
        }
        case "payments": {
          const query = { select: () => query, eq: () => query, maybeSingle: async () => ({
            data: { booking_id: "synthetic-booking", amount_cents: 500, payment_mode: "test" },
          }) };
          return query;
        }
        default: throw Error("Unexpected table " + table);
      }
    },
    async rpc(name, args) {
      calls.rpc.push([name, args]);
      if (name === "wp_mollie_reconciliation_candidates") {
        return { data: [unavailable, paid, late].map((id) => ({ mollie_payment_id: id })) };
      }
      assert.equal(name, "wp_mollie_process_payment");
      if (args.p_mollie_payment_id === late) return { data: { action: "refund_required" } };
      if (confirmed) return { data: { action: "already_confirmed" } };
      confirmed = true;
      return { data: { action: "confirmed" } };
    },
  };
  const reply = (data, status) => Response.json(data, { status });
  const shared = {
    serviceClient: () => db,
    sendOwnerFailureAlertOnce: async ({ key }) => calls.alerts.push(key),
    console: { log() {}, error() {} },
  };
  const processMolliePaymentById = load("_shared/mollie-finalize.ts", {
    ...shared,
    getMollieAccessToken: async () => "synthetic",
    mollieMode: () => "test",
    mollieValueToCents: (value) => Math.round(Number(value) * 100),
    mollieRequest: async (path) => {
      const id = decodeURIComponent(path.split("/").at(-1));
      calls.provider.push(id);
      if (provider.offline || id === unavailable) throw Error("Provider unavailable");
      return {
        id, mode: "test", amount: { currency: "EUR", value: "5.00" },
        status: "paid", paidAt: "2026-03-09T14:00:00Z", ...provider.override,
      };
    },
  }, "\nreturn processMolliePaymentById;");
  const register = (name) => {
    let handler;
    load(name + "/index.ts", {
      ...shared,
      Deno: { serve: (fn) => { handler = fn; } },
      noStoreJson: reply, json: reply,
      handleOptions: () => null,
      requireInternal: (req) => req.headers.get("x-test-internal") === "yes",
      processMolliePaymentById,
    });
    return handler;
  };
  return { calls, provider, webhook: register("mollie-webhook"), reconcile: register("mollie-reconcile") };
}

function request(id, json = false) {
  return new Request("http://localhost/webhook", {
    method: "POST",
    body: json ? JSON.stringify({ id }) : new URLSearchParams({ id }),
    ...(json ? { headers: { "content-type": "application/json" } } : {}),
  });
}

test("webhook rejects other methods and ignores malformed callbacks before provider lookup", async () => {
  const f = fixture();
  assert.equal((await f.webhook(new Request("http://localhost/webhook"))).status, 405);
  const responses = await Promise.all([
    f.webhook(request("malformed")),
    f.webhook(new Request("http://localhost/webhook", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{",
    })),
  ]);
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { received: true, ignored: true });
  }
  assert.deepEqual(f.calls.provider, []);
});

test("form and JSON webhooks share canonical finalization during concurrent delivery", async () => {
  const f = fixture();
  const responses = await Promise.all([f.webhook(request(paid)), f.webhook(request(paid, true)),
    f.webhook(request(paid))]);
  const actions = await Promise.all(responses.map(async (response) => {
    assert.equal(response.status, 200);
    return (await response.json()).action;
  }));
  assert.deepEqual(actions.sort(), ["already_confirmed", "already_confirmed", "confirmed"]);
  for (const call of f.calls.rpc) {
    assert.deepEqual(call, ["wp_mollie_process_payment", {
      p_mollie_payment_id: paid, p_provider_status: "paid", p_paid_at: "2026-03-09T14:00:00Z",
    }]);
  }
});

test("provider outage returns a retryable failure and replay can recover", async () => {
  const f = fixture();
  f.provider.offline = true;
  const failure = await f.webhook(request(paid));
  assert.equal(failure.status, 500);
  assert.deepEqual(await failure.json(), { received: false, processed: false });
  assert.deepEqual(f.calls.rpc, []);
  f.provider.offline = false;
  assert.equal((await (await f.webhook(request(paid))).json()).action, "confirmed");
});

test("provider identity, mode, currency and amount must match before finalization", async () => {
  const f = fixture();
  for (const override of [
    { id: late }, { mode: "live" }, { amount: { currency: "USD", value: "5.00" } },
    { amount: { currency: "EUR", value: "50.00" } },
  ]) {
    f.provider.override = override;
    assert.equal((await f.webhook(request(paid))).status, 500);
  }
  assert.deepEqual(f.calls.rpc, []);
});

test("reconciliation requires internal auth and continues after one failure", async () => {
  const f = fixture();
  assert.equal((await f.reconcile(new Request("http://localhost/reconcile"))).status, 403);
  assert.deepEqual(f.calls.rpc, []);
  const response = await f.reconcile(new Request("http://localhost/reconcile", {
    method: "POST", headers: { "x-test-internal": "yes" },
  }));
  assert.deepEqual(await response.json(), {
    status: 200, checked: 3, recovered: 1, review_required: 1, pending: 0, failed: 0, errors: 1,
  });
  assert.deepEqual(f.calls.provider, [unavailable, paid, late]);
  assert.deepEqual(f.calls.rpc[0], ["wp_mollie_reconciliation_candidates", { p_min_age: "15 minutes", p_limit: 25 }]);
  assert.deepEqual(f.calls.alerts, [
    `mollie_reconciliation_recovered:${paid}`,
    `mollie_payment_review:${late}`,
    "mollie_reconciliation_failed",
  ]);
});
