# Order change requests (amendments): design and plan

Date: 28 Dec 2026. Status: **built 28 Dec 2026**.

## Goal

A customer can ask to change size quantities after sending an order. The tailor approves,
rejects, or approves with new terms. The order never changes until the request is settled.

## Who can ask, and when

| Order status | Customer can |
|---|---|
| `pending`, `rejected` | Edit the order directly (unchanged) |
| `accepted`, `deposit_paid` | Send a change request |
| `in_production` | Send a change request within 48 hours of production starting |
| `quality_check` and later | Nothing. Message the shop or place a new order |

- The 48 hours count from the `status_history` entry for `in_production`.
- The window also ends if the order moves to `quality_check` first.
- The limit applies to sending. The tailor can answer later.

## What can change

- Any size quantity, up or down, on the products already in the order.
- Each product keeps at least one piece. 1000 per size at most.
- Only sizes priced on the order. No new products, no design changes.

## Flow

```
customer sends ── pending ──┬─ tailor approves ─────────────── approved (applied)
                            ├─ tailor rejects (reason) ─────── rejected
                            ├─ customer withdraws ──────────── withdrawn
                            └─ tailor approves with new terms ─ awaiting_customer
                                     ├─ customer accepts ───── approved (applied)
                                     ├─ customer declines ──── declined
                                     └─ tailor takes it back ─ withdrawn
order cancelled while open ──────────────────────────────────── closed
```

- New terms means a new due date, a new delivery fee (delivery orders), or both.
- One open request per order. After it is settled, another may be sent if the window allows.
- While a request is open, **Start production** and **Send to check** are blocked. Sewing
  itself is not paused by the app; the tailor decides that on the floor.

## Money

- Prices come from the order's own `items.*.size_prices` (fallback `base_price_sen`), never
  from today's catalog.
- The delivery fee stays unless the tailor changes it as a new term.
- **No deposit payment yet:** the deposit is recalculated with each item's stored
  `deposit_rate`.
- **Deposit pending or verified:** the deposit is not recalculated.
- Extra money is paid with the balance. No new payment kind.

### The floor: never below what has been paid

- The new total, delivery fee included, cannot be less than the money already paid. With
  RM 250.00 paid, RM 250.00 is allowed and RM 249.00 is not.
- "Paid" means verified payments plus any payment still waiting for verification.
- Equal to the amount paid is allowed. The balance is then zero.
- Before any payment there is no floor.
- It is checked when the request is sent, and again when it is applied, because a deposit
  may be paid while the request is open.
- A request therefore never creates a refund. Cancellation and refunds are unchanged.

## Screens

**Customer, order page**
- "Request a change" button, with "Open until 30 Dec 2026, 4:25 PM" during production.
- A form with current and new quantity per size, a required reason, and a live summary:
  new total, difference and what is left to pay. Below the floor, Send is disabled and the
  form says "The new total cannot be less than the RM 250.00 you have paid."
- An open request shows as one card: what was asked, its state, and Withdraw, or
  Accept and Decline when the tailor proposed new terms.

**Tailor**
- "Change requested" on the production board card and in the sidebar count.
- On the order page: old and new quantities side by side, the money difference, the reason,
  the current due date, then **Approve**, **Approve with new terms**, **Reject**.
- The blocked production button says why.

**Both**
- Settled requests are listed in the order history with old and new quantities, totals,
  due date and who decided.
- The invoice keeps its number and shows "Amended {date}".
- Each step sends an in-app notification and an email to the other side.

## Data (needs approval)

New collection `order_amendments`:
`order_id`, `requested_by`, `reason`, `status`, `before` and `after` (items, total, deposit,
due date, delivery fee), `decided_by`, `decided_at`, `decision_note`, timestamps.

New on `orders`: `open_amendment_id`, `amended_at`.

## Rules for safety

- Opening a request is one conditional update on `open_amendment_id = null`, so two tabs
  cannot open two.
- `Order::transitionTo()` requires `open_amendment_id = null` for the moves to
  `in_production` and `quality_check`.
- Applying a request claims it, then writes the order in one update that only matches if
  nothing moved. Otherwise the request is put back and the person sees an error message.
  (Built without a multi-document transaction.)
- The server computes every amount. The client sends only sizes and quantities.

## Build slices

Each ends with `php artisan test`, `npm run types:check`, a browser check for both roles at
390px and 1280px in light and dark, and a `SYSTEM_CONTEXT.md` update.

1. **Rules and data.** Collection, model, window rule, floor rule, re-pricing from stored
   prices, tests.
2. **Request and decide.** Routes, policies, controller, notifications, blocked
   transitions, `AccessMatrixTest` rows, race tests.
3. **Screens.** Customer form and card, tailor review, board badge, history, invoice line.
4. **Wording.** FAQ and refund pages.

## Assumptions to check

- No fee for a reduction that stays at or above the amount paid.
- The 48 hours are clock hours, not working days.
- A new due date may be any day from today up to 180 days ahead.
- The customer cannot propose a due date; they can mention it in the reason.

## TODO(reezal)

- Whether a reduction after cutting should carry a charge.
- Final FAQ and refund wording for changes and reductions.

## Existing mismatch

The FAQ (`resources/js/content/shop.ts`) says customers can edit until they pay the deposit.
The app blocks editing once the order is `accepted`. Slice 4 fixes the wording.
