# RW CUTZZ 2.0 Cloud-voortgang

Basis `1ca1130`. Werkbranch `codex/rw2-cloud-master-development`. De commit per onderdeel is op onderwerp terug te vinden met `git log --oneline 1ca1130..HEAD`.

| Mijlpaal | Status | Bewijs en vervolg |
| --- | --- | --- |
| M02 | READY_FOR_LOCAL_INTEGRATION | Hergebruik van `e5b32c4`. Expliciete verzendbevestiging en POST-controle voor beide Edge Functions, bestaande admincaller aangepast. Zeven providerdouble-tests groen. RWReplit-bridgepatch gecontroleerd op toepasbaarheid. Test de geïntegreerde stagingflow volgens LOCAL_HANDOFF. |
| M03 | LOCALLY_TESTED | Canonieke locks en capaciteitscheck hergebruikt. Een betaalde boeking met verstreken aanvang blijft in herstelstatus. Late en dubbele meldingen en transactierollback getest. Onafhankelijke SQL-sessies met 2/10/25/50 handmatige aanvragen leverden nul overlappende bevestigingen op. Providerreplay en gemengde concurrency blijven stagingacceptatie. |
| M04 | LOCALLY_TESTED | Deadline van vijf minuten, monotone teller op basis van servertijd en hervatten via geautoriseerde boekingssamenvatting. Wegwerp-Postgres bevestigt deadline en vrijgave; browseracceptatie voor tabs en terugkeer volgt. |
| M05 | PARTIAL | Tijdslotselectie gaat meteen naar gegevens. Terugnavigatie, kalenderfallback en foutmeldingen toegevoegd. Browserverificatie volgt. |
| M06 | PARTIAL | WhatsApp-keuze uit gast- en accountflows gehaald. Publieke requests kunnen geen opt-in activeren; nieuwsbriefupdates behouden bestaande WhatsApp-voorkeur. Browser- en SQL-verificatie volgt. |
| M07 | LOCALLY_TESTED | Hergebruikt de geverifieerde M01-boekingssamenvatting. Werkelijk interval en locatie in het kalenderbestand. ICS-test dekt zomer/wintertijd en regelafbreking. |
| M08 | LOCALLY_TESTED | Betaalbewijs op basis van geverifieerde providerbetaling voor de ingelogde eigenaar. Contracttest dekt klant B, gasttoken, refund en ontbrekende providerreferentie. Fiscale facturatie vraagt bevestigde bedrijfsregels. |
| M09 | PARTIAL | Uitgebreid dashboard, accountgebonden cache en blokkade op automatische gastkoppeling op e-mail. Historische prijzen zonder snapshot worden als onbekend weergegeven. SQL- en browseracceptatie volgt. |
| M10 | PARTIAL | Negen reviews op de homepage met gepagineerde toegang tot oudere openbare reviews. Bestaande review-RPC blijft beschikbaar. Browser- en SQL-verificatie volgt. |
| M11 | PARTIAL | Configureerbare salonfoto uit public en merkplace­holder bij ontbrekend of onleesbaar beeld. Een gebruiksgerechtigde echte foto blijft nodig. |
| M12 | BLOCKED_EXTERNAL | Geen betrouwbare Touch-Up-records in broncode, fixtures of opgehaalde historie. Read-only cataloguscheck voor Local staat in LOCAL_HANDOFF. Dienst ongewijzigd. |
| M16–M23 | NOT_STARTED | Vervolg de opgegeven volgorde. |
