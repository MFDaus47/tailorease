# TailorEase — SYSTEM CONTEXT DOCUMENTATION

> **Purpose:** This is the single source of truth for the entire TailorEase system.
> Every AI agent, developer, or contributor MUST read this file before modifying the system.
> When changes are made, the agent MUST update the relevant sections of this file.
>
> **Last updated:** 2026-12-05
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
| Laravel Fortify | 1.44 | Authentication (login, register, 2FA, passkeys) |
| Inertia.js Laravel | 3.8 | Server-side SPA adapter |
| Laravel Wayfinder | 0.1.23 | Type-safe route generation for frontend |
| Laravel Chisel | 0.1.0 | Blade component helpers |
| Laravel Passkeys | 0.2.0 | WebAuthn passkey support |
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
│   │   ├── User.php             # MongoDB user, PasskeyUser, HasMany orders
│   │   ├── Order.php            # Order document
│   │   ├── Product.php          # Catalog document
│   │   └── Passkey.php          # WebAuthn passkey document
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
Fields: `name`, `email` (unique), `phone` (required at registration and on the profile; a Malaysian mobile number, `App\Support\Phone`: spaces, dashes and brackets are stripped, then it must match `^(+?60|0)1[0-9]{8,9}$`), `organisation` (optional, max 120), `role` (`customer` or `tailor`, default `customer`, indexed), `email_verified_at`, `password`, `two_factor_secret`, `two_factor_recovery_codes`, `two_factor_confirmed_at`, `remember_token`, timestamps. `role` is fillable. `deleted_at` is set when the account is deleted. **Deleting an account never removes records.** `ProfileController::destroy` first asks `User::deletionBlockedReason()`: an order that is not `completed` or `rejected` (`OrderStatus::isActive()`) blocks it, and the only tailor cannot delete themself; the reason comes back as the `account` error. Otherwise `User::anonymise()` keeps the row and sets the name to "Deleted customer" ("Deleted tailor" for a tailor), the email to `deleted+{id}@invalid`, a random password, role `customer`, and clears phone, address, two-factor, remember token and verification; it also deletes the user's passkeys and notifications. Orders, payments, messages and files are untouched, so totals and reports do not change, and the tailor sees the customer as "Deleted customer". The old email can register again. `EnsureAccountIsActive` (web middleware) signs out any session of a deleted account that is still open on another device.

#### `orders`
Fields: `customer_id`, `product_id`, `number` (public reference such as `TE-1001`, unique), `order_name` (optional title), `product_name`, `sizes` (native array), `total_quantity`, `total_sen`, `deposit_sen`, `remaining_balance_sen` (whole sen), `due_date`, `notes`, `has_design` (default false), `design_id`, `design_file_path` (painted sheet, or the designer atlas when the saved design uses `preview_layout` `sheet`), `design_source_path` (original upload, or the raster used to place a vector), `design_print_path` (layout SVG), `design_front_path`, `design_back_path` (transparent front and back cuts), `design_edit` (front/back placement and curve pushes, kept in sync with `design_doc`), `design_doc` (production document: garment, size `M`, per-panel placement, curve pushes), `design_model_path`, `design_vector_path` (uploaded AI, PDF, EPS, or SVG; this is the file the shop prints from when it is present), `design_vector_raster_path`, `design_vector_pages`, `design_layout_svg_path`, `design_panels` (array of `{id, label, path}` per-panel SVGs), `items` (native array), `status` (default `pending`), `status_history` (array of `{from, to, at, by_user_id, by_role, note}`), `rejection_reason`, timestamps. Indexes: `customer_id`, `product_id`, `status`, unique `number`, plus the compound and text indexes listed in section 14 (migration `2026_12_05_000009`).

The MongoDB id stays the route key. `number` is assigned in `OrderNumber` from a `counters` document (`_id: orders`) when the order is created. Screens show `number`, and `order_name` when the customer set one. CSV export uses `number`.

`status` is a string. Allowed values, enforced by `Order::transitionTo()`, are `pending`, `accepted`, `deposit_paid`, `in_production`, `quality_check`, `ready`, `completed`, `rejected`, and `cancelled`. A cancelled order also has `cancellation_reason`, `cancelled_by` (`customer` or `tailor`), `refund_due_sen` and `forfeited_sen` (whole sen).

#### `products`
Fields: `name`, `description`, `category` (indexed), `image_path`, `base_price_sen` (whole sen), `deposit_rate` (default `0.5`), `available` (default true), `rating` (default 0), timestamps. Customer catalog and the order form use `Product::available()`, which matches both boolean `true` and integer `1`. The original seeder wrote `1` and `0`, and MongoDB does not treat those as booleans, so a strict `where('available', true)` returned no products. Manage Catalog lists every product. The seeder now writes real booleans.

#### `passkeys`
WebAuthn credentials. Unique `credential_id`, index on `user_id`. The app model `App\Models\Passkey` extends Laravel's passkey model and uses the MongoDB document trait. `AppServiceProvider` registers it with `Passkeys::usePasskeyModel()`.

#### Other collections
- `password_reset_tokens` — unique `email`
- `sessions` — TTL index on `expires_at`
- `cache`, `cache_locks` — used by the MongoDB cache driver
- `jobs`, `job_batches` — used by the MongoDB queue driver

#### `stickers`
Fields: `name`, `slug` (unique), `category` (indexed), `tags` (array), `svg` (markup string), `active` (indexed, default true), timestamps. The designer loads active stickers. A design element stores a copy of the SVG, so hiding a sticker later does not blank an existing design.

#### `designs`
Fields: `user_id` (indexed), `order_id` (indexed, nullable until the order is submitted), `name`, `product_type`, `shirt_color`, `elements` (designer JSON, including sticker SVG snapshots and a `panel` of `front`, `back`, `sleeve_left`, `sleeve_right`, or `collar`), `production` (garment path and placement document, without a second copy of the elements), `preview_path` (the four-tile print atlas for a design saved after 2026-12-02; older saves are a snapshot of the canvas), `preview_layout` (`sheet` when that preview is the atlas, otherwise `full`), `print_path` (the millimetre panel layout SVG written when the design is saved), timestamps.

#### `payments`
Fields: `order_id` (indexed), `kind` (`deposit` or `balance`), `method` (`bank_transfer`, `duitnow`, `cash`, or `legacy`), `amount_sen` (whole sen, always set by the server), `status` (`pending`, `verified`, `rejected`; indexed), `reference`, `receipt_path` (private disk), `submitted_by`, `verified_by`, `verified_at`, `note` (the rejection reason), `active_key`, timestamps. `active_key` is `"{order_id}:{kind}"` while a payment is pending or verified and null once rejected. A unique partial index on it means one live payment per order and kind, even when two requests race. No card data exists anywhere.

#### `messages`
Fields: `order_id` (indexed), `user_id`, `body`, `sender_role` (`customer` or `tailor`), timestamps.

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
| `dashboard()` | GET /dashboard | Shows customer dashboard with their recent orders |
| `show(Request, Order)` | GET /order-tracking/{order} | Shows single order tracking. Tailors can view any; customers only their own |
| `myOrders()` | GET /my-orders | Lists all orders for the authenticated customer |
| `store(StoreOrderRequest)` | POST /orders | Creates new order. Sets `customer_id` = auth user, `status` = `pending` |
| `edit(Request, Order)` | GET /orders/{order}/edit | Shows order form pre-filled for editing |
| `update(StoreOrderRequest, Order)` | PUT /orders/{order} | Updates order, resets status to `pending` |
| `formatOrder(Order)` | (private static) | Normalizes order data for Inertia props. Handles both single-product and multi-product `items` arrays for `sizes` formatting |

**formatOrder() logic:**
- If `sizes` is a list array: joins non-empty values with commas
- If `sizes` is an assoc array: formats as `"S ×2, M ×3"` etc.
- If `items` has >1 entries: `product` field becomes comma-separated product names with quantities
- Returns a standardized array with keys: `id`, `product`, `customer_name`, `customer_email`, `quantity`, `size`, `total`, `deposit`, `due_date`, `deliveryDate`, `date`, `status`, `notes`, `hasDesign`, `items`

#### TailorOrderController (Tailor-only)
| Method | Route | Purpose |
|--------|-------|---------|
| `ensureTailor(Request)` | (private static) | Aborts 403 if user role !== `tailor` |
| `incoming()` | GET /incoming | Lists pending orders for tailor review |
| `dashboard()` | GET /tailor/dashboard | Props `recent` (5 newest orders) and `stats` (total, revenue in RM, `statusCounts`, last six Malaysian months), worked out by two MongoDB aggregations in `dashboardStats()`; the dashboard never loads every order |
| `allOrders()` | GET /all-orders | 25 per page; filters `search`, `status`, `from`, `to`, `due_before` come from the query string (`App\Support\OrderFilters`), props `orders`, `pagination`, `filters` |
| `updateStatus(Request, Order)` | POST /all-orders/{order}/status | Updates order status (validated against allowed enum) |
| `export()` | GET /all-orders/export | Streams the CSV (`App\Support\OrderCsv`) for the same filters as the page |
| `accept(Request, Order)` | POST /incoming/{order}/accept | Sets status to `accepted` (only from `pending`) |
| `reject(Request, Order)` | POST /incoming/{order}/reject | Sets status to `rejected` and stores the reason in `rejection_reason` (notes are not changed) |

**CSV Export columns:** Order ID, Customer, Email, Product, Size, Quantity, Total, Deposit, Remaining, Order Date, Due Date, Status, Notes

#### Settings Controllers
- `ProfileController` — edit/update/destroy user profile
- `SecurityController` — edit security page (2FA, passkeys), update password

### Form Requests

#### StoreOrderRequest
Validates order creation/update. `OrderController::payload()` prices the items with `OrderPricing::quote()` and stores only the keys in `STORED_FIELDS`. A `design_id` must belong to the signed-in customer (403 otherwise), also when a file is uploaded with it. `has_design` is derived from the stored design paths and panels.
- `items` — required array, 1 to 20 products. Each item is only `product_id` (required string) and `sizes` (required array). Sizes and quantities are checked by `OrderPricing`: sizes XS to XXL, whole numbers 0 to 1000, at least one piece per item. Prices, totals, deposit, product name and `total_quantity` are **not accepted**; anything sent for them is ignored
- `due_date` — required date, after today
- `notes` — nullable string, max 2000
- `order_name` — nullable string, max 80
- `has_design` — boolean, accepted but ignored: the server sets it from the stored design paths
- `design_file` — nullable PNG, JPG or WebP, max 15MB. For a sheet image this is the painted frame
- `design_source` — nullable PNG, JPG or WebP, max 15MB, the original picture or the raster used to place a vector
- `design_print` — nullable SVG, max 5MB, the layout. `design_front`, `design_back` — nullable PNG, JPG or WebP, max 15MB, the front and back cut pieces
- `design_vector` — nullable PDF, AI, EPS or SVG, max 50MB. An uploaded AI, PDF, EPS, or SVG. Stored as the authoritative shop file. `POST /designs/rasterize` draws up to eight pages for the shirt preview. A sleeve is chosen by its shoulder-cap shape on any of those pages. PHP allows a request up to 100MB (`upload_max_filesize=60M`, `post_max_size=100M`, `memory_limit=512M`, `max_execution_time=60`; set in `docker/php/Dockerfile` and the compose `artisan serve` command).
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
- Shared props: `name` (app name), `auth.user` (current user), `sidebarOpen` (from cookie `sidebar_state`)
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

### Layouts
| Layout | File | Purpose |
|--------|------|---------|
| `MainLayout` | `layouts/main-layout.tsx` | Sidebar + Header + content area |
| `AuthLayout` | `layouts/auth-layout.tsx` | Auth pages layout |
| `SettingsLayout` | `layouts/settings/` | Settings sub-layouts |

The shell is a fixed-height row. The sidebar stays in place. The content column is the only region that scrolls, and it does not widen the page.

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
| `welcome.tsx` | home | welcome | Landing page |
| `CustomerDashboard.tsx` | dashboard | CustomerDashboard | Unified customer/tailor dashboard with internal view routing |
| `ApparelCatalog.tsx` | catalog | ApparelCatalog | Product catalog |
| `OrderForm.tsx` | order-form | OrderForm | Bulk order form with multi-product support |
| `OrderTracking.tsx` | order-tracking | OrderTracking | Order detail, progress, and chat. Tailors can accept or reject a pending order here. Customers can pay or edit when the status allows it. |
| `MyOrders.tsx` | my-orders | MyOrders | Customer's order list |
| `Checkout.tsx` | checkout | Checkout | Shows the shop's bank, DuitNow and cash instructions, then the customer submits method, reference and an optional receipt. Shows "waiting for the tailor" while a payment is pending. |
| `PaymentSuccess.tsx` | payment-success | PaymentSuccess | "Sent for verification" page after a submission |
| `PaymentFailed.tsx` | payment-failed | PaymentFailed | Payment failed page |
| `IncomingOrders.tsx` | incoming | IncomingOrders | Tailor's incoming pending orders |
| `TailorDashboard.tsx` | tailor.dashboard | TailorDashboard | Tailor dashboard (rendered inside CustomerDashboard) |
| `AllOrders.tsx` | all-orders | AllOrders | All orders table with status editing |
| `KanbanBoard.tsx` | kanban | KanbanBoard | Production board for `accepted` through `ready`. Columns share the page width. Completing a ready order removes it from the board; the status is still `completed`. |
| `ManageCatalog.tsx` | manage-catalog | ManageCatalog | Catalog management for tailors |
| `Reports.tsx` | reports | Reports | Order value, collected and outstanding by month, status funnel, product breakdown, date range |
| `Notifications.tsx` | notifications | Notifications | Notification center |
| `DesignerPage.tsx` | designerPage | DesignerPage | Full-screen 2D/3D design studio |
| `PrintLab.tsx` | print-lab | PrintLab | Test page at `/print-lab`, tailor-only (customers get 403). The mockup is a white shirt: orange front, blue back, yellow left sleeve, purple right sleeve, green collar, red neck strip. Sleeve colour is only the `FABRIC 2` mesh. The pattern editor is below it and does not recolor that mockup. |
| `settings/profile.tsx` | profile.edit | settings/profile | Profile settings |
| `settings/security.tsx` | security.edit | settings/security | Security settings (2FA, passkeys) |
| `settings/appearance.tsx` | appearance.edit | settings/appearance | Appearance settings |

### CustomerDashboard.tsx
`/dashboard` renders only the customer home. Tailors who open `/dashboard` are redirected to `/tailor/dashboard`. Catalog, my orders, tracking, checkout, payment results, and the production board are separate Inertia pages. Links use `router.visit` with the product or order id in the URL. Role comes from `auth.user.role`.

The old client-side view switch is gone. Historical note of the views it used to swap:

```tsx
// Internal View type
type View =
  | "dashboard" | "catalog" | "my-orders" | "order-form"
  | "order-tracking" | "payment-success" | "payment-failed"
  | "incoming" | "kanban" | "manage-catalog"
  | "reports" | "notifications" | "checkout";
```

It has a `role` state (`"customer"` | `"tailor"`) and a `view` state. The `renderView()` function switches between:
- Customer views: dashboard, catalog, my-orders, order-form, order-tracking, checkout, payment-success, payment-failed
- Tailor views: dashboard (TailorDashboard), incoming, kanban, manage-catalog

**Key implication:** Inertia navigates to `/dashboard` and `CustomerDashboard` handles ALL sub-navigation client-side. Other "pages" like `OrderForm` are rendered as children of this router, NOT via separate Inertia visits.

### Designer System Files

| File | Purpose |
|------|---------|
| `DesignerPage.tsx` | Full-screen designer workspace orchestrator |
| `DesignCanvas.tsx` | Konva 2D canvas for one pattern piece: millimetre stage, rulers, cut-line mask, smart snapping, zoom and pan, in-place text editing, zone overlay |
| `CanvasToolbar.tsx` | Piece tabs with layer counts, zone / cut line / grid / snap toggles, zoom |
| `Studio3DLiveView.tsx` | Three.js 3D shirt live preview |
| `StudioShowcaseModal.tsx` | Export/showcase modal |
| `Topbar.tsx` | Designer top toolbar (undo/redo, view mode, product type, export, save) |
| `LeftSidebar.tsx` | Tools panel (text, shapes, stickers, images, lines, templates, colors) |
| `RightSidebar.tsx` | Properties panel (place in zone, copy to piece, transform, typography, shapes, lines, layers from every piece, image filters) |
| `MultiSidePreviewDock.tsx` | Live thumbnails and layer counts per piece, plus the 3D modes. An inline strip under the canvas, not an overlay. |
| `OpenDesignerButton.tsx` | Styled button (Tailwind; it used to have no CSS and rendered as bare text) that visits `/designer`. Props: `returnTo`, `label`, `variant`, `onBeforeOpen`. |
| `AlignmentToolbar.tsx` | Quick alignment buttons |
| `AssetLibrary.tsx` | Asset picker |
| `KeyboardShortcutsPanel.tsx` | Keyboard shortcuts modal |
| `PreflightInspectorModal.tsx` | Pre-flight check per piece (past the cut line, low-resolution images, tiny type, hairlines, low contrast with the shirt, font not loaded, blank front or back), then the unit cost. A finding focuses its layer. |
| `TextEffectsPanel.tsx` | Text styling (stroke, shadow, transform) |

### Apparel 3D Components
| File | Purpose |
|------|---------|
| `ShirtViewer.tsx` | Three.js canvas wrapper with OrbitControls, front/back toggle |
| `ShirtModel.tsx` | Cloned GLB mesh. A normal picture keeps the GLB UVs. A print sheet puts the front and back panels on the body mesh only. The sleeve print comes only from the mesh whose name contains `FABRIC 2`: that mesh holds both sleeve tubes. Vertices on the left of the body centre read the left sleeve slot, vertices on the right read the right sleeve slot. The shoulder crest takes the light cap. The sleeve piece is drawn at three quarters of its size and anchored at the cuff, so the logo is smaller and sits low on the outer side; the shoulder above that keeps the nearby cap colour instead of stretching the artwork. A body vertex is never a sleeve. A saved design with one sleeve placement is drawn on both sleeves. A collar mesh can take the collar panel texture. Placket, buttons, and lining stay a solid trim color. Meshes far from the garment are dropped. |
| `CameraController.tsx` | Camera animation between front/back views |

---

## 7. AUTHENTICATION & AUTHORIZATION

### Auth Stack
- **Laravel Fortify** handles login, registration, password reset, email verification
- **Passkeys** (WebAuthn) via `@laravel/passkeys` package
- **Two-Factor Authentication** via Fortify's built-in 2FA
- Session-based auth with Inertia
- **Mail.** `APP_NAME` is `Tailor-Ease`, so mail headers, subjects and `VITE_APP_NAME` use the shop's name. `App\Support\AuthMail` is the wording of the verification and password reset mails (set in `AppServiceProvider::configureMail()` through `VerifyEmail::toMailUsing` and `ResetPassword::toMailUsing`). In development the `mailpit` compose service catches every mail (inbox at `http://localhost:8025`, bound to 127.0.0.1); `.env.example` has the SMTP settings to use on a real server, and `MAIL_FROM_ADDRESS` must be changed to an address on a domain you own (with SPF and DKIM) or mail goes to spam. Verification and reset mails are sent during the request, not queued: queueing needs a production worker (P0-7). `phpunit.xml` sets the mailer to `array` and `APP_NAME` to `Tailor-Ease`.

### Route Protection
- `auth` middleware on all authenticated routes (`routes/web.php:11`)
- `verified` middleware on most routes and it is enforced: `User` implements `MustVerifyEmail`, so an unverified account is sent to `verification.notice` from every route behind `verified`. The profile page (`settings/profile`) is outside `verified` on purpose, so a mistyped email can be corrected. Registering, and changing the email on the profile, both send a verification mail; a changed email is unverified until confirmed. Migration `2026_12_05_000008_verify_existing_users` marked every account that existed before enforcement as verified (once).
- Tailor routes use the `tailor` middleware (`EnsureUserIsTailor`), which aborts with 403 unless `role` is `tailor`

### Policies (who may touch which record)
Access to records goes through policies in `app/Policies/` and `Gate::authorize`, not hand-written checks in controllers: `OrderPolicy` (create, view, update, pay, message, decide, advance, recordPayment), `DesignPolicy` (view, update), `PaymentPolicy` (viewReceipt, verify) and `AppNotificationPolicy` (update). The answer is the same everywhere: a customer asking for someone else's record gets **404** (`denyAsNotFound`, so a stranger cannot tell the record exists), and a person with the wrong role gets **403**. A tailor cannot place, edit, check out or pay for an order (403), cannot change a design that is not theirs, and can view every order, design file and receipt. `StoreOrderRequest::authorize()` runs the order policy before validation. A design's `order_id` is only accepted if the signed-in user placed that order (validation error otherwise). `tests/Feature/AccessMatrixTest.php` runs every application route as guest, owner, another customer and the tailor, and fails if a new route is not in its table.

### Rate limits and security headers
- **Limits** (named limiters in `AppServiceProvider::configureRateLimits()`, per user or IP): orders 10/min (`orders.store`, `orders.update`), messages 30/min, designs 20/min, payments 5/min, rasterize 6/min, register 5/min per IP (the `register` limiter is on all Fortify routes through `config/fortify.php` and only counts `register.store`). Over the limit is a 429.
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
`barryvdh/laravel-dompdf`, built by `App\Support\Documents` (reads only the order and its verified payments) and `DocumentController`, views in `resources/views/pdf/`. `GET /orders/{order}/invoice.pdf` is a **quotation** (`QT-{order digits}`, no counter) until the deposit is paid and an **invoice** (`INV-0001`...) from `deposit_paid` on; the invoice number is taken once from the `counters` collection (`App\Support\Counter`, also used by order numbers) and kept in `orders.invoice_number`. `GET /payments/{payment}/receipt.pdf` is a receipt (`RC-0001`..., kept in `payments.receipt_number`) and only exists for a verified payment (404 otherwise). Both are policy-checked like the order itself (`view` / `viewReceipt`): the customer who owns it and the tailor; another customer gets 404. Lines are one per product and size, with a separate Delivery line, total, deposit, paid (verified payments), outstanding, and Malaysian dates. Shop details come from `config/tailorease.php` `shop` (`SHOP_NAME`, `SHOP_SSM`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_EMAIL` in `.env`; unset ones print as "Set SHOP_...", so fill them before going live). The old `/payments/{payment}/receipt` is the customer's uploaded proof of payment, now labelled "View proof of payment". Tests: `tests/Feature/DocumentsTest.php`.

### Email notifications
`Notifier::to()` / `toTailors()` always save the in-app notification, and also email it when called with `mail: true`, through the queued `App\Notifications\OrderUpdate` (subject "Tailor-Ease: {title}", a link to the order). Emailed events: a new or resubmitted order (to tailors), accepted, rejected, ready and completed (to the customer; the production steps in between are in-app only), payment verified and payment rejected, cancellation (to the other side), and new messages (to the other side, at most one email per order and recipient per 15 minutes, using `Cache::add`). A person who turns off "Email me about my orders" on the profile page (`users.email_notifications`, absent means on) gets no mail but keeps every in-app notification; deleted accounts never get mail. Mail needs the queue worker (`queue:listen` in compose; a production worker is P0-7). In development the mail lands in Mailpit at http://localhost:8025. Tests: `tests/Feature/EmailNotificationsTest.php` (`Notification::fake()` per event).

### Contact and fulfilment
Customers give a `phone` when they register (and can change it, and `organisation`, on the profile page); an older account without a phone is told to add one on the order form (`needsPhone`) and cannot place an order until it does (`StoreOrderRequest::after`). An order has `fulfilment` (`pickup`, the default, or `delivery`) and, for delivery, a required `delivery_address` (pickup stores none). The tailor sets an optional `delivery_fee` (RM, 0 to 1000, delivery orders only) **when accepting**: it is stored as `delivery_fee_sen` and added to `total_sen` and `remaining_balance_sen`; the deposit does not change, so the balance the customer pays includes the fee. Because only a delivery order can take a fee, Incoming sends delivery orders to the order page to accept. The tailor sees phone, organisation, fulfilment, address and fee on the order page (`customerPhone`, `organisation`, `fulfilment`, `deliveryAddress`, `deliveryFee` in `OrderFormatter`) and in the CSV export. Tests: `tests/Feature/ContactAndFulfilmentTest.php`. Demo accounts have phones `0120000001` (tailor) and `0120000002` (customer).

### Cancellation
`POST /orders/{order}/cancel` (`OrderCancellationController`, policy `OrderPolicy::cancel`, throttle `orders`). A **customer** can cancel their own order while it is `pending` or `accepted`, that is before any deposit is verified. The **tailor** can cancel any order that is not `completed`, `rejected` or `cancelled`. `OrderStatus::canCancel()` holds the rule and the server answers 409 where it does not apply; `viewer.canCancel` tells the page whether to show the button. A reason is required and goes into the status history. If payments were already verified, the tailor must choose `settlement`: `refund` (the order records `refund_due_sen` = verified total, to be returned by hand) or `forfeit` (`forfeited_sen` = verified total, kept by the shop); otherwise validation fails. Payments still waiting for verification are rejected with the note "Order cancelled". The other side is notified (tailor notified of a customer cancel; the customer is told the reason and the refund or forfeit of a tailor cancel). Cancelled orders earn no revenue in Reports, are not on the production board, do not block account deletion, and cannot be edited, paid or moved. Refunds are not payment rows, so they never count as money received. There is no refund tooling yet beyond the recorded figure.

### Business Rules
1. Only `pending` orders can be accepted or rejected
2. A tailor can move an order only to the next status: `pending → accepted → deposit_paid → in_production → quality_check → ready → completed`. Reject is allowed only from `pending`. The move from `accepted` to `deposit_paid` is not offered by hand (`updateStatus` answers 422): it happens when a tailor verifies the deposit payment. A balance payment is submitted while the order is `ready`, and verifying it does not change the status. `ready → completed` needs verified payments of at least the order total, or a tailor-written `override_reason` that is stored in the history note. The production board shows `accepted` through `ready` in columns that fit the page. `completed` stays a real status and is listed on All Orders, not on the board.
3. When an order is edited by a customer, status resets to `pending`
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
  activeView: ShirtView;        // "front" | "back" | "sleeve_left" | "sleeve_right" | "collar"
  viewMode: ViewMode;           // "2d" | "split" | "3d"
  productType: ProductType;     // "tshirt" | "hoodie" | "polo" | "jersey"
  printZone: PrintZone;         // "front" | "back" | "left_chest" | "sleeve_left" | "sleeve_right"
  history: DesignElement[][];   // Undo stack (max 50)
  historyIndex: number;         // Current position in history
  zoom: number;                 // Canvas zoom (0.25 – 4)
  panX: number;                 // Pan offset X
  panY: number;                 // Pan offset Y
  showGrid: boolean;            // Grid overlay toggle
  snapEnabled: boolean;         // Snap-to-center toggle
  live3dDataUrl: string | null; // Current 2D canvas export for 3D texture
}
```

### Element Types
| Type | Interface | Description |
|------|-----------|-------------|
| `text` | `TextElement` | Text with font, size, color, stroke, shadow, alignment, transform |
| `image` | `ImageElement` | Raster image with src |
| `shape` | `ShapeElement` | rect, circle, triangle, star, diamond, hexagon |
| `sticker` | `StickerElement` | SVG from the `stickers` collection, stored on the element as `stickerId` plus `svg`, and drawn as a Konva image. The same pixels are in the canvas export that becomes the 3D shirt texture. |
| `line` | `LineElement` | Vector line with points, stroke, dash |

### Canvas Architecture
- **2D Canvas:** React Konva stage sized to the active pattern piece from `public/templates/<garment>.json`, so a sleeve is wide and a collar is shallow. Pieces are Front, Back, Left sleeve, Right sleeve, and Collar when the garment has one. A tab strip above the canvas (`CanvasToolbar`) switches pieces and shows how many layers each holds; the thumbnail dock below does the same and keeps the split view when you change piece.
  - The stage is the media box in millimetres, drawn at `fit × zoom` pixels per millimetre (so it stays sharp when zoomed). A red edge is the bleed. The pattern outline is the cut, filled with the shirt colour. A dashed blue inset is the safe area, a dotted line is the centre line, and NECK / HEM or SHOULDER / CUFF labels orient each piece. The workspace behind it is lighter for dark shirts and darker for pale ones. "Cut line" dims everything outside the outline (artwork there prints but is cut away). Rulers are in millimetres with a live cursor marker; the status bar shows the cursor, or X / Y / W / H / angle while you drag or resize.
  - Elements are stored in millimetres on their piece (`units: "mm"`) with x, y, width, height as the unrotated box. **Every element turns and flips about its centre**, on the canvas, in the atlas, and in the SVG. Older saves (stage pixels, top-left pivot, or the shared `panel: "sleeve"`) are converted by `legacyToMm` / `pieceIdOf` when the pattern loads, keeping the same picture.
  - Smart snapping while dragging: the dragged box's left / centre / right and top / middle / bottom snap to the safe-area edges, the piece centre, and other layers on the piece, within 7 screen pixels, with magenta guide lines. Rotation snaps every 45°. Resize handles: corners keep proportions for images, stickers, and text (Shift frees them); side handles change a text box's width; a line has only its end handles.
  - Zoom 25%–600%: toolbar, `+` / `−`, or Ctrl + wheel at the pointer. Pan with Space + drag, middle mouse, or the scrollbars. Ctrl+0 fits.
  - Double-click text to edit it in place. The box height always follows the wrapped lines.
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
  - `production-export.ts` writes an Illustrator SVG in millimetres: every panel on one sheet, the outline as the cut, a red media box, and a blue safe inset, plus one SVG per panel. The order form does not show the editor. Submitting a picture builds that layout in the background. Saving in the designer stores the same kind of SVG on the design, and the order uses it when that design is selected. An uploaded AI, PDF, EPS, or SVG is kept as the shop file and is not cut into new panels. Its preview finds the separate pieces on the page. The panel with the deeper neck curve is the front; the flatter panel is the back. A piece with a domed shoulder cap is a sleeve, on whichever page it is drawn. It keeps its own proportions: the tile is cropped to the area inside the cut line and the preview stores its width-to-height ratio. The body panel keeps its real shape, including the curved armhole and the side stripe, and is not stretched into a rectangle. Only the art inside the cut line is shown on the shirt. What lies outside the line (page white, the line itself, the bleed) is replaced by the colour of the nearest art inside it, so no white or line reaches the hem or a seam. A solid line of any colour is traced, including where it curves in at the neck, armhole, and hem. A mark inside that line, such as a chest logo, stays. A dashed line uses the strong ring just inside the outer edge and is trimmed further in so the dashes do not show. White page and the colour outside the line are bleed: they are printed on the shop file and cut away, so they are not drawn on the mockup. A single picture, with no separate sleeve piece, stays on the GLB UVs.
  - A sheet order stores the original image, `design_doc`, the front/back `design_edit`, the painted frame on `design_file_path`, the model path, the layout SVG, and the per-panel SVGs. Reopening the order paints from the original plus `design_doc` (or `design_edit` on older orders). The draft also sits in IndexedDB. An AI, PDF, EPS, or SVG upload is stored on `design_vector_path` and is the file the shop should print. `POST /designs/rasterize` (Ghostscript, Poppler, or librsvg in the app image) makes a PNG so that file can still be placed in the editor and on the mockup. If the server cannot read it, an SVG can still be rasterized in the browser; other vector types stay as a download without a mockup.
  - A mesh whose center is more than twice the main garment's size away from that garment is removed before centering. That hid an experimental export whose `Button_2` was at scale 100, outside the shirt, and the centering box followed it.
  - `OrbitControls` for interaction
  - The studio viewer loads an environment map. The order-form viewer uses the scene lights, so a failed environment download does not take down the form.
  - `CameraController` for front/back animation
  - The designer does not snapshot the canvas onto the model. `composeDesignerPreview` paints each panel from its elements, in the same millimetres as the shop SVG, into the upload atlas: front top-left, back top-right, left sleeve bottom-left, right sleeve bottom-right. The studio viewer uses `layout="sheet"` and `mapSleeves`. A collar panel is a separate texture on the collar mesh. Trim uses the shirt color. The panel buttons show those panel paintings.

### Design Flow
1. User opens designer from the OrderForm Artwork card (same tab; see Designer Save Flow)
2. `DesignerPage` loads, reads `?id=` (order ID) and `?name=` params (the old `?campaign=` is still read as a fallback)
3. `useDesigner()` initializes state (default: dark shirt, front view, split mode)
4. User adds elements via left sidebar tools
5. Each mutation pushes to history stack (max 50 entries)
6. On element, color, or garment changes, `sync3dTexture()` rebuilds the print atlas and updates the 3D shirt
7. Save posts the element JSON, `preview_layout: sheet`, the atlas JPEG, and the panel SVG to `POST /designs`. The files are stored on the `public` disk. The browser returns to the `return` path with `?design={id}`.
8. Submitting the order stores `design_id` and copies the atlas onto `design_file_path`. The order form shows that atlas with `layout="sheet"` and `mapSleeves`, and rebuilds it from the elements so the collar panel is included. An uploaded vector still takes the preview instead.

### Templates
Built-in presets: `esports`, `varsity`, `cyberpunk`, `vintage`. Each is a predefined array of `DesignElement` objects.

### Image Filters
- `removeBackground()` — client-side background removal (uses canvas processing)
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
- Dark theme with CSS custom properties
- Scoped class names prefixed with `ds-` or `designer-`
- Not using Tailwind classes — pure CSS with design tokens

---

## 10. ROUTING & NAVIGATION

### Laravel Routes (`routes/web.php`)
```php
// Public
Route::inertia('/', 'welcome')->name('home');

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
    Route::get('orders/{order}/payment-success', [PaymentController::class, 'success'])->name('orders.payment-success');
    Route::get('orders/{order}/payment-failed', [PaymentController::class, 'failed'])->name('orders.payment-failed');
    Route::get('payments/{payment}/receipt', [PaymentController::class, 'receipt'])->name('payments.receipt');
    Route::post('orders/{order}/messages', [MessageController::class, 'store'])->name('orders.messages.store');
    // tailor group: POST payments/{payment}/verify and payments/{payment}/reject
    
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');
});

// Designer (separate middleware group, no verified required)
Route::get('designer', [DesignController::class, 'editor'])->name('designerPage');
Route::post('designs', [DesignController::class, 'store'])->name('designs.store');

// Settings (from routes/settings.php)
// Profile, Security, Appearance routes

// Passkey endpoints
Route::get('.well-known/passkey-endpoints', ...)->name('well-known.passkeys');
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
   → router.visit('/designer?name=<product>&model=<glb>&return=<path>[&order=][&design=][&raster=]')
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
- Success/error flashes via `->with('success', '...')` on redirects
- Inertia automatically provides `flash` prop on next request
- App uses `sonner` Toaster for toast notifications (in `app.tsx`)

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
  deliveryDate: string;      // e.g. "Jun 28, 2026"
  date: string;              // e.g. "May 28, 2026"
  status: string;
  notes: string | null;
  hasDesign: boolean;
  items: any[] | null;       // Multi-product items array
}
```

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
  date: string;              // e.g. "Jun 2, 2026"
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
The order page thread aligns each bubble to the person viewing it. While that page is open, `usePoll` reloads the `messages` prop every 4 seconds and throttles that reload when the tab is in the background. The poll stops when the page unmounts. There is no websocket. WhatsApp is not connected.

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
- **Receipts** are stored on the private `local` disk under `payment-receipts/` with a generated name, and are served only by `GET /payments/{payment}/receipt` to the order's customer or a tailor (anyone else gets 404), with `nosniff` and no caching.
- **Completion.** `TailorOrderController::completionNote()` adds up `verified` payments. Below `total_sen` the request fails with a validation error on `override_reason`; the All Orders panel and the Kanban card then ask for a reason, and the reason is stored in the history note ("Completed without full verified payment (RM x of RM y): ...").
- **Bank details** come from `config/payment.php` and `.env`: `PAYMENT_BANK_NAME`, `PAYMENT_ACCOUNT_NAME`, `PAYMENT_ACCOUNT_NUMBER`, `PAYMENT_DUITNOW_ID`. Unset, the checkout page shows "Set PAYMENT_...", so fill them in before going live.
- **Order lists and the export.** `App\Support\OrderFilters` reads and validates `search` (max 100, matched literally and case-insensitively against number, order name, product name and the customer's name or email), `status`, `from`/`to` (Malaysian days on `created_at`) and `due_before`; an invalid value is a 302 with a session error. All Orders, My Orders and Notifications are paginated 25 to a page (`pagination` = page, lastPage, total, perPage, from, to). The filters live in the URL: `resources/js/lib/list-filters.ts` (`useListFilters`, search debounced 300 ms) and `components/orders/Pagination.tsx`. Incoming Orders and the production board are not paged, as they hold only pending or in-progress orders. The CSV has a UTF-8 BOM, ISO dates (`Y-m-d`, Malaysian time) and one row per product on an order, with unit price and item subtotal on every row and the order's total, deposit, paid (verified payments only), outstanding and delivery fee on the first row only. A cell starting `= + - @` tab or return gets a leading apostrophe (a plain phone number is left alone). Aggregations that read raw collections must pass the connection's session (`['session' => $connection->getSession()]`) or they cannot see rows written inside a test transaction. Tests: `tests/Feature/OrderListsTest.php`.
- **Reports.** `GET /reports?from=YYYY-MM-DD&to=YYYY-MM-DD` (default: the six Malaysian months up to today; `to` must not be before `from` and the range is at most 24 months) is built by `App\Support\Reports` with MongoDB aggregations, not by loading orders into PHP. Definitions: **order value** = total of orders placed in the range with status accepted through completed (pending, rejected and cancelled are not value); **collected** = verified payments whose `verified_at` is in the range, whatever happened to the order later (a cancelled order's verified deposit still counts as collected); **outstanding** = for those value orders, total less verified payments, never below zero per order. Orders are bucketed by Malaysian month of `created_at`. Props: `range`, `months` (orders, completed, rejected, cancelled, orderValue, collected, outstanding), `totals` (adds `avgLeadDays`, the mean of last status-history time minus created time over completed orders, or null), `funnel` (every status in order, with counts), `products` (top 20 by value: units, orders, value; orders saved before `items` count as one item). Tests: `tests/Feature/ReportsTest.php` with a hand-checked fixture.
- **Error pages.** `bootstrap/app.php` passes every error response through `App\Support\ErrorPage::for()`, which renders the Inertia page `error` (`resources/js/pages/error.tsx`, no app layout, so it also works when the failed request had no signed-in user) for 403, 404, 419 ("Session expired"), 429, 500 and 503, keeping the status code. The text is fixed in `ErrorPage::PAGES`, never the exception message. It leaves the response alone for requests that want JSON (including `api/*` and ndjson) and for 5xx while `APP_DEBUG` is on, so developers keep the debug page. Business-rule refusals that a person can hit in the UI (a tailor's status change that is not allowed, accepting or rejecting an order already decided, editing an order that has moved on) are not errors any more: they redirect back with an error toast (`Inertia::flash('toast', ['type' => 'error', ...])`, shown by `use-flash-toast`). The cancel and payment-claim 409s are unchanged. Note that `->with('success', ...)` flashes in the controllers are not displayed anywhere; only `Inertia::flash('toast', ...)` is. Tests: `tests/Feature/ErrorPagesTest.php`.
- **User management.** Tailor group, `UserManagementController`: `GET /users` (`users.index`; `search` on name or email matched literally, `role`, `verified`; 25 a page; deleted accounts are not listed; sidebar "Users"), `POST users/{user}/role` (`customer` or `tailor` only; there are no other roles), `/disable`, `/enable`, `/verification` (resend the verification email to an unverified user). Refusals redirect back with an error toast: you cannot change your own account here, and a tailor cannot be demoted or disabled when no other tailor can sign in (`User::hasOtherActiveTailor()`, which ignores disabled and deleted tailors). `users.disabled_at` (datetime cast, `User::isDisabled()`): `Fortify::authenticateUsing` in `FortifyServiceProvider` refuses a disabled account with "This account has been disabled. Please contact the shop." only after the right password, so it does not reveal which emails exist; `EnsureAccountIsActive` signs out any open session of a disabled or deleted account on its next request (this also covers passkey sign-in); `Notifier` skips disabled users (in-app for tailors, email for everyone). Tests: `tests/Feature/UserManagementTest.php`, plus five rows in the access matrix.
- **Catalog lifecycle.** A product is archived, never deleted: `POST products/{product}/archive` and `/restore` (tailor group) set and clear `products.archived_at`. `Product::available()` (the customer catalog and the order form) excludes archived products, `OrderPricing::quote()` refuses one (so it cannot be ordered, even by a stale form), and Manage Catalog lists it only under "Show archived", marked and with a Restore button. Past orders keep their own copy of the product name and price. The product image is an upload only (`jpg`, `jpeg`, `png`, `webp`, checked by extension and by content, max 4 MB); the free-text image address is gone. A replaced upload is deleted from the public disk, but a picture that ships under `public/products-images/` never is. `model_path` must look like `/models/name.glb`. Tests: `tests/Feature/ProductLifecycleTest.php`.
- **Sizes and surcharges.** Each product has `sizes`, a list of `{code, surcharge_sen, chest}` (1 to 12; code 1 to 6 letters or digits, unique ignoring case, stored upper-case; surcharge RM 0 to 500 per piece; chest is a short fit note). `Product::sizeList()` returns it, or `Product::DEFAULT_SIZES` (XS to XXL, no surcharge) when a product has none, so nothing had to be migrated. `OrderPricing::quote()` accepts only the product's own codes (anything else is a validation error on `items.N.sizes.CODE`), lists every offered size in the item's `sizes` map, prices each piece at base plus that size's surcharge, and stores the per-size unit prices on the item as `size_prices` (so a later change to the product never reprices an order, and invoice lines (`Documents::lines`) show the right unit price for each size). `base_price_sen` stays the base price. The CSV's "Unit price" is the base price; "Item subtotal" is exact. Pages receive `products[].sizes` as `{code, surcharge (RM), chest}`; `resources/js/lib/sizes.ts` (`sizeCodes`, `normalizeSizes(saved, codes)`, `unitPriceFor`, `subtotalSen`) and the order form list the product's own sizes and show each size's own price; Manage Catalog has a sizes editor in the product dialog. Tests: `tests/Feature/ProductSizesTest.php`, `resources/js/lib/sizes.test.ts`.
- Migration `2026_12_05_000004_payment_verification` marks every earlier payment `verified` with method `legacy`, renames `recorded_by` to `submitted_by`, gives the first live payment per order and kind its `active_key`, and creates the unique `active_key` index. Safe to run again. `2026_12_05_000005_payment_indexes` adds `{order_id, status}` and `{status, created_at desc}`. `2026_12_05_000009_add_query_indexes` adds the rest, one per list the app runs: orders `{status, created_at desc}`, `{customer_id, created_at desc}`, `{due_date}` and a text index `orders_search` on `number`, `order_name`, `product_name`; messages `{order_id, created_at}`; notifications `{user_id, audience, created_at desc}` (the bell, read on every page) and `{user_id, audience, read}` (the unread count); products `{available, name}`. `tests/Feature/IndexesTest.php` checks the index keys exist and that `explain` shows IXSCAN, not COLLSCAN, for the main lists.
- Tests: `tests/Feature/PaymentFlowTest.php`. `PaymentFactory` makes a verified deposit; `->pending()`, `->rejected()` and `->balance()` change that.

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
- The draft survives a visit to the designer only. It is not an autosave, it expires after 2 hours, and opening "New order" later starts clean.

### Design File Handling
- The designer saves a `designs` document, the print atlas, and the millimetre panel SVG on the `public` disk. Export as SVG downloads that shop layout. Export as PNG or JPEG downloads the atlas. `?raster=` on `/designer` places an uploaded preview image on the current panel when the path is under `/storage/` or `/templates/`.
- `orders.design_id` points at that document. `design_file_path` is the preview URL when the order uses that designer save.
- A PNG or JPG dropped on the order form stays the shirt preview. On submit the browser also builds the panel layout (front, back, sleeves, and collar when the garment has one) and stores that SVG as `design_print_path`, with one SVG per panel. The customer does not have to supply an Illustrator file. An AI, PDF, EPS, or SVG is stored on `design_vector_path` as the shop file and is not split into new production panels. When that file is several pieces on one page, the shirt preview puts the collared panel (the deeper neck curve) on the front, the flatter panel on the back, and a sleeve, recognised by its shoulder cap on any page, on the arms. The mockup draws only the art inside the cut line. The shop file still prints the bleed outside that line, and the outline is where it is cut. A single picture is not rearranged. A raster is stored for the preview when the server can read it. `clear_sheet` drops an older generated layout when a finished vector replaces it. The visible pattern editor lives only at `/print-lab`.
- An AI, PDF, EPS, or SVG from the order form is stored on `design_vector_path`. That file is the authoritative production file. A raster is stored beside it when the container can read the format. Removing the picture sends `sheet_removed` and clears the stored design files. While a design file is uploading, the order form shows how much has been sent. Preparing the preview then counts pages as they are drawn, and placing the pieces fills the rest of the bar. Submitting the order shows the same kind of bar for the form upload.
- Garment patterns live in `public/templates/*.json`. `scripts/build-garment-templates.mjs` regenerates them.
- Product images uploaded from Manage Catalog are stored under `products/` on the same disk.

---

## 15. FILE STORAGE & MEDIA

### Current Setup
- `config/filesystems.php` — uses default `local` disk
- Product images referenced by the `image_path` field
- Customer design files (previews, print layouts, panels, vector files, designer previews) are stored on the private `local` disk under `designs/`, never under `public/`. See Upload Rules.
- No S3/cloud storage configured in `.env.example`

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
- A designer save stores the print atlas as a JPEG and the shop layout as an SVG on the `public` disk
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
composer pint             # Laravel Pint (code style)
composer phpstan          # Static analysis
composer test             # Pest tests
composer ci:check         # All checks combined
```

---

## 17. TESTING & QUALITY

### Test Framework
- **Pest PHP** (v4) with Laravel plugin
- Test directory: `tests/`
- PHPUnit config: `phpunit.xml` (MongoDB database `tailorease_testing`, `RefreshDatabase` on feature tests). `tests/bootstrap.php` writes that database name into `$_SERVER` as well as `$_ENV`, because Docker Compose already sets `MONGODB_DATABASE=tailorease` and Laravel reads `$_SERVER` first. `tests/TestCase.php` purges the `mongodb` connection on `DatabaseRefreshed`, because `db:wipe` (run by `migrate:fresh` once the migrations collection exists) disconnects it and the MongoDB connection doesn't reconnect before `RefreshDatabase` starts its transaction.
- Run tests inside the app container: `docker compose exec app php artisan test`
- Factories: `Product`, `Order`, `Payment`, `Message`, `Design`, and `User` (`->tailor()`). `Order::factory()` builds numeric sizes, items and money the way the app stores them. States: `pending`, `accepted`, `depositPaid`, `inProduction`, `qualityCheck`, `ready`, `completed`, `rejected`, `multiItem`, `forCustomer($user)`, `forProduct($product, ['M' => 3])`. `tests/Support/order-helpers.php` has the shared string-form payload helpers. Prices in factories are whole sen.
- **Vitest** runs frontend unit tests (`resources/js/**/*.test.ts`) with `npm test`, configured in `vitest.config.ts` (separate from `vite.config.ts` so tests skip the Laravel and font plugins). Tests so far: `lib/sizes.test.ts`, `lib/money.test.ts`, `lib/datetime.test.ts`.
- `tests/Feature/OrderNumbersTest.php` posts string form values and checks what MongoDB really holds. Its helpers read through the query builder, because raw collection calls run outside the `RefreshDatabase` transaction and cannot see the test's data.

### Static Analysis
- **Larastan** (PHPStan for Laravel) — config in `phpstan.neon`
- **CI (P1-19).** `.github/workflows/tests.yml` and `lint.yml` run on pushes and pull requests to `development` and `main`, with read-only permissions and PHP 8.4 (what Docker uses). Neither rewrites files: they run `composer lint:check`, `npm run format:check`, `npm run lint:check`, `npm run types:check`, `composer types:check`, `composer audit`, `npm audit --audit-level=high`, `php artisan test` and `npm test`. The tests job starts `mongo:8` as a one-node replica set with `docker run` (a service container cannot take `--replSet`), installs poppler, ghostscript and librsvg so the vector tests run, and points the tests at it with `TEST_MONGODB_URI` (read by `tests/bootstrap.php`; unset, it falls back to the Docker host `mongodb`). `tests/Unit/CiWorkflowsTest.php` guards the workflow settings. The workflows have not yet run on GitHub: the first run on a pull request into `development` is the real check.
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

2. **Duplicate `STATUS_CONFIG`:** Still defined in more than one page. Shared status labels are not a single module yet.

3. **Duplicate `CalendarPicker`:** Still defined inside `OrderForm.tsx` rather than a shared component. Due dates are calendar days: `toIsoDate`/`fromIsoDate` use local parts, because `toISOString()` and `new Date('YYYY-MM-DD')` shifted the day by the UTC offset.

4. **Payments are verified by a tailor, not charged.** There is no gateway (P1-34 is open). The customer pays the shop by bank transfer, DuitNow or cash and submits the reference and an optional receipt. See "Payments" in section 14. Only the customer who owns the order can open checkout.

5. **Notifications are not live.** They are written when an order, payment, or message changes, and the next page visit shows the ones for the current role. The order thread polls for new messages. There is no websocket. WhatsApp is not integrated.

6. **Fortify settings routes mixed with custom routes:** `routes/settings.php` is required from `routes/web.php` but uses a different middleware structure.

7. **The first Pest test in a process can fail** with `startSession() on null` while MongoDB is opening the client for `RefreshDatabase`. The following tests in that process pass. This was already true of `DashboardTest`.

8. **The pattern editor is only on `/print-lab`.** The order form shows the shirt preview. A normal picture uses the GLB UVs. A print file made of separate pieces is split for that preview only: the deeper neck curve is the front, the flatter panel is the back, and a sleeve piece, recognised by its shoulder cap even on a later page, goes on the two sleeve slots. The left sleeve and the right sleeve are separate. A design that has only one sleeve placement is drawn on both. Only the `FABRIC 2` mesh receives a sleeve print; the body mesh is never a sleeve. The body panel keeps its curved armhole and side stripe instead of being stretched into a rectangle. The mockup keeps the art inside the cut line and drops the page and the bleed outside it. The shop file still prints that bleed, and the outline is the cut. The shop still receives the original file when one was uploaded. On `/print-lab`, a sheet layout is painted into two fixed frames and projected: front faces take the left frame and back faces take the right frame. Curve handles move pixels inside a frame and leave the pattern outline in place. The outline is the authored template, not the mesh silhouette. Placket, buttons, and lining stay a solid trim color. A collar mesh uses the collar panel when that panel exists. In the lab, sleeve triangles stay on the body projection and only pick up a tint from the sleeve panels. `vneck_jersey.glb` has no separate collar mesh, so its neckband takes the body print. The shop SVG from the lab is in millimetres on the nominal size M panels. It is not a graded sewing block. An uploaded vector file, when present, is the file to print.

---

## 19. FUTURE EXTENSION POINTS

### Recommended Improvements
1. **Extract shared components:**
   - `CalendarPicker` → `resources/js/components/shared/CalendarPicker.tsx`
   - `STATUS_CONFIG` → `resources/js/constants/orderStatus.ts`
   - `urgencyMeta()` → `resources/js/utils/dateUtils.ts`
2. **Add a payment gateway** when a merchant account exists. Manual verification (section 14) would stay as the fallback for cash and transfers.
3. **WhatsApp (or another outside channel) for order messages**, if in-app chat is not enough. The current thread is the working draft.
4. **Add a role management UI** (roles are still set with `tailor:create` or in the database)
5. **Send email** for order confirmations and status changes
6. **Add inventory counts** for products
7. **Push notifications live** instead of showing them on the next visit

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
- Passkey: `app/Models/Passkey.php`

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
- **Orphaned file prune (step 31).** `php artisan files:prune [--hours=24] [--dry-run]` (`App\Console\Commands\PruneFiles`, logic in `App\Support\OrphanedFiles`) deletes files under `designs/` on the private disk, and on the old public disk, that are older than the cutoff and that no order (`design_*_path`, `design_panels[].path`) or design (`preview_path`, `print_path`) points to. That covers rasterize previews nobody ordered, pictures an edit replaced, and overwritten designer saves, so edits do not delete files themselves. Other folders (receipts) are never touched. It is scheduled in `routes/console.php` at 03:00 Malaysian time, so production needs the scheduler running (step 35).
- **Landing page and branding (step 32).** `/` (`pages/welcome.tsx`) is a Tailor-Ease page: name, one-line pitch, the four steps (choose, design, deposit, track) and Log in / Register, or Dashboard when signed in. The starter-kit text and links are gone. The title fallback is `Tailor-Ease` (`app.tsx`, `app.blade.php`), `AppLogoIcon` and `public/favicon.svg` are a plain "T" mark, and the starter `favicon.ico` and `apple-touch-icon.png` were deleted with their `<link>` tags (add real ones when there is a logo). Real catalog copy and photos (P1-28) still wait on the shop's own products, prices and pictures; the seeder text is placeholder.
- **Privacy (step 33, PDPA basics).** `/privacy` (route `privacy`, `pages/privacy.tsx`) is a public notice in English and Malay with the shop's contact details from `config/tailorease.shop`; it is linked from the landing page footer and the register form. Registering needs the `consent` checkbox (`accepted`); `User` stores `privacy_consented_at` and `privacy_version` (`Privacy::VERSION`, raise it when the notice changes). Accounts made before this have no consent record. `GET /settings/data` (`profile.export`, throttled 6/min) downloads the person's account, orders, payments, messages, notifications and designs as JSON, with server file paths left out (`App\Support\Privacy::export`). Retention (`Privacy::RECORD_YEARS` = 7, `NOTIFICATION_MONTHS` = 12): `php artisan privacy:purge` deletes old notifications and anonymises (`User::anonymise()`) customers whose newest order is over 7 years old; accounts with no orders are not purged. It is scheduled monthly (1st, 03:30 Malaysian time). The notice wording is a plain draft and should be checked by the shop owner or an adviser before launch.
- **Logging and alerts (step 34).** `LOG_STACK=daily` keeps 14 daily files (`LOG_DAILY_DAYS`). Set `LOG_LEVEL=info` in production. To get errors pushed to a chat, add `slack` to `LOG_STACK` and set `LOG_SLACK_WEBHOOK_URL` (level `LOG_SLACK_LEVEL`, default `error`); Sentry or Flare is not installed (it needs an account and a package), so production exceptions are in the log file and the Slack channel only. Failed jobs are stored in Mongo (`QUEUE_FAILED_DRIVER=database-uuids`, `failed_jobs`). `php artisan ops:check` runs hourly: when jobs have failed it logs `critical` and emails `SHOP_EMAIL` (`App\Notifications\OpsAlert`, not queued; skipped while the address is still the "Set SHOP_EMAIL" placeholder). The backup check is to be added to it in step 35. Structured log lines: `order.status_changed` (order_id, number, from, to, by) from `Order::transitionTo()`, and `payment.verified` / `payment.rejected` from `PaymentController`. Local gotcha: `.env` has `TAILOR_VOLUME=//wsl.localhost/...` for starting the stack from Windows; when recreating the app container from inside WSL use `TAILOR_VOLUME=/home/user/tailorease docker compose up -d --force-recreate app`, or the container starts with an empty `/var/www/html`.
- **Production deployment (step 35, P0-7).** `docker/prod/Dockerfile` (multi-stage; target `prod`) builds FrankenPHP (Caddy with automatic HTTPS + PHP 8.4) with the `mongodb` extension, Ghostscript, poppler, rsvg, `mongodump`, composer `--no-dev` and the Vite build. `docker-compose.prod.yml` runs `web` (80/443, healthcheck on `/up`), `queue` (`queue:work --tries=3 --max-time=3600`), `scheduler` (`schedule:work`), `migrate` (one shot, `migrate --force`, web/queue/scheduler wait for it) and `mongodb` (root password + key file, internal network only, nothing published) with a `mongo-init` that starts the replica set. `docker/prod/entrypoint.sh` caches config, routes, views and events on every start. Config comes from `.env.production` (template `.env.production.example`; the real file is git-ignored). `.dockerignore` keeps `vendor`, `node_modules`, `bootstrap/cache/*.php`, `storage/*`, `.env*` and tests out of the image. CI builds the image (`docker build --target prod`). Tried end to end on one machine with `SERVER_NAME=localhost`: HTTPS, 308 from port 80, `/up` 200, a queued mail processed, no debug page. Procedure: `DEPLOY.md`. Not done: running as a non-root user, a firewall, host updates.
- **Backups (step 35, P0-8).** `php artisan backup:run` (`App\Console\Commands\RunBackup`, nightly 02:30 Malaysian time) runs `mongodump --archive --gzip` and tars `storage/app/private` and `storage/app/public`, writes both to `backups/YYYY-MM-DD/` on the disk named by `BACKUP_DISK` (default `backups` in `config/filesystems.php`: S3-compatible when `BACKUP_BUCKET` is set, otherwise `storage/app/backups` locally; package `league/flysystem-aws-s3-v3`), then `App\Support\Backups::prune()` keeps the newest 14 days plus one Sunday copy for each of 8 earlier weeks. Success is stored in the cache (`backup.last_success`); a failure logs `critical` and exits non-zero. `ops:check` complains when `BACKUP_ENABLED=true` and there has been no success for 36 hours. A dump taken this way restored with `mongorestore --archive --gzip --nsFrom/--nsTo` and gave back the same orders; the restore steps are in `DEPLOY.md`. A full restore into a fresh stack has not been rehearsed.

---

*End of SYSTEM_CONTEXT.md. Update this document whenever system architecture, data models, routing, or key business logic changes.*
