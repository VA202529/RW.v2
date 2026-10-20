# Migration Mapping Template

## Source Files

| Source | File | Notes |
| --- | --- | --- |
| Setmore customers | TBD | Provided later |
| Setmore appointments | TBD | Provided later |
| Setmore services | TBD | Provided later |
| Setmore payments | TBD | Provided later |
| RW CUTZZ reviews | TBD | Provided later |

## Customer Mapping

Target table: `customers`

Match candidates:

- Email exact match after trim/lowercase
- Phone exact match after normalization
- Full name normalized match
- Combined name + phone or name + email

Required classification:

- `existing customer`
- `new customer`
- `ambiguous match`
- `invalid customer`

## Service Mapping

Target table: `services`

Required report fields:

- Setmore service
- RW service
- Match confidence
- Unmatched status
- Ambiguous status

Do not blindly create duplicate services.

## Appointment Mapping

Target table: `bookings`

| Setmore Field | RW Field | Notes |
| --- | --- | --- |
| customer reference | `customer_id` | Must map through validated customer matching |
| service reference | `service_id` | Must map through validated service matching |
| start time | `starts_at` | Interpret as Europe/Amsterdam unless source proves otherwise |
| end time | `ends_at` | Preserve historical duration when valid |
| status | `status` | Use controlled status mapping below |
| source | `source` | Prefer `setmore_import` if compatible with schema |
| deposit/payment | `deposit_cents` | Use provided payment data if reliable, otherwise document fallback |
| created time | `created_at` | Use source created time only if provided and trustworthy |

## Status Mapping

Inspect current booking status constraints before finalizing.

| Setmore Status | RW Status | Notes |
| --- | --- | --- |
| Booked / Confirmed / Scheduled | `confirmed` | Tentative mapping |
| Completed / Done | `completed` | Tentative mapping |
| Cancelled / Canceled | `cancelled` | Tentative mapping |
| No Show / No-show | `no_show` | Tentative mapping |
| Unknown | invalid | Must be reviewed |

Do not invent new statuses without a database migration and explicit approval.

## Review Mapping

Target table: `reviews`

Reviews are linked to bookings/customers. Matching should attempt:

- Review email/name to customer
- Review date/service to booking
- Review text/rating duplicate detection

Do not create fake bookings solely to attach reviews unless the data model
requires it and the decision is documented here.

## Timezone

Default assumption: `Europe/Amsterdam`.

Document any source timezone evidence here before parsing historical appointment
times.

## Manual Decisions

| Record | Issue | Decision | Approved By |
| --- | --- | --- | --- |
| TBD | TBD | TBD | TBD |
