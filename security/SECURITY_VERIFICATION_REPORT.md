# RW CUTZZ Security Boundary Verification

Read-only verification against local source and migrations. No files other than this report were changed; no deployment, database write, secret change, or payment was performed.

## Claim 1 — `requireAdmin` validates Auth and calls `wp3_is_admin_user`

**CONFIRMED:** `requireAdmin` does exactly two authorization operations after extracting the bearer token: it calls `authUserId(req)`, which uses `serviceClient().auth.getUser(token)`, then calls `serviceClient().rpc("wp3_is_admin_user", { p_auth_user_id: userId })` and accepts only `data === true` (`supabase/functions/_shared/auth.ts:13-20`). `authUserId` rejects a missing token, Auth error, or missing user (`_shared/auth.ts:3-10`).

A malformed JWT cannot bypass this code path: the raw bearer value is submitted to Supabase Auth `getUser`; an invalid token produces an error/no user and `requireAdmin` returns `null` (`_shared/auth.ts:4-10,14-18`). The code does not decode or trust JWT claims locally.

## Claim 2 — `mollie-token-refresh` requires an exact service-role bearer token

**CONFIRMED:** `requireServiceRole` reads `SUPABASE_SERVICE_ROLE_KEY`, strips an optional `Bearer` prefix, and requires exact string equality (`supabase/functions/_shared/auth.ts:27-30`). `mollie-token-refresh` rejects before any token/database operation unless that check succeeds (`supabase/functions/mollie-token-refresh/index.ts:9-10`).

A valid anon JWT cannot satisfy the equality unless the configured service-role secret itself equals that anon JWT, which would be a secret/configuration failure, not a JWT privilege escalation. A valid admin JWT also cannot satisfy it for the same reason. The function does not call `authUserId` or inspect admin role; it requires the service-role secret itself.

**CONFIRMED:** under the intended secret configuration, anon and admin user JWTs are rejected. Actual remote secret configuration is **UNVERIFIABLE FROM SOURCE**.

## Claim 3 — checkout amount is server-authoritative

**CONFIRMED with qualification:** the request body supplies only `booking_id` and `service_id` after UUID validation (`supabase/functions/create-mollie-checkout/index.ts:28-34`). Those identifiers select the booking/service and are passed to the authoritative RPC (`:41-45`), but the payment amount is then read server-side from `services.deposit_amount` (`:70-80`) and converted with `centsToMollieValue` (`:85-88`).

The body does not contain an amount, deposit, fee, VAT, or application-fee input. The body’s `service_id` can influence which database service is selected, as intended; it cannot directly supply a price. **Application fee is not browser-supplied** (`:93-97`).

## Claim 4 — CORS origins are allowlisted

**CONFIRMED:** `corsHeaders(req)` reads the request Origin and returns it only when `allowedOrigins.includes(origin)` is true (`supabase/functions/_shared/http.ts:1-20`). An unlisted origin receives the literal string `"null"` at line 19. There is no request-origin reflection outside that allowlist path and no wildcard `*` in the helper. `defaultCorsHeaders` uses the first fixed allowlisted origin (`_shared/http.ts:23-28`).

## Claim 5 — token-delivery table is service-role-only in the migration

**CONFIRMED:** the migration enables RLS, revokes all privileges from `anon` and `authenticated`, and grants `select, insert, update, delete` only to `service_role` (`supabase/migrations/20260822010000_booking_management_token_delivery.sql:7-10`). There is no SELECT policy in that migration granting broader access.

The live database may differ if migrations were not applied or later changed: **UNVERIFIABLE FROM SOURCE** for remote runtime policy state.

## Claim 6 — Mollie webhook verifies with Mollie before processing

**CONFIRMED:** the webhook extracts only a candidate payment id from the request (`supabase/functions/mollie-webhook/index.ts:66-74`), then fetches `/payments/{id}` using the stored OAuth access token before querying the local payment row or calling the processing RPC (`:17-40`). It also checks Mollie mode, EUR currency, stored provider/payment id, payment mode, and exact amount (`:20-33`).

A crafted request body alone cannot mark a local payment paid: the supplied id must match the strict `tr_...` pattern (`:8,13-15`), Mollie must return a valid payment, and the returned payment must match the local payment record and amount (`:24-40`). A malicious caller could cause repeated verification attempts, but the source does not permit arbitrary body data to substitute for the Mollie response.

## Claim 7 — application fee is fixed at 0.61

**CONFIRMED:** `applicationFee.amount.value` is literally `"0.61"` in the payment body (`supabase/functions/create-mollie-checkout/index.ts:85-97`). It is not calculated from request-body input. The customer amount is separately derived from the server-side `deposit_amount` (`:70-88`).

## Claim 8 — admin role uses `app_metadata.app_role`

**CONFIRMED:** the frontend reads `user.app_metadata.app_role` and requires `admin` (`src/main.tsx:275`). The backend `wp3_is_admin_user` reads `raw_app_meta_data ->> 'app_role'` (`supabase/migrations/20260710030000_wp3_admin_dashboard.sql:21-30`), while base `is_admin()` reads the JWT `app_metadata.app_role` (`supabase/migrations/20260710000000_wp0_schema_auth_security.sql:193-199`).

The inspected migrations do not grant customers a path to set `raw_app_meta_data`/`app_metadata`; the new-user trigger copies ordinary profile fields from `raw_user_meta_data`, not an admin role (`20260710000000_wp0_schema_auth_security.sql:201-231`). The root frontend uses `supabase.auth.updateUser({ password })` only for password reset (`src/main.tsx:346`), and no customer-facing `updateUser` call setting app metadata was found in the inspected source.

Supabase Auth distinguishes user-editable `user_metadata` from server-controlled `app_metadata`; the repository itself does not define a customer API that mutates app metadata. Actual remote Auth policies and dashboard-side role assignment are **UNVERIFIABLE FROM SOURCE**.

## Final classification

1. `requireAdmin`: **CONFIRMED**.
2. Service-role-only refresh: **CONFIRMED from source; remote secret state UNVERIFIABLE**.
3. Server-authoritative checkout amount: **CONFIRMED with identifier-selection qualification**.
4. Allowlisted CORS/no wildcard: **CONFIRMED**.
5. Delivery-table grants: **CONFIRMED from migration; live state UNVERIFIABLE**.
6. Mollie payment verification: **CONFIRMED**.
7. Fixed `0.61` application fee: **CONFIRMED**.
8. `app_metadata.app_role` authorization: **CONFIRMED from source; remote Auth configuration UNVERIFIABLE**.

No source changes, deployments, database changes, secret changes, or payments were made.
