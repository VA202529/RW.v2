import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacybeleid — RW CUTZZ" }] }),
  component: () => (
    <div className="min-h-screen bg-brand-bg">
      <SiteHeader />
      <article className="pt-28 pb-20 px-6 max-w-3xl mx-auto">
        <h1 className="font-display text-4xl font-extrabold tracking-tighter mb-8">
          Privacyverklaring
        </h1>

        <h2 className="font-display text-xl mt-6 mb-2">Verwerkingsverantwoordelijke</h2>
        <p className="text-brand-muted">
          [BEDRIJFSNAAM], KVK [KVK-NUMMER], [ADRES], [EMAIL].
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Welke gegevens verzamelen wij?</h2>
        <p className="text-brand-muted">
          Naam, e-mailadres, telefoonnummer (optioneel), boekingsgegevens, bestelgegevens en
          betaalstatus. Geen volledige betaalgegevens — betalingen lopen via Stripe.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Waarom verzamelen wij deze gegevens?</h2>
        <ul className="text-brand-muted list-disc pl-6 space-y-1">
          <li>Uitvoering van de overeenkomst (afspraken en bestellingen)</li>
          <li>Wettelijke bewaarplicht (financiële administratie 7 jaar)</li>
          <li>Gerechtvaardigd belang (herinneringen sturen)</li>
          <li>Toestemming (nieuwsbrief en WhatsApp-berichten)</li>
        </ul>

        <h2 className="font-display text-xl mt-6 mb-2">Hoe lang bewaren wij uw gegevens?</h2>
        <p className="text-brand-muted">
          Klantgegevens worden bewaard zolang u klant bent en maximaal 2 jaar daarna.
          Financiële gegevens worden 7 jaar bewaard conform de fiscale bewaarplicht.
          Marketinggegevens worden bewaard tot uitschrijving.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Delen met derden</h2>
        <p className="text-brand-muted">
          Uw gegevens worden gedeeld met: Stripe (betalingsverwerking, VS —
          adequaatheidsbesluit), Supabase (opslag, EU), Resend (e-mail, VS —
          adequaatheidsbesluit), Meta (WhatsApp-berichten, alleen met toestemming). Geen
          verkoop aan derden.
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Uw rechten</h2>
        <p className="text-brand-muted">
          U heeft recht op inzage, rectificatie, verwijdering, beperking, bezwaar en
          dataportabiliteit. Verzoeken kunt u indienen via [EMAIL]. Wij reageren binnen 30
          dagen. U heeft ook het recht een klacht in te dienen bij de Autoriteit
          Persoonsgegevens (autoriteitpersoonsgegevens.nl).
        </p>

        <h2 className="font-display text-xl mt-6 mb-2">Cookies</h2>
        <p className="text-brand-muted">
          Wij gebruiken uitsluitend functionele cookies. Zie ons{" "}
          <Link to="/cookies" className="underline text-brand-accent">
            cookiebeleid
          </Link>
          .
        </p>
      </article>
      <SiteFooter />
    </div>
  ),
});
