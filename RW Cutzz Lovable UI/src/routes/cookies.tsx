import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/cookies")({
  head: () => ({ meta: [{ title: "Cookieverklaring — RW CUTZZ" }] }),
  component: () => (
    <div className="min-h-screen bg-brand-bg">
      <SiteHeader />
      <article className="pt-28 pb-20 px-6 max-w-3xl mx-auto">
        <h1 className="font-display text-4xl font-extrabold tracking-tighter mb-6">
          Cookieverklaring
        </h1>
        <p className="text-brand-muted">
          Wij gebruiken uitsluitend functionele cookies. Dit zijn cookies die noodzakelijk zijn
          voor het goed functioneren van de website. Hiervoor is geen toestemming vereist.
        </p>

        <h2 className="font-display text-xl mt-8 mb-2">Welke cookies gebruiken wij?</h2>
        <ul className="text-brand-muted list-disc pl-6 space-y-1">
          <li>
            <strong>Sessiecookie (auth):</strong> onthoudt dat u ingelogd bent. Vervalt bij
            sluiten browser.
          </li>
          <li>
            <strong>Winkelwagen:</strong> onthoudt uw winkelwagenselectie. Vervalt na 7 dagen.
          </li>
          <li>
            <strong>Cookie-akkoord:</strong> onthoudt dat u de cookiemelding heeft gezien.
            Vervalt na 365 dagen.
          </li>
          <li>
            <strong>PWA-installatie:</strong> onthoudt of u de installatieprompt heeft
            weggedrukt. Vervalt na 365 dagen.
          </li>
        </ul>

        <p className="text-brand-muted mt-6">
          Wij gebruiken geen tracking-, marketing- of analytische cookies van derden.
        </p>

        <h2 className="font-display text-xl mt-8 mb-2">Cookies verwijderen</h2>
        <p className="text-brand-muted">
          Wilt u cookies verwijderen? Dat kan via de instellingen van uw browser. Houd er
          rekening mee dat de website dan mogelijk minder goed functioneert.
        </p>

        <h2 className="font-display text-xl mt-8 mb-2">Vragen?</h2>
        <p className="text-brand-muted">Neem contact op via [EMAIL].</p>
      </article>
      <SiteFooter />
    </div>
  ),
});
