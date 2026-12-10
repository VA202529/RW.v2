import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

test("reminders recheck current booking and retry the same provider idempotency key", async () => {
  let receive;
  let attempt = 0;
  let marked = 0;
  const sends = [];
  const db = {
    async rpc(name, payload) {
      if (name === "rwcutzz_claim_booking_reminders") {
        attempt++;
        return { data: [{ id: "fixture-valid", attempts: attempt }, { id: "fixture-cancelled", attempts: attempt }] };
      }
      return { data: payload.p_id === "fixture-valid" ? {
        booking_id: "fixture-booking", customer_id: "fixture-customer", to: "fixture@example.invalid",
      } : null };
    },
    from() {
      return { update: () => ({ eq: () => ({ eq: async () => { marked++; return {}; } }) }) };
    },
  };
  const globals = {
    Deno: { serve: fn => { receive = fn; } },
    requireInternal: () => true,
    handleOptions: () => null,
    json: (payload, status) => Response.json(payload, { status }),
    serviceClient: () => db,
    sendTransactionalEmail: async message => {
      sends.push(message);
      return { ok: attempt === 2 };
    },
  };
  const raw = readFileSync(new URL("../supabase/functions/send-due-emails/index.ts", import.meta.url), "utf8");
  new Function(...Object.keys(globals), stripTypeScriptTypes(raw.replace(/^import .*;\r?\n/gm, "")))(...Object.values(globals));
  const run = async () => (await receive(new Request("http://localhost", {
    method: "POST", body: JSON.stringify({ kind: "booking_reminders" }),
  }))).json();
  assert.deepEqual(await run(), { status: 200, sent: 0, skipped: 1, retry: 1 });
  assert.equal(marked, 0);
  assert.deepEqual(await run(), { status: 200, sent: 1, skipped: 1, retry: 0 });
  assert.equal(marked, 1);
  assert.deepEqual(sends.map(({ to, idempotency_key }) => [to, idempotency_key]), [
    ["fixture@example.invalid", "booking-reminder/fixture-valid"],
    ["fixture@example.invalid", "booking-reminder/fixture-valid"],
  ]);
});
