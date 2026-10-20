# BarberFlow Security Threat Model

Source basis: `security/SECURITY_SYSTEM_MAP.md`, `security/SECURITY_AUDIT.md`, and `security/SECURITY_REMEDIATION_PLAN.md`. This is a documentation-only threat model; no source, database, secret, deployment, or payment changes were made.

## 1. Assets

| Asset | Classification | Storage / access |
|---|---|---|
| Bookings and booking state | Sensitive | Supabase `bookings`; service-role Edge Functions, authorized customer RPCs, and admin RPCs. |
| Customer PII: name, email, phone, IBAN visible in Mollie | Confidential | Supabase customer/payment records and trusted provider systems; customer-own/account paths and admins. IBAN handling in Mollie is external/provider-side; repository storage/access is not confirmed. |
| Admin accounts and credentials | Confidential | Supabase Auth and admin browser session; admin only. |
| Mollie OAuth access/refresh tokens and client secret | Confidential | `mollie_tokens` and Supabase secrets; service-role Edge Functions and Mollie OAuth code. |
| Payment state and financial records | Sensitive | Supabase `payments`, invoices, booking/order RPCs; service-role backend and admin functions. |
| Cancellation/management tokens | Confidential | Permanent booking hash in Supabase; temporary encrypted delivery row; plaintext can still be returned to the browser for compatibility. |
| Platform fee accounting (`application_fee_cents`) | Sensitive | Supabase payment/invoice records and admin reporting functions. |
| Webshop orders and product data | Sensitive | Supabase orders/products/order-items; customer-own and admin paths, with service-role mutations. |
| Internal secrets (`INTERNAL_FUNCTION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`) | Confidential | Supabase Edge Function environment; internal/service-role calls only. |
| Admin session tokens | Confidential | Browser/Supabase Auth session storage and Auth provider; admin frontend/backend authorization boundary. |

## 2. Actors and Trust Levels

| Actor | Trust level | What they can do |
|---|---|---|
| Anonymous visitor | Zero | Public pages and explicitly public functions only. |
| Customer (authenticated) | Low | Own bookings/orders/account data through Auth-bound RPCs; may use customer capabilities. |
| Admin/barber | Medium | All bookings, services, availability, customers, webshop administration, statistics and invoices through `requireAdmin`. |
| Geheel Digitaal/platform | High | Platform invoices, application-fee accounting and Mollie OAuth app operations. |
| Mollie | External trusted | Receives payment requests and sends provider callbacks; webhook still verifies payment through Mollie API. |
| Stripe | External trusted | Receives order/legacy payment requests and sends signed webhooks. |
| Meta | External semi-trusted | WhatsApp webhook integration; complete runtime signature status remains an audit unknown. |
| Resend | External trusted | Sends transactional and broadcast email. |
| Internal cron jobs | Internal | Expiry and due-email jobs such as `expire-pending-*` and `send-due-emails`. |

## 3. Trust Boundaries

| Boundary | Validation | Failure behavior |
|---|---|---|
| Browser -> Supabase Edge Function (anon/customer JWT) | Function-specific Auth, signed capability, UUID validation, Turnstile, or RPC checks. | Function returns 4xx/5xx or safe ignored result; exact behavior is function-specific. |
| Admin browser -> Edge Function (admin JWT) | `requireAdmin`: Supabase Auth `getUser` then `wp3_is_admin_user`. | Missing/invalid/non-admin user returns forbidden/null path. |
| Edge Function -> database (service-role) | Service client and service-role-only RPC/table grants. | Database/RPC error is returned as safe server error or function-specific failure. Live grants remain runtime-unknown. |
| Edge Function -> Mollie API (OAuth Bearer) | Stored token compatibility reader, Mollie API response verification, mode/currency/amount checks. | Checkout fails; webhook returns processed false/acknowledgement and logs reconciliation error. |
| Mollie -> `mollie-webhook` | Candidate payment id is fetched from Mollie; local payment id, provider, mode, currency and amount must match. No HMAC shared secret is used. | Invalid/unmatched request is ignored or processed false; HTTP acknowledgement behavior is provider-driven. |
| Edge Function -> Stripe API (secret key) | Server-side Stripe secret; webhook uses raw body plus `Stripe-Signature` and `constructEventAsync`. | Missing config/signature or failed verification returns HTTP 400. |
| Stripe -> `stripe-webhook` | `stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret)`. | `BAD_SIGNATURE` HTTP 400; duplicate event RPC returns replay acknowledgement. |
| Meta -> `meta-webhook` | Provider/signature path exists but complete verification is not confirmed by the supplied source documents. | Runtime behavior is unknown. |
| Internal function boundary | `requireInternal` compares `x-internal-secret` to `INTERNAL_FUNCTION_SECRET`. | Missing/mismatched secret returns forbidden. |
| Vercel -> Supabase | HTTPS, browser anon key, Edge Function CORS allowlist and function-specific checks. | Unlisted origin receives `Access-Control-Allow-Origin: null`; browser blocks disallowed cross-origin use. |

## 4. Threat Matrix — STRIDE + OWASP

### FINDING-001 — OAuth state replay

**STRIDE:** Spoofing, Tampering  
**OWASP:** A07 Identification and Authentication Failures  
**Abuse path:** Attacker obtains a valid OAuth callback URL/state, replays the state, and may cause another token exchange/write.  
**Existing controls:** Random state generation and stored state comparison.  
**Missing controls:** Callback TTL enforcement, atomic single-use consumption, deletion/consumed marker.  
**Residual risk after fix:** Low.

### FINDING-002 — Booking summary BOLA/IDOR

**STRIDE:** Information Disclosure  
**OWASP:** A01 Broken Access Control; API3 BOLA  
**Abuse path:** Attacker guesses or obtains a booking UUID, calls `get-booking-summary`, and relies on the RPC’s returned fields.  
**Existing controls:** UUID format/entropy and RPC boundary.  
**Missing controls:** Explicit ownership or signed capability verification in the Edge wrapper/RPC contract.  
**Residual risk after fix:** Low.

### FINDING-003 — Cancellation token plaintext exposure

**STRIDE:** Information Disclosure, Elevation of Privilege  
**OWASP:** A02 Cryptographic Failures  
**Abuse path:** XSS, client-side log scraping, or a compromised transport/client obtains the hold-response token and uses it to cancel/manage a booking.  
**Existing controls:** HTTPS in transit and encrypted server-side delivery copy.  
**Missing controls:** Removal of plaintext token from HTTP response after client migration.  
**Residual risk after fix:** Low.

### FINDING-004 — Missing security headers

**STRIDE:** Tampering, Spoofing  
**OWASP:** A05 Security Misconfiguration  
**Abuse path:** Clickjacking or browser-side injection has less defense-in-depth because CSP, frame policy, HSTS, and MIME protection are not declared in either Vercel config.  
**Existing controls:** None confirmed in repository Vercel config; runtime defaults unknown.  
**Missing controls:** `X-Frame-Options`/frame policy, CSP, HSTS, and `X-Content-Type-Options`.  
**Residual risk after fix:** Low.

### FINDING-005 — Webhook idempotency

**STRIDE:** Tampering  
**OWASP:** A10 Server-Side Request Forgery / business-logic abuse  
**Abuse path:** Duplicate provider delivery causes repeated Mollie lookups and RPC entry before the database state guard.  
**Existing controls:** Payment row lock/state handling and `message_log` confirmation deduplication.  
**Missing controls:** Edge-level unique webhook event record.  
**Residual risk after fix:** Very low.

### FINDING-006 — Password reset without explicit other-session revocation

**STRIDE:** Elevation of Privilege  
**OWASP:** A07 Identification and Authentication Failures  
**Abuse path:** A stolen admin session remains usable after password reset if the provider does not revoke it automatically.  
**Existing controls:** Supabase Auth; provider behavior is not confirmed from source.  
**Missing controls:** Explicit other-session revocation policy/operation.  
**Residual risk after fix:** Low.

## 5. Business Logic Threats

| Threat | Finding | Likelihood | Impact | Control |
|---|---|---:|---:|---|
| Book slot without paying | None confirmed | Low | High | Mollie API verification, exact amount check, and `wp_mollie_process_payment` before confirmation. |
| Manipulate deposit amount | None confirmed | Low | High | Checkout reads server-side service `deposit_amount`. |
| Steal platform fee | None confirmed | Low | High | `applicationFee` is hardcoded server-side at `0.61`; accounting RPC calculates fee fields server-side. |
| Cancel competitor booking | FINDING-002/003 | Medium | Medium | UUID/cancellation capability mediation; plaintext response and summary authorization remain gaps. |
| Enumerate customer bookings | FINDING-002 | Medium | Medium | UUID is difficult to guess but not an authorization control. |
| OAuth token hijacking | FINDING-001 | Low | High | Random state comparison exists; replay/expiry controls are incomplete. |
| Admin account takeover | FINDING-006 | Low | Critical | Password reset exists; explicit other-session revocation and provider semantics remain unconfirmed. |

## 6. Existing Controls (Confirmed Working)

- **Payment amount:** checkout derives amount from database service data; browser cannot submit cents directly.
- **`applicationFee`:** payment body uses literal `"0.61"`; browser cannot alter it.
- **Stripe webhook:** `Stripe-Signature` is verified before event processing.
- **Admin RPC access:** admin RPCs are revoked from `anon`/`authenticated` and granted to `service_role` in migration evidence.
- **Slot double-booking:** unique booking-slot constraint plus transactional RPC handling and `FOR UPDATE`.
- **Mollie refresh privilege:** exact service-role bearer required; anon/admin JWTs do not satisfy string equality.
- **CORS:** explicit allowlist, no wildcard, and no arbitrary origin reflection.
- **Direct PII/token logging:** no confirmed direct credential/PII expressions in the audited operational logs.
- **Mollie payment verification:** webhook fetches the provider payment before local confirmation.
- **Internal function access:** `INTERNAL_FUNCTION_SECRET` header comparison required for internal-only functions.

## 7. Residual and Runtime-Unknown Risks

| Risk | Why unknown | How to verify |
|---|---|---|
| Live RLS policies | Repository migrations may differ from deployed database. | Query production `pg_policies`, table privileges, and RLS metadata. |
| Live admin RPC grants | Migration state is not proof of live grants. | Query production routine privileges and definitions. |
| Deployed function versions | Local source may differ from deployed bundle. | Check Supabase function deployment versions/timestamps. |
| Supabase Auth session invalidation on password change | Provider behavior is not defined by frontend source. | Test in staging with current and old sessions. |
| Live Vercel security headers | Config does not prove runtime response headers. | `curl -I` production customer/admin URLs. |
| Meta webhook signature | Not fully audited in the supplied evidence set. | Read and test `meta-webhook/index.ts` against provider signature contract. |
| Mollie webhook HMAC | Mollie path uses payment API verification rather than HMAC. | Confirm this is accepted by the Mollie integration contract and monitor replay behavior. |

## 8. Priority Justification

### P1 — FINDING-001

OAuth state affects platform connection integrity. Replay could overwrite Mollie token state; the fix is contained to OAuth state persistence/callback handling and possibly a new migration.

### P2 — FINDING-002

Booking-summary BOLA is medium severity because UUID randomization reduces casual enumeration, but UUID possession is not ownership proof.

### P2 — FINDING-003

The cancellation token is capability-bearing. Exploitation requires a client compromise, XSS, logging exposure, or interception; remediation requires client compatibility coordination.

### P2 — FINDING-004

Security headers are defense-in-depth. No direct exploit is proven by repository source, but the missing declarations reduce browser hardening.

### P2 — FINDING-006

Session persistence after password reset matters if an admin session is stolen. The actual Supabase provider behavior remains unconfirmed.

### P3 — FINDING-005

The existing payment lock and message-log guards provide effective duplicate protection; an Edge-level event gate is an additional defense.

## 9. Implementation Sequence

### Phase A — This week

FINDING-001 only:

- Add concurrency-safe OAuth state with TTL and atomic consumption.
- Use a new migration/state table if needed; do not rewrite historical migrations.
- Verify parallel callback, expired-state, and replay tests.

### Phase B — After Phase A

Address FINDING-002, FINDING-003, and FINDING-006:

- FINDING-002: add RPC/capability authorization for booking summaries.
- FINDING-003: remove token from hold response after all clients use server-owned delivery.
- FINDING-006: confirm session policy and implement explicit revocation if required.

### Phase C — After Phase B

Address FINDING-004 with tested headers in both Vercel configurations, including CSP validation against required origins/assets.

### Phase D — Backlog

Add an Edge-level idempotency gate for `mollie-webhook` while preserving provider payment verification and payment RPC locking.

## 10. Out of Scope / Closed from Source

The following were audited and found not exploitable from the available source evidence: payment amount manipulation, `applicationFee` manipulation, Stripe webhook forgery without the signature secret, direct admin RPC bypass via migration grants, slot race bypass, Mollie refresh privilege bypass, wildcard/arbitrary-reflection CORS, and direct credential logging in the audited operational logs.

These conclusions must be revisited if live deployment, database grants, secrets, or function versions differ from the repository evidence.
