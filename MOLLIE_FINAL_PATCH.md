# RW CUTZZ Final Go-Live Patch

## Source changes

1. `supabase/functions/create-mollie-checkout/index.ts`
   - Replaced date parsing of live bigint expiry with `Number(data.expires_at)`.
   - Rejects non-finite expiry values.
   - Preserves the existing 5-minute refresh buffer and all payment behavior.

2. `supabase/migrations/20260822000000_mollie_application_fee_gross.sql`
   - New additive `CREATE OR REPLACE FUNCTION` patch.
   - Preserves signature, `SECURITY DEFINER`, `search_path`, booking lock, status rules, idempotent pending-payment reuse, return fields, revoke, and service-role grant.
   - Changes only `application_fee_cents` from the ex-VAT fee to gross fee.

3. `MOLLIE_GO_LIVE_REPORT.md`
   - Updated with this patch and findings.

No customer UI, OAuth request shape, encryption, secrets, production rows, or historical migrations were changed.

## Old versus new values for a 500-cent deposit

| Field | Old | New |
|---|---:|---:|
| `payments.amount_cents` | 500 | 500 |
| `payments.platform_fee_ex_vat` | 50 | 50 |
| VAT (`round(50 * 0.21)`) | 11 | 11 |
| `payments.application_fee_cents` | 50 | 61 |
| Mollie customer amount | €5.00 | €5.00 |
| Mollie `applicationFee` | €0.61 | €0.61 |
| RWCUTZZ portion before Mollie's own costs | €4.39 | €4.39 |

## Affected consumers

- `application_fee_cents`: booking payment record and Stripe/webshop payment paths. The new migration changes only the Mollie booking RPC. The Mollie webhook does not read this field; it verifies `amount_cents`.
- `platform_fee_ex_vat`: monthly Mollie admin payment aggregation, platform invoice job, invoice summaries, and VAT calculation.
- `total_fee_cents`: platform invoice storage and platform-invoice email. It remains an ex-VAT total for backward compatibility.

## Verification

Expected local contract:

```text
amount_cents = 500
platform_fee_ex_vat = 50
VAT = 11
application_fee_cents = 61
Mollie amount.value = "5.00"
Mollie applicationFee.amount.value = "0.61"
```

The webhook remains compatible because it compares Mollie's customer payment amount only with `payments.amount_cents`; it does not use `application_fee_cents` for confirmation, conflict handling, refund amount, or idempotency.

## Tests and builds

- Root `npm test`: PASS, 33/33, exit 0.
- Root `npm run build`: PASS, exit 0.
- Customer `npm run build`: PASS, exit 0.
- `git diff --check`: whole-worktree exit 2 due to the pre-existing blank line at EOF in `.env.example`; no patch-file whitespace error was reported.
- No new test framework added. Existing tests cover the fee/VAT/accounting architecture; the SQL patch remains to be validated against a staged database because no production database writes are allowed here.

## Manual deployment order

Apply the migration first, then deploy only checkout:

```powershell
npx supabase db push --linked --project-ref fgpjnwcgjexxkzlasxqk
npx supabase functions deploy create-mollie-checkout --project-ref fgpjnwcgjexxkzlasxqk --no-verify-jwt
```

Do not deploy `mollie-token-refresh` for this patch unless its source separately changes.

## Post-deployment verification

1. Call token refresh twice; the second response must be `skipped: true` with identical `expires_at`.
2. Create a controlled booking with a 500-cent deposit.
3. Confirm Mollie displays €5.00, not €5.61.
4. Complete one controlled payment.
5. Verify webhook payment status `paid`, booking `confirmed`, amount 500, ex-VAT fee 50, VAT 11, gross application fee 61, and slot protection.

## Rollback

Do not reset or edit migration history. If rollback is required, create a new reviewed migration restoring `application_fee_cents = v_fee`, deploy the checkout version matching the chosen contract, and reconcile any already-created payments before changing historical data.

## Production safety

No deployment, production migration, payment, secret change, Vercel action, or customer frontend change was performed.
