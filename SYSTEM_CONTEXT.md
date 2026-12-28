# TailorEase — SYSTEM CONTEXT DOCUMENTATION

> **Purpose:** This is the single source of truth for the entire TailorEase system.
> Every AI agent, developer, or contributor MUST read this file before modifying the system.
> When changes are made, the agent MUST update the relevant sections of this file.
>
> **Last updated:** 2026-12-29 (a page with a Back button has no logo link beside it; dashboard headlines no longer use the order's name as their subject; the order page's 3D garment wears the order's artwork; product pictures show the whole garment; before that, Back returns to where the person came from and every logo leads to their own main page, see "Ways back" under the shells in the frontend section; the tailor's Manage catalog no longer has a stickers section; before that, same day: team lists: one design for a whole team, with a name, number and size per player, typed, pasted or read from an Excel file; see "Team lists" in section 14; before that, same day: the Visit us page shows the same shop email as the live privacy page; before that, same day: "View 3D mockup" on the order page and the shirt on the edit order page place the pieces of an uploaded print file; before that, same day: the Visit us page has the shop's address in Parit Raja, and a placeholder phone and email that cannot reach a stranger; passkey sign-in is removed; before that, same day: the dashboard's lead garment is again one front-facing `Garment3D` with the order's artwork, see-through above what has been sewn; review of the features below: Today lists change requests and parcels to send, replaced order pictures get a new address, cancelling an order closes its open CHIP checkout, the data download includes change requests; order change requests: a customer can ask to change quantities, the tailor answers; see "Change requests" in section 14; pickup codes, parcel tracking with proof photos, and a payment QR at the counter: see "Collection and delivery" in section 14; customer order cards and the order-page design picture show a 3D garment still, front and back side by side, with the artwork on the shirt, on a backdrop in the shirt type's colour; the flat print sheet is not used as that picture; shop logo: navy shirt with a gold measuring tape, used as the site mark, favicon, touch icon, share image and mail header; bug pass before the exhibition: a refused or repeated action goes back to its page with a toast; the order page and lists look at the payment as well as the status; an edit is saved only while the order is still editable; unset shop and bank details read "To be confirmed"; designer undo covers colours, an unsaved design is kept for 7 days, finger controls on a phone; one light and camera for every 3D shirt, drawn inside and out; photos are turned upright before they go into the shop file; the proxy is trusted, so rate limits count each visitor; sign-up survives a failed mail; before that 2026-12-27 (the designer has a Background part: 12 recolourable jersey patterns with fades, a worn look and side panels, and sleeves can have their own pattern and colours, saved as a recipe on one `background` element and printed as plain vector; four new styles use it; before that, same day: a design started from an uploaded AI, PDF, EPS or SVG keeps that file in the new `designs.original_path`, and the shop's `.ai` prints its real vectors instead of the 72 DPI pictures; an uploaded print sheet opens in the designer as separate front, back and sleeve pieces; the 3D shirt wraps the front and back prints round the body, so artwork keeps its proportions; V-neck insert no longer shows a small copy of the front print; CI audits packages in a job of its own and generates the route helpers before ESLint; `.ai` export works with newer Ghostscript; before that 2026-12-08: public help pages `/help/{faq,terms,refunds,size-guide,visit}` fed by `resources/js/content/shop.ts`; price estimator on the product page; "Refunds to send" on the tailor dashboard; branded mail theme; order form restyled; CHIP sandbox run end to end; a customer's message in the order thread is also sent to an opted-in tailor's WhatsApp; public product page `/cuts/{product}` with four optional display fields on products, edited in Manage catalog; a tailor can mark a cancelled order's refund as paid; before that 2026-12-07: tailor Workload calendar at `/calendar`; the demo seeder now adds one order per stage; meta description, theme colour and Open Graph tags in the root view; before that: cash payments recorded by a tailor are now emailed to the customer; the header bell and tailor badges refresh every 30 s; backup restore drill; stale tech-debt notes removed; before that: WhatsApp chat bridge, demo: tailor messages also go to an opted-in customer's WhatsApp through a WAHA gateway, replies come back by webhook, email is the fallback; 7 Dec; before that 2026-12-06: designer rebuilt around parts: parts list, choices tray, styles and a colour per part (sleeves, collar), 6 Dec; upload preview registered to the pattern, shaped bleed edge in the `.ai`, `.ai` order details and panel names enlarged and live text; designer studio v2: Canva-style bars, site-theme tokens, off-centre fix, stale-thumbnail fix; designer redesign: canvas-first studio, tool rail, properties on demand; tailor `.ai` download; redesign slices 1-11; identity pass: Phase 1 prototypes, Atelier Night picked, identity slice 1 done; customer-side revamp: landing, dashboard, catalog, orders, tracking, auth, live 3D garment; contrast pass over the whole app, 6 Dec)
> **System version:** Latest (Laravel 13 + React 19 + Inertia 3)

---

## TABLE OF CONTENTS

1. [System Overview](#1-system-overview)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [Database Architecture](#4-database-architecture)
5. [Backend Architecture](#5-backend-architecture)
6. [Frontend Architecture](#6-frontend-architecture)
7. [Authentication & Authorization](#7-authentication--authorization)
8. [Order Lifecycle & Status Flow](#8-order-lifecycle--status-flow)
9. [The Designer System (2D/3D)](#9-the-designer-system-2d3d)
10. [Routing & Navigation](#10-routing--navigation)
11. [Data Flow: Request → Response](#11-data-flow-request--response)
12. [Shared Props & State Management](#12-shared-props--state-management)
13. [API Contracts: Inertia Shared Data](#13-api-contracts-inertia-shared-data)
14. [Key Business Logic](#14-key-business-logic)
15. [File Storage & Media](#15-file-storage--media)
16. [Build System & Dev Workflow](#16-build-system--dev-workflow)
17. [Testing & Quality](#17-testing--quality)
18. [Known Issues & Quirks](#18-known-issues--quirks)
19. [Future Extension Points](#19-future-extension-points)

---

## 1. SYSTEM OVERVIEW

**TailorEase** is a custom apparel/tailoring order management system (SaaS-style, single-tenant) built with Laravel 13 (backend) + React 19 + Inertia.js 3 (frontend SPA).

### Core Purpose
- Customers browse apparel catalog, place bulk orders with size breakdowns, upload design files, and track production.
- Tailors review incoming orders, accept/reject, advance order status through a production pipeline, export orders to CSV, and manage the catalog.
- An integrated **visual designer** (Studio Pro) allows creating apparel designs on a 2D Konva canvas with live 3D Three.js shirt preview, image filters, templates, and export.

### User Roles
| Role | Description |
|------|-------------|
| `customer` | Default role. Can browse catalog, place orders, track orders, submit payments for a tailor to verify, use designer. |
| `tailor` | Staff role. Can accept/reject orders, advance status, view all orders, export CSV, manage catalog. |

> **NOTE:** Role is a non-standard attribute on the `users` table — it is NOT part of the default Laravel Fortify user model. It is accessed via `$user->getAttribute('role')`. There is currently no UI to assign roles. A tailor is made with `php artisan tailor:create {email}` (see Seeding), or in the database.

---

## 2. TECH STACK

### Backend
| Component | Version | Purpose |
|-----------|---------|---------|
| PHP | 8.3+ | Language |
| Laravel | 13.45 | Framework |
| Laravel Fortify | 1.44 | Authentication (login, register, 2FA) |
| Inertia.js Laravel | 3.8 | Server-side SPA adapter |
| Laravel Wayfinder | 0.1.23 | Type-safe route generation for frontend |
| Laravel Chisel | 0.1.0 | Blade component helpers |
| MongoDB | 8 | Database, sessions, cache, and queues. Local server runs in Docker. |
| Pest | 4.7 | Testing framework |
| Vitest | 5.1 | Frontend unit tests (`npm test`) |
| Larastan | 3.16 | PHP static analysis |
| Laravel Pint | 1.32 | Code style fixer |

**Dependency security (5 Dec 2026):** `composer audit` and `npm audit` both report no advisories after `composer update` and `npm audit fix` inside the current version constraints (the lock files were from 2 Nov and had 109 advisories in 16 packages). Re-run both before every release. `composer update` ends with a `boost:update` error because that command is not installed here; the packages are updated anyway.

### Frontend
| Component | Version | Purpose |
|-----------|---------|---------|
| React | 19.2 | UI framework |
| TypeScript | 5.7 | Language |
| Inertia.js React | 3.0 | Client-side SPA adapter |
| Vite | 8.0 | Build tool |
| Tailwind CSS | 4.0 | Styling (with `@tailwindcss/vite` plugin) |
| React Konva | 19.2 | 2D canvas rendering (designer) |
| Three.js / React Three Fiber / Drei | 0.184 / 9.6 / 10.7 | 3D shirt viewer |
| React Spring Three | 10.1 | 3D animations |
| Radix UI | various | Accessible UI primitives (dialog, select, dropdown, checkbox, etc.) |
| Lucide React | 0.475 | Icon library |
| Recharts | 3.8 | Charts (reports) |
| Sonner | 2.0 | Toast notifications |
| GSAP + @gsap/react | — | Short page motion on orders, checkout, and the design lightbox |
| clsx + tailwind-merge + CVA | — | Class name utility |
| Prettier | 3.4 | Code formatter |
| ESLint | 9.17 | Linter |

---

## 3. PROJECT STRUCTURE

```
tailorease/
├── app/
│   ├── Actions/Fortify/         # Fortify action classes (CreateNewUser, ResetUserPassword)
│   ├── Concerns/                # (empty or traits)
│   ├── Console/                 # Artisan commands
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── Controller.php           # Abstract base controller
│   │   │   ├── OrderController.php      # Customer order CRUD + dashboard
│   │   │   ├── TailorOrderController.php # Tailor-only order management
│   │   │   └── Settings/
│   │   │       ├── ProfileController.php
│   │   │       └── SecurityController.php
│   │   ├── Middleware/
│   │   │   ├── HandleAppearance.php     # Shares `appearance` cookie with views
│   │   │   └── HandleInertiaRequests.php # Inertia shared props (auth, sidebarOpen)
│   │   └── Requests/
│   │       ├── StoreOrderRequest.php    # Validation for order create/update
│   │       └── Settings/
│   │           ├── ProfileDeleteRequest.php
│   │           ├── ProfileUpdateRequest.php
│   │           ├── PasswordUpdateRequest.php
│   │           └── TwoFactorAuthenticationRequest.php
│   ├── Models/
│   │   ├── User.php             # MongoDB user, HasMany orders
│   │   ├── Order.php            # Order document
│   │   └── Product.php          # Catalog document
│   └── Providers/               # Service providers
├── bootstrap/                   # App bootstrap
├── config/
│   ├── app.php
│   ├── auth.php
│   ├── fortify.php              # Fortify feature flags
│   ├── inertia.php
│   └── ...
├── database/
│   ├── factories/               # Model factories
│   ├── migrations/              # MongoDB collection and index migrations
│   │   ├── 0001_01_01_000000_create_users_table.php
│   │   ├── 0001_01_01_000001_create_cache_table.php
│   │   ├── 0001_01_01_000002_create_jobs_table.php
│   │   ├── 2024_01_01_000000_create_passkeys_table.php
│   │   ├── 2025_08_14_170933_add_two_factor_columns_to_users_table.php
│   │   ├── 2026_06_17_000001_create_orders_table.php
│   │   └── 2026_06_21_035321_create_products_table.php
│   └── seeders/
├── public/                      # Public assets
├── resources/
│   ├── css/
│   │   └── designer.css         # Designer-specific dark-theme CSS (1328 lines)
│   ├── js/
│   │   ├── app.tsx              # Inertia app bootstrap
│   │   ├── actions/             # Client-side action creators
│   │   ├── assets/              # Images, fonts, etc.
│   │   ├── components/          # Reusable React components
│   │   │   ├── apparel/         # 3D shirt viewer (Three.js)
│   │   │   ├── designer/        # Designer workspace (15 components)
│   │   │   ├── layouts/         # Layout wrappers
│   │   │   ├── ui/              # ShadCN-style UI primitives
│   │   │   └── ...
│   │   ├── hooks/               # Custom React hooks
│   │   ├── layouts/             # Page layout components
│   │   ├── lib/                 # Utility libraries
│   │   ├── pages/               # Inertia page components (19 pages)
│   │   ├── routes/              # Wayfinder-generated route helpers
│   │   ├── types/               # TypeScript type definitions
│   │   ├── utils/               # Utility functions
│   │   └── wayfinder/           # Wayfinder runtime types
│   └── views/
│       └── app.blade.php        # Inertia root Blade template
├── routes/
│   ├── web.php                  # Main web routes
│   ├── settings.php             # Settings sub-routes
│   └── console.php              # Console/command routes
├── storage/                     # Framework storage
├── tests/                       # Pest tests
├── composer.json
├── package.json
├── vite.config.ts
├── tailwind.config.ts (via CSS)
├── tsconfig.json
├── pint.json
├── phpstan.neon
└── .env.example
```

---

## 4. DATABASE ARCHITECTURE

MongoDB database `tailorease` (tests use `tailorease_testing`). Documents use ObjectId primary keys, exposed to the app and Inertia as strings. There are no foreign keys or column types. Migrations create collections and indexes only. Eloquent models use `mongodb/laravel-mongodb`.

Connection settings: `DB_CONNECTION=mongodb`, `MONGODB_URI`, `MONGODB_DATABASE`. Sessions (`SESSION_DRIVER=mongodb`), cache (`CACHE_STORE=mongodb`), and queues (`QUEUE_CONNECTION=mongodb`) use the same database. Failed jobs are stored with the `file` driver.

### Collections

#### `users`
Fields: `name`, `email` (unique), `phone` (required at registration and on the profile; a Malaysian mobile number, `App\Support\Phone`: spaces, dashes and brackets are stripped, then it must match `^(+?60|0)1[0-9]{8,9}$`), `organisation` (optional, max 120), `role` (`customer` or `tailor`, default `customer`, indexed), `email_notifications` (absent means on), `whatsapp_notifications` (absent means off; see WhatsApp chat bridge), `email_verified_at`, `password`, `two_factor_secret`, `two_factor_recovery_codes`, `two_factor_confirmed_at`, `remember_token`, timestamps. `role` is fillable. `deleted_at` is set when the account is deleted. **Deleting an account never removes records.** `ProfileController::destroy` first asks `User::deletionBlockedReason()`: an order that is not `completed` or `rejected` (`OrderStatus::isActive()`) blocks it, and the only tailor cannot delete themself; the reason comes back as the `account` error. Otherwise `User::anonymise()` keeps the row and sets the name to "Deleted customer" ("Deleted tailor" for a tailor), the email to `deleted+{id}@invalid`, a random password, role `customer`, and clears phone, address, two-factor, remember token and verification; it also deletes the user's passkeys and notifications. Orders, payments, messages and files are untouched, so totals and reports do not change, and the tailor sees the customer as "Deleted customer". The old email can register again. `EnsureAccountIsActive` (web middleware) signs out any session of a deleted account that is still open on another device.

#### `orders`
Fields: `customer_id`, `product_id`, `number` (public reference such as `TE-1001`, unique), `order_name` (optional title), `product_name`, `sizes` (native array), `total_quantity`, `total_sen`, `deposit_sen`, `remaining_balance_sen` (whole sen), `due_date`, `notes`, `has_design` (default false), `design_id`, `design_file_path` (painted sheet, or the designer atlas when the saved design uses `preview_layout` `sheet`), `design_source_path` (original upload, or the raster used to place a vector), `design_print_path` (layout SVG), `design_front_path`, `design_back_path` (transparent front and back cuts), `design_edit` (front/back placement and curve pushes, kept in sync with `design_doc`), `design_doc` (production document: garment, size `M`, per-panel placement, curve pushes), `design_model_path`, `design_vector_path` (uploaded AI, PDF, EPS, or SVG. With no `design_id` it is the file the shop prints from. With one, it is the design's `original_path`, which the `.ai` export takes the imported artwork from), `design_vector_raster_path`, `design_vector_pages`, `design_layout_svg_path`, `design_panels` (array of `{id, label, path}` per-panel SVGs), `items` (native array), `status` (default `pending`), `status_history` (array of `{from, to, at, by_user_id, by_role, note}`), `rejection_reason`, `pickup_code`, `tracking_number`, `dispatch_photos` (array of `{path}`), `dispatched_at`, `dispatch_unpaid_reason` (see "Collection and delivery", section 14), `open_amendment_id`, `amended_at` (see "Change requests", section 14), timestamps. Indexes: `customer_id`, `product_id`, `status`, unique `number`, unique `pickup_code` (strings only), plus the compound and text indexes listed in section 14 (migration `2026_12_05_000009`).

The MongoDB id stays the route key. `number` is assigned in `OrderNumber` from a `counters` document (`_id: orders`) when the order is created. Screens show `number`, and `order_name` when the customer set one. CSV export uses `number`.

`status` is a string. Allowed values, enforced by `Order::transitionTo()`, are `pending`, `accepted`, `deposit_paid`, `in_production`, `quality_check`, `ready`, `completed`, `rejected`, and `cancelled`. A cancelled order also has `cancellation_reason`, `cancelled_by` (`customer` or `tailor`), `refund_due_sen` and `forfeited_sen` (whole sen). **Refund paid (8 Dec 2026):** `refunded_at` (datetime) and `refunded_by` (user id) are set once by `POST orders/{order}/refund-paid` (`OrderRefundController`, tailor only, throttle 30/min) when a cancelled order has `refund_due_sen > 0`. It is one conditional update (`whereNull('refunded_at')`), so it cannot run twice, and it mails and notifies the customer "Refund sent". The money itself moves outside the app. There is still no list of refunds owed; the tailor sees the button on the cancelled order's page.

#### `products`
Fields: `name`, `description`, `category` (indexed), `image_path`, `base_price_sen` (whole sen), `deposit_rate` (default `0.5`), `available` (default true), `rating` (default 0), timestamps. Customer catalog and the order form use `Product::available()`, which matches both boolean `true` and integer `1`. The original seeder wrote `1` and `0`, and MongoDB does not treat those as booleans, so a strict `where('available', true)` returned no products. Manage Catalog lists every product. The seeder now writes real booleans. **Display text (8 Dec 2026):** `fabric`, `colours`, `lead_time`, `minimum_order`, free text, all optional, trimmed, null when empty; edited in Manage catalog, shown on `/cuts/{product}` as "To be confirmed" when empty. Never read by `OrderPricing`.

#### `passkeys`
Left over from passkey sign-in, which was removed on 28 Dec 2026. Nothing writes to it. The collection and its migration stay, and `User::anonymise()` still deletes a person's rows.

#### Other collections
- `password_reset_tokens` — unique `email`
- `sessions` — TTL index on `expires_at`
- `cache`, `cache_locks` — used by the MongoDB cache driver
- `jobs`, `job_batches` — used by the MongoDB queue driver

#### `stickers`
Fields: `name`, `slug` (unique), `category` (indexed), `tags` (array), `svg` (markup string), `active` (indexed, default true), timestamps. The designer loads active stickers. A design element stores a copy of the SVG, so hiding a sticker later does not blank an existing design.

#### `designs`
Fields: `user_id` (indexed), `order_id` (indexed, nullable until the order is submitted), `name`, `product_type`, `shirt_color` (the body colour), `part_colors` (optional `{sleeves, collar}` hex colours that differ from the body; a part left out follows the body; added 6 Dec 2026, designs saved before it have none), `elements` (designer JSON, including sticker SVG snapshots and a `panel` of `front`, `back`, `sleeve_left`, `sleeve_right`, or `collar`), `production` (garment path and placement document, without a second copy of the elements), `preview_path` (the four-tile print atlas for a design saved after 2026-12-02; older saves are a snapshot of the canvas), `preview_layout` (`sheet` when that preview is the atlas, otherwise `full`), `print_path` (the millimetre panel layout SVG written when the design is saved), `original_path` (the customer's own AI, PDF, EPS or SVG when the design was started from one, otherwise null; added 27 Dec 2026, designs saved before it have none). An image element drawn from that file has an `origin`: `{page, place: [x, y, width, height], mirror, clip: [[x, y], ...]}`, where `place` is the whole page's box and `clip` the cut line, both as fractions of the picture. Timestamps.

#### `payments`
Fields: `order_id` (indexed), `kind` (`deposit` or `balance`), `method` (`bank_transfer`, `duitnow`, `cash`, or `legacy`), `amount_sen` (whole sen, always set by the server), `status` (`pending`, `verified`, `rejected`; indexed), `reference`, `receipt_path` (private disk), `submitted_by`, `verified_by`, `verified_at`, `note` (the rejection reason), `active_key`, timestamps. `active_key` is `"{order_id}:{kind}"` while a payment is pending or verified and null once rejected. A unique partial index on it means one live payment per order and kind, even when two requests race. No card data exists anywhere. A CHIP payment (`method` `chip`) also has `chip_purchase_id` (indexed; CHIP's purchase id, also copied to `reference`) and `chip_checkout_url`; it is `pending` until CHIP confirms, with `verified_by` null.

#### `order_amendments`
One change request (`App\Models\OrderAmendment`): `order_id` (indexed), `requested_by`, `reason`, `status` (`pending`, `awaiting_customer`, `approved`, `rejected`, `declined`, `withdrawn`, `closed`; indexed), `sizes` (requested quantities, one map per order line), `lines` (`product_name`, `before`, `after`, and on a team order `players_before`, `players`), `before` and `after` (`total_quantity`, `total_sen`, `deposit_sen`, `delivery_fee_sen`, `due_date`), `proposed` (the tailor's new `due_date` and `delivery_fee_sen`), `decided_by`, `decided_at`, `decision_note`, timestamps. On the order: `open_amendment_id` (the one open request, or null) and `amended_at` (set when one is applied).

#### `messages`
Fields: `order_id` (indexed), `user_id`, `body`, `sender_role` (`customer` or `tailor`), `channel` (`web`, or absent meaning web, or `whatsapp`), `wa_id` (the gateway's message id; a unique partial index drops a repeated delivery), timestamps.

#### `notifications`
Fields: `user_id` (indexed), `audience` (`customer` or `tailor`, indexed), `type` (`order`, `payment`, or `message`), `title`, `body`, `order_id`, `read` (indexed, default false), timestamps. The model is `App\Models\AppNotification`. The header and the notifications page load only rows whose `audience` matches the account's current `role`, so one user who is switched between customer and tailor does not see both inboxes at once.

### Eloquent Relationships

```
User (1) ──< (N) Order
Product (1) ──< (N) Order
```

- `User::orders()` → `hasMany(Order::class, 'customer_id')`
- `Order::customer()` → `belongsTo(User::class)`

### Order Casts (Order.php)
- `sizes` and `items` are stored as native BSON arrays (no JSON string cast)
- `due_date` → `date`
- `has_design` → `boolean`
- `total_quantity`, `total_sen`, `deposit_sen`, `remaining_balance_sen` → `integer`
- Casts do not reach inside nested arrays, so a `saving` hook runs the order's `sizes`, `items.*.sizes`, quantities and money through `App\Support\OrderNumbers::order()`. A `saved` hook writes any value still stored as a string, because Eloquent treats the stored `"4"` and a new `4` as unchanged and skips the write.
- The order form posts multipart data, so every value arrives as a string. `StoreOrderRequest::prepareForValidation()` converts clear numbers with `OrderNumbers::coerceInput()` and leaves anything else for validation to reject. Orders saved before this (TE-1002, TE-1004) held strings, and the edit page added them as text (4 pieces became 4,000). Migration `2026_12_05_000001_normalize_order_numbers` re-saves every order and sets `products.deposit_rate` to 0.5 where it was null. It is safe to run again.
- `OrderFormatter::forEdit()` is what `orders/{order}/edit` sends as `orderToEdit`: the order with numeric values, without the large `design_doc` and `design_edit` JSON.

---

## 5. BACKEND ARCHITECTURE

### Controllers

#### OrderController (Customer-facing)
| Method | Route | Purpose |
|--------|-------|---------|
| `dashboard()` | GET /dashboard | Shows customer dashboard: their orders (each with `productId`, `modelPath`, `designPreview`, `designColor` and `designSheet`) and `products` (`ProductController::shelf()`) |
| `show(Request, Order)` | GET /order-tracking/{order} | Shows single order tracking. Tailors can view any; customers only their own |
| `myOrders()` | GET /my-orders | Lists all orders for the authenticated customer; each carries `modelPath`, `designPreview`, `designColor` and `designSheet` |
| `withModels(array)` | (private) | Adds `modelPath` (the product's `model_path`, or null) to a list of formatted orders with one batched `Product::whereIn('_id', ...)` query. Used by `dashboard`, `myOrders` and `show` |
| `withDesign(array)` | (private) | Adds `designColor` and `designSheet` from each order's studio design, with one batched `Design::whereIn('_id', ...)` query. Used by `dashboard`, `myOrders` and `show` so the 3D still can use the shirt colour and map a studio print sheet |
| `store(StoreOrderRequest)` | POST /orders | Creates new order. Sets `customer_id` = auth user, `status` = `pending` |
| `edit(Request, Order)` | GET /orders/{order}/edit | Shows order form pre-filled for editing |
| `update(StoreOrderRequest, Order)` | PUT /orders/{order} | Updates order, resets status to `pending` |
| `formatOrder(Order)` | (private static) | Normalizes order data for Inertia props. Handles both single-product and multi-product `items` arrays for `sizes` formatting |

**formatOrder() logic:**
- If `sizes` is a list array: joins non-empty values with commas
- If `sizes` is an assoc array: formats as `"S ×2, M ×3"` etc.
- If `items` has >1 entries: `product` field becomes comma-separated product names with quantities
- Returns a standardized array with keys: `id`, `product`, `customer_name`, `customer_email`, `quantity`, `size`, `total`, `deposit`, `due_date`, `deliveryDate`, `date`, `status`, `notes`, `hasDesign`, `items`

#### ProductController (shelf and home)
| Method | Route | Purpose |
|--------|-------|---------|
| `shelf()` | (public static) | The products on sale (`Product::available()`, by name), presented for the customer pages: the single list behind `catalog`, `home` and the dashboard |
| `home()` | GET / | Renders `welcome` with `products` => `shelf()`; reached by guests and signed-in users alike |
| `catalog()` | GET /catalog | Renders `ApparelCatalog` with `shelf()` |

#### TailorOrderController (Tailor-only)
| Method | Route | Purpose |
|--------|-------|---------|
| `ensureTailor(Request)` | (private static) | Aborts 403 if user role !== `tailor` |
| `incoming()` | GET /incoming | Lists pending orders for tailor review |
| `dashboard()` | GET /tailor/dashboard | The "Today" lists: `decide`, `changes` (orders with a change request the shop has not answered), `payments` with `paymentsTotal`, `overdue`, `dueSoon`, `parcels` (ready for delivery, nothing owed, not sent yet), `owed`, `refunds`, and `stats`. Every list is capped; the dashboard never loads every order |
| `allOrders()` | GET /all-orders | 25 per page; filters `search`, `status`, `from`, `to`, `due_before` come from the query string (`App\Support\OrderFilters`), props `orders`, `pagination`, `filters` |
| `updateStatus(Request, Order)` | POST /all-orders/{order}/status | Updates order status (validated against allowed enum) |
| `export()` | GET /all-orders/export | Streams the CSV (`App\Support\OrderCsv`) for the same filters as the page |
| `accept(Request, Order)` | POST /incoming/{order}/accept | Sets status to `accepted` (only from `pending`) |
| `reject(Request, Order)` | POST /incoming/{order}/reject | Sets status to `rejected` and stores the reason in `rejection_reason` (notes are not changed) |

**CSV Export columns:** Order ID, Customer, Email, Product, Size, Quantity, Total, Deposit, Remaining, Order Date, Due Date, Status, Notes

#### Settings Controllers
- `ProfileController` — edit/update/destroy user profile
- `SecurityController` — edit security page (2FA), update password

### Form Requests

#### StoreOrderRequest
Validates order creation/update. `OrderController::payload()` prices the items with `OrderPricing::quote()` and stores only the keys in `STORED_FIELDS`. A `design_id` must belong to the signed-in customer (403 otherwise), also when a file is uploaded with it. `has_design` is derived from the stored design paths and panels.
- `items` — required array, 1 to 20 products. Each item is only `product_id` (required string) and `sizes` (required array). Sizes and quantities are checked by `OrderPricing`: sizes XS to XXL, whole numbers 0 to 1000, at least one piece per item. An item may also carry `players`, one JSON string with the team list; its `sizes` are then counted from the list (see "Team lists", section 14). Prices, totals, deposit, product name and `total_quantity` are **not accepted**; anything sent for them is ignored
- `due_date` — required date, after today
- `notes` — nullable string, max 2000
- `order_name` — nullable string, max 80
- `has_design` — boolean, accepted but ignored: the server sets it from the stored design paths
- `design_file` — nullable PNG, JPG or WebP, max 15MB. For a sheet image this is the painted frame
- `design_source` — nullable PNG, JPG or WebP, max 15MB, the original picture or the raster used to place a vector
- `design_print` — nullable SVG, max 5MB, the layout. `design_front`, `design_back` — nullable PNG, JPG or WebP, max 15MB, the front and back cut pieces
- `design_vector` — nullable PDF, AI, EPS or SVG, max 50MB. An uploaded AI, PDF, EPS, or SVG. Stored as the authoritative shop file. `POST /designs/rasterize` draws up to eight pages for the shirt preview, keeps the file as `designs/originals/{userId}/{uuid}.{ext}` and returns that name as `original`, for the designer. A sleeve is chosen by its shoulder-cap shape on any of those pages. PHP allows a request up to 100MB (`upload_max_filesize=60M`, `post_max_size=100M`, `memory_limit=512M`, `max_execution_time=60`; set in `docker/php/Dockerfile` and the compose `artisan serve` command).
- `design_edit` — nullable JSON string of the front/back slice
- `design_doc` — nullable JSON string of the production document
- `design_panels` — nullable array of per-panel SVG or PNG files, max 5MB each, keys such as `front` and `sleeve_left`
- `design_panel_labels` — nullable JSON map of panel id to label
- `design_model_path` — nullable path under `/models/*.glb`
- `sheet_removed` — nullable boolean. Clears the stored design files when the picture is removed
- `clear_sheet` — nullable boolean. With a new `design_file`, drops a previously generated layout without removing the new file
- `vector_removed` — nullable boolean. Clears only the uploaded vector
- `design_file_path` — not accepted. The preview path comes only from an uploaded `design_file` or from the customer's own design (`design_id`)

### Middleware

#### HandleInertiaRequests
- Shared props: `name` (app name), `auth.user` (current user), `sidebarOpen` (from cookie `sidebar_state`), `successMessage` (the session's `success` flash), `shop` (time zone, today, lead days)
- Root view: `app` (the Blade template)

#### HandleAppearance
- Shares `appearance` cookie value with all views (for dark/light mode in Blade)

---

## 6. FRONTEND ARCHITECTURE

### App Bootstrap (`app.tsx`)
- Uses `createInertiaApp` from `@inertiajs/react`
- **Layout resolution logic:**
  - `welcome` → no layout
  - `auth/*` → `AuthLayout`
  - `settings/*` → `[MainLayout, SettingsLayout]`
  - Everything else → `MainLayout`
- Wraps app in `TooltipProvider` and `Toaster` (Sonner)
- Calls `initializeTheme()` on load (from `use-appearance` hook)
- `hooks/use-request-problems.ts` shows a toast when a request got no answer (no internet), a 413, or a 502 to 504 (site restarting). The wording is in `lib/request-problem.ts`. Without it a tap did nothing, or Inertia opened an empty window.
- `hooks/use-leave-warning.ts` asks before a page with unsaved work is left. `lib/leave-guard.ts` tells a real visit from a poll, `router.reload()` or a prefetch, which must never ask.

### Layouts
| Layout | File | Purpose |
|--------|------|---------|
| `MainLayout` | `layouts/main-layout.tsx` | Picks the shell by `auth.user.role`: a tailor gets the sidebar + header + content area; anyone else gets `CustomerShell` (below) |
| `CustomerShell` | `components/layouts/CustomerShell.tsx` | The customer's shell: a sticky blurred top bar with a dashed "stitch" bottom edge, the shop logo (`AppLogoIcon`, `/logo-160.png`), links Home / Catalog / Orders (dashed brass underline on the current one), a "New order" button from `md`, and `HeaderActions`. Below `md` there is a bottom tab bar (Home, Orders, a raised "Order" button to `/catalog` that still uses the four-hole `ButtonMark`, Alerts with the unread count, Me to `/settings/profile`), hidden on `OrderForm`. Has a skip link; `main` keeps `pb-28` on phones so the tab bar never covers content |
| `HeaderActions` | `components/layouts/HeaderActions.tsx` | Theme switch, notifications dropdown and account menu, shared by the tailor header (`NewHeader`) and `CustomerShell`. The switch hides below `sm`; its three options are repeated inside the account menu |
| `BackLink`, `PublicTop` | `components/layouts/BackLink.tsx`, `PublicTop.tsx` | The Back button, and the top of the public pages (Back only); see "Ways back" below |
| `AuthLayout` | `layouts/auth/auth-simple-layout.tsx` | Split screen: a dark sticky panel (`lg` and up) with a slowly swaying 3D garment chosen from the page title (so each auth page keeps its own) and a line of copy, beside the form column. Inputs are `h-12 rounded-xl`, the submit button a full pill. `auth-card-layout` and `auth-split-layout` are deleted |
| `SettingsLayout` | `layouts/settings/` | Settings sub-layouts |

The shell is a fixed-height row. The sidebar stays in place. The content column is the only region that scrolls, and it does not widen the page.

**Ways back (28 Dec 2026).**
- A page with a Back button has no logo link beside it: the public pages (`PublicTop`) show Back only, and the logo on the auth and error pages is a plain heading, not a link. The logos that are part of a shell (sidebar, the tailor's top bar on a phone, the customer's top bar) and the one on `PayDone` still lead to the person's own main page through `homePath(role)` in `lib/home-path.ts`: a tailor to `/tailor/dashboard`, a customer to `/dashboard`, a visitor to `/`.
- `BackLink` is a real link to the page above (`fallback`) whose click calls `goBack()` in `lib/go-back.ts`. That uses the browser's Navigation API to find the last page of this site in the tab, skips forms that are over (order form, designer, checkout, sign-in) and pages a visitor cannot open, goes back in history so the scroll position is kept, and fetches that page again. Opened from a link or a QR code, or in a browser without that API (before Safari 26.2 and Firefox 147), it opens `fallback`.
- Going back in history is not an Inertia visit, so `useLeaveWarning` does not see it: a page with unsaved work asks by itself first, as `OrderForm` and the designer do.
- An auth page sets its fallback with `back` in its layout props (`/` by default, `null` on `verify-email`, which has nowhere to go back to).

### MainLayout Structure
```
┌──────────────────────────────────────────────┐
│  Header (NewHeader)                           │
├──────────┬───────────────────────────────────┤
│  Sidebar │  Content Area (children)           │
│          │  ┌─────────────────────────────┐  │
│          │  │  Page Component              │  │
│          │  └─────────────────────────────┘  │
└──────────┴───────────────────────────────────┘
```

### Pages (Inertia Page Components)

| Page Component | Route Name | Inertia Page | Purpose |
|----------------|-----------|--------------|---------|
| `welcome.tsx` | home | welcome | Landing page, no shell. Props: `products` (the shared shelf). Dark hero with a 3D garment you can recolour from six cloths, then `#how` (a sticky stage that sews the garment as you scroll), `#cuts` (the products), three promises, a closing call to action, and a footer with the privacy notice |
| `CustomerDashboard.tsx` | dashboard | CustomerDashboard | The customer's home (see the section below). The lead garment is always one live `Garment3D` seen from the front, sewn from the hem up as far as the order has been made; the rest is see-through with stitch lines. With a design, the artwork is on the cloth (`artwork` prop, `dressGarment()` in `lib/garment-artwork.ts`), solid on the sewn part and faint on the rest; without one, or if it cannot load, the shirt is in the product's colour. Live orders besides the lead one are `OrderSwatch` cards with the same 3D still |
| `ProductDetail.tsx` | cuts.show | none (public) | `GET /cuts/{product}`, guests allowed; photo, price per piece, the four display facts, deposit rate, size table with chest notes and surcharges, and a button to the order form (login first for guests, "Edit in the catalog" for a tailor). The cuts on the landing page lead here. An archived or unavailable cut is a 404. Linked from each catalog card ("Details and sizes"). No 3D yet |
| `ApparelCatalog.tsx` | catalog | ApparelCatalog | "Pick a cut." Search, category chips, and a `ProductCard` per product; hovering a card (after a 160 ms pause, one card at a time) swaps its picture for a live `Garment3D`. Tailors get no order button |
| `OrderForm.tsx` | order-form | OrderForm | Bulk order form with multi-product support |
| `OrderTracking.tsx` | order-tracking | OrderTracking | Order detail, progress, and chat. Tailors can accept or reject a pending order here. Customers can pay or edit when the status allows it. The Design card shows a `GarmentShot` still of the artwork on the 3D shirt; "View 3D mockup" still opens a shirt you can turn. Production files stay as download links. |
| `MyOrders.tsx` | my-orders | MyOrders | "Your orders." Search and status filter over a grid of `OrderSwatch` cards, with the existing pagination. Each card shows a still of the 3D garment (`GarmentShot`): the artwork is mapped onto the shirt, then a picture is taken of the front and the back side by side. The still sits on a lit backdrop in the shirt type's colour (`garmentFor().colour`, the same colour for every order of that type) and is fitted with `object-contain`, never stretched. The flat print sheet or upload is not shown on the card. An order with no artwork still gets a 3D garment in the product colour |
| `Checkout.tsx` | checkout | Checkout | Shows the shop's bank, DuitNow and cash instructions, then the customer submits method, reference and an optional receipt. Shows "waiting for the tailor" while a payment is pending. |
| `PaymentSuccess.tsx` | payment-success | PaymentSuccess | "Sent for verification" page after a submission |
| `PaymentFailed.tsx` | payment-failed | PaymentFailed | Payment failed page |
| `IncomingOrders.tsx` | incoming | IncomingOrders | Tailor's incoming pending orders |
| `TailorDashboard.tsx` | tailor.dashboard | TailorDashboard | Tailor dashboard (rendered inside CustomerDashboard) |
| `AllOrders.tsx` | all-orders | AllOrders | All orders table with status editing |
| `KanbanBoard.tsx` | kanban | KanbanBoard | Production board for `accepted` through `ready`. Columns share the page width. Completing a ready order removes it from the board; the status is still `completed`. |
| `ManageCatalog.tsx` | manage-catalog | ManageCatalog | Catalog management for tailors. Products only: the stickers section was removed on 28 Dec 2026 at the owner's request. The designer still offers the active stickers, and the `stickers.*` routes still exist without a screen |
| `WorkloadCalendar.tsx` | calendar | Workload | Tailor only. A month of due dates for orders still in the shop: Monday-first grid from `md` up, a list of busy days on phones |
| `Reports.tsx` | reports | Reports | Needs-a-decision banner, four summary tiles (average order, paid share, lead time), ordered vs collected chart, status funnel whose rows link to All orders for the range, product ranking with share, month table with a totals row, date range (shows validation errors), client-side CSV export of the month table |
| `Notifications.tsx` | notifications | Notifications | Notification list on one rounded card with dashed dividers; unread rows are tinted |
| `DesignerPage.tsx` | Full-screen studio (rebuilt 6 Dec 2026 around **parts**, after Nike By You and Vans Customs). Layout: Topbar, then [`PartList` (left column on a laptop), main (stage, a swipe row of parts on a phone, `ChoiceTray`), RightSidebar when Fine-tune is open]. Owns the chosen part (`partId`), the first-visit hint (`localStorage` `studio-hint`) and a debounced print check that feeds the top-bar chip. The stage is the 3D shirt for style, colour and name-and-number parts, and the 2D piece canvas for art parts, with a Place art / On the shirt switch (`viewMode` `2d` / `3d`). |
| `DesignCanvas.tsx` | Konva 2D canvas for one pattern piece: millimetre stage, rulers, cut-line mask, smart snapping, zoom and pan, in-place text editing, zone overlay. Its colours come from `tableFor(...)`, so the desk, dot grid, mask and rulers follow the site theme. A floating chip names the piece and its size. |
| `PartList.tsx` | Every part of the shirt, always visible: Style, Body, Sleeves, Collar, Front art, Back art, Sleeve art, Name & number (`lib/studio-parts.ts`, `partsFor(template)` drops parts the garment does not have). Shows each colour part's colour and each art part's layer count. |
| `ChoiceTray.tsx` | The tray under the stage; what it shows depends on the part. Style: eight look cards drawn in their own colours (`lib/studio-templates.ts`) plus Surprise me. Colour parts: 18 cloth colours, Any colour, and Match the body for sleeves and collar. Art parts: Text, Logo or photo, Sticker, Shape (and Line), a Left / Right switch for sleeves, and the layers on the piece as chips. Name & number: the team-kit form. |
| `LayerSheet.tsx` | The few controls for the selected layer (text, font, alignment, size, colour, place in a zone, duplicate, delete). On a laptop it docks on the right, on a phone it is a sheet. Fine-tune opens `RightSidebar` for everything else (millimetres, rotation, outline, shadow, copy to piece, layer order). On a phone a text layer opens with only its words and size, and a More button shows the rest, so the shirt stays visible. |
| `ui.tsx` | Shared bits for the studio bars: `PALETTE`, `useDismiss`, `ToolButton`, `Divider`, `Pop` (a popover fixed to the screen so a sideways-scrolling toolbar cannot clip it), `Swatch`, `ColourPicker`. |
| `Studio3DLiveView.tsx` | Three.js 3D shirt live preview. `calm` hides the title badge and the lighting menu; `view` turns the shirt to front or back when the part being edited changes. |
| `StudioShowcaseModal.tsx` | The shirt on its own, with what is really on it (colours, pieces, layers) and a button that saves a picture of it. Showcase, Print check and the shortcut list are Radix dialogs: Escape closes them, and keys do not reach the design behind them. |
| `Topbar.tsx` | Back, design name, undo/redo, the print-check chip (No issues / n to review / n to fix), one More menu (showcase, flat sheet as .png or .jpg, print layout as .svg, and the shortcuts where there is a keyboard) and Save & continue. Back asks first when something is unsaved. The 2D/3D switch moved onto the stage. |
| `RightSidebar.tsx` | Properties panel, shown only while the drawer is open (place in zone, copy to piece, transform, typography, shapes, lines, image filters; layers from every piece). A bottom sheet on a phone. |
| `OpenDesignerButton.tsx` | Styled button (Tailwind; it used to have no CSS and rendered as bare text) that visits `/designer`. Props: `returnTo`, `label`, `variant`, `onBeforeOpen`. |
| `AlignmentToolbar.tsx` | Quick alignment buttons |
| `AssetLibrary.tsx` | Sticker and asset picker |
| `KeyboardShortcutsPanel.tsx` | Keyboard shortcuts modal |
| `PreflightInspectorModal.tsx` | "Print check": every piece against its cut line (past the cut line, low-resolution images, tiny type, hairlines, low contrast with the shirt, font not loaded, blank front or back). A picture with an `origin` skips the resolution check, because the shop prints the original instead. It no longer shows a unit cost. `inspect()` is exported and also drives the top-bar chip. Text is measured by its real ink width (`TextLayout.width`), not its box, so a wide box around short words is not flagged. A finding focuses its layer. |
| `TextEffectsPanel.tsx` | Text styling (stroke, shadow, transform) |

### Apparel 3D Components
These are the designer's viewer. The garment shown on the customer pages is `Garment3D` (see Customer side above), which is a separate, lighter renderer. Order cards and the order-page design picture use `GarmentShot`: an offscreen canvas draws two `ShirtModel`s with the artwork on them (front on the left, back on the right, each turned slightly inwards; 840×600, transparent), one capture at a time, and the card shows that still with `object-contain` on the type-colour backdrop. A studio preview is mapped as a print sheet. An upload is first run through `composeSheetPreview`, the same as the order form; if that cannot find pieces, the picture is mapped on the model's own UVs. The product poster stands in, greyed and pulsing, until the still is ready (about 2 s each on a desktop, one after another); it stays, in full colour, if WebGL cannot draw.

| File | Purpose |
|------|---------|
| `ShirtPreview.tsx` | What the order form and the order page import. It loads `ShirtViewer` with `React.lazy`, because the 3D code is about 1 MB, half of the order form. While it loads there is a status line; if it cannot be fetched, `FlatShirt` shows and the form keeps what was typed. |
| `ShirtViewer.tsx` | Three.js canvas wrapper with OrbitControls, front/back toggle. A finger that moves up or down scrolls the page past it. |
| `StudioLight.tsx` | The one light for every 3D shirt (designer, showcase, order form, order page), so a colour looks the same everywhere. The maps in `public/hdri/` (`city`, `studio`, `sunset`, `dawn`) are 256 pixels wide, about 0.1 MB each. The shirt shows without waiting for a map, and also when it fails to load. |
| `FlatShirt.tsx` | The pieces laid flat, for a device without WebGL 2. Ask `canDraw3d()` (`lib/webgl.ts`) before mounting a canvas: React Three Fiber creates its context asynchronously, so an error boundary does not catch the failure. |
| `ShirtModel.tsx` | Cloned GLB mesh. A normal picture keeps the GLB UVs. A print sheet puts the front and back panels on the body mesh only. The sleeve print comes only from the mesh whose name contains `FABRIC 2`: that mesh holds both sleeve tubes. Vertices on the left of the body centre read the left sleeve slot, vertices on the right read the right sleeve slot. The shoulder crest takes the light cap. The sleeve piece is drawn at three quarters of its size and anchored at the cuff, so the logo is smaller and sits low on the outer side; the shoulder above that keeps the nearby cap colour instead of stretching the artwork. A body vertex is never a sleeve. Every body piece reads the print through one shared frame (the box around all of them), so a small piece such as `Neck_Insert` shows only its own part of the print. With `mapSleeves`, the position across that frame is measured round the cloth, not straight across (`lib/body-girth.ts`: an ellipse per height, from the body's own points). Straight across, all artwork showed about 30% too narrow. A saved design with one sleeve placement is drawn on both sleeves. A collar mesh can take the collar panel texture. Placket, buttons, and lining stay a solid trim color. The cloth is drawn on both sides, so the neck shows the inside of the shirt and not the page behind it. Meshes far from the garment are dropped. The sizes and `measureSheet` that pages need without 3D are in `lib/print-atlas.ts`; import them from there, not from this file, or the page loads three.js. |
| `CameraController.tsx` | Camera animation between front/back views. The distance follows the garment and the shape of the box, so long sleeves fit on a phone. |
| `lib/garment-artwork.ts` | Loads an order's design (private files with credentials), composes an upload into a print sheet, and maps it on a garment. Shared by `Garment3D` and `garment-shot`; `Garment3D` downloads it only for an order with a design |
| `GarmentShot.tsx` / `lib/garment-shot.tsx` | Session-cached 3D still of an order's garment. Private design files are fetched with credentials, turned into a blob URL, mapped onto `ShirtModel`, then captured. The flat print file is never the card picture |

---

## 7. AUTHENTICATION & AUTHORIZATION

### Auth Stack
- **Laravel Fortify** handles login, registration, password reset, email verification
- There is no passkey sign-in. It was removed on 28 Dec 2026; Fortify still installs `laravel/passkeys` as its own dependency, but the feature is off and none of its routes exist.
- **Two-Factor Authentication** via Fortify's built-in 2FA
- Session-based auth with Inertia
- **Mail.** `APP_NAME` is `Tailor-Ease`, so mail headers, subjects and `VITE_APP_NAME` use the shop's name. `App\Support\AuthMail` is the wording of the verification and password reset mails (set in `AppServiceProvider::configureMail()` through `VerifyEmail::toMailUsing` and `ResetPassword::toMailUsing`). In development the `mailpit` compose service catches every mail (inbox at `http://localhost:8025`, bound to 127.0.0.1); `.env.example` has the SMTP settings to use on a real server, and `MAIL_FROM_ADDRESS` must be changed to an address on a domain you own (with SPF and DKIM) or mail goes to spam. Verification and reset mails are sent during the request, not queued, so a visitor gets them at once. When the mail server refuses a verification mail, `AuthMail::sendVerification()` queues `VerifyEmailLater` (5 tries, first after a minute) and the verify page says the mail will take a little longer; it used to end on a 500 although the account existed. The queued mail carries the link made in the visitor's request, because a link made in the worker would have `APP_URL`'s host. A reset mail that fails is an error on the form. `phpunit.xml` sets the mailer to `array` and `APP_NAME` to `Tailor-Ease`.

### Route Protection
- `auth` middleware on all authenticated routes (`routes/web.php:11`)
- **Verify page** (`pages/auth/verify-email.tsx`): shows the address the mail went to, a link to correct it, and "Send it again". It asks every 15 seconds and when the tab is opened again, and moves on by itself once the link was used, also on another device. A link that expired (60 minutes) or was made for an earlier address leads back here with a toast (`ErrorPage::oldVerificationLink`).
- **Passwords.** `Password::defaults()` is the one rule: 8 characters locally, and 12 with mixed case, a number, a symbol and a leak check in production. The pages receive it as a `passwordrules` string, and `components/new-password-input.tsx` says what is still missing while typing (`lib/password-rules.ts`). A refused form puts the cursor on the first wrong field (`lib/form-problem.ts`).
- Email addresses are stored in small letters, at sign-up and in the settings, because signing in looks for them that way.
- `verified` middleware on most routes and it is enforced: `User` implements `MustVerifyEmail`, so an unverified account is sent to `verification.notice` from every route behind `verified`. The profile page (`settings/profile`) is outside `verified` on purpose, so a mistyped email can be corrected. Registering, and changing the email on the profile, both send a verification mail; a changed email is unverified until confirmed. Migration `2026_12_05_000008_verify_existing_users` marked every account that existed before enforcement as verified (once).
- Tailor routes use the `tailor` middleware (`EnsureUserIsTailor`), which aborts with 403 unless `role` is `tailor`

### Policies (who may touch which record)
Access to records goes through policies in `app/Policies/` and `Gate::authorize`, not hand-written checks in controllers: `OrderPolicy` (create, view, update, pay, message, decide, advance, recordPayment), `DesignPolicy` (view, update), `PaymentPolicy` (viewReceipt, verify) and `AppNotificationPolicy` (update). The answer is the same everywhere: a customer asking for someone else's record gets **404** (`denyAsNotFound`, so a stranger cannot tell the record exists), and a person with the wrong role gets **403**. A tailor cannot place, edit, check out or pay for an order (403), cannot change a design that is not theirs, and can view every order, design file and receipt. `StoreOrderRequest::authorize()` runs the order policy before validation. A design's `order_id` is only accepted if the signed-in user placed that order (validation error otherwise). `tests/Feature/AccessMatrixTest.php` runs every application route as guest, owner, another customer and the tailor, and fails if a new route is not in its table.

### Rate limits and security headers
- **Limits** (named limiters in `AppServiceProvider::configureRateLimits()`, per user or IP): orders 10/min (`orders.store`, `orders.update`), messages 30/min, designs 20/min, payments 5/min, payment-returns 30/min (coming back from CHIP must not use up the payment tries), rasterize 6/min, register 30/min per IP, because a campus shares one address (the `register` limiter is on all Fortify routes through `config/fortify.php` and only counts `register.store`). Over the limit is a 429. An inline `throttle:30,1` counts per person across every route that has no name of its own, so give it a third part: `throttle:30,1,users`.
- **Behind a web server.** The live site stands behind Cloudflare and Caddy. `AppServiceProvider::configureProxies()` trusts a proxy on a private address for the visitor's address, host and `https`; a server that has its own `config/trustedproxy.php` keeps that list. `ReadVisitorBehindProxies` runs right after it and does two things. It takes the visitor's address from `CF-Connecting-IP`, only when Cloudflare is the one calling, so limits count people and not Cloudflare. And in production with an `https` `APP_URL`, or when the server says it is on https, a forwarded `http` never overrules that, because the browser would block every script and style. A verification link is signed with its scheme and host, so links mailed before such a change stop working; "Send it again" makes a new one. Tests: `HardeningTest`.
- **`SecurityHeaders` middleware** (web group): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS in production over https, and a Content-Security-Policy with a per-request script nonce (`Vite::useCspNonce`; the inline appearance script in `app.blade.php` carries it). **The CSP is report-only until `CSP_ENFORCE=true`** (`config/security.php`) because it has not been checked in a real browser against the designer, 3D viewer and uploads. It was checked in Chromium on the login page, order form and designer (3D studio): no violations remain, so switching it on is safe for those pages; still glance at the console on the pages not visited (tailor pages, print lab, checkout). The 3D studio's lighting maps are self-hosted in `public/hdri/` (drei's presets would download them from raw.githack.com at run time), and the policy allows `'wasm-unsafe-eval'` (WebAssembly) but not `'unsafe-eval'`. Dev origins (Vite on :5173) are allowed outside production only.
- **Return paths** (`DesignController::safeReturn`): only `^/[A-Za-z0-9/_-]*$` paths with no `//`; anything else becomes `/order-form`.

### Time and due dates
Storage stays UTC (`APP_TIMEZONE` UTC). The shop's clock is `App\Support\Shop` (`config/tailorease.php`, `display_timezone` = `Asia/Kuala_Lumpur`): `Shop::today()` is the Malaysian day, `Shop::format()` shows a stored time in Malaysian time. Message times, order dates, the CSV export (rows and filename) and the report month buckets all use it, so a message sent at 00:30 MYT on 1 Jan shows 00:30 and counts in January. Due dates are plain calendar days: `StoreOrderRequest` requires `Y-m-d` between `Shop::today() + min_lead_days` (5) and `+ max_lead_days` (180). The pages receive `shop = {timezone, today, minLeadDays, maxLeadDays}` as a shared Inertia prop, and the order form's calendar uses them instead of the browser's clock. Frontend dates use `en-MY` (`resources/js/lib/datetime.ts` for instants). Tests: `tests/Feature/MalaysiaTimeTest.php` (clock fixed at 2026-12-31 16:30 UTC).

### Role-Based Access
| Feature | Customer | Tailor |
|---------|----------|--------|
| Dashboard | Own orders | All orders |
| Catalog | Browse | Browse + manage |
| Order Form | Create | — |
| Incoming Orders | — | Accept/Reject |
| All Orders | — | View + Update Status + Export |
| Kanban | — | Yes |
| Designer | Yes | Yes |

### Shared Auth Props
Inertia shares `auth.user` globally (from `HandleInertiaRequests`). The `user` object includes:
- `id`, `name`, `email`
- `email_verified_at`
- `two_factor_enabled` (if 2FA is on)

---

## 8. ORDER LIFECYCLE & STATUS FLOW

```
pending → accepted → deposit_paid → in_production → quality_check → ready → completed
                                           ↘ rejected (from pending only)
   any status before completed ↘ cancelled
```

`orderCopy` headlines never use the order's name as their subject ("Team jerseys is accepted"); the dashboard shows the number and name above the headline. `OrderStage` (the customer's order page) maps the order's artwork onto its 3D garment, as the dashboard does.

The status alone does not say what comes next. `OrderFormatter` adds `paymentPending` (`shop`: the tailor has to confirm a payment; `online`: one was started on CHIP and not finished) and `paid`, and `lib/order-copy.ts` and `lib/order-status.ts` use them, so a customer who has sent the deposit is not asked for it again. A cancelled order is `off` (neutral, "Called off"), never `done`, which is the green of a finished one.

### Status Descriptions
| Status | Meaning |
|--------|---------|
| `pending` | Customer submitted, awaiting tailor review |
| `accepted` | Tailor accepted, awaiting deposit |
| `deposit_paid` | Customer paid deposit, production can start |
| `in_production` | Actively being made |
| `quality_check` | Finished, QC inspection |
| `ready` | Ready for customer collection |
| `completed` | Delivered/collected |
| `rejected` | Tailor rejected (only from pending) |
| `cancelled` | Stopped before completion. Final. See Cancellation below |

### Quotations, invoices and receipts (PDF)
`barryvdh/laravel-dompdf`, built by `App\Support\Documents` (reads only the order and its verified payments) and `DocumentController`, views in `resources/views/pdf/`. `GET /orders/{order}/invoice.pdf` is a **quotation** (`QT-{order digits}`, no counter) until the deposit is paid and an **invoice** (`INV-0001`...) from `deposit_paid` on; the invoice number is taken once from the `counters` collection (`App\Support\Counter`, also used by order numbers) and kept in `orders.invoice_number`. `GET /payments/{payment}/receipt.pdf` is a receipt (`RC-0001`..., kept in `payments.receipt_number`) and only exists for a verified payment (404 otherwise). Both are policy-checked like the order itself (`view` / `viewReceipt`): the customer who owns it and the tailor; another customer gets 404. Lines are one per product and size, with a separate Delivery line, total, deposit, paid (verified payments), outstanding, and Malaysian dates. Shop details come from `config/tailorease.php` `shop` (`SHOP_NAME`, `SHOP_SSM`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_EMAIL` in `.env`; unset ones are left off the PDFs and read "to be confirmed" on the privacy page, so fill them before going live). The old `/payments/{payment}/receipt` is the customer's uploaded proof of payment, now labelled "View proof of payment". Tests: `tests/Feature/DocumentsTest.php`.

### Email notifications
`Notifier::to()` / `toTailors()` always save the in-app notification, and also email it when called with `mail: true`, through the queued `App\Notifications\OrderUpdate` (subject "Tailor-Ease: {title}", a link to the order). Emailed events: a new or resubmitted order (to tailors), accepted, rejected, ready and completed (to the customer; the production steps in between are in-app only), payment verified and payment rejected, cancellation (to the other side), and new messages (to the other side, at most one email per order and recipient per 15 minutes, using `Cache::add`; for a customer who opted in to WhatsApp the email is held back or delayed, see "WhatsApp chat bridge"). A person who turns off "Email me about my orders" on the profile page (`users.email_notifications`, absent means on) gets no mail but keeps every in-app notification; deleted accounts never get mail. Mail needs the queue worker (`queue:listen` in compose; a production worker is P0-7). In development the mail lands in Mailpit at http://localhost:8025. Tests: `tests/Feature/EmailNotificationsTest.php` (`Notification::fake()` per event).

### Contact and fulfilment
Customers give a `phone` when they register (and can change it, and `organisation`, on the profile page); an older account without a phone is told to add one on the order form (`needsPhone`) and cannot place an order until it does (`StoreOrderRequest::after`). An order has `fulfilment` (`pickup`, the default, or `delivery`) and, for delivery, a required `delivery_address` (pickup stores none). The tailor sets an optional `delivery_fee` (RM, 0 to 1000, delivery orders only) **when accepting**: it is stored as `delivery_fee_sen` and added to `total_sen` and `remaining_balance_sen`; the deposit does not change, so the balance the customer pays includes the fee. Because only a delivery order can take a fee, Incoming sends delivery orders to the order page to accept. The tailor sees phone, organisation, fulfilment, address and fee on the order page (`customerPhone`, `organisation`, `fulfilment`, `deliveryAddress`, `deliveryFee` in `OrderFormatter`) and in the CSV export. Tests: `tests/Feature/ContactAndFulfilmentTest.php`. Demo accounts have phones `0120000001` (tailor) and `0120000002` (customer).

### Cancellation
`POST /orders/{order}/cancel` (`OrderCancellationController`, policy `OrderPolicy::cancel`, throttle `orders`). A **customer** can cancel their own order while it is `pending` or `accepted`, that is before any deposit is verified. The **tailor** can cancel any order that is not `completed`, `rejected` or `cancelled`. `OrderStatus::canCancel()` holds the rule and the server answers 409 where it does not apply; `viewer.canCancel` tells the page whether to show the button. A reason is required and goes into the status history. If payments were already verified, the tailor must choose `settlement`: `refund` (the order records `refund_due_sen` = verified total, to be returned by hand) or `forfeit` (`forfeited_sen` = verified total, kept by the shop); otherwise validation fails. Payments still waiting for verification are rejected with the note "Order cancelled", and an open CHIP purchase is cancelled at CHIP too (`ChipPayments::cancel()`), so a checkout page or counter QR left open cannot be paid afterwards. The other side is notified (tailor notified of a customer cancel; the customer is told the reason and the refund or forfeit of a tailor cancel). Cancelled orders earn no revenue in Reports, are not on the production board, do not block account deletion, and cannot be edited, paid or moved. Refunds are not payment rows, so they never count as money received. There is no refund tooling yet beyond the recorded figure.

### Business Rules
1. Only `pending` orders can be accepted or rejected
2. A tailor can move an order only to the next status: `pending → accepted → deposit_paid → in_production → quality_check → ready → completed`. Reject is allowed only from `pending`. The move from `accepted` to `deposit_paid` is not offered by hand (`updateStatus` answers 422): it happens when a tailor verifies the deposit payment. A balance payment is submitted while the order is `ready`, and verifying it does not change the status. `ready → completed` needs verified payments of at least the order total, or a tailor-written `override_reason` that is stored in the history note. The production board shows `accepted` through `ready` in columns that fit the page. `completed` stays a real status and is listed on All Orders, not on the board.
3. A customer can edit an order while it is `pending` or `rejected` (`OrderStatus::CUSTOMER_CAN_EDIT`), that is until the shop accepts it. A rejected one goes back to `pending`. `Order::revise()` saves an edit of a pending order only while it is still pending in the database, so an edit cannot overwrite an order that the tailor accepted meanwhile; the customer is told and sees the new status. From `accepted` on, quantities change only through a change request (section 14)
4. Deposit rate is per product (`deposit_rate`, 0.5 when null). The order deposit is the sum of each item's subtotal times its own rate, rounded once to a whole sen
5. `remaining_balance_sen = total_sen - deposit_sen`

---

## 9. THE DESIGNER SYSTEM (2D/3D)

### State Management
The designer uses a single React hook: `useDesigner()` in `hooks/use-designer.ts`.

**DesignerState:**
```ts
interface DesignerState {
  elements: DesignElement[];    // All design elements
  selectedId: string | null;    // Currently selected element ID
  shirtColor: string;           // Current shirt color (hex)
  partColors: PartColors;       // { sleeves?, collar? } hex colours that differ from the body (lib/part-colors.ts)
  activeView: ShirtView;        // "front" | "back" | "sleeve_left" | "sleeve_right" | "collar"
  viewMode: ViewMode;           // "2d" | "split" | "3d"
  productType: ProductType;     // "tshirt" | "hoodie" | "polo" | "jersey"
  printZone: PrintZone;         // "front" | "back" | "left_chest" | "sleeve_left" | "sleeve_right"
  history: DesignStep[];        // Undo stack (max 50): elements, shirtColor and partColors together
  historyIndex: number;         // Current position in history
  zoom: number;                 // Canvas zoom (0.25 – 6, on a touch screen 0.25 – 4)
  panX: number;                 // Pan offset X
  panY: number;                 // Pan offset Y
  showGrid: boolean;            // Grid overlay toggle
  snapEnabled: boolean;         // Snap-to-center toggle
  live3dDataUrl: string | null; // Current 2D canvas export for 3D texture
}
```

**Undo** (`lib/design-history.ts`). One step holds the artwork and the colours, so Undo also takes back a colour, a whole style or a background set. One drag, or one series on the same slider, is one step. A text box that is measured again when its font arrives is not a step.

**Unsaved work** (`lib/design-draft.ts`, `hooks/use-design-draft.ts`). An unsaved design is kept in the browser's IndexedDB for 7 days, per person and per design, order or product, and is offered when the same designer link is opened again. A phone's Back gesture cannot be stopped to ask, so keeping the work is the real protection; the Back button asks first.

**Name & number** (`lib/team-kit.ts`). Applying it a second time changes the name and number that are there. On a team order this lettering is the sample: `withPlayer()` swaps in each player for the preview, and `production-export.ts` marks it in the layout SVG (`data-kit`, `data-kit-top`, `data-kit-room`) for the shop's files. See "Team lists" in section 14.

### Element Types
| Type | Interface | Description |
|------|-----------|-------------|
| `text` | `TextElement` | Text with font, size, color, stroke, shadow, alignment, transform |
| `image` | `ImageElement` | Raster image with src |
| `shape` | `ShapeElement` | rect, circle, triangle, star, diamond, hexagon |
| `sticker` | `StickerElement` | SVG from the `stickers` collection, stored on the element as `stickerId` plus `svg`, and drawn as a Konva image. The same pixels are in the canvas export that becomes the 3D shirt texture. |
| `line` | `LineElement` | Vector line with points, stroke, dash |
| `background` | `BackgroundElement` | A full-garment pattern, saved as a recipe (see "Backgrounds"). At most one per design. Its `panels` list says which pieces it prints on. |

### Backgrounds (27 Dec 2026)
The **Background** part (`components/designer/BackgroundChoices.tsx`, thumbnails in `PatternArt.tsx`) covers the garment with one of 12 original patterns: flames, leaves, maze, brush, halftone, shards, speed, contour, camo, hexagon, petals and plain. Code is in `resources/js/lib/backgrounds/`.

- **A recipe, not a picture.** The element stores the pattern id, colours, size, angle, strength, fade, reach, worn amount, side panels and a `seed`. The drawing is made again from those each time and is the same every time, because all randomness comes from the seed ("New arrangement" changes it). `cleanRecipe()` clamps every value, so an old or hand-edited save cannot break the page. It sits in the existing free-form `elements` array: no new field, no migration. Changing a pattern's drawing code changes how saved designs look the next time they are opened, so add a new pattern id for a new look. Orders are safe, because they keep the stored layout SVG.
- **Sleeves.** `sleevePattern` and `sleeveColors` are null while the sleeves follow the body. `recipeFor(recipe, panel)` is the only place that resolves them, and `backgroundShapes()` calls it, so every output agrees. Size, fade, angle and the rest are shared. In the part, a Body / Sleeves switch on the Pattern and Colours tabs says what is being changed; it shows only when the pattern is printed on the sleeves. A ready colour set then changes only the chosen part. Changing a cloth colour never changes pattern colours by itself: "Match the shirt" / "Match the sleeve" (`tonesOf()`) does it on request.
- **Files.** `recipe.ts` (options, limits, defaults), `geometry.ts` (seeded noise, contour lines, path helpers), `patterns.ts` (one drawing function per pattern), `render.ts` (colour, fade, wear, side panels), `colour-sets.ts` (ready colour sets, `TODO(reezal)`).
- **One drawing, every output.** `backgroundShapes()` makes the shapes in millimetres; `paintBackground()` puts them on a canvas (2D stage and 3D atlas) and `backgroundMarkup()` writes them as SVG (shop layout). `paintOrder()` in `element-render.ts` always puts the background first. Shapes are cached apart from colours, so recolouring does not redraw the geometry.
- **Fades are solid colour.** A fade is a gradient from the pattern colour to the cloth colour, never opacity or a mask, so the `.ai` has no soft mask and no embedded picture. A test in `AiExportTest.php` holds this.
- **On the canvas** it is drawn under the guides and cannot be selected, dragged or deleted with the keyboard; it is changed only in its own part. One slider drag is one undo step.
- **3D sleeves.** The mesh is wider than the sleeve tile, so art used to stretch at the tile's edge. When a background is on the sleeves, `ShirtModel` mirrors the tile past its edge (`repeatSleeves`, `intoTile()`); plain and uploaded sleeves behave as before. `OrderFormatter::withDesigns()` sends `designPatternedSleeves` so the order page does the same.
- **Print check** skips the background but warns when text is too close in colour to it.
- **Limits.** The pattern does not line up across seams. An uploaded full design covers the background, and the part says so. File size and build time grow with small size plus a heavy worn look: a normal layout SVG is 0.1 to 1.9 MB, and an extreme one about 6 to 7 MB.
- Screenshots: `docs/redesign/backgrounds/`. Tests: `lib/backgrounds/backgrounds.test.ts`, `DesignerSaveTest.php`, `AiExportTest.php`.

### Canvas Architecture
- **2D Canvas:** React Konva stage sized to the active pattern piece from `public/templates/<garment>.json`, so a sleeve is wide and a collar is shallow. Pieces are Front, Back, Left sleeve, Right sleeve, and Collar when the garment has one. Pieces are no longer a strip: the **Front art**, **Back art** and **Sleeve art** parts pick the piece (a Left / Right switch for sleeves) and show the canvas; zoom is three small buttons on the stage. `PieceStrip`, `ContextBar` and `LeftSidebar` were deleted on 6 Dec 2026, so the grid, snap, zone-overlay and cut-line toggles no longer have buttons (the grid and snap stay in the hook, guides are off and the cut line is on). The studio opens on the Style part with the 3D shirt; art parts open the 2D canvas, and "On the shirt" returns to 3D.
  - The stage is the media box in millimetres, drawn at `fit × zoom` pixels per millimetre (so it stays sharp when zoomed). A red edge is the bleed. The pattern outline is the cut, filled with the shirt colour. A dashed blue inset is the safe area, a dotted line is the centre line, and NECK / HEM or SHOULDER / CUFF labels orient each piece. The workspace behind it is lighter for dark shirts and darker for pale ones. "Cut line" dims everything outside the outline (artwork there prints but is cut away). Rulers are in millimetres with a live cursor marker; the status bar shows the cursor, or X / Y / W / H / angle while you drag or resize.
  - Elements are stored in millimetres on their piece (`units: "mm"`) with x, y, width, height as the unrotated box. **Every element turns and flips about its centre**, on the canvas, in the atlas, and in the SVG. Older saves (stage pixels, top-left pivot, or the shared `panel: "sleeve"`) are converted by `legacyToMm` / `pieceIdOf` when the pattern loads, keeping the same picture.
  - Smart snapping while dragging: the dragged box's left / centre / right and top / middle / bottom snap to the safe-area edges, the piece centre, and other layers on the piece, within 7 screen pixels, with magenta guide lines. Rotation snaps every 45°. Resize handles: corners keep proportions for images, stickers, and text (Shift frees them); side handles change a text box's width; a line has only its end handles.
  - Zoom 25%–600%: toolbar, `+` / `−`, or Ctrl + wheel at the pointer. Pan with Space + drag, middle mouse, or the scrollbars. Ctrl+0 fits.
  - On a touch screen one finger scrolls a zoomed piece and two fingers zoom it; the limit is 400% and the pixel ratio is lowered when needed, because Safari leaves a canvas of more than 16 million pixels blank (`lib/canvas-zoom.ts`). Handles are as large as a fingertip, and a small layer keeps only the handles that do not touch each other.
  - Double-click text to edit it in place. The box height always follows the wrapped lines. An emptied text box is not saved (`DesignController::withoutEmptyText`): Laravel turns its `''` into null, and the canvas cannot draw that.
  - "Zones" shows placement zones for the piece (`lib/placement-zones.ts`): left / right / center chest, full / lower front, upper / center / full / lower back, sleeve badge, cuff band, full sleeve, and the collar band. "Left" is the wearer's left (the right side of the front piece). The properties panel's **Place in zone** chips fit the selected layer into a zone, centred, and hovering a chip outlines the zone on the canvas.
  - **Copy to piece** puts a copy of a layer on another piece. Between the two sleeves the position is mirrored. Ctrl+C / Ctrl+V also copy across pieces. Loading a preset template replaces only the front piece; the other pieces keep their artwork.
  - Optional 20 mm grid. The property sidebar edits position, size, rotation, opacity, type (font, bold, italic, underline, alignment, letter spacing, leading, stroke, shadow), shapes (fill or none, stroke, corner radius), and lines (colour, width, solid / dashed / dotted, ends). Image and sticker width and height stay in proportion.
  - Shapes: rectangle, circle, triangle, diamond, hexagon, star, plus lines. Their outlines come from `shapePolygon` in `lib/element-render.ts`, shared by all three renderers.
  - Fonts: Inter, Poppins, Montserrat, Oswald, Playfair Display, Bebas Neue, Roboto, and Open Sans are loaded by the Vite font plugin (`designerFonts` in `vite.config.ts`, not preloaded). `ensureFonts` (`lib/designer-fonts.ts`) waits for them before the canvas, the atlas, or the SVG measures text.

- **One layout, three renderers:** `lib/element-render.ts` holds the line breaks (`layoutText`), shape outlines, and pivots. The Konva canvas, the atlas painter (`lib/designer-atlas.ts`), and the shop SVG (`lib/production-export.ts`) all use it, so wrapped text, stroke, letter spacing, line height, shadow, dashes, flips, and rotation match between the screen, the 3D shirt, and the print file.

- **3D View:** React Three Fiber + Drei
  - Uses `ShirtModel` component (3D mesh). Each view clones the GLB scene and its materials before writing, so collar color and the print do not stick to the cached model.
  - Meshes whose names match placket, button, or lining get a solid trim material and no texture. A collar mesh uses the collar panel when one is passed, and otherwise uses the trim color. A mesh named `Plane` is a Blender helper and is not drawn. Every other mesh gets the print.
  - `layout="full"` (a single picture that is not a print sheet) keeps the GLB's own UVs. `layout="sheet"` paints a front-left / back-right frame, and with `mapSleeves` the bottom half is the sleeves. `/print-lab` still uses the older front/back frame. Front-facing triangles read the left half and back-facing triangles read the right half, mirrored. Pattern outlines come from `public/templates/<garment>.json` (front, back, both sleeves, and a collar when the garment has one). They are nominal size M shapes, not a graded sewing block and not a trace of the mesh. On that test page, drag and per-panel scale move the picture. Points on the front and back outlines slide nearby pixels and leave the outline where it is. The shirt is given that painted frame with `fit` scale 1, offset 0, and crop off. “Start from the drawing, not the white margin” only changes which source pixels first fill the front and back frames, then the placement resets. A collar mesh reads the collar panel. With `mapSleeves`, each mesh named `FABRIC 2` reads the sleeve tile for its side of the shirt. Without that flag, sleeve regions of the body mesh can be tinted from the sleeve panels. Placket, buttons, and lining stay a solid trim color. Print meshes use white as `material.color` so the shirt color does not tint a full-color print.
  - `production-export.ts` writes an Illustrator SVG in millimetres: every panel on one sheet, with the artwork running out to a **bleed edge that follows the garment's shape** (the template outline pushed out by the panel's `bleedMm`, 10 mm, by `bleedPath()` in `lib/outline-geometry.ts`; a `clip-path` on the `-print` group), that edge drawn as a black `-template` line, the real cut as a red dashed `-cut` line, and a blue `-safe` inset, plus one SVG per panel. This copies how the shop's own files look (see `docs/references illustrator file/FestkonCrewJersey-print.ai`: art to the pattern edge, red dashed cut line inside it). The cloth colour rectangle runs `bleedMm` past the panel box so a piece that touches the box edge still has bleed, and each panel `<svg>` has `overflow="visible"`. The order form does not show the editor. Submitting a picture builds that layout in the background. Saving in the designer stores the same kind of SVG on the design, and the order uses it when that design is selected. An uploaded AI, PDF, EPS, or SVG is kept as the shop file and is not cut into new panels. Its preview finds the separate pieces on the page. The panel with the deeper neck curve is the front; the flatter panel is the back. A piece with a domed shoulder cap is a sleeve, on whichever page it is drawn. It keeps its own proportions: the tile is cropped to the area inside the cut line and the preview stores its width-to-height ratio. The body panel keeps its real shape, including the curved armhole and the side stripe, and is not stretched into a rectangle. **Pieces are registered to the product's pattern (7 Dec 2026).** `composeSheetPreview(url, onProgress, template)` gets the product's `GarmentTemplate` from `OrderForm` (`loadGarmentTemplate(modelPath)`); `placeInPanel()` in `print-sheet.ts` lays the part inside each piece's cut line into the tile where that template panel's outline sits (the tile is the panel's whole millimetre box, exactly as `composeDesignerPreview` does), and the colour beside it carries on into the rest of the tile. Neck, shoulders and hem therefore land where the GLB expects them, and the sleeve aspect remembered for the atlas is the template's. With no template (no model path, or the template did not load) the cut part is stretched to the tile as before. Checked with the Festkon reference file: the hem and side edges on the 3D shirt are crisp where they used to be smeared (`docs/redesign/ai-labels/upload-*`). Only the art inside the cut line is shown on the shirt. What lies outside the line (page white, the line itself, the bleed) is replaced by the colour of the nearest art inside it, so no white or line reaches the hem or a seam. A solid line of any colour is traced, including where it curves in at the neck, armhole, and hem. A mark inside that line, such as a chest logo, stays. A dashed line uses the strong ring just inside the outer edge and is trimmed further in so the dashes do not show. White page and the colour outside the line are bleed: they are printed on the shop file and cut away, so they are not drawn on the mockup. A single picture, with no separate sleeve piece, stays on the GLB UVs.
  - **`.ai` for the machine.** `App\Support\AiExport` turns the stored layout SVG into a PDF-compatible `.ai` (PDF 1.6 with named optional-content layers, the way Illustrator saves). `layers()` splits the SVG by group id suffix: `-print` is ARTWORK, `-template` (the bleed edge, black) is TEMPLATE, `-cut` (red dashed) is FINAL OUTPUT, `-safe` is GUIDES (hidden by default), and the panel labels plus the order number, product and sizes are INFO. Layouts saved before 6 Dec 2026 used `-outline` (the black cut line) and `-bleed` (a red box round the sheet); those names still map to TEMPLATE and FINAL OUTPUT. **The bleed edge is applied as a PDF clip, not in the SVG:** librsvg cuts the bottom off lettering that sits inside a `clip-path`, so `layers()` strips `clip-path` from the artwork and `AiExport::edges()` reads each clip polygon (in page millimetres) for `LayeredPdf::clipTo()` / `endClip()` around the artwork. Only straight-line (M, L, Z) edges are read, which is all `bleedPath()` writes. Each of the four drawn layers goes through `rsvg-convert -f pdf` and Ghostscript `pdfwrite -dNoOutputFonts` (with `-dWriteObjStms=false -dWriteXRefStm=false`, because newer Ghostscript otherwise writes compressed indexes that the free FPDI parser cannot read; the artwork's lettering becomes outlines; pictures are not downsampled), and `LayeredPdf` (FPDI + FPDF) places them on one page in the layout's millimetres, so 1 mm is 1 mm. The INFO layer is not drawn that way: `AiExport::merge()` writes it as **live Helvetica text** (the PDF built-in font, not embedded, so nothing to install) from `labels()` (the panel names, read from the layout) plus the order number (bold) and product lines, which sit in a strip added above the layout (the page grows by it; text is sized to 2.5% of the page width, about 27 mm on a 1100 mm sheet). The layout's panel label is now 24 mm in a 36 mm strip (`LABEL_SIZE`, `LABEL_BAND` in `production-export.ts`; it was 5 mm in 8 mm); layouts saved before 6 Dec 2026 keep the small label until the design is saved again. `rsvg-convert` finds the designer fonts through a fontconfig file that points at `resources/fonts` (the eight OFL families, about 7 MB, server only), not the system fonts. Colour stays RGB. Reference files in `docs/references illustrator file/` are Illustrator exports of real club jerseys; layer names and colours here are modelled on them and are `TODO(reezal)`. The route is `GET /orders/{order}/print.ai` (`orders.ai`, tailor only, throttled 20 a minute): the file is built per request from `design_layout_svg_path` or `design_print_path`, nothing is stored, and a failure redirects back with an error toast. Order page links: "Download .ai (Illustrator)" under Print file (tailor only). Tests: `tests/Feature/AiExportTest.php`, `AiDownloadTest.php`, `ImportedArtworkTest.php`.
  - **Imported artwork prints from the customer's own file (27 Dec 2026).** The designer shows light pictures of an uploaded file; the `.ai` puts the real pages back. `production-export.ts` writes each picture's `origin` on its `<image>` as `data-original="page x y width height mirror"` and `data-original-clip="x,y x,y ..."`. `App\Support\ImportedArtwork::split()` cuts the ARTWORK layer into drawings at those pictures, so what the customer added above the imported art stays above it, and works out the matrix that lays the page on the piece. `AiExport::originalPdf()` runs the file through Ghostscript `pdfwrite` (an SVG through `rsvg-convert` first), which turns its lettering into outlines and keeps everything else vector; It works on a copy in its temporary folder: Ubuntu 26.04 (also GitHub's runners) has an AppArmor profile that stops Ghostscript reading an `.ai` anywhere else in a home folder. `-dPDFSTOPONERROR` is needed because a broken PDF otherwise comes out as a blank page and counts as a success. `placeOriginals()` then places the page, cut to the piece, by its **media box**, because the previews are drawn from that box. The picture stays under the page, because outside the cut line it carries the cloth colour into the bleed. White paper goes between the two (`LayeredPdf::layPaper()`, 0.5 mm inside the edge so no pale hairline shows), otherwise the soft picture shows around sharp art on bare white cloth. A picture from an SVG is see-through, so it is left out and the cloth shows instead. When the original is missing, cannot be read or lacks the page, or the picture was made see-through in the designer, the preview picture is printed and the INFO layer says "Preview quality only: print the imported artwork from the customer's original file." The designer's own SVG, PNG and JPG exports still hold the preview picture.
  - A sheet order stores the original image, `design_doc`, the front/back `design_edit`, the painted frame on `design_file_path`, the model path, the layout SVG, and the per-panel SVGs. Reopening the order paints from the original plus `design_doc` (or `design_edit` on older orders). The draft also sits in IndexedDB. An AI, PDF, EPS, or SVG upload is stored on `design_vector_path` and is the file the shop should print. `POST /designs/rasterize` (Ghostscript, Poppler, or librsvg in the app image) makes a PNG so that file can still be placed in the editor and on the mockup. If the server cannot read it, an SVG can still be rasterized in the browser; other vector types stay as a download without a mockup.
  - A mesh whose center is more than twice the main garment's size away from that garment is removed before centering. That hid an experimental export whose `Button_2` was at scale 100, outside the shirt, and the centering box followed it.
  - `OrbitControls` for interaction
  - The studio viewer loads an environment map. The order-form viewer uses the scene lights, so a failed environment download does not take down the form.
  - `CameraController` for front/back animation
  - The designer does not snapshot the canvas onto the model. `composeDesignerPreview` paints each panel from its elements, in the same millimetres as the shop SVG, into the upload atlas: front top-left, back top-right, left sleeve bottom-left, right sleeve bottom-right. The studio viewer uses `layout="sheet"` and `mapSleeves`. A collar panel is a separate texture on the collar mesh. Trim uses the shirt color. The panel buttons show those panel paintings.

### Design Flow
1. User opens designer from the OrderForm Artwork card (same tab; see Designer Save Flow)
2. `DesignerPage` loads, reads `?id=` (order ID) and `?name=` params (the old `?campaign=` is still read as a fallback)
3. `useDesigner()` initializes state (default: dark shirt, front view, 2D mode)
4. User adds elements via left sidebar tools
5. Each mutation pushes to history stack (max 50 entries)
6. On element, color, or garment changes, `sync3dTexture()` rebuilds the print atlas and updates the 3D shirt
7. Save posts the element JSON, `preview_layout: sheet`, the atlas JPEG, and the panel SVG to `POST /designs`. The files are stored on the private `local` disk (`StoredFile::put()`) and served through `FileController`. The browser returns to the `return` path with `?design={id}`.
8. Submitting the order stores `design_id` and copies the atlas onto `design_file_path`. The order form shows that atlas with `layout="sheet"` and `mapSleeves`, and rebuilds it from the elements so the collar panel is included. An uploaded vector still takes the preview instead.

### Templates
**Styles (6 Dec 2026).** The Style part offers twelve whole looks from `lib/studio-templates.ts` (since 27 Dec 2026 first Inferno, Rival, Circuit and Garden, which use a background, then Clean, Bold, Retro, Sporty, Varsity, Club, Night, Sunset). `buildLook(spec, garmentTemplate)` returns a body colour, sleeve and collar colours and millimetre elements placed from each piece's safe area, so one spec fits any garment (pieces the garment lacks are skipped). `useDesigner().applyLook` swaps colours and artwork at once; one undo brings both back. The wording ("TEAM NAME", "10") and the colourways are neutral placeholders, `TODO(reezal)`. Every look was run through the print check on all eight garments with no warnings (chest and badge sit below the neckline, bands sit below the armholes, cuff stripes are inset). The print check reads each piece's own colour (`inspect(..., partColors)`), and Escape closes it. Screenshots: `docs/redesign/designer-parts/`. Tests: `lib/studio-templates.test.ts` (every look stays inside every piece for three garments). **Per-part colour:** `lib/part-colors.ts` (`panelColor`, `cleanPartColors`) maps front/back to the body colour, both sleeves to `partColors.sleeves` and the collar to `partColors.collar`; the atlas (`composeDesignerPreview`), the shop SVG (`buildElementLayoutSvg`) and the 2D canvas fill read it, and `/designs` stores `part_colors`.

Older presets (`esports`, `varsity`, `cyberpunk`, `vintage`) still exist in `loadFullTemplate` in the hook but no screen calls them.

### Image Filters
- `removeBackground()`: makes the plain colour around a logo see-through (`lib/cut-out.ts`). It starts at the border and stops at the logo, so the same colour inside the logo stays; pressing it again clears that too. A picture that is see-through already, or a photo, is left as it is and the toast says why
- `applyVintageDistress()` — applies vintage/distress filter

### Keyboard Shortcuts
| Shortcut | Action |
|----------|--------|
| Ctrl/Cmd + Z | Undo (keeps the selection) |
| Ctrl/Cmd + Y / Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + S | Save the design (ignored while a save is running or the canvas is empty) |
| Ctrl/Cmd + G | Toggle grid |
| Ctrl/Cmd + 0 | Fit to window |
| `+` / `−` | Zoom in / out |
| Ctrl/Cmd + wheel | Zoom at the pointer |
| Space + drag, middle mouse | Pan |
| Tab / Shift + Tab | Next / previous layer on this piece (from the canvas only) |
| Ctrl/Cmd + A | Select the top layer on this piece |
| Alt + 1 to 5 | Jump to a piece |
| Ctrl/Cmd + C / V | Copy / paste a layer, onto any piece |
| Delete/Backspace | Delete selected |
| Ctrl/Cmd + D | Duplicate |
| Shift + H / Shift + V | Flip horizontal / vertical |
| Arrow keys | Nudge (1 mm, Shift = 10 mm) |
| Double-click text | Edit in place (Enter commits, Shift + Enter new line, Esc cancels) |
| Escape | Deselect |
| ? | Show the shortcut list |

Typing in a field never triggers a shortcut.

### Designer CSS
- Separate stylesheet: `resources/css/designer.css`
- The `--ds-*` variables live on `.designer-root` and are mapped to the site tokens with `color-mix`, so the studio follows the site's light and dark themes (it used to be always dark, which is why it looked broken in dark mode). `--shade` is an `r,g,b` triple used as `rgba(var(--shade), a)`.
- The new bars and panels use Tailwind with semantic tokens only (`bg-card`, `bg-secondary`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-brass`, `text-late`, `text-you`, `text-done`). Do not use raw slate/indigo classes in the studio: `app.css` remaps them to theme tokens, so they change meaning between light and dark.
- `designer.css` still styles the top bar, the rail and the toast (`designer-` and `ds-` classes). Some old classes there are now unused (`.view-toggle`, `.zoom-toolbar*`, `.canvas-hints`, `.sticker-*`); remove them when next in the file.

---

## 10. ROUTING & NAVIGATION

### Laravel Routes (`routes/web.php`)
```php
// Public
Route::get('/', [ProductController::class, 'home'])->name('home');

// Authenticated + Verified
Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', [OrderController::class, 'dashboard'])->name('dashboard');
    Route::get('catalog', [ProductController::class, 'catalog'])->name('catalog');
    Route::get('my-orders', [OrderController::class, 'myOrders'])->name('my-orders');
    Route::get('notifications', [NotificationController::class, 'index'])->name('notifications');
    
    // Tailor-only (enforced in controller)
    Route::get('incoming', [TailorOrderController::class, 'incoming'])->name('incoming');
    Route::post('incoming/{order}/accept', ...)->name('incoming.accept');
    Route::post('incoming/{order}/reject', ...)->name('incoming.reject');
    Route::get('all-orders', [TailorOrderController::class, 'allOrders'])->name('all-orders');
    Route::post('all-orders/{order}/status', ...)->name('all-orders.update-status');
    Route::get('all-orders/export', ...)->name('all-orders.export');
    Route::get('kanban', [TailorOrderController::class, 'kanban'])->name('kanban');
    Route::get('manage-catalog', [ProductController::class, 'manage'])->name('manage-catalog');
    Route::get('calendar', [CalendarController::class, 'index'])->name('calendar');
    Route::get('reports', [ReportController::class, 'index'])->name('reports');
    Route::get('tailor/dashboard', [TailorOrderController::class, 'dashboard'])->name('tailor.dashboard');
    
    // Orders
    Route::get('order-form', [OrderController::class, 'create'])->name('order-form');
    Route::post('orders', [OrderController::class, 'store'])->name('orders.store');
    Route::get('orders/{order}/edit', [OrderController::class, 'edit'])->name('orders.edit');
    Route::put('orders/{order}', [OrderController::class, 'update'])->name('orders.update');
    Route::get('order-tracking/{order}', [OrderController::class, 'show'])->name('order-tracking');
    
    // Payments (customer submits, tailor verifies)
    Route::get('orders/{order}/checkout', [PaymentController::class, 'checkout'])->name('orders.checkout');
    Route::post('orders/{order}/payments', [PaymentController::class, 'store'])->name('orders.payments.store');
    Route::post('orders/{order}/payments/chip', [PaymentController::class, 'chip'])->name('orders.payments.chip');           // start an online payment
    Route::get('orders/{order}/payments/chip-return', [PaymentController::class, 'chipReturn'])->name('orders.payments.chip-return');
    Route::post('orders/{order}/payments/chip-cancel', [PaymentController::class, 'chipCancel'])->name('orders.payments.chip-cancel');
    // public, outside auth and CSRF: Route::post('chip/callback', ChipCallbackController::class)->name('chip.callback');
    // public, outside auth and CSRF, shared secret in ?token=: Route::post('whatsapp/webhook', WhatsAppWebhookController::class)->name('whatsapp.webhook');
    Route::get('orders/{order}/payment-success', [PaymentController::class, 'success'])->name('orders.payment-success');
    Route::get('orders/{order}/payment-failed', [PaymentController::class, 'failed'])->name('orders.payment-failed');
    Route::get('payments/{payment}/receipt', [PaymentController::class, 'receipt'])->name('payments.receipt');
    Route::post('orders/{order}/messages', [MessageController::class, 'store'])->name('orders.messages.store');
    // tailor group: POST payments/{payment}/verify and payments/{payment}/reject
    
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');
});

    // tailor group: GET orders/{order}/print.ai (AiExport, built per request)
    // tailor group: GET orders/{order}/players/{line}/{player}/print.ai  orders.players.ai (one player's file)

    // Collection and delivery (section 14)
    // public:  GET  pay/done                              pay.done
    // customer: POST orders/{order}/received              orders.received
    // tailor:  POST collect                               collect              (30/min)
    // tailor:  POST orders/{order}/dispatch               orders.dispatch      (20/min)
    // tailor:  POST orders/{order}/payments/qr            payments.qr          (20/min, shared with cancel)
    // tailor:  POST orders/{order}/payments/qr/check      payments.qr-check    (60/min)
    // tailor:  POST orders/{order}/payments/qr/cancel     payments.qr-cancel

// Designer (separate middleware group, no verified required)
Route::get('designer', [DesignController::class, 'editor'])->name('designerPage');
Route::post('designs', [DesignController::class, 'store'])->name('designs.store');

// Settings (from routes/settings.php)
// Profile, Security, Appearance routes
```

### Frontend Routes (Wayfinder)
Generated in `resources/js/routes/index.ts` via `@laravel/vite-plugin-wayfinder`.
Each route exports: `routeName()`, `routeName.url()`, `routeName.get()`, `routeName.post()`, etc.
Form variants are enabled: `routeName.form` provides Inertia form helpers.

### Navigation Pattern
- **Main app:** Each screen is its own URL. The sidebar and page links call `router.visit()`.
- **Designer page:** Same-tab visit to `/designer?name=...&return=...&design=...`. Save redirects back to `return` with the design id.
- **Checkout:** `/orders/{order}/checkout`, then `/orders/{order}/payment-success` or `/orders/{order}/payment-failed`.

---

## 11. DATA FLOW: REQUEST → RESPONSE

### Typical Order Placement Flow
```
1. Customer visits /catalog
   → Inertia renders ApparelCatalog with auth props

2. Customer clicks "Order Now" on a product
   → navigate("order-form") sets selectedProduct
   → OrderForm renders with product prop

3. Customer fills sizes, due date, uploads design
   → All state is local React state
   → No API calls until submit

4. Customer clicks "Submit Order Request"
   → router.post('/orders', payload)
   → Payload includes:
      - items: [{ product_id, sizes }] (what the customer chose; no prices)
      - order_name, due_date, notes, design_id and any design files

5. Laravel receives POST /orders
   → StoreOrderRequest validates, OrderPricing prices the items from the catalog
   → OrderController::store()
   → Sets customer_id = Auth::id(), status = 'pending'
   → Order::create($validated)
   → Redirects to /my-orders with success flash

6. Inertia processes redirect
   → CustomerDashboard renders with "my-orders" view
   → usePage().props.orders contains the new order
```

### Designer Save Flow
```
1. OrderForm "Design it in the studio" (OpenDesignerButton)
   → onBeforeOpen: writes the unfinished form (name, notes, due date, trim colour, products and sizes) to
     sessionStorage and any uploaded file to IndexedDB (lib/order-draft.ts, scope `new` or `edit:<orderId>`)
   → router.visit('/designer?name=<product>&model=<glb>&return=<path>[&order=][&design=][&raster=&original=&trim=]')
     `raster` holds every drawn page of an uploaded file, joined with commas (`pagesParam`). Repeating the key loses
     pages, because PHP keeps only the last one. `trim` is the collar colour picked on the form.
     `return` is built by OrderForm (`/order-form?product=<id>` or `/orders/<id>/edit`), never copied from the address bar.

2. DesignerPage reads those params. `model` fixes the garment: the Topbar shows the product name instead of the
   type switcher, and the type starts as polo/jersey/t-shirt from the model (productTypeForModel).

3. Save Design → POST /designs → redirect to `<return>?design=<id>`.
   Back → history.back() to the form, which restores the draft.

4. OrderForm remounts with the `design` prop. The draft is read once, then cleared; a notice says what was kept.
   An uploaded file comes back from IndexedDB unless a new design replaced it.
```

### Tailor Order Management Flow
```
1. Tailor visits /incoming
   → TailorOrderController::incoming()
   → Ensures role === 'tailor'
   → Fetches pending orders with customer relationship
   → formatOrder() normalizes data
   → Renders IncomingOrders with orders prop

2. Tailor clicks "Accept"
   → router.post('/incoming/{id}/accept')
   → Status → 'accepted'
   → Order removed from incoming list (frontend filter)

3. Tailor clicks "Reject"
   → Opens modal with reason options
   → router.post('/incoming/{id}/reject', { reason })
   → Status → 'rejected', reason stored in rejection_reason and the history entry

4. Tailor visits /all-orders
   → Can update status via dropdown + "Update Status" button
   → router.post('/all-orders/{id}/status', { status })
```

---

## 12. SHARED PROPS & STATE MANAGEMENT

### Inertia Shared Props (every page gets these)
```ts
{
  name: string;              // App name from config
  auth: {
    user: User | null;       // Authenticated user or null
  };
  sidebarOpen: boolean;      // Sidebar collapsed state from cookie
  // Plus any flashes, errors, etc. from session
}
```

### Flash Messages
- `Inertia::flash('toast', ['type' => ..., 'message' => ...])` and `->with('success', '...')` (shared as `successMessage`) both show as a toast on the next page (`hooks/use-flash-toast.ts`, Sonner in `app.tsx`).
- **A refused action never replaces the page.** For an Inertia request that is not a GET, `ErrorPage::refusal()` turns 409, 419, 422 and 429 into a redirect back with an error toast and `errors.refused`. The page reloads with the latest facts, and a form sees a failure, so it keeps what was typed. A second tap, a tab left open and a rate limit all end there. Throw the exception with a message a person can read; do not catch it in the controller for this. JSON requests and page visits keep their status code.

### Client-Side State
- **No global state manager** (no Redux, no Zustand, no Context API for app state)
- State is localized to each page component
- `CustomerDashboard` holds the master `view` state and passes it down
- `OrderForm` holds all form state locally
- Designer state is encapsulated in `useDesigner()` hook

---

## 13. API CONTRACTS: INERTIA SHARED DATA

### Page Props Contracts

#### OrderController::formatOrder() → Used by dashboard, my-orders, order-tracking
```ts
{
  id: string;
  product: string;           // Single product name or comma-separated multi-product
  customer_name: string;
  customer_email: string;
  quantity: number;
  size: string;              // Human-readable size breakdown
  total: number;
  deposit: number;
  due_date: string;          // YYYY-MM-DD
  deliveryDate: string;      // e.g. "28 Jun 2026"
  date: string;              // e.g. "28 May 2026"
  status: string;
  notes: string | null;
  hasDesign: boolean;
  items: any[] | null;       // Multi-product items array
}
```
Customer pages (`OrderFormatter::forCustomer`) also get `productId: string`, and `OrderController` adds `modelPath: string | null` through `withModels()`. Dashboard and My orders also get `designColor` and `designSheet` through `OrderFormatter::withDesigns()`, so a 3D still can use the shirt colour and treat a studio preview as a print sheet. `designPreview` and `designVectorRaster` are already on the formatted order; the card uses them only as the texture for that still.

#### TailorOrderController::formatOrder() → Used by tailor pages
```ts
{
  id: string;
  customer: string;
  customerEmail: string;
  avatar: string;            // Two-letter initials
  product: string;
  productId: string;
  size: string;
  quantity: number;
  total: number;
  deposit: number;
  remaining: number;
  deliveryDate: string;      // YYYY-MM-DD
  date: string;              // e.g. "2 Jun 2026"
  status: string;
  notes: string | null;
  hasDesign: boolean;
}
```

---

## 14. KEY BUSINESS LOGIC

### Who can act on an order
`OrderController::show` passes a `viewer` object. A tailor looking at a `pending` order gets Accept and Reject on the order page and on Incoming. Pay Deposit and Pay Balance are only for the customer who owns the order, only at `accepted` and `ready`, and not while a payment of that kind is already pending or verified. The page also gets `payments` and `viewer.canVerifyPayments` (tailors). Edit and resubmit is only for that customer while the order is `pending` or `rejected`. Checkout and submitting a payment return 403 for a tailor, and 404 for another customer. Back from the order page goes to My Orders, Incoming (if the tailor is still reviewing a pending order), or All Orders.

### Messages
The order page thread aligns each bubble to the person viewing it. While that page is open, `usePoll` reloads the `messages`, `order`, `payments` and `viewer` props every 2 seconds and throttles that reload when the tab is in the background. The poll stops when the page unmounts. There is no websocket. A message that came in through WhatsApp carries `via: 'whatsapp'` and shows " · via WhatsApp" next to its time. See "WhatsApp chat bridge" below.

### WhatsApp chat bridge
**Demo only, unofficial.** A tailor's message in the order thread also reaches the customer's WhatsApp, and the customer's WhatsApp reply lands in the same thread. It uses a self-hosted WAHA gateway (`devlikeapro/waha:noweb`, about 3.2 GB, Core tier) logged in with a spare number by scanning a QR code. That breaks WhatsApp's terms, so the number can be banned; it is not wired into `docker-compose.prod.yml` and is not meant for the real shop. Spec and plan: `docs/superpowers/specs/2026-12-06-whatsapp-chat-design.md` and `docs/superpowers/plans/2026-12-06-whatsapp-chat.md`.
- **Switch on.** `.env`: `WHATSAPP_ENABLED`, `WHATSAPP_URL` (`http://waha:3000`), `WHATSAPP_API_KEY` (compose passes it to the gateway as `WAHA_API_KEY`; header `X-Api-Key`), `WHATSAPP_SESSION`, `WHATSAPP_WEBHOOK_SECRET`, `WHATSAPP_EMAIL_FALLBACK_MINUTES` (120); `config/whatsapp.php`. The `waha` service is behind a compose profile: `docker compose --profile whatsapp up -d waha`, then open http://localhost:3000 (user `admin`, password is the API key), start the `default` session and scan the QR with the spare number. If the session shows `FAILED` (QR not scanned in time), restart it from the dashboard. The sessions volume is `tailorease_tailorease_waha`.
- **Consent.** `users.whatsapp_notifications` is a profile checkbox, off by default. Only an opted-in, active customer with a valid Malaysian mobile is `WhatsApp::eligible()`. The privacy page says message text travels through WhatsApp when it is on.
- **Outbound.** `MessageController::store`, tailor branch: if the customer is eligible, the in-app notification is saved without email and `SendWhatsAppMessage` is dispatched with `dispatchAfterResponse()` (right after the HTTP response, not through the queue, so a sleeping or dead worker cannot delay it; only the later `EmailAfterNoReply` uses the queue). The job re-checks eligibility, then sends `Tailor-Ease, order {number}: {body}` through `App\Support\WhatsApp::send()` (POST `/api/sendText`; never throws, returns false on any failure). Sent: `EmailAfterNoReply` is queued with a delay of `WHATSAPP_EMAIL_FALLBACK_MINUTES` and emails (via `Notifier::mail`, same opt-out and 15-minute throttle) only if the customer has written on that order since. Not sent (opted out meanwhile, gateway down or error): the email goes at once. A customer's message goes the other way as well: when the bridge is on and `WHATSAPP_TAILOR_NUMBER` is set (demo: one fixed phone, whichever tailor account is in use; no per-account opt-in), `MessageController::store` dispatches `SendWhatsAppToTailors` (also `dispatchAfterResponse()`), which sends `Tailor-Ease, order {number}: customer wrote: {body}` to that number (logs `whatsapp.tailor_job`). The tailor's in-app notification and email are unchanged. A reply on WhatsApp is not read back; the tailor answers in the order thread. If that number is the gateway's own, it shows up as WhatsApp's "Message yourself" chat.
- **Inbound.** `POST /whatsapp/webhook?token=...` (`WhatsAppWebhookController`, throttle 120/min, CSRF-exempt). 403 unless a secret is configured and the token matches (`hash_equals`); everything else answers 204. `WhatsAppInbox::receive()` takes only WAHA `message` events from a plain `@c.us` chat that are not `fromMe`; the sender must be exactly one opted-in customer whose phone ends with the same 9 digits (`Phone::lastDigits`), else it is dropped (never guessed). The order is the one the tailor last wrote on, else the customer's latest order that is not completed, rejected or cancelled; none means dropped. The reply is saved as a customer message (`channel: whatsapp`, `wa_id`, body cut to 2000; a bare attachment becomes "[Attachment sent on WhatsApp]") and the tailors get the usual message notification and email. A repeated `wa_id` is ignored.
- **Logs.** Every step writes a `whatsapp.*` line to `storage/logs/laravel-*.log` (ids, status codes and the last four digits of a number, never message text or whole numbers): `whatsapp.route` (tailor sent a message: via WhatsApp or not, and `reason`: `bridge_off`, `not_opted_in`, `account_inactive`, `bad_phone`), `whatsapp.job` (`sent`, `email_now` with reason, `gone`), `whatsapp.send` / `whatsapp.send_failed` (gateway status and its error text), `whatsapp.fallback`, `whatsapp.webhook` (every call), `whatsapp.webhook_refused`, `whatsapp.inbound_saved` and `whatsapp.inbound_dropped` (with the drop reason). Read them with `docker compose exec app sh -c 'grep -h whatsapp storage/logs/laravel-*.log | tail -30'`.
- **Queue worker must be alive.** The send is a queued job. If `queue:listen` dies, nothing is sent and no queued email goes out either. This happened (7 Dec): a `queue:work` child "exceeded the timeout of 60 seconds" (the machine slept), the listener exited and `concurrently` left it dead. `docker-compose.yml` now runs `concurrently --restart-tries -1 --restart-after 3000` so a dead process restarts. A stuck queue shows as rows piling up in the `jobs` collection.
- **`@lid` senders.** WhatsApp hides many senders behind an `@lid` id with no phone number (the first real reply, 6 Dec, arrived this way and was dropped as `not_a_phone_chat`). `WhatsAppInbox` now places such a sender by (1) a number in the payload (`_data.key.remoteJidAlt`, `senderPn` or `participantPn`), else (2) `WhatsApp::phoneForLid()`, which calls the gateway's `GET /api/{session}/lids/{lid}` and caches a hit for a day. The docs imply (2) needs the NOWEB store (`config.noweb.store.enabled`, off by default; `GET /api/sessions/default` shows `config: null`); without it the gateway answers 400 and the log shows `whatsapp.lid_lookup` with the gateway's text. A sender nobody can place is dropped as `lid_unresolved` with the shape of the key in the log. The store was turned on for the live session on 6 Dec with `PUT /api/sessions/default` and body `{"name":"default","config":{"noweb":{"store":{"enabled":true,"fullSync":false}}}}` (header `X-Api-Key`); the session restarted in about 5 seconds, stayed logged in (no QR rescan) and the setting survived a container restart. If the sessions volume is ever deleted, repeat that PUT after scanning the QR. **The gateway never learned the mapping, though** (6 Dec: `lids/count` stayed 0; it keeps our messages in a `60…@c.us` chat and the customer's replies in a separate `…@lid` chat, so WhatsApp does not reveal the number to a linked device). So `WhatsAppInbox::customerForLid()` decides in this order: (1) a customer this `@lid` was paired with before (`Cache` key `whatsapp:lid-owner:{sha1 of the lid}`, 180 days); (2) a phone number from the payload or the gateway; (3) the one customer the shop wrote to on WhatsApp in the last 24 hours (`soleRecentCorrespondent()`: tailor messages with `channel = whatsapp`, which `SendWhatsAppMessage` sets once the gateway accepts one). Step 3 is only taken when exactly one customer qualifies and they are still eligible, and the pairing is then remembered, so later replies work after the 24 hours. **Shortcut:** step 3 can attach a stranger's first message to that customer if the stranger writes to the shop number within a day of the shop's message; replace it with a quoted-reply or order-number check before real customers use this. Logs: `whatsapp.lid_paired`, `whatsapp.lid_pairing_skipped` (how many customers were recent).
- **Tests.** `tests/Feature/WhatsAppSettingTest.php`, `WhatsAppOutboundTest.php`, `WhatsAppInboundTest.php`, and a `whatsapp.webhook` row in `AccessMatrixTest.php`.

### Change requests (28 Dec 2026)
A customer asks to change size quantities; nothing on the order changes until the request is approved. Rules are in `App\Support\Amendments`, actions in `OrderAmendmentController`, spec in `docs/superpowers/specs/2026-12-28-order-amendments-design.md`.
- **When.** `accepted` and `deposit_paid` at any time; `in_production` for `config('tailorease.amendment_window_hours')` (48) after the history entry for `in_production`, and only until it moves to `quality_check`. The limit is on sending, not on answering. `pending` and `rejected` orders are still edited directly.
- **What.** Any quantity up or down on the lines already on the order, at the prices stored on the order (`items.*.size_prices`, else `base_price_sen`), never the catalog's. At least one piece per line, 0 to 1000 per size. No new products or design changes. A line with a team list is changed through its list, and a corrected name or number counts as a change even when no quantity moves.
- **Floor.** The new total (delivery fee included) cannot be below money already paid: verified plus pending payments. Checked when sent and again when applied, so a request never creates a refund. While nothing is paid the deposit is recalculated from each line's `deposit_rate`; afterwards it stays (capped at the total). The difference is paid with the balance.
- **Answering.** The tailor approves, rejects with a reason, or approves with a new due date or delivery fee (`awaiting_customer`; the customer accepts or declines, and the tailor can take it back). The customer can withdraw an open request. Cancelling the order closes it.
- **Holding production.** One open request per order (`orders.open_amendment_id`, claimed by a conditional update). While set, `transitionTo()` will not move the order to `in_production` or `quality_check`; `updateStatus` answers with a toast. Paying and verifying the deposit still work.
- **Applying.** The request is claimed with a conditional update on its status, then the order is written with one update that matches the same status and `open_amendment_id`; if that misses, the request is put back. No multi-document transaction (tests already run inside one).
- **Routes.** `POST orders/{order}/amendments` (customer, policy `amend`), `POST amendments/{amendment}/{accept,decline,withdraw}`, and tailor-only `{approve,reject}`. Every step notifies and emails the other side.
- **Pages.** `OrderTracking` gets `amendments`, `amendable` (null unless this person can send one) and `order.changeRequest`; components in `components/orders/ChangeRequest.tsx`. The board card links to the request and hides the held button; `counts.changes` badges "Production board"; `orderCopy` says when the customer must answer. The invoice PDF shows "Amended {date}". Help pages describe it (`TODO(reezal)` to confirm the wording).
- **Tests.** `tests/Feature/OrderAmendmentTest.php` and six rows in `AccessMatrixTest.php`.

### Status History and Transitions
- Every status change goes through `Order::transitionTo($to, ?User $by, ?string $note, array $extra)`. Nothing else writes `status`. It checks the move with `OrderStatus::canTransition()` (one step forward, `pending → rejected`, and `rejected → pending` when the customer resubmits), then runs one update that matches only while the order is still in the status the caller loaded, setting the new status and pushing a history entry together. An illegal move throws `InvalidOrderTransition` (HTTP 422). A second tab or a parallel request throws `StaleOrderTransition` (HTTP 409), writes nothing, and the caller sends no notification, so accepting twice records one entry and one notification.
- `status_history` is an array of `{from, to, at (UTC), by_user_id, by_role, note}`. The order's `creating` hook writes the first entry (`from: null, to: pending, by customer`). Migration `2026_12_05_000003_backfill_status_history` gave older orders a single `system` entry ("Status when history began"); their earlier steps were never recorded, so none are invented.
- Writers: `TailorOrderController::updateStatus`, `accept`, `reject`; `PaymentController::verify` (the deposit payment is claimed with a `pending → verified` update that matches only while it is still pending, then the order moves to `deposit_paid`; if the order cannot move, the claim is undone); `OrderController::update` (a rejected order goes back to `pending` and clears `rejection_reason`; editing a pending order is not a status change).
- Rejecting stores the reason in `rejection_reason` and as the history note. `notes` is never changed.
- Pages get `order.history` (`from`, `to`, `at` as UTC ISO 8601, `by_role`, `note`) and `order.rejectionReason`. `OrderTracking` shows when each step was reached in Malaysia time and the rejection reason, and tailors also see a "Status history" list. `resources/js/lib/datetime.ts` has `formatMyt()` and `formatMytDate()` (`en-MY`, `Asia/Kuala_Lumpur`).

### Payments
- **Customer path.** On an `accepted` order they pay the deposit, on a `ready` order the balance. `POST /orders/{order}/payments` takes `kind`, `method` (`bank_transfer`, `duitnow`, `cash`), `reference` (required unless cash, up to 100 characters) and an optional `receipt` (jpg, png or pdf, up to `config('payment.receipt_max_kb')`, 5120 by default; the type is checked from the file's content). The amount is never the request's: the deposit is the order's `deposit_sen`, and the balance is `total_sen` less the payments already verified (never below zero). When nothing is left to pay, the submit goes to the payment-failed page. The payment is saved as `pending`, the order does not move, and the tailors are notified.
- **One live payment per order and kind.** A second submit while one is pending or verified goes to the payment-failed page. The unique partial index on `payments.active_key` is the real guard against two requests at once; the controller also catches the duplicate-key error, deletes the stored receipt and shows the same page. A rejected payment frees the slot so the customer can submit again.
- **Tailor path.** `POST /payments/{payment}/verify` and `/reject` (tailor group). Both match only a payment that is still `pending`, so a second click is a 409 and changes nothing. Verifying a deposit then runs `Order::transitionTo('deposit_paid', ...)` with the note "Deposit verified". Rejecting needs a reason (stored in `note`, sent to the customer in a notification). Tailors see the Payments card on the order page with a receipt link and Verify and Reject.
- **Cash at the shop.** `POST /orders/{order}/payments/record` (tailor group, `payments.record`) creates a `verified` cash payment at once, with the same amount, stage and one-live-payment rules, and moves the order to `deposit_paid` for a deposit (history note "Deposit received in cash"). The order page offers it as "Record cash received" when `viewer.canRecordCash` is true.
- **Payments to verify.** `GET /payments` (tailor group, `payments.index`, sidebar "Payments to Verify") lists every `pending` payment, oldest first, with the order number and customer, using the same Verify and Reject card as the order page.
- **CHIP online payments** (`App\Support\ChipPayments`; **Last updated** 6 Dec 2026). CHIP Collect (chip-in.asia) is the only online method and is off until `CHIP_BRAND_ID` and `CHIP_SECRET_KEY` are both set (`config/payment.php` `chip`; `ChipPayments::enabled()`); the checkout page gets `chipEnabled` and `chipUrl`, and shows "Pay online" only when it is on. **In this project's dev `.env` both keys are set (CHIP test keys, university project, no real money), so it is on.** Manual methods stay as they were (`config('payment.methods')` is unchanged, so a manual submit can never say `chip`).
  - **Start.** `POST /orders/{order}/payments/chip` (customer, `orders.payments.chip`, throttle `payments`) runs the same stage, amount and one-live-payment checks as a manual submit, saves a `pending` payment with method `chip` and the server's amount, creates a CHIP purchase (`POST {base}/purchases/` with Bearer secret key: `brand_id`, client email, one product priced in sen, `due` = now + 30 min with `due_strict`, `reference` = our payment id, all three redirects to the return route) and answers `Inertia::location(checkout_url)`. If CHIP cannot be reached the pending payment is deleted and the customer lands on the payment-failed page.
  - **Confirm.** CHIP's `success_callback` (`POST /chip/callback`, public, CSRF-exempt in `bootstrap/app.php`, throttled 120 a minute) is only a nudge: `ChipCallbackController` looks the purchase id up and calls `ChipPayments::sync()`, which asks CHIP (`GET purchases/{id}/`) itself. It settles only when the status is `paid`, `cleared` or `settled`, the returned id matches and the product total equals `amount_sen`; so no signature check is needed, and a forged callback can only cause a lookup. Settling claims the payment with one conditional update (`pending` to `verified`, `verified_by` null), moves a deposit's order with `transitionTo('deposit_paid', null, 'Deposit paid online via CHIP')` (history role `system`), and notifies the customer (with email) and the tailors. If the order can no longer move, the payment stays verified (the money is real), the error is logged and the tailors are told. `cancelled`, `expired`, `blocked` or a 404 reject the payment (note says why) and free the slot. `error` is not final: the customer can retry on CHIP's page.
  - **Return.** `GET /orders/{order}/payments/chip-return` (`orders.payments.chip-return`) is every redirect target and also the "I paid, check now" button: it syncs the latest chip payment, then goes to payment-success (verified), payment-failed (rejected) or back to checkout with an info toast (still waiting). Checkout shows an "online payment is not finished" panel with Continue to CHIP, check now, and `POST .../payments/chip-cancel` (drops it locally so the customer can pay another way; it checks CHIP one last time first).
  - **Safety net.** `php artisan chip:sync` (every 5 minutes in `routes/console.php`; `App\Console\Commands\SyncChipPayments`) re-checks chip payments pending for over a minute, covering a missed callback. CHIP rejects a callback URL with a port, so on `localhost:8000` the `success_callback` is left out and the return page and `chip:sync` do the work.
  - **Tailors.** A pending CHIP payment is not in "Payments to verify", the dashboard list or the sidebar badge (`Payment::awaitingTailor()` scope), and `PaymentPolicy::verify` refuses it, so a tailor cannot verify or reject one. The order page shows it as "Waiting for online payment". An order cancellation still rejects pending payments; a CHIP payment that is then paid is not matched, and the tailors are notified ("Online payment needs attention") to refund it in CHIP.
  - **Not built:** refunds (do them in the CHIP dashboard), saved cards, recurring charges, passing CHIP's fee on to the customer.
  - **Untested against the real CHIP.** Field names come from CHIP's published API (price in sen, `checkout_url`, status strings). Try it with a test key before going live; the test card is 4444 3333 2222 1111. Tests: `tests/Feature/ChipPaymentTest.php` (CHIP faked with `Http::fake`).
- **Checkout layout (6 Dec 2026).** `pages/Checkout.tsx`: when CHIP is on, "Pay online" is the large main card and bank transfer, DuitNow and cash sit under a collapsed "Other ways to pay" (open by default when CHIP is off). Each manual method is a tab with copy rows; the cash tab's button reads "Tell the shop I'll pay cash" (it still posts a pending `cash` payment, so nothing changed server-side). The Cancel order button and dialog confirm use the `destructive` colour tokens. `TODO(reezal)`: DuitNow QR image slot in the DuitNow tab.
- **Catalog garment tiles (6 Dec 2026).** Tiles show a pre-rendered poster (`public/garments/poster-*.png`) and swap to live 3D (`Garment3D`) only on mouse hover. Both keep the collar, placket, buttons and lining white (`/collar|placket|button|lining/i`), the same rule as the designer preview in `ShirtModel`, so the fabric takes the cloth colour and the trim does not. If you change a cut's colour in `lib/garments.ts` or a model, the poster must be re-rendered with the same rule (it was done with a throwaway three.js page in headless Chromium).
- **Receipts** are stored on the private `local` disk under `payment-receipts/` with a generated name, and are served only by `GET /payments/{payment}/receipt` to the order's customer or a tailor (anyone else gets 404), with `nosniff` and no caching.
- **Completion.** `TailorOrderController::completionNote()` adds up `verified` payments. Below `total_sen` the request fails with a validation error on `override_reason`; the All Orders panel and the Kanban card then ask for a reason, and the reason is stored in the history note ("Completed without full verified payment (RM x of RM y): ...").
- **Bank details** come from `config/payment.php` and `.env`: `PAYMENT_BANK_NAME`, `PAYMENT_ACCOUNT_NAME`, `PAYMENT_ACCOUNT_NUMBER`, `PAYMENT_DUITNOW_ID`. Unset, the checkout page says "To be confirmed by the shop" and asks the customer to message the shop before sending money, so fill them in before going live.
- **Order lists and the export.** `App\Support\OrderFilters` reads and validates `search` (max 100, matched literally and case-insensitively against number, order name, product name and the customer's name or email), `status`, `from`/`to` (Malaysian days on `created_at`) and `due_before`; an invalid value is a 302 with a session error. All Orders, My Orders and Notifications are paginated 25 to a page (`pagination` = page, lastPage, total, perPage, from, to). The filters live in the URL: `resources/js/lib/list-filters.ts` (`useListFilters`, search debounced 300 ms) and `components/orders/Pagination.tsx`. Incoming Orders and the production board are not paged, as they hold only pending or in-progress orders. The CSV has a UTF-8 BOM, ISO dates (`Y-m-d`, Malaysian time) and one row per product on an order, with unit price and item subtotal on every row and the order's total, deposit, paid (verified payments only), outstanding and delivery fee on the first row only. A cell starting `= + - @` tab or return gets a leading apostrophe (a plain phone number is left alone). Aggregations that read raw collections must pass the connection's session (`['session' => $connection->getSession()]`) or they cannot see rows written inside a test transaction. Tests: `tests/Feature/OrderListsTest.php`.
- **Workload calendar.** `GET /calendar?month=YYYY-MM` (`CalendarController`, tailor group, default the current Malaysian month, bad month is a 302 with a validation error). Lists orders with status pending to ready whose `due_date` falls in the month, with the customer's name; completed, rejected and cancelled orders are left out. `due_date` is a date cast stored as UTC midnight of the calendar day, so the query uses UTC month bounds (as `OrderFilters` does). Sidebar label "Workload". Tests: `WorkloadCalendarTest`, and a `calendar` row in `AccessMatrixTest`. No schema change.
- **Reports.** `GET /reports?from=YYYY-MM-DD&to=YYYY-MM-DD` (default: the six Malaysian months up to today; `to` must not be before `from` and the range is at most 24 months) is built by `App\Support\Reports` with MongoDB aggregations, not by loading orders into PHP. Definitions: **order value** = total of orders placed in the range with status accepted through completed (pending, rejected and cancelled are not value); **collected** = verified payments whose `verified_at` is in the range, whatever happened to the order later (a cancelled order's verified deposit still counts as collected); **outstanding** = for those value orders, total less verified payments, never below zero per order. Orders are bucketed by Malaysian month of `created_at`. Props: `range`, `months` (orders, completed, rejected, cancelled, orderValue, collected, outstanding), `totals` (adds `avgLeadDays`, the mean of last status-history time minus created time over completed orders, or null), `funnel` (every status in order, with counts), `products` (top 20 by value: units, orders, value; orders saved before `items` count as one item). Tests: `tests/Feature/ReportsTest.php` with a hand-checked fixture.
- **Error pages.** `bootstrap/app.php` passes every error response through `App\Support\ErrorPage::for()`, which renders the Inertia page `error` (`resources/js/pages/error.tsx`, no app layout, so it also works when the failed request had no signed-in user) for 403, 404, 419 ("Session expired"), 429, 500 and 503, keeping the status code. The text is fixed in `ErrorPage::PAGES`, never the exception message. It leaves the response alone for requests that want JSON (including `api/*` and ndjson) and for 5xx while `APP_DEBUG` is on, so developers keep the debug page. Business-rule refusals that a person can hit in the UI (a tailor's status change that is not allowed, accepting or rejecting an order already decided, editing an order that has moved on) are not errors any more: they redirect back with an error toast (`Inertia::flash('toast', ['type' => 'error', ...])`, shown by `use-flash-toast`). Every other 409, 419, 422 and 429 of an Inertia form or button takes the same way through `ErrorPage::refusal()` (section 12). The home link of the error page is the dashboard for a signed-in person and the landing page for everyone else. Tests: `tests/Feature/ErrorPagesTest.php`.
- **User management.** Tailor group, `UserManagementController`: `GET /users` (`users.index`; `search` on name or email matched literally, `role`, `verified`; 25 a page; deleted accounts are not listed; sidebar "Users"), `POST users/{user}/role` (`customer` or `tailor` only; there are no other roles), `/disable`, `/enable`, `/verification` (resend the verification email to an unverified user). Refusals redirect back with an error toast: you cannot change your own account here, and a tailor cannot be demoted or disabled when no other tailor can sign in (`User::hasOtherActiveTailor()`, which ignores disabled and deleted tailors). `users.disabled_at` (datetime cast, `User::isDisabled()`): `Fortify::authenticateUsing` in `FortifyServiceProvider` refuses a disabled account with "This account has been disabled. Please contact the shop." only after the right password, so it does not reveal which emails exist; `EnsureAccountIsActive` signs out any open session of a disabled or deleted account on its next request; `Notifier` skips disabled users (in-app for tailors, email for everyone). Tests: `tests/Feature/UserManagementTest.php`, plus five rows in the access matrix.
- **Product page and refund marking (8 Dec 2026).** See "Display text" under the products collection and "Refund paid" under the orders collection in section 4. Routes: `cuts.show` (public) and `orders.refund-paid` (tailor); both have rows in `AccessMatrixTest`. Tests: `ProductPageTest`, two cases at the end of `CancellationTest`. The Manage catalog dialog now shrinks to the screen at 390px (its grid children have `min-w-0`).
- **Help pages and placeholder content (8 Dec 2026).** `GET /help/{page}` (`help`, public, `page` is one of faq, terms, refunds, size-guide, visit) renders `pages/Info.tsx`. All wording, the address, phone, email and opening hours live in `resources/js/content/shop.ts`. The address is the one the owner gave (28 Dec 2026). The rest is **made-up placeholders the user asked for, `TODO(reezal)`**: replace them there. The placeholder phone has seven digits after 011, where a real number has eight, and the email is on the project's own domain, so neither can reach a stranger. It is the same address as the live server's `SHOP_EMAIL`; change both together. The footer on `welcome.tsx` links to them. Placeholder product facts (fabric, colours, lead time, minimum order) are in `ProductSeeder`, which never overwrites a value the tailor has typed. The dev `.env` has placeholder `SHOP_*` values for invoices and receipts, also `TODO(reezal)`. Tests: `ProductPageTest` (help pages), a row in `AccessMatrixTest`.
- **Estimator, refunds list, mail theme (8 Dec 2026).** The product page has a "Quick price estimate" (quantity per size, total and deposit, computed in whole sen from the displayed price and surcharges; the server still prices the real order). `TailorOrderController::dashboard` adds `refunds` (cancelled orders with `refund_due_sen` > 0 and no `refunded_at`), shown as "Refunds to send" with a "Mark as sent" button that posts to `orders.refund-paid`. Mail uses the published Laravel theme in `resources/views/vendor/mail` (navy buttons and headings, brass rule under the shop name, shop logo above the name; excluded from Prettier). Users, Pagination and PaymentsCard buttons use `btn-secondary`; `OrderForm` no longer uses the legacy indigo or amber classes. **CHIP was run against the sandbox on 8 Dec 2026:** Pay online, CHIP's test checkout, "Test Success", return to `payment-success`, payment verified and order moved to deposit_paid. The failure path is covered by `ChipPaymentTest` only.
- **Catalog lifecycle.** A product is archived, never deleted: `POST products/{product}/archive` and `/restore` (tailor group) set and clear `products.archived_at`. `Product::available()` (the customer catalog and the order form) excludes archived products, `OrderPricing::quote()` refuses one (so it cannot be ordered, even by a stale form), and Manage Catalog lists it only under "Show archived", marked and with a Restore button. Past orders keep their own copy of the product name and price. The product image is an upload only (`jpg`, `jpeg`, `png`, `webp`, checked by extension and by content, max 4 MB); the free-text image address is gone. A replaced upload is deleted from the public disk, but a picture that ships under `public/products-images/` never is. `model_path` must look like `/models/name.glb`. Tests: `tests/Feature/ProductLifecycleTest.php`.
- **Sizes and surcharges.** Each product has `sizes`, a list of `{code, surcharge_sen, chest}` (1 to 12; code 1 to 6 letters or digits, unique ignoring case, stored upper-case; surcharge RM 0 to 500 per piece; chest is a short fit note). `Product::sizeList()` returns it, or `Product::DEFAULT_SIZES` (XS to XXL, no surcharge) when a product has none, so nothing had to be migrated. `OrderPricing::quote()` accepts only the product's own codes (anything else is a validation error on `items.N.sizes.CODE`), lists every offered size in the item's `sizes` map, prices each piece at base plus that size's surcharge, and stores the per-size unit prices on the item as `size_prices` (so a later change to the product never reprices an order, and invoice lines (`Documents::lines`) show the right unit price for each size). `base_price_sen` stays the base price. The CSV's "Unit price" is the base price; "Item subtotal" is exact. Pages receive `products[].sizes` as `{code, surcharge (RM), chest}`; `resources/js/lib/sizes.ts` (`sizeCodes`, `normalizeSizes(saved, codes)`, `unitPriceFor`, `subtotalSen`) and the order form list the product's own sizes and show each size's own price; Manage Catalog has a sizes editor in the product dialog. Tests: `tests/Feature/ProductSizesTest.php`, `resources/js/lib/sizes.test.ts`.
- Migration `2026_12_05_000004_payment_verification` marks every earlier payment `verified` with method `legacy`, renames `recorded_by` to `submitted_by`, gives the first live payment per order and kind its `active_key`, and creates the unique `active_key` index. Safe to run again. `2026_12_05_000005_payment_indexes` adds `{order_id, status}` and `{status, created_at desc}`. `2026_12_05_000009_add_query_indexes` adds the rest, one per list the app runs: orders `{status, created_at desc}`, `{customer_id, created_at desc}`, `{due_date}` and a text index `orders_search` on `number`, `order_name`, `product_name`; messages `{order_id, created_at}`; notifications `{user_id, audience, created_at desc}` (the bell, read on every page) and `{user_id, audience, read}` (the unread count); products `{available, name}`. `tests/Feature/IndexesTest.php` checks the index keys exist and that `explain` shows IXSCAN, not COLLSCAN, for the main lists.
- Tests: `tests/Feature/PaymentFlowTest.php`. `PaymentFactory` makes a verified deposit; `->pending()`, `->rejected()` and `->balance()` change that.

### Collection and delivery
**Last updated** 28 Dec 2026. No new status: all of this happens while an order is `ready`.
- **Pickup code** (`App\Support\PickupCode`). Six random digits, set by `Order::transitionTo('ready')` (and on create, for seeders) for every order that is not `delivery`, unique among orders that have one, cleared on `completed` or `cancelled`. Only the owning customer is sent it (`pickupCode` prop on the order page); it is also in the "ready" notification and email. Whoever holds the code can collect.
- **Counter lookup.** "Pickup code" box at the top of the tailor dashboard, `POST /collect` (`HandoverController::lookup`). It only opens the order page. Completing still follows the payment rule (business rule 2).
- **Sending a parcel.** `POST /orders/{order}/dispatch` (tailor, `ready` delivery orders only): tracking number (6 to 40 letters, digits or dashes; spaces removed, upper-cased) and 1 to 3 PNG, JPEG or WebP photos of up to 8 MB. If money is still owed, `unpaid_reason` is required and kept in `dispatch_unpaid_reason`. Posting again corrects the number; photos are kept unless new ones are sent. The customer is notified and emailed each time.
- **Tracking link.** `https://www.tracking.my/externalcall?tracking_number=...`, which redirects to the courier's page (checked 28 Dec 2026). It is the address tracking.my's own button script loads, not a documented direct link. Plain link, no script, no API key.
- **Arrival.** The customer's "I received it" (`POST /orders/{order}/received`, policy `receive`) completes a sent order only when verified payments cover the total. The tailor can still use "Move to Completed".
- **Payment QR** (`PaymentController::qr`, `qrCheck`, `qrCancel`; needs CHIP on). The tailor can start an ordinary CHIP payment for what an `accepted` (deposit) or `ready` (balance) order is waiting for; the order page shows its checkout URL as a QR (`App\Support\QrCode`, using `bacon/bacon-qr-code`, which Fortify already requires). It opens CHIP's web page and is not a DuitNow QR. The payer needs no login and returns to the public `/pay/done`. While the dialog is open the page asks CHIP every 5 s; otherwise the CHIP callback or `chip:sync` (every 5 minutes) settles it. An existing unpaid purchase is shown again, and replaced once CHIP says it expired (30 minutes). Cancelling asks CHIP to cancel the purchase and rejects the payment, which frees the order for cash. The customer's checkout page shows the same pending purchase, so paying it from there also ends on `/pay/done`.
- **Screens.** `components/orders/HandoverCard.tsx` (code, parcel, send form), `PaymentQrDialog.tsx`, `pages/PayDone.tsx`. Tests: `tests/Feature/HandoverTest.php`. Screenshots: `docs/redesign/collection/handover/`.

### Money and Pricing
- **Whole sen everywhere in storage.** RM 1.00 = 100. `products.base_price_sen`, `orders.total_sen`, `deposit_sen`, `remaining_balance_sen`, `orders.items.*.base_price_sen`, `subtotal_sen`, and `payments.amount_sen` are integers. `App\Support\Money` converts (`toSen`, `toRm`, `format`, `rate`) and avoids float drift (1.005 * 100 is 100.49999999999999). Migration `2026_12_05_000002_money_to_sen` converted the old ringgit floats and removed `base_price`, `total`, `deposit`, `remaining_balance`, `items.*.base_price`, `items.*.subtotal`, and `amount`. It is safe to run again.
- **The server prices every order.** `App\Support\OrderPricing::quote($items)` loads the products (they must exist and be available), checks sizes (XS to XXL, whole numbers 0 to 1000, at least one piece per item) and returns per-item `base_price_sen`, `deposit_rate` (null becomes 0.5), `total_quantity`, `subtotal_sen`, plus the order's `total_sen`, `deposit_sen` (sum of subtotal times that item's rate, rounded once) and `remaining_balance_sen`. The stored `items` come only from the quote, with the product name copied from the catalog at that moment. The top-level `product_id`, `product_name` (or "N Products"), `sizes` and `total_quantity` come from the quote too. Editing an order (allowed while `pending` or `rejected`) reprices it at current catalog prices.
- **Pages get ringgit.** `OrderFormatter`, `OrderFormatter::forEdit()` and `ProductController::present()` turn sen into numbers with two decimals (`total`, `deposit`, `remaining`, `basePrice`, item `base_price` and `subtotal`). Reports sum sen and convert at the end. The CSV export writes ringgit with two decimals.
- **Frontend.** `resources/js/lib/money.ts` has `formatRM()` (`Intl.NumberFormat('en-MY', MYR)`, always two decimals, used on every page), `toSen()`, and `estimateOrder()`, which mirrors the server's maths for the order form. The form labels its figures "Estimated subtotal" and "Estimated deposit". It posts only each item's `product_id` and `sizes`. Catalog prices accept cents (`step 0.01`).

### Size Handling
- Frontend uses `BulkSize` type: `'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL'`
- Backend `sizes` is stored as an assoc array of whole numbers, `{"M": 2, "L": 1, "XL": 3}` (size → quantity). Older orders may hold a plain list of labels, which `OrderNumbers` leaves alone.
- `total_quantity` is stored separately as an integer
- `resources/js/lib/sizes.ts` holds `BULK_SIZES`, `MAX_PER_SIZE`, `emptyQtys()`, `normalizeSizes()` (known sizes only, whole numbers, clamped) and `sumSizes()`. The order form hydrates saved sizes and drafts with `normalizeSizes()` and adds quantities only with `sumSizes()`. `SizeStepper` coerces its value, so a stray string cannot turn `+` into "41".

### Team lists (28 Dec 2026)
One design, many players. The design holds a sample name and number; the order holds who wears what.
- **Stored** as `items.*.players`, an array of `{name, number, size}`, only on lines that have one. `number` is text, so `07` and `7` differ. No migration: older orders have no such key.
- **Posted** as one JSON string per line, because PHP's `max_input_vars` silently drops fields of a big team. `App\Support\TeamList` reads and checks it: at most 300 players, names up to 30 characters, numbers of digits only, every player with a size the cut has. Repeated numbers are allowed; the form only warns.
- **Quantities are counted on the server** from the list (`OrderPricing`), so the price can never disagree with it.
- **Where it is typed.** In the designer, under Name & number (`components/designer/KitChoices.tsx`), next to the shirt of the player being edited. The first player puts sample lettering (`SAMPLE_KIT`) on the back when there is none, and applying a style keeps it. `OrderForm` shows the list read-only (`TeamListSummary`) with a button back to the designer (`?part=kit&line=n`). An order with an uploaded print file never opens the designer, so it alone has the editor on the form.
- **How it travels.** The list belongs to the order, not the design. The order form's draft in `sessionStorage` (`lib/order-draft.ts`) holds it while the customer designs; `useOrderTeam` reads that draft and writes every change to it, so Save and Back both return the same list. A designer opened without an order form offers only one name and number.
- **Editor.** `TeamListEditor` (typing, pasting, or an Excel or CSV file) is shared by the designer, the order form and the change request. The Excel file is read in the browser by `lib/xlsx-rows.ts` and `lib/zip.ts` (no package) and is never uploaded; it only fills the table. `lib/team-list.ts` finds the columns and the problems. The blank file is `public/downloads/team-list-template.xlsx`, made by `scripts/build-team-list-template.py`.
- **Shop.** `TeamListCard` on the order page lists the players with an `.ai` each. "Download all print files" fetches them one at a time and zips them in the browser, 40 to a zip, because each takes about 4 seconds and 8 MB on a full-colour style.
- **Print file per player.** `App\Support\PlayerSheet` replaces the marked sample lettering in the layout SVG, then `AiExport` draws it. A design saved before the marks existed is matched through its own elements. A long name shrinks to stay on the cloth. `PlayerSheet` and `team-kit.ts` share `resources/js/data/kit-letter-widths.json` (made by `scripts/build-kit-letter-widths.py`) and must keep the same fitting rule, or the preview and the print differ.
- **Limits.** An uploaded print file, or a design with no sample name and number, still takes a list, but the shop adds the lettering by hand. Every file is laid out at size M, as before.

### Multi-Product Orders
- `items` array stores per-product breakdown, built by `OrderPricing` from the catalog:
  ```json
  [
    {
      "product_id": "6b12f0b8391647272b022d4f",
      "product_name": "Collarless T-Shirt",
      "sizes": {"XS": 0, "S": 2, "M": 3, "L": 0, "XL": 0, "XXL": 0},
      "total_quantity": 5,
      "deposit_rate": 0.5,
      "base_price_sen": 3500,
      "subtotal_sen": 17500
    }
  ]
  ```
- Top-level `sizes`, `product_id`, `product_name`, `total_quantity` are set from the FIRST item (`product_name` is "N Products" when there are several)

### Order Form Artwork
- The Artwork card has two sources, and only one is used. A **studio design** (the `design` prop, `studio` state) shows a thumbnail card with Edit design / Remove design. An **upload** shows the drop zone. Choosing one drops the other, and the summary lists which one is attached.
- Submit sends `design_id` only for an attached studio design. Dropping or replacing it sends no id (before, the old id stayed and the design came back). A studio design takes its shop files from the design's saved millimetre SVG through `applySavedPrint`, never from a layout re-derived out of the preview atlas. A studio design that replaces other artwork on an edit sends `sheet_removed`, and the server then clears the old pieces and applies the design's print layout.
- Quantities are typed (digits, up to 9999 per size) as well as stepped. Server validation errors are shown above the Submit button. A file over 300MB is refused in the browser. Submit waits while a file preview is being prepared.
- **Phone photos.** `lib/print-picture.ts` turns a photo upright before it goes into the print layout: `rsvg-convert` ignores the note in a JPEG that says which way is up (EXIF orientation), so an upright photo used to print sideways and stretched. When the pictures of one design do not fit the 11 MB layout together, they are made just small enough for it.
- The draft survives a visit to the designer only. It is not an autosave, it expires after 2 hours, and opening "New order" later starts clean.

### Design File Handling
- The designer saves a `designs` document, the print atlas, and the millimetre panel SVG on the private `local` disk. Export as SVG downloads that shop layout. Export as PNG or JPEG downloads the atlas. `?raster=` on `/designer` takes the drawn pages of an uploaded file, only from this site's own paths (`uploadedPages` in `lib/designer-upload.ts`). `splitSheet` in `lib/print-sheet.ts` finds the garment pieces with the same code as the order form preview and lays each one over its whole panel as a locked image. A file with no garment pieces, such as a single logo, is placed as one picture on the piece in view. The pages are drawn at 72 DPI for the screen only: `original` names the uploaded file (the name `POST /designs/rasterize` returned, or `order` for the file on the order being edited), the pictures get an `origin`, and the shop's `.ai` is printed from that file (section 9). `POST /designs` takes the same `original`; `DesignController::original()` accepts only the person's own upload, the file on their own order, or the one the design already had. When no file is found the `origin`s are removed, so the print check goes back to flagging the pictures. Submitting the order copies the design's `original_path` to `design_vector_path`.
- `StoredFile::versioned()` adds `?v=` plus the first 10 characters of `md5(path)` to a picture's URL. `designUrl()` uses it for saved designs, and `OrderFormatter` for `designPreview`, `designVectorRaster` and `dispatchPhotos`. `FileController` sends `Cache-Control: private, max-age=300`, and a saved design keeps one URL, so without the version an edited design showed its old thumbnail for five minutes. Every save stores a new uuid file name, so the version changes exactly when the picture does. Test: `PrivateFilesTest` ("editing a design gives its picture a new address").
- **The stored layout SVG is compact and never stale (6 Dec 2026).** `SvgSanitizer::clean($svg, compact: true)` is used for the print layout (`DesignController::storeSvg`, and `design_print` in `OrderController::storePrivate`). The default pretty-printing put line breaks inside `<text xml:space="preserve">`; every viewer (librsvg, Illustrator, browsers) counts them as letters, so every centred line was pushed sideways in the .ai and the .svg. `AiExport::layers()` also drops that whitespace, so layouts saved before the fix still export centred. The .svg download of an old order still has the whitespace until the design is saved again. `POST /designs` now **clears** `print_path` when no `print_svg` arrives; it used to keep the previous one, so a save whose layout the browser could not build exported an older design (missing the back name and number, and a picture). `print_svg` may be up to 12 MB (was 2 MB); `production-export.ts` writes an image once with `xlink:href` (it wrote `href` and `xlink:href`, doubling a picture), and the studio makes the pictures smaller when the layout would be over 11 MB. If it cannot be built, the save toast says so. Tests: `DesignerSaveTest`, `AiExportTest`.
- **Pictures placed in the studio are private files, not part of the design record (6 Dec 2026).** `DesignController::moveImagesToFiles()` turns each image element whose `src` is a `data:image/(png|jpeg|webp|gif)` string into a file at `designs/images/{owner id}/{uuid}.{ext}` (checked with `getimagesizefromstring`, 25 MB each) and stores only `/designs/images/{uuid}.{ext}` as the element's `src`. `GET /designs/images/{name}` (`designs.images`, `FileController::designImage`) serves it to the owner only (another user gets 404; listed in `AccessMatrixTest`). A picture that already has an address is not stored again, so a re-save does not duplicate files. `OrphanedFiles` counts these addresses as referenced, so the nightly prune keeps them. Designs saved earlier keep their `data:` strings until their next save. The print layout SVG still embeds each picture as data, because the .ai and .svg are opened away from the site: `embedImages()` in `production-export.ts` reads the addresses back in before the layout is built. Result: a design with a 1 MB photo is a record of about 2 KB. Tests: `DesignerSaveTest`.
- `orders.design_id` points at that document. `design_file_path` is the preview URL when the order uses that designer save.
- A PNG or JPG dropped on the order form stays the shirt preview. On submit the browser also builds the panel layout (front, back, sleeves, and collar when the garment has one) and stores that SVG as `design_print_path`, with one SVG per panel. The customer does not have to supply an Illustrator file. An AI, PDF, EPS, or SVG is stored on `design_vector_path` as the shop file and is not split into new production panels. When that file is several pieces on one page, the shirt preview puts the collared panel (the deeper neck curve) on the front, the flatter panel on the back, and a sleeve, recognised by its shoulder cap on any page, on the arms. The mockup draws only the art inside the cut line. The shop file still prints the bleed outside that line, and the outline is where it is cut. A single picture is not rearranged. A raster is stored for the preview when the server can read it. `clear_sheet` drops an older generated layout when a finished vector replaces it. The visible pattern editor lives only at `/print-lab`.
- An AI, PDF, EPS, or SVG from the order form is stored on `design_vector_path`. That file is the authoritative production file, unless the order uses a studio design: then the `.ai` built from the design is, and the order page calls the upload "Customer's original file". A raster is stored beside it when the container can read the format. Removing the picture sends `sheet_removed` and clears the stored design files. While a design file is uploading, the order form shows how much has been sent. Preparing the preview then counts pages as they are drawn, and placing the pieces fills the rest of the bar. Submitting the order shows the same kind of bar for the form upload.
- Garment patterns live in `public/templates/*.json`. `scripts/build-garment-templates.mjs` regenerates them.
- Product images uploaded from Manage Catalog are stored under `products/` on the same disk.

---

## 15. FILE STORAGE & MEDIA

### Current Setup
- `config/filesystems.php` — uses default `local` disk
- Product images referenced by the `image_path` field
- Customer design files (previews, print layouts, panels, vector files, designer previews) are stored on the private `local` disk under `designs/`, never under `public/`. See Upload Rules.
- The tailor's `.ai` is not stored; it is built per request (section 9). Its fonts live in `resources/fonts` (Inter, Poppins, Montserrat, Oswald, Playfair Display, Bebas Neue, Roboto, Open Sans, OFL licence), read by `rsvg-convert` through a generated fontconfig file. Composer adds `setasign/fpdi` and `fpdf/fpdf`.
- No S3/cloud storage configured in `.env.example`
- Proof-of-sending photos are on the private `local` disk under `dispatch-photos/` (outside `designs/`, so `files:prune` leaves them), served as `/orders/{id}/files/dispatch.{0-2}` under the same policy as the order's other files. Replacing them deletes the old ones.

### Upload Rules
- **A file is what its bytes say.** `App\Support\UploadKind::detect()` reads magic bytes: PNG, JPEG, WebP, PDF (`%PDF-` in the first 1 KB), EPS (`%!PS` or the DOS EPS header), and SVG (well-formed XML whose root is `svg`, with no `<!ENTITY`). The browser's claimed type and the file name are ignored. `App\Rules\IsUploadKind` is the validation rule; each order field lists the kinds it takes (above). HTML, PHP, programs, or HTML renamed `.svg` or `.ai` fail with a 422 and nothing is stored.
- **Server-made names.** `OrderController::storePrivate()` names a file `designs/{uuid}.{ext}` where the extension is the detected kind. An `.ai` that is really a PDF or PostScript file keeps `.ai`.
- `VectorRasterizer` also decides the file kind from its bytes, not from the client extension.
- **Designer saves** (`DesignController::store`): `elements` up to 500; `preview` up to 3 MB decoded and checked with `getimagesizefromstring` to be a real PNG or JPEG. Failures are validation errors on `preview`.
- **JSON errors.** `bootstrap/app.php` renders JSON errors for `api/*`, for requests that expect JSON, and for requests that ask for `application/x-ndjson` (the vector preview, which needs a readable 422 message).
- **Every SVG is sanitised.** `App\Support\SvgSanitizer::clean()` (enshrined/svg-sanitize with remote references removed) strips scripts, `on*` handlers, `foreignObject`, `javascript:` links and any href that points outside the file; it returns null for anything that is not an SVG. `inline()` is the same without the XML declaration, for markup kept in a field. It runs on: uploaded SVGs in `OrderController::storePublic()` (print layout, panels, SVG shop file), `DesignController::storeSvg()` (the designer's `print_svg`; a layout that is not an SVG is not kept), `StickerController` (stickers, replacing the old `<script` check; a non-SVG is a validation error on `svg`), and `VectorRasterizer`, which draws an SVG from its cleaned copy so a link inside it cannot make the server read another file. Migration `2026_12_05_000006_sanitize_stored_svgs` cleaned the stickers and the SVG files already under `designs/`.
- **Tests never write to real storage.** `tests/Pest.php` fakes the `public` and `local` disks before every feature test.
- **Rasterizer limits** (`App\Support\VectorRasterizer`). `POST /designs/rasterize` is throttled to 6 a minute per user (`throttle:rasterize`, defined in `AppServiceProvider`; a 7th gets 429). At most 2 files are drawn at once across all users, using cache locks `rasterize:slot:1` and `:2`; when both are taken the call fails with `RasterizerBusy` (the endpoint answers 503 "The preview service is busy. Try again in a moment."). Each tool run is stopped after 60 seconds, `pdfinfo` after 20, and PHP's own limit for the request is 90. A PDF over 20 pages is refused ("That PDF has more than 20 pages."); only the first 8 pages are drawn. Tool output (paths, versions) goes to the log (`Vector file could not be drawn`), and the customer gets "The vector file could not be read." The endpoint answers errors with plain `{message}` JSON, never `abort()`, which adds the file and trace when debug is on.
- Not done: drawing a large file in a queued job with a "preview processing" state needs a worker (P0-7); today drawing is synchronous, also inside order submit (a busy or failed draw there just leaves the order without a raster preview).
- **Private disk and authorised routes.** `App\Support\StoredFile::put()` writes to the `local` disk and returns a plain disk path such as `designs/{uuid}.png`; that path is what the database holds. Pages never see it: `OrderFormatter` and `DesignController::present()` turn it into `/orders/{id}/files/{key}` or `/designs/{id}/files/{key}`. `FileController` serves those routes to the order's owner or a tailor (403 for anyone else, login for a guest, 404 for an unknown key or missing file). Order keys: `preview`, `source`, `print`, `layout`, `front`, `back`, `vector`, `raster`, `panel.{id}`; design keys: `preview`, `print`. Every response carries `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox` and `Cache-Control: private`; SVG, PDF, EPS and AI are sent as downloads, pictures inline. Pre-order vector previews are written to `designs/previews/{userId}/` and served from `/designs/previews/{name}` to that user only. A value saved before the move (`/storage/...` or `http(s)://...`) is passed through unchanged. Migration `2026_12_05_000007_move_design_files_private` moves existing files from `public` to `local`, rewrites the paths on orders and designs, and is safe to repeat. Product images and sticker markup are not customer files and stay as they were.
- Open: orphaned and zero-byte files from old test runs in `storage/app/public/designs` are cleaned in P1-29. Payment receipts return 404 to strangers while design files return 403; P1-9 unifies them.

### Product Images
- Mock data uses both local paths (`/products-images/...`) and Unsplash URLs
- Product documents store `image_path`

### Design Exports
- A designer save stores the print atlas as a JPEG and the shop layout as an SVG on the private `local` disk
- A saved design with `preview_layout` `sheet` is shown on the order form with the same front, back, and sleeve projection as an uploaded print file
- An image dropped on the order form is placed by piece detection. Trim color stays in component state and is not stored on the order.

---

## 16. BUILD SYSTEM & DEV WORKFLOW

### Local development
The whole stack runs in Docker. The files live on the Ubuntu filesystem at `/home/user/tailorease`, which is what makes page loads fast. On Windows, `C:\Users\USER\Herd\tailorease` is a directory symlink to `\\wsl.localhost\Ubuntu\home\user\tailorease`, so Cursor can keep opening that `C:\` path and every save writes the Ubuntu files. Docker Desktop's WSL integration must be on for Ubuntu. A real NTFS copy of the project, bind-mounted into Docker, makes every PHP and Vite file read cross a slow file share (Laravel boot took about 5 seconds per request).

From a Windows terminal in that folder, start the stack with `dev.cmd` (it runs Compose inside Ubuntu). From an Ubuntu terminal, `docker compose up` in `/home/user/tailorease` does the same thing.

```bash
docker compose up --build
docker compose exec app php artisan db:seed   # catalog, plus demo accounts in local/testing only
docker compose exec app php artisan test
```

- App: `http://localhost:8000` (PHP, queue listener, and Vite in one container)
- **Seeding.** `DatabaseSeeder` always runs `CatalogSeeder` (`ProductSeeder` and `StickerSeeder`: no users, no pictures hosted elsewhere, safe to repeat). Only when the environment is `local` or `testing` it also runs `DemoSeeder`, which creates `tailor@tailorease.test` and `customer@tailorease.test` (password `12345678`) and throws in production. So `APP_ENV=production php artisan db:seed --force` creates no users. On a real server make the first tailor with `php artisan tailor:create {email} [--name=]`, which prompts for the password twice (hidden) and applies the app's password rules; `--promote` turns an existing, not-deleted account into a tailor and leaves its password alone. The old `UserSeeder` (which held a real email and a shared password) is gone.
- Compose publishes ports 8000 (app), 5173 (Vite), and 27017 (MongoDB) on `127.0.0.1` only, so other machines on the same Wi-Fi cannot reach them (MongoDB has no auth in dev). Use `docker compose exec mongodb mongosh` or `localhost` from the host. Re-run `docker compose up -d` to apply a change to the bindings.
- The `app` container runs as UID/GID 1000 (the WSL user) with `HOME=/tmp`, so `vendor`, `node_modules`, logs, and Wayfinder output stay owned by you, not root.
- Vite: port 5173, HMR host `localhost`, native file watching. `node_modules` is in the project folder (Linux builds of the native packages).
- Inertia server rendering is off in this dev setup (`inertia({ ssr: false })` and `INERTIA_SSR_ENABLED` defaults to false).
- The PHP dev server enables OPcache for CLI with `revalidate_freq=0` (`docker/php/Dockerfile`), so code changes show on the next request.
- `.env` uses the container URI. Compose sets the same MongoDB settings, so the app always talks to the `mongodb` service.
- MongoDB 8: `mongodb://localhost:27017` from the host, database `tailorease`
- The container connection string is `mongodb://mongodb:27017/?replicaSet=rs0` (single-node replica set so Laravel transactions and `RefreshDatabase` work)
- Seed once after the first boot. `docker compose up` migrates, and it does not seed on every start.

`composer dev` is not the dev entry point. The `app` container runs the same three processes (bound to `0.0.0.0`) from its Compose command.

### Build Pipeline
1. **Vite** bundles `resources/css/app.css` + `resources/js/app.tsx`
2. **Laravel Vite Plugin** handles Blade `@vite` directives
3. **Inertia Vite Plugin** bundles the page component dynamically:
   ```
   resources/js/pages/{pageName}.tsx
   ```
4. **Wayfinder Plugin** generates `resources/js/routes/index.ts` with type-safe route helpers
5. **Tailwind CSS Vite Plugin** processes CSS

### Production Build
```bash
npm run build    # Vite production build
composer install --no-dev --optimize-autoloader
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

### Code Quality
```bash
npm run lint              # ESLint --fix
npm run lint:check        # ESLint check only
npm run format            # Prettier --write
npm run format:check      # Prettier check only
npm run types:check       # TypeScript tsc --noEmit
composer lint             # Laravel Pint, fixes files
composer lint:check       # Pint check only
composer types:check      # PHPStan (Larastan), level 7
composer test             # config:clear + lint:check + types:check + artisan test
composer ci:check         # npm lint/format/types checks, then composer test
```

`CLAUDE.md` at the repo root holds the short version of these commands and the architecture rules for Claude Code. Keep it in step with this section when the commands change.

---

## 17. TESTING & QUALITY

### Test Framework
- **Pest PHP** (v4) with Laravel plugin
- Test directory: `tests/`
- PHPUnit config: `phpunit.xml` (MongoDB database `tailorease_testing`, `RefreshDatabase` on feature tests). `tests/bootstrap.php` writes that database name into `$_SERVER` as well as `$_ENV`, because Docker Compose already sets `MONGODB_DATABASE=tailorease` and Laravel reads `$_SERVER` first. `tests/TestCase.php` purges the `mongodb` connection on `DatabaseRefreshed`, because `db:wipe` (run by `migrate:fresh` once the migrations collection exists) disconnects it and the MongoDB connection doesn't reconnect before `RefreshDatabase` starts its transaction.
- Run tests inside the app container: `docker compose exec app php artisan test`
- Factories: `Product`, `Order`, `Payment`, `Message`, `Design`, and `User` (`->tailor()`). `Order::factory()` builds numeric sizes, items and money the way the app stores them. States: `pending`, `accepted`, `depositPaid`, `inProduction`, `qualityCheck`, `ready`, `completed`, `rejected`, `multiItem`, `forCustomer($user)`, `forProduct($product, ['M' => 3])`. `tests/Support/order-helpers.php` has the shared string-form payload helpers. Prices in factories are whole sen.
- **Vitest** runs frontend unit tests (`resources/js/**/*.test.ts`) with `npm test`, configured in `vitest.config.ts` (separate from `vite.config.ts` so tests skip the Laravel and font plugins). Tests so far: `lib/sizes.test.ts`, `lib/money.test.ts`, `lib/datetime.test.ts`, `lib/designer-upload.test.ts` (uploaded sheet to panels), `lib/body-girth.test.ts` (print proportions on the 3D body), `lib/mask-outline.test.ts` (cut line of an imported piece), and others beside the files they test.
- `tests/Feature/OrderNumbersTest.php` posts string form values and checks what MongoDB really holds. Its helpers read through the query builder, because raw collection calls run outside the `RefreshDatabase` transaction and cannot see the test's data.

### Static Analysis
- **Larastan** (PHPStan for Laravel) — config in `phpstan.neon`
- **CI (P1-19).** `.github/workflows/tests.yml` and `lint.yml` run on pushes and pull requests to `development` and `main`, with read-only permissions and PHP 8.4 (what Docker uses). Neither rewrites files: they run `composer lint:check`, `npm run format:check`, `npm run lint:check`, `npm run types:check`, `composer types:check`, `php artisan test` and `npm test`. `composer audit --locked` and `npm audit --audit-level=high` are a separate `audit` job in `tests.yml`, so a new advisory turns the check red without skipping the tests. `lint.yml` runs `wayfinder:generate` before ESLint and tsc: the generated files are gitignored, and without them ESLint reports a wrong import order. The tests job starts `mongo:8` as a one-node replica set with `docker run` (a service container cannot take `--replSet`), installs poppler, ghostscript and librsvg so the vector tests run, and points the tests at it with `TEST_MONGODB_URI` (read by `tests/bootstrap.php`; unset, it falls back to the Docker host `mongodb`). `tests/Unit/CiWorkflowsTest.php` guards the workflow settings. The workflows have not yet run on GitHub: the first run on a pull request into `development` is the real check.
- All gates pass (P1-30): `composer lint:check` (Pint), `composer types:check` (PHPStan level 7, 0 errors, no baseline), `npm run lint:check`, `npm run format:check`, `npm run types:check`, and the test suites. Models carry `@property` docblocks, so a new field on a model needs a line there or PHPStan reports an undefined property. `phpstan.neon` ignores only two things, each with a reason: Blueprint methods the MongoDB package adds (in `database/migrations/*`), and `?->` on `Order::customer` in `OrderFormatter` and the controllers (old orders can point at a missing customer). The few lint exceptions in the designer (`ShirtModel` texture settings, three `setState` calls in `SheetEditor` effects) carry a comment giving the reason.
- **TypeScript** strict checking via `tsc --noEmit`

### Code Style
- **Laravel Pint** for PHP (PSR-12 based)
- **Prettier** for JS/TS/CSS/JSON
- **ESLint** with React, import, TypeScript plugins

### CI
GitHub Actions workflow exists in `.github/` (not fully explored, but `composer ci:check` is the local equivalent).

---

## 18. KNOWN ISSUES & QUIRKS

1. **Repo leftovers were removed (P1-16):** `mockdata.ts`, the committed SQLite file `tailorease_db`, `pnpm-workspace.yaml` (npm is the package manager), the unused starter-kit shell (`app-layout`, `app-header`, `app-sidebar`, `nav-*`, `breadcrumbs`, `user-info`, `user-menu-content`, `app-logo`, `layouts/app/*`) and the dead `DashboardLayout.tsx`. The shadcn `components/ui/*` kit and the alternate auth layouts are still there, unused.

2. **Status labels live in one module** (`resources/js/lib/order-status.ts`); the old duplicate `STATUS_CONFIG` and `CalendarPicker` are gone. Due dates are calendar days: `toIsoDate`/`fromIsoDate` use local parts, because `toISOString()` and `new Date('YYYY-MM-DD')` shifted the day by the UTC offset.

3. *(removed: duplicate `CalendarPicker`, see item 2)*

4. **Payments are verified by a tailor, or confirmed by CHIP.** The customer pays the shop by bank transfer, DuitNow or cash and submits the reference and an optional receipt, or pays online through CHIP (P1-34, built; it needs a CHIP account and keys, see "CHIP online payments" in section 14). See "Payments" in section 14. Only the customer who owns the order can open checkout.

5. **Notifications refresh every 30 seconds, not instantly.** They are written when an order, payment, or message changes. `HeaderActions` does a partial reload of `notifications`, `unreadNotifications` and `counts` every 30 s while the tab is visible and a user is signed in. The order page polls every 2 s. There is no websocket. WhatsApp is a demo-only, unofficial bridge for the order thread (see "WhatsApp chat bridge" in section 14), not a notification channel.

6. **Fortify settings routes mixed with custom routes:** `routes/settings.php` is required from `routes/web.php` but uses a different middleware structure.

7. **The first Pest test in a process can fail** with `startSession() on null` while MongoDB is opening the client for `RefreshDatabase`. The following tests in that process pass. This was already true of `DashboardTest`.

8. **The pattern editor is only on `/print-lab`.** The order form shows the shirt preview. A normal picture uses the GLB UVs. A print file made of separate pieces is split for that preview only: the deeper neck curve is the front, the flatter panel is the back, and a sleeve piece, recognised by its shoulder cap even on a later page, goes on the two sleeve slots. The left sleeve and the right sleeve are separate. A design that has only one sleeve placement is drawn on both. Only the `FABRIC 2` mesh receives a sleeve print; the body mesh is never a sleeve. The body panel keeps its curved armhole and side stripe instead of being stretched into a rectangle. The mockup keeps the art inside the cut line and drops the page and the bleed outside it. The shop file still prints that bleed, and the outline is the cut. The shop still receives the original file when one was uploaded. On `/print-lab`, a sheet layout is painted into two fixed frames and projected: front faces take the left frame and back faces take the right frame. Curve handles move pixels inside a frame and leave the pattern outline in place. The outline is the authored template, not the mesh silhouette. Placket, buttons, and lining stay a solid trim color. A collar mesh uses the collar panel when that panel exists. In the lab, sleeve triangles stay on the body projection and only pick up a tint from the sleeve panels. `vneck_jersey.glb` has no separate collar mesh, so its neckband takes the body print. The shop SVG from the lab is in millimetres on the nominal size M panels. It is not a graded sewing block. An uploaded vector file, when present, is the file to print.

9. **Identity prototypes (throwaway, `docs/prototypes/`).** Phase 1 of the visual identity pass: two standalone HTML prototypes (`docket-rail/` and `atelier-night/`), each with Customer home, Order tracking and Tailor Today, plus `_shared/` (a copy of three.js, copies of five garment GLBs, posters rendered from them, woff2 fonts, `hero3d.js`, demo `data.js`). No app code, routes, models or tests changed. `hero3d.js` is the reference behaviour for the real 3D hero: loads on idle after first paint, falls back to a static poster on WebGL failure, model failure, low-end device (`hardwareConcurrency <= 2`, `deviceMemory <= 2`, `saveData`) or `?nowebgl`, pauses off-screen, shows one still frame under `prefers-reduced-motion`. Its "build" mode clips the garment at a height set by the order stage (solid fabric below, dashed stitch lines above). The catalog photos in `public/products-images/` are third-party marketing mockups (they carry "Panda Storemy" branding, social handles and an email address), so the prototypes do not use them. Delete the folder after a direction is picked. The `.glb` files in `_shared/models/` are copies; `collared_retro2.glb` and `_backup/` were not touched.

---

## 19. FUTURE EXTENSION POINTS

**Planned, not built (5 Dec 2026):** [docs/COMPLETE_PLAN.md](docs/COMPLETE_PLAN.md) is the Phase 1 plan for the "complete" pass (public product, size guide, estimator, visit, FAQ, policy and gallery pages; restyle of the remaining old-style pages; branded emails and PDFs; a rich DemoSeeder; tailor Customers and Calendar pages). It lists 17 slices and six decisions that need approval (D1 to D6). Nothing in it is implemented until a slice is approved and built; when one is, update the matching section here.

### Recommended Improvements
1. ~~Extract shared components~~ Done (`lib/order-status.ts`; no duplicate `CalendarPicker` remains).
2. **Switch CHIP on** once the merchant account exists: set `CHIP_BRAND_ID` and `CHIP_SECRET_KEY` (DEPLOY.md). The code is built and tested against faked CHIP replies only; it has not yet talked to the real CHIP.
3. **Official WhatsApp Business API** to replace the demo WAHA bridge before any real customers (the WAHA number can be banned; see "WhatsApp chat bridge" in section 14). Status and payment notifications are not sent over WhatsApp.
4. **Add a role management UI** (roles are still set with `tailor:create` or in the database)
5. ~~Send email~~ Done: see "Notifications" in section 14. Not emailed on purpose: the customer's own submission, and the production steps between accepted and ready.
6. **Add inventory counts** for products
7. ~~Push notifications live~~ Done as 30 s polling (item 5 in section 18). A websocket would only be needed if that feels slow.

---

## APPENDIX: QUICK REFERENCE — WHERE IS X?

### Controllers
- Order CRUD: `app/Http/Controllers/OrderController.php`
- Tailor operations: `app/Http/Controllers/TailorOrderController.php`
- Settings: `app/Http/Controllers/Settings/ProfileController.php`, `SecurityController.php`

### Models
- User: `app/Models/User.php`
- Order: `app/Models/Order.php`
- Product: `app/Models/Product.php`

### Migrations
- Users: `database/migrations/0001_01_01_000000_create_users_table.php`
- Orders: `database/migrations/2026_06_17_000001_create_orders_table.php`
- Products: `database/migrations/2026_06_21_035321_create_products_table.php`
- Passkeys: `database/migrations/2024_01_01_000000_create_passkeys_table.php`

### Key Frontend Files
- App bootstrap: `resources/js/app.tsx`
- Main router/dashboard: `resources/js/pages/CustomerDashboard.tsx`
- Order form: `resources/js/pages/OrderForm.tsx`
- Designer: `resources/js/pages/DesignerPage.tsx`
- Designer hook: `resources/js/hooks/use-designer.ts`
- Designer types: `resources/js/types/designer.ts`
- Designer CSS: `resources/css/designer.css`
- Route helpers: `resources/js/routes/index.ts`

### Configuration
- Fortify features: `config/fortify.php`
- Inertia: `config/inertia.php`
- Vite: `vite.config.ts`
- TypeScript: `tsconfig.json`
- ESLint: `eslint.config.js`
- Prettier: `.prettierrc`
- **Render telemetry is dev-only (step 30).** `reportPreviewRenderer` in `lib/preview-renderer-report.ts` returns at once unless `import.meta.env.DEV`, so a production build reads no GPU, screen or layout data and logs nothing. `model_path` is validated to `/models/<name>.glb` in `ProductController` (step 28).
- **Orphaned file prune (step 31).** `php artisan files:prune [--hours=24] [--dry-run]` (`App\Console\Commands\PruneFiles`, logic in `App\Support\OrphanedFiles`) deletes files under `designs/` on the private disk, and on the old public disk, that are older than the cutoff and that no order (`design_*_path`, `design_panels[].path`) or design (`preview_path`, `print_path`, `original_path`) points to. That covers rasterize previews nobody ordered, pictures an edit replaced, and overwritten designer saves, so edits do not delete files themselves. Other folders (receipts) are never touched. It is scheduled in `routes/console.php` at 03:00 Malaysian time, so production needs the scheduler running (step 35).
- **Landing page and branding (step 32; the page was redesigned in the customer-side revamp below).** `/` (`pages/welcome.tsx`) is a Tailor-Ease page: name, one-line pitch, the four steps (choose, design, deposit, track) and Log in / Register, or Dashboard when signed in. The starter-kit text and links are gone. The title fallback is `Tailor-Ease` (`app.tsx`, `app.blade.php`). Real catalog copy and photos (P1-28) still wait on the shop's own products, prices and pictures; the seeder text is placeholder.
- **Shop logo (28 Dec 2026).** The site mark is a navy collared shirt with a gold measuring tape, stored as `public/logo.png` (transparent, 512×512). `AppLogoIcon` (`resources/js/components/app-logo-icon.tsx`) renders `public/logo-160.png` (the same mark at 160×160, 3 KB instead of 69 KB, since it is on every page) on a cream pad (so the navy shirt still reads on the dark tailor sidebar and night pages) and sits beside the Tailor-Ease name on the landing header and footer, customer shell, tailor sidebar, auth pages, help pages, public product page, privacy notice and error page. Mail HTML headers show the same image above the shop name. Tab icons: `public/favicon.ico`, `public/favicon-32.png`, `public/apple-touch-icon.png`. Share image: `public/og-image.png`, linked from `app.blade.php` as `og:image` and `twitter:image`. The old `favicon.svg` "T" mark is gone. The four-hole `ButtonMark` is no longer the shop logo; it remains the stop on the order thread and the small mark on primary action buttons.
- **Privacy (step 33, PDPA basics).** `/privacy` (route `privacy`, `pages/privacy.tsx`) is a public notice in English and Malay with the shop's contact details from `config/tailorease.shop`; it is linked from the landing page footer and the register form. Registering needs the `consent` checkbox (`accepted`); `User` stores `privacy_consented_at` and `privacy_version` (`Privacy::VERSION`, raise it when the notice changes). Accounts made before this have no consent record. `GET /settings/data` (`profile.export`, throttled 6/min) downloads the person's account, orders, payments, change requests, messages, notifications and designs as JSON, with server file paths left out (`App\Support\Privacy::export`). Retention (`Privacy::RECORD_YEARS` = 7, `NOTIFICATION_MONTHS` = 12): `php artisan privacy:purge` deletes old notifications and anonymises (`User::anonymise()`) customers whose newest order is over 7 years old; accounts with no orders are not purged. It is scheduled monthly (1st, 03:30 Malaysian time). The notice wording is a plain draft and should be checked by the shop owner or an adviser before launch.
- **Logging and alerts (step 34).** `LOG_STACK=daily` keeps 14 daily files (`LOG_DAILY_DAYS`). Set `LOG_LEVEL=info` in production. To get errors pushed to a chat, add `slack` to `LOG_STACK` and set `LOG_SLACK_WEBHOOK_URL` (level `LOG_SLACK_LEVEL`, default `error`); Sentry or Flare is not installed (it needs an account and a package), so production exceptions are in the log file and the Slack channel only. Failed jobs are stored in Mongo (`QUEUE_FAILED_DRIVER=database-uuids`, `failed_jobs`). `php artisan ops:check` runs hourly: when jobs have failed it logs `critical` and emails `SHOP_EMAIL` (`App\Notifications\OpsAlert`, not queued; skipped while `SHOP_EMAIL` is empty). The backup check is to be added to it in step 35. Structured log lines: `order.status_changed` (order_id, number, from, to, by) from `Order::transitionTo()`, and `payment.verified` / `payment.rejected` from `PaymentController`. Local gotcha: `.env` has `TAILOR_VOLUME=//wsl.localhost/...` for starting the stack from Windows; when recreating the app container from inside WSL use `TAILOR_VOLUME=/home/user/tailorease docker compose up -d --force-recreate app`, or the container starts with an empty `/var/www/html`.
- **Production deployment (step 35, P0-7).** `docker/prod/Dockerfile` (multi-stage; target `prod`) builds FrankenPHP (Caddy with automatic HTTPS + PHP 8.4) with the `mongodb` extension, Ghostscript, poppler, rsvg, `mongodump`, composer `--no-dev` and the Vite build. `docker-compose.prod.yml` runs `web` (80/443, healthcheck on `/up`), `queue` (`queue:work --tries=3 --max-time=3600`), `scheduler` (`schedule:work`), `migrate` (one shot, `migrate --force`, web/queue/scheduler wait for it) and `mongodb` (root password + key file, internal network only, nothing published) with a `mongo-init` that starts the replica set. `docker/prod/entrypoint.sh` caches config, routes, views and events on every start. Config comes from `.env.production` (template `.env.production.example`; the real file is git-ignored). `.dockerignore` keeps `vendor`, `node_modules`, `bootstrap/cache/*.php`, `storage/*`, `.env*` and tests out of the image. CI builds the image (`docker build --target prod`). Tried end to end on one machine with `SERVER_NAME=localhost`: HTTPS, 308 from port 80, `/up` 200, a queued mail processed, no debug page. Procedure: `DEPLOY.md`. Not done: running as a non-root user, a firewall, host updates.
- **Backups (step 35, P0-8).** `php artisan backup:run` (`App\Console\Commands\RunBackup`, nightly 02:30 Malaysian time) runs `mongodump --archive --gzip` and tars `storage/app/private` and `storage/app/public`, writes both to `backups/YYYY-MM-DD/` on the disk named by `BACKUP_DISK` (default `backups` in `config/filesystems.php`: S3-compatible when `BACKUP_BUCKET` is set, otherwise `storage/app/backups` locally; package `league/flysystem-aws-s3-v3`), then `App\Support\Backups::prune()` keeps the newest 14 days plus one Sunday copy for each of 8 earlier weeks. Success is stored in the cache (`backup.last_success`); a failure logs `critical` and exits non-zero. `ops:check` complains when `BACKUP_ENABLED=true` and there has been no success for 36 hours. A dump taken this way restored with `mongorestore --archive --gzip --nsFrom/--nsTo` and gave back the same orders; the restore steps are in `DEPLOY.md`. A full restore into a fresh stack has not been rehearsed. **Restore drill (7 Dec 2026, dev):** `mongodump --archive --gzip` of the dev database from the `mongodb` container, `mongorestore --nsFrom='tailorease.*' --nsTo='drill_restore.*'` into a scratch database: all 17 collections had identical document counts and the unique partial index `payments.active_key` came back intact. Not tested: `backup:run` itself (the dev `app` image has no `mongodump`; only `docker/prod/Dockerfile` installs it) and the files tarball.

- **Redesign groundwork (UX fixes F1-F4, see docs/REDESIGN_PLAN.md).** Order props now carry `paid` (verified payments) and `owed` (total less paid, never below zero) from `OrderFormatter::shared()`; the stored `remaining_balance_sen` is unchanged and never drops, so pages show `owed` (Order page "Still to pay", All Orders "Still owed", Checkout "Balance"). `HandleInertiaRequests` shares `successMessage` (the session `success` flash) and `use-flash-toast` shows it as a toast on the next page, so the 17 `->with('success', ...)` flashes are now visible. `designer.css` no longer defines global `.hidden` and `.sr-only` (they overrode Tailwind's responsive utilities app-wide). `TailorOrderController::updateStatus` refuses a `pending` order ("Use Accept or Reject for a new order."), and All Orders no longer offers pending to accepted. Tests: `tests/Feature/RedesignFixesTest.php`.
- **Redesign slice 1: tokens and shell (first Job Ticket, now Atelier Night, see the identity pass below).** `resources/css/app.css` holds the palette: the daylight set (paper, indigo, brass) in `:root` and the Atelier Night set in `.dark`, plus `--you/--shop/--done/--late` (and `-bg`) tokens for "who an order is waiting on" (utilities `bg-you-bg text-you` etc.), `--font-display` (Fraunces, used for h1-h3 and big figures), `--font-mono` (Instrument Sans: `.font-mono` now only turns on tabular figures), and a global `:focus-visible` ring. Fonts load through `bunny()` in `vite.config.ts` (Instrument Sans now includes 700). Pages still hard-code indigo/gray until their slice. `layouts/main-layout.tsx`: skip link, the sidebar is a drawer (`ui/sheet`) below `md`, and `PAGE_TITLES` gives every app page a tab title (the pages themselves set none). `app.tsx`: `welcome`, `error`, `privacy` and `DesignerPage` get no shell. `NewSidebar.tsx`: real links with `aria-current`, 44px rows, tailor badges from the shared `counts` prop (`incoming`, `payments`, set in `HandleInertiaRequests` for tailors only), Print lab linked for tailors, footer links to settings. `NewHeader.tsx`: no fake search, Radix dropdowns for notifications (rows open the order and mark it read) and the account, a Light/Match my device/Dark switch with `aria-pressed`, hamburger below `md`. Dark mode stays (decision of 5 Dec).
- **Pointer cursor and `btn-secondary` (8 Dec 2026).** Tailwind 4 stopped giving buttons a pointer, so `resources/css/app.css` (base layer) sets `cursor: pointer` on enabled buttons, `[role=button|tab|menuitem*|option]`, `summary`, selects, checkboxes, radios, file inputs and labels that wrap or point at a field, and `not-allowed` on disabled ones. An explicit `cursor-*` class on a component beats this (it is a utility), which is why the dropdown menu items now use `cursor-pointer` instead of shadcn's `cursor-default`. `@utility btn-secondary` is the quiet button (card background, edge, small shadow, lifts on hover): Export CSV (Reports, All orders, New orders), the order page actions, "Mark all read", the payment result pages. Use it for any new secondary action instead of a bare `border` class. Audited with a Playwright script over 16 pages for both roles: no enabled button left without a pointer.
- **Identity pass, slice 1: Atelier Night tokens and shared pieces (picked 5 Dec 2026, uncommitted).** Direction B of `docs/prototypes/`. `resources/css/app.css`: `:root` is daylight (page `#ebe4d2`, card `#fffdf7`, ink `#141c2e`, primary indigo `#1b2c50`) and `.dark` is night (page `#0f1c37`, card `#243e6b`, chalk `#f7f3ea`, primary brass `#e2b95f`; values as set by the contrast pass, see the entry after the customer-side revamp); extra names `--raised --chalk --brass --thread --sage --line --faint --shade` and utilities `bg-brass text-thread text-sage` etc.; `--solid` is the colour the legacy `bg-indigo-600` pages map to (indigo in daylight, `#4670b5` at night so white text passes). Textures and motion are Tailwind utilities: `texture-twill texture-lamp texture-weave edge-pinked stitch-line motion-rise motion-lamp motion-swing motion-off` (set `--i` for the stagger). Under `prefers-reduced-motion` all animation and transition is cut to ~0 and drawn lines show finished (`.te-draw`, `.te-sew`). `body` paints the grain and twill, so layouts must not add their own flat background (`main-layout.tsx` no longer does). Fonts: `vite.config.ts` now loads Fraunces 600/700 through `bunny()` and no longer loads Archivo Narrow or IBM Plex Mono; no npm package added. `app.blade.php` sets the pre-paint html background to `#ebe4d2` / `#0f1c37` (keep it equal to `--background`); the Inertia progress bar is brass. `lib/order-status.ts` gained `THREAD` (the seven stops with a long and a short label), `threadIndex(status)` (-1 for rejected, cancelled, unknown) and `madeFraction(status)` (0 to 1, for the 3D build view); tested in `order-status.test.ts`. New shared components in `resources/js/components/atelier/`: `ButtonMark` (four-hole button, states sewn/now/todo; the shop logo is now `AppLogoIcon`), `ThreadProgress` (horizontal row or vertical list with per-stop detail; renders nothing for rejected or cancelled), `SwatchCard` (order card with a media slot on top, optional link, small tilt; the media is now a 3D garment still), `SizeChart` (size breakdown as a ruled table, goes through `normalizeSizes`, drops zero sizes), `ChalkMark` (self-drawing tick or cross with a word) and `BigFigure` (RM amount in the heading face, via `formatRM`). None are used by a page yet; slice 2 is the first user. `NewSidebar.tsx` uses the shop logo and pill-shaped rows. Contrast was computed for every token pair in both themes (all at least AA; input borders at least 3:1). Evidence is in `docs/redesign/identity/slice1/`.
- **Redesign slices 2-6 (shared pieces, customer pages, tracking, Today).** `lib/order-status.ts` is the one status source: `STATUS_LABEL`, `waitingOn(status, role)` (who it waits on: you / other / done, in words), `dueInfo` (days and tone, none for finished orders), `daysUntil`; `components/orders/order-ui.tsx` has `StatusPill` and `DueBadge` (reads `shop.today`). CustomerDashboard is "Needs you / With the shop / Finished"; ApparelCatalog has no star ratings and no Order button for tailors; MyOrders is cards on a phone and a table from `md`. OrderForm: native date input (CalendarPicker deleted) limited by `shop.minLeadDays/maxLeadDays`, 44px size steppers, upload limits that match the server (15 MB pictures, 50 MB vector files), a fixed bottom bar on phones with pieces, deposit and total, and the 3D preview behind a toggle on phones. OrderTracking: a banner states who the order waits on and holds the action (pay, accept/reject with delivery fee, or for a tailor "Move to <next step>" using `viewer.advanceTo`, which `OrderController::viewer()` sets only for deposit_paid to ready), then a Total / Paid / Still to pay / Due strip. Checkout has a Copy button for the account number and a required reference. `TailorOrderController::dashboard()` now renders `TailorDashboard` ("Today") with `decide` (pending, oldest first, max 20), `payments` (first 10 pending) with `paymentsTotal`, `overdue` and `dueSoon` (active orders other than pending, due before today / within 7 days, max 30 each), `owed` (ready orders with a balance) and `stats`; the old `recent` prop and the stat tiles, charts and hard-coded "Juan" are gone. Accept (with a delivery-fee field for delivery orders) and Reject work from the page. KanbanBoard cards show the due date and amount owed. Tests: `RedesignFixesTest` (today lists, pending payments, `advanceTo`). Screenshots: `docs/redesign/after/`.
- **Redesign slices 7-11 (tailor lists, Reports, the rest, designer chrome, dead code).** All Orders is a lean list (phone cards, table from `md`) whose rows open the order page; the slide-over panel is gone because the order page now holds every action. `OrderFilters` accepts `status=active` (`OrderFilters::ACTIVE`: everything not completed, rejected or cancelled), used by the page's "Active" option and the CSV export. New orders (`IncomingOrders`) show sizes, artwork, a `DueBadge`, an inline delivery-fee field and an Accept that shows a busy state. Reports opens with one sentence (ordered, collected, still owed), then three one-question charts (cash vs orders by month with the year on the axis, where this period's orders are now with finished stages in grey, top products); chart colours are theme variables so they read in both themes; no tiles, donut or rainbow. ManageCatalog's product form is `ui/dialog` with labelled fields; Users and the OrderForm search, name, address and notes inputs have accessible names. OrderForm warns before leaving with sizes, a name or notes entered (`beforeunload`, plus a confirm on in-app GET visits; the designer hand-off sets `leaveOk` after saving its draft). Status colours: `app.css` maps the amber, emerald, red and blue (and yellow, orange, green, rose, sky) Tailwind scales to the `--you/--done/--late/--shop` tokens, so old chips follow the theme; this also shifted the designer's accents from indigo to the brand red. Solid red/green buttons were moved to `bg-primary` by hand. Designer chrome: emoji icons are now lucide icons (typographic glyphs such as the check, cross and info marks stay). Deleted: `ui/` avatar, badge, breadcrumb, collapsible, icon, navigation-menu, placeholder-pattern, select, sidebar, skeleton, toggle, toggle-group; `layouts/auth/auth-card-layout.tsx` and `auth-split-layout.tsx`; the starter types `AppLayoutProps`, `AppVariant`, `BreadcrumbItem`; and the `sidebarOpen` shared prop. Not done: the npm packages that look unused (`@react-spring/three`, several Radix packages) wait for the owner's OK, the legacy indigo/gray/slate palette shim in `app.css` is kept until the remaining pages use tokens, and `welcome`, auth, settings and privacy pages were only checked through the shim.

- **Customer-side revamp (5 Dec 2026, uncommitted).** The landing page, customer shell, dashboard, catalog, My orders, order tracking, auth pages, notifications and settings were redone on the Atelier Night tokens around one live 3D garment (see "Customer side" in section 6 for the files and `Garment3D` behaviour). `resources/css/app.css`: the first `@theme` block is now `@theme inline`; without it Tailwind v4 resolves the colour variables at `:root`, so a scoped `dark` wrapper (the dark hero panels on a light page) stayed light. Backend: `GET /` is `ProductController::home` (was `Route::inertia`), `ProductController::shelf()` is the shared product list, `OrderFormatter::forCustomer` adds `productId`, `OrderController` adds `modelPath` per order through one batched query (`withModels`). Seeder: `ProductSeeder` descriptions for six products described the wrong garments (a gown, a suit jacket and so on) and would have reached production through `CatalogSeeder`; they now describe the real cuts, and rows in the dev database that still held the old text were updated (6). Order garments are coloured by the product (`lib/garments.ts`), not by the colours the customer chose in the designer. `OrderForm`, `Checkout` and the designer were not redesigned (only the shell, the sticky summary offset `top-24`, and tokens). Tests: `tests/Feature/CustomerRevampTest.php` (home lists only products on sale with `modelPath`; dashboard, My orders and tracking orders carry `modelPath` and `productId`; seeder text names no wrong garment), a `home` row (public) in `AccessMatrixTest`, and `lib/order-copy.test.ts` plus a `payNow` block in `order-status.test.ts`. Checked in a browser (guest, customer, tailor) at 1360 and 390 wide, light and dark, with `prefers-reduced-motion` (two frames 2.5 s apart identical, no looping animation) and no console errors. Not done: the npm packages that look unused are still installed, and of the `Garment3D` fallbacks only reduced motion was checked in a browser; the WebGL-failure, model-failure and low-end-device paths are written but were not triggered or tried on weak hardware.

- **Order page 3D mockup (6 Dec 2026, picture updated 28 Dec 2026).** On `OrderTracking`, `DesignPreview` takes a `mockup` prop. The picture on the Design card is a `GarmentShot` still of the artwork on the 3D shirt, not the flat print file. The link under it still reads "View 3D mockup": a dialog with `ShirtViewer` showing the stored print sheet on the product's model, in the design's shirt colour (`OrderFormatter::withDesigns()` adds `designColor`, `designSheet` and `designPatternedSleeves` to the order). Collar and trim are plain white because the order stores no trim colour. An uploaded print file shows its flat pieces next to each other, so `MockupShirt` first lays them out for the garment with `textureFor()` from `lib/garment-artwork`, the same step the still takes. On the edit order page, `OrderForm` does it with `placePieces()`. It uses `ShirtPreview`, which loads the viewer when the dialog opens (checked on 28 Dec 2026: opened three times in a row at 390 and 1280, the shirt shows each time; "Context Lost" in the console is the canvas that was just closed). Incoming orders (tailor) still show the print picture, because that screen is for checking the file. `isImagePreview` also accepts `/files/preview` and `/files/raster`. Screenshots: `docs/redesign/designer/mockup/`.
- **Designer studio v2 (6 Dec 2026, uncommitted).** Three fixes and a redesign. (1) Off-centre artwork: `use-designer.ts` `activeFrame(panelRef)` returns null until the pattern has loaded, and `addText`, `centerIn` and the `?raster=` effect in `DesignerPage` wait for it, instead of centring on a made-up frame. (2) Dark mode: see "Designer CSS". (3) Stale thumbnail: see "Design File Handling". Redesign: Canva-style layout (rail, context bar, piece strip with live pictures, properties drawer on demand), a team kit (`addTeamKit`: surname and number on the back) and a print-check chip. The check no longer shows a cost estimate and the fake template tags were removed. The "2025 SEASON" preset line now uses the current year. Screenshots: `docs/redesign/designer/studio/`. `TODO(reezal)`: the team-kit and lettering copy, and the `.ai` layer names, colours and RGB-or-CMYK choice (from the `.ai` export). Checks run: Pest 728 passed, tsc, eslint, prettier, Vitest, Pint. PHPStan still shows 4 errors, all in files that were already modified before this work (`ProductController::shelf`, `TailorOrderController` line 71). `eslint.config.js` now ignores `docs/` (untracked prototype files were failing `npm run lint:check`).

- **Contrast pass over the whole app (6 Dec 2026, uncommitted).** The complaint was that text and surfaces looked alike: in night the page, cards, wells, fields and chips all sat within one navy band (card over page 1.2:1), and in daylight a cream card sat on cream paper (1.1:1). The fix is an elevation scale in `resources/css/app.css`, not louder colours. Night: sidebar `#050a15` < page `#0f1c37` < well `--muted` `#14233f` (a recess inside a card) < card `#243e6b` < raised/popover and `--secondary`/`--accent` `#2f4c80`/`#304d82`; border `rgba(239,235,223,0.3)`; `--muted-foreground` `#cfd5e2`; brass `#e2b95f`. Daylight: page `#ebe4d2` (sand) < well/`--secondary`/`--muted` `#ddd4be` < card `#fffdf7`; border `#bdb298`; `--muted-foreground` `#3d465a`; ink `#141c2e`; sidebar `#1b2c50`. Field edge `--input` is 3:1 or better on card and page in both themes. New tokens: `--stage` (the dark hero panel, `bg-stage`, used by the customer dashboard, order stage, landing and auth panels instead of `bg-background` so they stand off the night page), `--field` (input background: white by day, a darker well at night; the base layer gives every `input`, `select` and `textarea` this background, and `bg-[var(--field)]` is the explicit form), `--lift` (card shadow; applied to `[data-slot=card]` and to any `.bg-card.border` through a rule in `@layer components`, so `ui/card.tsx` no longer carries `shadow-sm`). Status tokens were re-tuned: night chips are darker than the card (`--you-bg #33270a`, `--shop-bg #14264d`, `--done-bg #0e3223`, `--late-bg #3d1422`) so they read as inset tags, with text at 6 to 10:1; daylight chips are `#f3dc98 #d3dcee #cde2c6 #f4d0ca`. `--line` (dashed and divider strokes) is 0.5 alpha, `--sidebar-accent` 0.16, and the active sidebar row has a brass inset marker. Component changes: `text-indigo-500/600/700/800` became `text-primary` (the legacy remap sent them to `--solid`, 2:1 on navy), `hover:text-indigo-700` became `hover:underline`, `hover:bg-indigo-700` on primary buttons became `hover:bg-primary/90` (it turned the brass button blue), the OrderForm deposit box and the OrderTracking selected chip use `bg-primary text-primary-foreground`, the destructive button uses `text-destructive-foreground` (white on the night salmon was 2.2:1), form fields that used `border-border bg-muted` or `bg-background` now use `border-input bg-[var(--field)]`, the disabled OrderForm send button is a visible muted button instead of a faded brass one, `text-muted-foreground/30-70` became plain `text-muted-foreground`, `ShirtViewer` and `appearance-tabs` use tokens instead of `bg-white` and `neutral-*`, the landing page's upcoming steps are `opacity-80` (were 45). The `page-title` utility (Fraunces, `clamp(1.75rem, 2.6vw, 2.4rem)`) is the h1 of the tailor and checkout pages. The designer's cutting table colours (`tableFor` in `DesignCanvas.tsx`) were left as they were: they are deliberately lighter behind a dark shirt. Guard: `resources/js/lib/theme-contrast.test.ts` reads both token blocks from `app.css` and fails if a text pair drops under 4.5:1 (7:1 for body text on page and card), a field edge or the ring under 3:1, a card is under 1.2:1 from the page, an edge under 1.6:1, a chip under 1.25:1 from the card, or the night hero panel under 1.25:1 from the page; change token values there and in `app.css` together. Measured with an in-browser audit (every text node against its real composited background, both themes) over 8 customer, 9 tailor and 3 guest pages (the designer and the tracking page were looked at in screenshots, not audited): no text under 4.5:1 (3:1 for large text) after the pass. Not done: the legacy indigo/gray/slate remap in `app.css` is still in place, disabled controls are faded by `opacity` (exempt from WCAG, but pagination uses 70% so they stay legible), and in the designer the cutting table kept its old colours when the theme was switched after the page had loaded (seen in a browser, cause not traced); a reload shows the right ones. **Second round, same day (the first was too subtle to notice): the scale was widened and structure made heavy.** Night: page `#091325`, well `#0f1d3a`, card `#2a4578`, raised/secondary `#36559a`, sidebar `#03070f`, border 0.42 alpha, `--muted-foreground` `#dde3ee`, foreground `#fdfaf2`, field `#070f1f`, brass `#e8be5f`, thread `#ffb1a6`. Daylight: page `#e2d9c0`, card `#fffef9`, well `#d2c8aa`, border `#9a8f73`, primary/sidebar `#14224a`, `--muted-foreground` `#2c354a`, ink `#0e1525`. New tokens `--band` / `--band-foreground` (a solid dark band: indigo with cream text by day, near-black with brass text at night) and `--strip` (brass). Rules in `app.css`: every `thead tr/th` is a band (unlayered so it beats cell classes), `[data-slot=card]` carries a 3px brass strip on top, `body` is weight 500, and the kanban column headers use `bg-band`. Table cards (`AllOrders`, `Users`) use `py-0 pt-[3px] gap-0` so the band sits under the strip. The dev app runs in the `app` container (Vite on 5173, bind-mounted), so none of this needed a container rebuild; `npm run build` fails in the WSL shell because the Wayfinder plugin needs `php` (run it inside the container), so `public/build` is still the pre-revamp bundle.

---

*End of SYSTEM_CONTEXT.md. Update this document whenever system architecture, data models, routing, or key business logic changes.*
