# RW CUTZZ Admin Integration Map

This document is for Codex when Lovable UI comes back. Production code remains the functional source of truth.

## Root App / Router

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Root app shell and route-level visual composition.

FUNCTIONAL LOGIC TO KEEP  
Manual path normalization, `navigate()`, `AdminPage`, `LOGIN_ROUTE`, `RESET_ROUTE`, `ADMIN_HOME`.

UI THAT MAY BE REPLACED  
Top-level shell markup, section spacing, loading state visuals.

DATA CONTRACT  
No route loader. State is in React and Supabase client calls.

EVENT HANDLERS TO KEEP  
`navigate`, popstate handling.

AUTH REQUIREMENTS  
All admin pages require `allowed === true`.

ROUTES TO KEEP  
All `/admin/*` routes listed in handoff.

MERGE RISK  
HIGH

## Auth Screens

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Login and reset-password pages.

FUNCTIONAL LOGIC TO KEEP  
`supabase.auth.getUser`, `onAuthStateChange`, `signInWithPassword`, `resetPasswordForEmail`, `updateUser`, `signOut`, `app_metadata.app_role` check.

UI THAT MAY BE REPLACED  
`AuthShell`, `AdminLogin`, `ResetPasswordScreen` presentation.

DATA CONTRACT  
Email/password strings, reset password/confirm password, auth error/message/loading.

EVENT HANDLERS TO KEEP  
`onSubmit`, `onForgotPassword`, `onPasswordChange`, `onBack`.

AUTH REQUIREMENTS  
Must check `user.app_metadata.app_role === "admin"`.

ROUTES TO KEEP  
`/admin/login`, `/admin/reset-password`.

MERGE RISK  
HIGH

## Admin Shell / Navigation

CURRENT PRODUCTION FILES  
`src/main.tsx`  
`src/components/app-header.tsx`  
`src/components/bottom-tab-bar.tsx`  
`src/components/full-sidebar.tsx`  
`src/components/page-header.tsx`  
`src/lib/nav.ts`

LOVABLE UI TARGET  
Responsive admin navigation system.

FUNCTIONAL LOGIC TO KEEP  
`path`, `onNavigate`, `onLogout`, route definitions, mobile More navigation items.

UI THAT MAY BE REPLACED  
Header styling, sidebar, side rail, bottom nav, More bottom sheet.

DATA CONTRACT  
`NAV_ITEMS`, `TABS`, `MORE_ITEMS`.

EVENT HANDLERS TO KEEP  
Navigation buttons call `onNavigate`; logout calls `onLogout`; More closes before navigation.

AUTH REQUIREMENTS  
Visible only after admin auth.

ROUTES TO KEEP  
All current admin route paths.

MERGE RISK  
MEDIUM

## Agenda / Boekingen

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Agenda screen, booking list/cards, booking detail modal, manual booking modal.

FUNCTIONAL LOGIC TO KEEP  
`AdminAgenda`, `ManualBooking`, cache key `agenda:${view}:${date}`, `load`, `updateStatus`, `createManual`.

UI THAT MAY BE REPLACED  
Action bar layout, booking cards, blocked bars, detail modal, manual booking form.

DATA CONTRACT  
`bookings`, `blocked_slots`, `services`; `AdminBooking` fields.

EVENT HANDLERS TO KEEP  
Date/view changes, refresh, booking detail open/close, status buttons, manual booking submit.

AUTH REQUIREMENTS  
Calls privileged Edge Functions through authenticated Supabase session.

ROUTES TO KEEP  
`/admin`, `/admin/boekingen`.

MERGE RISK  
HIGH

## Beschikbaarheid

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Availability rules, day overrides and blockades UI.

FUNCTIONAL LOGIC TO KEEP  
`AdminAvailability`, `load`, `saveRule`, `setMaxBookings`, `addBlock`, `deleteBlock`, `saveOverride`, `deleteOverride`.

UI THAT MAY BE REPLACED  
Forms, rule list, override cards/table, block list, conflict display.

DATA CONTRACT  
`rules`, `blocked_slots`, `day_overrides`, `range`, `rule`, `block`, `override`.

EVENT HANDLERS TO KEEP  
All save/delete/load handlers and payload shapes.

AUTH REQUIREMENTS  
`admin-manage-availability` requires admin.

ROUTES TO KEEP  
`/admin/beschikbaarheid`.

MERGE RISK  
HIGH

## Diensten

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Service editor and service list.

FUNCTIONAL LOGIC TO KEEP  
`AdminServices`, cache `services`, `load`, `save`, `setForm(service)`.

UI THAT MAY BE REPLACED  
Service form grouping, service cards/table, active badge presentation.

DATA CONTRACT  
`name`, `description`, `price_cents`, `duration_minutes`, `buffer_minutes`, `deposit_type`, `deposit_value`, `is_active`, `upcoming_count`.

EVENT HANDLERS TO KEEP  
Refresh, save, edit existing service.

AUTH REQUIREMENTS  
`admin-manage-services` requires admin.

ROUTES TO KEEP  
`/admin/diensten`.

MERGE RISK  
HIGH

## Klanten

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Customer search/list/cards.

FUNCTIONAL LOGIC TO KEEP  
`AdminClients`, cache `clients:${q}`, `load`, `update`.

UI THAT MAY BE REPLACED  
Search bar, customer card layout, notes input presentation, blocked toggle styling.

DATA CONTRACT  
`id`, `full_name`, `email`, `phone_e164`, `visit_count`, `last_visit_at`, `credit_cents`, `is_blocked`, `notes`.

EVENT HANDLERS TO KEEP  
Search input, refresh, blocked toggle, notes `onBlur` update.

AUTH REQUIREMENTS  
`admin-client-data` requires admin.

ROUTES TO KEEP  
`/admin/klanten`.

MERGE RISK  
HIGH

## Aankondigingen

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Broadcast composer and preview.

FUNCTIONAL LOGIC TO KEEP  
`AdminAnnouncements`, `send`, agenda-open template button, `document.execCommand` hooks unless intentionally replaced with equivalent editor behavior later.

UI THAT MAY BE REPLACED  
Composer layout, toolbar presentation, preview card, success/error notice.

DATA CONTRACT  
`title`, `body`, `sent`, `failed`.

EVENT HANDLERS TO KEEP  
Template fill, send broadcast, body input.

AUTH REQUIREMENTS  
`send-broadcast` requires admin.

ROUTES TO KEEP  
`/admin/aankondigingen`.

MERGE RISK  
MEDIUM

## Reviews

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Review moderation list.

FUNCTIONAL LOGIC TO KEEP  
`AdminReviews`, cache `reviews:${filter}`, `load`, `toggle`.

UI THAT MAY BE REPLACED  
Filter chips, review cards/table, stars, visibility toggle.

DATA CONTRACT  
`id`, `full_name`, `email`, `service_name`, `starts_at`, `rating`, `body`, `is_visible`.

EVENT HANDLERS TO KEEP  
Filter, refresh, visibility toggle.

AUTH REQUIREMENTS  
`admin-manage-reviews` requires admin.

ROUTES TO KEEP  
`/admin/reviews`.

MERGE RISK  
MEDIUM

## Statistieken / Maandfactuur

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Metrics dashboard, Mollie payment table, monthly invoice summary.

FUNCTIONAL LOGIC TO KEEP  
`AdminStats`, `load`, `buildInvoiceSummary`, `sendMonthlyInvoice`, date range state.

UI THAT MAY BE REPLACED  
KPI grid, date controls, Mollie table/cards, invoice summary presentation.

DATA CONTRACT  
`stats`, `mollie`, `payments`, calculated totals.

EVENT HANDLERS TO KEEP  
Date changes, refresh, invoice send.

AUTH REQUIREMENTS  
`admin-stats`, `admin-mollie-payments`, `send-monthly-invoice` require admin.

ROUTES TO KEEP  
`/admin/statistieken`.

MERGE RISK  
HIGH

## Webshop

CURRENT PRODUCTION FILE  
`src/main.tsx`

LOVABLE UI TARGET  
Product management and order management tabs.

FUNCTIONAL LOGIC TO KEEP  
`AdminWebshop`, product/order caches, `loadProducts`, `loadOrders`, `saveProduct`, `updateOrder`, `cancelOrder`.

UI THAT MAY BE REPLACED  
Tab presentation, product editor, product list/cards, order list/cards, stock and status visuals.

DATA CONTRACT  
Product: `id`, `name`, `description`, `price_cents`, `stock`, `image_paths`, `category`, `is_active`, `stock_adjustment`.  
Order: `id`, `email`, `items_summary`, `total_cents`, `status`.

EVENT HANDLERS TO KEEP  
Product save, product edit, order status update, cancel order, refresh.

AUTH REQUIREMENTS  
`admin-manage-products` and `admin-manage-orders` require admin.

ROUTES TO KEEP  
`/admin/webshop`.

MERGE RISK  
HIGH

## Shared UI Helpers

CURRENT PRODUCTION FILES  
`src/components/avatar-initials.tsx`  
`src/components/filter-chips.tsx`  
`src/components/kpi-card.tsx`  
`src/components/status-badge.tsx`  
`src/components/ui/*`

LOVABLE UI TARGET  
Reusable visual system.

FUNCTIONAL LOGIC TO KEEP  
Props and event contracts used by `src/main.tsx`.

UI THAT MAY BE REPLACED  
Styling, spacing, density, color, typography.

DATA CONTRACT  
Existing props.

EVENT HANDLERS TO KEEP  
Existing `onClick`, `onChange` callbacks.

AUTH REQUIREMENTS  
None directly.

ROUTES TO KEEP  
N/A.

MERGE RISK  
LOW to MEDIUM

## Explicit Non-Targets

Do not replace these with Lovable backend code:

- Supabase setup
- Auth and admin role checks
- Edge Function names
- Mutation payloads
- Cache TTL behavior
- Database assumptions
- Admin permissions
- Supabase functions
- `supabase/`
- customer app `RW Cutzz Booking & Shop/`
