# Bookstore platform plan: `bookstore-api` (NestJS) and `bookstore-web` (Next.js)

Versions, package behaviour and the project's own conventions (`AGENTS.md`) were last checked against npm, the official docs and the shipped package code on 2026-12-03.

This guide says what is built. How each step gets built (the session rules, the conventions for each area, the loop of commands and the reviewer) is the Claude kit in `claude-kit/`, beside the two repos: section 8 maps this guide onto it. On 2026-12-19, section 4 was brought in line with the storefront as built, and section 8 was added.

## 1. Key stack decisions

| Area | Choice | Why |
|---|---|---|
| API framework | NestJS 12 (12.6 current), CommonJS project as scaffolded, Node.js 24 LTS | Current major version. Nest's packages are ESM-only, but a CommonJS app loads them through `require(esm)`, so the project doesn't have to convert. |
| Database access | PostgreSQL through Drizzle ORM and the first-party `@nestjs/drizzle`, with `drizzle-orm` pinned to the stable 0.45 line | First-party integration, which `AGENTS.md` asks for before other libraries. The flows in section 3 are written in SQL (conditional updates with arithmetic in the `WHERE`, `UPDATE … FROM` over a CTE), which Drizzle expresses and type-checks directly. Has read replicas (`withReplicas()`) and partial indexes. See the ORM note below. |
| Validation and contract | class-validator DTOs + the `@nestjs/swagger` plugin, producing OpenAPI 3.0 | The OpenAPI spec is the contract the web app's client is generated from. 3.0 is what `@nestjs/swagger` emits by default. |
| Reliability building blocks | First-party `@nestjs/outbox`, `@nestjs/idempotency`, `@nestjs/webhooks`, `@nestjs/locks`, `@nestjs/resilience` | The outbox relay, idempotency keys, webhook signatures, jobs that run on one instance only, and timeouts and circuit breakers for provider calls. All are pre-1.0, so pin exact versions (see section 3). |
| Queues | BullMQ on Redis (`@nestjs/bullmq`) | Heavy background jobs: imports, reindexing, reports, bulk email. Domain events go through the outbox instead. |
| Search | Meilisearch, behind a `SearchPort` interface | Handles typos and filters on author, format, language and price well. You can swap in OpenSearch later. |
| Payments | `PaymentProvider` adapters (Stripe, Opn, 2C2P/PromptPay, etc.) | Hosted card fields keep you in the smallest PCI scope (SAQ A) |
| Auth | First-party `@nestjs/authentication` (customers, staff SSO) and `@nestjs/authorization` (permissions) | Covers the token design under Security in section 3, with no third-party dependencies. |
| Web | Next.js 16.5 App Router, React 19, Cache Components | Catalog pages are prerendered and cached, and the API's webhook expires what an edit changed. As built, prices and stock are cached too, for at most five minutes. Streaming them in live is open decision 9. |
| Storefront UI | Tailwind CSS 4 and the site's own components; Three.js, GSAP and Lenis for the 3D shelf and its motion | As built. The storefront is a designed experience, so it has no component library. |
| Admin UI | Tailwind + shadcn/ui, TanStack Query and Table, react-hook-form + zod | The data tables suit the admin screens |
| API client | `openapi-typescript` + `openapi-fetch`, generated in CI | Typed end to end even though the repos are separate. Until the spec is published, the storefront reads through its own server client (`lib/api/http.ts`) with types written by hand (`lib/api/contracts.ts`). The generated types replace that file. |
| i18n | Vietnamese only as built. next-intl when a second language is added | The interface's words are already in one file (`lib/copy.ts`), and the shop's words come from the API. |
| Observability | NestJS Observe (already wired into `src/app.module.ts` and `src/main.ts`), JSON logs from Nest's `ConsoleLogger` | Requests, jobs, errors, logs, and traces per class and method, with no manual spans. Logs stay plain JSON on stdout, so another backend can be added later. |
| Working method | The Claude kit in `claude-kit/`: a `CLAUDE.md` and area rules for each repo, one loop for every step (diagnose, failing test or baseline, implement, verify), and a fresh-eyes reviewer | The conventions in this guide load by themselves in every session, so they don't have to be remembered or pasted. See section 8. |

**Version notes.**
- **Node.js:** Use 24 LTS, pinned in `engines`, `.nvmrc` and the Docker base image. Node 22 is already in maintenance and reaches end of life on 2027-04-30, around when this would launch, and Jest can only load Nest 12's ESM-only packages on Node 24.9 or later. Node 26 became the active LTS on 2026-10-28 (end of life 2029-04-30). Move to it before Node 24's end of life on 2028-04-30.
- **Next.js:** 16.5 shipped on 2026-12-02, with faster Turbopack builds and cross-deployment reuse of `'use cache: remote'` entries. The October 2026 release, 16.4, added lazy compilation, smaller Turbopack output and React 19.3 features. In v16 the old `middleware.ts` became the `proxy.ts` convention.
- **NestJS 12:** The core packages now ship as ESM, and you can validate with any Standard Schema library: a Zod or Valibot schema goes straight into `@Body({ schema })`, and class-validator still works through `ValidationPipe`. From 12.1, Nest also has built-in CSRF protection (`app.enableCsrfProtection()`, based on Fetch Metadata, with no tokens or cookies) and security headers (`app.useSecurityHeaders()`, with Helmet 8's defaults).
- **ORM:** Prisma's `latest` npm tag points at `8.0.0-rc.36`, a release candidate whose query syntax differs from v7's, while `@prisma/client@latest` is still 7.10.1. Staying on Prisma means pinning 7.10.x and planning the move to v8. Drizzle's v1 is also still a release candidate (`drizzle-orm@rc`), and the Nest docs' Drizzle chapter uses it. Apply the same rule: pin the stable 0.45 line, which `@nestjs/drizzle` supports, until v1 is final.

## 2. What the system covers (business areas)

Selling books has needs that a generic product catalog doesn't handle well:

- **Catalog:** Split a **Work** (the abstract book: title, contributors, series, subjects) from an **Edition** (the thing you sell: ISBN-13, format such as hardcover, paperback, ebook or audiobook, publisher and imprint, publication date, pages, weight for shipping, language, cover).
  - Contributors have roles (author, translator, illustrator, editor) and a display order.
  - Series have a reading position.
  - Subjects use BISAC/Thema codes plus your own merchandising categories.
- **Pricing and promotions:** price lists per channel and currency, scheduled prices, coupons, automatic deals (such as 3-for-2 on a category) and rules for which deals can combine.
- **Inventory:** stock across several warehouses (on hand, reserved, available), plus pre-orders tied to release dates and backorders.
- **Commerce:** cart, checkout, orders, payments, shipping, and returns with refunds.
- **Digital:** ebook delivery through signed download URLs, download limits and optional watermarking.
- **Customers:** accounts, addresses, wishlists, reviews and notifications.
- **Back-office:** purchase orders to distributors, receiving stock, stock counts, reports, content and merchandising, and an audit log.

## 3. `bookstore-api` (NestJS + PostgreSQL + Redis)

### Architecture style
Build a **modular monolith**: one codebase and one Docker image, run as two processes. `main.ts` serves HTTP. `worker.ts` is an application context with no HTTP server; it runs the outbox relay and its handlers, BullMQ jobs and scheduled jobs.
- Modules talk to each other only through their exported services or through events. No module reads another module's tables: only a module's own code imports its Drizzle table definitions. A module's public entry is its `index.ts`, and code outside the module imports nothing else from it. Enforce this in CI with dependency-cruiser, which runs independently of the linter (the project lints with oxlint, not ESLint).
- A use case that must change several modules atomically (checkout, marking an order paid) calls their exported services and passes them its transaction. See the ground rules under "Flows that must be correct".
- Any module can be split out into its own service later, once there's a real reason.

### Modules

| Module | Responsibility |
|---|---|
| `identity` | Customer login (email and password, OAuth), staff login through company SSO, sessions, roles and permissions |
| `catalog` | Works, editions, contributors, series, publishers, subjects, media, publish scheduling, ONIX/CSV import |
| `pricing` | Price lists, scheduled prices, promotions, coupons, the totals calculation |
| `inventory` | Warehouses, stock levels, an append-only stock movement log, reservations, transfers, stock counts |
| `cart` / `checkout` | Carts in Postgres (cached in Redis), checkout steps, applying tax and shipping rates |
| `orders` | Order state machine, order lines (copied at time of purchase), status history |
| `payments` | Provider adapters, webhook intake, matching payments against the provider, refunds |
| `fulfillment` | Shipments, split shipments, carrier labels and tracking |
| `returns` | Return requests (RMAs), inspection, restocking, refunds |
| `purchasing` | Suppliers, purchase orders, receiving stock |
| `customers`, `reviews`, `content` | Profiles and addresses, review moderation, home-page sections and curated lists |
| `search` | Keeping the search index up to date, search with filters, autocomplete |
| `notifications` | Email (and later LINE or SMS) templates, sent from the worker |
| `reporting`, `audit` | Sales and stock reports run on the read replica; audit log of every admin change |

### Data model (key tables)
- **Catalog:** `works`, `editions` (unique `isbn13`, `work_id`, `format`, `status`, `pub_date`), `contributors`, `edition_contributors` (role, sequence), `series`, `work_series` (position), `publishers`, `imprints`, `subjects`, `media_assets`
- **Pricing:** `price_lists`, `prices` (`amount_minor bigint`, `currency char(3)`, `starts_at`/`ends_at`), `promotions`, `coupons` (`max_redemptions`, `redeemed`), `coupon_redemptions`
- **Inventory:** `warehouses`, `stock_levels` (`on_hand`, `reserved`, `version`), `stock_movements` (append-only log), `reservations` (`status`, `qty`, `expires_at`)
- **Orders:** `carts` (`status`), `orders` (`status`, `payment_status`, `checkout_key`, `version`), `order_items` (title, ISBN and price copied at purchase, plus each line's share of order discounts), `order_status_history`, `payments` (`captured_minor`, `refunded_minor`), `payment_events` (raw webhook payloads, unique on the provider's event ID), `refunds`, `shipments`, `returns`
- **Platform:** the outbox's own tables (messages, dead letters and the consumer inbox, created by `@nestjs/outbox`), `idempotency_keys`, `audit_logs` (partitioned by month)
- **Conventions:**
  - UUIDv7 primary keys.
  - Money stored as whole minor units (no floats) with an ISO 4217 currency code. How many minor units a currency has comes from the currency (0 for VND, which the storefront sells in; 2 for USD), never from a hard-coded 100. `pg` returns `bigint` columns as strings, so map money columns with Drizzle's `bigint({ mode: 'number' })`, which is exact below 2^53.
  - All timestamps as `timestamptz`.
  - A `version` column for optimistic locking when admins edit records.
  - The constraints the flows below rely on are part of the schema, not an optimisation. Each flow lists its own.
  - Every filter and sort the API accepts is backed by an index, added in the same migration as the code that uses it.

### Flows that must be correct

These four flows move money and stock. A mistake in one of them oversells, charges twice or loses an order, so each is specified down to the statement, with the constraints behind it and the tests that prove it.

#### Ground rules for all four

- **The database enforces every invariant**, with a constraint or a single conditional statement. Never read a value, check it in TypeScript and then write: two requests can interleave between the read and the write. Postgres's default isolation, READ COMMITTED, is enough for a conditional `UPDATE`, because Postgres re-checks the `WHERE` clause against the newest committed version of the row before changing it. It is not enough for read-then-write code. Keep the default; the outbox store is built for it.
- **Transactions are short and make no network calls.** Never await the payment provider, Redis, Meilisearch or email inside a transaction. It holds a pooled connection and row locks for as long as the other side takes, and a slow provider then exhausts the pool. Call out before or after the transaction, or write an outbox message.
- **The transaction is passed along.** A use case that spans modules passes its transaction handle (`tx`) explicitly to every service it calls, so the signatures show what joins it. A service that writes through its injected `db` instead silently escapes the transaction. This is the most common bug in this kind of code.
- **Rows are locked in a fixed order.** When one transaction updates several rows (a cart with several titles), it sorts them first, by edition ID and then warehouse ID, so two checkouts for the same titles can't deadlock. Postgres still detects the rare deadlock this leaves, so retry the whole transaction up to 3 times, with jitter, on `40P01` (deadlock) and `40001` (serialization failure).
- **One transaction, three writes.** Every state change writes the changed row, its history or audit row, and its outbox message in the same transaction.
- **Every call to the payment provider carries an idempotency key** made from our own IDs (the payment ID or the refund ID), so a retried call can never create a second charge or refund.
- **Race tests run against real Postgres** (Testcontainers). Mocks can't reproduce a race.

#### 1. Stock reservation (prevents overselling)

**Always true:** for every stock level, `0 <= reserved <= on_hand`, and `reserved` equals the sum of its open (`held` or `committed`) reservations.

```sql
-- stock_levels
UNIQUE (edition_id, warehouse_id),
CHECK (on_hand >= 0),
CHECK (reserved >= 0 AND reserved <= on_hand)

-- reservations.status: held -> committed -> fulfilled, or held/committed -> released
```

**Reserve**, inside the checkout transaction, with the lines sorted as above. Each line comes from one warehouse: the first in the edition's sourcing order that can cover the whole quantity.

```sql
UPDATE stock_levels
   SET reserved = reserved + $qty
 WHERE edition_id = $edition_id
   AND warehouse_id = $warehouse_id
   AND on_hand - reserved >= $qty
RETURNING id;
```

- No row means this warehouse can't cover the line, so try the next one. If none can, roll back the whole transaction and answer 409 `out_of_stock`, naming the lines.
- In the same transaction, insert the `reservations` row (`held`, `expires_at` 15 minutes ahead) and schedule its expiry (below).
- Ebook and audiobook lines reserve nothing. Pre-orders (phase 4) reserve against a per-edition pre-order allowance with the same conditional update.

**Expire.** A reservation that isn't paid for within 15 minutes is released.

- The expiry is an outbox message (`reservation.expire`, `availableAt` set to `expires_at`) written in the transaction that creates the reservation. A BullMQ delayed job added after the commit is lost if the process dies between the commit and `queue.add()`, and the stock then stays held forever.
- A sweeper runs every minute on one instance (`@Cron` with `@OnOneInstance` and `@WithoutOverlapping` from `@nestjs/locks`). It expires the reservations of orders still `pending_payment` more than 2 minutes past `expires_at`, handling every overdue row on each run, so a missed run loses nothing.
- Stock is released only once the payment can no longer succeed:
  1. Outside any transaction, cancel the payment at the provider (`PaymentProvider.cancel()`).
  2. If the provider confirms (or no payment was ever created), release in one transaction. The conditional update on the order is what keeps payment and expiry apart: whichever commits first wins, and the other one updates no row.

     ```sql
     UPDATE orders SET status = 'expired', version = version + 1
      WHERE id = $order_id AND status = 'pending_payment';
     -- No row: the order was paid, cancelled or put on hold in the meantime. Stop.

     WITH released AS (
       UPDATE reservations SET status = 'released', released_at = now()
        WHERE order_id = $order_id AND status = 'held'
       RETURNING edition_id, warehouse_id, qty
     )
     UPDATE stock_levels s
        SET reserved = s.reserved - r.qty
       FROM (SELECT edition_id, warehouse_id, sum(qty) AS qty
               FROM released GROUP BY edition_id, warehouse_id) r
      WHERE s.edition_id = r.edition_id
        AND s.warehouse_id = r.warehouse_id;
     ```

     The same transaction gives back held coupon redemptions and writes the history, audit and outbox rows.
  3. If the provider says the payment succeeded, don't release: mark the order paid through the webhook's handler. If the payment is still processing (a bank transfer or QR payment in flight), extend `expires_at` and check again, up to the payment method's own expiry.
- A payment method that can't be cancelled at the provider must expire before the reservation does (for example, a QR code valid for less than 15 minutes).
- Cancelling an unpaid order (customer or staff) uses the same routine and ends in `cancelled` instead of `expired`.

**Commit**, in the transaction that marks the order paid: reservations go from `held` to `committed` and lose their `expires_at`. `on_hand` doesn't change, because the book is still on the shelf.

**Fulfil**, when a shipment is confirmed as shipped: for each line, `on_hand` and `reserved` both go down by the quantity, the reservation becomes `fulfilled`, and a `stock_movements` row records it (type `shipment`, with the shipment's ID). Taking stock out of `on_hand` at payment, before the book leaves the building, would make every stock count disagree with the shelf.

**Cancel after payment** (before shipping): `committed` → `released`, `reserved` goes down, and the refund rule in flow 3 runs.

**Movement log.** `on_hand` is the running total of `stock_movements` (receiving, shipments, restocked returns, count adjustments, transfers), updated in the same transaction as each movement. The application's database role has no `UPDATE` or `DELETE` grant on `stock_movements`; a correction is a new movement with a reason code.

**Shortages.** If a stock count finds fewer copies than are reserved, the `reserved <= on_hand` check rejects the adjustment. The adjustment screen lists the affected order lines; staff move them to another warehouse or cancel them, then post the count. Nothing oversells silently.

**Invariant check.** An hourly job on one instance compares, for every stock level, `reserved` with the sum of its open reservations and `on_hand` with the sum of its movements. Any difference is a bug, so it pages someone.

**Launch gate for best-sellers.**
- For editions flagged as hot, a Lua script on the queue/state Redis decrements a per-edition count of copies left, only if enough remain, and turns everyone else away with 409 `sold_out` before they reach Postgres.
- The gate only admits; Postgres still decides. If an admitted checkout then fails the conditional update, the script gives its copies back, and releases and expiries add copies back too. A job resets each count from Postgres (`on_hand - reserved`) every 30 seconds, so drift (from a crash between the gate and the database, say) lasts at most that long, and a count that drifts too high still can't oversell.
- If Redis is unreachable, skip the gate (fail open). Postgres still prevents overselling, and the checkout rate limit protects it from the load.
- Consider a per-customer limit for launches (for example 2 copies per edition), enforced with the same conditional update on a per-customer counter, to slow down scalpers' bots.

**Proof.**
- 100 parallel checkouts for 10 copies give exactly 10 orders, `reserved = 10` and no constraint errors. Repeat with two warehouses, with multi-line carts listing the same titles in opposite orders, and with the gate on.
- Fire the expiry and the payment webhook for the same order at the same moment, 50 times. Every order ends in exactly one consistent state: paid with its stock committed, or expired with its stock released and the payment refunded.
- The invariant check passes after every concurrency test.
- Metrics: reservations expired unpaid, gate rejections, deadlock retries, and invariant differences (alert on any).

#### 2. Checkout and payment

**Always true:** one `Idempotency-Key` creates at most one order and one payment; an order is marked paid only on payment state the API has checked itself; every successful charge ends as a paid order or a refund.

**`POST /v1/store/checkout`**
- `Idempotency-Key` is required. `@nestjs/idempotency` handles the protocol with `@Idempotent({ required: true })`:
  - Keys are scoped to the customer (or, for a guest, the cart), so two customers' keys can never collide.
  - A missing key gets 400 `IDEMPOTENCY_KEY_REQUIRED`. The same key with a different body gets 422 `IDEMPOTENCY_KEY_REUSED`. The same key while the first request is still running gets 409 `IDEMPOTENCY_KEY_IN_USE` with `Retry-After`. A finished request is replayed from storage with `Idempotent-Replayed: true`.
  - Records live 24 hours, in Postgres. The package ships only an in-memory store and refuses it in production, so write the Postgres store from the docs' recipe and run the package's `idempotencyStoreContract` tests against it.
- The package writes its record outside our transaction, and it releases the key when a request fails with a 5xx. So the database guards as well: `orders` has `UNIQUE (cart_id, checkout_key)`. A retry that gets past the package (after a crash, or after a 5xx that came once the order existed) finds the existing order and continues from where it stopped, instead of creating a second one.
- Two browser tabs with two keys for the same cart: checkout converts the cart with `UPDATE carts SET status = 'checked_out' WHERE id = $cart_id AND status = 'open'`. The second tab updates no row and gets 409 `cart_already_checked_out` with the existing order's ID. The cart reopens if that order expires or is cancelled.

**Steps.** Each transaction is short, and nothing inside one waits on the network.
1. **Transaction 1: create the order.**
   - Price the cart again on the server: prices, promotions, coupons, tax and shipping. Never trust totals from the browser. If the total differs from the `expectedTotal` the customer was shown, answer 409 `price_changed` with the new totals, so they can confirm.
   - Convert the cart, then insert the order (`pending_payment`) and its lines, copying titles, ISBNs, prices, discounts and tax. Split order-level discounts across the lines now (largest remainder, so the shares add up exactly); partial refunds need each line's net amount.
   - Reserve stock (flow 1). Hold coupon redemptions the same way: `UPDATE coupons SET redeemed = redeemed + 1 WHERE id = $coupon_id AND redeemed < max_redemptions`, plus `UNIQUE (coupon_id, customer_id)` on `coupon_redemptions` for once-per-customer codes. They're confirmed when the order is paid and given back if it expires.
   - Insert a `payments` row (`creating`, with the amount and currency taken from the order). Its ID is the idempotency key for the provider call.
   - Write the outbox messages `reservation.expire` (delayed) and `order.created`.
2. **No transaction: call the provider.** Create the payment intent or session with the payment ID as the provider's idempotency key and our order and payment IDs in its metadata, through a `@nestjs/resilience` policy with a 10-second timeout and a circuit breaker. The amount always comes from the order row.
3. **Transaction 2: record the result.** Store the provider's payment ID and what the browser needs to pay (a client secret or redirect URL). The payment becomes `requires_action`.
4. Answer 201 with the order ID and the payment details.

If step 2 or 3 fails, answer with a 5xx problem (502 for a provider error, 504 for a timeout, 503 with `Retry-After` while the circuit is open). The order stays `pending_payment`. A retry with the same key finds it through the unique constraint and resumes at step 2, and the provider's idempotency key returns the same payment if the first call had in fact gone through. If the customer never retries, the expiry releases the stock.

**Confirming payment.** An order is marked paid only on payment state the API has checked itself: a signed webhook, or a server-to-server status request to the provider (from the reconciliation job, or when the return page asks the API to check now). The browser's redirect back from the payment page is never trusted. It only shows a "confirming your payment" page that polls the order.

**Webhook intake** (`POST /v1/webhooks/payments/:provider`):
- `@nestjs/webhooks` verifies the signature over the raw request body (the app is created with `rawBody: true`) and rejects stale timestamps. Stripe's scheme is built in; Opn and 2C2P each need a custom `WebhookSignatureScheme`. If a provider's webhooks can't be verified that way, treat them only as a hint and fetch the payment from the provider's API before acting. Bad signatures get 401, and a run of them raises an alert.
- In one transaction (`processInTransaction`): record the event ID (a duplicate is acknowledged with 200 and skipped), store the raw payload in `payment_events`, apply the change and write the outbox messages. Answer well within the provider's timeout; emails and search updates run later from the outbox.
- Events arrive late, twice, or out of order (a refund before its payment's success). The handler applies only transitions the state machine allows, and fetches the payment from the provider when an event disagrees with what we have.
- Before anything is marked paid, the handler checks the amount and currency against the payment row, our IDs in the provider's metadata, and that this is the order's current payment. Any mismatch puts the order `on_hold` for review and raises an alert. It is never marked paid.

**Mark paid**, in one transaction shared by the webhook, reconciliation and the return page's check:

```sql
UPDATE orders
   SET status = 'paid', payment_status = 'paid', paid_at = now(), version = version + 1
 WHERE id = $order_id AND status = 'pending_payment';
```

- One row: commit the reservations, confirm the coupon redemptions, mark the payment `succeeded`, and write history, audit and `order.paid`.
- No row: the order isn't waiting for payment any more.
  - Already paid by this payment: a duplicate. Do nothing.
  - Already paid by a different payment (the customer paid twice): refund this one automatically.
  - Expired: a late payment. Try to reserve every line again. If that works, the order becomes `paid`; if not, refund automatically, email the customer and count it.
  - Cancelled: refund automatically.

**Reconciliation.**
- Every 5 minutes, on one instance: fetch from the provider the state of every payment still `creating`, `requires_action` or `processing` after 10 minutes, and of every refund still `pending`, and pass it to the webhook's handler.
- Every order this fixes means a webhook went missing. Count them, and alert when more than a handful turn up in an hour, or when a payment the provider shows as succeeded has gone 30 minutes without its order being paid.
- Daily: match the provider's settlement report against `payments` and `refunds` (amounts, fees, currencies) and send any differences to finance.

**Proof.**
- Five parallel requests with one key: one order and one provider call (count them on a fake provider); the others get 409 or the replay. The same key with a different body: 422.
- Make the provider call fail, then retry with the same key: one order, one payment. The same after killing the API between transaction 1 and the provider call.
- Two tabs, two keys, one cart: one order and one 409.
- Webhooks: a valid signature marks the order paid once; a tampered body gets 401; the same event twice has one effect; `succeeded` after expiry re-reserves or refunds; a wrong amount holds the order; out-of-order events end in the right state.
- With webhooks switched off, reconciliation alone gets every paid order to `paid`.

#### 3. Order state machine

One status can't describe an order that is delivered and partly refunded at once, or partly shipped when shipments are split. So an order has three independent state fields:
- `orders.status`, the lifecycle, in the table below.
- `orders.payment_status`: `unpaid` → `paid` → `partially_refunded` → `refunded`. A refund in progress lives on its `refunds` row (`pending` → `succeeded` or `failed`), not on the order.
- `shipments.status`: `pending` → `packed` → `shipped` → `delivered` (or `returned`, `lost`). The order's `partially_shipped`, `shipped` and `delivered` follow from its shipments.

Returns (`requested` → `approved` → `received` → `inspected` → `closed`) have their own status. Items inspected as sellable are restocked with a `stock_movements` row, and their refunds follow the refund rule below.

| From | Event | To | Notes |
|---|---|---|---|
| `pending_payment` | `payment_succeeded` | `paid` | From a webhook or a status check; reservations committed |
| `pending_payment` | `payment_timed_out` | `expired` | After the provider confirms the payment is cancelled; stock released |
| `pending_payment` | `cancel` | `cancelled` | Customer or staff; same release routine |
| `pending_payment` | `payment_check_failed` | `on_hold` | Wrong amount, currency or order, or flagged as fraud; stock stays reserved, with no expiry |
| `expired` | `late_payment_succeeded` | `paid` | Only if every line can be reserved again; otherwise the payment is refunded |
| `paid`, `allocated` | `hold` | `on_hold` | Staff or a risk signal |
| `on_hold` | `release` | The status it came from (`paid` after a failed payment check) | Staff, with a reason |
| `paid`, `allocated`, `on_hold` | `cancel` | `cancelled` | Stock released, full refund |
| `paid` | `allocate` | `allocated` | Every physical line assigned to a warehouse and a pick list |
| `paid` | `entitlements_issued` | `completed` | Orders with only digital lines |
| `allocated`, `partially_shipped` | `shipment_shipped` | `partially_shipped` or `shipped` | `shipped` once every physical line has shipped |
| `shipped` | `shipment_delivered` | `delivered` | Once every shipment is delivered |
| `delivered` | `return_window_closed` | `completed` | Scheduled job |

Cancelling some lines of a paid order is a line change, not an order transition: release those lines' reservations and refund their net amounts.

**How a transition runs.**
- One `OrderStateMachine` service in the `orders` module makes every change to `status` and `payment_status`. Only the `orders` module imports the `orders` table definitions (the dependency-cruiser rule above), so nothing else can write them.
- The allowed transitions are data in code, like the table above. Anything else is rejected with 409 `invalid_transition`, and a unit test walks every status × event pair.
- Each transition is one conditional update in the caller's transaction:

  ```sql
  UPDATE orders SET status = $to, version = version + 1, updated_at = now()
   WHERE id = $order_id AND status = $from
  RETURNING version;
  ```

  No row means another change got there first. Reload the order and decide again: a cancel that loses to a payment becomes "cancel a paid order", which also refunds.
- The same transaction writes an `order_status_history` row (from, to, event, actor, reason), an `audit_logs` row (the actor is a staff member, the customer or `system:<job name>`), and an outbox message `order.<event>` keyed by the order, so consumers see one order's events in order.
- Staff actions send `If-Match` with the order's version, so a stale screen can't cancel an order that has just shipped (412 if it changed).

**Refunds can't exceed what was paid**, even when two staff members refund the same order at once:

```sql
UPDATE payments SET refunded_minor = refunded_minor + $amount
 WHERE id = $payment_id AND refunded_minor + $amount <= captured_minor
RETURNING refunded_minor;
-- Backed by CHECK (refunded_minor <= captured_minor).
```

- The `refunds` row (`pending`) is inserted in the same transaction, and its ID is the provider's idempotency key. The provider is called after the commit. Its webhook moves the refund to `succeeded`, or to `failed`, which gives the amount back with the reverse update.
- The admin refund endpoint takes an `Idempotency-Key` too. Refunds above the finance threshold need the finance role and a fresh sign-in (see Security).
- A line refund uses the line's net amount after its share of order discounts, fixed at checkout.

**Proof.** The transition test above. A cancel and a payment webhook for the same order at once: exactly one wins, and the other decides again correctly. Two parallel partial refunds that together exceed the captured amount: exactly one succeeds. One history row per transition.

#### 4. Outbox pattern (reliable events)

Use `@nestjs/outbox` with its Postgres store instead of writing the relay by hand. It already does the parts that are easy to get wrong: leases, fencing, ordering, retries, dead letters and consumer deduplication.

- **Write** inside the business transaction: `outbox.add(tx, { topic: 'order.paid', key: 'order:<id>', payload: { orderId, version } })`. The store refuses a plain database handle (`OutboxTransactionRequiredError`), so a message can't be written outside a transaction by mistake.
- **Choose keys carefully.** Messages with the same key are handled in commit order, and a failing message holds back later ones with its key until it succeeds or is dead-lettered. To guarantee that order, a transaction adding a keyed message waits for earlier transactions with the same key to finish. So key checkout and payment messages by order (`order:<id>`), never by edition: an edition key would make every checkout for a hot title wait in line during a launch. Catalog edits can be keyed by edition (`edition:<id>`). Messages that need no order, such as "availability changed", have no key.
- **Thin events.** Payloads carry IDs and the aggregate's version, not copies of the data. Consumers load the current state from the primary, not the read replica (which may not have the change yet), and ignore events older than what they've already applied.
- **Relay.** It runs only in the worker; the API process turns it off with `relay: { enabled: false }` (a real boolean, not an environment string). Workers take turns claiming batches, each in one short transaction, and hold every claimed message under a lease while they publish it, so several workers share the work in parallel without handling the same message twice. Each message is deleted once it's handled. A worker that has lost its lease can't delete or republish a message another worker now holds.
- **Delivery is at least once.** A crash after a handler runs but before its message is deleted runs the handler again.
- **Handlers** run in the worker with `@OnOutboxMessage(topic, { consumer })`, with the consumer inbox on, which skips messages that consumer has already handled. A handler that writes to our database does so in `ctx.processInTransaction(tx, …)`, so its write and its inbox record commit together and the effect happens exactly once. Handlers with outside effects must be idempotent at the target:
  - Search: upsert by edition ID and skip events older than the indexed version.
  - Caches and Next.js revalidation: deleting a key or revalidating a tag twice does no harm. The revalidation call is signed with an HMAC.
  - Email: record each send in `notifications`, unique on (event ID, template), and pass that row's ID as the email provider's idempotency key where it supports one. A retry finds the row and doesn't send again once it's marked sent.
  - Analytics: include the event ID so the warehouse can drop duplicates.
- **BullMQ isn't on this path.** The worker keeps BullMQ for heavy jobs that need progress, concurrency or rate limits (ONIX and CSV imports, reindexing, reports, bulk email). A handler that hands work to BullMQ uses the outbox message ID as the `jobId`, so a retried handler doesn't queue the job twice.
- **Failures.** Set attempts and backoff explicitly for each consumer. `NonRetryableMessageError` sends a poison message straight to the dead letters. Dead letters are listed and requeued from an admin screen (`OutboxDeadLetters`), and the first one raises an alert.
- **Housekeeping.** The relay deletes handled messages. Schedule the inbox prune (keep 14 days, longer than any retry window), and purge dead letters once they've been reviewed.
- **Metrics:** age of the oldest unpublished message (alert above 1 minute), dead letters (alert above 0), handler failures per consumer, and duplicates skipped by the inbox.

**Proof.** Kill the worker between a handler and its delete: the effect still happens once. Messages with one key are handled in order. A poison message lands in the dead letters and raises an alert. Three workers never publish the same message at the same time.

**About the first-party packages.** `@nestjs/outbox` (0.1.x), `@nestjs/idempotency`, `@nestjs/webhooks`, `@nestjs/locks` and `@nestjs/resilience` (all 0.0.x) are pre-1.0. Pin exact versions, read the changelog before every upgrade, and treat the proof tests in this section as the gate. The database constraints above hold even if a library misbehaves.

### Redis usage
Run **two Redis instances**, because a cache and a queue need different eviction policies:

| Instance | Eviction policy | Holds |
|---|---|---|
| Cache | `allkeys-lru` (drops the least recently used keys when full) | Edition details, category trees, best-seller lists (versioned keys, short TTL, cleared on events), general per-route rate-limit counters (losing one only resets a window) |
| Queue/state | `noeviction` + AOF (never drops keys; written to disk) | BullMQ queues, launch-gate counters for hot titles, lock leases so scheduled jobs run once (`@nestjs/locks`' Redis store needs `noeviction` and persistence), sign-in and checkout rate-limit counters (an attack is exactly when memory runs short, so these must not be evicted) |

Idempotency records, refresh tokens and outbox messages live in Postgres, not Redis: they need the same backups and point-in-time recovery as the orders they protect.

### API conventions
- REST under `/v1/store/*` (public storefront) and `/v1/admin/*` (staff). Each has its own guards and rate limits. Payment providers post to `/v1/webhooks/*`, where the signature is the authentication; it has its own rate limit and body-size limit.
- One envelope for every answer: `{ "data": … }` for an item, and `{ "data": [ … ], "meta": { "nextCursor": …, "limit": … } }` for a page of a list.
- Cursor pagination only, with `limit` from 1 to 100 (24 by default), plus consistent `filter[…]` and `sort` parameters taken from an allowlist. An unknown filter or sort is a 400, never ignored. The storefront already reads these shapes: `bookstore-web/docs/api.md` gives them field by field.
- Lists return summaries, and a resource's detail has its own endpoint. An answer carries only the fields its readers use, and is compressed (gzip or brotli) on the way out.
- Errors use RFC 9457 `problem+json` with machine-readable codes (Nest 12's `errorCode` option on `HttpException`). Each problem carries its `code` and the `requestId`, and a validation problem (400) lists the failing fields in `errors` (`[{ "field": …, "message": … }]`). Clients branch on `status` and `code`, never on the text.
- `ETag`/`If-Match` on admin edits to catch conflicting changes: 428 when `If-Match` is missing, 412 when it's stale.
- Every request that creates something with side effects (checkout, refunds, manual orders) takes an `Idempotency-Key`.
- A request ID is passed through every call and log line. When the caller sends `X-Request-Id`, as the storefront does, that is the ID.
- Every outbound call has a timeout, and retries only what is safe to repeat (429, 5xx and timeouts, with backoff and jitter), through a `@nestjs/resilience` policy.
- The OpenAPI spec is published as a CI artifact. CI runs `oasdiff` and fails the build on breaking changes. Outside production, the spec is also browsable at `/docs`.

### Security
- **Customers** (`@nestjs/authentication`):
  - Passwords hashed with its `PasswordHasher` (scrypt, at the cost OWASP recommends for scrypt; `needsRehash()` upgrades old hashes at sign-in); OAuth sign-in. Each hash takes about 128 MiB and 0.3 s on Node's libuv thread pool, which DNS lookups and file reads share. Rate-limit sign-in, and size the pods and `UV_THREADPOOL_SIZE` so a burst of sign-ins can't stall checkout.
  - Short-lived access tokens (about 10 minutes) from `TokenService`. The version checked (0.1.6) signs them HS256, with a secret of at least 32 bytes from the secrets manager. That's enough while the API is the only thing that verifies its own tokens (the web app's backend-for-frontend passes them on without verifying them). Move to asymmetric signing (ES256, with public keys at a JWKS endpoint) when another service must verify them.
  - Long-lived refresh tokens that are opaque and rotated on every use; reusing an old one revokes that token's whole chain. `TokenService.refresh()` does this. Register a Postgres store that keeps only a hash of each token (the module refuses in-memory stores in production).
- **Staff:**
  - Sign-in through company SSO (OIDC), with MFA enforced at the identity provider and checked in the token's `amr`/`acr` claims.
  - Roles: catalog manager, inventory clerk, customer service, finance, marketing, admin.
  - Permission strings such as `orders:refund`, checked with `@nestjs/authorization` policies (`@Can()`). Check that the policies cover conditional rules (for example, refunds above a set amount need the finance role) before adding CASL.
  - Re-authentication before refunds or role changes: send the user back to the identity provider with `max_age=0`, and check that the new token's `auth_time` is recent.
- **Platform:**
  - Bot protection on login and checkout; per-IP and per-account rate limits with `@nestjs/throttler` and Redis storage. Its guard must run after authentication to count per account, and the HTTP adapter must trust the load balancer so per-IP limits see the client's address.
  - The API accepts bearer tokens only and sets no cookies, so CSRF doesn't apply to it. It sends security headers with `app.useSecurityHeaders()` and allows no browser origins in CORS.
  - Hosted card fields keep PCI scope at SAQ A, but the checkout page that embeds them still needs a strict Content-Security-Policy and a reviewed list of the scripts it loads.
  - Sensitive personal data encrypted at the field level (envelope encryption with keys in a KMS).
  - Endpoints for exporting and deleting a customer's data, to meet privacy laws such as PDPA and GDPR.
  - Secrets kept in a secrets manager, including webhook signing secrets and provider API keys, which are rotated with an overlap period.
  - CI scans dependencies and Docker images (Trivy) and produces an SBOM (software bill of materials).

### Observability
- The API already reports to NestJS Observe: `ObserveModule` in `src/app.module.ts`, and `instrument: ObserveInstrument` in `src/main.ts`. It records requests, jobs, errors, logs, and traces per class and method, with no manual spans. Link it with `npx @nestjs/observe link`; production gets its own key pair through the secrets manager. Import `ObserveModule` before `BullModule`, so jobs still running at shutdown are reported.
- Structured JSON logs on stdout through Nest's `ConsoleLogger` (`json: true`, with `redact` for passwords, tokens and personal data), correlated with traces. If another backend must receive traces later (for example a company OpenTelemetry collector), add an exporter then.
- **Metrics:**
  - Rate, errors and latency per route.
  - Queue depth, and the age of the oldest unpublished outbox message.
  - How often reservations expire unpaid.
  - How long payment webhooks take to arrive.
  - Orders fixed by reconciliation (each one is a missed webhook), late payments and automatic refunds.
  - Outbox dead letters and stock invariant differences, which should both stay at zero.
- **Production rules** on the money paths, which Observe checks against every kept trace (paid plans). For example: "`POST /v1/store/checkout` calls the payment provider's create-payment endpoint at most once."
- **Health checks:** `/health/live` (the process only; never touches a dependency) and `/health/ready` (Postgres and the queue/state Redis, but not the payment provider or Meilisearch, whose outage shouldn't take every pod out of rotation), via terminus.

### Repo layout
```
bookstore-api/
├─ src/
│  ├─ main.ts            # HTTP
│  ├─ worker.ts          # outbox relay and handlers, BullMQ jobs, scheduled jobs (same image, different command, no HTTP server)
│  ├─ config/            # env validated at startup
│  ├─ common/            # guards, filters, interceptors, pagination, problem-details
│  ├─ infra/             # database, redis, queue, storage, search, mailer, payment adapters
│  └─ modules/<module>/
│     ├─ index.ts        # public entry: the Nest module, exported services, events
│     ├─ store/          # public controllers
│     ├─ admin/          # staff controllers
│     ├─ application/    # use cases
│     ├─ domain/         # entities, rules, events
│     └─ infra/          # repositories and the module's own Drizzle tables
├─ drizzle/              # generated migrations, seed (10k-title fixture)
├─ test/                 # integration (Testcontainers), e2e, flow proofs
├─ docs/                 # this guide, the two checklists, the sprint plan
├─ AGENTS.md, CLAUDE.md  # session rules: CLAUDE.md loads AGENTS.md, then adds the kit's
└─ .claude/              # the nestjs skills, and the kit's rules, skills and reviewer (section 8)
```

Within a module, each layer has one job. Controllers do HTTP only: routes, status codes, validation and one use-case call. Use cases hold the rules. Repositories hold the queries. Mappers, beside the controllers, build the response DTOs, so a database row never crosses the HTTP boundary.

### Testing
- **Unit tests:** the logic most likely to break silently, such as totals and promotion stacking, splitting discounts across lines, and the order state machine (every status × event pair).
- **Integration tests:** against real Postgres and Redis using Testcontainers.
- **E2E tests:** the checkout flow, using supertest.
- **Flow proofs:** every test listed under "Flows that must be correct", including 100 parallel checkouts for 10 copies producing exactly 10 orders. They run in CI against real Postgres; mocks can't reproduce a race.
- **Load tests:** k6 against catalog reads and a simulated book-launch rush.
- Jest stays the test runner (the project already uses it). It needs Node 24.9 or later to load Nest 12's packages.
- Tests are named after the behaviour they prove ("creates one order when five requests arrive with the same Idempotency-Key") and go through public surfaces: a use case or HTTP. A test is never edited to make it pass.
- Coverage is at least 80% on `src/modules` and `src/common`.
- Load tests have thresholds that fail the run, and three profiles: load (the expected traffic, held for 5 minutes), stress (stepping up until a threshold breaks, to find the limit) and peak (the book-launch rush: about 10 times the traffic within 10 seconds, with errors back under 1% within a minute and no copy oversold).

## 4. `bookstore-web` (Next.js)

### As built
The storefront exists and runs today. Its own `README.md` describes it, and `bookstore-web/docs/api.md` is the contract it reads. In short:
- **What is there:** the home page (a scroll-driven tour of featured books, then the whole catalogue on a 3D shelf with search, filters and sorting), a page for every book, the shelves (`/tu-sach`), the blog (`/diem-sach`), four policy pages, and a cart kept in the browser.
- **What is not:** sign-in, checkout, account pages, the admin, a second language, tests and CI. The rest of this section is the design for those, and the tables below mark what is still planned.
- **Stack:** Next.js 16.5 with Cache Components, React 19, Tailwind CSS 4, Three.js, GSAP and Lenis. There is no `src/` folder and no component library.
- **Data:** everything the shop shows is read from the API on the server, through one client (`lib/api/http.ts`: timeout, retries, request ID, envelope check) and one cached function per resource (`lib/data/*`). Browsers call only the site's own routes. Until `SANHO_API_URL` is set, a stand-in inside the app (`lib/mock-api`) answers the same contract.
- **Freshness:** each answer is cached under a profile (`catalog`, `offers` or `settings`) and tags (`books`, `edition:{id}`, `offers`, `shelves`, `posts` and so on). The API's outbox expires them through the signed webhook, `POST /api/revalidate`.
- **Prices and stock** are cached like the rest, for at most five minutes, and expired at once by the webhook. Checkout will price the order again. The original design streamed them in live on every view; that is not built (open decision 9).
- **No author, series, category, publisher or search pages.** The catalogue is small enough for "Tìm sách" to search and filter it in the browser, and the shelves group the books. Add those pages if the catalogue outgrows that.

### Auth pattern: the web app as a thin backend
Next.js route handlers sit between the browser and the API for login (a "backend for frontend").
1. The route handlers call the API's token endpoints server-to-server.
2. They set httpOnly cookies on the web app's own domain.
3. Server components and server actions attach the token on each API call.
4. The admin data tables go through `/api/bff/[...path]` (a route handler that forwards calls to the API with the token attached).
5. Checkout creates one `Idempotency-Key` per checkout attempt in the browser, reuses it on retries and double clicks, and the route handler forwards it to the API.

What this buys you:
- The browser never holds an API token.
- The API can refuse all direct browser requests (CORS locked down).
- Staff cookies are scoped to the admin host only, using the `__Host-` prefix.

What it costs: the cookies now authenticate the web app's own route handlers, which makes them the CSRF target instead of the API. Every route handler that changes state rejects cross-site requests by checking `Sec-Fetch-Site` (or `Origin`). Server actions already compare `Origin` with `Host`; custom route handlers don't.

`proxy.ts` only redirects visitors who aren't signed in. The API makes every real permission decision.

### Pages and rendering

| Route | Rendering | How content is refreshed |
|---|---|---|
| `/` | Prerendered from cached reads (`"use cache"`, `cacheLife`, `cacheTag`); the 3D scene mounts after hydration | By tag, when the API's outbox calls `/api/revalidate` after an edit |
| `/book/[slug]` | Prerendered for every book, under the same layout as `/`, so the scene stays mounted between them. The browser reads the neighbouring books' detail from `/api/books/[id]/detail` | Tag `edition:{id}`, which also expires the lists the book is in |
| `/tu-sach`, `/tu-sach/[slug]` | Prerendered | Tags `shelves` and `shelf:{slug}` |
| `/diem-sach`, `/diem-sach/[slug]` | Prerendered | Tags `posts` and `post:{slug}` |
| `/dieu-khoan`, `/bao-mat`, `/doi-tra`, `/van-chuyen` | Prerendered | Tags `pages` and `page:{slug}` |
| `/cart` | A static page; the cart itself is kept in the browser until the API holds carts | Nothing to refresh yet; never cached once it reads a visitor's cart from the API |
| `/checkout/*`, `/account/*` (planned) | Fully dynamic, never cached | Not cached |
| `/admin/*` (planned; served on the admin subdomain) | Mostly client-side; noindex | Not cached |
| `/authors/[slug]`, `/series/[slug]`, `/category/[...path]`, `/publishers/[slug]`, `/search` (not planned yet; see "As built") | Cached per page; filters live; search marked noindex | Refreshed by tag |

### SEO and performance
As built: JSON-LD for the shop, each book (with its offer), the shelves and breadcrumbs; canonical URLs and social preview metadata; `robots.ts` and one `sitemap.ts`; covers through Next's image optimizer. The list below is the target, and parts of it wait on open decision 10 (one book per edition or per work, and which host serves pictures).

- **Structured data:** JSON-LD `Book` markup with `workExample` for each format, plus `Offer` (price and availability), `isbn`, author and breadcrumbs.
- **URLs:** one canonical URL per edition; a Work page that groups all of its formats.
- **Sitemaps:** a sitemap index split into chunks, built by paging through the API with a cursor.
- **Languages and sharing:** `hreflang` tags for each language; social preview images generated with `next/og`.
- **Book covers:** served through an image CDN with an image loader.
- **Budgets enforced in CI:** Lighthouse CI on the home page, a book page and checkout; a JavaScript bundle size limit. Starting budgets are LCP under 2.5 s, CLS under 0.1 and TBT under 200 ms, measured on a production build. Confirm them against the home page's 3D scene before CI enforces them.

### Admin back-office (inside `-web`)
- **Catalog:** editor for works and editions, contributor and series management, CSV/ONIX import with a validation report, cover upload, publish scheduling, SEO fields.
- **Inventory:** stock by warehouse, adjustments with reason codes, transfers between warehouses, stock counts, low-stock alerts, purchase orders and receiving.
- **Orders:** search, order timeline, cancel, partial refund, split shipments, packing slips and shipping labels, manual orders (for example by phone).
- **Customers and merchandising:** customer profiles and notes, privacy data requests, home-page sections, curated lists (staff picks, award winners), promotions and coupons, review moderation.
- **Reports:** sales by title, author, publisher and format; sell-through; stock value; return rate; CSV export.
- **Settings:** users and roles, tax, shipping zones and rates, payment methods, audit log viewer.

### Repo layout
```
bookstore-web/
├─ app/
│  ├─ (store)/                 # /, /book/[slug], /cart: one layout that stays mounted, so the 3D scene survives between them
│  ├─ (shelves)/               # /tu-sach, /tu-sach/[slug]
│  ├─ (deep)/                  # /diem-sach, /diem-sach/[slug]
│  ├─ (legal)/                 # /dieu-khoan, /bao-mat, /doi-tra, /van-chuyen
│  ├─ api/                     # books/[id]/detail, revalidate; planned: auth/*, bff/[...path]
│  ├─ globals.css              # Tailwind 4 and the themes' colour tokens
│  └─ robots.ts, sitemap.ts
├─ components/                 # by area: home, bookshelf, shelves, deep, legal, marks, transitions, providers; three/ is the WebGL scene
├─ lib/
│  ├─ api/                     # endpoints, contracts (generated types later), server client, cache profiles and tags, browser client
│  ├─ data/                    # the server's reads: one cached function per resource
│  ├─ mock-api/                # the stand-in API, until SANHO_API_URL is set
│  └─ copy.ts                  # the interface's own words (Vietnamese)
├─ docs/api.md                 # the contract with the API, for both sides
├─ AGENTS.md, CLAUDE.md        # session rules: CLAUDE.md (from the kit) loads AGENTS.md, then adds the kit's
├─ .claude/                    # the kit's rules, skills and reviewer (section 8)
├─ proxy.ts                    # planned: host routing (admin vs store), auth redirects
└─ e2e/                        # planned. Playwright: browse → cart → pay (test mode) → order visible in admin
```
The admin (`app/admin/`, with shadcn components and its client-side tables) and a `[locale]` segment are added when that work starts. Nothing in the storefront depends on them.

Other tests:
- Vitest and React Testing Library for components.
- axe for accessibility checks.
- Visual comparison tests on the main page templates.

## 5. Infrastructure and DevOps
- **Local development:** a `docker-compose` with Postgres, both Redis instances, Meilisearch, MinIO, Mailpit and a payment webhook forwarder.
- **CI (GitHub Actions):** lint, type check, module-boundary check (dependency-cruiser), unit and integration tests, check that a migration diff exists, OpenAPI breaking-change check, image build and scan, then Playwright against a preview environment for each PR.
- **Running the API:** API and worker containers on Kubernetes or ECS, autoscaling on CPU (API) and queue depth (workers), with graceful shutdown so requests finish and jobs drain.
  - `app.enableShutdownHooks()`, plus terminus' graceful shutdown period, so readiness fails before connections close on `SIGTERM`. The worker stops claiming outbox messages and finishes the handlers it's running.
  - Node's keep-alive timeout longer than the load balancer's idle timeout (for example 65 s against an AWS ALB's 60 s). Otherwise the load balancer occasionally reuses a closed connection and answers 502.
  - `NODE_ENV=production`, which makes the first-party packages refuse in-memory stores, so a missing store fails at boot instead of under real traffic.
  - Consider `@nestjs/platform-node`'s `NodeAdapter` (Nest 12.3+) for throughput; the scaffold uses Express.
- **Running the web app:** Vercel, or Node containers behind a CDN.
- **Postgres:**
  - Managed service with point-in-time recovery.
  - A read replica for catalog reads and reports. The flows in section 3 always use the primary.
  - A connection pooler (PgBouncer or RDS Proxy). The outbox relay uses leases and transaction-scoped locks rather than session state or LISTEN/NOTIFY, so it works through a transaction-mode pooler.
  - Migrations run as a separate job before deploy, using expand → migrate → contract (add new structure, move data, then remove the old) so no deploy causes downtime. Each migration sets a short `lock_timeout` (for example 5 s), so a schema change waiting for a lock fails instead of stalling every query queued behind it. `CREATE INDEX CONCURRENTLY` can't run inside a transaction, so check how drizzle-kit wraps each migration.
- **Environments:** dev → staging (production-like, with anonymized data) → production. Feature flags (Unleash or GrowthBook) for gradual rollouts.
- **Disaster recovery:**
  - Targets: at most 5 minutes of data loss (RPO) and back online within 1 hour (RTO).
  - Restore drills every quarter.

## 6. Phased roadmap
These are rough estimates for about 4–6 engineers.

| Phase | Scope | Done when |
|---|---|---|
| **0. Foundations** (2 wks) | Repos, CI/CD, local stack, config, logging and tracing, customer and staff login, roles skeleton, OpenAPI-to-client pipeline | Every merge deploys to staging |
| **1. Catalog** (4 wks) | Works, editions, contributors and series; admin catalog editor; CSV import; search indexing; storefront home, book, author, category and search pages; SEO | A 10k-title seed loads fast; Lighthouse score ≥ 90 |
| **2. Commerce core** (5 wks) | Pricing, cart, checkout, reservations, payments and webhooks, order state machine, emails, account pages | The flow proofs in section 3 pass, and reconciliation repairs a deliberately dropped webhook |
| **3. Operations** (4 wks) | Shipping, returns and refunds, promotions, purchasing and receiving, audit log, reports | Staff can run a full day without touching the database |
| **4. Growth** (ongoing) | Reviews, wishlists, "readers also bought", ebooks, pre-orders, ONIX feeds, loyalty, multi-currency | Not fixed |
| **5. Hardening** (alongside phases 3–4, before launch) | Load tests, penetration test, disaster-recovery drill, runbooks, alerts on service targets | Launch checklist signed off |

## 7. Open decisions
Answered on 2026-12-21. The [sprint plan](sprint-plan.md#answers-to-the-open-decisions) has the same answers, with the risks still to confirm.

1. **Physical books only, or ebooks and audiobooks too?** Digital adds DRM or watermarking, download limits, and different tax rules. **Decided:** physical books only.
2. **One country and currency, or several?** **Decided:** one: Vietnam, in VND.
3. **Only your own stock, or a marketplace where third parties sell (for example used books)?** This changes the data model a lot, so it's best decided now. **Decided:** your own stock only, in one warehouse.
4. **Which payment and shipping providers?** Each payment provider needs its webhook signature scheme confirmed (only Stripe's is built into `@nestjs/webhooks`), and each payment method needs a cancel call or an expiry shorter than the 15-minute reservation. **Decided:** COD, plus payment by QR through VNPAY. Before sprint 7, confirm how VNPAY signs and sends its payment notification (a custom `WebhookSignatureScheme`, or, if it can't be verified that way, the rule under "Confirming payment" in section 3), whether a pending payment can be cancelled, and how it expires within the reservation. The shipping provider isn't chosen yet; the plan's shipments carry a tracking code.
5. **Where it will be hosted** (AWS, GCP, or Vercel for the web app). **Decided:** the web on Vercel; the API and worker on Render (a web service and a background worker), with Render Postgres (point-in-time recovery, on a paid plan) and one Render Key Value as the Redis, in Singapore.
6. **Do you have existing ERP, WMS or physical-store POS systems?** If so, we need to agree which system is the source of truth for stock. **Decided:** the API's database is the source of truth for stock.
7. **Database access:** this plan uses Drizzle through `@nestjs/drizzle` (section 1). Confirm it, or stay on Prisma 7.10.x and plan its move to v8. **Decided:** Drizzle.
8. **When to take the money:** the flows assume you charge at checkout. Authorizing at checkout and capturing at shipment turns cancellations before shipping into voids instead of refunds, but card authorizations expire after about a week, which doesn't suit pre-orders or backorders. **Decided:** charge at checkout. COD is paid on delivery, and sprint 6 adds its states.
9. **Live prices and stock on the page:** as built, the storefront caches them for at most five minutes, the webhook expires them at once, and checkout prices the order again. Showing them live means either an uncached call on every view or a streamed layer over the cached pages. Keep the cache, or pay for live? **Decided:** keep the cache.
10. **The storefront's contract questions:** `bookstore-web/docs/api.md` ends with the places where the storefront as built departs from this guide or had to guess: integer ids against UUIDv7 keys, the webhook's signature scheme, where the OpenAPI spec is published, the pagination fields, one book per edition or per work, which host serves and resizes pictures, and who fills a cover's colours. Each needs an answer before its endpoint is built. **Decided:** the integer ids stay public, with UUIDv7 keys inside, and the web shows one book per edition. The other questions stay open in `bookstore-web/docs/api.md` until their endpoints are built.

## 8. How the work is done: the Claude kit

This guide and the two checklists say what to build. The kit (`claude-kit/`, beside the two repos) is how each step gets built with Claude Code: files it loads by itself, so the conventions above don't have to be remembered or pasted. The kit's `README.md` has the install commands.

### What it puts in each repo

| File | Repo | When it loads | What it holds |
|---|---|---|---|
| `CLAUDE.md` | Each has its own | Every session | Loads `AGENTS.md`, then the commands, the working rules, the code rules, the loop and the definition of done |
| `.claude/rules/architecture.md` | Both | Every session | Two repos and one contract, the contract-first rule, who calls whom |
| `.claude/rules/contracts.md` | Both | Work on the API's DTOs and controllers, or on the web's `lib/api/`, `lib/data/` and `app/api/` | The API conventions in section 3, as the storefront's contract states them |
| `.claude/rules/api.md` | API | Work in `src/` or `drizzle/` | Section 3: module layout, lean payloads, errors, the flows' ground rules, events, operations |
| `.claude/rules/web.md` | Web | Work in `app/`, `components/` or `lib/` | Section 4: the structure as built, styling, reading the API, the auth pattern, performance |
| `.claude/rules/testing.md` | Each has its own | Work on tests | Section 3's testing list for the API; Playwright, the 3D scene and the budgets for the web |
| `.claude/skills/` | Both | By command, or by themselves | The loop's commands, and the known patterns for races, N+1 queries, idempotency, webhooks and the outbox |
| `.claude/agents/diff-reviewer.md` | Both | When asked for by name | A read-only reviewer with this project's checklist |
| `SESSION.md` | Both, kept out of git | Read by the skills | The current step's spec: the checklist box, acceptance criteria, constraints, the numbers before and after |

### The loop for every step
1. Copy the checklist box into `SESSION.md` as acceptance criteria, with the status and error code each case answers.
2. `/diagnose <task>`: a read-only analysis, with file and line for each claim, and two options.
3. `/repro-test <behaviour>` for a fix or a feature, or `/baseline <target>` for an optimization. The evidence comes before the change.
4. `/implement <option>`: the smallest change that makes the test pass.
5. `/verify`: typecheck, lint, the full suite, the numbers after, and the edge cases nothing covers yet.
6. The `diff-reviewer` subagent reads the diff with fresh eyes. Branches that touch money, stock or sign-in also get `/code-review high`.
7. Tick the box.

`/scaffold-feature <feature>` runs the same loop for a whole module or route, one phase at a time: contract, schema, module, tests, events.

### Where each part of this guide lives in the kit

| In this guide | In the kit |
|---|---|
| Section 1, the stack and version notes | Each `CLAUDE.md` (the commands, and what is newer than Claude remembers) and each repo's `AGENTS.md` |
| Section 3, modules and repo layout | `rules/api.md`, "Structure" |
| Section 3, the four flows and their ground rules | `rules/api.md`, "Data and concurrency" and "Events"; the API's `rules/testing.md`, "Levels" and "Concurrency"; the `slice-patterns` and `optimize-patterns` skills |
| Section 3, API conventions | `rules/contracts.md` in both repos; `rules/api.md`, "REST and lean payloads" and "Errors" |
| Section 3, security and observability | `rules/api.md`, "Structure" and "Operations" |
| Section 3, testing | The API's `rules/testing.md` |
| Section 4, as built, pages and repo layout | `rules/web.md`, "Structure", "Styling", "Components" and "Reading the API" |
| Section 4, auth pattern | `rules/web.md`, "Writing to the API" |
| Section 4, SEO and performance | `rules/web.md`, "Performance"; the web's `rules/testing.md`, "Budgets" |
| Section 7, open decisions | Not in the kit. A rule that depends on one says so |

### Done means
- The failing test passes, unchanged.
- Typecheck and lint are clean, and the full suite is green, including the flow proofs once they exist.
- An optimization reports its numbers before and after, from the same measurement.
- An endpoint change comes with the regenerated OpenAPI spec, and on the web with `docs/api.md`. A schema change comes with its migration.
- The diff holds nothing unrelated.

### When the guide and the kit disagree
The guide decides. Change the guide first, then the rule file in `claude-kit/`, then copy the kit into the repos again. A rule that has drifted from the guide is a bug in the rule.
