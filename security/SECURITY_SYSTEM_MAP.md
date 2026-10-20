# RW CUTZZ Security System Map

Status: read-only repository discovery, 23 August 2026

## Scope and evidence rules

This map describes the code and migration files present in the workspace. Every material conclusion below names the relevant file and function or route. A deployment, remote database schema, remote secret value, and runtime behavior are not inferred from local source. Where the repository does not prove a fact, it is marked **Unknown - no repository evidence found.** Secret values and token values are intentionally omitted.

## 1. Repository structure

Workspace: `C:\Users\idkip\Downloads\rwflow`

Important top-level areas:

- Root admin frontend: `src/`, entrypoint `src/main.tsx`, styles in `src/styles.css`, manual navigation in `src/lib/nav.ts`.
- Customer frontend: `RW Cutzz Booking & Shop/src/`, with its own Vite/TanStack Router application and customer API client in `RW Cutzz Booking & Shop/src/lib/api/client.ts`.
- Backend: `supabase/functions/` and `supabase/migrations/`.
- Deployment/config: `supabase/config.toml`, root `vercel.json`, root `.vercel/project.json`, customer `.vercel/project.json` if present.
- Tests: root `tests/` and `package.json` script `test: node --test`.

The root package is `barberflow-wp1` and uses Vite 5, React 18, TypeScript 5, Supabase JS, Stripe, Resend, TanStack-related UI dependencies, Tailwind/PostCSS, and Recharts (`package.json`). Root scripts are `dev`, `build`, and `test`; no root `lint` or `typecheck` script is declared (`package.json`).

The customer app has its own `package.json` and scripts. Its active customer route tree is under `RW Cutzz Booking & Shop/src/routes/`; its API boundary is `RW Cutzz Booking & Shop/src/lib/api/client.ts`. Exact installed/deployed versions are not proven by this document beyond the checked package manifests.

## 2. Active applications and routing

### Customer application

The customer app uses TanStack Router route files. Evidence includes `RW Cutzz Booking & Shop/src/routes/boeken/index.tsx` declaring `/boeken`, `RW Cutzz Booking & Shop/src/routes/annuleer.tsx` declaring `/annuleer`, and the route tree/root wiring in `RW Cutzz Booking & Shop/src/routes/__root.tsx`.

Relevant customer flows:

| Route | Evidence | Role |
|---|---|---|
| `/` | `RW Cutzz Booking & Shop/src/routes/index.tsx` | public homepage |
| `/diensten` | `RW Cutzz Booking & Shop/src/routes/diensten.tsx` | public services |
| `/boeken` | `RW Cutzz Booking & Shop/src/routes/boeken/index.tsx` | booking and deposit checkout |
| `/boeken/succes`, `/boeken/verlopen` | corresponding files under `RW Cutzz Booking & Shop/src/routes/boeken/` | payment outcome |
| `/winkel`, `/winkel/$id`, `/winkel/checkout`, `/winkel/succes`, `/winkel/mislukt` | files under `RW Cutzz Booking & Shop/src/routes/winkel/` | webshop/order flow |
| `/account` | `RW Cutzz Booking & Shop/src/routes/account.tsx` | customer account/session flow |
| `/annuleer` | `RW Cutzz Booking & Shop/src/routes/annuleer.tsx` | token-based booking management |
| `/contact`, `/voorwaarden`, `/privacy`, `/cookies` | corresponding route files | public/legal pages |

### Admin application

The root app uses manual pathname routing, not TanStack Router. `src/main.tsx` defines `normalizePath`, `LOGIN_ROUTE`, `RESET_ROUTE`, `setPath`, and pathname/popstate handling. The admin route navigation list is in `src/lib/nav.ts` and includes `/admin`, `/admin/boekingen`, `/admin/klanten`, `/admin/diensten`, `/admin/webshop`, `/admin/aankondigingen`, `/admin/reviews`, `/admin/beschikbaarheid`, `/admin/statistieken`, and `/admin/facturen`. Login and reset routes are `/admin/login` and `/admin/reset-password` (`src/main.tsx`).

The active admin entrypoint is `src/main.tsx`; the repository also contains `src/pages/`, but no active import from `src/main.tsx` to that legacy tree was found in the route/import search. **Legacy classification: strong evidence, not a deletion recommendation.**

Admin authentication is implemented in `src/main.tsx`: the Supabase client is created from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; login uses `supabase.auth.signInWithPassword`; recovery uses `resetPasswordForEmail` with `https://admin.rwcutzz.com/admin/reset-password`; password reset uses `updateUser({ password })`; the role check reads `user.app_metadata.app_role` and requires `admin`; logout uses Supabase auth sign-out in the active shell. Backend admin functions additionally call `requireAdmin` (`supabase/functions/_shared/auth.ts`).

## 3. Shared boundaries

### Customer API boundary

`RW Cutzz Booking & Shop/src/lib/api/client.ts` centralizes browser-to-backend calls. Its `edgeFunction` helper posts to `${SUPABASE_URL}/functions/v1/${name}` with the public anon key and either the current session token or anon key as bearer token. It calls `get-slots`, `create-booking-hold`, `create-mollie-checkout`, `get-products`, `create-order`, `create-order-checkout`, `get-public-reviews`, account functions, cancellation/rescheduling functions, and review/unsubscribe functions. The browser does not have the server-side service-role credential in this helper.

### Shared Edge Function helpers

- CORS: `supabase/functions/_shared/http.ts`, functions `corsHeaders`, `json`, `noStoreJson`, and `handleOptions`.
- Supabase service client: `supabase/functions/_shared/supabase.ts`, function `serviceClient`.
- Authentication: `supabase/functions/_shared/auth.ts`, functions `authUserId`, `requireAdmin`, `requireInternal`, and `requireServiceRole`.
- Token crypto/compatibility: `supabase/functions/_shared/crypto.ts`, functions `encryptToken`, `decryptToken`, and `readMollieToken`.
- Mollie request helper: `supabase/functions/_shared/mollie.ts`.
- Stripe client: `supabase/functions/_shared/stripe.ts`.
- Email: `supabase/functions/_shared/email.ts` and templates under `supabase/functions/_shared/emails/`.

`requireAdmin` validates the bearer token with Supabase Auth and then calls `wp3_is_admin_user`; `requireInternal` checks `x-internal-secret` against `INTERNAL_FUNCTION_SECRET`; `requireServiceRole` compares the bearer token to `SUPABASE_SERVICE_ROLE_KEY` (`supabase/functions/_shared/auth.ts`).

## 4. Edge Function inventory

The current `supabase/functions/` directory contains these function directories, each with an `index.ts` unless noted otherwise:

`account-data`, `admin-client-data`, `admin-dashboard-data`, `admin-manage-availability`, `admin-manage-orders`, `admin-manage-products`, `admin-manage-reviews`, `admin-manage-services`, `admin-manual-booking`, `admin-mollie-payments`, `admin-platform-invoices`, `admin-stats`, `admin-update-booking-status`, `cancel-booking`, `cancel-order`, `create-booking-hold`, `create-checkout`, `create-mollie-checkout`, `create-order`, `create-order-checkout`, `delete-account`, `expire-pending-bookings`, `expire-pending-orders`, `get-booking-summary`, `get-products`, `get-public-reviews`, `get-slots`, `meta-webhook`, `mollie-oauth-callback`, `mollie-oauth-connect`, `mollie-token-refresh`, `mollie-webhook`, `reschedule-booking`, `send-broadcast`, `send-due-emails`, `send-email`, `send-monthly-invoice`, `send-platform-invoice`, `send-whatsapp`, `stripe-webhook`, `submit-review`, `unsubscribe`, `update-customer-phone`, and `update-notification-prefs`.

That is 44 function directories including `_shared` excluded from the function count; any external claim of “39” is not confirmed by the current directory listing.

### Function security/ownership matrix

| Function group | Functions | Repository evidence |
|---|---|---|
| Admin authenticated | `admin-client-data`, `admin-dashboard-data`, `admin-manage-availability`, `admin-manage-orders`, `admin-manage-products`, `admin-manage-reviews`, `admin-manage-services`, `admin-manual-booking`, `admin-mollie-payments`, `admin-platform-invoices`, `admin-stats`, `admin-update-booking-status`, `send-broadcast`, `send-monthly-invoice` | Each entrypoint imports/calls `requireAdmin`, e.g. `supabase/functions/admin-dashboard-data/index.ts:1,5,8`; shared authorization is `supabase/functions/_shared/auth.ts`. |
| Customer session authenticated | `account-data`, `cancel-booking`, `cancel-order`, `delete-account`, `reschedule-booking`, `submit-review`, `update-customer-phone`, `update-notification-prefs` | Entrypoints call `authUserId`, e.g. `supabase/functions/account-data/index.ts:1,5,8`; token/account checks may also be delegated to RPCs. |
| Browser/public or token-mediated | `get-slots`, `create-booking-hold`, `create-mollie-checkout`, `create-order`, `create-order-checkout`, `get-products`, `get-public-reviews`, `get-booking-summary`, `unsubscribe` | Entrypoints are browser-facing and do not call `requireAdmin`; exact RPC/token validation remains in each function and migration. |
| Internal secret | `send-due-emails`, `send-email`, `send-platform-invoice`, `send-whatsapp` | Each calls `requireInternal`, e.g. `supabase/functions/send-email/index.ts:1,5,8`. |
| Webhook | `mollie-webhook`, `stripe-webhook`, `meta-webhook` | Webhook entrypoints accept provider callbacks; provider signature/payment verification is function-specific. JWT flags are explicitly disabled for Mollie webhook; remote deployment state is not proven here. |
| OAuth browser entrypoint/callback | `mollie-oauth-connect`, `mollie-oauth-callback` | Both are explicitly `verify_jwt = false` in `supabase/config.toml`; connect is browser initiated and callback consumes OAuth `code`/`state`. |
| Service-role-only refresh | `mollie-token-refresh` | Calls `requireServiceRole` before reading token data (`supabase/functions/mollie-token-refresh/index.ts:9-10`); config sets `verify_jwt = true`. |
| Legacy Stripe payment/webhook | `create-checkout`, `stripe-webhook` | Stripe client/imports and legacy RPCs are present in their entrypoints/migrations. Active customer Mollie path is separate in `create-mollie-checkout` and `mollie-webhook`. |
| Expiry jobs | `expire-pending-bookings`, `expire-pending-orders` | Job entrypoints call their expiry RPC/function; caller scheduling is not proven locally. |

### JWT configuration

`supabase/config.toml` explicitly sets `verify_jwt = false` for `mollie-webhook`, `mollie-oauth-callback`, and `mollie-oauth-connect`, and `verify_jwt = true` for `mollie-token-refresh`. Other functions have no explicit local block in this file, so their gateway default/deployed configuration is **Unknown - no repository evidence found** beyond Supabase defaults.

## 5. Customer booking and payment flow

### Booking hold

Route `/boeken` (`RW Cutzz Booking & Shop/src/routes/boeken/index.tsx`) selects a service, date, and slot, then calls `createBookingHold` through `RW Cutzz Booking & Shop/src/lib/api/client.ts`. The backend `supabase/functions/create-booking-hold/index.ts` validates Turnstile, calls `wp1_create_booking_hold`, and on a successful 201 response encrypts the returned cancellation token with `encryptToken` and upserts it into `booking_management_token_delivery`. The migration `supabase/migrations/20260822010000_booking_management_token_delivery.sql` makes `booking_id` the primary key and revokes table privileges from `anon` and `authenticated` while granting them to `service_role`.

The function still returns the RPC response, including the token for backward compatibility (`create-booking-hold/index.ts`). The authoritative cancellation hash is created/validated by the booking RPC and cancellation functions in `supabase/migrations/20260710020000_wp2_account_cancel_email_reminders.sql` and `supabase/functions/cancel-booking/index.ts`.

### Checkout creation

`RW Cutzz Booking & Shop/src/lib/api/client.ts:createCheckout` calls `create-mollie-checkout`; `/boeken` passes booking/service identifiers and, for compatibility, a cancellation token. The server function is authoritative: `supabase/functions/create-mollie-checkout/index.ts` calls `wp_mollie_prepare_booking_checkout`, reads the payment/service amount from server-side data, and does not need to trust a browser-supplied payment amount.

The Mollie request body is built in `create-mollie-checkout/index.ts` and contains:

- `amount` derived from the database deposit in cents, formatted as EUR;
- `profileId` from the token row;
- `applicationFee.amount.value = "0.61"` and description `Van Appiah platform fee`;
- redirect and cancel URLs;
- metadata for booking/service/payment mode, with no cancellation token.

The current source hardcodes the payment redirect base as `https://rw-v2-website.vercel.app` (`create-mollie-checkout/index.ts:81-90`), while the customer business config declares `https://rwcutzz.com` (`RW Cutzz Booking & Shop/src/config/business.ts:12`). This is a concrete configuration drift to review; it is not changed in this read-only task.

### Token refresh and Mollie verification

`create-mollie-checkout/index.ts` reads `mollie_tokens` by `id`, uses `Number(data.expires_at)` with a five-minute checkout buffer, invokes the token refresh path when needed, and sends the Mollie payment with a bearer access token. `mollie-token-refresh/index.ts` independently enforces `requireServiceRole`, normalizes expiry as numeric milliseconds, skips if expiry is more than 30 seconds ahead or the row was updated in the last 30 seconds, then calls Mollie’s token endpoint with form-body `grant_type`, `client_id`, `client_secret`, and `refresh_token`. It retries network/429/500 cases and stores numeric millisecond expiry.

The current local refresh writer encrypts returned access and refresh tokens with `encryptToken`, while legacy plaintext is supported by `readMollieToken` (`mollie-token-refresh/index.ts`, `_shared/crypto.ts`). Whether the deployed function and live row match this exact current source is **Unknown - no repository evidence found**.

`supabase/functions/mollie-webhook/index.ts` verifies a payment by fetching `/v2/payments/{id}` from Mollie with the stored access token, compares payment amount/currency/mode with the stored payment, and calls `wp_mollie_process_payment`. On confirmation it retrieves/decrypts the temporary management token, sends the confirmation, and deletes the delivery row after successful email handling (`mollie-webhook/index.ts:11-134`).

### Financial contract

`supabase/migrations/20260822000000_mollie_application_fee_gross.sql` defines the Mollie checkout RPC. Its intended cents contract is:

| Field | Meaning | €5 deposit |
|---|---|---:|
| `amount_cents` / `amount_due_cents` | customer payment | 500 |
| `platform_fee_ex_vat` | platform revenue excluding VAT | 50 |
| VAT | 21% of 50, rounded to cents | 11 |
| `application_fee_cents` | gross Mollie application fee | 61 |
| Mollie `amount.value` | customer charge | `5.00` |
| Mollie `applicationFee.amount.value` | platform fee | `0.61` |

The customer is not charged `5.61` by the current source. The exact live RPC definition is not queryable in this read-only pass; migration source is the evidence available here.

## 6. Webshop flow

Customer routes under `RW Cutzz Booking & Shop/src/routes/winkel/` use `useCart`, `getProducts`, `createOrder`, and `createOrderCheckout` (`winkel/checkout.tsx:9,66`). The server functions `create-order.ts` and `create-order-checkout.ts` delegate to `wp4_*` order RPCs in `supabase/migrations/20260710040000_wp4_webshop.sql`, preserving stock/order/payment separation. The legacy Stripe order helpers and active Mollie booking helpers are separate code paths. Exact production provider routing for every webshop deployment is **Unknown - no repository evidence found** without live request tracing.

## 7. Admin data and authorization

The active admin shell invokes functions from `src/main.tsx`, including `admin-dashboard-data`, `admin-update-booking-status`, `admin-manual-booking`, `admin-manage-availability`, `admin-manage-services`, `admin-client-data`, `send-broadcast`, `admin-manage-reviews`, `admin-stats`, `admin-mollie-payments`, `admin-platform-invoices`, `send-monthly-invoice`, `admin-manage-products`, and `admin-manage-orders` (exact call sites are in `src/main.tsx`, as returned by the invocation search).

Each admin function uses the same pattern: `requireAdmin(req)` -> Auth user lookup -> RPC `wp3_is_admin_user` -> service-role RPC/data access. The database migration `supabase/migrations/20260710030000_wp3_admin_dashboard.sql` revokes the admin RPCs from `public`, `anon`, and `authenticated`, then grants execution to `service_role`. The admin role condition in the frontend is `user.app_metadata.app_role === "admin"` (`src/main.tsx:275`); a public `is_admin()` helper also exists in the base security migration, but the active Edge Function gate is `wp3_is_admin_user`.

## 8. Database objects and policy boundaries

Migration `supabase/migrations/20260710000000_wp0_schema_auth_security.sql` creates the core tables: `customers`, `services`, `availability_rules`, `blocked_slots`, `bookings`, `products`, `orders`, `payments`, `credits`, `reviews`, `announcements`, `notification_prefs`, `message_log`, `webhook_events`, and `order_items`, enables RLS, grants broad authenticated table access, then narrows access through policies. Public reads are explicitly granted for active services/products and visible reviews.

Mollie-specific objects are introduced/updated by:

- `supabase/migrations/20260810000000_mollie_tokens_complete.sql`: `mollie_tokens`, trigger/update function, RLS, service-role grants.
- `supabase/migrations/20260809000000_mollie_integration.sql`: Mollie payment/RPC/invoice integration and service-role function grants.
- `supabase/migrations/20260822000000_mollie_application_fee_gross.sql`: gross application fee calculation and checkout RPC replacement.
- `supabase/migrations/20260822010000_booking_management_token_delivery.sql`: encrypted temporary cancellation-token delivery table and service-role-only grants.

The historical token migration declares its own schema contract, but earlier project context established the live `expires_at` contract as bigint epoch milliseconds. Local migration/live drift is therefore possible and should be checked against production metadata before future migrations. **Remote RLS policy state: Unknown - no repository evidence found.**

## 9. OAuth architecture

`mollie-oauth-connect/index.ts` is the browser authorization entrypoint. It creates a state value, persists pending state through the service client, reads `MOLLIE_CLIENT_ID` and `MOLLIE_REDIRECT_URI`, and redirects to Mollie. `mollie-oauth-callback/index.ts` validates the callback state, exchanges the authorization code, persists token/profile/organization information, and redirects to the public site. Both functions are JWT-disabled in `supabase/config.toml` because they participate in browser/provider redirects.

`mollie-token-refresh` is a different security class: it requires an exact service-role bearer token in `requireServiceRole`, in addition to gateway JWT verification. This prevents an ordinary customer bearer token from satisfying the function-level guard, assuming the deployed source matches local source. `create-mollie-checkout` must be checked against the deployed version to confirm its internal refresh call supplies the required service-role authorization; local source is the evidence, but remote invocation behavior is **Unknown - no repository evidence found**.

The OAuth refresh request uses `application/x-www-form-urlencoded` form credentials in the current local function. No client secret, token, or authorization header is emitted by this document.

## 10. Stripe, email, and outbound integrations

- Stripe client construction is centralized in `supabase/functions/_shared/stripe.ts`; Stripe booking/order paths are in `create-checkout.ts`, `stripe-webhook.ts`, and `create-order-checkout.ts` plus `wp1_*`/`wp4_*` migrations.
- Resend is imported by `supabase/functions/_shared/email.ts`, `send-email`, `send-broadcast`, `send-monthly-invoice`, and related templates. `requireInternal` protects the generic internal email/send functions; admin-specific functions use `requireAdmin`.
- WhatsApp outbound code is in `send-whatsapp.ts` and `supabase/functions/_shared` helpers; its entrypoint uses `requireInternal`.
- Meta webhook code is in `meta-webhook.ts`; exact signature configuration and deployed verification are **Unknown - no repository evidence found** unless separately inspected in that file.

## 11. CORS and browser exposure

`supabase/functions/_shared/http.ts` allows the explicit origins `https://rwcutzz.com`, known Vercel customer/admin origins, and localhost development origins. It returns origin-specific CORS headers through `corsHeaders(req)` and `noStoreJson/json`, and `handleOptions` handles OPTIONS. A request from an unlisted origin receives `Access-Control-Allow-Origin: null`; the helper does not reflect arbitrary origins.

Not every function necessarily passes `req` into every response helper. `get-slots/index.ts` currently passes `req` for its success and error responses, so its actual POST response is covered by the shared CORS helper. Other functions should be reviewed individually before assuming identical behavior. This document does not change them.

## 12. Security findings and discrepancies

### Confirmed from local source

1. Admin functions have a consistent Auth + `wp3_is_admin_user` gate (`_shared/auth.ts` and `admin-*/index.ts`).
2. Mollie token refresh has a service-role comparison (`_shared/auth.ts:27`, `mollie-token-refresh/index.ts:10`).
3. Temporary management tokens are encrypted before insertion by `create-booking-hold/index.ts` and the delivery table denies `anon`/`authenticated` privileges in its migration.
4. Mollie payment amount and application fee are constructed server-side in `create-mollie-checkout/index.ts`; the browser client only invokes the function.
5. CORS origins are allowlisted in `_shared/http.ts`.

### Confirmed local drift or review items

1. `create-mollie-checkout/index.ts:81-90` uses a Vercel redirect base while customer business configuration uses `rwcutzz.com`. This can affect return/cancel UX and should be deliberately reconciled.
2. `mollie-token-refresh/index.ts` currently encrypts newly refreshed token values, while earlier live-state evidence described a plaintext live row. `readMollieToken` is the compatibility mechanism, but deployed/live parity is not proven here.
3. The migration history for `mollie_tokens` and the previously verified live `expires_at` type have differed. Do not infer remote schema from an old migration.
4. `supabase/config.toml` explicitly lists only special JWT overrides; absence of a block is not proof of a particular deployed JWT setting.
5. The repository contains both active Mollie and legacy Stripe payment paths. A future change must identify the caller before altering shared payment semantics.

### Unknown / not proven in this read-only pass

- **Unknown - no repository evidence found:** current Vercel deployment commit/domain assignment and current deployed Edge Function versions.
- **Unknown - no repository evidence found:** live Supabase secret presence/values and whether all local env names are populated in production.
- **Unknown - no repository evidence found:** live RLS policies and grants after every migration has been applied.
- **Unknown - no repository evidence found:** whether any scheduled job currently invokes `expire-pending-*`, `send-due-emails`, or `send-platform-invoice`.
- **Unknown - no repository evidence found:** whether all historical `src/pages/*` files are unreachable in every build variant.
- **Unknown - no repository evidence found:** runtime logs, live payment/webhook behavior, and live customer/admin smoke tests.

## 13. Direct token and payment consumers

The repository search identifies these direct Mollie token readers/writers:

- `supabase/functions/mollie-oauth-connect/index.ts`: pending OAuth state persistence.
- `supabase/functions/mollie-oauth-callback/index.ts`: callback token/profile/organization persistence.
- `supabase/functions/mollie-token-refresh/index.ts`: access/refresh read, refresh request, and token update.
- `supabase/functions/create-mollie-checkout/index.ts`: token read, expiry check, refresh interaction, and payment creation.
- `supabase/functions/mollie-webhook/index.ts`: access-token read and Mollie payment verification.
- `supabase/functions/_shared/crypto.ts`: plaintext/encrypted token compatibility and encryption/decryption primitives.

Payment/accounting consumers include:

- `supabase/functions/create-mollie-checkout/index.ts` for customer amount/application fee request.
- `supabase/functions/mollie-webhook/index.ts` for provider verification and booking settlement.
- `supabase/functions/admin-mollie-payments/index.ts`, `admin-platform-invoices/index.ts`, and `send-monthly-invoice/index.ts` for admin/accounting views and messages.
- `supabase/migrations/20260822000000_mollie_application_fee_gross.sql` and `20260809000000_mollie_integration.sql` for authoritative RPC calculations/storage.

## 14. Recommended verification order (no changes)

1. Confirm root/customer `.vercel/project.json` linkage and Vercel root directories.
2. Query production `information_schema` for `mollie_tokens`, RLS/policies, and function definitions; do not print token values.
3. Confirm deployed function source/version for `mollie-token-refresh`, `create-mollie-checkout`, and `mollie-webhook`.
4. Confirm production secret names only: `MOLLIE_CLIENT_ID`, `MOLLIE_CLIENT_SECRET`, `MOLLIE_REDIRECT_URI`, `SUPABASE_SERVICE_ROLE_KEY`, and any encryption/internal secrets.
5. Run a controlled no-payment checkout creation and verify the generated Mollie checkout amount without completing payment.
6. Verify a webhook test path using a provider-safe test fixture if available; do not fabricate a paid result in production.

## 15. Change record for this task

Only this new documentation file is intended to be created:

`C:\Users\idkip\Downloads\rwflow\security\SECURITY_SYSTEM_MAP.md`

No code, migration, secret, database row, deployment, payment, or frontend asset was intentionally changed by this discovery task.

## 16. Gap Analysis — Second Pass

Classification used here: **Verified** means directly supported by local source; **Contradiction** means the code does not satisfy the expected safety property; **Missing evidence** means the repository does not prove the live/deployed state; **Runtime-only unknown** means local source is insufficient; **Security-relevant follow-up required** means the finding should be addressed deliberately, but was not changed in this read-only pass.

### Gap 1 — create-mollie-checkout to mollie-token-refresh

- `create-mollie-checkout` calls the refresh endpoint over HTTP with `fetch`, not by importing the refresh function (`supabase/functions/create-mollie-checkout/index.ts:196-202`).
- It reads `SUPABASE_SERVICE_ROLE_KEY` and sends it as `Authorization: Bearer <service-role-key>` (`create-mollie-checkout/index.ts:196-201`). The value is not printed here.
- The customer receives only the public anon/session bearer in `RW Cutzz Booking & Shop/src/lib/api/client.ts`; it does not receive the service-role key. An attacker with only an anon token cannot satisfy `requireServiceRole` in `supabase/functions/mollie-token-refresh/index.ts:9-10` through this internal call.
- **Classification: Verified.** The remaining deployment-parity question is **Missing evidence**: current deployed checkout code and secret configuration were not queried.

### Gap 2 — OAuth state TTL, single-use, and replay

- State is generated from two `crypto.randomUUID()` values with hyphens removed (`supabase/functions/mollie-oauth-connect/index.ts:11-13`), providing a random 64-hex-character value.
- Pending state is stored in the `mollie_tokens` row with id `pending-state`; its `expires_at` is set to `Date.now() + 10 minutes` (`mollie-oauth-connect/index.ts:15-25`).
- The callback reads only `access_token` and compares it to the supplied state (`mollie-oauth-callback/index.ts:14-24`). It does not read or enforce `expires_at`.
- The callback does not delete or clear the pending state after successful use (`mollie-oauth-callback/index.ts:24-41`).
- The same state can therefore be replayed while the stored pending state remains unchanged, subject to the OAuth code itself being accepted by Mollie. There is no repository-level single-use enforcement or explicit TTL check in the callback.
- **Classification: Contradiction; Security-relevant follow-up required.** The connect-side timestamp is present, but callback-side expiry and single-use enforcement are missing. Remote behavior is otherwise **Runtime-only unknown**.

### Gap 3 — Mollie webhook idempotency and replay

- The webhook extracts the payment id from JSON body `id` or form body `id` (`supabase/functions/mollie-webhook/index.ts:66-76`), not from a trusted URL parameter.
- It verifies the payment by fetching `/payments/{id}` from Mollie, then looks up `payments.mollie_payment_id` and provider `mollie` (`mollie-webhook/index.ts:19-35`).
- There is no direct `already_processed` check in the Edge Function. It calls `wp_mollie_process_payment` on every delivery (`mollie-webhook/index.ts:36-42`).
- The database RPC result can be `confirmed` or `already_confirmed`; the webhook only sends confirmation for those results (`mollie-webhook/index.ts:51-55`). The migration-backed RPC is therefore the apparent idempotency boundary, but the exact current live RPC definition is **Runtime-only unknown**.
- The delivery row and sent `message_log` check make repeated confirmation email work mostly idempotently (`mollie-webhook/index.ts:86-93,115-134`). A duplicate webhook still performs the Mollie lookup and RPC call.
- **Classification: Verified with database-dependent protection; Security-relevant follow-up required.** Stripe-style provider-event deduplication is not used by this Mollie path in the Edge Function source.

### Gap 4 — Stripe webhook verification

- `stripe-webhook` reads `stripe-signature` and `STRIPE_WEBHOOK_SECRET` and rejects missing configuration (`supabase/functions/stripe-webhook/index.ts:8-11`).
- It reads the raw request body and calls `stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret)` (`stripe-webhook/index.ts:13-18`).
- Verification failures are logged and return `{ code: "BAD_SIGNATURE" }` with HTTP 400 (`stripe-webhook/index.ts:17-20`).
- **Classification: Verified.** The library is the Stripe client from `supabase/functions/_shared/stripe.ts`, created by `stripeClient()`.

### Gap 5 — Turnstile validation and bypass

- Both `create-booking-hold` and `create-order` call Cloudflare’s siteverify endpoint with the secret and submitted token (`supabase/functions/create-booking-hold/index.ts:6-21`; `supabase/functions/create-order/index.ts:4-16`). This is actual server-side validation, not a presence-only check.
- The booking hold returns `INVALID_TURNSTILE` with HTTP 403 when validation is false (`create-booking-hold/index.ts:32-36`). The order function does the same (`create-order/index.ts:22-27`).
- No test-mode or empty-token bypass condition was found in either function. Missing secret or failed verification produces false and is rejected.
- **Classification: Verified.** The exact Cloudflare response semantics and remote secret presence are **Runtime-only unknown**.

### Gap 6 — SECURITY DEFINER and search_path

The migration search found `security definer` at the following exact locations:

- `supabase/migrations/20260710000000_wp0_schema_auth_security.sql:204,236`
- `supabase/migrations/20260710010000_wp1_booking_flow.sql:57,209,302,317,337,396,414,433`
- `supabase/migrations/20260710020000_wp2_account_cancel_email_reminders.sql:43,198,253,342,386,445,497,573,597,627,650`
- `supabase/migrations/20260710030000_wp3_admin_dashboard.sql:24,47,151,190,227,259,282,332,368,411,445,463,478,501`
- `supabase/migrations/20260710040000_wp4_webshop.sql:35,109,121,167,176,213,228,248,275,294,319,334,369`
- `supabase/migrations/20260711050000_wp5_reviews_pwa.sql:12,57,100,137,161,175`
- `supabase/migrations/20260711060000_wp6_whatsapp.sql:6,25,36`
- `supabase/migrations/20260714130000_fix_booking_hold_customer_upsert.sql:17`
- `supabase/migrations/20260714133000_fix_customer_upserts_booking_order.sql:17,135`
- `supabase/migrations/20260722000000_flexible_availability.sql:39`
- `supabase/migrations/20260809000000_mollie_integration.sql:203,317,341,431,455`
- `supabase/migrations/20260809001000_mollie_platform_invoice_job.sql:6`
- `supabase/migrations/20260809150000_admin_time_blocks.sql:10`
- `supabase/migrations/20260810000000_mollie_tokens_complete.sql:37`
- `supabase/migrations/20260822000000_mollie_application_fee_gross.sql:10`

The corresponding `set search_path` hits are present throughout these migration groups, with values such as `public`, `public, extensions`, and `public, auth` (for example `20260710010000_wp1_booking_flow.sql:58,210,303,318,338,397,415,434`; `20260710030000_wp3_admin_dashboard.sql:25,48,152,191,228,260,283,333,369,412,446,464,479,502`; and `20260822000000_mollie_application_fee_gross.sql:11`).

The repository search found no `SECURITY DEFINER` function immediately lacking a nearby `SET search_path`; however, the project uses `public`, `extensions`, and `auth` rather than the stricter `public, pg_temp` form. Exact function-to-line pairing and live definitions should be checked before changing historical migrations.

- **Classification: Missing evidence / Security-relevant follow-up required.** Local source shows explicit search paths, but it does not prove the deployed SQL or whether `pg_temp` hardening is required for every function.

### Gap 7 — Admin privilege escalation

- `wp3_is_admin_user(p_auth_user_id uuid)` is `SECURITY DEFINER`, sets `search_path = public, auth`, and compares the target Auth user’s `raw_app_meta_data.app_role` to `admin` (`supabase/migrations/20260710030000_wp3_admin_dashboard.sql:21-30`).
- Its execute grant is revoked from `public`, `anon`, and `authenticated`, and granted to `service_role` (`20260710030000_wp3_admin_dashboard.sql:520,534`). A normal authenticated user cannot call it directly through the database grant model described by the migration.
- Base `is_admin()` reads `auth.jwt() -> 'app_metadata' ->> 'app_role'` (`supabase/migrations/20260710000000_wp0_schema_auth_security.sql:193-199`).
- No customer-facing API in the inspected source writes Auth `app_metadata`; admin role assignment is not automatically granted by the migrations inspected. **Unknown — no repository evidence found** for an external dashboard/manual role-assignment process.
- **Classification: Verified for local grants; Missing evidence for live grants.** Customer manipulation of `app_metadata` is not evidenced in this repository.

### Gap 8 — Session invalidation after password reset

- The admin reset handler validates password length/match, then calls `supabase.auth.updateUser({ password: resetPassword })` (`src/main.tsx:334-346`).
- The local handler does not call `signOut`, `signOut({ scope: "others" })`, or `refreshSession` immediately after the update. It redirects to `/admin` after success (`src/main.tsx:346-352`, exact surrounding handler).
- Whether Supabase invalidates other sessions or rotates all refresh tokens for this project’s password policy is provider/runtime behavior, not established by repository source: **Runtime-only unknown**.
- **Classification: Verified omission; Security-relevant follow-up required.** Confirm the desired session-revocation policy before adding behavior.

### Gap 9 — Cancellation-token plaintext exposure

- On a successful hold, the backend encrypts and stores the token server-side (`supabase/functions/create-booking-hold/index.ts:61-75`).
- The function also returns the RPC data, which includes `cancel_token`, to preserve the current customer frontend contract (`create-booking-hold/index.ts:78-82`; the RPC response is built in `supabase/migrations/20260710030000_wp3_admin_dashboard.sql:142` and later booking-hold migrations).
- This is explicitly backward-compatible behavior in the current source, but it means the browser receives plaintext token material over the HTTPS response. TLS protects it in transit against ordinary network interception; an XSS/browser compromise or client-side logging could still expose it.
- **Classification: Verified; Security-relevant follow-up required.** The safer long-term contract is server-owned delivery only, after all production clients no longer require the response field.

### Gap 10 — Slot-booking race conditions

- The base schema creates `uniq_active_slot` on `public.bookings(starts_at)` (`supabase/migrations/20260710000000_wp0_schema_auth_security.sql:53-72`). The migration’s current booking RPC inserts the booking inside an exception block and returns `SLOT_TAKEN` on `unique_violation` (`supabase/migrations/20260710010000_wp1_booking_flow.sql:158-194`).
- The RPC locks the selected service row with `FOR UPDATE` (`20260710010000_wp1_booking_flow.sql:73-79`) and marks stale holds before insert (`:106-119`).
- The direct double-booking boundary is the database unique index plus the transactional insert/exception path. The RPC does not show an advisory lock, and no `FOR UPDATE` is applied to a slot row because slots are derived from bookings/availability.
- Later equivalent booking-hold migrations retain the same unique-violation pattern (`20260710030000_wp3_admin_dashboard.sql:94-132`).
- **Classification: Verified.** Exact isolation behavior is PostgreSQL/runtime behavior, but the database constraint is the authoritative protection.

### Gap 11 — Security headers and CSP

- Root `vercel.json` contains only rewrites: the Mollie callback rewrite and SPA fallback (`vercel.json`).
- Customer `RW Cutzz Booking & Shop/vercel.json` contains only the Mollie callback rewrite (`RW Cutzz Booking & Shop/vercel.json`).
- No `headers`, `Content-Security-Policy`, `X-Frame-Options`, HSTS, or `X-Content-Type-Options` configuration was found in these files.
- No `unsafe-inline` or `unsafe-eval` directive is present because no CSP is configured there.
- **Classification: Verified absence in local Vercel config; Security-relevant follow-up required.** CDN/platform defaults and response headers are **Runtime-only unknown**.

### Gap 12 — PII and token logging

The `console.log` inventory found these files:

- `supabase/functions/create-mollie-checkout/index.ts`: operational step logs only; no token, client-secret, cancellation-token, email, phone, or IBAN fields in the logged expressions (`:19,20,31,37,39,40,48,99,183`).
- `supabase/functions/create-order/index.ts:24`: request received marker only.
- `supabase/functions/create-booking-hold/index.ts:32`: request received marker only.
- `supabase/functions/mollie-token-refresh/index.ts:29`: skip marker only.
- `supabase/functions/mollie-oauth-connect/index.ts:31`: safe config booleans and redirect URL structure only; no state/client-secret value.
- `supabase/functions/mollie-webhook/index.ts:15`: payment id log. This is an operational identifier, not a token or customer PII.
- `supabase/functions/_shared/whatsapp.ts:38`: logs a fixed skip reason and template name, not phone/token data.

No confirmed `console.log` leak of `access_token`, `refresh_token`, `client_secret`, `cancellation_token`, email, phone, or IBAN was found in these files. `console.error(error)` appears in some webhook/Stripe paths and can serialize provider/library error objects; the repository does not prove that such errors contain secrets. **Classification: Verified no confirmed direct leak; Security-relevant follow-up required** for structured sanitized error logging.

### Gap 13 — unsubscribe and get-booking-summary mediation

- `unsubscribe` accepts a JSON `token`, base64-decodes it as `{ email, sig }`, verifies the HMAC signature using `RESEND_UNSUBSCRIBE_SECRET`, then calls `wp2_unsubscribe_email` (`supabase/functions/unsubscribe/index.ts:5-16`). It has no Auth requirement because the signed email token is the authorization boundary.
- `get-booking-summary` accepts only `booking_id` from JSON and calls `wp5_get_booking_summary` (`supabase/functions/get-booking-summary/index.ts:5-10`). The Edge Function itself performs no user/session/token check.
- Whether `wp5_get_booking_summary` sufficiently redacts or authorizes the booking lookup is delegated to the migration RPC (`supabase/migrations/20260711050000_wp5_reviews_pwa.sql:158-170`). The identifier is a UUID, but UUID guessing/enumeration resistance is not a complete authorization model.
- **Unsubscribe classification: Verified signed-token mediation.** **Booking-summary classification: Security-relevant follow-up required / Runtime-only unknown** until the live RPC definition and returned fields are verified. Do not assume a bare booking UUID is sufficient authorization.

### Second-pass conclusion

The most concrete follow-up findings are OAuth state replay/expiry enforcement (`mollie-oauth-callback`), the unauthenticated Edge Function wrapper around booking summary, absence of explicit Vercel security headers, and the intentional plaintext cancellation-token response kept for legacy frontend compatibility. No direct token/PII console-log leak or missing Stripe signature verification was confirmed in the inspected source.

No source code, migration, secret, database row, deployment, payment, or frontend asset was changed by this second-pass analysis. Only this documentation section was appended.
