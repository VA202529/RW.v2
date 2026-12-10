# Overdracht aan Local

Basis `1ca1130e4ee0ac33b7a8e7b4c10a417457627d90`, branch `codex/rw2-cloud-master-development`. De basis omvat M01-overdracht `ee07c7a`. De opgegeven losse commits `0e981db`, `4f2fbbb`, `6f8af75` en `992beb2` waren via de opgehaalde refs niet beschikbaar.

## M02

Beide endpoints vereisen een geverifieerde admin en POST. Ongeldige of gemengde acties geven HTTP 400. Een definitieve verzending vereist `{ "action": "send", "confirm_send": true }`. De broadcastfunctie vereist daarnaast dat de geverifieerde admin-ID in de komma-gescheiden serverinstelling `RW_BROADCAST_SEND_ADMIN_IDS` staat. Een lege instelling blokkeert definitieve broadcasts. Configureer alleen expliciet bevoegde verzenders. Controleer in RWReplit dat de gebruikersbevestiging vóór het aanroepen van de daadwerkelijke verzendmethode blijft.

- `send-broadcast` accepteert ook `action: "preview"` en `action: "test"`, beide met `title` en `body`. Preview retourneert onder meer `recipient_count` en `message_preview`. Een test retourneert bij succes `{ "sent": 1, "failed": 0, "test": true }`. Configureer `RW_BROADCAST_TEST_EMAIL` met één gecontroleerd testadres. De server negeert de ontvanger uit een request.
- `send-monthly-invoice` accepteert `action: "preview"` en retourneert `invoice`, `period_label` en `side_effects_on_preview`. Deze actie leest de bestaande betaalgegevens.
- Pas [de bridgepatch](M02-rwreplit.patch) toe op RWReplit (`a018fe7`). De patch doorstaat `git apply --check`. Test preview, testmail en echte-verzendbevestiging in geïsoleerde staging met een providerdouble. Rol bridge en Edge Functions samen uit. Een oudere bridge krijgt een foutmelding bij definitief verzenden.

## M03

Pas de nieuwe migratie toe vóór uitrol van `mollie-webhook` (met gedeelde finalizer) en `mollie-reconcile`. De combinatie `payments.status = 'paid'` en `provider_status = 'refund_pending'` is de handmatige herstelwachtrij. De afspraak kan `refunded_conflict` tonen terwijl het betaalrecord nog op beoordeling wacht. Controleer het betaalrecord en de werkelijke providerstatus voordat deze herstelactie wordt afgehandeld. Het reconciliatieantwoord telt zulke resultaten in `review_required`.

Herhaal de lokale test met `python scripts/test-m00.py /tmp/rw2-sql.json --current --concurrency --image docker.io/supabase/postgres:17.12.0.006`. De runner gebruikt een wegwerpcontainer zonder netwerk en met cron uit. Test in staging aanvullend gelijktijdige publieke holds en betalingen, vertraagde webhooklevering en tijdelijke provideruitval met een dubbel.

## M09 gastboekingen

De aanmeldtrigger bevestigt eigenaarschap van bestaande gastenhistorie niet langer op basis van een e-mailmatch. Historisch gekoppelde accounts worden niet geherclassificeerd. Een nog niet gekoppelde gast beheert de afspraak via de bestaande unieke beheertoken. Bevestig vóór uitrol de gewenste claimflow. Eenmalige, vervallende tokens moeten aan één boeking en één geauthenticeerd account worden gebonden. De huidige unieke klant-e-mail voorkomt zonder datamodelwijziging een los gast- en accounthistoriekanaal met hetzelfde adres.

## M11 salonfoto

Plaats een door de eigenaar goedgekeurde foto in `RW Cutzz Booking & Shop/public` en stel bijvoorbeeld `VITE_SALON_PHOTO=/images/salon.webp` in. Alleen een pad op dezelfde site wordt gebruikt.

## M12 Touch-Up

De opgehaalde storefrontcode, migraties, cataloguscontracten en fixtures leveren geen betrouwbaar Touch-Up-record op. De opschoningsmigratie op `origin/main` noemt de dienst niet en koppelt de tekst niet aan een service-ID. Naamvariant, beschrijving, prijs, speelduur, aanbetaling en beschikbaarheid zijn onbevestigd. Er is geen cataloguswijziging meegeleverd.

Laat Local op het juiste Supabase-project met een read-only databaseverbinding controleren:

```sql
begin read only;
select id, name, description, price_cents, duration_minutes, buffer_minutes,
       deposit_type, deposit_value, is_active
from public.services
where lower(regexp_replace(name, '[^a-zA-Z]', '', 'g')) like '%touchup%'
order by is_active desc, name, id;
rollback;
```

Laat de eigenaar daarna de actuele dienst, aanbetaling en toegestane online beschikbaarheidsregels bevestigen. Deel alleen catalogusvelden zonder klantgegevens.

## M16 herinneringen

RWReplit gebruikt `admin-system-settings` met `action: "get_booking_reminders"` of `action: "set_booking_reminders"` en bij opslaan `reminders: { enabled: true, offset_minutes: [1440, 180] }`. Admin-auth is verplicht. Tel dagen × 1440, uren × 60 en minuten op per herinnering. De API accepteert 1–10 unieke gehele intervallen van 1–10080 minuten. Laat de eigenaar het schema inschakelen na stagingacceptatie. De migratie begint met 1440 minuten en uitgeschakelde verzending, schakelt de oudere 48-uurs- en drie-uurscron uit en registreert de nieuwe pg_cron-taak. Rol `send-due-emails` en `admin-system-settings` uit met die migratie. Test een providerretry en de actuele instellingen vóór activering. De wachtrij stopt na tien pogingen of twintig uur en levert uitsluitend via e-mail.

## M17 Mollie-afrekeningen

`admin-finance` vereist admin-auth. `{ action: "sync_settlement", id: "stl_…" }` haalt één afrekening en alle pagina’s van de bijbehorende betalingen, refunds en chargebacks op en bewaart de genormaliseerde momentopname. `{ action: "settlement_history", offset: 0 }` leest lokaal opgeslagen afrekeningen. Eenheden met suffix `_units` zijn 1/10000 EUR. `settled_at` is de werkelijke provideruitbetalingsdatum. `unexplained_units` is een nog te reconciliëren verschil en mag niet als een geverifieerde correctie worden geboekt. `application_fee_unknown_count` signaleert transacties zonder providerfee-detail.

Controleer de voor de omgeving toepasselijke Mollie OAuth-scopes voordat Local de verbinding opnieuw autoriseert, met name `settlements.read`, `refunds.read` en `chargebacks.read`. Er zijn geen provideroproepen gedaan. Het contract is gebaseerd op [Mollies officiële OpenAPI-schema](https://github.com/mollie/openapi/blob/f0e1c23fb7a1801441eecb94bf51f82355ac1764/specs.yaml). Test providerdata en balanscorrecties in staging met compatibele fixtures. Gebruik de uitbetaaldatum voor afrekeningen en een afzonderlijk weekbereik voor rapportage.

## M18 feeconcepten

`admin-finance` biedt `{ action: "weekly_fee_statement", from: "YYYY-MM-DD" }` (maandag) en `{ action: "monthly_fee_draft", from: "YYYY-MM-01" }`. De optionele maandcorrectie bevat `reference` (providerbetaling uit die periode), `note` en een getekende `amount_units`. Een negatieve correctie levert een creditconcept. Bekende ingehouden fees worden één keer per providerbetaling opgenomen, in de periode van de vroegste afrekening. Ontbrekende feegegevens en onvolledige snapshotdekking worden zichtbaar gehouden. Concepten schrijven geen factuurrecord uit en bepalen geen nieuw verschuldigd bedrag. Bevestig juridische partijen, btw, verrekeningsregels en correctiebevoegdheden met de eigenaar voordat een uitgifteflow wordt gebouwd of geactiveerd.

## M19 maandoverzicht

`admin-finance` accepteert `{ action: "monthly_overview", from: "YYYY-MM-01", offset: 0 }`. De grenzen zijn lokale middernacht in Europe/Amsterdam. Boekingswaarde volgt afspraakdatum en bekende prijs-snapshots. Ontvangen geld volgt betaaldatum, afrekening volgt de uitbetaaldatum, en facturen volgen de factuurperiode. De detailpagina bevat maximaal honderd betaalregels met stabiele volgorde. Rapporteer waarden met onbekende historische prijzen of ontbrekende afrekeningen als onvolledig. Het contract stelt geen fiscale omzet vast.

## M20 adminassistent

Gebruik `ai-gateway` met `{ mode: "ADMIN_AI", message, conversation_id? }` en de ingelogde admin. De bestaande RWFlow-interface gebruikt dit contract. RWReplit kan zijn snapshot-aanroep vervangen door deze servergestuurde variant. De gateway staat per admin 40 aanvragen per UTC-dag toe. OpenRouter bepaalt alleen de presentatievorm. De backend gebruikt de bestaande planning en financiële functie voor feitelijke antwoorden.

Voor roostermutaties gebruikt de UI de bestaande canonieke adapter `admin-manage-availability`: eerst `{ action: "preview_planning_proposal", payload: { proposal } }`, toon de voorspelde gevolgen, en roep pas na een afzonderlijke klik `{ action: "apply_planning_preview", payload: { preview_id, confirmation_token, idempotency_key } }` aan. De bestaande SQL verifieert actor, token, expiratie, actuele planning en idempotentie. Vrije AI-tekst wordt nog niet automatisch omgezet naar een mutatievoorstel. Houd dit pad uitgeschakeld in de chat totdat de RWReplit-kaart en stagingacceptatie gereed zijn.

## M21–M23 AI, toestemming en compliance

Dezelfde `ai-gateway` route gebruikt per modus een eigen toolset. Publiek stuurt `{ mode: "CUSTOMER_PUBLIC_AI", message, date?, service_id? }`; de klantmodus accepteert alleen `{ mode: "CUSTOMER_AUTHENTICATED_AI", message }` en de echte gebruikerssessie. Beide antwoorden met `{ mode, answer, links: [{ label, href }] }`. De gateway bepaalt identiteit via Supabase Auth. Alleen de vraagtekst wordt voor beperkte classificatie naar de modelprovider gestuurd. Voeg geen persoonsgegevens toe. De quota zijn 250 publieke aanvragen totaal en 12 per ingelogde klant per UTC-dag. Provideruitval valt terug op een beperkte serverroutering. De HTML zet antwoorden als tekst.

Configureer in geïsoleerde staging de eigen OpenRouter-accountinstellingen en toegestane gegevensverwerking, en controleer acceptatie, kosten en verwijdertermijnen. Volg [M23-COMPLIANCE](M23-COMPLIANCE.md) voor de resterende beslissingen en werkverwijzingen.

## Candidate en rollback

1. Gebruik `codex/rwc2-cloud-base` als reviewbasis voor de Cloud-commits. `main` is sinds de splitsing gewijzigd. Laat Local vóór integratie de afwijkingen op main vergelijken en de gewenste commitvolgorde bepalen.
2. Voer de nieuwe migraties in volgorde uit in geïsoleerde staging en controleer de RPC-contracten. Houd bestaande rijen en herstelstatussen bij rollback intact.
3. Deploy gewijzigde Edge Functions, inclusief de nieuwe `admin-finance`, met bijbehorende frontend- en RWReplit-contracten. De Supabase-client gebruikt dezelfde gepinde pakketversie rechtstreeks uit npm. De Resend-versie van de gedeelde mailer is gelijkgetrokken met de versie in de root-lockfile zodat de reminder-idempotentiesleutel daadwerkelijk wordt ondersteund. Laat WhatsApp gepauzeerd. De standaardwaarde van `RW_WHATSAPP_ENABLED` is uit.
4. Houd de reminderconfiguratie uit totdat Local de nieuwe cron en herhaaltests heeft beoordeeld. Bij rollback eerst de nieuwe planning uitzetten. Voorkom dubbele verzending bij eventueel herstel van oude cronjobs.
5. Herhaal de smokechecks voor twee synthetische accounts, hold plus betaalreplay, annulering, twee reminders, afrekensynchronisatie en alle drie AI-modi. Artifacts van de Cloud-branche gebruiken synthetische providerdata.

### Reproduceerbare controles

- Node vanuit de root met `node --experimental-test-module-mocks --test`.
- Wegwerp-Postgres met `python scripts/test-m00.py /tmp/rw2-sql.json --current --concurrency --image docker.io/supabase/postgres:17.12.0.006`. Verwacht 47 migraties, 18 SQL-suites en `DUPLICATE_CONFIRMED_BOOKINGS=0`.
- Frontendbuilds met `npm run build` in beide mappen, en storefront-types met `npx --no-install tsc --noEmit` in de storefrontmap.
- Edge Typescript met `deno check --no-lock --node-modules-dir=none --config supabase/functions/deno.json` gevolgd door de te controleren `index.ts`-paden.
- De losse TypeScript-check van het root-adminproject stuit op bestaande ontbrekende React-typedeclaraties, Router-dependency en padaliasconfiguratie. De Vite-productiebuild van dit project slaagt.
