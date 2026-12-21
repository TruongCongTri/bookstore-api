# Sprint plan: `bookstore-api` and `bookstore-web`, one developer

Written on 2026-12-19. "Where things stand" and "Before sprint 1" describe the two repos and the development machine on that day.

The plan is 12 two-week sprints, about 24 weeks of planned work. Allow 6–7 months with holidays and slip. Each sprint plans 8 working days of tasks and keeps 2 for buffer and the end-of-sprint check. The day figures are estimates, not measurements.

The [guide](guide.md#6-phased-roadmap) sizes its phases 0–3 at 15 weeks for 4–6 engineers, which is 60–90 engineer-weeks. One developer can't deliver that. This plan keeps the guide's four money-and-stock flows and their proof tests in full. It cuts the platform around them down to what the shop on the site needs: about 70 titles, Vietnam, VND, one warehouse, bank transfer and COD.

The boxes to tick are still in the two checklists, [A: Backend](checklist-a-be.md) and [B: Frontend](checklist-b-fe.md). Each sprint below names the checklist phase its boxes come from. Boxes for anything under "Left out on purpose" stay unticked.

## Where things stand

- **`bookstore-web` is ahead.** The storefront's read side is built and runs on a stand-in API inside the app (`bookstore-web/lib/mock-api`). Its contract is written down in `bookstore-web/docs/api.md`: 16 `GET /store/*` endpoints and a signed refresh webhook. Checkout is disabled, and there are no accounts and no admin.
- **`bookstore-api` is the NestJS 12 scaffold**, one commit: a hello-world controller, Observe wired in, the guide and the two build checklists.
- **Neither repo has CI or tests in the repo.** The web's regression checks are Puppeteer scripts in `probe-scripts`, a folder beside the two repos with no version control; its `README.md` says how to run them.
- **The web checklist describes a different app** from the one built (shadcn storefront, `[locale]`, `/books/[slug]`). The guide's section 4 was brought in line with the site on 2026-12-19; checklist B's phases 0 and 1 were not. This plan follows the web as built and treats `bookstore-web/docs/api.md` as the read contract.

## Answers to the open decisions

Assumed on 2026-12-19, and confirmed on 2026-12-21 with VNPAY and Render chosen. The numbers refer to the guide's [open decisions](guide.md#7-open-decisions) and to "Open questions" in `bookstore-web/docs/api.md`, and the answers are written into both.

| Decision | Answer |
|---|---|
| Products and market (guide 1–3, 6) | Physical books, Vietnam, VND, your own stock in one warehouse; the API's database is the source of truth for stock |
| Payments (guide 4, 8) | COD, plus payment by QR through VNPAY, charged at checkout; where this plan says bank transfer, read VNPAY. The guide's order states don't cover COD, so sprint 6 adds them. Before sprint 7, confirm from VNPAY's documentation how its payment notification is signed and sent, whether a pending payment can be cancelled, how it expires within the 15-minute reservation, and how to ask for a payment's status |
| Hosting (guide 5) | Web on Vercel. API and worker on Render, as a web service and a background worker, with Render Postgres (point-in-time recovery needs a paid plan) and one Render Key Value as the Redis, in Singapore |
| Database access (guide 7) | Drizzle, as the guide plans |
| Book ids (web 1) | The integer ids stay public, because browsers' carts hold them; UUIDv7 keys inside |
| Prices and stock (web 2) | The web keeps its 5-minute cache; the API prices every order again at checkout |
| Works and editions (web 6) | One book per edition, as the site shows them |
| Going live | Payments stay in sandbox mode until sprint 12. A real launch adds a merchant account, legal review of the policies and a penetration test |

## Overview

| Sprint | Weeks | Goal | Milestone |
|---|---|---|---|
| 1 | 1–2 | Foundations and CI in both repos | |
| 2 | 3–4 | Catalogue read API that matches the web's contract | |
| 3 | 5–6 | The web runs on the real API; edits refresh pages | M1: real API behind the site |
| 4 | 7–8 | Accounts and sign-in through the web's server | |
| 5 | 9–10 | Pricing, server cart, stock model | |
| 6 | 11–12 | Orders and stock reservation | |
| 7 | 13–14 | Checkout and payment | |
| 8 | 15–16 | Checkout on the web, emails, account pages | M2: can sell on staging |
| 9 | 17–18 | Admin: staff sign-in, orders, shipping | |
| 10 | 19–20 | Admin: catalogue, stock, content | |
| 11 | 21–22 | Refunds, returns, coupons, reports | M3: staff run the shop without the database |
| 12 | 23–24 | Hardening and launch | M4: launch |

## Sprints

### Sprint 1 · Foundations and CI

- **API (6 days):**
  - Node 24 pinned, the guide's folder layout, and `docker-compose.yml` with Postgres, Redis and Mailpit.
  - Config validated at boot, JSON logs with redaction, request ids, health checks, security headers, graceful shutdown.
  - Drizzle with migrations as a separate command, two database roles, the retrying transaction helper, constraint errors mapped to 409, Testcontainers.
  - `/v1` route groups, `problem+json` errors, cursor pagination and `filter[…]` helpers that match the web's `meta.nextCursor` and `meta.limit`, OpenAPI 3.0 output.
  - GitHub Actions: lint, typecheck, dependency-cruiser, tests, migration check, OpenAPI artifact with `oasdiff`; one Dockerfile for API and worker.
- **Web (2 days):** GitHub Actions (lint, typecheck, build). Playwright in the repo, with the checks ported from `probe-scripts`: the 16-step flow, the contract test, the scroll and section-address checks.
- **Done when:** a pull request on either repo runs CI green, and `/health/ready` passes under `docker compose`.
- **Checklist:** [A phase 0](checklist-a-be.md#phase-0-foundations-2-weeks) except Identity; [B phase 0](checklist-b-fe.md#phase-0-foundations-2-weeks) CI.

### Sprint 2 · Catalogue read API

- **API (8 days):**
  - Tables for books (integer public id, ISBN-13 check), contributors, categories, pictures, designs, details, shelves, featured books, posts, pages, site settings and filter options. Prices and stock levels get the guide's constraints from day one.
  - Seed: a dev-only route in the web returns the stand-in's answers. A script saves all 16 once as fixtures in the API repo and loads them into Postgres, so the API's tests never touch sanhobooks.com.
  - The 16 `GET /v1/store/*` endpoints, with the orders, filters and 400s that `bookstore-web/docs/api.md` specifies.
  - Contract tests: each endpoint's answer over the seeded database equals its fixture.
- **Done when:** all 16 contract tests pass in CI.
- **Checklist:** [A phase 1](checklist-a-be.md#phase-1-catalog-4-weeks), Catalog module and Seed.

### Sprint 3 · The web runs on the real API (M1)

- **API (5 days):**
  - `src/worker.ts`, and `@nestjs/outbox` with its Postgres store, consumer inbox and dead letters.
  - The revalidation consumer, which calls the web's `/api/revalidate` with the tags and `X-Signature` scheme the web already checks.
  - One-instance scheduled jobs, and the guide's four outbox proofs.
- **Web (2 days):** types generated from the API's OpenAPI spec replace `lib/api/contracts.ts`, with a CI check for stale types. Build and run Playwright against staging, then retire the stand-in.
- **Infrastructure (1.5 days):** staging for the API, worker, Postgres, Redis and the web, deployed on every merge. Link Observe with `npx @nestjs/observe link`, which you run and approve yourself.
- **Done when:** staging renders every page from `bookstore-api`, a price changed in the database shows on its book page within seconds, and the outbox proofs pass in CI.
- **Checklist:** [A phase 1](checklist-a-be.md#phase-1-catalog-4-weeks), Flow 4 and page refreshes; [B phase 0](checklist-b-fe.md#phase-0-foundations-2-weeks) typed client.

### Sprint 4 · Accounts and sign-in

- **API (4.5 days):**
  - `identity` with `@nestjs/authentication`: e-mail and password, 10-minute access tokens, rotating refresh tokens stored as hashes, e-mail verification, password reset.
  - A global guard with `@Public()`, roles and permission strings.
  - Rate limits: strict on sign-in, loose enough on `/store/*` for the web build's burst of a few hundred reads.
- **Web (3.5 days):** `app/api/auth/*` route handlers that set httpOnly cookies, one refresh on a 401, a `Sec-Fetch-Site` check on every route handler that changes state, `proxy.ts` redirects, and the sign-up, sign-in and reset screens.
- **Done when:** a customer signs up, verifies by e-mail and signs in on staging. Tests show that no token reaches the browser, a reused refresh token signs the chain out, and a cross-site POST is refused.
- **Checklist:** [A phase 0](checklist-a-be.md#phase-0-foundations-2-weeks) Identity; [B phase 0](checklist-b-fe.md#phase-0-foundations-2-weeks) Auth.

### Sprint 5 · Pricing, cart and stock model

- **API (5.5 days):**
  - Totals in whole đồng: sale prices by date, coupons, delivery fee by zone, discounts split by largest remainder. All unit-tested.
  - Carts in Postgres for guests and customers.
  - `reservations` and the append-only `stock_movements`. Offers are computed from prices and `on_hand - reserved`, and a stock change sends the `offers` tag.
- **Web (2.5 days):** the cart stays in the browser as today, so the 3D cart code isn't rewritten. When checkout starts, a route handler copies it to a server cart and the review step shows the API's totals and availability.
- **Done when:** a price or stock change made in the database shows in the review step.
- **Checklist:** [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks) Pricing and cart; [B phase 2](checklist-b-fe.md#phase-2-commerce-core-5-weeks) Cart.

### Sprint 6 · Orders and stock reservation

- **API (8 days):**
  - `orders`, `order_items`, status history and the audit log.
  - `OrderStateMachine` as the only writer, with every status and event pair unit-tested. Add COD to the transition table before any code.
  - Reserve, release and commit; the delayed `reservation.expire` message; the sweeper; the hourly invariant check.
- **Done when:** 100 parallel order attempts for 10 copies give exactly 10 orders and `reserved = 10`. Carts with the same titles in opposite orders don't deadlock, and the invariant check passes after each run.
- **Checklist:** [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks), Flows 1 and 3.

### Sprint 7 · Checkout and payment

- **API (8.5 days):**
  - The `PaymentProvider` port, a fake provider that counts its calls, and the bank-transfer adapter.
  - `POST /v1/store/checkout` with `@nestjs/idempotency` and its Postgres store.
  - The signed webhook with event de-duplication, and the mark-paid transaction with its four "no row" cases.
  - The "check now" endpoint, and reconciliation every 5 minutes.
- **Done when:** the guide's flow-2 proofs pass. Expiry racing the payment webhook 50 times always ends in one consistent state, and reconciliation alone repairs a dropped webhook.
- **Checklist:** [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks), Flow 2.

### Sprint 8 · Checkout on the web (M2)

- **API (2.5 days):** order e-mails sent from the worker, each recorded once. Customer profile, addresses and own orders. Cancel an unpaid order.
- **Web (5.5 days):**
  - `/checkout` with one `Idempotency-Key` per attempt, and a tested screen state for every answer: `price_changed`, `out_of_stock`, `cart_already_checked_out`, key in use, replay, and 502, 503 and 504.
  - The transfer QR with its countdown, and a confirmation page that polls the order and never trusts the redirect.
  - `/account`, and a Playwright journey from browsing to an order in the account.
- **Done when:** that journey passes on staging for both COD and bank transfer.
- **Checklist:** [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks) Emails and account; [B phase 2](checklist-b-fe.md#phase-2-commerce-core-5-weeks).

### Sprint 9 · Admin: orders and shipping

- **API (4.5 days):**
  - Staff sign-in through one OIDC provider, with an allow-list and roles.
  - `/v1/admin/*` guards with `If-Match` (428 and 412).
  - Order search, timeline, cancel, hold and release, and "COD collected".
  - Shipments with tracking codes. Shipping takes the copies out of `on_hand` and `reserved` and writes a stock movement.
- **Web (3.5 days):** an admin area in its own route group, so none of the 3D code loads, on its own host with `__Host-` cookies. `/api/bff/[...path]`. An order table and order page with cancel, hold, ship and a printable packing slip.
- **Done when:** staff take an order from paid to delivered on staging without touching the database.
- **Checklist:** [A phase 3](checklist-a-be.md#phase-3-operations-4-weeks) Fulfilment; [B phase 3](checklist-b-fe.md#phase-3-operations-4-weeks) Orders.

### Sprint 10 · Admin: catalogue, stock and content

- **API (5 days):**
  - Book create and edit (summary, price with dates, design, detail), shelves, featured books and publish scheduling. Each edit writes an audit row and an outbox message.
  - Picture upload to object storage, with renditions and the cover colours computed on upload.
  - Receiving and adjustments with reason codes, and the shortage answer that lists affected order lines.
- **Web (3.5 days):** a book editor with the 412 "changed since you opened it" state, a price and stock panel, shelf order, featured picks, cover upload, and editors for policies and site settings.
- **Done when:** a new book is added, priced, stocked and published from the admin, and appears on the storefront through the webhook.
- **Checklist:** [A phase 1](checklist-a-be.md#phase-1-catalog-4-weeks) admin endpoints and [A phase 3](checklist-a-be.md#phase-3-operations-4-weeks) Inventory; [B phase 1](checklist-b-fe.md#phase-1-catalog-4-weeks) Admin.

### Sprint 11 · Refunds, returns, coupons, reports (M3)

- **API (5 days):** the refund cap as a conditional update, with its proof that one of two parallel refunds wins. Refunds by line net amount. A simple return flow with restocking. Coupon admin, a sales CSV, and customer data export and delete.
- **Web (3 days):** refund and return screens, coupons, the audit log viewer, the dead-letter list with requeue, and the coupon field at checkout.
- **Done when:** staff run a full day on staging from the admin screens alone.
- **Checklist:** [A phase 3](checklist-a-be.md#phase-3-operations-4-weeks) and [B phase 3](checklist-b-fe.md#phase-3-operations-4-weeks).

### Sprint 12 · Hardening and launch (M4)

- **Both (8 days):**
  - k6 on catalogue reads and a checkout rush.
  - `/security-review` on both repos, and `/code-review high` on the money paths.
  - Bot protection and a Content-Security-Policy on sign-in and checkout; Lighthouse CI and a bundle limit.
  - Production with secrets in a secrets manager, alerts and runbooks. Alerts cover outbox age, dead letters, invariant differences and reconciliation repairs.
  - A restore drill against the 5-minute and 1-hour targets.
  - A cut-over rehearsal that enters real opening stock, because the public store only says "in stock".
- **Done when:** every proof passes on the release candidate and the restore drill meets its targets.
- **Checklist:** [A phase 5](checklist-a-be.md#phase-5-hardening-before-launch) and [B phase 5](checklist-b-fe.md#phase-5-hardening-before-launch).

## Left out on purpose

- **Meilisearch and the search module.** The site filters about 70 books in the browser. Add it when the catalogue passes a few thousand titles.
- **Work and edition split, series, subject codes, ONIX and CSV import.** Add when a title gets a second format or a distributor feed arrives.
- **More than one warehouse, transfers, stock counts, purchase orders.** `warehouse_id` stays in the schema, so a second warehouse is data, not a redesign.
- **The Redis launch gate, the cache Redis, the read replica, a connection pooler, Kubernetes.** Postgres already prevents overselling. Add from the k6 numbers.
- **Also out:** price lists per channel, automatic promotions, multi-currency, step-up sign-in for large refunds, BullMQ, field-level encryption, feature flags, a post editor, and all of the guide's phase 4.

## Risks

1. **Sprints 6–8 are the likeliest to overrun**, because they hold the hardest logic. If they do, cut in this order: the returns flow (handle it by hand), coupons, customer accounts (guest checkout still works), reports. Never cut the proofs, webhook verification, reconciliation or the restore drill.
2. **The first-party Nest packages for outbox, idempotency, webhooks and locks are pre-1.0.** Pin exact versions and treat the guide's proofs as the gate.
3. **The payment gateway is VNPAY, but its details aren't confirmed.** The fake provider keeps sprints 6–8 moving. The real adapter needs VNPAY's notification signature, its cancel call or payment expiry, and its status query confirmed first.
4. **One developer means no second reviewer.** Use [the checklists' loop](checklist-a-be.md#the-loop-for-every-step) on every task: spec, failing test, implement, verify, then the `diff-reviewer` subagent.

## Before sprint 1

- Copy the Claude kit into both repos and commit it. The commands are in `claude-kit/README.md`, and the guide's [section 8](guide.md#8-how-the-work-is-done-the-claude-kit) says what each file is for.
- Confirm or change the assumed answers, then write them into the guide's section 7 and the web's open questions.
- Pick the payment gateway and the container host, and open their sandbox and staging accounts.
- Start Docker Desktop. It's installed but wasn't running on 2026-12-19, and Testcontainers needs it. Node 24.21 is already installed.
