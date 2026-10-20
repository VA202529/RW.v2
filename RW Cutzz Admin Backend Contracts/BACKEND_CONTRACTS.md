# RW CUTZZ Admin Backend Contracts

Authoritative source: `C:\Users\idkip\Downloads\rwflow\supabase\functions` plus the current production admin callsites in `C:\Users\idkip\Downloads\rwflow\src\main.tsx`.

Do not invent fields. Do not use Lovable mock data. All admin functions require a Supabase Auth bearer token for an auth user whose backend admin check passes.

## Global Admin Auth Contract

All documented Edge Functions use:

```ts
Authorization: `Bearer ${supabaseAccessToken}`
```

Backend chain:

```ts
requireAdmin(req)
  -> authUserId(req)
  -> serviceClient().auth.getUser(token)
  -> serviceClient().rpc("wp3_is_admin_user", { p_auth_user_id: userId })
```

If unauthorized:

```ts
{ code: "FORBIDDEN" }
```

HTTP status: `403`.

All functions handle `OPTIONS` CORS preflight via `handleOptions(req)`.

## Current Frontend Invoke Pattern

Production currently calls functions with:

```ts
await supabase.functions.invoke("function-name", { body })
```

Lovable should wrap this in `invokeAdminFunction` if desired, but it must preserve exact function names, property names, enum values, cents fields, timestamps and response handling.

---

# Shared Data Types

## Booking

From `wp3_admin_dashboard_data`:

```ts
type Booking = {
  id: string;                 // uuid
  starts_at: string;          // timestamptz ISO
  ends_at: string;            // timestamptz ISO
  status: "pending_payment" | "confirmed" | "completed" | "cancelled" | "no_show" | "superseded" | "refunded_conflict" | string;
  source: "online" | "manual" | string;
  deposit_cents: number;      // integer cents
  customer_name: string | null;
  customer_email: string;
  phone_e164: string | null;
  service_id: string;         // uuid
  service_name: string;
  price_cents: number;        // integer cents
};
```

## Service

From `services` table and admin responses:

```ts
type Service = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  duration_minutes: number;
  buffer_minutes: number;
  deposit_type: "fixed" | "percentage";
  deposit_value: number;
  is_active: boolean;
  created_at: string;
  service_price?: number | null;    // Mollie-era column, integer cents
  deposit_amount?: number | null;   // Mollie-era column, integer cents
  upcoming_count?: number;          // only in admin-manage-services list
};
```

Note: production frontend still types `deposit_type` and `deposit_value`, but database also has `service_price` and `deposit_amount`. Do not convert cents to euros except for display.

## Customer / Client

From `wp3_admin_client_data` list:

```ts
type Customer = {
  id: string;
  full_name: string | null;
  email: string;
  phone_e164: string | null;
  notes: string | null;
  is_blocked: boolean;
  created_at: string;
  visit_count: number;
  last_visit_at: string | null;
  credit_cents: number;
};
```

Detail action additionally returns raw arrays:

```ts
{
  status: 200;
  bookings: unknown[]; // to_jsonb(bookings rows)
  credits: unknown[];  // to_jsonb(credits rows)
  orders: [];
}
```

## Product

From `products` table/admin response:

```ts
type Product = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  stock: number;
  is_active: boolean;
  image_paths: string[] | null;
  category: "general" | "sealed_cosmetics";
  created_at: string;
};
```

## Order

From `wp4_admin_manage_orders` list:

```ts
type AdminOrder = {
  id: string;
  status: "pending_payment" | "paid" | "ready_for_pickup" | "picked_up" | "cancelled" | "refunded" | "superseded" | "refunded_conflict" | string;
  created_at: string;
  total_cents: number;
  application_fee_cents: number;
  full_name: string | null;
  email: string;
  items_summary: string | null;
};
```

`update_status` returns `order: to_jsonb(orders row)`, which includes database order fields, not the joined `items_summary`.

## Review

From `wp5_admin_manage_reviews` list:

```ts
type AdminReview = {
  id: string;
  booking_id: string;
  customer_id: string;
  rating: number;
  body: string | null;
  is_visible: boolean;
  created_at: string;
  full_name: string | null;
  email: string;
  service_name: string;
  starts_at: string;
};
```

## Availability Rule

```ts
type AvailabilityRule = {
  id: string;
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 Sunday, 1 Monday, ...
  opens_at: string;                   // time, e.g. "10:00:00"
  closes_at: string;                  // time
  is_active: boolean;
  created_at: string;
  max_bookings_per_day: number | null;
};
```

## Blocked Slot

```ts
type BlockedSlot = {
  id: string;
  starts_at: string; // timestamptz ISO
  ends_at: string;   // timestamptz ISO
  reason: string | null;
  created_at: string;
};
```

## Day Override

```ts
type DayOverride = {
  id: string;
  override_date: string;       // date YYYY-MM-DD
  is_closed: boolean;
  opens_at: string | null;     // time
  closes_at: string | null;    // time
  max_bookings: number | null;
  note: string | null;
  created_at?: string;
};
```

## Stats

```ts
type AdminStats = {
  status: 200;
  bookings: {
    total: number;
    completed: number;
    cancelled: number;
    no_show: number;
  };
  no_show_pct: number;
  deposit_revenue_cents: number;
  platform_fee_cents: number;
  return_rate_pct: number;
  reminder_opt_in_pct: number;
  no_show_by_reminder_channel: Record<string, number>;
  new_customers: number;
};
```

## MollieAdminPayment

Authoritative from `wp_mollie_admin_payments`:

```ts
type MollieAdminPayment = {
  id: string;
  booking_id: string;
  mollie_payment_id: string | null;
  payment_mode: "test" | "live" | string | null;
  status: "pending" | "paid" | "refunded" | "partially_refunded" | "failed" | string;
  provider_status: string | null;
  amount_cents: number;
  platform_fee_cents: number; // maps from payments.platform_fee_ex_vat
  paid_at: string | null;
  created_at: string;
  customer_name: string | null;
  customer_email: string | null;
  service_name: string | null;
};
```

Summary:

```ts
type MollieSummary = {
  test: { count: number; paid_cents: number; platform_fee_cents: number };
  live: { count: number; paid_cents: number; platform_fee_cents: number };
};
```

## PlatformInvoice

From `admin-platform-invoices` select:

```ts
type PlatformInvoice = {
  id: string;
  period_start: string;           // date
  period_end: string;             // date
  payment_mode: "test" | "live" | string;
  total_fee_cents: number;
  total_deposits_ex_vat: number;
  platform_fee_ex_vat: number;
  vat_amount: number;
  total_inc_vat: number;
  status: string;                 // current known default: "open"
  created_at: string;
  stripe_invoice_id: string | null;
};
```

No `invoice_number` or `pdf_url` is selected by the current Edge Function.

---

# Function Contracts

## admin-dashboard-data

AUTH: admin required via `requireAdmin`; bearer token required.

Invocation:

```ts
supabase.functions.invoke("admin-dashboard-data", {
  body: { from, to }
})
```

Request:

```ts
{
  from: string; // ISO timestamptz
  to: string;   // ISO timestamptz, exclusive
}
```

Response:

```ts
{
  status: 200;
  bookings: Booking[];
  blocked_slots: BlockedSlot[];
  services: Service[];
}
```

Errors:

```ts
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

Current frontend usage:

```ts
const range = getAgendaFetchRange(selectedDate, view);
body: { from: range.from.toISOString(), to: range.to.toISOString() }
```

Agenda ranges currently sent:

```ts
day:   from selected date 00:00 local-derived Date, to +1 day
week:  from Monday startOfWeek(selected date), to +7 days
month: from first day of month, to first day of next month
year:  from Jan 1 of selected year, to Jan 1 of next year
```

Frontend reads: `payload.status`, `payload.bookings`, `payload.blocked_slots`, `payload.services`.

## admin-update-booking-status

AUTH: admin required via `requireAdmin`; bearer token required.

Invocation:

```ts
supabase.functions.invoke("admin-update-booking-status", {
  body: { booking_id, new_status, refund_policy }
})
```

Request:

```ts
{
  booking_id: string; // uuid
  new_status: "completed" | "no_show" | "cancelled";
  refund_policy?: "none" | string; // frontend sends "none" by default; cancellation may send "credit"
}
```

Response for normal status update:

```ts
{ status: 200; booking_id: string }
```

Cancellation with `new_status: "cancelled"` and `refund_policy !== "none"` first calls cancel prepare. If refund is required it uses Stripe refund, then `wp2_finalize_cancel`.

Possible cancel prepare response before finalization:

```ts
{
  status: 200;
  requires_refund: boolean;
  payment_intent_id: string | null;
  customer_id: string;
  customer_email: string;
  deposit_cents: number;
  action: string;
}
```

Known validation/errors:

```ts
{ status: 400; code: "INVALID_STATUS" }
{ status: 404; code: "BOOKING_NOT_FOUND" }
{ status: 202; code: "REFUND_REQUIRED" } // RPC path when refund policy requires separate handling
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

Current frontend usage:

```ts
body: { booking_id: booking.id, new_status: newStatus, refund_policy: refundPolicy }
```

Frontend reads `result?.status === 200`.

## admin-manual-booking

AUTH: admin required via `requireAdmin`; bearer token required.

Request:

```ts
{
  service_id: string;      // uuid
  starts_at: string;       // ISO timestamptz
  full_name: string;
  email: string;
  phone_e164?: string;     // E.164 or empty; backend converts empty to null
}
```

Response:

```ts
{ status: 201; booking_id: string }
```

Errors:

```ts
{ status: 404; code: "SERVICE_NOT_FOUND" }
{ status: 409; code: "SLOT_TAKEN"; message: "Tijdstip is al bezet" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

Current frontend usage: `body: form` from manual booking state.

Frontend reads `data?.status === 201`.

## admin-manage-availability

AUTH: admin required via `requireAdmin`; bearer token required.

Wrapper behavior:

`action === "add_block"` is special and calls `wp3_admin_add_time_block`.

For all other actions:

```ts
const { action, ...rest } = body;
p_action = action === "delete_block" ? "delete_blocked_slot" : action;
p_payload = body.payload ?? rest ?? {};
```

### action: list

Current frontend:

```ts
body: {
  action: "list";
  payload: {
    date_from: string; // YYYY-MM-DD
    date_to: string;   // YYYY-MM-DD
  }
}
```

Response:

```ts
{
  status: 200;
  rules: AvailabilityRule[];
  blocked_slots: BlockedSlot[];
  day_overrides: DayOverride[];
}
```

### action: list_day_overrides

Request:

```ts
{
  action: "list_day_overrides";
  payload?: { date_from?: string; date_to?: string };
}
```

Response:

```ts
{ status: 200; day_overrides: DayOverride[] }
```

### action: create_rule | update_rule

Current frontend sends:

```ts
{
  action: "create_rule" | "update_rule";
  payload: {
    id?: string;
    weekday: number;
    opens_at: string;              // HH:mm or time
    closes_at: string;             // HH:mm or time
    is_active: boolean;
    max_bookings_per_day: number | null | "";
  }
}
```

Response:

```ts
{ status: 200; id: string }
```

### action: set_max_bookings

Current frontend sends root-level fields, not `payload`:

```ts
{
  action: "set_max_bookings";
  weekday: number;
  max_bookings_per_day: number | null;
}
```

Wrapper passes `rest` as payload.

Response:

```ts
{ status: 200 }
```

### action: delete_rule

Request:

```ts
{ action: "delete_rule"; payload: { id: string } }
```

Response:

```ts
{ status: 200 }
```

### action: add_block

Current frontend sends:

```ts
{
  action: "add_block";
  date: string;       // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string;   // HH:mm
  note?: string;
}
```

Response:

```ts
{
  status: 201;
  id: string;
  conflicts: Array<{
    id: string;
    starts_at: string;
    customer_name: string | null;
    service_name: string;
  }>;
}
```

Errors:

```ts
{ status: 400; code: "INVALID_TIME_RANGE" }
```

### action: delete_block

Current frontend sends:

```ts
{ action: "delete_block"; id: string }
```

Wrapper normalizes to `delete_blocked_slot` with payload `{ id }`.

Response:

```ts
{ status: 200 }
```

### action: create_blocked_slot

Backend supports:

```ts
{
  action: "create_blocked_slot";
  payload: {
    starts_at: string;
    ends_at: string;
    reason?: string;
  }
}
```

Response:

```ts
{ status: 201; id: string; conflicts: Array<{ id: string; starts_at: string; customer_name: string | null; service_name: string }> }
```

Not currently used by production frontend; production uses `add_block`.

### action: delete_blocked_slot

Backend supports direct action:

```ts
{ action: "delete_blocked_slot"; payload: { id: string } }
```

Response:

```ts
{ status: 200 }
```

Production frontend uses alias `delete_block`.

### action: set_override

Current frontend sends root-level fields:

```ts
{
  action: "set_override";
  date: string;              // YYYY-MM-DD
  is_closed: boolean;
  opens_at?: string;         // HH:mm or undefined
  closes_at?: string;        // HH:mm or undefined
  max_bookings: number | null;
  note?: string;
}
```

Wrapper passes root rest as payload.

Response:

```ts
{ status: 200; id: string }
```

### action: delete_override

Current frontend:

```ts
{ action: "delete_override"; date: string } // YYYY-MM-DD
```

Response:

```ts
{ status: 200 }
```

Generic errors:

```ts
{ status: 400; code: "INVALID_ACTION" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

## admin-manage-services

AUTH: admin required via `requireAdmin`; bearer token required.

### action: list

Request:

```ts
{ action: "list" }
```

Response:

```ts
{ status: 200; services: Service[] }
```

Each service includes `upcoming_count`.

### action: upsert

Current frontend sends:

```ts
{
  action: "upsert";
  payload: {
    id?: string;
    name: string;
    description: string | null;
    price_cents: number;
    duration_minutes: number;
    buffer_minutes: number;
    deposit_type: "fixed" | "percentage";
    deposit_value: number;
    is_active: boolean;
  }
}
```

Response:

```ts
{ status: 200; id: string; upcoming_count: number }
```

Errors:

```ts
{ status: 400; code: "INVALID_ACTION" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

Current frontend reads list response `data.services` and does not read upsert response fields.

## admin-client-data

AUTH: admin required via `requireAdmin`; bearer token required.

### action: list

Current frontend:

```ts
{
  action: "list";
  payload: {
    q?: string;
    limit?: number;
    offset?: number;
  }
}
```

Response:

```ts
{ status: 200; customers: Customer[] }
```

### action: update

Current frontend:

```ts
{
  action: "update";
  payload: {
    id: string;
    notes?: string | null;
    is_blocked?: boolean;
  }
}
```

Response:

```ts
{ status: 200 }
```

### action: detail

Backend supports, production frontend does not currently call:

```ts
{ action: "detail"; payload: { id: string } }
```

Response:

```ts
{ status: 200; bookings: unknown[]; credits: unknown[]; orders: [] }
```

Errors:

```ts
{ status: 400; code: "INVALID_ACTION" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

## send-broadcast

AUTH: admin required via `requireAdmin`; bearer token required.

Request:

```ts
{
  title: string;
  body: string;
}
```

Backend behavior:

1. Calls `wp3_broadcast_recipients`.
2. Inserts an `announcements` row.
3. Selects customers with `notification_prefs.marketing_email_opt_in = true`.
4. Sends email via Resend.
5. Logs message results with `wp3_log_broadcast`.

Response:

```ts
{ sent: number; failed: number }
```

Errors:

```ts
{ code: "MISSING_EMAIL_CONFIG" } // HTTP 500
{ code: "SERVER_ERROR" } // HTTP 500
{ code: "FORBIDDEN" } // HTTP 403
```

Current frontend reads `data?.sent` and `data?.failed`.

## admin-manage-reviews

AUTH: admin required via `requireAdmin`; bearer token required.

### action: list

Current frontend:

```ts
{
  action: "list";
  payload: {} | { is_visible: boolean; limit?: number; offset?: number }
}
```

Response:

```ts
{ status: 200; reviews: AdminReview[] }
```

### action: toggle

Current frontend:

```ts
{
  action: "toggle";
  payload: {
    id: string;
    is_visible: boolean;
  }
}
```

Response:

```ts
{
  status: 200;
  review: unknown; // to_jsonb(reviews row), not joined AdminReview
}
```

Errors:

```ts
{ status: 400; code: "INVALID_ACTION" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

## admin-stats

AUTH: admin required via `requireAdmin`; bearer token required.

Current frontend:

```ts
{
  date_from: string; // ISO timestamptz
  date_to: string;   // ISO timestamptz
}
```

Response:

```ts
AdminStats
```

Errors:

```ts
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

Current frontend reads `status`, `bookings`, `deposit_revenue_cents`, `platform_fee_cents`, `no_show_pct`, `return_rate_pct`, `reminder_opt_in_pct`, `new_customers`.

## admin-mollie-payments

AUTH: admin required via `requireAdmin`; bearer token required.

Request:

```ts
{
  date_from: string; // ISO timestamptz
  date_to: string;   // ISO timestamptz
}
```

Response:

```ts
{
  status: 200;
  summary: MollieSummary;
  payments: MollieAdminPayment[];
}
```

Financial truth:

- `amount_cents` is authoritative deposit/payment amount.
- `platform_fee_cents` is authoritative fee excl. VAT mapped from `payments.platform_fee_ex_vat`.
- Do not reconstruct platform fee in frontend.
- `summary.live.platform_fee_cents` and `summary.test.platform_fee_cents` are authoritative grouped totals excl. VAT.

Errors:

```ts
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

Current frontend reads `mollieData.status`, `mollieData.summary`, `mollieData.payments`.

## send-monthly-invoice

AUTH: admin required via `requireAdmin`; bearer token required.

Request:

```ts
{} // body currently empty
```

Backend behavior:

- Computes current month range.
- Calls `wp_mollie_admin_payments`.
- Filters payments where `status === "paid"`.
- Calculates:
  - `deposits_cents`
  - `fee_ex_vat_cents`
  - `vat_cents = Math.round(fee_ex_vat_cents * 0.21)`
  - `total_incl_vat_cents`
- Sends monthly invoice email to fixed recipients.

Response success:

```ts
{
  success: true;
  failed: 0;
  period_label: string; // e.g. "augustus 2026"
}
```

Response email failure:

```ts
{
  code: "EMAIL_SEND_FAILED";
  success: false;
  failed: number;
  period_label: string;
}
```

Server error:

```ts
{ code: "SERVER_ERROR"; success: false }
```

Current frontend reads `data?.success`, `data.period_label`, `data?.code`.

## admin-manage-products

AUTH: admin required via `requireAdmin`; bearer token required.

### action: list

Request:

```ts
{ action: "list" }
```

Response:

```ts
{ status: 200; products: Product[] }
```

### action: upsert

Current frontend:

```ts
{
  action: "upsert";
  payload: {
    id?: string;
    name?: string;
    description?: string | null;
    price_cents?: number;
    stock?: number;              // used on create
    stock_adjustment?: number;   // used on update, can be negative if resulting stock >= 0
    is_active?: boolean;
    image_paths?: string[];
    category?: "general" | "sealed_cosmetics";
  }
}
```

Response:

```ts
{ status: 200; product: Product }
```

Errors:

```ts
{ status: 409; code: "NEGATIVE_STOCK" }
{ status: 400; code: "INVALID_ACTION" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

### action: soft_delete

Backend supports, current frontend does not call:

```ts
{ action: "soft_delete"; payload: { id: string } }
```

Response:

```ts
{ status: 200; product: Product }
```

## admin-manage-orders

AUTH: admin required via `requireAdmin`; bearer token required.

### action: list

Current frontend:

```ts
{
  action: "list";
  payload?: {
    status?: string;
    limit?: number;
  }
}
```

Response:

```ts
{ status: 200; orders: AdminOrder[] }
```

### action: update_status

Current frontend:

```ts
{
  action: "update_status";
  payload: {
    order_id: string;
    status: string; // current UI can pass statuses such as ready_for_pickup, picked_up, paid, cancelled
  }
}
```

Response:

```ts
{ status: 200; order: unknown } // to_jsonb(orders row)
```

Side effects:

- If status is `"ready_for_pickup"` and `data.order` exists, backend may send WhatsApp/email pickup notifications.

### action: cancel_order

Current frontend:

```ts
{
  action: "cancel_order";
  payload: { order_id: string }
}
```

Response: from `wp4_finalize_cancel_order`, exact object depends on RPC. Frontend only checks:

```ts
data?.status === 200
```

Known prepare response before finalization:

```ts
{
  status: number;
  requires_refund?: boolean;
  payment_intent_id?: string | null;
}
```

Errors:

```ts
{ status: 400; code: "INVALID_ACTION" }
{ code: "FORBIDDEN" } // HTTP 403
{ code: "SERVER_ERROR" } // HTTP 500
```

## admin-platform-invoices

AUTH: admin required via `requireAdmin`; bearer token required.

Request:

```ts
{
  limit?: number; // integer, clamped to 1..36; default 24
}
```

Response:

```ts
{
  status: 200;
  invoices: PlatformInvoice[];
  pdf_supported: false;
  invoice_number_supported: false;
}
```

Backend always filters:

```ts
payment_mode === "live"
```

Financial truth:

- `total_fee_cents`
- `total_deposits_ex_vat`
- `platform_fee_ex_vat`
- `vat_amount`
- `total_inc_vat`

These are authoritative backend/database values. Do not reconstruct them in the frontend.

Errors:

```ts
{ code: "FORBIDDEN" } // HTTP 403
{ status: 500; code: "SERVER_ERROR" } // HTTP 500
```

Current frontend calls:

```ts
body: { limit: 24 }
```

Frontend reads `invoiceData.status`, `invoiceData.invoices`, `pdf_supported`, `invoice_number_supported`.

---

# Backend / Frontend Mismatches and Ambiguities

1. `admin-manage-availability` has two block APIs:
   - production frontend uses root-level `action: "add_block", date, start_time, end_time, note`;
   - older backend RPC also supports `create_blocked_slot` with `payload.starts_at`, `payload.ends_at`, `payload.reason`.
   Use production callsite for current UI.

2. `delete_block` is a frontend alias. Edge Function normalizes it to backend RPC action `delete_blocked_slot`.

3. `set_max_bookings`, `set_override`, `delete_override`, and `delete_block` are sent with root-level fields, not nested `payload`. This works only because the Edge Function uses `body.payload ?? rest ?? {}`.

4. `admin-manage-services` production form still sends `deposit_type` and `deposit_value`. Database also has Mollie-era `service_price` and `deposit_amount`; those are not currently written by this admin function.

5. `admin-manage-orders cancel_order` response is not fully defined in the Edge Function source shown here because it returns the result of `wp4_finalize_cancel_order`. Current production UI only checks `status === 200`.

6. `admin-platform-invoices` select does not include `invoice_number` or `pdf_url`. The response explicitly says `pdf_supported: false` and `invoice_number_supported: false`.

7. `send-monthly-invoice` currently computes its own summary from `wp_mollie_admin_payments` rather than using `platform_invoices`.

---

# Lovable Auth / Gate Audit

Checked `C:\Users\idkip\Downloads\rwflow\RW Cutzz Admin Lovable UI`.

Findings:

1. Expected files `src/lib/admin-auth.tsx` and `src/components/admin-gate.tsx` are not present in this Lovable export.
2. `src/routes/__root.tsx` defines:

```ts
const CHROMELESS = ["/admin/login", "/admin/reset-password"];
```

So `/admin/login` and `/admin/reset-password` are excluded from the shell chrome, but there is no real AdminGate implementation in this export.

3. `src/routes/admin.login.tsx` is demo-only. It uses `setTimeout` and `toast.success("Demo-login — auth wordt later aangesloten")`. It does not call Supabase Auth.
4. `src/routes/admin.reset-password.tsx` is also presentation-only. It sets local `sent` state and does not call `supabase.auth.resetPasswordForEmail` or `supabase.auth.updateUser`.
5. Because no AdminGate exists in this export, no redirect-loop can be proven from Lovable code as-is. The risk is instead that auth is not actually wired yet.
6. A user can visually reach `/admin/reset-password`, but recovery-session handling is not implemented in the Lovable export.

Recommendation for Lovable:

- Keep `/admin/login` and `/admin/reset-password` outside any protected AdminGate.
- Wire real Supabase session recovery before protecting reset-password.
- Preserve production admin role check semantics: `user.app_metadata.app_role === "admin"` plus backend `requireAdmin`.
