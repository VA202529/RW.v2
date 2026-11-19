# RWflow → RWreplit integratiecontract — 2026-11-19

**Nog geen frontend-GO en geen productie-GO.** Dit document maakt vervolgwerk concreet; het verklaart de backend niet releaseklaar. RWreplit is in deze fase alleen gelezen.

## Handmatige afspraken

`admin-manual-booking` vereist een geldig admin-JWT. Body: `service_id` UUID, `starts_at` ISO-timestamp met expliciete offset/Z, `full_name` (1–200 getrimde tekens), optioneel `email` en `phone_e164`.

- Ontbrekende, null of lege/whitespace e-mail wordt `null`. Geldige e-mail wordt getrimd/lowercase. Foutieve aangeleverde e-mail geeft 400 `INVALID_EMAIL`.
- E.164-telefoon of null; andere foutieve velden geven 400 `INVALID_BODY`, malformed JSON `INVALID_JSON`.
- Succes 201 `{status:201, booking_id}`. Conflict 409, bijvoorbeeld `SLOT_TAKEN`; verboden 403; serverfout 500. Vraag beschikbare tijden opnieuw op na conflict.
- Een melding die mislukt verandert een succesvolle boeking niet in een mislukte boeking. Ontbrekende klantmail mag niet als “mail verzonden” worden getoond.
- Geen automatisch retry-with-new-request na netwerkuitval: create heeft nog geen volledig replaycontract. Eerst agenda/readback controleren. Zonder e-mail bestaat nog geen betrouwbare bestaande-klantselectie; niet zelf samenvoegen op naam of telefoon.
- Publieke boekingen behouden verplichte e-mail/terms en bestaande Turnstilevalidatie. Neem het Downloads-contract voor publieke optionele e-mail niet over.

## Planning 2.0

De bestaande RWreplit bridge heeft `preview_planning_proposal` en `apply_planning_preview`. Gebruik serveravailability; reken geen eigen boekbare slots uit.

Previewrequest aan `admin-manage-availability`:

```json
{
  "action": "preview_planning_proposal",
  "payload": {
    "proposal": {
      "range": {"startDate": "2027-01-04", "endDate": "2027-01-10"},
      "weeklyPattern": [
        {"weekday": 0, "closed": true, "intervals": []},
        {"weekday": 1, "closed": false, "intervals": [{"opensAt":"09:00","closesAt":"12:00"},{"opensAt":"13:00","closesAt":"17:00"}]},
        {"weekday": 2, "closed": true, "intervals": []},
        {"weekday": 3, "closed": true, "intervals": []},
        {"weekday": 4, "closed": true, "intervals": []},
        {"weekday": 5, "closed": true, "intervals": []},
        {"weekday": 6, "closed": true, "intervals": []}
      ],
      "exceptions": [],
      "preserveOverrides": true
    }
  }
}
```

Alle zeven weekdagen exact eenmaal, zondag=0; HH:mm-intervallen oplopend en niet overlappend. Gesloten dag heeft lege intervallen. Range maximaal 366 dagen verschil (dus maximaal 367 datums). `periodRuleId` alleen voor bestaande periode-edit. Exception: `{date, closed, intervals, replaceOverride}`; bestaande override wordt alleen met expliciete vervanging overschreven bij `preserveOverrides:true`.

Preview retourneert `preview_id`, `expires_at`, `prediction`, `confirmation_token`. Bewaar token alleen tijdelijk en log het niet. Prediction heeft `applied:false`, `appointments_preserved:true`, per dag `before`, `after`, `appointments`, `conflicting_appointments`, `blocks`, `override_preserved`. `before.intervals` gebruikt `opens_at/closes_at`; `after.intervals` gebruikt `opensAt/closesAt`. Een preview schrijft alleen een previewrecord, geen rooster.

Na expliciete gebruikersbevestiging:

```json
{"action":"apply_planning_preview","payload":{"preview_id":"<uuid>","confirmation_token":"<token>","idempotency_key":"<stabiele unieke sleutel van 16–200 tekens>"}}
```

Hergebruik dezelfde key voor dezelfde retry; nieuwe preview krijgt nieuwe key. Success `APPLIED` of `IDEMPOTENT_REPLAY`; daarna autoritatieve `list`/`list_period_rules` en slots opnieuw ophalen. Pas daarna “opgeslagen” tonen. Bij `STALE_PREVIEW`, `PREVIEW_EXPIRED`, `CONFIRMATION_USED`, `IDEMPOTENCY_KEY_REUSED` nieuwe preview/bevestiging; `CONFIRMATION_INVALID` niet blind retryen. DB-rollback/transportfout is geen succes.

Readbackperioden bevatten `weekday_intervals: [{weekday,is_open,intervals:[{opens_at,closes_at}]}]`. Legacy `weekdays/intervals` zijn alleen compatibiliteitsvelden. Periode-create/update/upsert via oude acties geeft 409 `PLANNING_PREVIEW_REQUIRED`.

**Open:** bestaande lagere-prioriteitsperiode-edit kan een concurrerende periode onvoldoende weergeven in preview. Nog geen GO voor die flow; fail-safe apply/rollback moet echt getest worden. Legacy enable/delete/weekroosterwrites hebben niet allemaal de previewbevestigingsketen. Verberg/markeer die niet als veilig afgeronde Planning 2.0 zonder vervolgfix.

## Betaling, annulering en notificaties

- Alle bedragen zijn integer eurocenten. Browser kiest geen betaalbedrag/fee; RPC/payment snapshot is leidend. Een checkoutredirect bewijst niet dat betaling verwerkt is.
- `get-booking-summary` vereist Auth-eigenaarschap of passend cancellation/reviewtoken; UUID alleen is onvoldoende. Controleer frontend succesredirect tegen dit contract.
- Inzet bestaand klanttegoed door publieke checkout heeft nog geen bewezen ownershipcontract. Niet als afgeronde betaalflow integreren.
- Admincancel: eerst `preview_cancel`, dan `confirm_cancel` met `confirmation_id` en stabiele key. Een browser-`correlation_id` verleent geen toestemming.
- `REFUND_PROVIDER_UNSUPPORTED` is een echte beperking; geen refund claimen of automatisch credit kiezen. Confirmation consume/finalize/retry is nog niet volledig herstelbaar.
- Cancellation kan al zijn verwerkt terwijl communicatie faalt. UI moet boekingstatus, refundstatus en notificatie-uitkomst afzonderlijk tonen. `skipped` bij ontbrekend e-mailadres is geen verzendfout en geen `sent`.
- Nieuwe `completed/no_show`-overgangen mogen alleen vanuit confirmed en niet vóór start. Terminale boekingen niet met een optimistische UI terugzetten.

## Rollen, onderhoud en overige modules

- Klant-JWT geeft nooit toegang tot adminacties. Service-role/internal secret uitsluitend server-side.
- Authenticated klanten mogen na migratie alleen naam/telefoon direct bijwerken; notes/is_blocked via bevoegde admin-RPC.
- Expiry-endpoints vereisen service-role of internal secret. Cron-SQL blijft bestaan; frontend roept geen onderhoudsendpoints aan.
- Facturen: PDF en factuurnummer nog niet ondersteund volgens huidige backendflags. Geen lege placeholders presenteren als volwaardige facturen.
- Reviews, webshop, rapportage en notificatiededupe hebben nog DB/provider-E2E nodig.

## Startvoorwaarden fase 2

Los P1-blokkades uit de audit op, voer de geïsoleerde tests uit en leg schema/functionversies vast. Pas daarna werkelijke integratietests met RWreplit starten. Nieuwe beoordeling bepaalt `RWFLOW_READY_FOR_FRONTEND`; productie blijft een afzonderlijk releasebesluit.
