# RW CUTZZ Deployment Runbook

## Projects

- Customer project: `rw-v2-website`
- Customer project id: `prj_hdEOPKH5ex9bIGnOXV4KILVYVKzE`
- Customer source: `C:\Users\idkip\Downloads\rwflow\RW Cutzz Booking & Shop`
- Admin project: `barberflow-admin`
- Admin and customer deployments are separate.

## Customer deployment safety

The customer Vercel project Root Directory is configured as `RW Cutzz Booking & Shop`. Because the project root setting already points into that directory, do not run a customer deploy from the nested folder when using the dashboard's configured root. Use the parent workspace with an explicit project and staged deployment:

```powershell
cd C:\Users\idkip\Downloads\rwflow
npx vercel deploy --project prj_hdEOPKH5ex9bIGnOXV4KILVYVKzE --prod --skip-domain --yes
```

Test the generated deployment URL first. Only after successful smoke tests:

```powershell
vercel promote <ACTUAL_DEPLOYMENT_URL> --yes
```

Never invent a deployment URL. Never deploy the customer project from the admin root without the explicit customer project id.

## Edge Function deployment order

For the current hardening patch, deploy only:

```powershell
npx supabase functions deploy mollie-token-refresh create-mollie-checkout mollie-webhook mollie-oauth-callback mollie-oauth-connect --project-ref fgpjnwcgjexxkzlasxqk
```

Shared helpers are bundled into these functions. Do not redeploy unrelated functions.

## Staged verification

1. Confirm anonymous and normal customer calls to `mollie-token-refresh` return 403.
2. Confirm the server-side checkout call can refresh/read the existing plaintext row.
3. Confirm checkout opens at exactly €5.00.
4. Confirm webhook can read the token and verify a controlled payment/status without changing the financial contract.
5. Start Mollie reauthorization only after these checks pass.

## Reauthorization and rotation

The existing credentials must be treated as exposed. Do not revoke them first. Open the production OAuth connect flow, authorize once, then verify the row contains PRESENT encrypted tokens, a future bigint-millisecond expiry, and the expected organization/profile. Test checkout again, then revoke the old exposed authorization using the Mollie dashboard/API procedure approved by the account owner.

## Rollback

- Customer: promote the last known-good deployment URL.
- Edge Functions: redeploy the previous reviewed function source/version, not a broad function set.
- Encryption: do not restore plaintext writes. If a reader fails, stop and restore the compatible reader deployment before changing token rows.
- Never use `git reset`, `git clean`, `git restore`, `git checkout .`, `git stash`, or force push.
