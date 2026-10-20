# RW CUTZZ Mollie Go-Live Report

Date: 2026-08-21
Workspace: `C:\Users\idkip\Downloads\rwflow`
Supabase project: `fgpjnwcgjexxkzlasxqk`

## 1. Token refresh status

The local function `supabase/functions/mollie-token-refresh/index.ts` already writes expiry as numeric epoch milliseconds:

```ts
const expiresAt = Date.now() + Number(tokenResponse.expires_in) * 1000;
```

The read path normalizes `data.expires_at` with `Number(...)`, validates `Number.isFinite(...)`, and applies a 30-second safety buffer. A valid future token returns the existing numeric expiry with `skipped: true` and does not call Mollie. The existing recently-updated concurrency path is also present.

The refresh request remains the proven form-body contract: POST to `/oauth2/tokens`, `application/x-www-form-urlencoded`, with `grant_type`, `client_id`, `client_secret`, and `refresh_token` in the body. Rotated refresh tokens are preserved. Timeout, one retry for network/429/500, and sanitized error handling remain present.

No refresh deployment was performed.

## 2. Skip-logic status

Local skip logic is correct for the verified live contract (`bigint` milliseconds). The current working-tree diff contains the earlier implementation changes, but no new code was changed during this audit.

Important separate finding: `create-mollie-checkout/index.ts` still reads expiry with:

```ts
new Date(data.expires_at).getTime()
```

That is not an explicit bigint-milliseconds normalization and should be corrected in a separate, narrowly scoped checkout review before relying on automatic checkout refresh for all Supabase serialization shapes.

## 3. Financial contract verification

### Confirmed

- Customer amount is read server-side from `services.deposit_amount` through the booking/RPC path.
- Mollie payment amount is `centsToMollieValue(depositAmountCents)`.
- A 500-cent deposit becomes `"5.00"`.
- Mollie payment body includes `applicationFee.amount.value = "0.61"`.
- The browser sends only `booking_id` and `service_id` to checkout; it does not send an amount, fee, or VAT value.
- `platform_fee_ex_vat` is calculated server-side as `round(amount_due * 0.10)` and is 50 cents for a 500-cent deposit.
- Monthly invoice SQL calculates VAT once as `round(platform_fee_ex_vat * 0.21)`, which is 11 cents for 50 cents.
- Gross accounting total is therefore 61 cents.
- Mollie's own transaction fee is not subtracted by the inspected application-fee accounting code.

### Blocker / mismatch

The booking preparation RPC stores:

```sql
platform_fee_ex_vat = v_fee,
application_fee_cents = v_fee
```

where `v_fee` is 50 cents for a 500-cent deposit. The Edge Function separately sends a 61-cent gross `applicationFee` to Mollie. Therefore `application_fee_cents` does not represent the gross Mollie application fee; it represents the ex-VAT fee. This needs an explicit accounting-contract decision/fix before claiming end-to-end reconciliation. It does not add 61 cents to the customer's 5-euro payment.

## 4. Create-checkout audit

Flow:

1. Browser sends booking and service identifiers.
2. `wp_mollie_prepare_booking_checkout` locks and validates the booking, service, active state, and deposit.
3. The function reads the active service's `deposit_amount` directly from Supabase.
4. It builds the Mollie amount from cents.
5. It sends OAuth Bearer authorization, `profileId`, webhook/redirect URLs, and gross application fee 61 cents.
6. It attaches the Mollie payment ID through `wp_mollie_attach_payment`.

The payment amount is not trusted from the browser. The customer pays 5.00, not 5.61. A stale/expired OAuth token is refreshed before payment and once after a Mollie 401.

## 5. Webhook audit

`mollie-webhook/index.ts`:

- Reads the Mollie payment ID.
- Fetches the payment from Mollie with the stored OAuth Bearer token.
- Verifies mode, currency, stored provider/payment mode, and exact stored amount.
- Calls `wp_mollie_process_payment` to confirm the booking/status atomically.
- Handles slot conflicts with a refund path.
- Sends confirmation actions idempotently through `message_log`.

It compares the verified payment amount with the stored customer payment amount. It does not treat the 61-cent application fee as the customer deposit. The stored accounting-fee mismatch described above remains relevant for reconciliation, not payment amount verification.

## 6. Booking-hold audit

`create-booking-hold/index.ts` validates Turnstile, service/start/guest input, and delegates booking creation to `wp1_create_booking_hold`. The database function owns service selection, deposit snapshot, pending status, expiry, and unique active-slot protection. The hold response supplies the booking identifier required by checkout. No client-supplied deposit is accepted.

## 7. Customer frontend audit

The customer booking page displays the service deposit from the fetched service data and uses `deposit_cents` for presentation. `createCheckout` sends only `booking_id` and `service_id`, then redirects to the backend-returned checkout URL. It does not calculate or send platform fee/VAT/payment amount.

The customer source was not modified and no customer deployment was performed.

## 8. Invoice/accounting audit

- `admin-platform-invoices` reads live `platform_invoices` rows and requires admin authorization.
- `admin-mollie-payments` reads the production payment RPC and requires admin authorization.
- `send-monthly-invoice` aggregates paid payments, treats `platform_fee_cents` as ex-VAT, computes 21% VAT once, and emails both configured recipients.
- The monthly SQL job filters paid, live Mollie payments and computes deposits, ex-VAT fee, VAT, and total inclusive VAT.
- The current schema/job naming `total_fee_cents` and `application_fee_cents` needs documentation or normalization because the booking payment currently stores 50-cent ex-VAT while Mollie receives 61-cent gross.

## 9. Security findings

- `mollie-token-refresh` has JWT verification disabled in `supabase/config.toml`.
- Its handler has no `requireInternal` check, so an unauthenticated caller who can reach the function endpoint can trigger a refresh attempt. This is a security hardening item; it was not changed because checkout currently calls the function internally and compatibility must be tested first.
- Service-role access is confined to Edge Functions in the inspected paths.
- No Mollie client secret, service-role key, Resend secret, or Mollie token reference was found in customer frontend source by the targeted scan.
- Token values and secret values were not output.
- OAuth callback encryption remains technical debt: the callback encrypts new tokens, while current refresh/checkout/webhook readers expect plaintext. The current live row was previously verified plaintext. Do not migrate during this incident. A future migration must add backward-compatible decrypt-on-read and encrypt-on-write, then migrate rows deliberately.

## 10. Tests and builds

- Root `npm test`: PASS, 33/33 tests.
- Root `npm run build`: PASS, exit 0.
- Customer `npm run build`: PASS, exit 0.
- `git diff --check`: whole-worktree exit 2 due to the pre-existing blank line at EOF in `.env.example`; no patch-file whitespace error was reported.
- Deno was not available for an Edge Function typecheck.

## 11. Files changed

Created by this audit:

- `MOLLIE_GO_LIVE_REPORT.md`

No production code, customer UI, database, secrets, or deployment configuration was changed by this audit. The worktree already contained unrelated dirty files and prior Mollie/customer/admin changes; they were not reverted or cleaned.

## 12. Functions requiring deployment

No deployment was performed. Do not broadly redeploy.

After the accounting contract and checkout expiry-read issue are explicitly approved and fixed, deploy only the functions whose source changed. Based on this audit alone, there is no newly completed deployable code change.

The previously prepared manual command for the existing local refresh function is:

```powershell
npx supabase functions deploy mollie-token-refresh --project-ref fgpjnwcgjexxkzlasxqk --no-verify-jwt
```

Do not execute it until the production version and source commit are confirmed.

## 13. Manual go-live test plan

### A. Refresh

Call `mollie-token-refresh` twice without changing the row. Expected: the first call refreshes only if necessary; the second returns `success: true`, `skipped: true`, and the exact same `expires_at`.

### B. Checkout creation

Create one controlled booking for a service with a 500-cent deposit. Expected Mollie page: `RWCUTZZ`, `€5.00`. Confirm no `€5.61` customer amount.

### C. One real controlled payment

After payment, verify Mollie status `paid`; payment status `paid`; booking `confirmed`; deposit/payment amount 500 cents; platform ex-VAT 50 cents; VAT 11 cents; gross application fee 61 cents; booking visible in admin; slot unavailable; and confirmation communication status recorded.

## 14. SELECT-only verification SQL

Replace the placeholders with IDs from the controlled test. These statements are read-only.

```sql
-- Booking and service snapshot
select b.id, b.status, b.starts_at, b.ends_at, b.deposit_cents,
       b.service_id, s.name, s.price_cents, s.deposit_amount
from public.bookings b
join public.services s on s.id = b.service_id
where b.id = '<BOOKING_ID>';

-- Payment and Mollie verification fields
select p.id, p.booking_id, p.mollie_payment_id, p.payment_provider,
       p.payment_mode, p.status, p.provider_status, p.amount_cents,
       p.application_fee_cents, p.platform_fee_ex_vat,
       p.paid_at, p.created_at
from public.payments p
where p.booking_id = '<BOOKING_ID>'
order by p.created_at desc;

-- Slot conflict / active booking protection
select id, service_id, starts_at, ends_at, status, expires_at
from public.bookings
where starts_at = (select starts_at from public.bookings where id = '<BOOKING_ID>')
order by created_at;

-- Payment and booking totals for the test period
select date_trunc('day', p.paid_at) as day,
       count(*) as paid_payments,
       sum(p.amount_cents) as customer_amount_cents,
       sum(p.platform_fee_ex_vat) as platform_fee_ex_vat_cents,
       round(sum(p.platform_fee_ex_vat) * 0.21)::integer as vat_cents,
       sum(p.platform_fee_ex_vat) + round(sum(p.platform_fee_ex_vat) * 0.21)::integer as total_inc_vat_cents
from public.payments p
where p.payment_provider = 'mollie'
  and p.payment_mode = 'live'
  and p.status = 'paid'
  and p.paid_at >= '<FROM_ISO>'
  and p.paid_at < '<TO_ISO>'
group by 1
order by 1;

-- Existing platform invoice aggregation
select period_start, period_end, payment_mode, total_fee_cents,
       total_deposits_ex_vat, platform_fee_ex_vat, vat_amount,
       total_inc_vat, status, created_at
from public.platform_invoices
where payment_mode = 'live'
order by period_start desc;
```

## 15. Blockers before go-live

1. Resolve the semantic mismatch between the 50-cent stored `application_fee_cents`/`total_fee_cents` fields and the 61-cent gross Mollie application fee. Decide whether the schema field is ex-VAT or gross, then update the authoritative write/aggregation contract consistently.
2. Review and separately fix `create-mollie-checkout` expiry reads to normalize live bigint milliseconds explicitly, without changing the payment amount or Mollie request shape.
3. Decide whether unauthenticated token-refresh invocation is acceptable temporarily or add an internal authorization mechanism with a tested checkout call path.
4. Confirm the deployed Edge Function versions match the audited source. This audit did not deploy or create a payment.
5. Complete the one real controlled €5 payment and webhook/accounting verification above.

## 16. Final state

READY:

- Local token expiry write/read and skip logic audited.
- Booking payment amount and application-fee request traced.
- Webhook, booking hold, frontend contract, invoice aggregation, and security paths audited.
- Automated tests passed.
- No production payment, database write, secret change, customer deployment, or Edge Function deployment performed.

NEEDS YAIDEN:

- Approve and implement the accounting-field contract correction.
- Approve the separate checkout expiry-read correction.
- Deploy only the specifically changed functions.
- Run the real controlled €5 test payment and production verification.
- Rotate/reauthorize Mollie only if the final production test proves it necessary.

## 17. Follow-up investigation: repeated refresh observations

The current local skip logic is logically correct:

```ts
const expiresAtMs = Number(data.expires_at);
const refreshSafetyBufferMs = 30_000;
if (
  expiresAtMs > Date.now() + refreshSafetyBufferMs ||
  (Number.isFinite(updatedAt) && Date.now() - updatedAt < 30_000)
) {
  return noStoreJson({ success: true, expires_at: expiresAtMs, skipped: true });
}
```

Findings:

- The runtime row identifier is hardcoded as `barberflow-rwcutzz`.
- No request body, query parameter, or client argument can force the refresh branch.
- The `updated_at` condition is an additional skip condition, not a bypass; when recently updated it returns `skipped: true`.
- The only local callers found are the direct function itself and `create-mollie-checkout`'s expiry/401 recovery path. A separate caller or concurrent deployment could still update the row between two manual calls.
- The local source and prior git history show the skip implementation exists locally, but the deployed function version could not be cryptographically matched to the current working tree from available local metadata. The Supabase CLI log command is unsupported in this installed CLI, and the functions command encountered its local telemetry-file permission error during read-only inspection.
- Therefore the two historical responses do not prove the current local branch was running. They are consistent with an older deployed version, two concurrent invocations reading expiry before either update, or another checkout/refresh invocation updating the row between calls.

No diagnostic logging was added and no deployment was performed. A later safe diagnostic deployment may log only row id, `typeof expires_at`, normalized expiry, current time, buffer, each skip predicate, and the selected branch.

Conclusion: **LOCAL SKIP LOGIC CORRECT — RUNTIME VERIFICATION REQUIRED**.

## 18. Final pre-go-live patch

### Checkout expiry read

Changed only the expiry read in `supabase/functions/create-mollie-checkout/index.ts`:

Old:

```ts
new Date(data.expires_at).getTime()
```

New:

```ts
const expiresAtMs = Number(data.expires_at);
if (!Number.isFinite(expiresAtMs)) throw new Error("Invalid Mollie token expiry");
if (expiresAtMs <= Date.now() + 5 * 60_000) {
```

The existing five-minute checkout refresh buffer, payment body, OAuth request shape, retry, RPC calls, URLs, and application fee are unchanged.

### Accounting migration

Created `supabase/migrations/20260822000000_mollie_application_fee_gross.sql`. It replaces the existing `wp_mollie_prepare_booking_checkout(uuid, uuid, text)` function without changing its signature, security definer/search path, booking lock, idempotent pending-payment reuse, status checks, amount due, return fields, or service-role grant.

Only the fee write changes:

```sql
v_fee := round(v_amount_due * 0.10)::integer;
v_application_fee := v_fee + round(v_fee * 0.21)::integer;
...
platform_fee_ex_vat = v_fee,
application_fee_cents = v_application_fee,
```

For a 500-cent deposit: `amount_cents = 500`, `platform_fee_ex_vat = 50`, VAT = 11, `application_fee_cents = 61`, Mollie amount = `5.00`, Mollie application fee = `0.61`, and the customer is never charged `5.61`.

`total_fee_cents` remains the existing invoice ex-VAT platform-fee total. `platform_fee_ex_vat` remains the source for VAT calculation. Existing UI/email consumers were not changed; the platform invoice email's “application fees” wording should be reviewed separately because its value is currently ex-VAT by contract.

### Deployment order and rollback

1. Apply the new migration in a reviewed/staged database environment.
2. Deploy `create-mollie-checkout` from the matching source.
3. Run the controlled refresh and €5 payment/webhook tests.
4. Deploy no unrelated functions.

Migration command to run manually after approval:

```powershell
npx supabase db push --linked --project-ref fgpjnwcgjexxkzlasxqk
```

The SQL can also be reviewed/executed manually in the Supabase SQL Editor. No production migration was run by this task.

Rollback requires a new reviewed migration restoring the prior assignment `application_fee_cents = v_fee`; do not edit or delete migration history. Before rollback, reconcile any payments created under either semantic and avoid changing historical paid rows casually.
