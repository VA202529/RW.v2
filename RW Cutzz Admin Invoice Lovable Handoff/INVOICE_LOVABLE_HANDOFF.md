# RW CUTZZ Admin - Facturen Lovable Handoff

## Doel

Ontwerp de presentation voor de actieve adminroute `/admin/facturen`.

Deze pagina geeft de kapper inzicht in maandelijkse application fees / platform fees uit Mollie Connect betalingen.

Production source of truth blijft:

- `C:\Users\idkip\Downloads\rwflow`
- actieve route/component: `src/main.tsx`
- route: `/admin/facturen`

## Wat de pagina functioneel doet

De pagina toont:

- huidige geselecteerde maand/periode
- betaalde live Mollie-transacties
- totaal ontvangen aanbetalingen
- platform fee exclusief BTW
- BTW 21%
- totaal inclusief BTW
- factuurstatus
- factuurhistorie uit `platform_invoices`
- fee-transacties uit `admin-mollie-payments`
- refresh
- bestaande actie `send-monthly-invoice`

## Werkelijke data sources

### Huidige maand en transacties

Frontend call:

```ts
supabase.functions.invoke("admin-mollie-payments", {
  body: { date_from, date_to }
})
```

Backend:

- `supabase/functions/admin-mollie-payments/index.ts`
- RPC: `wp_mollie_admin_payments(p_auth_user_id, p_from, p_to)`

### Factuurhistorie

Frontend call:

```ts
supabase.functions.invoke("admin-platform-invoices", {
  body: { limit: 24 }
})
```

Backend:

- `supabase/functions/admin-platform-invoices/index.ts`
- table: `public.platform_invoices`
- read-only, admin-only

### Maandfactuur mailen

Frontend call:

```ts
supabase.functions.invoke("send-monthly-invoice", { body: {} })
```

Backend:

- `supabase/functions/send-monthly-invoice/index.ts`
- email template: `supabase/functions/_shared/emails/monthly_invoice.tsx`
- provider: Resend through shared email helper

## Data contract: payment

```ts
type MollieAdminPayment = {
  id: string
  booking_id: string
  mollie_payment_id: string | null
  payment_mode: "test" | "live" | string | null
  status: string
  provider_status: string | null
  amount_cents: number
  platform_fee_cents: number
  paid_at: string | null
  created_at: string
  customer_name: string | null
  customer_email: string | null
  service_name: string | null
}
```

Only `payment_mode === "live"` and `status === "paid"` count for invoice totals.

## Data contract: invoice

```ts
type PlatformInvoice = {
  id: string
  period_start: string
  period_end: string
  payment_mode: "test" | "live" | string
  total_fee_cents: number
  total_deposits_ex_vat: number
  platform_fee_ex_vat: number
  vat_amount: number
  total_inc_vat: number
  status: string
  created_at: string
  stripe_invoice_id?: string | null
  invoice_number?: string | null
  pdf_url?: string | null
}
```

`invoice_number` and `pdf_url` are not currently supported by the backend. UI may show disabled/empty states for these.

## Werkelijke statuses

Current month virtual status:

- `in_progress` -> In opbouw

Invoice record statuses supported by current table/code:

- `open` -> Open

The UI code also gracefully labels:

- `draft`
- `sent`
- `paid`
- `overdue`
- `cancelled`

Do not invent workflows for these until backend supports them.

## BTW en geldregels

- Amounts are integers in cents.
- Platform fee stored in DB is `platform_fee_ex_vat`.
- BTW is `Math.round(platform_fee_ex_vat * 0.21)`.
- Total incl. BTW is `platform_fee_ex_vat + vat_amount`.
- Do not use floats for money.
- Do not count test payments.
- Do not count failed/cancelled/expired/refunded payments in invoice totals.

## Interactive elements

- Date from
- Date to
- Vernieuwen
- Verstuur maandfactuur

`Verstuur maandfactuur` currently sends email summary for the current month. It does not create a PDF and does not create/update an invoice record.

## Navigation placement

Add `/admin/facturen` to:

- desktop sidebar
- tablet side rail
- mobile Meer sheet

Bottom primary tabs remain unchanged.

## Mobile requirements

- No horizontal overflow at 320, 390, 430.
- Summary cards stack cleanly.
- Tables collapse to card-style single column.
- Transaction customer/service text must truncate or wrap safely.
- Bottom nav must not cover content.

## Tablet requirements

- 768, 820, 1024 widths must remain readable.
- Side rail remains usable.
- Metrics may be 2 columns.

## Desktop requirements

- 1280 and 1440 widths should use spacious admin dashboard layout.
- History and transactions can be denser but must remain scannable.

## Backend that already exists

- Mollie payment creation with OAuth Bearer token and applicationFee.
- Payment status source of truth via Mollie webhook.
- `payments.platform_fee_ex_vat`.
- `platform_invoices` table.
- monthly invoice email function.
- previous-month invoice creation RPC used by `send-platform-invoice`.
- cron for old `send-platform-invoice`.

## Missing backend pieces

- No PDF generation.
- No PDF storage/download URL.
- No persisted invoice number column.
- `send-monthly-invoice` does not write a `platform_invoices` record.
- No visible paid/sent lifecycle beyond current `open` records.

## Lovable must NOT rebuild

- Supabase client
- auth flow
- `requireAdmin`
- Edge Function calls
- payment logic
- Mollie logic
- application fee calculation
- invoice totals calculation rules
- route contracts
- data contracts
- fake/mock financial data
