# RW CUTZZ Admin Lovable Handoff

## A. Wat BarberFlow/RW CUTZZ Admin Is

BarberFlow Admin is het aparte beheerdersportaal voor RW CUTZZ. Het beheert agenda, boekingen, klanten, diensten, beschikbaarheid, reviews, statistieken, maandfacturen, webshopproducten en webshopbestellingen.

Production admin frontend:

`C:\Users\idkip\Downloads\rwflow`

Vercel project:

`barberflow-admin`

Nieuwe production admin URL:

`https://admin.rwcutzz.com`

Lovable wordt alleen de visuele source of truth. De bestaande admin-app blijft functioneel leidend.

## B. Alle Adminpagina's

Actieve routes worden handmatig gemapt in `src/main.tsx`, niet via TanStack Router.

- `/admin` -> Agenda
- `/admin/boekingen` -> Agenda/boekingenweergave, zelfde component als agenda
- `/admin/klanten` -> Klanten
- `/admin/webshop` -> Webshop
- `/admin/diensten` -> Diensten
- `/admin/aankondigingen` -> Aankondigingen
- `/admin/reviews` -> Reviews
- `/admin/beschikbaarheid` -> Beschikbaarheid
- `/admin/statistieken` -> Statistieken
- `/admin/login` -> Login
- `/admin/reset-password` -> Reset password

Legacy/mock routes in `src/pages/*` zijn niet de actieve productie-app. Niet gebruiken als functionele bron.

## C. Navigation Model

Mobile:

- Bottom navigation met 5 items: Agenda, Boekingen, Klanten, Webshop, Meer.
- Meer opent een bottom sheet met Diensten, Aankondigingen, Reviews, Beschikbaarheid, Statistieken.
- Bottom sheet sluit bij navigatie en via backdrop/close button.

Tablet:

- `SideRail` met icon-only navigatie vanaf `md`.

Desktop:

- `FullSidebar` met volledige labels vanaf `lg`.

Bronbestanden:

- `src/components/bottom-tab-bar.tsx`
- `src/components/full-sidebar.tsx`
- `src/lib/nav.ts`

## D. Huidige Mobile/Tablet/Desktop UI

Mobile heeft een sticky `AppHeader`, scrollbare main content en fixed bottom nav. Tablet gebruikt een smalle side rail. Desktop gebruikt een linker sidebar.

De huidige UI is functioneel, maar visueel nog rauw in formulieren, datarijen en sommige action bars.

## E. Geconstateerde Responsive Problemen

Agenda:

- Datum, Vernieuwen en Handmatige booking passen mobiel niet goed in een rij.
- Handmatige booking kan rechts buiten de viewport vallen.
- Lovable moet actions mobiel stacken of logisch groeperen.

Klanten:

- Lange e-mailadressen kunnen buiten customer cards lopen.
- De huidige `tableRow clientRow` probeert te veel velden naast elkaar te tonen.
- Lovable moet mobiel duidelijke kaartstructuur gebruiken met wrapping/truncation.

Webshop admin:

- Productformulier is functioneel maar visueel vlak.
- Velden missen duidelijke grouping en prioriteit.
- Mobile 1 kolom, tablet 2 kolommen, desktop eventueel editor + lijst.

Meer bottom sheet:

- Concept behouden.
- Visueel verbeteren met eigen scroll area, max-height, safe-area padding en duidelijke item hierarchy.

Bottom navigation:

- Concept behouden.
- Mag visueel verbeterd worden, maar niet verwijderen.

## F. Welke UI Lovable Mag Veranderen

Lovable mag redesignen:

- Login card
- Reset-password screen
- Admin shell layout
- Mobile top app bar
- Bottom navigation
- Meer bottom sheet
- Sidebar/siderail styling
- Page headers
- Cards
- Tables/lists
- Forms
- Filter chips
- Status badges
- KPI cards
- Modals/drawers presentation
- Empty states
- Buttons, spacing, typography, grids

## G. Welke Business Logic Niet Opnieuw Gebouwd Hoeft Te Worden

Niet vervangen:

- Supabase client setup
- Login/auth/session handling
- `app_metadata.app_role === "admin"` frontend check
- All `supabase.functions.invoke(...)` calls
- Section cache with 5-minute TTL
- Query payloads
- Mutation payloads
- Status update logic
- Customer update logic
- Product/order mutations
- Availability mutations
- Monthly invoice trigger
- Logout/reset flows

Lovable hoeft geen database, Supabase architecture, auth, permissions, API, booking backend, webshop backend or order backend te maken.

## H. Data Contracts

### Agenda / Bookings

From `admin-dashboard-data`:

- `bookings[]`
- `blocked_slots[]`
- `services[]`

Booking fields used:

- `id`
- `starts_at`
- `ends_at`
- `status`
- `source`
- `deposit_cents`
- `customer_name`
- `customer_email`
- `phone_e164`
- `service_id`
- `service_name`
- `price_cents`

Manual booking payload:

- `service_id`
- `starts_at`
- `full_name`
- `email`
- `phone_e164`

Status mutation:

- `booking_id`
- `new_status`
- `refund_policy`

### Customers

From `admin-client-data`:

- `id`
- `full_name`
- `email`
- `phone_e164`
- `visit_count`
- `last_visit_at`
- `credit_cents`
- `is_blocked`
- `notes`

Update payload:

- `id`
- `is_blocked`
- `notes`

### Webshop Product

Product fields used:

- `id`
- `name`
- `description`
- `price_cents`
- `stock`
- `image_paths`
- `category`
- `is_active`
- `stock_adjustment`

Category values used:

- `general`
- `sealed_cosmetics`

### Orders

Order fields used:

- `id`
- `email`
- `items_summary`
- `total_cents`
- `status`

Order mutations:

- `update_status`: `{ order_id, status }`
- `cancel_order`: `{ order_id }`

Statuses used:

- `paid`
- `ready_for_pickup`
- `picked_up`
- `cancelled`

### Services

Service fields used:

- `id`
- `name`
- `description`
- `price_cents`
- `duration_minutes`
- `buffer_minutes`
- `deposit_type`
- `deposit_value`
- `is_active`
- `upcoming_count`

### Availability

Rules:

- `id`
- `weekday`
- `opens_at`
- `closes_at`
- `is_active`
- `max_bookings_per_day`

Day overrides:

- `id`
- `override_date`
- `is_closed`
- `opens_at`
- `closes_at`
- `max_bookings`
- `note`

Blocked slots:

- `id`
- `starts_at`
- `ends_at`
- `reason`

### Reviews

Review fields used:

- `id`
- `full_name`
- `email`
- `service_name`
- `starts_at`
- `rating`
- `body`
- `is_visible`

Mutation:

- `toggle`: `{ id, is_visible }`

### Statistics

From `admin-stats`:

- `bookings.total`
- `no_show_pct`
- `deposit_revenue_cents`
- `platform_fee_cents`
- `return_rate_pct`
- `new_customers`

From `admin-mollie-payments`:

- `payments[]`
- `amount_cents`
- `platform_fee_cents`
- `status`
- `payment_mode`
- `customer_name`
- `customer_email`
- `service_name`

Monthly invoice:

- Button calls `send-monthly-invoice` with empty body.

## I. Routes

Keep these exact routes:

- `/admin`
- `/admin/boekingen`
- `/admin/klanten`
- `/admin/webshop`
- `/admin/diensten`
- `/admin/aankondigingen`
- `/admin/reviews`
- `/admin/beschikbaarheid`
- `/admin/statistieken`
- `/admin/login`
- `/admin/reset-password`

## J. Auth/Security Context

Frontend auth:

- Supabase client uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Login uses `supabase.auth.signInWithPassword`.
- Reset uses `supabase.auth.resetPasswordForEmail`.
- Password update uses `supabase.auth.updateUser`.
- Logout uses `supabase.auth.signOut`.
- Admin frontend checks `user.app_metadata.app_role === "admin"`.

Backend authorization:

- Edge Functions call `requireAdmin(req)`.
- `requireAdmin` reads bearer token, validates it with Supabase Auth, then calls RPC `wp3_is_admin_user`.
- `wp3_is_admin_user` checks `auth.users.raw_app_meta_data ->> 'app_role' = 'admin'`.

No service-role key belongs in frontend code.

## K. Domain

New admin domain:

`https://admin.rwcutzz.com`

Current reset redirect in code:

`https://admin.rwcutzz.com/admin/reset-password`

No hardcoded `barberflow-admin.vercel.app` was found in active `src/main.tsx`.

## L. Wat Codex Later Opnieuw Koppelt

Codex will later merge Lovable visuals into production while preserving:

- existing route contracts
- existing Supabase auth
- existing Edge Function calls
- current mutation payloads
- current cache/invalidation behavior
- current data types and fields
- current security checks

## M. Lovable As Visual Source Of Truth

Lovable should create a polished responsive admin UI for mobile, tablet and desktop using the current screens and data contracts above. It must not rebuild backend, auth, Supabase, permissions or database logic.

Design targets:

- 320
- 375
- 390
- 430
- 768
- 820
- 834
- 912
- 1024
- desktop

Priority:

- no horizontal overflow
- touch-friendly controls
- mobile cards stack cleanly
- tablet uses extra space
- desktop feels like a real admin dashboard
