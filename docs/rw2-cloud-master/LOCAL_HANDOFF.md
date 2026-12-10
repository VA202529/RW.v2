# Overdracht aan Local

Basis `1ca1130e4ee0ac33b7a8e7b4c10a417457627d90`, branch `codex/rw2-cloud-master-development`. De basis omvat M01-overdracht `ee07c7a`. De opgegeven losse commits `0e981db`, `4f2fbbb`, `6f8af75` en `992beb2` waren via de opgehaalde refs niet beschikbaar.

## M02

Beide endpoints vereisen een geverifieerde admin en POST. Ongeldige of gemengde acties geven HTTP 400. Een definitieve verzending vereist `{ "action": "send", "confirm_send": true }`. Controleer in RWReplit dat de bestaande gebruikersbevestiging vóór het aanroepen van de daadwerkelijke verzendmethode blijft.

- `send-broadcast` accepteert ook `action: "preview"` en `action: "test"`, beide met `title` en `body`. Preview retourneert onder meer `recipient_count` en `message_preview`. Een test retourneert bij succes `{ "sent": 1, "failed": 0, "test": true }`. Configureer `RW_BROADCAST_TEST_EMAIL` met één gecontroleerd testadres. De server negeert de ontvanger uit een request.
- `send-monthly-invoice` accepteert `action: "preview"` en retourneert `invoice`, `period_label` en `side_effects_on_preview`. Deze actie leest de bestaande betaalgegevens.
- Pas [de bridgepatch](M02-rwreplit.patch) toe op RWReplit (`a018fe7`). De patch doorstaat `git apply --check`. Test preview, testmail en echte-verzendbevestiging in geïsoleerde staging met een providerdouble. Rol bridge en Edge Functions samen uit. Een oudere bridge krijgt een foutmelding bij definitief verzenden.

## M03

Pas de nieuwe migratie toe vóór uitrol van `mollie-webhook` (met gedeelde finalizer) en `mollie-reconcile`. De combinatie `payments.status = 'paid'` en `provider_status = 'refund_pending'` is de handmatige herstelwachtrij. De afspraak kan `refunded_conflict` tonen terwijl het betaalrecord nog op beoordeling wacht. Controleer het betaalrecord en de werkelijke providerstatus voordat deze herstelactie wordt afgehandeld. Het reconciliatieantwoord telt zulke resultaten in `review_required`.

Herhaal de lokale test met `python scripts/test-m00.py /tmp/rw2-sql.json --current --concurrency --image docker.io/supabase/postgres:17.12.0.006`. De runner gebruikt een wegwerpcontainer zonder netwerk en met cron uit. Test in staging aanvullend gelijktijdige publieke holds en betalingen, vertraagde webhooklevering en tijdelijke provideruitval met een dubbel.
