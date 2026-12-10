# M23 Concept voor eigenaar en Local

Status concept. Bevestig rechtsfeiten en bedrijfsgegevens voordat de bestaande publieke voorwaarden of privacyverklaring worden vervangen. De publieke teksten zijn in deze branch ongewijzigd.

## Privacy, cookies en AI

| Onderwerp | Controle en voorgestelde taak |
| --- | --- |
| Wettelijk te toetsen | Breng per doel de betrokken gegevens, grondslag, ontvangers, eventuele doorgifte en bewaartermijn in kaart. Toets de informatieplicht en rechten onder AVG art. 5, 6, 12–14, 15–22 en 28. |
| Technische bevinding | Het storefront gebruikt lokale opslag voor winkelwagen en auth, sessieopslag voor boekingsbeheer, externe Google Fonts en Turnstile in de gastflow. In deze checkout is geen analytics-SDK gevonden. Controleer Vercel- en overige productie-injecties apart. Het bannerakkoord voor noodzakelijke opslag is verwijderd. |
| Te bevestigen | Controleer de huidige bewaartermijnen van twee jaar en zeven dagen tegen werkelijke verwijderprocessen, authconfiguratie en back-ups. Verifieer rol en contract per dienstverlener. Supabase, hosting, Resend, Mollie, Turnstile en OpenRouter kunnen verschillende rollen en doorgiftes hebben. |
| AI-transparantie | Maak duidelijk dat het om een AI-assistent gaat en vermeld het doel, menselijke contactmogelijkheid en dat de classificatieprovider vraagtekst kan ontvangen. Toets AI Act art. 50, verwerkersrol, doorgifte en bewaartermijn vóór activering. De interface heeft al een AI-label en contactlink. |
| Technische beveiliging | Herhaal toegangscontrole, registratie van fouten en logging van uitsluitend noodzakelijke gegevens in staging. Laat de eigenaar het beheer van accountclaims en technische retentie bevestigen. |

Concepttekst privacy: “We gebruiken je contact- en afspraakgegevens om je boeking te beheren. Bij betaling verwerken we betaalstatus en transactiegegevens. Als je een vraag stelt aan de assistent, kan een AI-dienst de tekst van je vraag classificeren. Vermeld geen gevoelige gegevens. Je kunt ons ook rechtstreeks bereiken via [bevestigd contactadres]. [Vul per doel de grondslag, bewaartermijn, doorgifte en rechten in.]”

Concepttekst opslag: “De website gebruikt opslag om je sessie, winkelwagen en tijdelijke boekingsstap te onthouden. [Vermeld bevestigde overige cookies, externe diensten en de instelbare keuzes.] Via je browser kun je websitegegevens wissen. Daarna kan het nodig zijn opnieuw in te loggen.”

Bronnen voor Local. [Autoriteit Persoonsgegevens](https://www.autoriteitpersoonsgegevens.nl/), [AVG](https://eur-lex.europa.eu/eli/reg/2016/679/oj), [AI Act](https://eur-lex.europa.eu/eli/reg/2024/1689/oj), [Europese Commissie](https://commission.europa.eu/law/law-topic/data-protection_en), [Telecommunicatiewet](https://wetten.overheid.nl/BWBR0009950/), [OWASP ASVS](https://github.com/OWASP/ASVS).

## Consumentenrecht, betalen en klachtafhandeling

- Controleer de identiteit, het juridische adres, het klantadres, het KvK- en eventuele btw-nummer uit officiële bedrijfsgegevens. Verwijder conceptvelden en houd vestigingsadres en tijdelijke salonlocatie afzonderlijk.
- Toets informatie vóór bestellen, betalingsverplichting, prijs inclusief toepasselijke belastingen, afhalen, annuleren, retouren, levering en klachten aan BW Boek 6 en ConsuWijzer. De bestaande tekst over een vaste afspraak bevat een algemene uitsluiting van herroeping. Laat juridisch toetsen of die voor deze dienst geldt. Hetzelfde geldt voor de uitzondering voor verzegelde producten en de toepasselijke uitzonderingsvoorwaarden.
- Laat de eigenaar het 24-uursbeleid, no-showbeleid, verrekening van aanbetaling, restitutie, uitzonderingen en reactietermijn voor klachten bevestigen. Toets proportionaliteit en onderscheid het commerciële annuleringsbeleid van wettelijke rechten.
- Bevestig de btw-behandeling van de barberdienst, productverkoop en de afzonderlijke platformfee met de boekhouder. Houd een betaalbewijs apart van een formele factuur.
- Controleer e-commerce-toegankelijkheid en de toepasselijkheid van uitzonderingen, waaronder die voor micro-ondernemingen. Test toetsenbord, focus, contrast, zoom, labels en foutmeldingen volgens WCAG 2.2. Deze branch voegt een skiplink en expliciete gastformulierlabels toe.

Concepttekst afspraak: “Vóór bevestiging zie je het totale bedrag, de eventuele aanbetaling en het resterende bedrag. Via je afspraakgegevens vind je de beschikbare beheeropties. Voor annulering binnen [bevestigde termijn] en no-show geldt [bevestigd beleid]. Je wettelijke rechten blijven gelden.”

Concepttekst webshop: “Je haalt je bestelling op bij [bevestigd afhaaladres]. Voor het melden van een retour gebruik je [contact en retourprocedure]. De toepasselijke termijn en eventuele uitzonderingen staan per product vermeld. [Voeg herroepingsinformatie en modelformulier toe na juridische toets.]”

Concepttekst klachten: “Stuur je klacht naar [bevestigd contactadres]. Vermeld je order- of afspraaknummer en wat je wilt laten oplossen. We bevestigen ontvangst en reageren binnen [bevestigde termijn].”

Bronnen voor Local. [ACM](https://www.acm.nl/), [ConsuWijzer](https://www.consuwijzer.nl/online-winkelen), [Burgerlijk Wetboek Boek 6](https://wetten.overheid.nl/BWBR0005289/), [Richtlijn consumentenrechten](https://eur-lex.europa.eu/eli/dir/2011/83/oj), [Belastingdienst](https://www.belastingdienst.nl/), [WCAG 2.2](https://github.com/w3c/wcag), [Europese toegankelijkheidsrichtlijn](https://eur-lex.europa.eu/eli/dir/2019/882/oj).

## Google Bedrijfsprofiel

De checkout bevat een Maps-zoeklink op het salonadres en LocalBusiness-structured data. Die leveren geen bewijs voor een bestaand of geclaimd profiel. De externe Google-opvraag was in Cloud geblokkeerd. Local kan de status als volgt vaststellen:

1. Zoek in Google Maps naar RW CUTZZ en naamvarianten op het tijdelijke en eventuele oude adres. Vergelijk naam, telefoon, website en foto's. Houd links naar dubbele of verouderde vermeldingen bij.
2. Open een passend bestaand profiel. Laat de eigenaar controleren of het in het bedoelde bedrijfsaccount staat. Gebruik het officiële verzoek om eigendom bij een bestaand profiel. Maak alleen een nieuw profiel als de eigenaar dat beslist en de zoekcontrole geen bestaand profiel oplevert.
3. Bevestig categorie, bedrijfsnaam, lokaal bezoekadres of servicegebied, telefoon en reguliere en afwijkende openingstijden. Voeg de publieke boekingslink `https://rwcutzz.com/boeken` en goedgekeurde foto's toe.
4. Doorloop de door Google aangeboden verificatie. Vergelijk na goedkeuring het profiel met de website, structured data en route. Documenteer eigenaar, beheerders en de gepubliceerde Maps-link.

Geen profiel aangemaakt of aangepast. [Google Bedrijfsprofiel Help](https://support.google.com/business/).

De overheidswebsites, EUR-Lex en Google Help gaven een Cloud-proxy-403. De publieke bronlocators hierboven zijn daarom werkverwijzingen voor Local. De officiële Git-repositories van W3C en OWASP waren bereikbaar.
