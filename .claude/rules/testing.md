---
paths:
  - "**/*.spec.ts"
  - "test/**"
  - "load-tests/**"
---

# Testing rules (API)

## General
- Name tests after the behavior, e.g. "creates one order when five requests arrive with the same Idempotency-Key".
- Test through public surfaces (a use case, HTTP), not private internals.
- Never mock the unit under test. Never weaken an assertion to make a test pass. Leave no `.only` or `.skip` behind.
- Use fake timers and an injected clock for time-dependent logic: expiry, reconciliation, rate windows.
- Jest is the runner, and the project is CommonJS: `jest.fn()`, not `vi.fn()`.

## Levels
- Unit (`src/**/*.spec.ts`, `npm test`): totals and promotion stacking, the split of discounts across lines, the order state machine (every status and event pair), mappers, the exception filter, and use cases with a stubbed repository. Coverage at least 80% on `src/modules` and `src/common`.
- Integration (`npm run test:int`; supertest, Testcontainers Postgres and Redis, the real migrations): happy path, 400 / 404 / 409, pagination boundaries, and an exact response-shape check against the generated OpenAPI schema.
- Flow proofs (`npm run test:flows`): every proof the guide lists under "Flows that must be correct". They are the gate for the money and stock paths, and for upgrading a pre-1.0 package.
- E2E (`npm run test:e2e`): the checkout flow through HTTP.

## Concurrency
- Test races against real Postgres with parallel requests (`Promise.all`), never with mocks. Run the stock invariant check after each.
- The fake payment provider counts its calls, so a proof can assert "one provider call".
- One database per test file, and `afterAll(() => app.close())`.

## Measuring
- For `/baseline`: count queries with Drizzle's query logger (`logQuery`), and read plans with `EXPLAIN (ANALYZE, BUFFERS)`.

## Load, stress and peak (k6)
- Every script has thresholds that fail the run, e.g. `http_req_duration: ['p(95)<300']` and `http_req_failed: ['rate<0.01']`.
- Seed a realistic data volume before running: the guide's 10k-title fixture.
- Profiles:
  - Load: ramp to the expected number of virtual users, hold 5 minutes.
  - Stress: step up until thresholds breach; report the breaking point.
  - Peak, the book-launch rush: spike to about 10x in 10 seconds, hold 1 minute, drop back. Errors must return below 1% within 1 minute, and stock is never oversold.
- Default targets, until real numbers are given: load at 50 virtual users with p95 < 300 ms and errors < 1%; stress stepping from 50 to 400; peak from 10 to 500.
- Run against a production build (`npm run build`, `npm run start:prod`), never watch mode.
- Print p50 / p95 / p99, requests per second and error rate for each scenario.
