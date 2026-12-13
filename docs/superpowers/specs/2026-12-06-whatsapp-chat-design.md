# WhatsApp chat bridge: design (short)

Status: **draft, waiting for approval.** Nothing is built.

## Intent
The order-page chat already exists (`messages`, polled every 4 s). Customers will not open the site to read it; they live in WhatsApp. So a tailor keeps typing in the Tailor-Ease thread, the text also lands in the customer's WhatsApp, and the customer's WhatsApp reply comes back into the same thread. Email is the backup when WhatsApp is not available or goes unanswered.

Why now: it is a university project demo with 1 or 2 test numbers. No real customers.

## Goals
- Tailor message in the thread is also sent to the customer's WhatsApp.
- Customer reply in WhatsApp is saved as a normal customer message on the right order and notifies the tailors as today.
- Email still reaches the customer when WhatsApp is off, not opted in, fails, or gets no answer.
- Works in local Docker with no public URL.

## Non-goals / anti-goals
- No Meta Cloud API, templates or 24-hour window handling. (Chosen: unofficial gateway. See Approaches.)
- No WhatsApp to tailors, no media or voice notes, no groups, no read ticks.
- Not for the real shop in production. Not added to `docker-compose.prod.yml`.
- Anti-goal: a gateway that is down or banned must never block or slow sending a message in the site.

## Constraints
- Stack rules in CLAUDE.md. New Docker service, new `messages` fields and a new user field need approval (this document is that ask).
- No new PHP or npm dependency: Laravel's `Http` client only.
- The unofficial route breaks WhatsApp's terms. The spare number (never used on WhatsApp) is the only thing at risk.

## Approaches considered
- **A. Self-hosted gateway container (chosen).** Scan a QR with the spare number. No templates, no windows, works inside Docker. Cost: terms-of-service/ban risk, one more container, can break when WhatsApp changes.
- B. Meta Cloud API test number. Official, but tailor can only start with a template and free text closes 24 h after the customer's last message; webhook needs a tunnel.
- C. Cloud API with own number. Same rules, plus business setup and fees.
- Keep sending behind one small class so moving to B or C later is a new driver, not a rewrite.

## Design
**Gateway.** A `waha` service (WAHA, `devlikeapro/waha`) in `docker-compose.yml`, dashboard on `127.0.0.1:3000` for the QR scan, session saved in a volume. Engine choice (NOWEB vs Chromium) and image size: to be checked when pulling and reported before it is added.

**Config** (`config/whatsapp.php`, `.env.example`): `WHATSAPP_ENABLED` (false by default), `WHATSAPP_URL`, `WHATSAPP_API_KEY`, `WHATSAPP_SESSION`, `WHATSAPP_WEBHOOK_SECRET`, `WHATSAPP_EMAIL_FALLBACK_MINUTES` (120).

**Outbound.** `MessageController::store`, tailor branch: save the message, then queue `SendWhatsAppMessage` (customer only). The text is sent as `Tailor-Ease, order {number}: {body}`.
- Customer must be opted in and have a phone; the number is turned into `60…@c.us` (`Phone` gets a `whatsappId()` helper).
- Sent: queue `EmailFallback` delayed by the config minutes; it emails only if the customer has not written on that order since.
- Not eligible, gateway error or job failure: email immediately, as it does today (same 15-minute throttle).

**Inbound.** `POST /whatsapp/webhook`, unauthenticated, CSRF-exempt and throttled like `chip/callback`, accepted only with the shared secret header (constant-time compare). It ignores `fromMe`, groups and anything that is not text (non-text is saved as "[Attachment sent on WhatsApp]"). It finds the customer by phone (compare normalised last 9 digits against `users.phone`; no match or several matches: ignore). The order is the customer's order that the tailor last wrote on via WhatsApp; else their latest non-finished order; else ignored. Then it saves a `customer` message with `channel: whatsapp` and calls the existing `Notifier::toTailors`. Duplicate gateway deliveries are dropped on `wa_id`.

**Schema (needs approval).**
- `messages`: `channel` (`web` default, `whatsapp`), `wa_id` (nullable, unique partial index).
- `users`: `whatsapp_notifications` (bool; absent means off).
- Add `@property` lines to both models.

**UI.** Profile page: a "Message me on WhatsApp about my orders" toggle next to the email one, off by default (consent, matching the privacy notice we just added). Thread bubbles from WhatsApp get a small "via WhatsApp" tag. Nothing else changes for tailors.

**Privacy.** Update the privacy notice: messages passed to WhatsApp. Messages are already in the data download and purge; the new fields come with them.

## Tests
Pest: sending (faked `Http`), opt-in and no-phone paths, fallback email, webhook secret, parsing, duplicate, unknown sender, wrong order picking, access matrix entry for the new route. Gateway itself is not tested. Manual check with the real number in Docker.

## Left to the builder
Exact WAHA payload shapes (read its docs when building), job names, phone matching helper details, copy of the toggle label and privacy sentence (plain English, no business facts invented).

## Risks
Number ban, QR session expiring (re-scan), gateway changing its API. All fall back to email.
