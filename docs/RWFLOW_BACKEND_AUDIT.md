# RWflow backend audit — 2026-11-19

**RWFLOW_READY_FOR_FRONTEND = NO**

**PRODUCTION_READY = NO**

Fase 1 uitgevoerd op broncode, lokale handlers met gemockte afhankelijkheden, typechecks en SQL-parsing. Geen productieconnectie, migratie, deployment, echte betaling/refund of bericht uitgevoerd. De herstelmigraties zijn voorbereid, niet toegepast. Een groen lokaal testresultaat is geen bewijs van transactieveiligheid op PostgreSQL.

## Repository en bewijsbasis

- Officiële worktree: `C:\Users\idkip\RW-CUTZZ-IMPLEMENTATION\rwflow`, branch `codex/ultra-rwflow`, remote `https://github.com/VA202529/RW.v2.git`.
- Start-HEAD `85a6f69`, voorafgegaan door `5c85b5d` en `7f68902`. Planning-commit aanwezig. Geen fetch/push/merge uitgevoerd; remote deploymentpariteit onbekend.
- Bij aanvang gewijzigd: `supabase/.temp/cli-latest`, `admin-update-booking-status/index.ts`; ongetrackt `supabase/.branches/`. Temp/branches blijven buiten commits. De bestaande consent-fix in de adminhandler is behouden, gecontroleerd en meegenomen in de herstelcommit.
- Downloads-checkout: branch `storefront-rw-favicon`, HEAD `e0c5ee2`, met `bd5f719` voor publieke optionele e-mail en veel staged/unstaged wijzigingen. Niets daarin geschreven of gestaged.
- Vergelijking van alle bestanden in `supabase/functions`, `supabase/migrations` en `tests`, met CRLF-normalisatie: de meeste extra Downloads-wijzigingen zaten al in de officiële worktree. Unieke relevante migratie `20261110093000_optional_admin_booking_email.sql` beoordeeld en verbeterd overgenomen. De publieke `20261110090000_optional_booking_email.sql` is bewust niet overgenomen: publieke validatie moest behouden blijven. Defensieve null-emailguards uit Downloads beoordeeld en waar relevant overgenomen.
- `RWreplit` alleen gelezen. Bridge bevat preview/apply en verwacht `weekday_intervals`. De ongetrackte frontendhandoff is ongemoeid gelaten.
- Bestaande `security/SECURITY_AUDIT.md` is historisch: OAuth-state en booking-summary zijn inmiddels gewijzigd. Dat rapport is geen actuele deploymentverklaring.
- `PLANNING_2_0_EXECUTION_STATE.md` bevat oudere, deels tegenstrijdige runtimeclaims; de aanvulling van deze audit begrenst die expliciet.
- Supabase-config gebruikt lokale poorten 55421–55427. Productie-ID `fgpjnwcgjexxkzlasxqk` is uitsluitend een beschermde referentie. Geen remote migratielijst of secrets opgevraagd.

## Testbewijs

| Controle | Resultaat | Grenzen |
|---|---|---|
| `node --test tests/*.test.js` | 56/56 PASS | Combinatie CODE, STATIC en MOCK; geen DB/provider-E2E |
| Nieuwe `backend-stabilization.test.js` | 16/16 PASS | Werkelijke TS-handlers uitgevoerd met gemockte imports; netwerk verboden behalve lokale fetch-stub |
| Deno 2.9.6 `check`, alle 48 `*/index.ts` | CODE PASS | Met `supabase/functions/deno.json`; compileert ook geïmporteerde code, voert handlers niet uit |
| Deno lint inputhelper + manual-booking | CODE PASS | Twee bestanden; geen claim dat alle bestaande code lintvrij is |
| `python scripts/check-backend-sql.py` | STATIC PASS | 36 migraties, 8 nieuwe PL/pgSQL-blokken en acceptatie-SQL; geen catalogus/type-/runtimebewijs |
| `git diff --check` | STATIC PASS | Whitespacecontrole |
| Nieuwe concurrency-runner | STATIC PASS | Python-syntax gecontroleerd; niet uitgevoerd |
| PostgreSQL, RLS, migraties toepassen, echte races | BLOCKED / NOT TESTED | Docker-daemon niet bereikbaar; geen bevestigde geïsoleerde DB of psql beschikbaar |
| Provider-sandbox, live Edge runtime, browser-E2E | NOT TESTED | Geen echte berichten, betalingen of refunds uitgevoerd |

De zeven bestaande OAuth-tests gebruiken een apart mockmodel, niet de echte databaseconsume-operatie. De meeste eerdere availability/planning-tests zoeken broncodepatronen. Hun namen met “concurrent” of “atomic” mogen niet als DATABASE PASS worden gelezen.

## A–G auditmatrix

| Onderdeel | Status | Bewijs, risico en vervolgstap |
|---|---|---|
| A: publieke holds | PARTIAL | Canonieke availabilitycheck, domeinlock, terms/e-mailverplichting, limieten per e-mail/IP en expiry in `20260925000000`. Replay heeft geen volwaardig request/result-idempotencycontract. Publieke runtime, abuse en races testen. |
| A: exclusieve slots | PARTIAL | Hold/manual/reschedule gebruiken dezelfde advisory lock en overlapcheck. Mollie-finalisatie nu ook. `uniq_active_slot` beschermt alleen gelijke starts; legacy Stripe en directe admin-DML zijn nog geen universeel intervalconstraint. Geen “nooit dubbel” garantie. |
| A: manual booking | PARTIAL | CODE/MOCK PASS voor null/lege/geldige/ongeldige e-mail, autorisatie, foutafhandeling en niet-blokkerende adminmelding. SQL-migratie houdt public inputcontract intact. DATABASE PASS vereist. |
| A: annuleren/verplaatsen/statussen | PARTIAL | Bestaande consent-fix behouden; credit-refundfout gecorrigeerd; statusovergangen begrensd. Reschedule behoudt bestaande afspraken via geautoriseerde RPC. Refund/retry en admindeadlinebeleid blijven open. |
| B: klanten | PARTIAL | `citext`-unique e-mail en Auth-relatie aanwezig. SQL-null toegestaan voor manual. Interne velden niet meer updatebaar door gewone authenticated klanten na migratie. Zonder e-mail is geen betrouwbare identiteit beschikbaar: geen automatische samenvoeging op naam/telefoon. |
| C: beschikbaarheid | PARTIAL | Weekrooster, intervallen/pauzes, overrides, periodeprioriteit, blokken, buffer, horizon en Europe/Amsterdam aanwezig. Weekdagclosed-state en readback gecorrigeerd. DST-grensdagen en prioriteit bij edit niet DB-getest. |
| D: Planning 2.0 | PARTIAL | Normalisatie, actor/token, expiry, statehash inclusief childtabellen, serialisatie, replay, atomaire audit/readback en conflictinfo voorbereid. Preview meldt `applied:false`. Echte rollback/stale/concurrency/lock-loadtests ontbreken; beperkingen hieronder. |
| E: betalingen | PARTIAL | Prepared snapshot i.p.v. actuele serviceprijs; providerid/mode/EUR/bedrag wordt bij Mollie-finalisatie gecontroleerd; terminale refund-replays beschermd. Creditautorisatie, legacy Stripe en volledige refund lifecycle blokkeren GO. |
| F: auth/RLS | PARTIAL | Alle adminhandlers gebruiken `requireAdmin` (settings-get is bewust publiek); rol komt uit `raw_app_meta_data.app_role`. Nieuwe apply-grants en onderhoudsguards. RLS/catalogus/JWT-gatewaypariteit alleen met geïsoleerde/live read-only verificatie aantoonbaar. |
| G: diensten/prijzen | PARTIAL | Admin CRUD, active-services-filter, DB-centen en Mollie-snapshot aanwezig. Prijswijziging versus bestaande booking/remaining bedrag vereist runtimecheck. |
| G: communicatie | PARTIAL | Null ontvanger wordt overgeslagen; adminmelding blijft mogelijk; batchproviderids gecorrigeerd. “Once” is select-then-send: geen atomair outbox/exactly-oncebewijs. |
| G: reviews | PARTIAL | Reviewtoken, aanvraag, publieke listing, adminmoderatie aanwezig; tokenownership/expiry en null-email lifecycle DB/E2E open. |
| G: webshop | PARTIAL | Product/voorraad/order/expiry/Stripe-routes aanwezig; onderhoud auth hersteld. Concurrency en betaalde orderfinalisatie niet end-to-end geverifieerd. |
| G: rapportage/facturen | PARTIAL | Stats, dashboard, Molliebetalingen, maand/platformfacturen aanwezig. `admin-platform-invoices` meldt expliciet `pdf_supported:false`, `invoice_number_supported:false`. Niet alsnog als volwaardige facturatiemodule gebouwd. |
| G: instellingen | PARTIAL | `booking_open` publiek leesbaar, mutatie admin-only, system_settings service-only. Cron/secretconfig en operationele scheduler niet gecontroleerd. |

## Bevindingen en veilige fixes

### F01 — P1: manual e-mailketen onvolledig — opgelost in code, DB open

Downloads-migratie zette lege input om naar null maar `customers.email` bleef NOT NULL. De handler valideerde aangeleverde e-mail niet. De verbeterde migratie laat de kolom null toe, valideert e-mail/naam/telefoon server-side en ruimt verlopen holds onder de bestaande domeinlock op. De handler normaliseert ontbrekend/leeg naar null en geeft 400 bij foutieve input. Mailhelper slaat ontbrekende ontvangers over zonder providercall of fictieve sent-log; adminmelding blijft onafhankelijk. Admin-reschedule rapporteert nu ook `skipped`/`failed` eerlijk.

### F02 — P1: Planning apply-grants, replay en stale state — opgelost in code, DB open

`20261021120000` revoke-te apply niet, controleerde null token niet fail-closed en las idempotency vóór de domeinlock. Statehash miste period-weekday- en override-intervaltabellen. De herstelmigratie beperkt execution tot service_role, controleert token/actor vóór replay, serialiseert vóór idempotencylookup en neemt resolverchildtabellen/diensten/settings op in de hash. Table locks omvatten ook legacy/directe rosterwriters. Lockvolgorde en belasting moeten met onafhankelijke sessies worden getest.

PostgreSQL kent nieuwe functies standaard EXECUTE voor PUBLIC toe; dit is de reden voor de expliciete revoke, niet een bewezen live exploit: [officiële PostgreSQL-documentatie](https://www.postgresql.org/docs/current/sql-createfunction.html).

### F03 — P1: preview/apply/readback wijken af — grotendeels opgelost, beperkingen open

Preview gebruikte timestamp-plus-integer-aritmetiek, negeerde `replaceOverride` bij behoud en had inconsistente intervalkeys. Apply kon nieuw geschreven overrides overslaan tijdens verificatie en materialiseerde gesloten weekdagen als persistente dagoverrides. Herstel: datumreeks, uniforme `after.intervals`-keys, dezelfde overridebeslissing, oorspronkelijke overrides apart bewaren, gesloten dagen als period-weekdays, actuele child-readback. Nieuwe periodes krijgen deterministisch hogere prioriteit dan bestaande periodes. Legacy periode-create/update/upsert krijgt `PLANNING_PREVIEW_REQUIRED` in plaats van nieuwe velden stilzwijgend te verliezen.

Preview bevat nu `conflicting_appointments`, `appointments_preserved:true` en `applied:false`. Conflicten betreffen afspraken buiten voorgestelde openingsintervallen, niet een volledige capaciteit/bufferanalyse. Bij edit van een bestaande periode met een hogere concurrerende periode kan de abstracte preview nog verschillen van effectieve prioriteit; apply-verificatie moet dan rollback afdwingen. Dit blijft een frontend-GO-blokkade tot DB-verificatie/verdere correctie.

### F04 — P1: checkoutbedrag negeert tegoed — opgelost in code, DB open

Mollie Edge las `services.deposit_amount` opnieuw en gebruikte fee 0.61, terwijl de RPC een lager `amount_due_cents` na creditgebruik kon opslaan. Nu gebruikt de request het prepared bedrag en matching fee; replay-RPC retourneert dezelfde fee. Een verlopen/niet-betaalbare hold wordt vóór hergebruik geweigerd. MOCK PASS: prepared 300 cent en 36 cent fee leiden exact tot EUR 3.00/0.36. Geen echte betaling uitgevoerd. Referentie voor bedrag/fee-contract: [Mollie create payment](https://docs.mollie.com/reference/create-payment).

### F05 — P1: late Molliebetaling kan overlap bevestigen/terminale betaling heropenen — opgelost in code, DB open

De oude finalisatie vertrouwde op de unique index voor alleen gelijke begintijden. De nieuwe RPC neemt de booking-domainlock en vergelijkt volledige intervallen inclusief buffers. Bij overlap wordt `refund_pending` vastgelegd. Refunded/partially_refunded betalingen blijven terminaal; een dubbel betaald-event na completed/no-show/credit cancellation vraagt niet opnieuw een refund. Een pending conflictrefund blijft herhaalbaar. Werkelijke refund completion/reconciliation blijft open.

### F06 — P1: admin credit cancellation kon refund uitvoeren — gedeeltelijk opgelost

De Edge voerde refund uit zodra `requires_refund` waar was, ook bij creditkeuze. Nu alleen bij refundkeuze, met Stripe-idempotencykey. Molliebetaling zonder Stripe-intent geeft expliciet `REFUND_PROVIDER_UNSUPPORTED`; geen verkeerd providerverzoek. De reeds bestaande actor-bound consentfix is behouden. De confirmation wordt echter nog vóór alle vervolgacties verbruikt; uitval/retry/auditinsert is niet één transactie. Volledige Mollie-adminrefund en herstelbare cancellation workflow blijven blokkades.

### F07 — P1: klant kan eigen interne velden aanpassen — opgelost in migratie, RLS runtime open

De basisgrant plus own-row UPDATE-policy stond ook `is_blocked` en `notes` toe. De herstelmigratie trekt table-UPDATE voor authenticated in en geeft alleen `full_name`/`phone_e164` terug. Adminmutaties blijven via service-role Edge RPC lopen. Geïsoleerde RLS-tests met twee klanten en een admin blijven vereist.

### F08 — P2: onderhoud en communicatie — opgelost in code

Expiry-endpoints hadden geen applicatie-autorisatie, zodat een geldig klant-JWT de service-roleactie kon starten. Beide vereisen nu internal secret of exact service-rolecredential. Resend batchresultaat zat onder `data.data`, niet `data[index]`; logging hersteld met handler-mocktest. Alle 48 Edge Functions typechecken na React-types-config en kleine, expliciete relationship-typecorrecties.

## Open blokkades en risico's

1. **P1 — creditownership:** publieke checkout vertrouwt op booking-ID; publieke hold herkent bestaande klant via ingevuld e-mailadres. `wp1_prepare_checkout` besteedt klanttegoed zonder bewezen ingelogde eigenaar. Vereist expliciet eigenaarschap voor creditgebruik, plus nieuw RPC/Edge-contract en regressietests; een formulier-e-mailadres is geen bewijs.
2. **P1 — legacy Stripe:** `wp1_process_checkout_completed` heeft nog geen canonical overlaplock/check en behandelt terminale boekinggevallen onvoldoende. `stripe-webhook` registreert event vóór processing en slaat elk bestaand event over: mislukte verwerking kan daardoor niet herstellen. `checkout.session.completed` controleert niet expliciet `payment_status`. Eerst provider-state-machine en retries herstellen/testen; gatewayconfig alleen lost dit niet op.
3. **P1 — cancellation:** confirmation consume, refund, finalize en audit zijn losse stappen. Mollie-adminrefund unsupported; publieke refund markeert acceptatie van providerverzoek al als refunded. Admin credit-preview en finalize hanteren niet aantoonbaar hetzelfde 24-uursbeleid. Niet publiceren als afgeronde refundworkflow.
4. **P1 — databasebewijs:** geen migatie-replay, ACL/RLS, echte lock/race-, stale-, DST-, rollback- of payment-integrationtests uitgevoerd. Nieuwe SQL is syntactisch geldig, niet runtime-goedgekeurd.
5. **P1 — planningsprioriteit bij edit:** preview van bestaande lagere-prioriteitsperiode kan effectieve overlapping negeren. Apply-verificatie is de laatste grens maar nog niet DB-getest. Legacy enable/delete en weekroosteracties hebben daarnaast niet allemaal dezelfde expliciete preview-bevestigingsketen.
6. **P2 — notificaties:** select-then-send dedupe kan bij concurrente callbacks dubbele mail/WhatsApp sturen. Adminmelding hardcoded recipient bestaat nog. Geen echte communicatie verstuurd; configuratie en outbox/retry aantonen.
7. **P2 — hold/manual replay en klantidentiteit:** geen volledig response-idempotencycontract voor create; null-emailboekingen kunnen nieuwe klantrecords maken. Geen automatische merge op gedeelde telefoon/naam zonder productbesluit.
8. **P2 — operationele pariteit:** live migration history, deployed functies, gateway-JWT, scheduler, provider mode, Auth-sessionbeleid en secrets onbekend. Turnstile bypass hangt af van `ENVIRONMENT`; ontbreken van expliciete productionconfig kan validatie verzwakken. Logs bevatten sommige volledige upstreamfouten. Geen brede secret-history-audit uitgevoerd; bekeken tracked frontend-env bevat alleen publieke sleuteltypen, waarden niet gerapporteerd.
9. **P2 — overige modulecoverage:** webshop voorraad/races, rapportage-totalen, factuurcyclus, reviewtokens en e-mailretry zijn nog niet met echte DB/provider-sandbox bewezen.

## Reproduceerbare volgende controles

1. Provision uitsluitend een lege geïsoleerde PostgreSQL/Supabase omgeving, zonder productiesecrets, scheduler/provideruitvoer of gekopieerde klantdata. Verifieer host, DB-identiteit en isolatie vóór migraties. Pas alle 36 migraties in volgorde toe; historische extensions/auth/cronvereisten horen bij Supabase bootstrap.
2. Voor de voorbereide runner: DB heet `rwflow_audit`, databasecomment is exact `RWflow disposable audit`. Geef alleen een expliciete loopback-DSN in `RWFLOW_TEST_DATABASE_URL`; runner weigert remote hosts/queryoverrides. Gebruik psycopg 3 als ontwikkeltool. `python scripts/test-backend-concurrency.py` voert de rollbackacceptatie en twee echte overlappende manual-writers uit; fixturewrites worden gericht opgeruimd.
3. Acceptatiesuite: privileges, null-email, invalid-email, overlap, preview zonder writes, actor/null-token abuse, replay, stale childinterval, rollback, boeking behouden, late Mollieconflict/refundreplay en credit-adjusted checkout. Suite is voorbereid maar **NOT TESTED**.
4. Nog aanvullende onafhankelijke sessies nodig voor public hold/hold, hold/manual, reschedule/hold, payment/hold, twee planning-applies met dezelfde/andere keys en legacy writer/preview. Test DST 2027-03-28 en 2027-10-31, horizonranden, blocks, buffer en meerdaagse periodes.
5. Los bovenstaande P1-contractproblemen op; test provider-sandbox en Edge JWT/role matrix. Pas daarna nieuwe frontend-GO-beoordeling. Productie vereist afzonderlijk expliciet releasebesluit; dit rapport verleent dat niet.
