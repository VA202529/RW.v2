# BarberFlow Security Remediation Plan

Read-only plan. No remediation is implemented by this document.

## Phase 1 — Immediate (before next customer)

There is no source-confirmed P0 payment-bypass finding in this audit. The Mollie amount and application fee are server-controlled, and Mollie payment verification precedes settlement. Confirm live deployment/RPC parity before classifying production readiness.

## Phase 2 — This week

### FINDING-001 — Make OAuth state expiring and single-use

- **Files:** `supabase/functions/mollie-oauth-connect/index.ts`, `supabase/functions/mollie-oauth-callback/index.ts`, and a new migration/table or isolated state-storage patch if needed.
- **Minimal fix:** Store a hash/state id with `created_at`, `expires_at`, and consumed marker; callback atomically consumes it, rejects expired/consumed state, then exchanges the code.
- **Test:** Valid state once succeeds; replay, expired state, and concurrent replay fail.
- **Risk if deferred:** OAuth connection state can be replayed and token writes can repeat.

### AUDIT 15 — Verify deployed internal refresh authorization

- **Files:** `supabase/functions/create-mollie-checkout/index.ts`, `supabase/functions/mollie-token-refresh/index.ts` only if deployed parity differs.
- **Minimal fix:** Preserve service-role bearer propagation and exact service-role verification; verify production secret/configuration without exposing it.
- **Test:** anon JWT and admin JWT receive 403; server-side checkout refresh succeeds.
- **Risk if deferred:** A stale deployment or wrong secret could block checkout or weaken refresh authorization.

### AUDIT 6/7 — Confirm live RPC grants and admin metadata controls

- **Files:** production metadata/configuration first; no local source change until drift is proven.
- **Minimal fix:** Keep admin RPC execute grants service-role-only and keep `app_role` assignment restricted to trusted Auth-admin procedures.
- **Test:** authenticated customer REST RPC calls fail; admin Edge calls succeed; customer cannot mutate app metadata.
- **Risk if deferred:** A live grant/config drift could enable admin data access or role escalation.

## Phase 3 — This sprint

### FINDING-002 — Add booking-summary authorization/capability mediation

- **Files:** `supabase/functions/get-booking-summary/index.ts`, `supabase/migrations/20260711050000_wp5_reviews_pwa.sql`.
- **Minimal fix:** Require a signed management capability or verified customer ownership in the RPC; return minimal summary fields.
- **Test:** cross-customer UUID access fails; valid booking capability succeeds.
- **Risk if deferred:** Guessing/obtaining a booking UUID may expose summary data if the RPC is permissive.

### FINDING-003 — Remove cancellation token from hold response after client migration

- **Files:** `supabase/functions/create-booking-hold/index.ts`, the booking RPC migration(s), and customer client only after compatibility review.
- **Minimal fix:** Keep encrypted delivery storage; stop returning `cancel_token` once all production clients use server-owned delivery.
- **Test:** response has no plaintext token; confirmation link and cancellation hash flow remain valid.
- **Risk if deferred:** Browser logs/XSS/client compromise can obtain a cancellation capability.

### FINDING-006 / AUDIT 10 — Define password-reset session revocation policy

- **Files:** `src/main.tsx`; possibly server/admin auth configuration if required by Supabase semantics.
- **Minimal fix:** Confirm provider behavior, then explicitly revoke other sessions while preserving the recovery session if the security policy requires it.
- **Test:** old session cannot refresh/access admin after reset; current recovery session completes normally.
- **Risk if deferred:** Stolen old sessions may remain active.

### FINDING-005 / AUDIT 4 — Strengthen Mollie webhook idempotency

- **Files:** `supabase/functions/mollie-webhook/index.ts`, `supabase/migrations/20260809000000_mollie_integration.sql` or a new isolated migration.
- **Minimal fix:** Retain Mollie API verification, then atomically record/lock provider event/payment state before side effects; keep refund conflict logic.
- **Test:** duplicate and concurrent deliveries create one state transition, one confirmation, and no duplicate refund.
- **Risk if deferred:** Replays consume resources and rely on RPC/email guards for duplicate suppression.

## Phase 4 — Backlog

### FINDING-004 — Add tested browser security headers

- **Files:** `vercel.json`, `RW Cutzz Booking & Shop/vercel.json`.
- **Minimal fix:** Add HSTS after HTTPS is confirmed, `X-Content-Type-Options: nosniff`, a frame policy, and a CSP tested against Supabase/Mollie/Turnstile/Stripe/fonts/assets.
- **Test:** inspect deployed headers and run all customer/admin routes under CSP with no blocked required resources.
- **Risk if deferred:** Reduced defense-in-depth against clickjacking, MIME sniffing, and script injection.

### AUDIT 11/13 — Sanitize operational error logging

- **Files:** `supabase/functions/mollie-token-refresh/index.ts`, `create-mollie-checkout/index.ts`, `mollie-webhook/index.ts`, `stripe-webhook/index.ts`, and other generic error-log sites after inventory.
- **Minimal fix:** Log status/code/branch identifiers only; never log token, secret, authorization header, raw customer payload, or full upstream body when it may contain sensitive data.
- **Test:** static scan and controlled error fixtures contain no credentials/PII.
- **Risk if deferred:** Provider/error serialization could leak sensitive data into logs.

### AUDIT 9 — Keep database slot constraint as regression lock

- **Files:** `supabase/migrations/20260710000000_wp0_schema_auth_security.sql`, booking-hold RPC migrations.
- **Minimal fix:** No immediate code change; preserve `uniq_active_slot` and the unique-violation handling. Add a concurrent booking integration test.
- **Test:** two simultaneous holds for one start time yield one booking and one `SLOT_TAKEN`.
- **Risk if deferred:** Future schema/RPC edits could remove the race-condition protection unnoticed.

## Deployment and rollback guardrails

- Deploy only functions/files changed by a reviewed remediation.
- Apply database changes as new isolated migrations; do not rewrite historical migrations.
- Verify live metadata and function versions before and after deployment.
- Do not rotate Mollie tokens or change customer frontend deployment as part of these documentation-only findings.
- Roll back by reverting the specific staged function/config/migration deployment using the project’s approved release procedure; never use destructive Git reset/clean/restore operations.

## External/runtime verification still required

Confirm live Vercel security headers, Supabase RLS/grants, Auth session revocation semantics, deployed Edge Function source, secret presence, RPC definitions, and provider webhook replay behavior before marking the relevant findings closed.
