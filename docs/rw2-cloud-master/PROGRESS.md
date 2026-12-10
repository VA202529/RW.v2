# RW CUTZZ 2.0 Cloud-voortgang

Basis `1ca1130e4ee0ac33b7a8e7b4c10a417457627d90`. Branch `codex/rw2-cloud-master-development`. Elke mijlpaal heeft een eigen commit. Gebruik `git log --oneline 1ca1130..HEAD` voor de exacte commits en `git diff --stat 1ca1130..HEAD` voor gewijzigde bestanden. De twee genoemde auditmappen waren niet aanwezig op de opgehaalde refs.

| Mijlpaal | Status | Bewijs en resterende acceptatie |
| --- | --- | --- |
| M02 | READY_FOR_LOCAL_INTEGRATION | Hergebruik van `e5b32c4`. Expliciete verzendbevestiging, preview zonder writes, één testadres, aparte autorisatie voor definitieve broadcast en tests met providerdoubles. RWReplit-patch doorstaat toepasbaarheidscontrole. |
| M03 | LOCALLY_TESTED | Canonieke locks, buffers en overlapcheck hergebruikt. Late of dubbele meldingen behouden betaal- en herstelstatus. Bij 2, 10, 25 en 50 gelijktijdige handmatige aanvragen waren er nul conflicterende bevestigingen. Gemengde hold-/betaalraces en providerreplay volgen in staging. |
| M04 | LOCALLY_TESTED | Serverdeadline van vijf minuten, monotone teller, hervatten via geautoriseerde samenvatting. SQL test deadline en vrijgave. Desktop en mobiel testen herladen van een actieve en verlopen hold. Providerterugkeer en echte tabconcurrency volgen in staging. |
| M05 | LOCALLY_TESTED | Automatische navigatie, terug, kalenderfallback en foutmeldingen. Zeven Chromium-formaten testen navigatie zonder hold- of betaalrequest bij slotselectie. |
| M06 | LOCALLY_TESTED | WhatsApp-keuze verborgen, instroom opt-in geblokkeerd en bestaande voorkeuren behouden bij e-mailupdates. Dispatch staat standaard gepauzeerd. SQL en Chromium dekken voorkeurbehoud en afwezige boekingsoptie. |
| M07 | LOCALLY_TESTED | M01-verificatie hergebruikt. Datum, tijd, status en locatie uit de afspraak. Chromium-download en ICS-test voor zomer/wintertijd, stabiele UID en regelafbreking. |
| M08 | LOCALLY_TESTED | Betaalbewijs op basis van geverifieerde betaalreferentie, uitsluitend voor ingelogde eigenaar. Dekt klant B, gasttoken, refund en ontbrekende providerreferentie. Formele facturatie vraagt bevestigde regels. |
| M09 | PARTIAL | Uitgebreid dashboard, accountgebonden cache en blokkade op automatische gastkoppeling op e-mail. SQL bevestigt isolatie. Historische bedragen zonder snapshot zijn onbekend. Geïntegreerde accountacceptatie en een expliciete claimflow blijven open. |
| M10 | LOCALLY_TESTED | Negen reviews op de homepage met gepagineerde toegang tot oudere reviews. SQL verifieert volgorde en zichtbaarheid. Chromium controleert beide pagina’s op zeven formaten. |
| M11 | LOCALLY_TESTED | Configureerbare salonfoto en fallback bij ontbrekend of onleesbaar beeld. Fallback zichtbaar in synthetische storefront. Plaats een echte foto na toestemming van de eigenaar. |
| M12 | BLOCKED_EXTERNAL | Geen betrouwbare Touch-Up-records in broncode, fixtures of opgehaalde historie. Read-only cataloguscheck voor Local staat in LOCAL_HANDOFF. Dienst ongewijzigd. |
| M16 | READY_FOR_LOCAL_INTEGRATION | Configureerbare e-mailmomenten, outbox, lease, hercontrole, provideridempotentie en bestaande pg_cron. SQL en providerdouble getest. RWReplit-configuratie en activering volgen. |
| M17 | PARTIAL | Afrekenimport, paginering, feecomponenten, subcentkosten en werkelijke provideruitbetaling. Tests tegen officiële API-vormen. Afwijkingen die nog geen verificatie hebben blijven zichtbaar als onverklaard bedrag. OAuth-herautorisatie en provideracceptatie volgen. |
| M18 | PARTIAL | Weekstaat, maandconcept, correctie- en creditconcept uit dezelfde afrekeningen. Dedupe per providerbetaling getest. Uitgifte en juridische factuurafspraken blijven open. |
| M19 | LOCALLY_TESTED | Rapport volgt afspraak-, betaal- en uitbetaaldatum plus factuurperiode. SQL omvat 125 maandbetalingen, jaargrens, meerdere afrekeningen en ontbrekende feevelden. Stagingcontrole van de zakelijke definities volgt. |
| M20 | PARTIAL | Admin-toolset, outputvalidatie, audit en quota. Bestaande planningspreview en idempotente bevestiging gedocumenteerd. Natuurlijke schrijftaal- en RWReplit-integratie ontbreekt. |
| M21 | PARTIAL | Publieke assistent gebruikt catalogus, openbare beschikbaarheid en menselijke handoff. Providermodel en browser getest met dubbele interfaces. Live content en modelconfiguratie vragen stagingacceptatie. |
| M22 | PARTIAL | Afgescheiden accountassistent, alleen server-auth-ID, met quota en veilige beheerlinks. Twee accountdoubles, injectie, onbekende tool, ID-manipulatie en quota getest. Werkelijke Auth- en modelintegratie volgt. |
| M23 | PARTIAL | Toetsenbordnavigatie, formulierlabels en opslagmelding verbeterd. Concepten en Google Bedrijfsprofiel-stappen in M23-COMPLIANCE. Juridische verificatie en profielstatus volgen bij Local. |

## Hervatten

Start bij M02-integratie in staging met de gecontroleerde bridgepatch. Werk daarna de betaalreplaytests en de ontbrekende provider- en accountacceptatie in de volgorde uit [de overdracht](LOCAL_HANDOFF.md) af. M12, zakelijke M18-keuzes en publicatie van juridische teksten vragen eigenaargegevens.
