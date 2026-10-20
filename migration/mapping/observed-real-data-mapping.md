# Observed Real Data Mapping

Generated from the current dry-run inspection on 2026-08-29.

## Input Files

| Type | File | Sheet | Rows |
| --- | --- | --- | ---: |
| Setmore appointments | `migration/input/setmore/Appointments (1).xlsx` | `Appointments` | 98 |
| Setmore reviews | `migration/input/setmore/Appointments (1).xlsx` | `Reviews` | 58 |
| RW CUTZZ reviews | `migration/input/reviews/reviews.xlsx` | `Blad1` | 58 |

The two review sources contain the same structure and are currently deduplicated
to 58 unique review records by fingerprint.

## Appointment Structure

Columns:

- `Appointment date`
- `Appointment time`
- `Customer name`
- `Customer ID`
- `Company Name`
- `Service/class/event`
- `Meeting Type`
- `Cost`
- `Team member`
- `Country code`
- `Phone`
- `Email`
- `Label`
- `Status`
- `Comments`
- `Booking ID`
- `Booked via`
- `Booked on`
- `Address`
- `City`
- `State`
- `Country`
- `Zipcode / Postal code`

Date/time format observed:

- Date: `29 Aug 2026`
- Time range: `11:30 AM - 01:00 PM`
- Timezone assumption: `Europe/Amsterdam`

## Service Mapping

| Setmore Service | Count | Proposed RW Mapping | Status |
| --- | ---: | --- | --- |
| `Kids Fade ( 5 t/m 15 )` | 24 | `Kids Fade (5 t/m 15)` | Matched by normalized exact name |
| `Only Hairline` | 2 | `Only Hairline` | Matched by exact name |
| `RWCUT + BEARD` | 1 | `Knippen + Baard` | Matched by explicit alias |
| `Taper/low/midfade-hairline` | 67 | TBD | Manual review required |
| `Propplekken` | 1 | TBD | Manual review required |
| `bday` | 1 | TBD | Manual review required |
| `Vrouw Bday` | 1 | TBD | Manual review required |
| `Vrouw bday` | 1 | TBD | Manual review required |

Do not import unmatched services blindly. Either map them to an existing active
RW service with explicit approval or create approved services before import.

## Status Mapping

| Setmore Status | RW Status | Count |
| --- | --- | ---: |
| `Confirmed` | `confirmed` | 87 |
| `Cancelled` | `cancelled` | 11 |

## Current Blockers

- `bookings.source` must allow `setmore_import` before production import.
- 71 appointment rows still have unmatched services.
- 2 confirmed appointment rows share start times that conflict with the current
  active slot uniqueness rule.
- 4 source customers lack both usable email and phone data.
- Reviews do not include enough booking/customer identifiers for safe automatic
  insertion into the current `reviews` schema.

## Review Structure

Columns:

- `id`
- `naam`
- `rating`
- `review`
- `periode`

The current `reviews` schema requires both `booking_id` and `customer_id`.
Because these review exports only contain name, rating, body, and rough period,
they should not be imported automatically until a safe matching strategy is
approved.
