# AI-tools voor beschikbaarheid

RWReplit gebruikt `ai-gateway` met `{ mode: "ADMIN_AI", message, conversation_id? }`. Het bestaande adminquotum en de autorisatie gelden voor elke opdracht. De gateway kiest planningacties deterministisch uit bekende opdrachten. De klantmodi houden hun eigen tools.

| Nederlandse opdracht | Voorstel of antwoord |
| --- | --- |
| Ben ik morgen open? | Effectieve intervallen en aantallen afspraken en actieve holds voor de Amsterdamse datum. |
| Welke tijden zijn vrijdag vrij voor Knippen? | Canonieke vrije starttijden voor de genoemde actieve dienst. Bij een onduidelijke dienstnaam volgt een vraag. |
| Open overmorgen van tien tot zes. | Datumuitzondering met 10:00–18:00. |
| Zet iedere maandag open van 10:00 tot 18:00. | Weekrooster voor maandag met één interval. Meerdere intervallen kunnen een pauze scheiden. |
| Neem het maandagrooster over voor donderdag. | Vervangt donderdag door de huidige maandagregels, inclusief ingestelde weeklimieten. |
| Van 20 tot 31 oktober wil ik maandag van 10 tot 18 uur werken, dinsdag van 12 tot 20 uur, woensdag dicht zijn en de rest hetzelfde laten. | Eén tijdelijke perioderegel met drie weekdagen. De overige weekdagen volgen het onderliggende rooster. Geef het jaar op voor een datum buiten het huidige kalenderjaar. |
| Maak een vakantie van 22 tot 28 december. | Eén perioderegel met alle zeven dagen gesloten. |
| Wijzig alleen de dinsdagen binnen deze periode van 12:00 tot 20:00. | Wijzigt alleen dinsdag in de laatst bevestigde, herkende periode in dit gesprek. |
| Verleng die periode met twee dagen. | Wijzigt de concrete einddatum en behoudt het patroon. |
| Verwijder die lunchpauze. | Verwijdert het bevestigde lunchblok dat de server in dit gesprek kan terugvinden, na een nieuwe preview. |
| Zet hem een uur eerder. | Concreet lokaal tijdsinterval voor het laatst bevestigde blok, zolang beide tijden op dezelfde dag vallen. |
| Open volgende week maandag en dinsdag van 10:00 tot 18:00, sluit woensdag en blokkeer vrijdag van 13:00 tot 15:00. | Vier acties in één transactie en één bevestiging. |
| Vergelijk de vorige wijziging. | Toont de vorige en nieuwe openingstijden voor een herkenbare datumwijziging. |
| Herstel mijn eerdere openingstijden. | Maakt voor één geverifieerde datum een nieuw herstelvoorstel met actuele afspraken en holds. |

Context verwijst naar de laatste werkelijk bevestigde, herkenbare wijziging van dezelfde admin in hetzelfde gesprek. Blokken worden met hun werkelijke ID en huidige tijden gecontroleerd. Voor herstel van een datumuitzondering controleert Postgres de rij en intervallen sinds bevestiging. De herstelpreview toont de actuele gevolgen, inclusief nieuwe boekingen. Onduidelijke verwijzingen en onvolledige tijden krijgen een vraag. Een willekeurige oude wijziging, een volledige samengestelde wijziging en een intussen extern gewijzigd blok worden niet automatisch teruggedraaid. De interface toont maximaal twintig berichten van de huidige sessie.

## Schrijven na bevestiging

Zowel Planning als Persoonlijke AI gebruikt `rwcutzz_preview_tactical_planning` en `rwcutzz_apply_tactical_planning`. De preview simuleert de echte actie in een teruggedraaide subtransactie. Dezelfde resolver bepaalt de periodeprioriteit, werktijden en vrije publieke starttijden. De kaart toont beide situaties, de geselecteerde dienst, actieve holds en geraakte afspraken. Voor de AI kiest de server standaard de eerste actieve dienst op naam. De handmatige editor gebruikt de geselecteerde dienst.

De bevestiging stuurt uitsluitend `preview_id`, `confirmation_token` en `idempotency_key`. Het actor-gebonden token verloopt na tien minuten. De server controleert voorstel, actuele staat en idempotentie onder de bestaande boekingslock. Een combinatievoorstel rolt als geheel terug bij een ongeldige deelactie. Afspraken en actieve holds worden nooit door een roosterwijziging geannuleerd. Het bestaande algemene OpenRouter-pad staat buiten de planningmutaties.

## Bewijs

- `tests/cloud1-planning-benchmark.test.mjs` en `tests/cloud1-advanced-planning-benchmark.test.mjs` bevatten samen 177 Nederlandstalige scenario’s. De 117 scenario’s van de gecombineerde router geven 86 wijzigingsvoorstellen, vier leesresultaten, twee vergelijkingen, achttien verduidelijkingen en zeven weigeringen. De oorspronkelijke 60 scenario’s blijven regressieproeven voor de basisparser.
- `tests/cloud1-ai-authorization.test.mjs` voert echte Edge-handlers uit tegen een RPC-fixture. De suite verifieert actorbinding, het aparte bevestigingsverzoek, de handmatige route, de batch en de contextlookup. De weigeringstest maakt geen mutatievoorstel.
- `tactical_planning_acceptance.sql` en `shared_planning_changes_acceptance.sql` voeren echte previews en writes in wegwerp-Postgres uit. Ze verifiëren afzonderlijk tokens, batches, context, herstel, actieve holds, slotconsistentie en lokale DST-overgangen.
- De RWReplit-fixture voert de browserinteracties uit tegen synthetische API-responses. Acceptatie met één geïntegreerde stagingstack volgt na samenvoeging van de lokale bronversies.
