# RW CUTZZ Production Closeout

Date: 2026-08-22
Workspace: `C:\Users\idkip\Downloads\rwflow`
Supabase project: `fgpjnwcgjexxkzlasxqk`

## COMPLETED

- Existing payment flow was not redesigned.
- Local Mollie token readers now support legacy plaintext and the current encrypted AES-GCM format.
- New token-refresh writes encrypt access and refresh tokens.
- OAuth callback writes numeric bigint-millisecond expiry and encrypted tokens.
- OAuth connect pending-state expiry is numeric milliseconds.
- `mollie-token-refresh` now requires the exact server-role credential and is configured for JWT verification.
- Checkout and webhook use the backwards-compatible token reader.
- No token, secret, authorization header, or private key was printed.
- Customer frontend files were not changed in this hardening task.

## DEPLOYED

- Deployed only `mollie-token-refresh`, `create-mollie-checkout`, `mollie-webhook`, `mollie-oauth-callback`, and `mollie-oauth-connect` to project `fgpjnwcgjexxkzlasxqk`.
- Supabase returned `Deployed Functions.` for all five.
- No Vercel deployment or domain promotion was performed.

## VERIFIED

- Two real successful €5 payments are acknowledged from the supplied production verification.
- Financial contract remains: customer 500 cents, ex-VAT platform fee 50 cents, VAT 11 cents, gross application fee 61 cents.
- Root tests: 33/33 passed, exit 0.
- Root build: passed, exit 0.
- Customer build: passed, exit 0.
- Scoped patch `git diff --check`: passed, exit 0.
- `public.mollie_tokens` RLS is enabled with service-role grants and no public policies in the inspected migration.
- Anonymous token-refresh smoke test returned HTTP 403 with `FORBIDDEN`.
- Targeted frontend secret scan found no service-role, Mollie secret, Resend secret, encryption key, or private bearer token in customer source.
- Mollie logs inspected in source contain operational ids/statuses and no token logging pattern was found.
- The current live row remains plaintext until the compatible reader/writer functions are deployed and reauthorization is completed.

## NEEDS USER ACTION

1. Test service-role checkout refresh, €5.00 checkout, and webhook verification against the deployed functions.
2. Complete one Mollie OAuth reauthorization in the browser. This is a user interaction gate; it cannot be automated safely.
3. Verify the new row safely: access token PRESENT/ENCRYPTED, refresh token PRESENT/ENCRYPTED, future bigint expiry, expected organization/profile.
4. Test checkout again with the encrypted row.
5. Revoke old exposed Mollie authorization only after the new connection and checkout are proven.

## EXTERNAL / WAITING

- Mollie OAuth reauthorization and old-token revocation require account-owner/browser action.
- Meta business verification and remaining WhatsApp template approvals remain external dependencies per project documentation.
- Final legal/company information and high-resolution branding remain external/content decisions if still required.

## NON-BLOCKING TECH DEBT

- The token encryption format has no explicit prefix; the compatibility reader identifies the AES-GCM shape by its 12-byte IV and authenticated payload. A future version may add a versioned prefix through a controlled migration.
- `mollie-token-refresh` uses exact service-role-key comparison. A future internal function identity mechanism may replace this if the platform offers one without exposing credentials.
- Historical token rows remain plaintext until reauthorization; do not migrate them blindly.
- The Lovable admin export is not production-ready: it still imports `mock-data`, contains preview states, and has demo-login text. The active root admin remains the functional source.

## FUTURE FEATURES

- Discounts
- Webshop shipping
- Loyalty program
- Further admin UI migration

## GO-LIVE VERDICT

Customer booking/payment is already proven by two real €5 transactions and the financial contract is unchanged. This hardening patch is locally tested but is **not yet production-ready to claim complete** until the specifically listed Edge Functions are deployed, the existing plaintext row is verified through checkout, and the owner completes one final Mollie reauthorization to create encrypted tokens. No customer frontend deployment is required for this hardening task.
