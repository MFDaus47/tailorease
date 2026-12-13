# Tailor-Ease "complete" pass: plan

Phase 1 of the content, coverage and finish pass. Written 5 Dec 2026. **No code has been written.** Cut or reorder anything below, then I build one approved slice at a time under CLAUDE.md's "After every slice" loop.

Goal: it should feel like walking into Reezal's shop. You see past work, hours and how to reach them, what things cost and how long they take, and no screen is empty or half-finished.

## How this audit was done (and what it did not check)

- **Code reading only.** The Playwright browser is locked by another session ("Browser is already in use for ...ms-playwright-mcp"), the same block the first redesign plan hit. I did not look at any page. "Old-style" below means: no `font-display`, no atelier components, hard-coded grey or indigo classes, no `dark:` variants. Each slice will take real screenshots (390px and 1280px, light and dark, both roles) once the browser is free.
- **Phase 2 needs the browser free.** Close the other Playwright session before the first slice, or tell me to run it isolated.
- Counts come from grep over `resources/js`. They are good for ranking pages, not for judging how a page looks.

## 0. Read this first

### What already exists (so I will not rebuild it)

| You asked for | State today | So the slice is |
|---|---|---|
| 404/403/419/500 pages | `ErrorPage` + `pages/error.tsx` exist, tested in `ErrorPagesTest`. The page is old-style: `text-indigo-600`, `hover:bg-indigo-700`, and its button goes to `/dashboard` even for a guest | Restyle only |
| Receipt PDF per order | Quotation/invoice per order (`/orders/{id}/invoice.pdf`) and a receipt per verified payment (`/payments/{id}/receipt.pdf`) exist, with links on the tracking page and payments card, tested in `DocumentsTest` | Rebrand only (indigo and slate, DejaVu Sans, and shop details print as "Set SHOP_SSM" until `.env` is filled) |
| Favicon | `public/favicon.svg` is the old charcoal square with a white T. No touch icon, manifest, description or share tags anywhere | Replace and add |
| Success toasts | `->with('success')` flashes **are** shown now: `HandleInertiaRequests` shares `successMessage`, `use-flash-toast.ts` toasts it, and `RedesignFixesTest` covers it. CLAUDE.md still says they are not shown. **That bullet is stale; I have not edited CLAUDE.md** | Sweep only (18 `with('success')` sites, 8 `Inertia::flash('toast')` sites) |
| Page titles | `app.tsx` already formats "X - Tailor-Ease". 14 pages call `<Head>`; 18 do not | Add `<Head>` |
| Size guide | Each product has per-size `chest` notes in inches (`Product::DEFAULT_SIZES`). They only show inside the order form | New page, cm |

### What does **not** exist, and why that matters

- **No price tiers.** `OrderPricing::quote()` is flat: base price plus a per-size surcharge. A "price tiers" table on a product page would show a rule the server does not have. See Decision 2.
- **No minimum order or lead time per product.** The only lead-time rule in code is `min_lead_days = 5` (a due date must be at least 5 days out). I cannot tell if that is Reezal's real lead time.
- **No fabric, swatches, gallery or lead-time fields on `Product`.** It has name, description, category, image, model, base price, deposit rate, availability, rating and sizes.
- **No usable photos.** `public/products-images/*` are third-party mockups carrying another shop's branding (SYSTEM_CONTEXT §18.9). The "Made by Reezal" gallery cannot be finished without Reezal's real photos, and I will not invent past work. See Decision 4.
- **No shop hours, WhatsApp number, map location or story anywhere.** `config/tailorease.php` `shop` has only name, SSM, address, phone, email, all from `.env`.
- **The seeded prices (RM 35.00 and RM 45.00) are developer placeholders.** Once product pages and the estimator show them, they look official. They are on the content list below.
- **`DemoSeeder` makes two accounts and no orders.** Every list screen is empty after `db:seed`.

### Decisions I need from you

Slices that depend on one say so. If you say nothing, I take the **recommended** option.

| # | Decision | Options | My pick |
|---|---|---|---|
| D1 | **Product page content** (fabric, colours, lead time, minimum, photos). Schema change, needs your approval | **A.** Optional display-only fields on `Product`, edited in Manage catalog. Nothing in ordering or pricing changes. Missing values render "to be confirmed". **B.** Keep it in `config/shop.php`; only a developer can edit it | **A.** Reezal can then fill it in himself, which is what makes it a real shop's site. Mongo needs no migration; I add `@property` lines, validation, tests and the SYSTEM_CONTEXT section |
| D2 | **Price tiers and enforced minimum order.** Business-logic change | **A.** No tiers. Show "from RM x" and the real size surcharges. Minimum and lead time are display text. **B.** Add tiers to `OrderPricing` plus enforcement and tests | **A** now. Do B only if Reezal confirms tiers exist, as its own approved slice (M) |
| D3 | **Public estimator.** A new guest route, `POST /estimate`, calls `OrderPricing::quote()` and returns the numbers. It creates nothing, is throttled, and is labelled an estimate that excludes delivery | Yes / no | **Yes.** Same function the order uses, so it cannot drift. Not guest ordering |
| D4 | **Where gallery entries come from.** **A.** Curated: Reezal supplies photos, entries live in `config/shop.php`. **B.** Also an opt-in "show on the wall" on completed orders (new field, consent flow) | | **A.** B touches customer privacy and the schema; revisit later |
| D5 | **Map.** **A.** Click-to-load OpenStreetMap iframe plus "Open in Google Maps / Waze" links (needs `frame-src https://www.openstreetmap.org` added to the CSP, and a privacy line, since loading it sends the visitor's IP to OSM). **B.** Links only, no embed | | **A**, click-to-load, so nothing loads on a phone until asked |
| D6 | **Public brand.** The app says "Tailor-Ease"; the shop is Reezal Apparels & Services. Which name appears in the footer, emails and PDFs, and is "Made by Reezal" the wall's title? | | I use "Tailor-Ease" for the product and "Reezal Apparels & Services" as the shop name in footer, emails and PDFs, until you say otherwise |

### New dependencies

**None required.** Fonts stay Fraunces and Instrument Sans. Map, FAQ accordion (native `<details>`), calendar grid and the estimator are all hand-built. One conditional:

- Gallery photos need smaller copies for phones. I will first check whether PHP GD is in the Docker image and use it (0 KB, no new package). If it is not, the fallback is `sharp` as a **dev-only** dependency: roughly 25–30 MB in `node_modules` (my estimate, not measured), 0 KB in the shipped bundle. I will ask before adding it.

---

## 1. Audit

### Public and guest

| Page | State | Gap |
|---|---|---|
| `/` landing | **New.** Dark hero with 3D garment, sticky "sewing" explainer, cuts, three promises, closing call to action | Footer has one link (privacy). Tiles show "RM x each" but link to `/order-form?product=`, which bounces a guest to login, so a guest cannot read more about a cut. No gallery, estimator, hours or contact anywhere |
| `/privacy` | **Old.** 98 lines, no display font, no shell, no footer | Restyle with the policy layout |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/two-factor-challenge`, `/confirm-password`, `/verify-email` | **New frame, plain form.** `auth-simple-layout` has the 3D panel and display type; the forms inside are untouched | Quiet polish only |
| 404/403/419/429/500/503 | **Old** (`pages/error.tsx`, indigo) | Restyle; guest-aware buttons |
| Terms, refunds, FAQ, visit, size guide, estimator, product pages, gallery | **Do not exist** | Apart from sign-in forms, a guest has two pages: `/` and `/privacy` |

### Customer

| Page | State | Gap |
|---|---|---|
| Dashboard, Catalog, My orders | **New** (atelier) | Empty states are plain sentences; catalog has no product detail to go to |
| Order tracking | **Half.** Top (`OrderStage`) is new; most of the rest of the 1,076-line page (chat, money card, files) has 14 grey/indigo references and no `dark:` | Finish the lower half |
| Order form | **Old and the biggest.** 2,193 lines, 48 grey/indigo references, no `dark:`, no `<Head>`. It is on the critical path of the whole app | Restyle plus dark. Highest risk (slice 13) |
| Checkout, Payment success, Payment failed | **Old.** No display font, no atelier parts, no `<Head>`. Payment result pages are 64 and 40 lines | Restyle |
| Notifications | **Partly new** (dashed dividers, one display heading); empty text "No notifications yet." | Polish and empty state |
| Settings: profile, security, appearance, 2FA, passkeys, delete account | **Old.** `profile.tsx` 209 lines, `security.tsx` 147, and the 2FA and passkey components have no brand styling at all | Quiet restyle |
| Designer (`/designer`) | **Old.** About 360 hard-coded grey/indigo classes across 13 files (Topbar, LeftSidebar, RightSidebar, Preflight, Showcase, canvas toolbar and others), zero `dark:` | Chrome only; canvas stays (slice 14) |
| Dead ends | A first-time customer who finishes an order sees "Order placed." and lands on My orders with no next step. `PaymentFailed` says "Nothing was recorded" and offers no way to reach the shop (there is no contact info to give) | Fixed by the Visit page and the footer |

### Tailor

| Page | State | Gap |
|---|---|---|
| Shell (`NewSidebar`, `NewHeader`) | On the brand tokens | Needs Customers and Calendar entries |
| Today (`TailorDashboard`), Incoming, All orders, Production board, Payments to verify, Reports, Users | **On tokens, plain.** Calm and consistent, but 0 titles and thin empty states. Almost nothing is "leftover indigo" (Users has a few stragglers) | Titles, empty states, skeletons for slow aggregates. **No redesign**, per "calm, dense, fast" |
| Manage catalog | On tokens, 10 stragglers. Still has a **star rating input**, a field no customer page shows any more | Add product content fields (D1); hide the rating input |
| Print lab | Tailor-only test page, lightly styled | Chrome pass with the designer |
| Missing | **No Customers page** (the Users page manages accounts, not orders or money). **No due-date calendar.** All orders cannot answer "who owes me" per person | Slices 16 and 17 |

### Delivery

| Item | State |
|---|---|
| Emails | One notification class (`OrderUpdate`) using Laravel's **default** mail template, no `resources/views/vendor/mail`. Sender defaults to `hello@example.com` |
| PDFs | Exist; indigo headings, DejaVu Sans; placeholders print "Set SHOP_..." |
| Demo data | 2 accounts, 0 orders, 0 payments, 0 messages |
| Loading | **No skeletons anywhere.** No deferred props. 3D already falls back to a poster. Inertia keeps the old page on screen during navigation, so full-page skeletons are not needed; only slow data and lazy chunks are |

---

## 2. Pages and sections

Everything uses the existing language: paper `#f3eee2`, navy `#1f3157`, brass, thread red, Fraunces and Instrument Sans, dashed stitching, ChalkMark, ButtonMark, BigFigure, Garment3D. No new colours or fonts. Existing parts I will reuse: `Garment3D` (poster fallback, idle load, low-end and reduced-motion rules), `SwatchCard`, `BigFigure`, `ThreadProgress`, and the sticky 38svh stage from the landing "how" section. `SizeChart` is the order's quantity table, not a measurements table; the size guide borrows its dashed-column look only.

**Where the boldness goes:** the product pages and the gallery get the big ideas (you asked to be surprised there). The Visit page gets one small, working idea. Everything else is quiet.

### Public

**Landing `/` (extend).**
`[hero 3D] [how: sticky garment sews] [cuts rail → product pages] [price tag estimator] [wall: 3 tags] [door sign + hours] [4 FAQs] [footer]`

**Product page `/cuts/{id}` (public). Bold moment #1.**
```
┌──────────────┬───────────────────────────┐
│  3D garment  │ Collared Polo   from RM 35 │
│  pinned;     │ [swatch book  ● ● ● ● ● ●] │
│  camera      │ Fabric · feel · care       │
│  glides to   │ Sizes in cm (→ size guide) │
│  collar,     │ Lead time · minimum        │
│  sleeve,     │ Price tag (live estimate)  │
│  hem as you  │ [Design this cut]          │
│  read        │ Made in this cut → wall    │
└──────────────┴───────────────────────────┘
```
- The garment stays pinned (on a phone, the existing short sticky stage) while the text scrolls. The camera moves to the part being described.
- The swatch book is a fanned stack of cloth swatches held by a button. Tapping one recolours the garment in place (colour already changes in place in `Garment3D`).
- **Real work involved:** today `angle` and `zoom` rebuild the whole scene in `Garment3D`, so a gliding camera needs them to animate in place. That is a contained change to `Garment3D.tsx` (430 lines) and the main reason this slice is L. **Fallback if it proves fragile:** crossfade three detail crops of the same render.
- Until Reezal lists real fabrics and colours, the swatch book shows the six preview cloths already used on the landing hero, labelled "Preview colours; the shop's cloth list is to be confirmed".
- Price, deposit and sizes come from the database. Fabric, lead time, minimum order and photos come from D1; unset values read "to be confirmed". The cut-tile photos use renders, never `/products-images/*`.
- Per-page share image uses that cut's poster.

**Size guide `/size-guide`.** `[how to measure: body drawing with 4 numbered lines] [cm table, one tab per cut] [fit tips] [order CTA]`. Numbered markers are right here because measuring is a real sequence. The drawing is one inline SVG, no image file. Chest ranges start from the existing inch notes converted to cm (1 in = 2.54 cm); garment length and sleeve columns read "to be confirmed" until Reezal measures a sample.

**Estimator `/estimate` (plus the same tag embedded on product pages and the landing).** `[cut chips] [size steppers] → [hang-tag: total · deposit now · balance later] "Estimate, excludes delivery" [Start this order]`. Bold touch: the total is a large Fraunces figure on a hang-tag that swings once when the number changes (not on every keystroke; off under reduced motion). Calls `POST /estimate` (D3). Errors come back as the same plain validation messages the order form uses.

**Visit and About `/visit`.** `[door sign: "Open now" or "Closed", flips live by Malaysia time] [hours, today highlighted] [address + click-to-load map + Maps/Waze links] [WhatsApp button] [pickup notes] [About Reezal: photo + story]`. The door sign is the small bold idea: a hanging sign that is the open/closed indicator. With no hours set it says "Hours to be confirmed" and no sign flips.

**FAQ `/faq`.** `[grouped native <details>: Ordering · Paying · Making · Collecting]`. Answers that follow from code are written from the code (deposit is 50% unless a product says otherwise; delivery fee is set when the shop accepts; customers can cancel before the deposit is verified; payments are bank transfer, DuitNow or cash and a tailor verifies them). The rest are TODO.

**Terms `/terms` and Refunds `/refunds`** (with `/privacy`, one shared policy layout). `[contents list left][plain headings][last updated]`. The refunds page states the rules the code enforces (cancel free until the deposit is verified; after that the shop decides refund or keeps the deposit, recorded on the order) and leaves the shop's wording and remake policy as TODO.

**Made by Reezal `/made`. Bold moment #2.**
```
 ═══════ brass rail ═══════════════════════════
   ┊        ┊         ┊       ┊
 ┌─○─┐    ┌─○─┐     ┌─○─┐   ┌─○─┐   ← hang-tags
 │📷 │    │📷 │     │📷 │   │📷 │     (photo front,
 └───┘    └───┘     └───┘   └───┘      job docket on tap)
 [All] [Polo] [Retro] [V-neck] ...
```
- A dark lamp panel with a brass rail. Each past job is a hang-tag: photo on the front; tap and it turns over to a job docket (who for, cut, pieces, year, one real line from Reezal). On desktop, vertical scroll slides the rail sideways; on a phone it is a two-column staggered hang with a gentle sway. Filter chips by cut. Reduced motion: still tags, no sway.
- Because there are no real photos yet, the page leads with a **"Colourways" rail**: the 3D cuts in each cloth, clearly labelled as renders of what is on offer, not past work. Real tags join the rail as Reezal's photos arrive, and the Colourways rail shrinks. With zero real photos, the page says plainly that photos are coming and links to the order flow. No invented jobs, clients or quotes.
- Alternative if there are only a few photos (under about 8): one job per screen with a very large numeral. Calmer, better with little material. I recommend the rail and will switch if you tell me how many photos Reezal has.
- Photos: resized copies, lazy-loaded, fixed aspect boxes (no layout shift), 390px first.

### Finish

**Error pages.** One component, per-status copy. `[chalk glyph][headline in Fraunces][one sentence][Reload or Go back][Home or Sign in]`. Guests get Home and Sign in, signed-in people get their dashboard, 419 offers Reload, 503 says it is being updated. Quiet, no motion, light and dark.

**Empty states.** One `EmptyState` (ChalkMark, a sentence about what belongs here, one action) used on about 12 pages in place of plain text. Copy follows "an empty screen is an invitation to act": "No orders yet. Pick a cut to start."

**Skeletons.** One calm `Skeleton` (the old `ui/skeleton.tsx` was deleted). Used only where data is slow or lazy: tailor Today stats, Reports, Customers totals, Calendar month change, and the lazy designer and chart chunks. Shimmer stops under reduced motion.

**Customer money and account pages.** Checkout, payment result pages, notifications, auth forms and settings/2FA/passkeys: same components, token colours, display headings, `<Head>`, dark mode. Failed payment gets a "Contact the shop" block from the shop config.

**Order form.** Restyle plus dark without changing behaviour. **Approach:** Tailwind 4 colours are CSS variables, so I will first try remapping the grey and indigo scales to the brand tokens inside the page's own scope (one CSS block), then hand-fix what the remap gets wrong, instead of editing 48 classes by hand. Same trick for the designer chrome. If the remap is not good enough, the fallback is hand edits and the slice stays L.

**Designer chrome and Print lab.** Same remap-first approach for the ~360 classes; the Konva canvas and 3D view are not touched.

### Delivery

**Emails.** Publish Laravel's mail views and write one theme: paper background, navy header with the button mark as a PNG (SVG is unreliable in mail), Georgia as the serif fallback, a "waiting on you / on the shop" chip, an order card (number, cut, pieces, due date, amount to pay), a plain-text twin, and a footer with address, hours and WhatsApp from the shop config. Checked in Mailpit. `OrderUpdate` gains optional order-summary arguments; when and to whom mail is sent does not change.

**PDFs.** Navy and brass instead of indigo, shop block from the config. Optional, small: have `ops:check` warn when `SHOP_*` or `PAYMENT_*` placeholders are still unset, so "Set SHOP_SSM" can never print on a real invoice.

**Rich DemoSeeder.** Local and testing only (the existing production guard stays). About 8 customers and about 24 orders covering every status, rejected, cancelled with a refund and with a forfeit, overdue, due this week, delivery and pickup; payments pending, verified and rejected; both sides of message threads; notifications; order designs with real preview images copied into the `local` disk so tracking pages do not show broken images. Orders move through `transitionTo()` so `status_history` is genuine. Idempotent and safe to re-run. Demo clients are obviously fake accounts (`@tailorease.test`) and never feed the public gallery.

### Tailor

**Customers `/customers` and `/customers/{user}`** (tailor only).
`[search][table: Name · Organisation · Orders · Active · Spent · Owed · Last order, sortable, default by Owed]` → detail: `[contact + WhatsApp link][lifetime figures][their orders][their payments]`.
- No schema change. Per customer, in sen: **Spent** = verified payments; **Owed** = the sum of `max(0, total − verified paid)` over orders that are not rejected or cancelled (the same figure `OrderFormatter` already shows as `owed`). Tests that aggregate must pass the connection's session. Both routes go into `AccessMatrixTest`.
- I will confirm the definitions of Spent and Owed with you before building; a cancelled order whose deposit was forfeited is the case that needs a decision.

**Workload calendar `/calendar`** (tailor only). `[month grid, ‹ month ›][each day: number of orders and pieces due][overdue in thread red, today ringed]` → tap a day for a side list (order, customer, status, pieces, what is owed); on a phone the grid collapses to a week list. Built from `due_date` on active orders. Hand-built grid, no library, no capacity figures (those need Reezal's number).

---

## 3. Slice order

**Sizes.** S = up to about 8 files, low risk. M = about 8–20 files, or a page plus backend and tests. L = 20+ files or one risky file over 1,000 lines.
Every slice ends with the CLAUDE.md loop: Pest and `types:check`, tests for new routes and permissions, Playwright at 390px and 1280px in light and dark for both roles, screenshots to `docs/redesign/complete/<slice>/`, console and Laravel log check, SYSTEM_CONTEXT update, a report, then I stop for your OK. No commits or pushes.

| # | Slice | Size | Needs | Why here |
|---|---|---|---|---|
| 1 | **Shop content config and public shell.** `config/shop.php` as the single editable source (the existing `SHOP_*` env keys keep working), shared to pages and PDFs; shared `SiteFooter` and public header with Terms, Refunds, Privacy, Visit, FAQ links | M | D6 | Everything public and every email/PDF reads it |
| 2 | **Titles, favicon, share image.** `<Head>` on the 18 pages, new favicon and touch icon, manifest, theme colour, description, Open Graph and Twitter tags, one default share image | S | | Cheap, visible in every tab and link preview |
| 3 | **Rich DemoSeeder** | M | | Every later slice is photographed with real-looking data |
| 4 | **Quote estimator** (`POST /estimate`, price-tag component, `/estimate`) | M | D3 | Reused by product pages and landing |
| 5 | **Product content fields + Manage catalog form**; hide the rating input | M | **D1** | Product pages read these |
| 6 | **Product pages `/cuts/{id}`**, with `Garment3D` angle/zoom animating in place | **L** | D1, D2 | Bold moment #1. **Pause point** |
| 7 | **Size guide** | M | content | Linked from product pages |
| 8 | **Visit and About, FAQ, Terms, Refunds** (and privacy into the policy layout, map per D5) | M | D5, content | The "contact" half of "complete" |
| 9 | **Made by Reezal** gallery with the Colourways rail | **L** | D4, **photos** | Bold moment #2. **Pause point** |
| 10 | **Landing finish.** Teasers for the wall, estimator, door sign and FAQ; footer; guest-safe cut links | M | 4–9 | Ties the public site together |
| 11 | **Errors, empty states, skeletons, toast sweep** | M | | |
| 12 | **Checkout, payment results, notifications, auth forms, settings/2FA/passkeys** | M | | |
| 13 | **Order form** restyle and dark | **L** | | Highest risk: 2,193 lines on the critical path. **Pause point** |
| 14 | **Designer chrome and Print lab** | **L** | | |
| 15 | **Emails and PDFs**, optional `ops:check` placeholder warning | M | 1 | |
| 16 | **Customers page** | M | Spent/Owed definition | |
| 17 | **Workload calendar** | M | | |

Totals: 1 S, 12 M, 4 L.

**Dependencies:** 1 before 4–10 and 15. 3 before everything that is photographed. 4 before 6 and 10. 5 before 6. 6 and 7 before 10. 11 is better after 4–9 so the new pages get the shared empty state and skeleton, but nothing blocks it.

**Pause points I suggest:** after 3 (look at the data), after 6, after 9, after 13.

**If you need to cut (my order):**
1. Slice 17 (calendar). Useful, not core to "feels complete" for a customer.
2. Hand-fixing the designer chrome after the remap (14). Keep the remap.
3. Slice 4's standalone `/estimate` page. Keep the tag on the product pages and landing.

**Things I would cut or have already cut from your list:** a new error-page slice and a new receipt-PDF slice (they exist, so they are folded into 11 and 15); a map library; guest ordering; per-product price tiers (D2); customer reviews or star ratings (the field is hidden); WhatsApp API integration (a `wa.me` link only); a capacity meter on the calendar; opt-in gallery from orders (D4-B); carrying a chosen swatch colour into the designer.

---

## 4. TODO(reezal): content I need to collect

Everything below renders as "to be confirmed" until supplied. Each lives in `config/shop.php` (or, for per-cut items, in Manage catalog once D1 is approved) and is marked `TODO(reezal)`.

**Shop and contact**
- Trading name to show publicly, and SSM number (D6)
- Full address, a map location (coordinates or a Google Maps link), and one or two landmark directions for finding the shop in or near UTHM Batu Pahat
- Phone, WhatsApp number, and a pre-filled opening message
- Public email and the sender name and address for system emails (`MAIL_FROM_*`)
- Opening hours for each day, closed days, and holiday or exam-break closures
- Pickup details: where to go, who to ask for, how long a finished order is kept
- Instagram, Facebook or TikTok links, if any
- Logo file, if one exists beyond the button mark

**Prices and production**
- Confirmation of each cut's real price (the seeded RM 35.00 and RM 45.00 are placeholders), size surcharges, and the deposit rate
- Whether price breaks exist (D2), and the real minimum order per cut
- Real lead time per cut, and whether `min_lead_days = 5` is it
- Delivery: whether offered, where, and how the fee is set
- Bank name, account name and number, and DuitNow ID (these go in `.env` as `PAYMENT_*`)

**Per cut** (Manage catalog fields if D1 is approved)
- Fabric name and weight, how it feels, care instructions
- The cloths and colours actually offered (names and a photo or colour value)
- Collar, sleeve and fit options; print areas and the largest print size; print method
- Real photos: flat lay, on a body, and a close-up

**Size guide**
- Garment measurements per size in cm: chest width, body length, sleeve length, shoulder
- Fit notes (relaxed or slim) and how Reezal measures a customer
- Muslimah sizing, if it differs

**Made by Reezal**
- 12–20 real photos of past jobs, taken on a plain background if possible
- For each: client or club name, **permission to show it**, cut, piece count, year, and optionally one real sentence
- No testimonials unless real and approved

**About**
- A few sentences of Reezal's story, a photo of Reezal or the shop, what he is known for, who he usually sews for

**FAQ and policies**
- Turnaround, rush orders, reorders of an old design, accepted logo file types, and bulk questions
- What happens if something is printed wrong (remake or refund) and how a customer reports it
- Terms wording: ownership of customer artwork, colour differences between screen and fabric, deadlines
- Refund wording beyond the rule the code enforces
- How long payment verification usually takes

**Emails and documents**
- Footer text for invoices (bank details, thanks line) and the sign-off for emails

**Calendar (only if you want a capacity meter later)**
- Pieces per day the shop can make

---

## 5. Risks and things you should know

- **83 uncommitted changes** sit in the working tree (55 modified, 14 deleted, 14 untracked: the whole customer revamp, `CLAUDE.md`, `docs/`, the atelier components, two new test files). Every slice here stacks on them. I will not commit unless you ask, but a commit before slice 1 would make each slice reviewable on its own.
- **Order form (13) is the real risk.** Mitigation: restyle through the colour remap first, no behaviour changes, run `OrderSystemTest`, `OrderPricingTest` and the Vitest suite after.
- **Public pages meet a CSP that is report-only.** The map (D5) needs `frame-src` added. Nothing else adds an origin. Any new inline script gets the per-request nonce.
- **Performance at 390px.** Product page 3D reuses `Garment3D`'s idle load, poster fallback and low-end checks. The map and gallery photos load on demand. Heavier effects (the swinging tag, the gallery sway) are off under `prefers-reduced-motion`.
- **Photos of real people and clubs** need written permission; the privacy notice gets a line for the gallery and the map, and I will tell you whether `Privacy::VERSION` needs a bump.
- **`ProductSeeder` includes "Tailored Blazer"** (unavailable, no 3D model, reusing the Collared Retro photo). It stays hidden from product pages because it is not available.
- **CLAUDE.md is stale in one place** (success flashes, above). Say so and I will correct it.
