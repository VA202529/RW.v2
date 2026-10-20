# RW CUTZZ Migration Workspace

This folder is the isolated workspace for the upcoming real RW CUTZZ data migration.
It is intentionally separate from the production app, Supabase migrations, and test
fixtures so raw customer exports are not mixed with application code.

REAL DATA MUST NOT BE IMPORTED AUTOMATICALLY.

## Purpose

The migration will prepare and validate:

- Real Setmore customer data
- Real Setmore appointment and booking data
- Real Setmore service data, if provided
- Real Setmore payment data, if provided
- Real RW CUTZZ reviews

No migration should run directly against production until the dry-run report is
reviewed and an explicit import command is executed with a confirmation flag.

## Folder Guide

- `input/` contains only real data explicitly provided by the owner.
- `input/setmore/` is for Setmore exports such as customer, appointment, service,
  or payment files.
- `input/reviews/` is for real RW CUTZZ review exports.
- `mapping/` documents how incoming records map to existing RW CUTZZ database
  records and fields.
- `scripts/` contains migration-only tooling. Scripts must default to dry-run or
  safe failure.
- `reports/` contains generated dry-run, import, and verification reports.
- `fixtures/` contains fake records for testing importer behavior without real
  customer data.

## Migration Flow

```text
INPUT
↓
PARSE
↓
NORMALIZE
↓
VALIDATE
↓
MAP
↓
DUPLICATE DETECTION
↓
DRY RUN
↓
REPORT
↓
EXPLICIT IMPORT
↓
VERIFY
```

## Dry-Run Process

Run:

```bash
npm run migration:dry-run
```

The dry run scans `migration/input/setmore/` and `migration/input/reviews/`,
summarizes discovered files, and writes a report to `migration/reports/`.
Future parser implementations should extend this command, not bypass it.

The dry-run report must include:

- Customers found, matched, new, ambiguous, and invalid
- Appointments found, valid, invalid, duplicate, and conflicting
- Unmatched customers and services
- Invalid statuses
- Timezone issues
- Reviews found, valid, invalid, customer matches, booking matches, and ambiguous
  matches

## Production Import Process

Run only after a reviewed dry run:

```bash
npm run migration:import -- --confirm-production-import
```

The import command must refuse to run without `--confirm-production-import`.
It must also validate inputs before writing, avoid blind overwrites, and produce
an import report.

## Verification Process

After a future import, run:

```bash
npm run migration:verify
```

Verification must check imported customer count, booking count, review count,
duplicates, orphan records, invalid foreign keys, unexpected changes, booking
statuses, dates/times, and source values.

## Safety Principles

Migration tooling must never:

- Hard-delete bookings
- Remove customers automatically
- Remove services automatically
- Remove barbers or team members automatically
- Overwrite production data blindly
- Modify existing booking history without explicit migration logic
- Import records without validation
- Bypass existing RLS/security architecture

The current database intentionally prevents hard deletion of booking rows through
`bookings_prevent_delete`. Migration tooling must respect that guard.

## Timezone

RW CUTZZ appointment times use `Europe/Amsterdam`. Historical Setmore times must
be parsed with an explicit timezone assumption. The migration must not silently
shift local historical appointments because of UTC parsing.

## Fixtures

Use `migration/fixtures/` for fake test records only. Never place real customer,
booking, payment, service, or review data in fixtures.
