# Planning 2.0 execution state

## Current phase

Frontend-chain wiring in progress; local database contract is applied.

## Completed in this session

- Configured this RWflow worktree to use isolated local ports 55421–55427; the unrelated `rootsnearby` containers were not stopped or changed.
- Started RWflow locally and applied all migrations, including `20261021120000_atomic_planning_previews.sql`.
- Fixed the Planning migration's `digest` reference for the repository's `extensions` schema.
- Added a server-side proposal-preview RPC and changed the Edge Function to call it instead of relabelling the current-state range preview as a proposed-state preview.
- Added deterministic, bounded proposal normalization (seven weekday entries, sorted non-overlapping intervals, closures, and explicitly replacing date exceptions).
- Replaced the exception-only apply draft with a single transaction that materializes an approved bounded pattern as canonical period-rule/day-override rows, preserves existing overrides by default, locks the booking domain, detects stale state, verifies through the canonical resolver, records an audit, and consumes/stores the idempotent result.
- Added typed Planning proposal/preview/apply contracts through `backend-bridge`, `BarberFlowService`, `RwBackendBarberFlowService`, and `AppDataProvider`.
- Reworked the guided wizard culmination to use server preview, explicit preview-bound confirmation, one stable idempotency key, atomic apply, and provider-authoritative readback.
- Removed the accidental untracked frontend `backend-bridge/pnpm-lock.yaml`.

## Modified feature files

- `supabase/config.toml`
- `supabase/migrations/20261021120000_atomic_planning_previews.sql`
- `supabase/functions/admin-manage-availability/index.ts`

## Known incomplete work

- The wizard and service chain are not connected to preview/apply.
- No database rollback, replay, stale, actor/token, or concurrency integration suite exists yet.
- Do not claim Planning 2.0 code complete.

## Last checks

- `supabase start` completed local schema initialization with the new isolated port set.
- `supabase status` reports local API `http://127.0.0.1:55421` and DB `postgresql://postgres:postgres@127.0.0.1:55422/postgres`.
- `git diff --check` passed for RWflow after the edits.
- `npm test -- --test-name-pattern="availability|resolver|horizon|planning"` passed (13/13).
- `supabase db reset --local` applied the migration after the proposal/apply implementation; the local database reports the resolver-verification apply function.
- The admin package now declares `typescript@5.7.3` in its own devDependencies and the enclosing `Admin-Audit-Hub-1-mooi/pnpm-lock.yaml` is updated. `pnpm run typecheck` passes from the actual admin package directory.
- `node --test tests/planning-workspace.test.mjs` passes (4/4).

## Next executable action

Add independent-session local database integration tests for replay, stale state, token/actor abuse, rollback, and concurrent writers. Complete the frontend production build (the earlier combined command was interrupted during Vite transformation), run browser verification, update `ULTRA_EXECUTION.md`, then commit checked changes.

## November 2026 period-weekday continuation (2026-10-30)

- The canonical period-day model now has an explicit `is_open` state in
  `availability_period_rule_weekdays`. A closed Monday/Sunday is therefore a
  period decision and never silently falls through to the normal week.
- The canonical resolver still gives `day_overrides` precedence, then resolves
  per-weekday period intervals (including pauses), then falls back to the
  normal weekly roster. Existing bookings are read-only resolver inputs.
- The frontend editor and bridge use `weekday_intervals` and display every
  stored weekday separately. Editing a period loads its existing values;
  **Weekrooster overnemen** is only a draft start value. Saving directs users
  to the existing server-preview and explicit-confirmation workflow.
- Passed without Docker: frontend typecheck, frontend production build,
  frontend planning contract tests (5), backend availability/planning static
  contract tests (14), and `git diff --check`.
- Not run: local DB migration/application, SQL runtime integration,
  concurrent transaction writers, token/actor abuse against a live local API,
  or browser E2E. Docker was not started and no production system was read or
  written in this continuation.

**Status: IMPLEMENTATIE AFGEROND — DATABASEVERIFICATIE NOG OPEN. No production GO.**
