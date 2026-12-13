# WhatsApp chat bridge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tailor's message in the order thread also reaches the customer's WhatsApp, and the customer's WhatsApp reply lands back in the same thread; email covers the gaps.

**Architecture:** A self-hosted WAHA gateway container is linked to a spare number. Laravel sends through its HTTP API from a queued job and receives replies on a token-guarded webhook. All gateway calls sit in one `App\Support\WhatsApp` class that never throws, so a dead gateway only means the email goes out at once.

**Tech Stack:** Laravel 13, MongoDB, Pest, Inertia/React, Docker Compose, WAHA (`devlikeapro/waha`). No new PHP or npm package.

**Spec:** [docs/superpowers/specs/2026-12-06-whatsapp-chat-design.md](../specs/2026-12-06-whatsapp-chat-design.md)

## Global Constraints

- No commits or pushes (CLAUDE.md). Omit all commit steps.
- No new Composer or npm dependency; use `Illuminate\Support\Facades\Http`.
- Toggle is **off by default**; `users.whatsapp_notifications` absent means off.
- `WHATSAPP_ENABLED` is false by default; with it false nothing is sent and the webhook answers 403.
- Dev and demo only: do **not** touch `docker-compose.prod.yml`.
- Pages and copy: plain friendly English. No invented business facts, so no `TODO(reezal)` is needed.
- Add `@property` lines for every new model field (PHPStan level 7, no baseline, no new ignores).
- Business-rule refusals redirect with an error toast; user feedback is `Inertia::flash('toast', ...)`.
- Tests are Pest feature tests (they run in Docker: `docker compose exec -T app php artisan test <path>`).
- Outbound text format: `Tailor-Ease, order {number}: {body}`. Email fallback delay: `WHATSAPP_EMAIL_FALLBACK_MINUTES`, default 120. Attachment placeholder: `[Attachment sent on WhatsApp]`.

## Review Focus

1. Webhook call from a number matching no customer, or matching two customers: answer 204, save nothing.
2. Phone formats: stored `0123456789`, `+60123456789` and `60123456789` all match the gateway's `60123456789@c.us`.
3. Gateway down or returns an error: the tailor's message is still saved, the page returns normally, the customer is emailed straight away.
4. Same gateway message delivered twice: one `messages` row, one tailor notification.
5. Customer turns the toggle off, or the account is disabled or deleted, after the job is queued: nothing is sent to WhatsApp, and inbound from that number is ignored.

---

## File Structure

- Create `config/whatsapp.php`: env-backed settings.
- Create `database/migrations/2026_12_06_000002_whatsapp_chat.php`: unique partial index on `messages.wa_id`.
- Create `app/Support/WhatsApp.php`: `enabled()`, `eligible(User)`, `send(string, string)`.
- Create `app/Support/WhatsAppInbox.php`: matches an inbound payload to a customer and order and saves it.
- Create `app/Jobs/SendWhatsAppMessage.php`, `app/Jobs/EmailAfterNoReply.php`.
- Create `app/Http/Controllers/WhatsAppWebhookController.php`.
- Modify `app/Support/Phone.php`, `app/Support/Notifier.php` (make `mail()` public), `app/Models/Message.php`, `app/Models/User.php`, `app/Concerns/ProfileValidationRules.php`, `app/Http/Controllers/MessageController.php`, `app/Http/Controllers/OrderController.php` (add `via` to the message payload), `routes/web.php`, `bootstrap/app.php`, `docker-compose.yml`, `.env.example`.
- Modify `resources/js/pages/settings/profile.tsx`, `resources/js/pages/OrderTracking.tsx`, `resources/js/pages/privacy.tsx`, `resources/js/types/auth.ts`.
- Tests: `tests/Feature/WhatsAppSettingTest.php`, `WhatsAppOutboundTest.php`, `WhatsAppInboundTest.php`; add a row to `tests/Feature/AccessMatrixTest.php`.
- Docs: `SYSTEM_CONTEXT.md` (messages and notifications sections, email section, new "WhatsApp" section; update the "WhatsApp is not connected" line and **Last updated**).

---

### Task 1: Fields, config and the profile toggle

**Files:**
- Create: `config/whatsapp.php`, `database/migrations/2026_12_06_000002_whatsapp_chat.php`
- Modify: `app/Models/Message.php`, `app/Models/User.php`, `app/Concerns/ProfileValidationRules.php`, `resources/js/pages/settings/profile.tsx`, `resources/js/types/auth.ts`, `.env.example`
- Test: `tests/Feature/WhatsAppSettingTest.php`

**Interfaces:**
- Produces: `config('whatsapp.enabled'|'url'|'api_key'|'session'|'webhook_secret'|'email_fallback_minutes')`; `User::$whatsapp_notifications` (`bool|null`); `Message::$channel` (`'web'|'whatsapp'`, absent means web) and `Message::$wa_id` (`string|null`), both fillable.

- [ ] **Step 1: Write the failing test** in `WhatsAppSettingTest.php`: `a profile save with whatsapp_notifications=1 turns it on, 0 turns it off, and leaving it out changes nothing` (mirror the email test at `tests/Feature/EmailNotificationsTest.php:101-124`, route `profile.update`, include `name`, `email`, `phone` as that test does); and `a new user has whatsapp_notifications off` (`expect($user->fresh()->whatsapp_notifications)->not->toBeTrue()`).
- [ ] **Step 2: Run** `docker compose exec -T app php artisan test tests/Feature/WhatsAppSettingTest.php`. Expected: FAIL (field not saved).
- [ ] **Step 3: Implement** the model fields (`@property` lines, `$fillable`, `'whatsapp_notifications' => 'boolean'` cast on User; `channel`, `wa_id` on Message), the rule `'whatsapp_notifications' => ['sometimes', 'boolean']` in `ProfileValidationRules`, and `config/whatsapp.php` reading `WHATSAPP_ENABLED` (bool, false), `WHATSAPP_URL` (`http://waha:3000`), `WHATSAPP_API_KEY`, `WHATSAPP_SESSION` (`default`), `WHATSAPP_WEBHOOK_SECRET`, `WHATSAPP_EMAIL_FALLBACK_MINUTES` (120). Add the same keys to `.env.example` with a comment that this is a demo gateway.
- [ ] **Step 4: Implement the migration** `up()`/`down()` in the style of `2026_12_06_000001_chip_payments_index.php`: a unique index on `messages.wa_id` with `partialFilterExpression: {wa_id: {$type: 'string'}}` (copy the way the `payments.active_key` partial index is written in `2026_12_05_000005_payment_indexes.php`).
- [ ] **Step 5: Implement the UI**: a second checkbox block under the email one in `profile.tsx`, same hidden-0 pattern, `defaultChecked={auth.user.whatsapp_notifications === true}`, label "Message me on WhatsApp about my orders", help text "Replies from the shop arrive on WhatsApp too, and you can answer there. If you do not answer, we email you." Add `whatsapp_notifications?: boolean | null` to `resources/js/types/auth.ts`.
- [ ] **Step 6: Run** the test (expect PASS), then `docker compose exec -T app php artisan migrate` and `npm run types:check`.

---

### Task 2: The gateway client

**Files:**
- Create: `app/Support/WhatsApp.php`
- Modify: `app/Support/Phone.php`
- Test: `tests/Feature/WhatsAppOutboundTest.php` (first tests)

**Interfaces:**
- Produces: `Phone::whatsappId(?string $phone): ?string` (null unless the number matches `Phone::PATTERN`; returns `60…@c.us`); `Phone::lastDigits(?string $phone, int $n = 9): ?string`; `WhatsApp::enabled(): bool`; `WhatsApp::eligible(User $user): bool`; `WhatsApp::send(string $chatId, string $text): bool` (never throws).

- [ ] **Step 1: Write failing tests** in `WhatsAppOutboundTest.php`: a dataset test `Phone::whatsappId` turns `0123456789`, `+60123456789`, `60123456789`, `012-345 6789` (after `Phone::normalise`) into `60123456789@c.us`, and `12345`, `null` into null. `WhatsApp::send` with `Http::fake` posts JSON `{session: 'default', chatId, text}` to `{url}/api/sendText` with header `X-Api-Key` and returns true; returns false (no exception) on a 500 and on a connection exception (`Http::fake` with `Http::failedConnection()`). `eligible` is true only when enabled, `whatsapp_notifications === true`, phone valid, and not disabled or deleted (`disabled_at`, `deleted_at` null); test each failing condition.
- [ ] **Step 2: Run** the file. Expected: FAIL (classes missing).
- [ ] **Step 3: Implement** the signatures above. `send` uses `Http::withHeaders(['X-Api-Key' => key])->timeout(5)->post(...)`, catches `Throwable`, logs a warning with `Log::warning('whatsapp.send_failed', ...)` (no message text in the log) and returns `$response->successful()`.
- [ ] **Step 4: Run** the file. Expected: PASS.

---

### Task 3: Outbound with email fallback

**Files:**
- Create: `app/Jobs/SendWhatsAppMessage.php`, `app/Jobs/EmailAfterNoReply.php`
- Modify: `app/Http/Controllers/MessageController.php`, `app/Support/Notifier.php` (make `mail()` public; no other change)
- Test: `tests/Feature/WhatsAppOutboundTest.php`

**Interfaces:**
- Consumes: `WhatsApp::eligible`, `WhatsApp::send`, `Phone::whatsappId`, `Notifier::mail(string $userId, string $type, string $title, string $body, ?string $orderId): void`.
- Produces: `SendWhatsAppMessage::dispatch(string $messageId)`; `EmailAfterNoReply::dispatch(string $messageId)->delay(...)`. Both `implements ShouldQueue`.

- [ ] **Step 1: Write failing tests** (use `Queue::fake()` for dispatch checks, `Bus`/`dispatchSync` for job logic, `Notification::fake()` and `OrderUpdate` as in `EmailNotificationsTest.php`):
  - `a tailor message to an opted-in customer queues SendWhatsAppMessage and does not email yet` (customer: `whatsapp_notifications => true`, valid phone, `config(['whatsapp.enabled' => true])`; the in-app notification still exists).
  - `a tailor message to a customer who is not opted in emails as before and queues nothing`.
  - `the job posts "Tailor-Ease, order {number}: {body}" to the customer's chat id, then queues EmailAfterNoReply delayed by the configured minutes`.
  - `the job emails at once when the gateway fails` (`Http::fake` 500) and `when the customer opted out after queueing`.
  - `EmailAfterNoReply emails only if the customer has not written on that order since the message` (two cases).
  - `a customer message does not queue any WhatsApp job`.
- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement** `SendWhatsAppMessage::handle(): void`: load the `Message`, its `Order` and customer; if the customer is not `WhatsApp::eligible` or `WhatsApp::send(...)` is false → `Notifier::mail(...)` with the same title and body the controller uses today ("New message on your order"); else dispatch `EmailAfterNoReply` with `->delay(now()->addMinutes(config('whatsapp.email_fallback_minutes')))`. `EmailAfterNoReply::handle(): void` calls `Notifier::mail` unless a `sender_role = customer` message on the same order has `created_at` later than the source message. Both jobs return quietly if the message or order no longer exists.
- [ ] **Step 4: Implement** the `MessageController::store` tailor branch: when the customer is `WhatsApp::eligible`, create the in-app notification with `mail: false` and `SendWhatsAppMessage::dispatch((string) $message->id)`; otherwise unchanged (`mail: true`). Keep the customer branch unchanged. Store the created `Message` in a variable.
- [ ] **Step 5: Run** the file plus `tests/Feature/EmailNotificationsTest.php`. Expected: PASS.

---

### Task 4: Inbound webhook

**Files:**
- Create: `app/Http/Controllers/WhatsAppWebhookController.php`, `app/Support/WhatsAppInbox.php`
- Modify: `routes/web.php`, `bootstrap/app.php` (add `'whatsapp/webhook'` to the CSRF `except` list next to `'chip/callback'`), `tests/Feature/AccessMatrixTest.php`
- Test: `tests/Feature/WhatsAppInboundTest.php`

**Interfaces:**
- Consumes: `Phone::lastDigits`, `WhatsApp::eligible`, `Notifier::toTailors`.
- Produces: route `POST /whatsapp/webhook` named `whatsapp.webhook` (`throttle:120,1`, query `token`); `WhatsAppInbox::receive(array $payload): ?Message`.

- [ ] **Step 1: Write failing tests.** Payload shape (WAHA): `{event: 'message', session: 'default', payload: {id: 'false_6012…@c.us_ABC', from: '60123456789@c.us', fromMe: false, body: 'ok thanks', hasMedia: false}}`. Cases:
  - wrong, missing or empty-secret token → 403, nothing saved (also with `config(['whatsapp.webhook_secret' => ''])`).
  - valid reply from an opted-in customer with one order → 204, one `Message` (`sender_role` customer, `channel` whatsapp, `wa_id` set, `user_id` the customer), tailors get an `AppNotification` of type `message`.
  - phone stored as `0123456789`, `+60123456789` and `60123456789` all match.
  - unknown number → 204, nothing saved; two customers with the same last nine digits → nothing saved.
  - same `payload.id` twice → one message, one notification.
  - ignored: `fromMe: true`, `from` ending `@g.us`, event other than `message`, customer with `disabled_at` set, customer not opted in.
  - media with empty body → body `[Attachment sent on WhatsApp]`; body over 2000 characters is cut to 2000.
  - order choice: the order the tailor last wrote on through WhatsApp (an outbound message exists for it) wins over a newer order; with none, the customer's latest order whose status is not `completed`, `rejected`, `cancelled`; a customer with no such order → nothing saved.
- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement** the controller: compare `token` with `hash_equals` against `config('whatsapp.webhook_secret')`, 403 if the secret is empty or does not match; call `WhatsAppInbox::receive($request->all())` inside a try/catch for the duplicate-key error (code 11000) and any `Throwable` (log, still 204); always return `response()->noContent()`. Implement `WhatsAppInbox::receive` per the cases: customer lookup is `role = customer`, `phone` ends with `Phone::lastDigits($from)`, exactly one hit, and `WhatsApp::eligible`. Remember a `from` that is not `…@c.us` is ignored.
- [ ] **Step 4: Add routes**: the route in `routes/web.php` beside `chip/callback`, and the access matrix row `'whatsapp.webhook' => ['post', 'whatsapp.webhook', fn () => [], [], 'no', 'no', 'no', 'no']` (no token means 403 for everyone).
- [ ] **Step 5: Run** `WhatsAppInboundTest.php` and `AccessMatrixTest.php`. Expected: PASS.

---

### Task 5: Thread tag, privacy, Docker, docs, check

**Files:**
- Modify: `app/Http/Controllers/OrderController.php:136-141` (add `'via' => (string) ($message->channel ?? 'web')`), `resources/js/pages/OrderTracking.tsx` (Message type and the bubble), `resources/js/pages/privacy.tsx`, `docker-compose.yml`, `SYSTEM_CONTEXT.md`
- Test: add to `tests/Feature/WhatsAppInboundTest.php`: the order page's `messages` prop carries `via: 'whatsapp'` for a WhatsApp message and `web` otherwise.

- [ ] **Step 1: Write the failing `via` test**, run it (FAIL), add `via` to the controller map, run it (PASS).
- [ ] **Step 2: Bubble tag.** In `OrderTracking.tsx` add `via?: string` to the `Message` type and show a small "via WhatsApp" next to the time when `msg.via === 'whatsapp'` (same text-xs muted style).
- [ ] **Step 3: Privacy page.** Add one plain sentence to `privacy.tsx` that, if you opt in to WhatsApp messages, the text of order messages is sent through WhatsApp, and that you can turn this off on your profile.
- [ ] **Step 4: Docker.** Add a `waha` service to `docker-compose.yml`: image `devlikeapro/waha`, port `127.0.0.1:3000:3000`, a named volume for sessions, env `WHATSAPP_API_KEY`, `WHATSAPP_START_SESSION=default`, `WHATSAPP_HOOK_URL=http://app:8000/whatsapp/webhook?token=${WHATSAPP_WEBHOOK_SECRET}`, `WHATSAPP_HOOK_EVENTS=message`. Check these variable names and the `sendText` and webhook payload shapes against WAHA's current docs, and pull the image to record its size. If the engine matters, prefer the lightweight one. Do not start sending before the size is reported to the user.
- [ ] **Step 5: Check live payload.** After the QR scan, send one real reply and read the logged payload. If `from` arrives as an `@lid` id instead of `@c.us`, stop and tell the user; do not guess a mapping.
- [ ] **Step 6: Docs.** Update `SYSTEM_CONTEXT.md`: the `messages` and `users` fields, a "WhatsApp" section (flow, config keys, gateway, ban risk, how to re-scan), the "Email notifications" and "Messages" sections (replace "WhatsApp is not connected"), the routes list, and **Last updated**.
- [ ] **Step 7: Full gates.** Run `docker compose exec -T app php artisan test`, `composer lint:check`, `composer types:check`, `npm run lint:check`, `npm run format:check`, `npm run types:check`. Expected: all pass; fix with the non-`:check` variants where lint or format only complain.
- [ ] **Step 8: Browser check** (user scans the QR with the spare number first): Playwright as customer and tailor at 390px and 1280px, light and dark, on the profile toggle and the order thread; screenshots to `docs/redesign/whatsapp/chat/`; read the browser console and `storage/logs` for errors. Then send one real message both ways.
- [ ] **Step 9: Report** what changed, what was deleted (nothing expected), new TODO(reezal) items (none), and stop for the user's OK. No commit.
