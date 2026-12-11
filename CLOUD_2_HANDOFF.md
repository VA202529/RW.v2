# RW CUTZZ 2.0 · Cloud 2-overdracht

## Revisions en scope

- Cloud-startpunt `79bd109bea2255c759a76128dd91eb21f17ff268` van [draft PR #1](https://github.com/VA202529/RW.v2/pull/1). De eerdere basis is `1ca1130e4ee0ac33b7a8e7b4c10a417457627d90`. De kandidaat is hergebruikt met zijn werk en historie.
- Werkbranch `codex/rw2-cloud-2-platform-completion`. Laatste implementatiecommit `9cc85c07911bf6ef7b98959dfa74c2087f7c27d8`. De uiteindelijke review-HEAD bevat deze overdracht en staat in Git en op de review-PR. De vergelijking gebruikt de Cloud-releasebranch als basis.
- De opgegeven RWFlow-integratiebranch en integratiecommit waren niet beschikbaar op de geverifieerde remote. De bereikbare RWReplit-basis is gecontroleerd en apart gebruikt voor een reminderpaneel, gerichte dienstpatches en financiële leesinterface. De lokale bridge-, refund- en planningpatches konden niet uit de bereikbare refs worden opgehaald. Zie de afzonderlijke workspace-overdracht voor de RWReplit-revisies en het bundle.
- De canonieke beschikbaarheidsengine, agenda en admin-plannings-AI vallen onder Cloud 1. Productie is niet gewijzigd. Er zijn geen echte provideroproepen, betalingen, refunds, facturen of klantberichten uitgevoerd.

## Mijlpaalcommits en gewijzigde onderdelen

| Commit | Onderdeel | Belangrijkste bestanden |
| --- | --- | --- |
| `1c4e494` | M03 callbackmethode en ID-controle, provideruitval en reconciliatie met doubles | `supabase/functions/mollie-webhook/index.ts`, `supabase/functions/_shared/mollie-finalize.ts`, `tests/mollie-edge-handlers.test.mjs` |
| `1a5e2f6`, `3927ffe`, `94e337c` | M07–M08 retourstatus, echte prijs uit snapshot, betaalbewijs en veilig sessiegebonden beheer | `get-booking-summary/index.ts`, storefront `booking-return.ts`, `booking-session.ts`, `api/types.ts`, `routes/boeken/succes.tsx`, `routes/annuleer.tsx` en contracttests |
| `770344a` | M04 monotone holdklok, rekening houden met wachttijd en verversen bij zichtbaarheid | Storefront `booking-hold-clock.ts`, `Countdown.tsx`, `routes/boeken/index.tsx`, `tests/booking-hold-clock.test.mjs` |
| `c27a7b4` | M21–M22 Nederlandse fallback en dataminimalisatie | `supabase/functions/_shared/ai/redaction.ts`, `tools/{public,customer}-support.ts`, `tests/dutch-support-gateway.test.mjs` |
| `e0960a8` | M15 actieve root-admin TypeScript-doel en statussen | `tsconfig.admin.json`, `package.json`, `package-lock.json`, `src/components/status-badge.tsx` |
| `0ae2288` | M09 dashboard toont annuleringen en betaalgeschiedenis afzonderlijk | Storefront `routes/account.tsx` |
| `4fec1a2` | M15 autorisatie en atomair bijwerken van alleen meegestuurde velden | `supabase/functions/admin-manage-services/index.ts`, `_shared/service-edit.ts`, `tests/service-edit-contract.test.mjs` |
| `9cc85c0` | M02 toegestane finale broadcast, geweigerd testadres en provideruitval | `tests/admin-mail-actions.test.mjs` |
| Documentatiecommit | M23 en overdracht | `RW2_REQUIREMENTS_COVERAGE.md`, `RW2_COMPETITOR_AND_COMPLIANCE.md`, `CLOUD_2_HANDOFF.md` |

De Cloud 2-code hergebruikt de eerdere migraties. Er zijn geen nieuwe migraties toegevoegd. Voor uitrol vanaf een eerdere versie blijven de migratievolgorde en Edge-koppelingen uit de [bestaande Local-handoff](docs/rw2-cloud-master/LOCAL_HANDOFF.md) gelden. Houd ook de na de splitsing gemaakte main- en Local-wijzigingen vast. Review de gecombineerde diff vóór een controlled release.

## Uitgevoerde controles

- RWFlow vanuit de root. `node --experimental-test-module-mocks --test`. De volledige suite omvat 158 tests. Daarin zitten 11 communicatietests, 5 nieuwe Mollie-handlertests, rekening-/samenvattingsautorisatie, 46 nieuwe Nederlandstalige AI-scenario’s en 3 tests voor het servicepatchcontract.
- `npm run build` is geslaagd in beide RWFlow-apps. `npm run typecheck:admin` controleert de actieve root-entry `src/main.tsx` en transitieve imports. De storefront is gecontroleerd met `node_modules/.bin/tsc --noEmit` in `RW Cutzz Booking & Shop`. De historische root-prototypebestanden vallen buiten de actieve TypeScript-entry.
- Headless Chromium, zeven gevraagde resoluties. Desktop 1280×800, 1440×900, 1920×1080, mobiel 360×800, 390×844, 430×932 en tablet 768×1024. De fixture test negen reviews en paginering, boekingsnavigatie, formulier, uitsluiting van WhatsApp, hold, herladen, checkout-return en afwezigheid van horizontale overflow en JavaScript-pageerrors. Extra checks op 1440×900 en 390×844 voor ICS-download en de beheerlink zonder token in de URL. Op 1440×900 is een scriptgestuurde tweede tab met gekloonde sessie getest. Twee verschillende synthetische accounts zijn op desktop en mobiel afzonderlijk getoond. Browserfixture, screenshots en exacte commando’s staan in de workspace-overdracht.
- `finance_month_acceptance.sql` op PGlite met de drie echte financiële migraties en minimale synthetische basistabellen. Dit test de jaargrens, maandgrenzen, twee settlements, 125 betalingen en fee-dedupe. `configured_reminder_acceptance.sql` draaide op PGlite met dezelfde aanpak en met de cronsectie buiten de uitvoering. Dit test lease, stabiele retry-ID, verplaatsen en annuleren. De volledige Supabase SQL-test is geblokkeerd op schijfruimte bij het aanmaken van de Docker-container. Daardoor zijn de volledige migratiereeks, Supabase-rollen, pg_cron, echte concurrerende locks en Edge-runtime deze ronde niet integraal herbevestigd.
- RWReplit. Vijf adaptertests plus gerichte TypeScript-check van financepaneel, reminderpaneel en backendservice. De bridgepatch uit M02 passeerde `git apply --check` vóór de aanpassingen. De reminder- en financiële panelen draaiden geïsoleerd in Chromium op 1440×900 en 390×844, met een gesimuleerde transportlaag. De volledige appbuild, browserlogin, Firefox en WebKit staan nog open.
- Gitleaks v8.24.3 vond geen secrets in de nieuwe commitbereiken van beide repositories. De meegeleverde testgegevens zijn synthetisch.

## Integratie door Local

1. **Reconcilieer de branches.** Leg de echte RWFlow-integratiecommit en de lokale RWReplit-bridge-, refund- en planningcommits naast de geverifieerde basissen. Integreer zonder beschikbare lokale wijzigingen te overschrijven. Gebruik de workspace-overdracht voor exacte niet-publieke revisies.
2. **Communicatie.** Combineer de bestaande M02-patch en de actuele Local-bridge. Bevestig na login de zichtbare preview, de servergeconfigureerde enkele synthetische ontvanger, de expliciete bevestiging en afzonderlijke autorisatie. Laat definitieve verzending uitgeschakeld in staging en gebruik een providerdouble.
3. **Betalingen.** Voer de canonieke SQL-suite uit met `python scripts/test-m00.py /tmp/rw2-sql.json --current --concurrency --image docker.io/supabase/postgres:17.12.0.006`. Laat de testomgeving losstaan van echte providerintegraties. Herhaal Edge Runtime-tests met daadwerkelijke RPC, parallelle replays, verplaatsen, verloren callback, uitval en herstelde provider. Verifieer refund aangevraagd, in afwachting, geslaagd, mislukt en handmatige beoordeling aan de hand van bronstatussen. De aangeleverde interfaceverandering geeft alleen geverifieerde uitkomsten weer en automatiseert geen refund.
4. **Hold en klantreis.** Laat een testklok of een trace ander bewijs leveren voor de vijfminutengrens, checkout in gescheiden tabs en late betaling. Gebruik stagingauth voor twee synthetische klanten en controleer dat klant B geen document of afspraak van A kan openen. De storefront gebruikt gastbeheer alleen binnen de tab met de bestaande sessietoken, tenzij de actor als eigenaar is geauthenticeerd.
5. **Gastclaim.** De bestaande `citext UNIQUE` op `customers.email` en auth-trigger betekenen dat bij een gast met hetzelfde adres een ingelogde gebruiker zonder eigen customer-rij kan ontstaan. Beslis eerst met Local over een afzonderlijke koppeling per boeking en hoe een auth-gebruiker zonder customer-rij een profiel krijgt. Bewaar bestaande `bookings.customer_id` en historische records. Laat een serveractie een willekeurig eenmalig token uitgeven voor precies één boeking nadat de oorspronkelijke gastautoriteit is bewezen. Bewaar alleen een hash, vervaldatum en uitgifte-audit. Verbruik onder een lock, controleer Auth server-side, houd een audit van actor en tijd bij en laat herhaling voor dezelfde actor idempotent zijn. Controleer daarnaast parallelle claims, een verlopen token, twee klanten met verschillend account, hetzelfde e-mailadres zonder token, en bestaande beheer-/RLS-rechten. Deze flow is nog niet geïmplementeerd.
6. **Herinneringen.** Laat Local de eerdere pg_cron-migratie afzonderlijk reviewen vóór activatie. Test wijziging van instellingen, leaseverloop, provideruitval en retry rond zomer-/wintertijd en opnieuw plannen. Optioneel 3 uur naast 24 uur. Houd echte verzending en WhatsApp uit.
7. **Financiën.** Gebruik `admin-finance` voor afrekeningen, weekstaat, maandconcept en maandoverzicht. Controleer Mollie-scopes `settlements.read`, `refunds.read`, `chargebacks.read` en de scopes voor bestaande betalingenconfiguratie tegen het werkelijk gekozen Mollie-account. Test met paginering, negatieve correcties, subcentkosten, meerdere uitbetalingen en ontbrekende feevelden. Koppel eventuele export aan dezelfde paginering en filters. Geen echte OAuth-herautorisatie of uitgifte in Cloud.
8. **Dienst en klantbeheer.** Rol de Edge-actie `patch` samen met de RWReplit-bridge uit. Test een synthetische dienst waarbij prijs, buffer, tekst en aanbetaling afzonderlijk veranderen en andere velden gelijk blijven. Controleer klantlijstsortering voor offsetpaginering onder gelijktijdige datawijziging. Touch-Up blijft ongewijzigd.
9. **AI, recht en bedrijfsgegevens.** Herhaal accountautorisatie en kostenplafond met testauth en een goedgekeurde modelconfiguratie. Laat de eigenaar toepassing van wetgeving, handels-/locatiegegevens, retentie, fiscale regels, salonfoto, profielstatus en eventueel een Touch-Up-beschrijving bevestigen. Zie [concurrentie en compliance](RW2_COMPETITOR_AND_COMPLIANCE.md).

## Status

```text
M02_COMMUNICATION_SAFETY=CONTRACT_TESTED_WITH_DOUBLES_STAGING_REPORTED
M03_BOOKING_INTEGRITY=EXISTING_ENGINE_REUSED_LOCAL_CONCURRENCY_REPORTED
M03_WEBHOOK_TESTS=HANDLER_AND_FINALIZER_TESTED_WITH_DOUBLES
M03_PROVIDER_FAILURE_TESTS=TESTED_WITH_DOUBLES
M03_RECONCILIATION=HANDLER_TESTED_E2E_PENDING
M04_FIVE_MINUTE_HOLD=SERVER_RULE_REUSED_STAGING_EVIDENCE_REPORTED
M04_COUNTDOWN=CONTROLLED_CLOCK_AND_CHROMIUM_TESTED
M04_MULTI_TAB_TESTS=CLONED_SESSION_AND_EXPIRY_TESTED_WITH_DOUBLES
M04_CHECKOUT_RETURN_TESTS=PENDING_TO_CONFIRMED_TESTED_WITH_DOUBLES
M05_BOOKING_UX=CORE_FLOW_TESTED_ON_SEVEN_CHROMIUM_VIEWPORTS
M06_WHATSAPP_HIDDEN=VERIFIED_IN_BOOKING_FLOW
M07_CONFIRMATION_AND_ICS=CONTRACT_AND_CHROMIUM_TESTED
M08_CUSTOMER_DOCUMENTS=OWNER_ONLY_RECEIPT_CONTRACT_TESTED_FORMAL_INVOICE_PENDING
M09_CUSTOMER_DASHBOARD=TWO_SYNTHETIC_ACCOUNTS_TESTED
M09_GUEST_CLAIM=PENDING_DATAMODEL_AND_AUTH_INTEGRATION
M10_REVIEWS=NINE_AND_MORE_TESTED_ON_SEVEN_CHROMIUM_VIEWPORTS
M11_ABOUT_PHOTO_SUPPORT=FALLBACK_TESTED_OWNER_PHOTO_PENDING
M12_TOUCH_UP_PRESERVED=YES_EXISTING_SERVICE_UNCHANGED
M15_CUSTOMER_MANAGEMENT=EXISTING_CONTRACT_PAGINATION_ACCEPTANCE_PENDING
M15_SERVICE_EDITING=EDGE_AND_BRIDGE_CONTRACTS_TESTED
M16_REMINDERS=OUTBOX_SQL_AND_ADAPTER_TESTED_CRON_ACTIVATION_PENDING
M17_WEEKLY_MOLLIE_SETTLEMENTS=REPORT_AND_ADAPTER_TESTED_PROVIDER_PENDING
M18_APPLICATION_FEE_ADMINISTRATION=CONCEPT_ADAPTER_TESTED_FISCAL_DECISIONS_PENDING
M19_MONTHLY_FINANCE=SQL_AND_ADAPTER_TESTED_STAGING_PENDING
M21_PUBLIC_AI=TESTED_WITH_MODEL_DOUBLE
M22_CUSTOMER_AI=TESTED_WITH_AUTH_AND_MODEL_DOUBLES
M23_LEGAL_CONCEPTS=DRAFTED_APPLICABILITY_REVIEW_PENDING
M23_GOOGLE_BUSINESS_RESEARCH=EXTERNAL_LOOKUP_BLOCKED_PLAN_DELIVERED
COMPETITOR_RESEARCH_COMPLETE=NO_EXTERNAL_ACCESS_BLOCKED
REQUIREMENTS_COVERAGE_COMPLETE=YES_MATRIX_DELIVERED
RWREPLIT_INTEGRATION_COMPLETE=NO_CHANGED_PANELS_AND_ADAPTERS_FULL_ACCEPTANCE_PENDING
DESKTOP_TESTED=YES_STOREFRONT_CHROMIUM
MOBILE_TESTED=YES_STOREFRONT_CHROMIUM
ROOT_ADMIN_TYPECHECK=PASS_ACTIVE_ENTRY
BUILD_PASSED=YES_BOTH_RWFLOW_APPS
TESTS_PASSED=158_RWFLOW_NODE_5_RWREPLIT_NODE_2_ISOLATED_SQL
TESTS_FAILED=0_FINAL_NODE_FULL_SQL_NOT_RUN
SECRET_SCAN_PASSED=YES_NEW_COMMIT_RANGES
CLOUD_HANDOFF_READY=YES_WITH_OPEN_ITEMS
LOCAL_INTEGRATION_REQUIRED=YES
OWNER_DECISIONS_REQUIRED=YES
FINAL_BRANCH=codex/rw2-cloud-2-platform-completion
FINAL_COMMIT=REVIEW_BRANCH_HEAD
PRODUCTION_CHANGES_MADE=NO
OPEN_BLOCKERS=LOCAL_COMMITS_GUEST_CLAIM_MODEL_FULL_SQL_DISK_EXTERNAL_SOURCES_STAGING
NEXT_ACTION=REVIEW_STACKED_DRAFT_AND_RECONCILE_LOCAL_BRANCHES
```
