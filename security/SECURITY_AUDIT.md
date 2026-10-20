# BarberFlow Security Audit

Read-only repository audit. No source, database, secret, deployment, or payment changes were made.

## Executive Summary

The strongest confirmed issues are OAuth-state replay/expiry enforcement, an unauthenticated booking-summary wrapper whose protection depends entirely on its RPC, plaintext cancellation-token response compatibility, and missing explicit Vercel security headers. The active Mollie checkout constructs the customer amount from server-side service data and hardcodes the gross application fee. Stripe signature verification, admin RPC grants, service-role-only Mollie refresh, Turnstile verification, and database slot uniqueness are present in source.

Live deployment parity, live RLS, live Auth configuration, and live RPC definitions remain runtime-unknown unless queried in Supabase/Vercel.

## Finding Index

| ID | Title | Severity | Confidence | Status |
|---|---|---:|---:|---|
| FINDING-001 | OAuth state is replayable and callback ignores TTL | High / P1 | High | Confirmed |
| FINDING-002 | Booking summary relies on booking UUID/RPC mediation | Medium / P2 | High | Confirmed wrapper; RPC runtime unknown |
| FINDING-003 | Cancellation token remains in hold response | Medium / P2 | High | Confirmed |
| FINDING-004 | Explicit web security headers are absent from Vercel config | Medium / P2 | High | Confirmed in config |
| FINDING-005 | Mollie webhook has no Edge-level duplicate gate | Low / P3 | High | Confirmed; RPC is idempotency boundary |
| FINDING-006 | Password reset does not explicitly revoke other sessions | Medium / P2 | High | Confirmed omission; provider behavior unknown |

## Findings

### [P1] FINDING-001: OAuth state is not single-use and expiry is not checked

**Severity:** High  
**Confidence:** High  
**Status:** Confirmed

**Attack path:** OAuth connect generates state -> stores it in the shared `mollie_tokens` row -> callback compares the supplied state -> callback exchanges the code and writes tokens -> callback leaves the pending state unchanged. A state value can be replayed while still stored; the callback does not validate the stored expiry.

**Evidence:** `supabase/functions/mollie-oauth-connect/index.ts:11-25`, function handler: `Deno.serve`; random state is stored as `access_token` with `expires_at` ten minutes in the future. `supabase/functions/mollie-oauth-callback/index.ts:14-41`, function handler: `Deno.serve`; callback selects only `access_token`, compares it, and never checks `expires_at` or deletes/consumes the row.

**Exploitability:** Requires obtaining a valid OAuth callback URL/state and a code accepted by Mollie. The repository confirms replay protection is incomplete; exact practical replay window depends on Mollie code/state behavior and is runtime-unknown.

**Business impact:** Repeated authorization callback processing could overwrite the stored Mollie connection or create repeated token writes.

**Root cause:** Pending state is stored in a mutable singleton row and treated as a comparison value, not a one-time record with enforced expiry.

**Fix strategy:** Store a hashed/state record with created/expiry timestamps, atomically consume it in the callback, reject expired rows, and delete or mark consumed before token persistence. Preserve the current browser callback contract.

**Regression test:** First valid callback succeeds; same state/callback replay fails; callback after TTL fails; a parallel double callback allows only one consume operation.

### [P2] FINDING-002: Booking summary has no Edge-level authorization beyond booking UUID

**Severity:** Medium  
**Confidence:** High  
**Status:** Confirmed wrapper; RPC authorization is runtime-unknown

**Attack path:** Caller posts any `booking_id` to `get-booking-summary` -> function validates only presence -> service-role RPC `wp5_get_booking_summary` executes -> returned data depends on RPC implementation.

**Evidence:** `supabase/functions/get-booking-summary/index.ts:5-10`, handler `Deno.serve`; accepts `booking_id` and calls `wp5_get_booking_summary` without Auth, cancellation token, or ownership proof. RPC source is `supabase/migrations/20260711050000_wp5_reviews_pwa.sql:158-170`.

**Exploitability:** UUID guessing/enumeration is difficult but is not authorization. Whether the RPC intentionally returns only safe public summary fields must be confirmed against the live function definition and test data.

**Business impact:** If the RPC returns customer-identifying or booking-sensitive data for arbitrary UUIDs, a guessed/obtained booking id becomes an IDOR/BOLA read path.

**Root cause:** The Edge wrapper treats a UUID as the only capability.

**Fix strategy:** Require a signed management token or authenticated ownership check in the RPC/function, and return only the minimum public summary.

**Regression test:** Customer A cannot retrieve B’s summary with B’s UUID; valid management token retrieves only its booking; random UUID returns a safe denial/not-found response.

### [P2] FINDING-003: Plaintext cancellation token is returned to the browser

**Severity:** Medium  
**Confidence:** High  
**Status:** Confirmed

**Attack path:** Booking hold calls the RPC -> RPC returns `cancel_token` -> Edge Function encrypts a copy into delivery storage but returns the original RPC payload to the browser for legacy compatibility.

**Evidence:** `supabase/functions/create-booking-hold/index.ts:61-82`, handler `Deno.serve`; encrypted storage occurs at `:68-75`, then `return json(data, data.status ?? 200)` returns the RPC payload. The RPC includes `cancel_token` in `supabase/migrations/20260710030000_wp3_admin_dashboard.sql:142` and equivalent later booking-hold migrations.

**Exploitability:** Requires HTTPS interception, browser compromise/XSS, client-side logging, or a compromised frontend runtime. Ordinary network traffic is protected by TLS, but plaintext exists in the response and browser memory.

**Business impact:** Possession of the token can authorize cancellation/rescheduling according to the token RPCs.

**Root cause:** Backward-compatible frontend contract remains active after server-side delivery storage was added.

**Fix strategy:** Migrate all live clients to server-owned delivery, then remove the token from the HTTP response and ensure confirmation delivery is the only plaintext-in-memory boundary.

**Regression test:** Hold response contains no cancellation token; confirmation still contains a valid management link; cancellation validates against the permanent hash.

### [P2] FINDING-004: Explicit security headers are absent from Vercel configuration

**Severity:** Medium  
**Confidence:** High  
**Status:** Confirmed in local config; runtime headers unknown

**Attack path:** Both Vercel configurations define rewrites only -> no repository-configured CSP, HSTS, X-Frame-Options, or X-Content-Type-Options is applied by these files. A browser may therefore lack defense-in-depth headers unless platform defaults or another proxy supplies them.

**Evidence:** Root `vercel.json` contains only `rewrites`; customer `RW Cutzz Booking & Shop/vercel.json` contains only the Mollie callback rewrite. No `headers` block or CSP directive exists in either file.

**Exploitability:** Clickjacking/MIME-sniffing and script-policy defenses depend on external platform defaults; the live response headers were not queried.

**Business impact:** Reduced browser hardening and potentially increased impact of frontend injection or framing attacks.

**Root cause:** Security headers are not declared in repository deployment configuration.

**Fix strategy:** Add narrowly scoped headers after checking required external assets, OAuth redirects, fonts, Supabase, Mollie, Turnstile, Stripe, and analytics origins. Start with HSTS after HTTPS/DNS is confirmed, X-Content-Type-Options, frame policy, and a tested CSP.

**Regression test:** Inspect production headers and run customer/admin smoke tests under the deployed CSP at all required routes.

### [P3] FINDING-005: Mollie webhook lacks an Edge-level duplicate-delivery gate

**Severity:** Low  
**Confidence:** High  
**Status:** Confirmed Edge behavior; database idempotency dependency

**Attack path:** Caller submits a valid-looking `tr_...` id -> webhook fetches Mollie -> local payment is found -> `wp_mollie_process_payment` is called on every delivery. There is no direct processed-event table check in the Edge Function.

**Evidence:** `supabase/functions/mollie-webhook/index.ts:8-40`; payment lookup and RPC call occur for every accepted request. The RPC locks the payment with `FOR UPDATE` and returns `already_confirmed` for an already-settled booking in `supabase/migrations/20260809000000_mollie_integration.sql:334-397`.

**Exploitability:** A caller can replay delivery attempts, but cannot substitute the Mollie payment response with request-body fields. The database RPC is the effective idempotency boundary.

**Business impact:** Extra provider lookups and processing load; confirmation sending is additionally guarded by `message_log` (`mollie-webhook/index.ts:86-94`).

**Root cause:** Mollie webhook provider callbacks are not persisted as unique events at the Edge wrapper.

**Fix strategy:** Keep the Mollie verification, then use a unique provider/payment event record or a fully atomic payment-state RPC before side effects.

**Regression test:** Two concurrent identical webhook deliveries produce one state transition, one confirmation, and no duplicate refund.

### [P2] FINDING-006: Password reset does not explicitly revoke other sessions

**Severity:** Medium  
**Confidence:** High for omission; Low for resulting provider behavior
**Status:** Confirmed omission; runtime provider behavior unknown

**Attack path:** Admin uses reset route -> handler calls `supabase.auth.updateUser({ password })` -> handler redirects to `/admin` without an explicit sign-out-all/refresh-session operation.

**Evidence:** `src/main.tsx:334-352`, reset handler. No `signOut({ scope: "others" })` or equivalent appears in the handler.

**Exploitability:** Depends on Supabase Auth’s configured password-change session policy and whether an old refresh token remains valid. This cannot be concluded from frontend source.

**Business impact:** A stolen prior session may remain usable longer than intended after password reset.

**Root cause:** Password update and session revocation are treated as separate provider behavior, with no explicit project-side policy.

**Fix strategy:** Confirm Supabase semantics, then explicitly revoke other sessions server-side or use the supported session scope if required; preserve the current recovery session.

**Regression test:** Reset password, verify current session behavior, verify old session cannot refresh/access protected admin routes.

## Attack Path Audits

### AUDIT 1 — OAuth replay attack

**Confirmed exploitable from source:** state is random and stored, but callback compares only the stored token and does not enforce `expires_at` or consume/delete state (`mollie-oauth-connect/index.ts:11-25`; `mollie-oauth-callback/index.ts:14-41`). Practical expired-state acceptance and Mollie authorization-code reuse are runtime-dependent.

### AUDIT 2 — BOLA/IDOR on bookings

- `get-booking-summary`: no Auth/token check in the Edge wrapper (`get-booking-summary/index.ts:5-10`); RPC controls returned data (`wp5_get_booking_summary`, migration `20260711050000_wp5_reviews_pwa.sql:158-170`). **Severity P1/P2; confidence high for wrapper weakness, runtime unknown for RPC exposure.**
- `cancel-booking`: obtains Auth user id and passes both `p_auth_user_id` and cancellation token to `wp2_prepare_cancel` (`cancel-booking/index.ts:13-23`). The RPC is the ownership/token boundary. **No direct BOLA proven from wrapper.**
- `reschedule-booking`: same pattern with `wp2_reschedule_booking` (`reschedule-booking/index.ts:11-21`). **No direct BOLA proven from wrapper.**
- `account-data`: requires an authenticated user and passes that id to account/order/review RPCs (`account-data/index.ts:8-16`). **Confirmed ownership binding in wrapper.**

### AUDIT 3 — Payment amount manipulation

**Not exploitable from inspected source:** body fields are only booking/service UUIDs (`create-mollie-checkout/index.ts:28-34`). The RPC receives those identifiers and payment mode (`:41-45`); the amount is read from active service `deposit_amount` (`:70-88`), and application fee is literal `"0.61"` (`:93-96`). The fee/amount RPC calculation is server-side in `20260822000000_mollie_application_fee_gross.sql:93-103,110-113`. A malicious caller can select an existing valid service/booking id, but cannot submit a cents amount or fee directly.

### AUDIT 4 — Webhook replay

**Cannot confirm payment without Mollie verification:** request id is only a candidate (`mollie-webhook/index.ts:66-74`); the function fetches the authoritative Mollie payment (`:17-23`), matches local payment and amount (`:24-33`), then calls the RPC (`:35-40`). Duplicate delivery is possible but handled by payment locking/state and confirmation guards (`wp_mollie_process_payment`, `20260809000000_mollie_integration.sql:348-397`; `mollie-webhook/index.ts:86-94`).

### AUDIT 5 — Stripe webhook bypass

**Not exploitable from source:** missing signature/config returns 400; raw body is verified by `stripe.webhooks.constructEventAsync` (`supabase/functions/stripe-webhook/index.ts:8-20`). The Stripe client is constructed by `stripeClient()` from `_shared/stripe.ts:11-17`; no bypass branch was found.

### AUDIT 6 — RLS/RPC bypass

**Not supported by migration grants:** admin RPCs are revoked from `public, anon, authenticated` and granted to `service_role` (`supabase/migrations/20260710030000_wp3_admin_dashboard.sql:520-546`). Edge admin functions use `requireAdmin` before service-role access. Live grants are **runtime-unknown**.

### AUDIT 7 — Role escalation

**No repository evidence of customer self-escalation:** role checks read `app_metadata`/`raw_app_meta_data` (`wp0_schema_auth_security.sql:193-199`; `wp3_admin_dashboard.sql:21-30`). The inspected migrations do not expose an Auth API call that lets a customer write app metadata; the new-user trigger copies normal user metadata fields only (`wp0_schema_auth_security.sql:201-231`). Live Supabase Auth policy/dashboard configuration is **runtime-unknown**.

### AUDIT 8 — Mollie refresh abuse

**Not supported by source under intended secret configuration:** `mollie-token-refresh` requires the exact bearer equal to `SUPABASE_SERVICE_ROLE_KEY` (`_shared/auth.ts:27-30`; `mollie-token-refresh/index.ts:9-10`). An anon/admin JWT does not satisfy string equality. Remote secret configuration is **runtime-unknown**.

### AUDIT 9 — Slot race condition

**Protected at database level:** `public.bookings(starts_at)` has unique index `uniq_active_slot` (`20260710000000_wp0_schema_auth_security.sql:53-72`); booking insert catches `unique_violation` and returns `SLOT_TAKEN` (`20260710010000_wp1_booking_flow.sql:158-194`). Service row selection also uses `FOR UPDATE` (`:73-79`). No advisory lock is present in the inspected RPC.

### AUDIT 10 — Account recovery/session revocation

**Confirmed missing explicit revocation:** reset calls `updateUser({ password })` and redirects (`src/main.tsx:334-352`), with no sign-out-other-sessions call. Whether Supabase automatically invalidates other sessions is **runtime-unknown**.

### AUDIT 11 — Internal function abuse

**Protected by shared secret:** `send-email` and `send-whatsapp` call `requireInternal` (`send-email/index.ts:5-8`; `send-whatsapp/index.ts:5-8`), which compares the `x-internal-secret` header to `Deno.env.get("INTERNAL_FUNCTION_SECRET")` (`_shared/auth.ts:22-25`). The comparison is ordinary string equality, not constant-time. `send-broadcast` instead uses `requireAdmin` (`send-broadcast/index.ts:8-12`). An attacker without the secret cannot pass the local check; secret presence/rotation and deployed parity are runtime-unknown.

### AUDIT 12 — CORS

**Not wildcard/mis-reflecting:** `corsHeaders` returns the request origin only when it is in `allowedOrigins`; otherwise it returns `"null"` (`supabase/functions/_shared/http.ts:1-20`). No `*` path exists in this helper. Credentialed behavior depends on browser/server headers and deployed parity, which are runtime-unknown.

### AUDIT 13 — Token/PII logs

**No confirmed direct leak in inspected operational logs:** refresh logs only skip/errors and Mollie status/body (`mollie-token-refresh/index.ts:29,49,84-85`); checkout logs statuses/branch markers and HTTP response status (`create-mollie-checkout/index.ts:19-20,31,37-48,99,183-188`); webhook logs payment id and missing-delivery booking id (`mollie-webhook/index.ts:15,120`); booking hold logs a received marker (`create-booking-hold/index.ts:32`). No access token, refresh token, client secret, cancellation token, email, phone, or IBAN is directly logged by these expressions. Note: full upstream error bodies are logged by refresh/checkout and generic `console.error(error)` exists elsewhere; sanitized logging remains a hardening follow-up.

### AUDIT 14 — Booking without payment

**Not supported for Mollie path:** webhook must first fetch and verify Mollie status/amount, then `wp_mollie_process_payment` changes a pending payment to paid and confirms a pending/superseded booking (`mollie-webhook/index.ts:17-40`; `20260809000000_mollie_integration.sql:383-407`). If the booking is already terminal/conflicted, the RPC returns/refunds rather than silently confirming (`:399-413`). Other credit/legacy paths are separate and must not be conflated with Mollie payment confirmation.

### AUDIT 15 — Internal checkout-to-refresh call

**Confirmed:** `create-mollie-checkout` reads `SUPABASE_SERVICE_ROLE_KEY` and sends `Authorization: Bearer ${serviceRoleKey}` to the refresh function (`supabase/functions/create-mollie-checkout/index.ts:194-203`). The browser cannot obtain this key through `RW Cutzz Booking & Shop/src/lib/api/client.ts`. Interception/replay of HTTPS traffic is outside repository proof; server-side key exposure or a compromised Edge runtime would be required. The refresh function itself rechecks the exact key (`mollie-token-refresh/index.ts:9-10`).

## Runtime-Unknown Items

- Live function source/version, remote secrets, deployed config, Vercel headers, live RLS/grants, live RPC definitions, Supabase Auth session invalidation semantics, and actual provider replay behavior were not queried.
- These unknowns do not override the source-confirmed findings above.
