import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { adminMailAction } from "../supabase/functions/_shared/admin-mail-action.ts";

function handler(name, authorized = true, config = {}) {
  const calls = [];
  let receive;
  const db = {
    from(table) {
      calls.push(["read", table]);
      return { select: () => ({ eq: () => ({ is: async () => ({ count: 8 }) }) }) };
    },
    async rpc(method, args) {
      calls.push(["rpc", method]);
      if (method === "wp3_broadcast_recipients") {
        return { data: { status: 200, recipients: config.recipients ?? [] } };
      }
      if (method === "wp3_log_broadcast") {
        calls.push(["log-status", args.p_results.map(({ status }) => status)]);
      }
      return { data: { payments: [] } };
    },
  };
  const resend = class {
    emails = { send: async (message) => { calls.push(["send", message.to]); return {}; } };
    batch = { send: async (messages) => {
      if (!config.recipients) throw Error("Unexpected batch");
      calls.push(["batch", messages.map(({ to }) => to)]);
      return config.providerError
        ? { error: "Synthetic provider failure" }
        : { data: { data: messages.map(() => ({ id: "synthetic-message" })) } };
    } };
  };
  const reply = (data, status) => Response.json(data, { status });
  const globals = {
    Deno: { serve: (fn) => { receive = fn; }, env: { get: (name) =>
      ({ RESEND_FROM_EMAIL: "sender@example.invalid", RESEND_API_KEY: "double",
         RW_BROADCAST_TEST_EMAIL: config.testRecipient ?? "fixture@example.invalid",
         RW_BROADCAST_SEND_ADMIN_IDS: config.allowedSenders })[name] } },
    adminMailAction, Resend: resend,
    renderEmailHtml: () => "", requireAdmin: async () => authorized ? "synthetic-admin" : null,
    handleOptions: () => null, json: reply, noStoreJson: reply, serviceClient: () => db,
    announcement: () => ({ subject: "Fixture", text: "Fixture" }),
    sendTransactionalEmail: async () => { throw Error("Unexpected transactional send"); },
  };
  const source = readFileSync(new URL("../supabase/functions/" + name + "/index.ts", import.meta.url), "utf8")
    .replace(/^import .*;\r?\n/gm, "");
  new Function(...Object.keys(globals), stripTypeScriptTypes(source))(...Object.values(globals));
  return { calls, invoke: (payload) => receive(new Request("http://localhost", {
    method: "POST", body: JSON.stringify(payload),
  })) };
}

test("invoice preview reads and does not send or write", async () => {
  const fixture = handler("send-monthly-invoice");
  assert.equal((await fixture.invoke({ action: "preview_monthly_invoice" })).status, 200);
  assert.deepEqual(fixture.calls, [["rpc", "wp_mollie_admin_payments"]]);
});

test("broadcast preview reads and does not send or write", async () => {
  const fixture = handler("send-broadcast");
  assert.equal((await fixture.invoke({ preview: true, title: "Test", body: "Test" })).status, 200);
  assert.deepEqual(fixture.calls, [["read", "notification_prefs"]]);
});

test("broadcast double receives exactly the server-configured test recipient", async () => {
  const fixture = handler("send-broadcast");
  assert.equal((await fixture.invoke({
    test_send: true, title: "Test", body: "Test", to: "other@example.invalid",
  })).status, 200);
  assert.deepEqual(fixture.calls, [["send", ["fixture@example.invalid"]]]);
});

for (const name of ["send-broadcast", "send-monthly-invoice"]) {
  test(name + " rejects invalid and ambiguous actions before side effects", async () => {
    const fixture = handler(name);
    for (const payload of [{}, { action: "oops" }, { action: "send" }, { action: "send", confirm_send: false }, { preview: true, action: "send" }]) {
      assert.equal((await fixture.invoke(payload)).status, 400);
    }
    assert.deepEqual(fixture.calls, []);
  });
  test(name + " rejects unauthorized send before side effects", async () => {
    const fixture = handler(name, false);
    assert.equal((await fixture.invoke({ action: "send", confirm_send: true })).status, 403);
    assert.deepEqual(fixture.calls, []);
  });
}

test("an admin without broadcast-send authorization cannot dispatch to ordinary customers", async () => {
  const fixture = handler("send-broadcast");
  const response = await fixture.invoke({ action: "send", confirm_send: true, title: "Test", body: "Test" });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { code: "BROADCAST_SEND_FORBIDDEN" });
  assert.deepEqual(fixture.calls, []);
});

test("authorized and confirmed broadcast uses only recipients returned by the database", async () => {
  const fixture = handler("send-broadcast", true, {
    allowedSenders: "other, synthetic-admin",
    recipients: [{ email: "opted-in@example.invalid", customer_id: "synthetic-customer" }],
  });
  const payload = { action: "send", title: "Test", body: "Test", to: "other@example.invalid" };
  assert.equal((await fixture.invoke(payload)).status, 400);
  assert.deepEqual(fixture.calls, []);
  const response = await fixture.invoke({ ...payload, confirm_send: true });
  assert.deepEqual(await response.json(), { sent: 1, failed: 0 });
  assert.deepEqual(fixture.calls, [
    ["rpc", "wp3_broadcast_recipients"], ["batch", [["opted-in@example.invalid"]]],
    ["rpc", "wp3_log_broadcast"], ["log-status", ["sent"]],
  ]);
});

test("the test recipient setting cannot address multiple recipients", async () => {
  const fixture = handler("send-broadcast", true, { testRecipient: "a@example.invalid,b@example.invalid" });
  const response = await fixture.invoke({ action: "test", title: "Test", body: "Test" });
  assert.equal(response.status, 409);
  assert.deepEqual(fixture.calls, []);
});

test("broadcast provider failure records the message as failed", async () => {
  const fixture = handler("send-broadcast", true, {
    allowedSenders: "synthetic-admin", providerError: true,
    recipients: [{ email: "opted-in@example.invalid", customer_id: "synthetic-customer" }],
  });
  const response = await fixture.invoke({ action: "send", confirm_send: true, title: "Test", body: "Test" });
  assert.deepEqual(await response.json(), { sent: 0, failed: 1 });
  assert.deepEqual(fixture.calls.at(-1), ["log-status", ["failed"]]);
});
