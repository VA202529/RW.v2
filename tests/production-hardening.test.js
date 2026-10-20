import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

test("create-mollie-checkout does not return raw public error details", () => {
  const source = read("supabase/functions/create-mollie-checkout/index.ts");
  assert.doesNotMatch(source, /detail:\s*String\(e\)/);
  assert.match(source, /console\.error\("FATAL:", String\(e\)/);
  assert.match(source, /JSON\.stringify\(\{\s*code: "SERVER_ERROR"\s*\}\)/);
});

test("owner failure alerts are deduplicated and non-blocking", () => {
  const email = read("supabase/functions/_shared/email.ts");
  const reconcile = read("supabase/functions/mollie-reconcile/index.ts");
  const migration = read("supabase/migrations/20260926020000_owner_failure_alerts.sql");

  assert.match(email, /sendOwnerFailureAlertOnce/);
  assert.match(reconcile, /mollie_reconciliation_recovered/);
  assert.match(reconcile, /mollie_reconciliation_failed/);
  assert.match(migration, /alert_key text not null unique/);
  assert.match(migration, /p_dedupe interval default interval '60 minutes'/);
});

test("Vercel headers include basic browser hardening without blocking Supabase or Mollie", () => {
  for (const path of ["vercel.json", "RW Cutzz Booking & Shop/vercel.json"]) {
    const config = read(path);
    assert.match(config, /X-Content-Type-Options/);
    assert.match(config, /Referrer-Policy/);
    assert.match(config, /X-Frame-Options/);
    assert.match(config, /Content-Security-Policy/);
    assert.match(config, /https:\/\/\*\.supabase\.co/);
    assert.match(config, /https:\/\/\*\.mollie\.com/);
  }
});
