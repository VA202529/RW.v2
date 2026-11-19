# RWflow backend status — 2026-11-19

**RWFLOW_READY_FOR_FRONTEND = NO**

**PRODUCTION_READY = NO**

Audit en veilige lokale herstelronde afgerond. Backend is nog niet aantoonbaar volledig betrouwbaar. Productie en Downloads-checkout zijn ongemoeid gelaten. Zie `RWFLOW_BACKEND_AUDIT.md` voor bewijs per onderdeel, risico's en testgrenzen.

| Bewijsniveau | Status |
|---|---|
| CODE PASS | Alle 48 Edge entrypoints typechecken; gerichte input/handlerchecks |
| STATIC PASS | 36 migraties geparsed; 8 nieuwe PL/pgSQL bodies; gerichte contracttests; whitespace |
| MOCK PASS | Admin/manual/no-email, foutafhandeling, Molliebedrag/fee, onderhoudsautorisatie en Resend-batchmapping |
| DATABASE PASS | Niet geclaimd |
| BLOCKED / NOT TESTED | DB-integratie/races/RLS/DST, provider-sandbox en live pariteit |

56 Node-tests geslaagd, waarvan 16 nieuw. Nieuwe testtools hebben geen runtime-projectdependency toegevoegd; `pglast` en eventueel `psycopg` zijn ontwikkeltools. Deno-config voegt React-typen toe voor bestaande mailtemplates.

## Voorbereide migraties, niet toegepast

1. `20261110093000_optional_admin_booking_email.sql` — verbeterde admin-only variant; null kolom, validatie, verlopen holds.
2. `20261119090000_checkout_payment_snapshot.sql` — checkoutstatus vóór replay, snapshotfee, lock.
3. `20261119100000_planning_integrity.sql` — normalisatie/hash/preview/apply/token/replay/grants.
4. `20261119110000_payment_capacity_and_customer_access.sql` — Mollieoverlap, refundterminaliteit, statusovergangen, klant-updatevelden.
5. `20261119120000_period_weekday_readback.sql` — `weekday_intervals` in readback, oude periodewrites vereisen preview.

Eerdere `20261020100000` en `20261021120000` zijn vereisten. Welke eerdere migraties productie nog mist is **onbekend**: productiehistorie is niet geraadpleegd. Voer geen selectie blind uit. De Downloads-migratie `20261110090000_optional_booking_email.sql` hoort niet bij deze reeks.

## Blokkerende vervolgstappen

- Bewezen eigenaarschap vóór inzet klanttegoed in publieke checkout.
- Legacy Stripe finalisatie, paid-statusvalidatie en herstelbare webhookretry.
- Atomair/herstelbaar cancellationcontract en echte Mollie-adminrefundstatus.
- Effectieve planningpreview bij concurrerende periodeprioriteiten en consistente bevestiging van overige planningwrites.
- Geïsoleerde DB-tests uitvoeren; concurrency uitbreiden naar alle boekings-/betaalwriters.
- Null-email klantselectie/deduplicatie en notification-outbox expliciet ontwerpen voor fase 2.

## Commitregistratie

- `60f3714` — `fix(planning): harden preview apply and weekday readback`.
- `3a12428` — `fix(backend): stabilize manual bookings payments and authorization` (inclusief 16 regressietests en behoud van bestaande consent-fix).
- Documentatie en voorbereide DB-tests: commit `docs(audit): record backend evidence blockers and database test plan`; hash in de oplevering/git-log.

Geen push, merge of deployment. Bij oplevering mogen alleen de reeds bestaande
`supabase/.temp/cli-latest` en `supabase/.branches/` als lokale restwijzigingen zichtbaar zijn.
