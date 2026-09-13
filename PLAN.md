# PLAN: Admin status control, Delhivery pickup scheduling, order timeline

Scope: three related features on top of the existing order system.

1. Admin can manually update an order's status (payment issues, refunds, holds, etc).
2. On confirmed orders, admin clicks "Schedule pickup" → calls Delhivery's API, optionally with a chosen pickup date.
3. Admin and customer can both see the real status-change timeline via the order API (not just the current status).
4. (Added per follow-up) Design the return + refund flow end-to-end, not just forward shipping.

Confirmed with the user before writing this:

- Delivery partner: **Delhivery**.
- Admin status changes: **free-form override** — any status, any time, with an optional note.
- New status values are OK (requires a DB enum migration) rather than overloading existing ones.
- A successful "Schedule pickup" call **auto-advances** the order to `shipped`.
- This is a B2C app with manual testing — no webhook signature verification or automated test suite is being requested for the new Delhivery endpoints; existing Cashfree webhook signature verification is untouched.

---

## 1. Current state (for reference)

- `orders.status` enum (`db/schema.ts:39`): `placed | confirmed | shipped | delivered | cancelled | refunded`.
- `orderStatusHistory` table already exists (`db/schema.ts:103`) — one row per `(orderId, status)` change, **unique-indexed on `(orderId, status)`**, so a status can only ever be recorded once per order.
- `GET /api/orders/[id]` ([route.ts](app/api/orders/[id]/route.ts)) already returns `{ ...order, timeline: [{status, changedAt}] }` via [`getOrderWithTimeline`](lib/orders/db.ts) — but `note` isn't selected, and neither the admin table nor the customer [`OrderStatusTimeline`](components/storefront/order-status-timeline.tsx) actually renders the history rows (the customer view just derives a 4-step bar from `order.status`).
- The only existing admin action is "Ship" ([ship/route.ts](app/api/orders/[id]/ship/route.ts)): requires a manual `trackingUrl`, guarded to `confirmed → shipped` only.
- No delivery/courier integration exists anywhere in the repo (confirmed via grep + `PRD.md`/`REQUIREMENTS.md`, which explicitly deferred it).

---

## 2. Order status model

### 2.1 New enum values

| Value              | Meaning                                                                                         | Terminal?                          |
| ------------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------- |
| `payment_failed`   | Payment attempt failed / never completed for a `placed` order                                   | Yes (customer typically re-orders) |
| `on_hold`          | Generic manual pause — payment dispute, stock issue, fraud check, etc. Admin note explains why. | No                                 |
| `return_requested` | Customer/admin initiated a return on a `delivered` order                                        | No                                 |
| `return_picked_up` | Reverse pickup completed (or scheduled) by Delhivery, item in transit back                      | No                                 |
| `returned`         | Item received back and inspected                                                                | No                                 |

`refunded` and `cancelled` already exist and are reused as-is (a return ends in `refunded`; an order can be `cancelled` before shipment with or without a refund, depending on whether payment was captured).

Full enum after migration:

```
placed, confirmed, shipped, delivered, cancelled, refunded,
payment_failed, on_hold, return_requested, return_picked_up, returned
```

### 2.2 Flow (illustrative, not enforced — admin has free-form override)

```
placed ──> confirmed ──> shipped ──> delivered ──> return_requested ──> return_picked_up ──> returned ──> refunded
  │            │                                         (customer/admin starts a return)
  │            └──> cancelled ──> refunded (if payment was captured)
  └──> payment_failed (terminal)

any status ──> on_hold ──> (any status again, via admin override)
```

Because admin can freely set any status, this diagram is guidance for the UI (which buttons to surface contextually) — it is **not** enforced by the API as a hard state machine, per the "free-form override" decision.

### 2.3 Breaking change: drop the one-row-per-status unique constraint

`order_status_history_order_id_status_uidx` (`db/schema.ts:117`) currently prevents a status from being recorded twice for the same order. That has to be relaxed because:

- `on_hold` can legitimately happen more than once on the same order.
- A refund can be **initiated** (a history row with a note) before Cashfree's webhook confirms it, and the return flow may re-enter `refunded`-adjacent states.
- Free-form override means an admin could (deliberately or by mistake) set the same status twice, and that should be recorded, not rejected.

**Change**: drop the unique index, replace with a plain (non-unique) index on `orderId` for query performance. The existing `/ship` route and the Cashfree webhook currently lean on this constraint for idempotency (retried webhook deliveries silently no-op via the unique-violation... actually they don't currently catch that error, so check this carefully — see §7). Replace that implicit idempotency with an explicit check: **skip the history insert (but still update `orders.status`) if `order.status` already equals the target status**, in every write path (webhook, `/ship`, new `/status`, `/pickup`, `/return-pickup`).

---

## 3. Database changes

`db/schema.ts`:

- Extend `orderStatusEnum` with the 5 new values (§2.1).
- `orders` table: add columns needed for Delhivery + refunds:
  - `courierPartner: text("courier_partner")` (nullable; `"delhivery"` once a shipment is created)
  - `waybillNumber: text("waybill_number")` (Delhivery AWB for the forward shipment)
  - `returnWaybillNumber: text("return_waybill_number")` (AWB for the reverse pickup)
  - `pickupScheduledDate: text("pickup_scheduled_date")` (the date the admin picked; Delhivery pickup dates are date-only)
  - Keep `trackingUrl` as-is — populated either manually (existing `/ship` flow) or derived from `waybillNumber` when scheduled via Delhivery.
- `orderStatusHistory`: drop the unique index (§2.3), add a plain index on `orderId`.

**Migration gotcha**: Postgres requires `ALTER TYPE ... ADD VALUE` to run outside a transaction block (pre-PG12 it couldn't run in a transaction at all; even on modern PG it can't be combined with other DDL in the same transaction safely for immediate use). `drizzle-kit generate` will emit the `ALTER TYPE` statements — verify the generated SQL file doesn't wrap them together with the new-columns/index changes in a single implicit transaction that also _uses_ the new enum values, or split into two migrations: (a) add enum values only, (b) everything else (columns, index changes, data backfill).

---

## 4. Feature 1 — Admin free-form status update

### New API: `POST /api/orders/[id]/status`

File: `app/api/orders/[id]/status/route.ts`

- Auth: same pattern as `ship/route.ts` — `session.user.role === "admin"`, falling back to the `x-admin-secret` header for the Sanity Studio tool.
- Body: `{ status: OrderStatus, note?: string }`, validated by a new `updateOrderStatusSchema` in `lib/validations/order.ts`.
- Logic:
  1. Load the order; 404 if missing.
  2. If `status === order.status`: still allowed (per free-form decision), but see idempotency note in §2.3 — insert the history row anyway since this is an explicit admin action, not a retried webhook (this is the one deliberate exception to "skip if same status").
  3. **If the target status is `cancelled` and `order.waybillNumber` is set with no `trackingUrl`-confirmed pickup yet** (i.e. a shipment was created/pickup scheduled but the order never actually shipped), call `deliveryProvider.cancelShipment(order.waybillNumber)` best-effort before updating status — log/note a failure rather than blocking the cancellation (the admin should still be able to mark it cancelled even if the courier-side cancel call fails; that's a manual follow-up, not a blocker). This is the one place the free-form status endpoint reaches into the delivery integration.
  4. Update `orders.status` + `updatedAt`.
  5. Insert `orderStatusHistory` row with the note (e.g. "Marked on_hold — customer disputing charge", "Refund initiated manually, ₹450", or "Cancelled — Delhivery shipment AWB123 cancelled").
  6. Return the updated order.
- No status-transition guard — any current status to any target status is accepted (matches the "free-form override" decision). Zod validates the enum value itself, nothing more.

### Admin UI

- New `components/admin/order-status-dialog.tsx`: a `<Select>` of all enum values (labelled via a shared `STATUS_LABELS` map, extended in `status-badge.tsx`) + an optional note `<Textarea>`.
- `components/admin/orders-table.tsx`: add a persistent "Update status" button/menu-item per row (in addition to the contextual "Schedule pickup" button from Feature 2) that opens this dialog. Unlike `ShipOrderDialog` (only shown when `status === "confirmed"`), this is available on every row, at every status — that's the actual "admin should be able to update the status... in case payment was done but issue happened" ask.
- New `lib/orders/queries.ts` hook: `useUpdateOrderStatus()`, same shape as `useShipOrder`.

---

## 5. Feature 2 — Delhivery pickup scheduling

### 5.1 Adapter layer (so the concrete Delhivery payload can be finalized against real credentials without touching call sites)

New `lib/delivery/`:

- `types.ts` — `DeliveryProvider` interface:
  ```ts
  interface DeliveryProvider {
    createShipment(order: Order, address: Address): Promise<{ waybillNumber: string; trackingUrl: string }>
    schedulePickup(input: { waybillNumber: string; pickupDate: string; packageCount: number }): Promise<{ confirmed: boolean }>
    scheduleReturnPickup(order: Order, address: Address, pickupDate: string): Promise<{ returnWaybillNumber: string }>
    cancelShipment(waybillNumber: string): Promise<{ cancelled: boolean }>
  }
  ```
- `delhivery.ts` — concrete implementation. Delhivery's real API shape (to confirm against the account's actual API docs/version once credentials are available):
  - `POST /api/cmu/create.json` — create a shipment/waybill for the order (forward), returns the AWB. Requires a pre-registered `pickup_location` (a warehouse name configured in the Delhivery client dashboard — **not** the customer's address).
  - `POST /fm/request/new/` — "Generate Pickup Request": schedules pickup for a `pickup_location` on a given date (`pickup_date`, `expected_package_count`). Note: Delhivery pickup requests are per **warehouse per day**, not literally per order — calling this once per "Schedule pickup" click for the same warehouse/date is fine (idempotent in practice), but this is worth confirming against the live account.
  - Reverse pickup (returns) uses the same create-shipment endpoint with a `return`/reverse flag and the customer's address as the pickup point instead of the warehouse.
  - `POST /api/p/edit` (or the account's equivalent "cancel shipment" endpoint) — cancels a waybill that hasn't been picked up yet. Needed for the cancellation flow in §7a.
  - Auth: bearer token (`DELHIVERY_API_TOKEN`), base URL differs for staging vs production (`DELHIVERY_BASE_URL`).
- `index.ts` — exports a singleton configured from env vars; this is the only thing route handlers import (`import { deliveryProvider } from "@/lib/delivery"`), keeping Delhivery specifics out of route handlers.

### 5.2 New API routes

**`POST /api/orders/[id]/pickup`** (`app/api/orders/[id]/pickup/route.ts`)

- Admin-only (same auth pattern).
- Body: `{ pickupDate?: string }` (`pickupDate` optional — "if possible allow to select pickup date"; default to next business day if omitted).
- Guard: order must be `confirmed` (this one _is_ guarded — scheduling a pickup on an unconfirmed or already-shipped order doesn't make sense, unlike the free-form status endpoint).
- Logic: `createShipment()` if no `waybillNumber` yet → `schedulePickup()` → on success, update `orders` (`status: "shipped"`, `waybillNumber`, `trackingUrl`, `courierPartner: "delhivery"`, `pickupScheduledDate`) and insert an `orderStatusHistory` row noting the AWB + pickup date. Per the confirmed decision, success **auto-advances status to `shipped`**.
- On Delhivery API failure: return `502`/`apiError` with the provider's message, don't touch the order — admin can retry, or fall back to the existing manual `/ship` route.

**`POST /api/orders/[id]/return-pickup`** (`app/api/orders/[id]/return-pickup/route.ts`)

- Same shape, guarded to `return_requested`.
- On success: `status: "return_picked_up"`, store `returnWaybillNumber`, history row noting it.

### 5.3 Admin UI

- `components/admin/schedule-pickup-dialog.tsx`: date picker (reuse whatever `<Calendar>`/`<Popover>` primitives already exist under `components/ui/`) defaulting to tomorrow, submit button.
- `components/admin/orders-table.tsx`: contextual button — "Schedule pickup" when `status === "confirmed"` (replacing/alongside the current "Ship" button — see decision needed in §9), "Schedule return pickup" when `status === "return_requested"`.
- `lib/orders/queries.ts`: `useSchedulePickup()`, `useScheduleReturnPickup()`.

### 5.4 New env vars (`.env.example`)

```
DELHIVERY_API_TOKEN=
DELHIVERY_BASE_URL=https://staging-express.delhivery.com   # or the production host
DELHIVERY_PICKUP_LOCATION=                                  # warehouse name registered with Delhivery
```

---

## 6. Feature 3 — Order timeline (admin + customer)

### 6.1 Backend

- `lib/orders/db.ts` — `getOrderWithTimeline`: add `note` to the selected columns (currently only `status`/`changedAt` are selected, even though the column exists and is already populated).

### 6.2 Frontend

- `components/storefront/status-badge.tsx`: extend `STATUS_STYLES`/`STATUS_LABELS` with the 5 new enum values.
- `components/storefront/order-status-timeline.tsx`: rewrite to consume the real `timeline` array instead of deriving everything from `order.status`:
  - Keep the existing 4-step happy-path bar for the common case (`placed → confirmed → shipped → delivered`), driven by matching `timeline` entries to steps (so each step can show its real timestamp, not just a filled/unfilled state).
  - Render any additional events (`on_hold`, `return_requested`, `return_picked_up`, `returned`, `refunded`, `payment_failed`) as a simple chronological list below the bar — status label + timestamp + note, since these don't fit a linear progress bar.
- This same component/page (`app/(storefront)/orders/[id]/page.tsx`) is reused for **both** audiences, so there's no need for a separate admin order-detail page. **Update, post-implementation**: the page was originally a no-session "shareable link" — audited and fixed to require a session, gated to the order's owner or an admin (`lib/orders/access.ts`), since the no-session version let anyone with an order ID view another customer's order. Add a "View full timeline" link from each row in `components/admin/orders-table.tsx` pointing at `/orders/{orderSeq}` for the admin to open the same page.
- Open question (flagged in §9): are `note` values safe to show customers as-is? They're currently short operational strings ("Tracking: <url>"); new ones (e.g. refund notes) should stay non-sensitive by convention rather than adding an `isInternal` flag/column — simpler, matches this codebase's minimalism, but worth a quick gut-check from you.

---

## 7. Return & refund flow, end to end

Walking through the actual scenario you asked about, tying Features 1–3 together:

1. Order is `delivered`. Customer contacts the store (outside the app, e.g. WhatsApp/email — no self-serve return request UI is in scope here) wanting to return an item.
2. Admin opens the order, uses the new **status dialog** (Feature 1) to set `return_requested` with a note (e.g. "Return requested — wrong size").
3. Admin clicks **"Schedule return pickup"** (Feature 2) → picks a date → Delhivery reverse-pickup API is called → order moves to `return_picked_up`, `returnWaybillNumber` stored.
4. Once the item is physically back (checked outside the app, or via a future Delhivery tracking-webhook), admin sets status to `returned` via the status dialog.
5. Admin refunds the payment. **New**: `POST /api/orders/[id]/refund` (`app/api/orders/[id]/refund/route.ts`), admin-only, body `{ amount?: number }` (paise; defaults to `order.total - (order.refundedAmount ?? 0)` for a full refund, accepts a smaller value for a partial refund).
   - Calls Cashfree's **Create Refund** API (server-side, using the existing `CASHFREE_CLIENT_ID`/`CASHFREE_CLIENT_SECRET`), keyed off **`order.cashfreeOrderId`** (identifies which Cashfree order to refund) — reject with a clear error if `cashfreeOrderId`/`cashfreePaymentId` is missing (shouldn't happen for a paid order, but guards against refunding an order that never actually completed payment).
   - **Does not** flip `orders.status` itself — it inserts an `orderStatusHistory` row with the _current_ status and a note like `"Refund of ₹450 initiated via Cashfree (refund id …)"` (allowed now that the unique-per-status constraint is dropped, §2.3), so the timeline shows the refund was requested even before Cashfree confirms it.
   - The **existing** `REFUND_STATUS_WEBHOOK` handler (`app/api/webhooks/cashfree/route.ts`) remains the single source of truth for actually setting `status: "refunded"` once Cashfree confirms — this endpoint only _initiates_ the refund, avoiding two code paths racing to update the same row.
6. Customer sees the full history — `return_requested → return_picked_up → returned → (refund initiated note) → refunded` — on their existing order-status page (Feature 3), no extra work needed there since it already renders the real timeline.

This also covers the plainer "payment succeeded then had an issue" case from Feature 1 without needing a return at all: admin sets `on_hold` (or `payment_failed`, if payment never actually completed) with a note, then either resolves it back to `confirmed`/`placed`, or refunds via the same `/refund` endpoint from step 5.

### 7a. The other real case: cancel _before_ shipment, then refund

This is arguably the more common "payment was done but issue happened" scenario you originally described — no return/shipping involved at all:

1. Order is `placed` or `confirmed` (paid, not yet shipped). Admin needs to cancel it — customer changed their mind, item turned out to be out of stock, fraud check failed, etc.
2. Admin uses the **status dialog** (Feature 1) to set `cancelled`, with a note.
   - If a Delhivery shipment/pickup was already scheduled for this order (`waybillNumber` set, order never actually `shipped`), the `/status` route best-effort cancels it with Delhivery first (§4, step 3) — this is the shipping-side integration point for cancellation.
3. Since payment was already captured (`cashfreePaymentId` is set), admin calls **the same `/refund` endpoint from §7 step 5** — full amount by default. This is the payment-side integration point.
4. Cashfree's webhook confirms the refund; `refunded` is recorded, same as the return case.
5. If payment was **never actually captured** (e.g. checkout was abandoned, `cashfreePaymentId` is null) — admin just sets `cancelled` directly; the `/refund` endpoint isn't called at all (and would reject if it were, per §7 step 5's guard) since there's nothing to refund.

So both integrations (Delhivery cancel-shipment, Cashfree create-refund) are shared across the two real flows — post-delivery return and pre-shipment cancellation — rather than being return-specific.

---

## 8. File-by-file summary

**New files**

- `app/api/orders/[id]/status/route.ts`
- `app/api/orders/[id]/pickup/route.ts`
- `app/api/orders/[id]/return-pickup/route.ts`
- `app/api/orders/[id]/refund/route.ts`
- `lib/delivery/types.ts`, `lib/delivery/delhivery.ts`, `lib/delivery/index.ts`
- `components/admin/order-status-dialog.tsx`
- `components/admin/schedule-pickup-dialog.tsx` (and reused for return-pickup, or a second small dialog)
- `components/admin/refund-dialog.tsx`
- A new Drizzle migration (or two, per the enum-value gotcha in §3)

**Modified files**

- `db/schema.ts` — enum values, new `orders` columns, drop unique index on `orderStatusHistory`
- `lib/validations/order.ts` — `updateOrderStatusSchema`, `schedulePickupSchema`, `refundOrderSchema`
- `lib/orders/db.ts` — select `note` in `getOrderWithTimeline`
- `app/api/orders/[id]/status/route.ts` — best-effort Delhivery `cancelShipment` call when cancelling a shipment-in-progress (§4, §7a)
- `lib/orders/queries.ts` — `useUpdateOrderStatus`, `useSchedulePickup`, `useScheduleReturnPickup`, `useRefundOrder`
- `components/admin/orders-table.tsx` — status-update action (always available), contextual pickup/return-pickup buttons, timeline link
- `components/storefront/status-badge.tsx` — new status labels/styles
- `components/storefront/order-status-timeline.tsx` — render real history + notes, not just current-status-derived steps
- `app/api/webhooks/cashfree/route.ts` — add the explicit "skip insert if already at this status" idempotency check now that the unique-index safety net is gone
- `app/api/orders/[id]/ship/route.ts` — keep as the manual/non-Delhivery fallback path; same idempotency check
- `.env.example` — Delhivery + (if you want it) Cashfree refund vars (client ID/secret already exist)

---

## 9. Things to confirm before/while building (not blocking the plan, but will affect exact code)

- **Delhivery API specifics** — exact endpoint paths, auth header format, and request/response shape need to be checked against your actual Delhivery account/API docs (Delhivery has a couple of API generations — B2C Client API vs LTL/Freight — and pickup requests are conventionally per-warehouse-per-day rather than strictly per-order). The adapter interface in §5.1 means this can be finalized without touching the route handlers or admin UI.
- **Keep or replace the existing manual "Ship" button?** Plan assumes it stays as a fallback alongside the new Delhivery "Schedule pickup" button. Say if you'd rather Delhivery fully replace it.
- **Should customers see admin notes verbatim** on their timeline, or do we need an "internal note" vs "customer-visible note" distinction? Plan assumes verbatim for simplicity (§6.2).
- **Refund amount UI** — plan assumes a simple optional-amount field (defaults to full remaining balance). Say if partial refunds aren't actually needed yet and this can be simplified to full-refund-only.
- Email notifications on `shipped`/`refunded`/`return_*` are **not** in this plan (no templates exist for these today, only OTP + order-confirmation) — flagging as a natural follow-up, not building it unless you want it now.
- No automated tests are planned for the new endpoints, per your "B2C, I'll test manually" note — manual verification against the admin UI once Delhivery credentials are in place.

## 10. Out of scope

- Self-serve customer-initiated returns (a "Request return" button on the customer order page) — this plan has admin initiating `return_requested` on the customer's behalf.
- Delhivery tracking-status webhooks (auto-updating `shipped → delivered` from Delhivery's side) — out of scope for this pass; `delivered` stays a manual admin action via the status dialog, same as today.
- Partial-item returns (returning some line items but not others) — plan treats a return as whole-order.
