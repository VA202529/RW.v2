# RWFlow Canonical Code Boundaries

Phase 1 AI work must target only the canonical RW CUTZZ implementation paths below.

## Canonical

- Admin frontend: `src/main.tsx`
- Customer frontend: `RW Cutzz Booking & Shop/`
- Backend: `supabase/functions/*`
- Database and business logic: `supabase/migrations/*`
- Auth boundary: existing Supabase Auth, `requireAdmin`, `wp3_is_admin_user`, RLS, and existing token flows

## Non-Canonical / Legacy / Mock

- `src/pages/*`
- `RW Cutzz Lovable UI/`
- `src/lib/mock-data`
- Extracted Lovable/admin handoff folders

Do not delete legacy code in Phase 1. AI development should ignore these paths unless a later cleanup task explicitly targets them.
