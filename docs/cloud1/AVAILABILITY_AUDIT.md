# Beschikbaarheidsaudit Cloud 1

## Cloud 1 eindkandidaat

De historische matrix hieronder legt het uitgangspunt vast. De huidige kandidaat gebruikt één bevestigingspad voor weekregels, datumuitzonderingen, perioden, vakantie en tijdblokken. Periodes met gelijke prioriteit worden geweigerd als beide patronen op een werkelijk gemeenschappelijke datum een regel geven. Verschillende prioriteiten en datumuitzonderingen worden door de canonieke resolver afgehandeld. De kaart toont de winnende bron per datum en de publieke starttijden voor één actieve dienst binnen de boekingshorizon.

De kalender behoudt dag-, week- en maandweergave en koppelt de gekozen datum aan roosteracties. De dagweergave toont beschikbare starttijden, blokken, toepasselijke periodes en betaalstatus uit gekoppelde betaalrecords. De bestaande afspraakdetails bieden de boekingshandelingen.

De geïsoleerde SQL-tests toetsen boekingen, holds, publiceerbare slots, prioriteit, deelbewerkingen, realistische kalenderacties en rollback. De browserfixture loopt door weekbewerking, periode maken en bewerken, vakantie, blokkade en AI-bevestiging naar de agenda op zeven schermformaten. De browser gebruikt synthetische API-responses. Lokale geïntegreerde stagingacceptatie volgt.

### Openbaar bronnenonderzoek

De Cloud-proxy gaf `CONNECT tunnel failed, response 403` voor de publieke sites van Salonized, Booksy, Fresha, Treatwell, Cal.com, Easy!Appointments, Calendly en Square, en voor Reddit en het technische RFC 5545-artikel via icalendar.org. De oorspronkelijke content op die hosts blijft extern te verifiëren.

- Het openbare Cal.diy-issue beschrijft een gemelde afwijking tussen de datumuitzondering en slots op de boekingspagina. De Cloud-suite vergelijkt daarom zowel het voorstel als het resultaat na bevestiging met dezelfde publieke resolver. [Cal.diy #26804](https://github.com/calcom/cal.diy/issues/26804)
- De openbare Easy!Appointments-README beschrijft een configureerbaar afsprakensysteem en noemt bredere planningmogelijkheden. De README biedt geen gedragsbewijs voor overlappende uitzonderingen. [Easy!Appointments README](https://github.com/alextselegidis/easyappointments/blob/main/README.md)

**GEDEELTELIJK vóór wijzigingen.** RWReplit heeft `/planning` en `/agenda`; `/ai-assistent` stuurde alleen een operationele samenvatting naar `admin-ai-assistant`. De kandidaat `e339dbd` brengt weekdagintervallen in periodeplanning. De officiële deployment op het admindomein en de status van de Vercel-preview zijn in deze sessie niet geverifieerd. De genoemde lokale commits waren niet toegankelijk op de opgehaalde refs.

**Voldoende voor een professionele zelfstandige kapper? GEDEELTELIJK.** Dagelijkse basisacties zijn mogelijk. Een handmatig vooroverzicht van alle gevolgen, centraal vakantiebeheer en bewezen aansluiting op de geïntegreerde staging ontbreken. Cloud 1 voegt een bevestigde AI-route voor concrete datumacties toe, repareert de kalender-rangequery en verbetert de handmatige datumeditor.

## Historische matrix

Aanwezig beschrijft de beschikbare RWReplit-kandidaat inclusief expliciet gemarkeerde Cloud-aanvullingen. Backend gekoppeld betekent dat een broncodetraject is vastgesteld. UI is code- of contractinspectie van die handeling; B is een echte Chromium-flow met synthetische API; SQL is geïsoleerde Postgres of bestaande suite. Een UI-test zegt op zichzelf niets over staging.

Bewijsbestanden en symbolen:

- P gebruikt `components/planning-workspace.tsx` en `backend-bridge/src/api/availability.ts`. G is `components/agenda-workspace.tsx`.
- O, W, D, B en R verwijzen naar de acties in `wp3_admin_manage_availability` uit `20261119120000_period_weekday_readback.sql`, respectievelijk online boeken, weekregels, datumuitzonderingen, tijdblokken en perioden. De bridge gebruikt `admin-manage-availability/index.ts`.
- E gebruikt `rwcutzz_resolve_working_intervals`, `rwcutzz_available_slots`, `get-slots/index.ts` en het admin-equivalent `get_slots`. Zie ook `tactical_planning_acceptance.sql` voor de publieke slotwijziging.
- Afzonderlijke bevestiging gebruikt `rwcutzz_preview_tactical_planning` en `rwcutzz_apply_tactical_planning` uit `20261211010000_confirmed_tactical_planning.sql`. Periodepreview gebruikt de bestaande `preview_planning_proposal` en `apply_planning_preview` uit `20261119100000_planning_integrity.sql`.

| Nr. | Functionaliteit | Aanwezig | Backend gekoppeld | Getest | Live bewezen | Voldoende | Bewijs | Ontbrekende verbetering |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Online boeken openen | Ja | Ja | UI | Onbewezen | Ja | P/O | OnlineToggle → setBookingOpen |
| 2 | Online boeken sluiten | Ja | Ja | UI | Onbewezen | Ja | P/O | OnlineToggle → setBookingOpen |
| 3 | Openingstijden bekijken | Ja | Ja | B/SQL | Onbewezen | Ja | P/E | Planning, preview_range; resolver |
| 4 | Openingstijden aanpassen | Ja | Ja | UI/SQL | Onbewezen | Gedeeltelijk | P/W | RuleEditor; geen conflictpreview bij weekbewerking |
| 5 | Individuele dag openen | Ja | Ja | B/SQL | Onbewezen | Ja | P/D | saveDayOverride en bevestigd voorstel |
| 6 | Individuele dag sluiten | Ja | Ja | B/SQL | Onbewezen | Ja | P/D | saveDayOverride en bevestigd voorstel |
| 7 | Tijdblok toevoegen | Ja | Ja | B/SQL | Onbewezen | Ja | P/B | createBlockedSlot; bevestigde AI-variant |
| 8 | Tijdblok verwijderen | Ja | Ja | UI/SQL | Onbewezen | Ja | P/B | deleteBlockedSlot; geen verwijzing “die pauze” in AI |
| 9 | Maandag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 1 |
| 10 | Dinsdag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 2 |
| 11 | Woensdag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 3 |
| 12 | Donderdag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 4 |
| 13 | Vrijdag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 5 |
| 14 | Zaterdag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 6 |
| 15 | Zondag zelf configureren | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | weekday 0 |
| 16 | Meerdere open intervallen per dag | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W/D | losse weekregels en datumintervallen |
| 17 | Pauzes | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W/D/B | gat tussen intervallen of expliciet tijdblok |
| 18 | Gesloten weekdag | Ja | Ja | UI/SQL | Onbewezen | Ja | P/W | inactieve regels, aparte weekday toggle |
| 19 | Weekrooster herhalen | Ja | Ja | SQL | Onbewezen | Ja | P/W | resolver vindt regel op weekday |
| 20 | Weekrooster aanpassen | Ja | Ja | UI | Onbewezen | Gedeeltelijk | P/W | impact vooraf ontbreekt |
| 21 | Specifieke datum openen | Ja | Ja | B/SQL | Onbewezen | Ja | P/D | set_override |
| 22 | Specifieke datum sluiten | Ja | Ja | B/SQL | Onbewezen | Ja | P/D | set_override met lege intervallen |
| 23 | Afwijkende datumtijden | Ja | Ja | B/SQL | Onbewezen | Ja | P/D | date override krijgt voorrang |
| 24 | Meerdere intervallen op datum | Ja, nieuw editor | Ja | B/SQL | Onbewezen | Ja | P/D | intervaleditor en bestaande bridge |
| 25 | Datumuitzondering verwijderen | Ja | Ja | UI/SQL | Onbewezen | Ja | P/D | deleteDayOverride |
| 26 | Terugvallen op normaal rooster | Ja | Ja | SQL | Onbewezen | Ja | P/D | na verwijderen periode/weekday weer leidend |
| 27 | Periode met start en einde | Ja | Ja | UI/SQL | Onbewezen | Ja | P/R | periodDraft → upsert_period_rule |
| 28 | Elke weekdag in periode afzonderlijk | Ja | Ja | UI/SQL | Onbewezen | Ja | P/R | weekdaySchedules in kandidaat e339dbd |
| 29 | Patroon over volledige periode | Ja | Ja | SQL | Onbewezen | Ja | P/R | resolver gebruikt weekday-regel binnen range |
| 30 | Specifieke datum in periode afwijken | Ja | Ja | SQL | Onbewezen | Ja | P/D/R | datumoverride heeft voorrang |
| 31 | Periode pauzeren | Ja | Ja | UI | Onbewezen | Ja | P/R | setPeriodRuleEnabled(false) |
| 32 | Periode activeren | Ja | Ja | UI | Onbewezen | Ja | P/R | setPeriodRuleEnabled(true) |
| 33 | Periode aanpassen | Gedeeltelijk | Ja | UI/SQL | Onbewezen | Gedeeltelijk | P/R | controleer edit/readback met lokale kandidaat |
| 34 | Periode verwijderen | Ja | Ja | UI | Onbewezen | Ja | P/R | deletePeriodRule |
| 35 | Veilige overlappende perioden | Gedeeltelijk | Ja | UI/SQL | Onbewezen | Gedeeltelijk | P/R | gelijke actieve prioriteit gevalideerd; geïntegreerde previews volgen |
| 36 | Vakantie | Gedeeltelijk | Ja | Parser | Onbewezen | Gedeeltelijk | P/D | datumreeks sluiten via AI; geen aparte handmatige vakantie-editor |
| 37 | Volledige dag blokkeren | Ja | Ja | B/SQL | Onbewezen | Ja | P/D | gesloten datum, bestaande afspraken behouden |
| 38 | Gedeelte dag blokkeren | Ja | Ja | B/SQL | Onbewezen | Ja | P/B | tijdblok |
| 39 | Blokkade met reden | Ja | Ja | UI/SQL | Onbewezen | Ja | P/B | reason, waaronder Lunchpauze |
| 40 | Beschikbaar en bezet onderscheiden | Gedeeltelijk | Ja | B/SQL | Onbewezen | Gedeeltelijk | P/E/G | agenda en effectieve slots; niet samengevoegd op alle schermen |
| 41 | Afspraken behouden | Ja | Ja | SQL | Onbewezen | Ja | D/B | na apply blijft booking confirmed |
| 42 | Conflicten vooraf bekijken | Gedeeltelijk | Ja | B/SQL | Onbewezen | Gedeeltelijk | D/B/R | AI-preview, handmatig niet op alle mutaties |
| 43 | Veilig bevestigen | Gedeeltelijk | Ja | B/SQL | Onbewezen | Gedeeltelijk | D/R | actor, hash en replay; volledige handmatige dekking ontbreekt |
| 44 | Beschikbaarheid op klantwebsite controleren | Ja | Ja | SQL | Onbewezen | Ja | E | openen, blokkeren, vrijgeven via publieke resolver; stagingbrowser volgt |

## Prioriteit van de resolver

1. Een datumuitzondering bepaalt gesloten of de eigen intervallen. Anders wint de toepasselijke actieve perioderegel op prioriteit; vervolgens geldt het normale actieve weekrooster.
2. De canonieke slotresolver verwerkt boekingsstatus, horizon, start in de toekomst, duur, buffer, bestaande afspraken, actieve holds en tijdblokken. Openingstijden alleen bewijzen geen vrij startmoment.
3. De storefront roept `get-slots` aan. RWReplit gebruikt `admin-manage-availability` met `get_slots`. Beide gebruiken `rwcutzz_available_slots`; het publieke pad past de publieke boekingsregels toe. De vijfminutenhold verandert niet.

## Gericht bronregister

| Bron | URL | Datum | Onderzocht | Bevinding | Betrouwbaarheid | Toepassing |
| --- | --- | --- | --- | --- | --- | --- |
| Cal.diy broncode | https://github.com/calcom/cal.diy | 2026-12-11 | Beschikbaarheidsuitzonderingen, onderhoud, licentie | De openbare boom bevat `date-override-list.test.tsx` en boekingstests voor overrides. Repositorymetadata meldt MIT en actief onderhoud. Dit bewijst geen featurepariteit met het commerciële Cal.com. | Hoog voor de onderzochte repository | Test de zichtbare publieke slots naast de editor. Controleer licentie per pad bij hergebruik. |
| Cal.diy gebruikersmelding | https://github.com/calcom/cal.diy/issues/26804 | 2026-12-11 | Uitzondering lijkt niet door te werken | Een gebruiker meldt dat gesloten override-datums toch als boekbaar verschijnen. De melding is geen geverifieerde algemene productfout. | Ervaringsbron | Openen, blokkeren en herstellen moet zichtbaar zijn in de echte slotresolver. |
| Easy!Appointments | https://github.com/alextselegidis/easyappointments | 2026-12-11 | Beschikbaarheid en licentie | Onderhouden GPL-3.0-project; issue #1950 gaat over tests voor pure slotgeneratie. Geen code overgenomen. | Hoog voor repositorymetadata | Behoud SQL-acceptatie voor capaciteit. |
| FullCalendar | https://github.com/fullcalendar/fullcalendar | 2026-12-11 | Agenda-interface | Onderhouden MIT-kern. Losse scheduler-/premiumcomponenten vereisen eigen licentiecontrole. De bestaande RWReplit-agenda volstaat voor deze wijziging. | Hoog voor repositorymetadata | Geen nieuwe kalenderdependency. |
| Salonized, Booksy, Fresha, Treatwell, Barberly | https://help.salonized.com · https://support.booksy.com · https://www.fresha.com/help-center · https://partners.treatwell.com · https://help.barberly.com | 2026-12-11 | Dagplanning, uitzonderingen, vakanties en pauzes | Helpcentra gaven vanuit Cloud geen bruikbare HTTP-respons. Geen productfeatures geclaimd. | Ongeverifieerd | Vergelijk in vervolgonderzoek. |
| Calendly, Acuity, Square, Setmore en Cal.com Help | https://help.calendly.com · https://help.acuityscheduling.com · https://squareup.com/help · https://support.setmore.com · https://cal.com/help | 2026-12-11 | Werkroosters, blokken, agenda, conflictpreventie, bulk en AI | Helpcentra gaven vanuit Cloud geen bruikbare HTTP-respons. | Ongeverifieerd | Geen bron voor een implementatiebeslissing. |
| Reddit | https://www.reddit.com/r/Barber/ | 2026-12-11 | Ervaringen van kappers | Geen bereikbare broninhoud. | Ongeverifieerd | GitHub-melding hierboven als beperkte gebruikerservaring. |

P0. Houd één slotresolver en blokkeer verlopen of gewijzigde bevestigingen. Geïmplementeerd voor de nieuwe route.

P1. Maak dagelijkse datumacties veilig, ondersteun meerdere intervallen en geef lokale tijd expliciet weer. De nieuwe editor en bevestigingskaart dekken dit gedeeltelijk. Volledige handmatige conflictpresentatie en terugkerende AI-patronen blijven open.

P2. Combineer de bestaande agendaweergaven met planning, maak conflicten zichtbaar en verbeter tabletgebruik. De tabletbreuk in de weekeditor en het AI-voorstel zijn aangepast.

P3. Onderzoek ongedaan maken en massawijzigingen nadat datamodel en reikwijdte van perioderegels zijn bevestigd.
