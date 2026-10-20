# RW CUTZZ - Integration Map

Gebruik dit document later om Lovable-output veilig terug te koppelen in de bestaande production-repository.

## 1. Root layout

CURRENT PRODUCTION FILE  
`src/routes/__root.tsx`

FUNCTIONAL LOGIC TO KEEP
- `QueryClientProvider`
- `CartProvider`
- `CartDrawer`
- `CookieConsent`
- `Toaster`
- root head/meta/fonts/favicon wiring

UI THAT MAY BE REPLACED
- shell markup rond `<Outlet />`
- not-found / error presentation

DATA CONTRACT
- geen route-data; wel query client context

EVENT HANDLERS THAT MUST REMAIN
- error reporting hook-up

ROUTES/LINKS THAT MUST REMAIN
- root shell voor alle routes

## 2. Site header

CURRENT PRODUCTION FILE  
`src/components/SiteHeader.tsx`

FUNCTIONAL LOGIC TO KEEP
- cart count via `useCart()`
- `openDrawer()`
- mobile menu open/close state
- navigatielinks
- pathname-based active state

UI THAT MAY BE REPLACED
- header layout
- logo presentation
- nav styling
- menu drawer styling
- button styling

DATA CONTRACT
- `count` uit cart context
- router pathname

EVENT HANDLERS THAT MUST REMAIN
- cart button -> `openDrawer`
- mobile menu toggle -> local `open`

ROUTES/LINKS THAT MUST REMAIN
- `/`
- `/diensten`
- `/boeken`
- `/winkel`
- `/contact`
- `/account`

## 3. Site footer

CURRENT PRODUCTION FILE  
`src/components/SiteFooter.tsx`

FUNCTIONAL LOGIC TO KEEP
- business config usage
- opening hours / address formatting
- legal/contact links
- social URLs

UI THAT MAY BE REPLACED
- footer columns
- spacing
- typography
- legal row presentation

DATA CONTRACT
- `businessConfig`
- `formatActiveAddress()`
- `formatOpeningHours()`

EVENT HANDLERS THAT MUST REMAIN
- gewone links / external links

ROUTES/LINKS THAT MUST REMAIN
- `/diensten`
- `/contact`
- `/voorwaarden`
- `/privacy`
- `/cookies`
- external credit link to `https://geheeldigitaal.nl/`

## 4. Homepage

CURRENT PRODUCTION FILE  
`src/routes/index.tsx`

FUNCTIONAL LOGIC TO KEEP
- `useQuery(["services"], getServices)`
- `useQuery(["reviews"], getPublicReviews)`
- service-card booking deep links
- business config address/opening data

UI THAT MAY BE REPLACED
- hero
- image layout
- CTA styling
- services preview layout
- about section layout
- reviews section layout

DATA CONTRACT
- `Service[]`
- `Review[]`
- `businessConfig.activeLocation.streetAddress`
- `formatOpeningHours()`
- `formatActiveAddress()`

EVENT HANDLERS THAT MUST REMAIN
- CTA to `/boeken`
- CTA to `/winkel`
- service card CTA -> `/boeken?service=<id>`

ROUTES/LINKS THAT MUST REMAIN
- `/boeken`
- `/winkel`
- service search param contract

## 5. Dienstenpagina

CURRENT PRODUCTION FILE  
`src/routes/diensten.tsx`

FUNCTIONAL LOGIC TO KEEP
- `useQuery(["services"], getServices)`
- service CTA -> booking route with query param
- price/deposit formatting

UI THAT MAY BE REPLACED
- intro hero
- services grid
- service card presentation

DATA CONTRACT
- `Service`
  - `id`
  - `name`
  - `description`
  - `price_cents`
  - `duration_minutes`
  - `deposit_amount`

EVENT HANDLERS THAT MUST REMAIN
- `Link to="/boeken" search={{ service: service.id }}`

ROUTES/LINKS THAT MUST REMAIN
- `/boeken`

## 6. Booking flow

CURRENT PRODUCTION FILE  
`src/routes/boeken/index.tsx`

FUNCTIONAL LOGIC TO KEEP
- reducer state shape
- selected service lookup
- search param `service`
- `getServices`
- `getSlots`
- `createBookingHold`
- `createCheckout`
- booking steps and transitions
- success / expired redirects

UI THAT MAY BE REPLACED
- progress indicator
- step layout
- service cards
- calendar presentation
- time slot buttons
- summary card
- CTA styling

DATA CONTRACT
- internal state:
  - `step`
  - `service_id`
  - `date`
  - `slot`
  - `guest`
  - `turnstile`
  - `booking_id`
  - `expires_at`
  - `deposit_cents`
- `Service[]`
- `string[]` slots

EVENT HANDLERS THAT MUST REMAIN
- `onSelect` service -> set service + next
- `onDate`
- `onSlot`
- guest submit -> `createBookingHold`
- payment confirm -> `createCheckout`

ROUTES/LINKS THAT MUST REMAIN
- `/boeken`
- `/boeken/verlopen`
- `/boeken/succes`
- search param `service`

## 7. Guest form

CURRENT PRODUCTION FILE  
`src/components/GuestForm.tsx`

FUNCTIONAL LOGIC TO KEEP
- field validation
- phone normalization
- WhatsApp enablement rules
- terms requirement
- Turnstile token requirement
- exact submit payload shape

UI THAT MAY BE REPLACED
- form layout
- input styling
- checkbox styling
- helper text styling

DATA CONTRACT
- submit callback receives:
  - `guest.full_name`
  - `guest.email`
  - `guest.phone_e164?`
  - `guest.whatsapp_opt_in`
  - `guest.marketing_email_opt_in`
  - `guest.terms_accepted`
  - `turnstile_token`

EVENT HANDLERS THAT MUST REMAIN
- `onSubmit`
- `Turnstile onToken`

ROUTES/LINKS THAT MUST REMAIN
- `/voorwaarden`
- `/privacy`

## 8. Turnstile

CURRENT PRODUCTION FILE  
`src/components/Turnstile.tsx`

FUNCTIONAL LOGIC TO KEEP
- DEV/test bypass behavior
- Cloudflare Turnstile loading
- callback token propagation

UI THAT MAY BE REPLACED
- placeholder block presentation

DATA CONTRACT
- input: `onToken(t: string)`
- env: `TURNSTILE_SITE_KEY`

EVENT HANDLERS THAT MUST REMAIN
- successful token callback

ROUTES/LINKS THAT MUST REMAIN
- none

## 9. Cart context

CURRENT PRODUCTION FILE  
`src/lib/cart.tsx`

FUNCTIONAL LOGIC TO KEEP
- localStorage key `rw_cart_v1`
- `items`
- `count`
- `add`
- `remove`
- `setQty`
- `clear`
- drawer open/close state

UI THAT MAY BE REPLACED
- none here; this is functional state

DATA CONTRACT
- `CartItem = { product_id: string; quantity: number }`

EVENT HANDLERS THAT MUST REMAIN
- context actions exactly as consumed now

ROUTES/LINKS THAT MUST REMAIN
- none

## 10. Cart drawer

CURRENT PRODUCTION FILE  
`src/components/CartDrawer.tsx`

FUNCTIONAL LOGIC TO KEEP
- reads from `useCart()`
- `useQuery(["products"], getProducts, { enabled: drawerOpen })`
- product lookup by `product_id`
- total calculation
- checkout link

UI THAT MAY BE REPLACED
- overlay
- side panel
- line-item layout
- empty state presentation

DATA CONTRACT
- cart items + resolved `Product`

EVENT HANDLERS THAT MUST REMAIN
- `closeDrawer`
- `setQty`
- `remove`

ROUTES/LINKS THAT MUST REMAIN
- `/winkel/checkout`

## 11. Webshop overview

CURRENT PRODUCTION FILE  
`src/routes/winkel/index.tsx`

FUNCTIONAL LOGIC TO KEEP
- `getProducts`
- `useCart().add`
- `openDrawer`
- sold-out / low-stock logic

UI THAT MAY BE REPLACED
- hero
- product grid
- product card visuals
- image treatment

DATA CONTRACT
- `Product`
  - `id`
  - `name`
  - `description`
  - `price_cents`
  - `stock`
  - `image_paths`
  - `category`

EVENT HANDLERS THAT MUST REMAIN
- product detail link
- add to cart button

ROUTES/LINKS THAT MUST REMAIN
- `/winkel/$id`
- `/winkel/checkout`

## 12. Product detail

CURRENT PRODUCTION FILE  
`src/routes/winkel/$id.tsx`

FUNCTIONAL LOGIC TO KEEP
- route param `id`
- `getProducts`
- local quantity state
- add to cart with qty
- product not found -> `notFound()`
- product JSON-LD generation

UI THAT MAY BE REPLACED
- detail layout
- image panel
- quantity control visuals

DATA CONTRACT
- route param `id`
- resolved `Product`

EVENT HANDLERS THAT MUST REMAIN
- qty decrement/increment
- add to cart

ROUTES/LINKS THAT MUST REMAIN
- `/winkel`
- `/winkel/$id`

## 13. Webshop checkout

CURRENT PRODUCTION FILE  
`src/routes/winkel/checkout.tsx`

FUNCTIONAL LOGIC TO KEEP
- cart item resolution against products
- total computation
- `createOrder`
- `createOrderCheckout`
- `clear()`
- redirect to checkout URL or `/winkel/succes`

UI THAT MAY BE REPLACED
- two-column layout
- form placement
- order summary styling

DATA CONTRACT
- cart items
- resolved `Product[]`
- guest form payload
- `{ order_id }`
- `{ checkout_url?, status? }`

EVENT HANDLERS THAT MUST REMAIN
- guest form submit

ROUTES/LINKS THAT MUST REMAIN
- `/winkel/checkout`
- `/winkel/succes`

## 14. Account route

CURRENT PRODUCTION FILE  
`src/routes/account.tsx`

FUNCTIONAL LOGIC TO KEEP
- `useMockAuth()`
- magic link sign-in flow
- `getAccountData`
- `cancelBooking`
- `cancelOrder`
- `updateNotificationPrefs`
- `updateCustomerPhone`
- `deleteAccount`
- query invalidation

UI THAT MAY BE REPLACED
- sign-in block
- dashboard layout
- cards/lists/sections

DATA CONTRACT
- `AccountData`
- auth booleans and handlers from `useMockAuth`

EVENT HANDLERS THAT MUST REMAIN
- magic link submit
- sign-out
- cancel booking/order
- review CTA
- preference toggles
- delete account

ROUTES/LINKS THAT MUST REMAIN
- `/account`
- `/review/$bookingId?token=...`

## 15. Success / status pages

CURRENT PRODUCTION FILES
- `src/routes/boeken/succes.tsx`
- `src/routes/boeken/verlopen.tsx`
- `src/routes/winkel/succes.tsx`
- `src/routes/winkel/mislukt.tsx`
- `src/routes/mollie-connected.tsx`

FUNCTIONAL LOGIC TO KEEP
- correct route paths
- install prompt logic on booking success
- ICS download helper on booking success

UI THAT MAY BE REPLACED
- iconography
- copy layout
- CTA treatment

DATA CONTRACT
- route-only pages, no complex inbound props

EVENT HANDLERS THAT MUST REMAIN
- `downloadIcs()`
- install prompt action

ROUTES/LINKS THAT MUST REMAIN
- exact current success/fail URLs

## 16. API/data layer

CURRENT PRODUCTION FILE  
`src/lib/api/client.ts`

FUNCTIONAL LOGIC TO KEEP
- `edgeFunction()`
- `getServices()`
- `getSlots()`
- `createBookingHold()`
- `createCheckout()`
- `getProducts()`
- `createOrder()`
- `createOrderCheckout()`
- `getPublicReviews()`
- `getBookingSummary()`
- `submitReview()`
- `unsubscribe()`
- `getAccountData()`
- `cancelBooking()`
- `rescheduleBooking()`
- `updateNotificationPrefs()`
- `updateCustomerPhone()`
- `deleteAccount()`
- `cancelOrder()`
- `dutchError()`

UI THAT MAY BE REPLACED
- none; this is functional source-of-truth

DATA CONTRACT
- all current payload and response shapes must remain

EVENT HANDLERS THAT MUST REMAIN
- every existing submit/click flow depends on these

ROUTES/LINKS THAT MUST REMAIN
- all routes consuming these functions

## 17. Functional files that Lovable should not replace

- `src/lib/api/client.ts`
- `src/lib/api/types.ts`
- `src/lib/cart.tsx`
- `src/lib/auth.ts`
- `src/lib/supabase.ts`
- `src/lib/env.ts`
- `src/lib/format.ts`
- `src/config/business.ts`
- `src/components/Turnstile.tsx`
- reducer and handlers inside `src/routes/boeken/index.tsx`
- auth/account handlers inside `src/routes/account.tsx`
- cart/order handlers inside `src/routes/winkel/index.tsx`, `src/routes/winkel/$id.tsx`, `src/routes/winkel/checkout.tsx`

## 18. UI/presentation files that Lovable may redesign

- `src/routes/index.tsx`
- `src/routes/diensten.tsx`
- `src/routes/boeken/index.tsx` (JSX/layout only)
- `src/routes/winkel/index.tsx`
- `src/routes/winkel/$id.tsx`
- `src/routes/winkel/checkout.tsx`
- `src/routes/account.tsx` (visual shell only)
- `src/components/SiteHeader.tsx`
- `src/components/SiteFooter.tsx`
- `src/components/CartDrawer.tsx`
- `src/components/EmptyState.tsx`
- `src/components/Countdown.tsx`
- `src/components/StarRating.tsx`
- `src/styles.css`

## 19. Current mobile notes for Lovable

- homepage hero currently clips horizontally
- diensten heading is too dominant on mobile
- webshop should use 1 card per row on mobile
- footer credit should visually read `Website door Geheel Digitaal`
- header concept may stay, but presentation can be redesigned
