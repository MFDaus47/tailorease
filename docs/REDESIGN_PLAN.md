# Tailor-Ease UI/UX redesign: Phase 1 findings and Phase 2 plan

## Context
Tailor-Ease (Reezal Apparels & Services, UTHM Batu Pahat) works end to end but looks and feels like a stock shadcn admin. It cannot be used on a phone, it shows some wrong or fake numbers, and it does not answer the question each user has right now. The goal is a redesign around three jobs:
1. A customer places a full order in under 5 minutes, on a phone.
2. A customer sees, at a glance, where an order is, who it's waiting on, and what they owe.
3. The tailor clears today's work from one screen.

It is also a PSM demo, so it must look deliberate and grounded in a working tailor shop.

Plan mode blocked file writes and the shared Playwright browser was locked by another session. Two Phase 1 deliverables therefore happen as **step 0 after approval**:
- the before-screenshots;
- `docs/REDESIGN_PLAN.md`, which is this document expanded.

---

## What I found that changes your brief

- **CLAUDE.md and GAP_LIST_v3.md are not in the repo.** They are in `C:\Users\USER\tailorease-handoff\`, with an identical gap list in Downloads.
- **The gap list is stale.** It was audited at `3798b01`. The 49 commits since then followed its "Suggested fix order" steps 1–35, but no item was ticked.
- **Already fixed in code.** I verified each of these in the code:
  - P0-10: the ×1000 edit bug. Fixed by `normalizeSizes`/`sumSizes` and the normalize migration. The client has no string-sum path left.
  - The fake card form: there are no `cc-*` inputs. Checkout is bank transfer, DuitNow or cash with a reference.
  - "campaign": only a back-compat `?campaign=` read remains, at `DesignerPage.tsx:74-77`.
  - The "Laravel" titles and the starter welcome page: replaced in step 32.
  - `DashboardLayout.tsx` and mockdata: deleted in step 16.
  - Print Lab: now tailor-only.
- **Role leak, narrower than stated.** The server refuses a tailor's order with 403 (`OrderPolicy`). The UI still shows tailors "Order Now" on `/catalog` and "New Order" on `/my-orders`.

### New bugs that affect UX (not in the gap list; each gets its own fix step)
| ID | Bug | Evidence |
|---|---|---|
| UX-1 | "Remaining balance" never goes down after payments are verified. It is always total − deposit. Wrong on OrderTracking and AllOrders. | `OrderFormatter.php:152`, `OrderPricing.php:83` |
| UX-2 | 17 `->with('success', …)` flashes are never shown. Placing an order gives no confirmation. | `use-flash-toast.ts:10` reads only `flash.toast` |
| UX-3 | `designer.css:43-57` defines global `.hidden`/`.sr-only` outside a CSS layer. After `/designer` loads, every `hidden sm:block` stays hidden. | `designer.css:43-57` |
| UX-4 | AllOrders can move pending → accepted through `updateStatus`, which skips the delivery-fee step. | `AllOrders.tsx:51`, `OrderStatus::FLOW` |
| UX-5 | The tailor dashboard has "Welcome back, Juan" hard-coded. Its "Revenue" counts pending orders, and "Last 6 months" skips empty months. | `TailorDashboard.tsx:260`, `TailorOrderController:160-181` |
| UX-6 | "Overdue" is shown on completed and cancelled orders. There are four urgency helpers with different UTC/local parsing, and AllOrders shows "Invalid Date" when an order has no due date. | `MyOrders:112`, `AllOrders:171,427`, `IncomingOrders:53` |
| UX-7 | The order-form phone banner links out with a full page reload and loses the whole form. The submit hint says "All products need at least one size" for unrelated blockers. | `OrderForm.tsx:1706, 2304` |
| UX-8 | Upload copy says "up to 300MB". The server allows 15MB for pictures and 50MB for vectors. The picker also accepts HEIC, which the server rejects. | `OrderForm.tsx:875,1920`; `StoreOrderRequest.php:71,76` |
| UX-9 | Fake or dead UI: the header search box does nothing; the bell rows and sidebar footer look clickable but aren't; catalog star ratings are seeded, not real. | `NewHeader.tsx:47,107`; `NewSidebar.tsx:229`; `ApparelCatalog.tsx:105` |

---

## System map (summary; the full table goes in docs/REDESIGN_PLAN.md)

**Routes and layouts**
- 62 app routes, plus Fortify's routes, which are listed under vendor.
- Layouts: `MainLayout` (`NewSidebar` + `NewHeader`), `AuthLayout` → `auth-simple`, and `SettingsLayout`.
- `/privacy` and `/designer` wrongly get the full app shell (`app.tsx:13-24`).

**Data flow per job**
- **Job 1.** `/catalog` (`ProductController@catalog` → `Product::available()` → `products`) → `/order-form?product=` (`OrderController@create`) → `POST /orders` (`StoreOrderRequest` → `OrderPricing::quote` → `Order::create` → `orders`; designs via `designs`) → redirect to `/my-orders`.
- **Job 2.** `/my-orders` (`OrderController@myOrders` + `OrderFilters` → `orders`, 25 per page) → `/order-tracking/{id}` (`OrderController@show` → `OrderFormatter::forCustomer`, `messages`, `payments`, `viewer`) → `/orders/{id}/checkout` → `POST payments` → `payments`.
- **Job 3.** `/tailor/dashboard` (`TailorOrderController@dashboard`: 5 recent orders plus aggregate stats) plus four separate pages:
  - `/incoming` (pending orders);
  - `/payments` (pending payments);
  - `/kanban` (accepted to ready);
  - `/all-orders` (search, status, CSV).

  No page computes overdue, due this week, or balance owed. The OrderTracking page has no advance-status button.

**Dead code**
- `components/ui/`: avatar, badge, breadcrumb, collapsible, dropdown-menu, icon, navigation-menu, placeholder-pattern, select, sidebar, sheet, skeleton, toggle, toggle-group.
- `layouts/auth/auth-split-layout.tsx` and `auth-card-layout.tsx`.
- `hooks/use-mobile.tsx`.
- Starter types (`AppLayoutProps`, `AppVariant`, `BreadcrumbItem`).
- The `sidebarOpen` prop and `sidebar_state` cookie.
- npm packages `@react-spring/three` and seven Radix packages.

**Duplicated code**
- Order-status maps and badges: 7 status maps, 4 `StatusBadge`s, 6 `type OrderStatus`, 3 next-step maps.
- Helpers: 4 urgency helpers, 2 `KpiCard`/`Card` pairs, 2 `PIE_COLORS`, 2 `AvatarBadge`.
- Dates: a mix of ISO strings, `toLocaleDateString` and `formatMyt`; `formatMytDate` exists but is unused.

---

## Audit headlines (the full ordered friction list goes in docs/REDESIGN_PLAN.md)

**Both roles**
- **No mobile layout.** There is a fixed 240px sidebar, a 288px search box, no drawer, and `overflow-x-hidden` clips content.
- **No page titles.** 18 pages have no `<Head>`, so every tab reads "Tailor-Ease".
- **Weak loading and empty states.** There are no skeletons. Several empty states are missing or wrong: My Orders tells a first-time user to "adjust your filter", and an empty catalog search is blank.
- **Accessibility gaps:**
  - no skip link;
  - no `focus-visible` anywhere in the shell;
  - about 30 `focus:outline-none` with no ring;
  - icon buttons without names;
  - inputs labelled only by placeholder;
  - clickable `<tr>`/`<div>`;
  - custom modals without `role="dialog"`, Escape or a focus trap;
  - tap targets of 26–34px.
- **Visual.** The tokens are grey shadcn while the real brand colour is hard-coded indigo; `bg-primary` (near-black) is paired with `hover:bg-indigo-700`. Dark mode is half-built: 165 hard-coded light colours, and almost no `dark:` outside the starter files.

**Customer**
- On a phone, total and deposit appear only at the bottom, after a 500px 3D viewer that captures the swipe. The figures are labelled "Estimated" even though the maths matches the server's exactly.
- Status is shown as a state ("Accepted"), not "Waiting on you: pay RM 175.00 deposit".
- Notifications don't open the order.
- OrderTracking shows raw ISO due dates, and its money card is below the chat on a phone.

**Tailor**
- Today's work is spread over five pages.
- Accepting a delivery order takes 2 screens. Finding who owes a balance takes N+3 clicks.
- Kanban cards drop the due date and payment state, even though the server sends them.
- The dashboard is a grid of stat tiles plus charts that repeat Reports.

---

## Decisions taken (5 Dec 2026)
- **Direction: A, Job Ticket.** Picking it approves its two new font families, Archivo Narrow and IBM Plex Mono. They load through the existing `bunny()` loader in `vite.config.ts`; no npm package.
- **Dark mode: keep it and finish it.**
  - Every slice ships light and dark tokens, and a dark-mode screenshot.
  - The 165 hard-coded light colour classes go to tokens as each page is touched.
  - The header toggle gets a third "System" state.
- **Accept rule: also enforced on the server.** `updateStatus` refuses `pending`, so Accept and Reject are the only way out of pending. This is its own step with a Pest test, and the status flow is unchanged.
- **Gap list: leave it alone.** Only items the redesign actually fixes are ticked. UX-1…UX-9 are recorded in `docs/REDESIGN_PLAN.md`, not added to the gap list.

### Job Ticket dark palette ("carbon copy")
| Role | Colour | Contrast |
|---|---|---|
| Background | `#171614` | — |
| Card | `#211F1C` | — |
| Ink | `#ECE7DC` | 14.7:1 |
| Muted | `#A9A292` | 7.1:1 (6.5:1 on card) |
| Docket red | `#E0675A` | 5.4:1; ink text on a red button 5.4:1 |

"Waiting on" chips in dark mode:

| Waiting on | Text on chip | Contrast |
|---|---|---|
| You | `#F2C46B` on `#3A2E14` | 8.2:1 |
| Shop | `#9CC3E8` on `#18293A` | 8.0:1 |
| Done | `#9ED3A4` on `#1B2E1E` | 8.5:1 |

Input borders:
- Light mode: `#8C8576` on paper, 3.3:1.
- Dark mode: `#7A7467` on card. `#6E685C` measured exactly 3.0:1, so use the lighter one.

## Design directions considered (`docs/REDESIGN_PLAN.md` keeps all three with the pick)

### A. Job Ticket (chosen)
- **Theme:** the shop's paper job docket on the order spike. Every order is a ticket: a big monospace order number, perforated rules, stamped "waiting on" status, and handwritten-feeling due dates in the margin.
- **Mood reference:**
  - 1960s–70s printed works dockets and Bauhaus factory forms;
  - today: MUJI's label system and Teenage Engineering's field guides (tight grids, one signal colour, no ornament).
- **Type:** Archivo Narrow (headings, numbers, labels) + Instrument Sans (body, already loaded) + IBM Plex Mono (order numbers, RM figures). Needs 2 new font families through the existing `bunny()` loader; no npm package.
- **Palette** (text contrast on paper):

  | Role | Colour | Contrast |
  |---|---|---|
  | Paper (background) | `#F5F2EA` | — |
  | Ink | `#1C1B18` | 15.4:1 |
  | Muted ink | `#5E5A50` | 6.1:1 |
  | Docket red (overdue, primary action) | `#A8261B` | 6.3:1; white on red 7.1:1 |

  "Waiting on" chips:

  | Waiting on | Text on chip | Contrast |
  |---|---|---|
  | You | `#7A4E00` on `#FBEFD2` | 6.3:1 |
  | Shop | `#1D4A73` on `#E3ECF5` | 7.7:1 |
  | Done | `#2D5F35` on `#E4EFE3` | 6.3:1 |

  Rules (`#CFC8B8`) are decorative only; input borders use muted ink (6.1:1).
- **Gives up:** warmth and imagery. It is austere, and students may find it severe. Heavy reliance on a single red means red must be reserved strictly for "late" and the main action.

### B. Cutting Table
- **Theme:** kraft pattern paper, a measuring tape and tailor's chalk.
  - The order form sits on a faint dot grid like pattern paper.
  - The status timeline is a tape measure with ticks per stage.
  - Status colours are chalk colours.
- **Mood reference:** Hiut Denim's and Kapital's sites (crafted, warm, editorial), plus Field Notes packaging.
- **Type:** Source Serif 4 (headings) + Instrument Sans (body, already loaded); figures in tabular Instrument Sans. Needs 1 new family through `bunny()`.
- **Palette:**

  | Role | Colour | Contrast |
  |---|---|---|
  | Kraft (background) | `#F2ECE1` | — |
  | Ink | `#2A2017` | 13.6:1 |
  | Muted | `#6A5B4C` | 5.6:1 |
  | Tape yellow (fill only) | `#F2C230` | ink on tape 9.5:1 |
  | Selvedge red (late) | `#9C3423` | 7.1:1; white on it 7.2:1 |
  | Chalk blue (primary action) | `#2C5885` | 7.3:1; white on it 7.4:1 |
- **Gives up:** density. Serif headings and the textures cost space on the tailor's busy screens. The texture risks looking like a theme rather than a tool, and needs restraint.

### C. Indigo & Thread
- **Theme:** aizome indigo denim and coloured thread spools. Clean and close to what exists, but every status colour is a thread colour.
  - Tailor: the order board becomes a row of thread-coloured lanes.
  - Customer: the order summary reads like a till receipt.
- **Mood reference:** Japanese indigo workwear (Blue Blue Japan) plus Linear's issue board density.
- **Type:** Instrument Sans only (already loaded), with tabular figures. **No new fonts.**
- **Palette:**

  | Role | Colour | Contrast |
  |---|---|---|
  | Background | `#F6F7F9` | — |
  | Ink | `#111827` | 16.5:1 |
  | Muted | `#4B5563` | 7.1:1 |
  | Indigo (primary) | `#1F3A8A` | 10.3:1; white on it 10.3:1 |
  | Madder (late) | `#B42318` | 6.6:1 |
  | Ochre (waiting on you) | `#8A5A0B` on `#FEF3D7` | 5.4:1 |
  | Olive (done) | `#3F6212` on `#ECF3DF` | 6.2:1 |
- **Gives up:** distinctiveness. It is the closest to a SaaS look and the least memorable in a demo, but the cheapest and safest to build.

### The 3 job screens (same structure in every direction; only the skin changes)
1. **Order (phone first).** One scrolling page:
   - products, each with a size grid of 44px steppers;
   - due date: native `<input type="date">` with the shop's min and max (replaces the custom CalendarPicker);
   - artwork: upload or "Design in studio";
   - pickup or delivery;
   - notes.

   A **sticky bottom bar** always shows "48 pcs · Total RM 1,680.00 · Deposit RM 840.00 · [Review & submit]". The 3D preview collapses behind a "Preview on shirt" toggle on phone. On desktop the summary is the right column.
2. **My order.** A ticket header answers in one line, "Waiting on you: pay the RM 840.00 deposit", with the button beside it. Beneath it:
   - a money strip: Total · Paid · Owed now · Due 12 Dec 2026;
   - the timeline (who did what, MYT);
   - the chat.

   On a phone the money strip comes before the chat. My Orders becomes cards on phone and a table on desktop, with "Waiting on" and "You owe" columns.
3. **Tailor Today** (`/tailor/dashboard`). One screen, sections in this order, each hidden when empty:
   1. Needs your decision: Accept/Reject inline, delivery-fee field inline.
   2. Payments to verify.
   3. Overdue.
   4. Due this week.
   5. Ready, balance owed.
   6. In production by stage: counts linking to the board.

   No stat-tile grid and no charts; those live in Reports. Kanban cards gain the due date and amount owed. OrderTracking gains "Move to next step".

### Reports under /dataviz (all directions)
- No KPI tile grid. One sentence leads: "1 Jun – 30 Nov 2026: RM 12,400.00 ordered, RM 9,050.00 collected, RM 3,350.00 still owed."
- Three charts, one question each:
  1. **"Is cash keeping up with orders?"** Monthly paired bars: order value in the primary colour, collected in a lighter tint of the same hue. Month labels include the year; the axis uses `formatRM`.
  2. **"Where are this period's orders now?"** Horizontal bars in a single hue for the active stages. Finished, rejected and cancelled are grey and listed after.
  3. **"Which products bring in the most?"** Sorted single-hue bars with direct value labels. No rainbow `PIE_COLORS`.
- No 3D, no gradients, no donut. Gridlines are faint, and every chart has a text alternative (the monthly table stays).

---

## Phase 2 slices (one at a time; stop for your OK after each)

**Step 0 (Phase 1 completion, no product code)**
- Take the before-screenshots with Playwright: customer and tailor, desktop and 390px, for
  - catalog, order form, My Orders, order tracking, checkout;
  - tailor dashboard, Incoming, All Orders, Kanban, Payments, Reports, Manage Catalog.

  They are saved in `docs/redesign/before/`. This needs the other session's browser closed.
- Write `docs/REDESIGN_PLAN.md`.
- Write `docs/REDESIGN_PLAN.md` with all three directions, the pick, the dark palette, the full route and page map, the per-job data flow, the ordered friction lists, and UX-1…UX-9.
- The gap list is not touched in step 0.
- Then stop and report: screenshots plus the doc.

**Bug-fix steps (each its own step, reported separately)**
- **F1 (UX-1).** `OrderFormatter` adds `paid` (verified payments) and `owed = max(0, total − paid)`. Pages show those, and `remaining_balance_sen` is left alone. Files: `app/Support/OrderFormatter.php`, the callers in `OrderController`/`TailorOrderController` (sum payments in one query), and a Pest test.
- **F2 (UX-2).** Make `use-flash-toast` show the session `success` flash. Files: `HandleInertiaRequests.php` and `hooks/use-flash-toast.ts`, plus a test.
- **F3 (UX-3).** Scope `designer.css` `.hidden`/`.sr-only` under the designer root.
- **F4 (UX-4).** Approved.
  - AllOrders stops offering pending → accepted.
  - `TailorOrderController::updateStatus` refuses an order in `pending` with an error toast: "Use Accept or Reject for a new order."
  - Pest test: a POST to `/all-orders/{order}/status` on a pending order leaves the order pending.

**Slices**
1. **Tokens and shell.**
   - `app.css` `@theme`: the Job Ticket light palette and the `.dark` carbon palette, fonts, radius, a global `focus-visible` ring.
- `NewHeader.tsx`: the appearance toggle gets Light, Dark and System, uses the existing `hooks/use-appearance.tsx`, and shows the active state.
- The sidebar's hard-coded `#1E1B4B` and the layout's `bg-gray-50` move to tokens.
   - `vite.config.ts`: fonts.
   - `main-layout.tsx`: skip link, mobile drawer using the existing `ui/sheet`.
   - `NewSidebar.tsx`: Inertia `<Link>`s with href, `aria-current`, and badges fed by a new shared `counts` prop (pending orders, payments to verify) in `HandleInertiaRequests.php`. Print Lab is listed under Tools for tailors.
   - `NewHeader.tsx`: drop the fake search; use `ui/dropdown-menu`; bell rows open the order.
   - `app.tsx`: no shell for `/privacy` or `/designer`.
   - `<Head title>` on all 18 pages.
2. **Shared order pieces.**
   - New `lib/order-status.ts`: label, `waitingOn(status, role)`, `nextStep` copy and tone.
   - One `StatusPill`.
   - One status-aware MYT urgency helper.
   - `formatMytDate` ("12 Dec 2026") everywhere.

   These replace the 7 maps, 4 badges and 4 urgency helpers (fixes UX-6).
3. **Customer: catalog and home.**
   - `ApparelCatalog.tsx`: compact rows on a phone, "From RM …", no stars, empty state, no Order button for tailors.
   - `CustomerDashboard.tsx`: replace the stat tiles with "Your orders: what's next and what you owe"; first-time empty state with "Start your first order".
   - `MyOrders.tsx`: "New Order" is hidden for tailors.
4. **Customer: order form** (`OrderForm.tsx`, extract parts into `components/order-form/`). Sticky summary bar, sizes first, 44px targets, native date input, "Total/Deposit" wording, and the summary below.
   - Delivery: "+ delivery fee set by the shop when accepted".
   - Phone banner saves the draft first (`lib/order-draft.ts`) (UX-7).
   - Upload limits and `accept` match the server (UX-8).
   - Confirm before leaving with unsaved changes.
5. **Customer: tracking and paying.**
   - `OrderTracking.tsx`: ticket header with waiting-on and the next action, money strip; poll `order`/`payments` along with `messages`.
   - `MyOrders.tsx`: cards and table.
   - `Checkout.tsx`: copy-account-number button; reference marked required; honest copy.
   - `PaymentSuccess`/`PaymentFailed`: honest copy.
   - `Notifications.tsx`: links to the order.
6. **Tailor Today.**
   - `TailorOrderController@dashboard` returns the six lists. These are bounded queries on existing indexes (`status`, `due_date`, payments `{status, created_at}`); "owed" reuses the `$lookup` in `Reports::orderGroups`.
   - `TailorDashboard.tsx` is rewritten. Charts and "Juan" are removed (UX-5).
   - `KanbanBoard.tsx`: cards show the due date and amount owed.
   - `OrderTracking.tsx`: tailor "Move to next step".
7. **Tailor lists.**
   - `AllOrders.tsx`: a status-aware "Active" filter (`OrderFilters` accepts `status=active`); no "Invalid Date"; the detail panel uses the shared action.
   - `IncomingOrders.tsx` and `PaymentsToVerify.tsx`: restyled. They stay as deep links.
8. **Reports** (`Reports.tsx`), per the section above. Props and `Reports.php` are unchanged.
9. **The rest.**
   - Pages: ManageCatalog (`ui/dialog` instead of the custom modal), Users, settings, auth, welcome, privacy, error.
   - Fixes: input labels and icon-button names.
10. **Designer chrome only.**
    - Emoji → lucide icons.
    - `designer.css` palette aligned to the tokens.
    - The double-branded title fixed.

    No change to canvas or 3D behaviour.
11. **Delete dead code.** The unused `ui/*` files, the two auth layouts, `use-mobile` if nothing uses it, the starter types, `sidebarOpen`/`sidebar_state`, and the unused npm packages (a removal, listed for your OK).

## Stays the same
- Routes and Inertia page names.
- The MongoDB model and stored fields: `remaining_balance_sen` is kept; F1 only changes what is displayed.
- Fortify, 2FA and passkeys.
- The two roles and the status flow.
- The stack: Recharts, Konva, R3F, lucide.
- The GLBs and templates: never `collared_retro2.*` or `_backup/`.
- The payment flow: recorded and verified, no gateway.

## Gap list
- **Fixed along the way:**
  - P2-9 (mobile + accessibility);
  - P2-10 (shared components);
  - P2-16 (remove the never-computed rating from the UI; the field stays);
  - P2-6, partly (due date and overdue on the Kanban; no drag-and-drop);
  - P1-22: drop the last `?campaign=` fallback, if you want.
- **Must not touch:** P1-34 (gateway), P1-28 (real catalog content: needs the shop), P2-1 (Reverb), P2-3, P2-4, P2-5, P2-8, P2-12, P2-13, P2-14, P1-23 items 2, 3 and 5.

## Risks
- `OrderForm.tsx` (2352 lines) and the designer hand-off. The draft restore and design attach must keep working, so the e2e flow is tested with the studio on every slice that touches it.
- The CSP allows `fonts.bunny.net`. I still need to confirm whether `bunny()` self-hosts at build time; if not, the fonts load from the CDN.
- Pest tests assert Inertia component names and props. Names are kept, and new props are only added.
- Recharts doesn't read CSS variables in every prop. Chart colours, the tooltip background and the gridlines take `var(--…)` values and are checked in both themes.
- Dark mode roughly adds a third more checking per slice. The designer keeps its own dark theme and is out of this.
- Playwright: the shared MCP browser was locked. If it stays locked, I need the other session closed.

## Verification (after every slice)
1. `docker compose exec -T app php artisan test` and `npm run types:check` (plus `npm run lint:check`), all green.
2. Playwright e2e for the three jobs:
   - customer at 390px and desktop: catalog → order with sizes and an upload → submit → confirmation → tracking → checkout;
   - tailor at desktop: Today → accept → verify deposit → advance → complete.
3. After-screenshots next to the before-screenshots in `docs/redesign/after/<slice>/`. Check the browser console and `storage/logs/laravel-*.log`.
4. Update SYSTEM_CONTEXT.md. Tick only the gap-list items that this slice fixed. Screenshots cover light and dark. Report what changed, what was deleted, the screenshots and open questions. Stop for your OK. No commits unless you ask.


## Status (5 Dec 2026)
Slices 1-11 are built. Screenshots are in `docs/redesign/after/` (no before shots were taken: the shared browser was locked during Phase 1). Open: removing the unused npm packages, deleting the legacy palette shim, a dark-mode pass on welcome, auth, settings and privacy, and a phone pass on Manage catalog and Users.

## Identity pass (5 Dec 2026)
- Phase 1: two prototypes in `docs/prototypes/` (A "The Docket Rail", B "Atelier Night"). **B was picked.** It supersedes the Job Ticket look above; the structure (Today grouping, nav, order flow) is unchanged.
- Fraunces 600/700 approved (about 36 KB). Archivo Narrow and IBM Plex Mono are no longer loaded. Order numbers and money use Instrument Sans with tabular figures.
- Slice 1 (tokens, fonts, texture, motion, shared components) is built. Screenshots are in `docs/redesign/identity/slice1/`.
- Remaining slices: 2 customer home with the 3D hero, 3 order tracking, 4 order form, 5 Tailor Today and the board, 6 incoming/payments/all orders, 7 catalog, 8 reports, 9 auth and landing. Then the four small fixes (Collared Polo description, "late" only for accepted active orders, reports legend, rich demo seeder).
