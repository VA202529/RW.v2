# RW CUTZZ 2.0 · Concurrenten, professionele kwaliteit en compliance

Onderzoeksdatum 11 december 2026. Juridische teksten hieronder zijn werkconcepten voor de eigenaar en Local. De publieke routes zijn ongewijzigd.

## Concurrenten en ervaringsonderzoek

De proxy gaf HTTP 403 bij de websites van alle zeven gevraagde concurrenten en bij Reddit. Daarom staan hieronder de bronnen en de concrete scenario’s die na toegang moeten worden geverifieerd. De tabel kent geen productfuncties toe op basis van een domeinnaam.

| Bron | Benchmarkvraag |
| --- | --- |
| [Salonized](https://www.salonized.com/en/) | Beheer van klantgeschiedenis, tijdgestuurde herinneringen en correcties op financiële rapporten |
| [Booksy](https://biz.booksy.com/en-us) | Terugkerende klant, vereiste aanbetaling en duidelijke behandeling van een no-show |
| [Fresha](https://www.fresha.com/for-business) | Verschil tussen boekingswaarde, ontvangen betaling, refund en afrekening |
| [Treatwell](https://www.treatwell.co.uk/partners/) | Websiteboekingen, doorstroming vanaf een extern profiel, annulering en klantcommunicatie |
| [Barberly](https://barberly.com/) | Mobiele behandeling-/tijdslotselectie, klantprofiel en zichtbaarheid van aanbetaling |
| [Square Appointments](https://squareup.com/us/en/appointments) | Geldstromen, betalingsreferenties, documenten en toestemming voor annuleringskosten |
| [Acuity Scheduling](https://acuityscheduling.com/) | Configureerbare reminder-offsets, verplaatsing en behoud van correcte betaalstatus |
| [Reddit r/Barber](https://www.reddit.com/r/Barber/) | Thema’s zoals no-shows, mobiele boekingsfrictie en verwarring over kosten. Behandel ervaringen als kwalitatieve input na verificatie met productdocumentatie. |

### Professionele acceptatiecriteria voor RW CUTZZ

- Een mobiele klant ziet dienst, aanbetaling, moment, werkelijk resterend bedrag en voorwaarden voordat betaling start. Terugkeren uit checkout geeft de verifieerbare serverstatus, inclusief wachten op betaling en refundbeoordeling.
- Een account krijgt alleen eigen afspraken, bewijs en beheeracties. Afstand doen van een gastclaim vereist expliciete verwerving voor precies één boeking.
- Een verplaatsing en annulering werken door in reminders. Tijdstippen blijven lokaal juist rond de zomer-/wintertijd en retries gebruiken dezelfde provider-idempotentiesleutel.
- Rapportage toont afzonderlijk afspraakwaarde, geïncasseerd bedrag, kosten, refunds en netto-uitbetaling. Onbekende historische gegevens en nog onverklaarde verschillen blijven zichtbaar.
- Elk hoofdpad ondersteunt toetsenbord en kleine schermen, heeft een bruikbare error-state en een contactroute. De AI kan de gebruiker doorverwijzen zonder accountinformatie bloot te geven.
- Test op onafhankelijke klantaccounts, een verlopen reservering, een dubbele webhook, uitgevallen providers en een factuurconcept zonder uitgifte. Zie de [requirementsmatrix](RW2_REQUIREMENTS_COVERAGE.md) voor de actuele invulling.

## Technische bronnen en toepassing

Het gepinde Mollie-OpenAPI-bestand is bereikbaar. De Cloud-import gebruikt de werkelijk gerapporteerde uitbetaaldatum en volgt alleen paginacursors met de verwachte Mollie-origin en hetzelfde collectiepad. Tellingen voor refunds en chargebacks, eenheden van 1/10000 EUR en onverklaarde verschillen zijn zichtbaar in RWReplit. De provider moet bevestigen welke live velden voor de eigen accountverbinding beschikbaar zijn. [Mollie OpenAPI](https://github.com/mollie/openapi/blob/f0e1c23fb7a1801441eecb94bf51f82355ac1764/specs.yaml)

OWASP ASVS levert een controlekader voor serverautorisatie, gegevensbescherming en inputvalidatie. De regressies gebruiken twee synthetische accounts, geweigerde klant-ID’s en geforceerde provideruitval. WCAG biedt criteria voor reflow, foutmeldingen, labels en toetsenbord. De huidige Chromiumcontroles tonen reflow en klikpaden op zeven afmetingen, met bredere toegankelijkheidsacceptatie nog open. [OWASP ASVS](https://github.com/OWASP/ASVS) · [W3C WCAG](https://github.com/w3c/wcag)

De bestaande Cloud-code bleef de basis. Er is geen externe implementatiecode overgenomen. Browserfixtures en providerreacties gebruiken fictieve gegevens.

## Toepasselijkheid en besluiten

| Onderwerp | Categorie | Te toetsen voor RW CUTZZ |
| --- | --- | --- |
| Persoonsgegevens en rechten | Wettelijke toets | Identificeer de verwerkingsverantwoordelijke, verwerkingsdoelen en grondslagen voor boeken, betalen, account, herinneringen, marketing en AI. Verifieer ontvangers, verwerkersrol, doorgifte, rechten en werkelijke retentie. |
| Boekingsinformatie en online betaling | Wettelijke toets | Controleer welke informatie vóór bestellen nodig is. Neem dienst, totaalprijs, vooruitbetaling, restbedrag, bedrijfsidentiteit en verplichting bij de bestelknop mee. |
| Herroepingsrecht bij diensten | Wettelijke toets | Beoordeel of deze afspraakdienst en het boekingsmoment onder het consumentenrecht voor overeenkomsten op afstand vallen en of een uitzondering daadwerkelijk geldt. Scheid daarbinnen eigenaarsbeleid over laat annuleren of niet verschijnen. |
| Webshop en afhalen | Wettelijke toets | Bevestig wanneer koop, betaling en afhalen tot stand komen. Stel per product vast hoe wettelijke retourinformatie, termijnen, kosten, uitzonderingen en het modelformulier van toepassing zijn. |
| Aanbetaling, restitutie en no-show | Zakelijk beleid met juridische toets | Bevestig bedrag of berekeningsregel, kosteloze termijn, verrekening, uitzonderingen en communicatie bij een mislukte of lopende terugbetaling. |
| Cookies, analytics en externe diensten | Wettelijke toets en technische inventaris | Noodzakelijke sessie-/winkelwagenopslag, Turnstile en fonts zijn in bestaande bronnen gevonden. Controleer productie-injecties, eventuele analytics, opslagduur en toestemming vóór activering van nieuwe tracking. |
| Facturatie, btw en Geheel Digitaal | Wettelijke en zakelijke toets | Leg juridische partijen, btw-registratie, plaats van de prestatie, fee-verrekening, creditnota’s en eventuele klantfacturen vast. Bewaar het verschil tussen betaalbewijs en factuur. |
| AI-transparantie | Wettelijke toets en aanbevolen werkwijze | Laat de toepasselijke AI Act-artikelen, rol, ingangsdatum en informatieplicht bevestigen. Maak menselijke handoff zichtbaar en verantwoord modelverwerking en doorgifte. |
| Toegankelijkheid | Wettelijke toepasselijkheid en aanbevolen normvoering | Bepaal met Local welke e-commercedienst wordt aangeboden, de ondernemingsomvang en eventuele uitzondering. Gebruik WCAG als technische maatlat en plan toetsenbord-, contrast- en hulpmiddeltests. |
| Klachten | Zakelijke werkwijze en wettelijke toets | Bevestig contactadres, klachtenproces, reactietermijn en toepasselijke geschillenroute. |

De taak heeft geen bedrijfsentiteit, registratienummer, beleid of bewaartermijn bevestigd waarvoor eigenaargegevens ontbreken. De actuele consumenten-, belasting- en privacybronnen moeten vóór publicatie worden geraadpleegd.

## Conceptteksten voor review

- **Boekingsvoorwaarden.** “Voor je boekt zie je de behandeling, de totale prijs, een eventuele aanbetaling en het bedrag dat bij de afspraak nog openstaat. Je bevestiging vermeldt het moment, de afgesproken locatie en de beheeropties. Voor wijzigen, annuleren en niet verschijnen geldt [bevestigd beleid]. Je wettelijke rechten blijven gelden.”
- **Webshop en herroeping.** “We informeren je vóór betaling over de prijs, afhaallocatie en de beschikbare afhaalmomenten. Een retour of herroeping meld je via [bevestigd contactkanaal]. [Voeg de toepasselijke termijn, uitzonderingen, kosten en het herroepingsformulier toe na juridische toets.]”
- **Privacy.** “Wij verwerken contact- en afspraakgegevens om je afspraak te beheren. Bij betaling ontvangen we gegevens over de transactie en betaalstatus. Per verwerking geven we aan wie verantwoordelijk is, wat het doel en de grondslag zijn, aan wie gegevens worden verstrekt en hoelang wij ze bewaren. Je kunt je privacyrechten uitoefenen via [bevestigd kanaal].”
- **Opslag en cookies.** “We gebruiken bepaalde opslag om je sessie, winkelwagen en tijdelijke reservering te onthouden. [Vermeld per gebruikte technologie het doel, de aanbieder, opslagduur en beschikbare keuzes.]”
- **AI-hulp.** “Je praat met een AI-assistent. Deze kan helpen met vragen over de salon, boeken en je eigen account. Deel geen gevoelige gegevens. Wil je iemand spreken, gebruik dan [bevestigd contactkanaal]. [Voeg de bevestigde informatie over de betrokken modelverwerking toe.]”
- **Klachten en documenten.** “Vermeld bij een klacht het afspraak- of ordernummer en wat je wilt laten oplossen. Stuur je klacht naar [contactadres]. Wij reageren binnen [bevestigde termijn]. Je kunt een beschikbaar betaalbewijs vanuit je account downloaden. Voor een factuur neem je contact op via [bevestigd kanaal].”

Eigenaar te bevestigen: juridische handelsnaam, KvK- en btw-gegevens, juridisch en bezoek-/afhaaladres, contactgegevens, beleidsregels voor annuleren/no-show/refunds, bewaartermijnen, verwerkers, klachttermijn, boekhoudkundige partijen en factuurregels, toepasselijkheid van toegankelijkheidsverplichtingen, en een echte foto en eventuele Touch-Up-omschrijving.

## Google Bedrijfsprofiel

De storefront bevat een Maps-zoeklink en LocalBusiness-metadata. Openbare profielstatus en eigendom konden via de proxy niet worden vastgesteld. Local zoekt onder huidige en eerdere handelsnamen en adressen, vergelijkt locatie/telefoon/website, laat de eigenaar in zijn bedrijfsaccount controleren of het profiel al wordt beheerd, en legt de juiste boekingslink, openingstijden en toegestane foto's ter bevestiging voor. Dubbele vermeldingen eerst in kaart brengen. Geen profiel is gewijzigd.

## Bronregister

| Bron | URL | Datum | Bevinding | Betrouwbaarheid | Toepassing | Benodigde wijziging |
| --- | --- | --- | --- | --- | --- | --- |
| Mollie OpenAPI | [Versiegebonden schema](https://github.com/mollie/openapi/blob/f0e1c23fb7a1801441eecb94bf51f82355ac1764/specs.yaml) | 11 december 2026 | Schema opgehaald | Primaire providerbron | Settlements en geldvelden | Objecten en OAuth-scopes in staging toetsen |
| OWASP ASVS | [Repository](https://github.com/OWASP/ASVS) | 11 december 2026 | Repository bereikbaar | Erkende technische standaard | Autorisatie, invoer en loggrenzen | Account- en Edge-acceptatie herhalen in staging |
| W3C WCAG | [Repository](https://github.com/w3c/wcag) | 11 december 2026 | Repository bereikbaar | Primaire normbron | Toetsenbord, focus, reflow en formulieren | Handmatige toegankelijkheidsacceptatie plannen |
| Autoriteit Persoonsgegevens | [AP](https://www.autoriteitpersoonsgegevens.nl/) | 11 december 2026 | Proxy-403 | Toezichthouder, inhoud nog te raadplegen | Privacy en gegevensrechten | Actuele uitleg verifiëren |
| ConsuWijzer | [Online winkelen](https://www.consuwijzer.nl/online-winkelen) | 11 december 2026 | Proxy-403 | Officiële consumentenvoorlichting, inhoud nog te raadplegen | Herroeping, informatie en klachten | Toepasselijkheid per dienst/product verifiëren |
| ACM | [ACM](https://www.acm.nl/) | 11 december 2026 | Werkverwijzing uit bronhandoff | Toezichthouder | E-commerce, cookies en oneerlijke handelspraktijken | Actuele richtsnoeren controleren |
| BW Boek 6 | [Wetten.overheid.nl](https://wetten.overheid.nl/BWBR0005289/) | 11 december 2026 | Proxy-403 | Primaire wetstekst, inhoud nog te raadplegen | Boekingsvoorwaarden en herroeping | Relevante bepalingen en uitzonderingen juridisch toetsen |
| AVG | [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2016/679/oj) | 11 december 2026 | Proxy-403 | Primaire wetstekst, inhoud nog te raadplegen | Gegevensverwerking, rechten en verwerkers | Toets per verwerkingsdoel |
| AI Act | [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2024/1689/oj) | 11 december 2026 | Proxy-403 | Primaire wetstekst, inhoud nog te raadplegen | Transparantie van chatbot | Rol, artikel en ingangsdatum verifiëren |
| Toegankelijkheidsrichtlijn | [EUR-Lex](https://eur-lex.europa.eu/eli/dir/2019/882/oj) | 11 december 2026 | Proxy-403 | Primaire wetstekst, inhoud nog te raadplegen | E-commercedienst en uitzonderingen | Nederlandse implementatie en ondernemingscriteria toetsen |
| Belastingdienst | [Belastingdienst](https://www.belastingdienst.nl/) | 11 december 2026 | Proxy-403 | Officiële fiscale bron, inhoud nog te raadplegen | Facturen en btw | Feestromen en plichten laten bevestigen |
| Google Business Profile | [Google Help](https://support.google.com/business/) | 11 december 2026 | Proxy-403 | Primaire platformbron, profielstatus onbekend | Claimstatus en bedrijfsdata | Eigenaar verifieert profiel en foto’s |
| Productdocumentatie en Reddit | [Bronnen in benchmark](#concurrenten-en-ervaringsonderzoek) | 11 december 2026 | Proxy-403 | Primaire productdocumentatie en aanvullende ervaringsbron | Vergelijking | Opschorten tot verifieerbare bronnen bereikbaar zijn |

Aanvullende bestaande concepten en bronverwijzingen staan in [M23-COMPLIANCE](docs/rw2-cloud-master/M23-COMPLIANCE.md).
