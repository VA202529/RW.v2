# AI-tools voor beschikbaarheid

RWReplit gebruikt `ai-gateway` met `{ mode: "ADMIN_AI", message, conversation_id? }`. Geauthenticeerde adminidentiteit en het bestaande dagquotum worden server-side gecontroleerd. De publieke en ingelogde klantmodus houden hun eigen toolsets.

| Opdracht | Canoniek gedrag |
| --- | --- |
| Ben ik morgen open? | `rwcutzz_preview_availability_range` geeft openingstijden en aantallen afspraken/holds voor de Amsterdamse datum. |
| Laat mijn planning voor volgende week zien. | Dezelfde rangequery gebruikt volgende maandag tot en met zondag. |
| Welke tijden zijn vrijdag vrij voor [volledige dienstnaam]? | `rwcutzz_available_slots` met een actieve dienst uit de servercatalogus. Zonder unieke dienstnaam vraagt de assistent die op. |
| Open morgen van 10:00 tot 18:00. | Voorstel `set_override`, met concrete datum en één of meer geordende intervallen. |
| Sluit komende woensdag. | Voorstel `set_override` met lege intervallen. |
| Sluit de winkel volgende week. | Gesloten datumuitzonderingen, maximaal 31 dagen per voorstel. |
| Blokkeer vrijdag tussen 13:00 en 15:00. | `create_blocked_slot`; Nederlandse lokale datum/tijden worden in Postgres naar werkelijke momenten vertaald. |
| Zet morgen een lunchpauze tussen 12:30 en 13:30. | Dezelfde blokkade met reden Lunchpauze. |
| Verwijder uitzondering 20 december. | `delete_override`; preview toont de terugval naar het werkelijk effectieve rooster. |
| Verwijder die lunchpauze. | Vraag om duidelijkere context; bestaande blokkade kan handmatig worden verwijderd. |
| Open van 10 tot 6, zet elke dinsdag vrij, herstel vorige wijziging. | Vraag om een 24-uursinterval of expliciete datum. Geavanceerde perioderegels en ongedaan maken blijven buiten de operationele tekstparser. |

## Voorstel en bevestiging

Nieuwe tactische acties gebruiken een begrensd schema, de bestaande `planning_change_previews`, `planning_change_idempotency`, boekingslock en `wp3_admin_manage_availability`. De preview simuleert dezelfde schrijfactie in een teruggedraaide subtransactie en bewaart alleen het actor-gebonden voorstel en de voorspelling. De kaart toont intervallen, bestaande afspraken en relevante blokkades. De gewone periodepreview blijft via `preview_planning_proposal` en `apply_planning_preview` beschikbaar.

RWReplit stuurt bij bevestigen alleen de `preview_id`, tijdelijke `confirmation_token` en één stabiele `idempotency_key` naar `admin-manage-availability` met `action: "apply_tactical_planning_preview"`. Het token is tien minuten geldig. De server controleert actor, tokenhash, voorstelhash, actuele planningsstatus en eerdere uitvoering onder lock. Bij een identieke retry volgt `IDEMPOTENT_REPLAY`. Geblokkeerde of geraakte afspraken blijven bestaan.

De tekstparser kiest alleen vaste acties en gebruikt geen modeluitvoer voor planningmutaties. Het bestaande OpenRouter-pad blijft voor algemene adminvragen. Op onbevoegde API-verzoeken, onbekende tools, verouderde previews en samengestelde of dubbelzinnige mutatie-instructies volgt geen roosterwrite.

## Bewijs

- `tests/cloud1-planning-benchmark.test.mjs`: 60 Nederlandse opdrachten in zes groepen, plus Amsterdamse zomer- en wintertijd. Correcte verduidelijking wordt apart behandeld van succesvolle uitvoering.
- `tests/cloud1-ai-authorization.test.mjs`: autorisatie en aparte bevestiging van echte Edge-handlers met serverdoubles. Geen OpenRouter-oproep.
- `supabase/tests/database/tactical_planning_acceptance.sql`: simulatie en rollback, verkeerde actor/token, stale en verlopen preview, replay, bestaande afspraak behouden, publieke slotresolver na openen, blokkeren en verwijderen.
- Chromium met browserfixtures controleert daadwerkelijke RWReplit-kaart, annuleren, bevestigen, backendfout en herladen van het overzicht. Werkelijke staging-auth en cross-repository acceptatie volgen.
