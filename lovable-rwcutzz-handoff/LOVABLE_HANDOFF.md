# RW CUTZZ - Lovable Handoff

## A. Wat RW CUTZZ is

RW CUTZZ is een live barber- en grooming-platform voor:

- online afspraken boeken met aanbetaling
- een kleine webshop met afhalen in de salon
- klantaccount met afspraken, bestellingen, reviews en voorkeuren

De huidige production-app verwerkt echte boekingen en betalingen. De backend-, Supabase-, voorraad-, booking- en payment-architectuur bestaan al en moeten later behouden blijven.

Deze handoff is bedoeld zodat Lovable de publieke UI/UX opnieuw kan opbouwen op basis van de oorspronkelijke visuele richting, zonder nieuwe backendarchitectuur te ontwerpen.

## B. Welke pagina's bestaan

Publieke routes in de huidige app:

- `/` - homepage
- `/diensten` - dienstenoverzicht
- `/boeken` - boekflow
- `/boeken/verlopen` - verlopen reservering
- `/boeken/succes` - bevestigde afspraak
- `/winkel` - productoverzicht
- `/winkel/$id` - productdetail
- `/winkel/checkout` - webshop checkout
- `/winkel/succes` - bestelling geplaatst
- `/winkel/mislukt` - mislukte betaling
- `/contact` - contact
- `/account` - klantaccount / magic link login
- `/annuleer?booking=...&token=...` - annuleerflow
- `/review/$bookingId?token=...` - reviewflow
- `/uitschrijven?token=...` - unsubscribe
- `/privacy`
- `/voorwaarden`
- `/cookies`
- `/mollie-connected`
- `/sitemap.xml`

## C. Welke UI momenteel bestaat

De huidige publieke UI gebruikt:

- React + TanStack Router
- Tailwind utility classes
- een vaste siteheader
- een gedeelde footer
- hero-secties met grote display typography
- kaartlayouts voor diensten en producten
- een 4-staps bookingflow
- een slide-in cart drawer
- eenvoudige status-/succes-/foutschermen

Belangrijke UI-bestanden:

- `src/components/SiteHeader.tsx`
- `src/components/SiteFooter.tsx`
- `src/components/CartDrawer.tsx`
- `src/components/GuestForm.tsx`
- `src/components/Turnstile.tsx`
- `src/routes/index.tsx`
- `src/routes/diensten.tsx`
- `src/routes/boeken/index.tsx`
- `src/routes/winkel/index.tsx`
- `src/routes/winkel/$id.tsx`
- `src/routes/winkel/checkout.tsx`
- `src/routes/account.tsx`

## D. Mobiele problemen die Lovable moet oplossen

### Home

Op mobiel valt de hero-layout nu visueel buiten de viewport:

- grote hero-heading wordt rechts afgesneden
- hero-bodytekst wordt rechts afgesneden
- hero voelt breder dan het scherm

### Diensten

De heading `Barberdiensten in Amsterdam-Noord` is mobiel te dominant en moet volledig leesbaar zijn binnen de viewport.

Service cards moeten op kleine telefoons netjes onder elkaar blijven zonder samendrukken.

### Webshop

Mobiel moet **geen 2-column product grid** gebruiken.

Gewenste richting:

- mobile: `1 product per rij`
- tablet/desktop: meerdere kolommen toegestaan

Productcards moeten voldoende breedte krijgen voor:

- afbeelding
- categorie
- productnaam
- prijs
- btw-label
- voorraadstatus
- winkelwagenbutton

### Footer

Footer moet volledig responsive worden.

Developer-credit moet visueel zijn:

`Website door Geheel Digitaal`

met link:

`https://geheeldigitaal.nl/`

### Header

Het ontwerpconcept van de bestaande mobiele header mag behouden blijven:

- RW CUTZZ-logo
- shop/cart icon
- hamburger

## E. Welke UI Lovable mag veranderen

Lovable mag de visuele presentatie herontwerpen van:

- header presentatie
- footer presentatie
- hero
- grid/layout
- kaartlayouts
- typography
- spacing
- CTA-styling
- responsive gedrag
- afbeeldingspresentatie
- mobiele flowpresentatie

Lovable mag ook de homepage, diensten, boekpagina en webshop visueel volledig herstructureren, zolang de functionele hooks, routes en data-contracten later intact kunnen worden teruggekoppeld.

## F. Welke backend/business logic NIET opnieuw gebouwd hoeft te worden

Lovable hoeft **niet** opnieuw te ontwerpen of bouwen:

- Supabase architectuur
- services querylogica
- booking-hold flow
- slotbeschikbaarheid
- create checkout flow
- Mollie booking payments
- webshop order creation
- webshop payment flow
- account-data endpoints
- cancel / reschedule contracts
- review submit flow
- unsubscribe flow
- product inventorylogica
- deposit- en prijsberekeningen
- environment contracts

Dit bestaat al in production.

## G. Welke data ieder scherm verwacht

### Service card

- `id`
- `name`
- `description`
- `price_cents`
- `duration_minutes`
- `buffer_minutes`
- `deposit_amount`

### Product card

- `id`
- `name`
- `description`
- `price_cents`
- `stock`
- `image_paths`
- `category`

### Booking step 1

- lijst van `Service`
- gekozen `service_id`

### Booking step 2

- `service_id`
- `date`
- `slot`
- lijst van beschikbare slot-ISO strings

### Booking step 3 guest form

- `full_name`
- `email`
- `phone_e164?`
- `whatsapp_opt_in`
- `marketing_email_opt_in`
- `terms_accepted`
- `turnstile_token`

### Booking step 4 summary

- `service`
- `slot`
- `deposit_cents`
- `price_cents`
- `booking_id`
- `expires_at`

### Cart / checkout

- `items[]` met `product_id`, `quantity`
- product lookup uit productlijst
- totaalsom op basis van `price_cents * quantity`

### Account dashboard

- `customer`
- `upcoming_bookings`
- `past_bookings`
- `credit_cents`
- `orders`
- `reviews`
- `notification_prefs`

## H. Welke routes behouden moeten blijven

Behoud deze route-URL's:

- `/`
- `/diensten`
- `/boeken`
- `/boeken/verlopen`
- `/boeken/succes`
- `/winkel`
- `/winkel/$id`
- `/winkel/checkout`
- `/winkel/succes`
- `/winkel/mislukt`
- `/contact`
- `/account`
- `/annuleer`
- `/review/$bookingId`
- `/uitschrijven`
- `/privacy`
- `/voorwaarden`
- `/cookies`
- `/mollie-connected`

## I. Welke onderdelen later door Codex opnieuw gekoppeld worden

Codex koppelt later de Lovable-UI terug aan:

- bestaande TanStack routes
- bestaande React Query dataflows
- bestaande Supabase reads
- bestaande API client
- bestaande booking handlers
- bestaande checkout handlers
- bestaande cart-context
- bestaande account-acties
- bestaande success/error routes

Als Lovable nieuwe visuele componenten maakt, moet de output later kunnen worden ingebouwd zonder de bestaande functionele contracten te herschrijven.

## J. Waar Lovable zich primair op moet richten

Primair doel voor Lovable:

- visuele kwaliteit
- mobile responsiveness
- homepage hero
- dienstenpagina
- boekflow UI
- webshop grid en productpresentatie
- footer en header polish

Niet doen:

- nieuwe database architectuur ontwerpen
- nieuwe payment architectuur ontwerpen
- nieuwe booking backend ontwerpen
- nieuwe API-contracten verzinnen

## Functionele architectuur in het kort

- Framework: React 19 + Vite 8 + TanStack Start + TanStack Router + React Query
- Root layout: `src/routes/__root.tsx`
- Styling: `src/styles.css` + Tailwind utilities
- Supabase client: `src/lib/supabase.ts`
- Environment wrappers: `src/lib/env.ts`
- Public API/data layer: `src/lib/api/client.ts`
- Cart state: `src/lib/cart.tsx`
- Customer auth wrapper: `src/lib/auth.ts`

## Huidige hero-afbeelding

De huidige homepage hero zit in:

- `src/routes/index.tsx`

De oorspronkelijke assetreferentie in production is:

- `src/assets/hero-cut.jpg`

Voor de nieuwe Lovable-versie moet uiteindelijk deze hero-afbeelding worden gebruikt:

- `https://i.postimg.cc/fTKjMtZF/image.png`

## Belangrijke integratieopmerking

Lovable bouwt hier een **visuele bron**.

Codex integreert later die visuele output terug in de bestaande production-repository en behoudt daarbij de bestaande functionele logica.
