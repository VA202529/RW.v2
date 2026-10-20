import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/voorwaarden")({
  head: () => ({ meta: [{ title: "Algemene voorwaarden — RW CUTZZ" }] }),
  component: () => (
    <div className="min-h-screen bg-brand-bg">
      <SiteHeader />
      <article className="pt-28 pb-20 px-6 max-w-3xl mx-auto">
        <h1 className="font-display text-4xl font-extrabold tracking-tighter mb-8">
          Algemene voorwaarden
        </h1>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 1 — Identiteit</h2>
        <p className="text-brand-muted whitespace-pre-line">
          [BEDRIJFSNAAM] (handelend onder de naam RW CUTZZ){"\n"}
          KVK: [KVK-NUMMER]{"\n"}
          Adres: [ADRES]{"\n"}
          E-mail: [EMAIL]{"\n"}
          BTW: [BTW-NUMMER indien van toepassing]
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 2 — Toepasselijkheid</h2>
        <p className="text-brand-muted">
          Deze voorwaarden zijn van toepassing op alle online boekingen en bestellingen via
          rwcutzz.nl.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 3 — Afspraken en aanbetaling</h2>
        <p className="text-brand-muted">
          Bij online boeking is een aanbetaling verplicht. Het restbedrag wordt in de zaak
          voldaan. De hoogte van de aanbetaling staat vermeld per dienst.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 4 — Annulering en verzetten</h2>
        <p className="text-brand-muted">
          Kosteloos annuleren of verzetten is mogelijk tot 24 uur voor aanvang van de afspraak.
          Bij annulering binnen 24 uur vervalt de aanbetaling. Bij no-show vervalt de
          aanbetaling. Bij kosteloze annulering kan de aanbetaling worden terugbetaald of als
          tegoed worden bewaard.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 5 — Herroepingsrecht afspraken</h2>
        <p className="text-brand-muted">
          Op diensten (knipbeurten, behandelingen) die op een specifieke datum en tijd worden
          uitgevoerd, is het herroepingsrecht uitgesloten conform artikel 6:230p sub e BW. U
          stemt hier uitdrukkelijk mee in bij het voltooien van de boeking.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 6 — Webshop en bestellingen</h2>
        <p className="text-brand-muted">
          Producten worden niet verzonden. Afhalen in de zaak na ontvangst van een
          gereedmelding.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 7 — Herroepingsrecht producten</h2>
        <p className="text-brand-muted">
          U heeft het recht om een bestelling binnen 14 dagen na afhaling te retourneren zonder
          opgave van reden. Dit recht geldt niet voor verzegelde producten (cosmetica,
          verzorgingsproducten) waarvan de verzegeling na levering is verbroken. Retourneren
          kan door contact op te nemen via [EMAIL].
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 8 — Prijzen</h2>
        <p className="text-brand-muted">Alle prijzen zijn inclusief 21% BTW.</p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 9 — Klachten</h2>
        <p className="text-brand-muted">
          Klachten kunnen worden ingediend via [EMAIL]. Wij streven naar beantwoording binnen
          14 dagen. Bij geschillen kunt u ook terecht bij het ODR-platform van de Europese
          Commissie:{" "}
          <a
            href="https://ec.europa.eu/consumers/odr"
            target="_blank"
            rel="noopener noreferrer"
            className="underline text-brand-accent"
          >
            ec.europa.eu/consumers/odr
          </a>
          .
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Artikel 10 — Toepasselijk recht</h2>
        <p className="text-brand-muted">
          Op deze voorwaarden is uitsluitend Nederlands recht van toepassing. Geschillen worden
          voorgelegd aan de bevoegde rechter in het arrondissement [GEMEENTE].
        </p>
      </article>
      <SiteFooter />
    </div>
  ),
});
