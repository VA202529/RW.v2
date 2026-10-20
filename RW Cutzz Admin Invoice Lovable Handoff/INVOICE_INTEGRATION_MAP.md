# RW CUTZZ Admin Facturen - Integration Map

## Route

PRODUCTION FILE  
`src/main.tsx`

LOVABLE TARGET  
Facturen page presentation for `/admin/facturen`

DATA SOURCE  
Supabase Edge Functions

QUERY/FUNCTION  
- `admin-mollie-payments`
- `admin-platform-invoices`
- `send-monthly-invoice`

HANDLERS TO KEEP  
- `load(force)`
- `sendMonthlyInvoice()`
- date range state
- cache via `readCache` / `writeCache`

AUTH REQUIREMENTS  
- frontend admin route guard remains in `src/main.tsx`
- backend functions use `requireAdmin(req)`
- backend admin check uses `wp3_is_admin_user`

UI REPLACEABLE  
- cards
- tables
- empty/error/loading states
- layout and responsive presentation

MERGE RISK  
Medium. Financial display is sensitive; Lovable output must preserve data fields and handlers exactly.

## Navigation

PRODUCTION FILES  
- `src/lib/nav.ts`
- `src/components/bottom-tab-bar.tsx`

LOVABLE TARGET  
Navigation styling only.

DATA SOURCE  
Static navigation config.

QUERY/FUNCTION  
None.

HANDLERS TO KEEP  
- `onNavigate`
- route paths
- More sheet close behavior

AUTH REQUIREMENTS  
Navigation is inside authenticated admin shell.

UI REPLACEABLE  
- icon styling
- spacing
- sheet/list presentation

MERGE RISK  
Low. Keep `/admin/facturen` path unchanged.

## Current Month Summary

PRODUCTION FILE  
`src/main.tsx`

LOVABLE TARGET  
Summary card group and invoice status area.

DATA SOURCE  
`admin-mollie-payments` response.

QUERY/FUNCTION  
`wp_mollie_admin_payments`

HANDLERS TO KEEP  
- `livePaidPayments` filter
- `buildInvoiceSummary`
- `formatInvoiceStatus`

AUTH REQUIREMENTS  
Admin-only Edge Function.

UI REPLACEABLE  
Presentation only.

MERGE RISK  
High. Do not count test payments or unpaid payments.

## Factuurhistorie

PRODUCTION FILES  
- `src/main.tsx`
- `supabase/functions/admin-platform-invoices/index.ts`

LOVABLE TARGET  
History list/table presentation.

DATA SOURCE  
`public.platform_invoices`

QUERY/FUNCTION  
`admin-platform-invoices`

HANDLERS TO KEEP  
- `invoiceReference`
- `formatInvoicePeriod`
- `formatInvoiceStatus`

AUTH REQUIREMENTS  
`requireAdmin(req)` plus service-role server-side query.

UI REPLACEABLE  
List/table/card presentation.

MERGE RISK  
Medium. PDF and invoice number are not supported yet; show honest empty states.

## Transactions

PRODUCTION FILE  
`src/main.tsx`

LOVABLE TARGET  
Expandable or card/table transaction list.

DATA SOURCE  
`admin-mollie-payments`

QUERY/FUNCTION  
`wp_mollie_admin_payments`

HANDLERS TO KEEP  
- payment list mapping
- live/paid-only application fee display
- `formatLocal`
- `cents`

AUTH REQUIREMENTS  
Admin-only Edge Function.

UI REPLACEABLE  
Presentation only.

MERGE RISK  
High. Never expose Mollie tokens, service role keys, or private customer data beyond fields returned by current backend.

## Backend: admin-platform-invoices

PRODUCTION FILE  
`supabase/functions/admin-platform-invoices/index.ts`

LOVABLE TARGET  
None. Lovable must not change backend.

DATA SOURCE  
`public.platform_invoices`

QUERY/FUNCTION  
`.from("platform_invoices").select(...).eq("payment_mode", "live")`

HANDLERS TO KEEP  
All.

AUTH REQUIREMENTS  
`requireAdmin(req)`

UI REPLACEABLE  
None.

MERGE RISK  
Low if untouched.
