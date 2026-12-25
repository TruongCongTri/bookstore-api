# A: Backend checklist (`bookstore-api`)

Use this to build `bookstore-api` from [guide.md](guide.md), one roadmap phase at a time. Every step the guide gives the API has a box here; the web app's steps are in [B: Frontend checklist](checklist-b-fe.md). Each box that adds behaviour goes through [the loop](#the-loop-for-every-step), which is the small-problem routine run one step at a time. Tick each box as you go. The links under each heading jump to the two tables below and to the part of the guide the steps come from.

## Kit

| Playbook section | File in the kit | How it loads |
| --- | --- | --- |
| Session rules | `CLAUDE.md`, from the kit's `api/` folder (it loads `AGENTS.md`), plus `/pair-session` | Every session / on command |
| Conventions for each area | `.claude/rules/`: `architecture.md`, `contracts.md`, `api.md`, `testing.md` | `architecture.md` every session; the others when Claude reads or edits a matching file |
| Spec for the current step | `SESSION.md`, kept out of git | Read by every workflow skill |
| Repo map + diagnosis | `/repo-map`, `/diagnose` | On command; edit tools removed for that turn |
| Failing test, or a baseline for performance work | `/repro-test`, `/baseline` | On command |
| Implementation | `/implement` | On command; uses your current effort |
| A whole module, one phase at a time | `/scaffold-feature` | On command |
| Verify + mutation check + edge cases | `/verify` | On command |
| Nest recipes: endpoints, data, auth, production setup, tests | `nestjs`, `nestjs-feature`, `nestjs-data`, `nestjs-auth`, `nestjs-production`, `nestjs-testing` in `.claude/skills/` | Automatic when relevant |
| Idempotent endpoints, webhooks, the outbox, rate limits, error mapping | `slice-patterns` skill | Automatic when relevant |
| Races, N+1 queries, missing indexes | `optimize-patterns` skill | Automatic when relevant |
| Debug a bug | `/debug` | On command or automatic |
| Diff review | `diff-reviewer` subagent (Opus, read-only) | Ask for it by name, or automatic |
| Branch and security review | `/code-review high`, `/security-review` | On command |

## Model and effort plan

| Step | Model · effort | Mode | Why |
| --- | --- | --- | --- |
| Before you start: decisions | None | — | The business owns these answers |
| Loop 1: spec | None | — | You own the spec |
| Loop 2: diagnose | Opus 5.5 · High | Plan | Reading unfamiliar code needs capability; High verifies its file:line claims |
| Loop 3: failing test | Opus 5.5 · High | Manual | The tests are the spec; they must fail for the right reason |
| Loop 4: implement routine work (config, CI, health, CRUD, admin endpoints, reports) | Opus 5.5 · Medium; Sonnet 5.5 · High for pure scaffolding | Manual | The plan is fixed, so a faster loop |
| Loop 4: implement money and stock (the four flows, auth, refunds, stock movements, the launch gate) | Opus 5.5 · High; add `ultrathink` when reasoning through two requests interleaving | Manual | Concurrency and money stay on High |
| Loop 5: verify | Opus 5.5 · High (`/verify`) | Manual | Finding gaps needs breadth |
| Loop 6: review | `diff-reviewer` (Opus · High, read-only); `/code-review high` on flow branches | — | Fresh eyes on a diff it didn't write |
| Phase 5: security review | Opus 5.5 · High (`/security-review`) | Manual | Breadth over speed |
| End of a phase: show the result | None | — | The summary is in your words |

Set them in the Claude Code panel: click the model name at the bottom of the prompt box for the model and the Effort row; the mode indicator sits next to it.

## The loop for every step

[Kit](#kit) · [Model plan](#model-and-effort-plan)

Start each working session with `/pair-session`, then take each box that adds behaviour through these steps.

1. **Spec, no AI.** Write `SESSION.md`: the box, the guide section it comes from, acceptance criteria as Given/When/Then (with status and error codes), constraints, done-when. Keep it out of git once per clone: `Add-Content -Path .git\info\exclude -Value "SESSION.md" -Encoding ascii`.
2. **Diagnose, Plan mode.** `/repo-map` once, then `/diagnose <the box>`: where it fits, which pattern to follow, two options with trade-offs. Open 1–2 of the cited files yourself, pick an option, and note it in the Log section of `SESSION.md`.
3. **Failing test, Manual mode.** `/repro-test <behaviour>`: one test per criterion, edge cases as separate `it()` blocks. Anything about concurrency or SQL runs on real Postgres (Testcontainers), never on mocks. Confirm it's red for the right reason, then `git commit -m "test: <step>"`. For performance work, run `/baseline` instead.
4. **Implement.** `/implement <option>`, then `git diff --stat`. Read every hunk:
   - the transaction's `tx` is used for every read and write inside it;
   - a conditional statement replaces any read-then-write;
   - no network call happens inside a transaction;
   - the error codes are the guide's;
   - the test file is untouched.
   
   When the tests are green, `git commit -m "feat: <step>"`.
5. **Verify.** `/verify`, or run `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:int` yourself (phase 0 adds `typecheck` and `test:int`). Mutation check by hand: remove the line `/verify` names, show red, `git restore <file>`, show green. Add 1–2 of the edge cases it lists.
6. **Review.** "Use the diff-reviewer subagent to review my changes." Flow branches also get `/code-review high`.
7. **Tick the box**, and add what you caught to the phase's **Fill in** line.

## Before you start

[Kit](#kit) · [Model plan: decisions, none](#model-and-effort-plan) · Guide: [1. Stack](guide.md#1-key-stack-decisions), [7. Open decisions](guide.md#7-open-decisions)

Decisions (write each answer into the guide's section 7):
- [ ] 1. Physical books only, or ebooks and audiobooks too (DRM or watermarking, download limits, different tax rules)
- [ ] 2. One country and currency, or several
- [ ] 3. Your own stock only, or a marketplace where third parties sell. This one changes the data model the most, so decide it now
- [ ] 4. Payment and shipping providers:
  - For each payment provider, confirm its webhook signature scheme (only Stripe's is built into `@nestjs/webhooks`).
  - For each payment method, confirm it has a cancel call, or an expiry shorter than the 15-minute reservation.
- [ ] 5. Hosting (AWS, GCP, or Vercel for the web app)
- [ ] 6. Existing ERP, WMS or store POS systems, and which one is the source of truth for stock
- [ ] 7. Drizzle through `@nestjs/drizzle` (the plan), or Prisma 7.10.x with a planned move to v8
- [ ] 8. Charge at checkout (the plan), or authorize at checkout and capture at shipment. Authorizations expire after about a week, which doesn't suit pre-orders or backorders

Kit and toolchain:
- [ ] Node 24.9 or later (Jest needs it to load Nest 12's ESM-only packages). `npm install`, then run `npm test` and `npm run test:e2e` once and note anything already red
- [ ] Nest skills current: `npx @nestjs/skills add --agent claude`
- [ ] Kit copied into the repo and committed: `CLAUDE.md`, `.claude/rules/`, `.claude/skills/` and `.claude/agents/` (the commands are in `claude-kit/README.md`, and [section 8 of the guide](guide.md#8-how-the-work-is-done-the-claude-kit) says what each file is for)
- [ ] Kit skills on in `/skills`, and Claude lists `diff-reviewer` when asked which subagents it can use
- [ ] Agreed with the web side ([B: Before you start](checklist-b-fe.md#before-you-start)):
  - where the OpenAPI spec is published;
  - the token endpoints the web app's backend calls;
  - the HMAC secret for `/api/revalidate`;
  - the error codes the UI must handle.

**Fill in:** Decisions 1–8: \_\_\_\_\_\_ · Tests already failing before I start: \_\_\_\_\_\_

- **Before:** "Before any code, I want to settle eight decisions; the marketplace one changes the data model the most." / "Trước khi code, em muốn chốt tám quyết định; câu hỏi về marketplace ảnh hưởng đến data model nhiều nhất."
- **During:** "For each payment method: can we cancel it at the provider, or does it expire within 15 minutes?" / "Với từng phương thức thanh toán: mình có hủy được ở phía provider không, hay nó tự hết hạn trong vòng 15 phút?"
- **After:** "The decisions are in the guide, so nothing open blocks phase 0." / "Các quyết định đã được ghi vào guide, nên không còn gì chặn phase 0."
- **If they ask** "Why Drizzle and not Prisma?": "The flows that move money and stock are conditional SQL: arithmetic in the WHERE, UPDATE … FROM over a CTE. Drizzle writes and type-checks that directly, it's Nest's first-party integration, and Prisma's latest tag is currently a v8 release candidate." / "Các luồng liên quan đến tiền và tồn kho là SQL có điều kiện: phép tính trong WHERE, UPDATE … FROM trên một CTE. Drizzle viết và kiểm tra kiểu trực tiếp được, đây là tích hợp chính chủ của Nest, còn tag latest của Prisma hiện đang trỏ tới bản RC của v8."

## Phase 0: Foundations (2 weeks)

[Kit](#kit) · [Model plan: routine, High for auth](#model-and-effort-plan) · Guide: [Architecture](guide.md#architecture-style), [Data model](guide.md#data-model-key-tables), [Redis](guide.md#redis-usage), [API conventions](guide.md#api-conventions), [Security](guide.md#security), [Observability](guide.md#observability), [Repo layout](guide.md#repo-layout), [Testing](guide.md#testing), [5. Infrastructure](guide.md#5-infrastructure-and-devops)

### Repo, layout and boundaries
- [ ] Node 24 pinned in `engines`, `.nvmrc` and the Docker base image
- [ ] Scripts: `typecheck` (`tsc --noEmit`), `test:int` (Testcontainers), `test:flows` (the flow proofs), `deps:check` (dependency-cruiser)
- [ ] Layout from the guide:
  - `src/main.ts`, `src/worker.ts`, `src/config/`, `src/common/`, `src/infra/`;
  - `src/modules/<module>/` with `store/`, `admin/`, `application/`, `domain/`, `infra/`;
  - `drizzle/`, and `test/` for integration tests, e2e tests and flow proofs.
  
  The sample `AppController` and `AppService` go when the first real module lands.
- [ ] dependency-cruiser rules: modules use each other only through exported services or events, and only a module's own code imports its Drizzle tables. It runs in CI separately from oxlint
- [x] Pre-1.0 first-party packages installed at exact versions (`npm install --save-exact`); read the changelog before every upgrade
- [ ] `docker-compose.yml` with:
  - Postgres;
  - the cache Redis (`allkeys-lru`);
  - the queue/state Redis (`noeviction` + AOF);
  - Meilisearch, MinIO, Mailpit, and a payment webhook forwarder.

### Config and secrets
- [x] `@nestjs/config`, validated at startup in `src/config/`: a missing or malformed variable stops the boot
- [x] Modules that read config in their options use `forRootAsync` with `ConfigService`, including `ObserveModule`
- [ ] Secrets come from a secrets manager everywhere except local development, including webhook signing secrets and provider API keys. `.env` is local only and never committed

### Database
- [x] `@nestjs/drizzle` with `drizzle-orm` pinned to the 0.45 line, and `pg`. Primary connection now; `withReplicas()` arrives in phase 1
- [x] Schema conventions:
  - UUIDv7 primary keys and `timestamptz` timestamps;
  - money as `bigint({ mode: 'number' })` minor units plus a `char(3)` ISO 4217 code, with the number of minor units taken from the currency (never a hard-coded 100);
  - a `version` column on every table admins edit.
- [x] Two database roles: one owns the migrations, and the app's role gets only the grants it needs
- [x] Migrations:
  - drizzle-kit writes them into `drizzle/`;
  - they run as a separate job before each deploy, never at app boot;
  - each sets `lock_timeout` (for example 5 s);
  - schema changes follow expand → migrate → contract;
  - check how drizzle-kit wraps a migration before writing any `CREATE INDEX CONCURRENTLY`.
- [x] Transaction helper that reruns the whole transaction up to 3 times, with jitter, on `40P01` (deadlock) and `40001` (serialization failure)
- [ ] Convention: a use case that spans modules passes `tx` to every service it calls, and a service never writes through its injected `db` inside one
- [x] Constraint violations mapped, not pre-checked: walk `error.cause` for `23505` (unique) and `23514` (check), and answer 409
- [ ] Idempotency records, refresh tokens and outbox messages live in Postgres, never Redis, so they get the same backups and point-in-time recovery as orders
- [x] Testcontainers Postgres and Redis for integration tests and flow proofs

### HTTP conventions (`src/common/`)
- [x] Route groups under `/v1`, each with its own guards and rate limits: `/v1/store/*` (storefront), `/v1/admin/*` (staff), `/v1/webhooks/*` (payment providers)
- [x] Global `ValidationPipe` with class-validator DTOs: whitelist, forbid unknown fields, transform; `@ValidateNested()` and `@Type()` on nested objects
- [x] Exception filter: RFC 9457 `problem+json` with machine-readable codes (Nest 12's `errorCode` option on `HttpException`). Unexpected errors get a generic 500, with details only in the logs
- [x] A request ID is taken from the request or generated, and passed through every call and log line
- [x] Helpers for cursor pagination, `filter[…]` and `sort`
- [x] `ETag`/`If-Match` helper for admin edits, built on the `version` column: 428 when `If-Match` is missing, 412 when it's stale
- [x] `@nestjs/swagger` with its plugin in `nest-cli.json`, emitting OpenAPI 3.0

### Observability and health
- [ ] Observe linked: run `npx @nestjs/observe link`, which writes the key pair into `.env` (never type the keys yourself). Production gets its own key pair through the secrets manager
- [x] `ObserveModule` options:
  - `enabled` only where keys exist;
  - no `'YOUR_APP_KEY'` placeholders (fake keys are sent and refused);
  - health routes in its ignore list.
- [x] `ConsoleLogger` with `json: true` and `redact` for passwords, tokens and personal data. One `Logger` per class with structured params; never put a secret inside the message text
- [x] `@nestjs/terminus` health checks:
  - `/health/live` checks the process only;
  - `/health/ready` checks Postgres and the queue/state Redis, but not the payment provider or Meilisearch;
  - both are `@Public()`, `@SkipThrottle()` and outside `/v1`;
  - a graceful-shutdown period makes readiness fail before connections close on `SIGTERM`.

### Runtime (`src/main.ts`, `src/worker.ts`)
- [x] `app.enableShutdownHooks()`
- [x] Keep-alive longer than the load balancer's idle timeout: `keepAliveTimeout` 65 s and `headersTimeout` 66 s against an AWS ALB's 60 s
- [ ] `NODE_ENV=production` in staging and production, so the first-party packages refuse in-memory stores at boot
- [x] `app.useSecurityHeaders()`. CORS stays off, so no browser origin can call the API
- [ ] The HTTP adapter trusts the load balancer, so per-IP limits see the client's address
- [ ] `src/worker.ts` uses `NestFactory.createApplicationContext()`, with no HTTP server and shutdown hooks on. Same image as the API, different command

### Identity and access
- [ ] Customer sign-in with `@nestjs/authentication`:
  - email and password, hashed with `PasswordHasher` (scrypt; about 128 MiB and 0.3 s per hash);
  - `needsRehash()` checked at sign-in;
  - OAuth sign-in.
- [ ] `UV_THREADPOOL_SIZE` and pod size chosen so a burst of sign-ins can't stall checkout
- [ ] Access tokens of about 10 minutes from `TokenService` (HS256, a secret of at least 32 bytes from the secrets manager)
- [ ] Refresh tokens: opaque, rotated on every use by `TokenService.refresh()`; reusing an old one revokes its whole chain. Stored in Postgres as hashes only
- [ ] Token endpoints the web app's backend calls server to server (sign-in, refresh, sign-out). A session is a refresh-token chain, and sign-out revokes it. The API sets no cookies
- [ ] Global auth guard, with `@Public()` on storefront reads, webhooks and health checks
- [ ] Staff sign in through company SSO (OIDC). MFA is enforced at the identity provider and checked in the token's `amr`/`acr` claims
- [ ] Roles skeleton: catalog manager, inventory clerk, customer service, finance, marketing, admin. Each maps to permission strings such as `orders:refund`
- [ ] `@nestjs/authorization` policies with `@Can()`. Confirm they can express conditional rules (refunds above an amount need finance) before adding CASL
- [ ] `@nestjs/throttler` with Redis storage:
  - registered after authentication, so it can count per account;
  - per-IP and per-account limits;
  - sign-in and checkout counters on the queue/state Redis, general per-route counters on the cache Redis.
- [ ] Bot protection on sign-in and checkout

### CI/CD and environments
- [ ] GitHub Actions runs, on every PR:
  - lint, typecheck, dependency-cruiser, unit and integration tests;
  - a migration check that fails when the schema changed without a committed migration;
  - the OpenAPI spec published as an artifact, with `oasdiff` failing on breaking changes;
  - image build, Trivy scan of dependencies and image, and an SBOM.
- [ ] Every merge deploys the API and worker containers (Kubernetes or ECS) to staging
- [ ] Managed Postgres with point-in-time recovery, behind a connection pooler (PgBouncer or RDS Proxy) in transaction mode
- [ ] Two managed Redis instances with the eviction policies above
- [ ] Environments go dev → staging → production. Staging is production-like and, once production exists, holds anonymized data. Feature flags through Unleash or GrowthBook

**Done when:** every merge deploys to staging.

**Fill in:** Staging URL: \_\_\_\_\_\_ · Observe linked: \_\_\_\_\_\_ · Rate limits (store / admin / webhooks / sign-in / checkout): \_\_\_\_\_\_ · What I caught in the diffs: 1.1, a table re-exported through a second file got past `entry-hides-infra`; compose published its ports on every interface; `reflect-metadata` and `source-map-support` stayed on caret ranges. 1.2, keep-alive connections held the process for up to 65 s after SIGTERM; `PORT = 4000` reached the decorator metadata as `Object`, so `PORT=4100` was refused; `abortOnError: false` changed nothing, under a comment that was wrong; a comment had Nest's shutdown order wrong (`onModuleDestroy` runs before the server closes); the log redaction missed the app's own secrets (`appSecret`, `DATABASE_URL` and their other names); `DATABASE_URL` refused a host with an underscore. 1.3, `casing: 'snake_case'` widened to `string` in `forRootAsync`'s factory; Testcontainers published every port, Ryuk's too, on all interfaces; a Node core error fails `instanceof Error` under Jest; `ALTER ROLE … PASSWORD` would have put the password in the server's statement log; a failing shutdown test left a request in flight, which crashed Jest before its teardown and left two containers; the README didn't say `/health/live` also fails in the grace period; `minorUnits()` follows CLDR, not ISO 4217 (IDR, HUF); the roles script left the app's role a CREATE granted to it directly, and changed passwords before refusing; readiness checks could hold every pool connection once the network stopped answering; the integration test files shared one database. 1.4, a bare `filter=1` beside `filter[ids]` was dropped without a 400; the test of another list's cursor also changed the sort, so it passed without the list check; a check that the cursor is spelled as we write it could change no answer; `BaseExceptionFilter` in `@UseFilters` made Nest warn at boot that it had no decorator metadata; the README said every path parameter is checked by its DTO, but one typed as a primitive is only converted (`abc` arrives as `NaN`); a path parameter typed as a number went unchecked; `filter[ids]`, a cursor's integers beyond Postgres's `integer` and a NUL in a cursor's text reached Postgres as a 500; query parameters and body fields named like members of `Object.prototype` (`valueOf`, `__proto__`) were dropped without a 400; the spec typed `status` and `limit` as `number`; `limit=0x10` and `1e1` passed as 16 and 10; a list without filters named `filter[nope]` as `filter`

- **Before:** "Foundations first: nothing gets built on top until every merge reaches staging by itself." / "Làm nền móng trước: chưa xây gì lên trên cho đến khi mỗi lần merge tự động lên staging."
- **During:** "One image, two processes: the API serves HTTP, and the worker runs the outbox, queues and scheduled jobs." / "Một image, hai process: API phục vụ HTTP, còn worker chạy outbox, queue và các job định kỳ."
- **After:** "Staging deploys on merge, health checks pass, logs are JSON and traces show up in Observe." / "Staging tự deploy khi merge, health check pass, log ở dạng JSON và trace đã hiện trong Observe."
- **If they ask** "Why a modular monolith and not microservices?": "One codebase is cheaper to change while the business rules are still moving. dependency-cruiser enforces the module boundaries in CI, so a module can be split out later when there's a real reason." / "Một codebase thì rẻ hơn để thay đổi khi nghiệp vụ còn đang thay đổi. dependency-cruiser giữ ranh giới giữa các module trong CI, nên sau này có lý do thật sự thì tách một module ra được."
- **If they ask** "Why does the API set no cookies?": "It accepts bearer tokens only, so CSRF doesn't apply and CORS stays closed. The web app's backend keeps the tokens and sets its own cookies." / "API chỉ nhận bearer token, nên CSRF không áp dụng và CORS đóng hoàn toàn. Backend của web app giữ token và tự đặt cookie của nó."

## Phase 1: Catalog (4 weeks)

[Kit](#kit) · [Model plan: High for the outbox, Medium for CRUD](#model-and-effort-plan) · Guide: [2. Business areas](guide.md#2-what-the-system-covers-business-areas), [Modules](guide.md#modules), [Data model](guide.md#data-model-key-tables), [4. Outbox](guide.md#4-outbox-pattern-reliable-events), [Redis](guide.md#redis-usage), [Pages and rendering](guide.md#pages-and-rendering)

### Flow 4: Outbox and worker (first needed here, for search and page refreshes)

Always true: a message exists if and only if its transaction committed, and each effect happens once even though delivery is at least once.

- [ ] `@nestjs/outbox` (exact version) with its Postgres store; its tables (messages, dead letters, consumer inbox) created by migration
- [ ] Messages are written inside the business transaction: `outbox.add(tx, { topic, key, payload })`. A plain database handle raises `OutboxTransactionRequiredError`
- [ ] Keys:
  - `order:<id>` for checkout and payment messages, never an edition key (it would make every checkout for a hot title wait in line);
  - `edition:<id>` for catalog edits;
  - no key for messages that need no ordering, such as "availability changed".
- [ ] Thin payloads: IDs and the aggregate's version. Consumers load the current state from the primary (never the replica) and skip events older than what they've applied
- [ ] The relay runs only in the worker. The API turns it off with `relay: { enabled: false }`, a real boolean, not an environment string
- [ ] Handlers use `@OnOutboxMessage(topic, { consumer })` with the consumer inbox on. Database writes happen inside `ctx.processInTransaction(tx, …)`
- [ ] Attempts and backoff set for each consumer; `NonRetryableMessageError` sends a poison message straight to the dead letters
- [ ] Dead letters:
  - admin endpoints over `OutboxDeadLetters` to list, requeue, and purge once reviewed (the screen is in [B, phase 3](checklist-b-fe.md#phase-3-operations-4-weeks));
  - the first one raises an alert.
- [ ] Inbox prune scheduled, keeping 14 days
- [ ] On shutdown, the worker stops claiming messages and finishes the handlers it's running
- [ ] Metrics:
  - age of the oldest unpublished message (alert above 1 minute);
  - dead letters (alert above 0);
  - handler failures per consumer;
  - duplicates skipped by the inbox.
- [ ] Proof:
  - Kill the worker between a handler and its delete; the effect still happens once.
  - One key's messages are handled in order.
  - A poison message lands in the dead letters and raises an alert.
  - Three workers never publish the same message at the same time.

### Worker jobs
- [ ] `@nestjs/bullmq` in the worker on the queue/state Redis, with `ObserveModule` imported before `BullModule`. Every job sets `attempts`, `backoff`, `removeOnComplete` and `removeOnFail`
- [ ] `@nestjs/schedule` for `@Cron` jobs, plus `@nestjs/locks` with its Redis store on the queue/state Redis, so each scheduled job runs on one instance

### Catalog module
- [ ] Tables: `works`, `editions` (unique `isbn13`, `work_id`, `format`, `status`, `pub_date`), `contributors`, `edition_contributors` (role, sequence), `series`, `work_series` (position), `publishers`, `imprints`, `subjects`, `media_assets`
- [ ] Work and edition kept apart:
  - The work holds the title, contributors, series and subjects.
  - The edition holds the ISBN-13, format (hardcover, paperback, ebook, audiobook), publisher and imprint, publication date, pages, shipping weight, language and cover.
- [ ] Contributors have roles (author, translator, illustrator, editor) and a display order; series have a reading position; subjects use BISAC/Thema codes plus your own merchandising categories
- [ ] ISBN-13 check digit validated at the boundary; a duplicate ISBN answers 409
- [ ] Slugs for editions, works, authors, series and publishers, plus category paths, so the web app has one canonical URL per page
- [ ] Store endpoints, `@Public()` and read from the replica through `withReplicas()`:
  - book page by slug, and a work page grouping its formats;
  - author, series, category and publisher pages;
  - cursor pagination with filters and sort.
- [ ] Book page data split in two: cacheable edition data, and a live price-and-availability endpoint (wired to price lists and stock in phase 2)
- [ ] A cursor-paged list of public slugs with `updated_at`, for the sitemap
- [ ] Admin endpoints:
  - works and editions, contributors and series, SEO fields, publish scheduling;
  - every edit requires `If-Match`;
  - every edit writes an audit row and an outbox message keyed `edition:<id>` in the same transaction.
- [ ] Scheduled publishing: a job on one instance publishes whatever is due
- [ ] Cover upload to object storage (MinIO locally; check `@nestjs/storage` first, as `AGENTS.md` asks), recorded in `media_assets` and served through an image CDN
- [ ] CSV import as a BullMQ job that produces a per-row validation report, with a `jobId` derived from the upload
- [ ] Content module: home-page sections and curated lists (staff picks, award winners). Publishing them refreshes the home page

### Search module
- [ ] `SearchPort` interface with a Meilisearch adapter (OpenSearch can replace it later)
- [ ] Index settings: typo tolerance; filters on author, format, language and price; sorting
- [ ] Indexer consumer: upsert by edition ID, and skip events older than the indexed version
- [ ] Full reindex as a BullMQ job. When a handler starts it, its `jobId` is the outbox message ID, so a retried handler doesn't queue it twice
- [ ] `/v1/store/search` with filters, plus autocomplete

### Cache and page refreshes
- [ ] Cache Redis holds edition details, category trees and best-seller lists, under versioned keys with a short TTL, cleared by outbox handlers
- [ ] Revalidation consumer calls the web app's `/api/revalidate` with the affected tags (`edition:{id}`, …), signed with an HMAC; repeating the call does no harm

### Seed and speed
- [ ] 10k-title seed fixture in `drizzle/`
- [ ] `/baseline` on the catalog endpoints, then indexes for their filters and sorts until `EXPLAIN (ANALYZE, BUFFERS)` shows index scans

**Done when:** the 10k-title seed loads fast, and search finds a title edited a moment ago. The web app's Lighthouse score of 90 or more is checked in [B, phase 1](checklist-b-fe.md#phase-1-catalog-4-weeks).

**Fill in:** Seed load time: \_\_\_\_\_\_ · Catalog p95 before → after indexes: \_\_\_\_\_\_ · Outbox proofs: \_\_\_\_\_\_

- **Before:** "Catalog first, because everything else hangs off an edition." / "Làm catalog trước, vì mọi thứ khác đều dựa trên edition."
- **During:** "A work is the book; an edition is what we sell: one ISBN, one format, one price." / "Work là cuốn sách; edition là thứ mình bán: một ISBN, một định dạng, một giá."
- **After:** "10k titles are seeded, and an edit reaches search and the book page through the outbox." / "Đã seed 10 nghìn đầu sách, và một chỉnh sửa đi tới search và trang sách thông qua outbox."
- **If they ask** "Why an outbox instead of updating Meilisearch in the request?": "The index must change if and only if the edit committed. Writing the message in the same transaction makes that atomic. The worker delivers it at least once, and the indexer upserts by edition ID and skips older versions, so a duplicate does no harm." / "Index chỉ được đổi khi và chỉ khi chỉnh sửa đã commit. Ghi message trong cùng transaction thì việc đó là nguyên tử. Worker giao ít nhất một lần, còn indexer upsert theo edition ID và bỏ qua phiên bản cũ hơn, nên nhận trùng cũng không sao."

## Phase 2: Commerce core (5 weeks)

[Kit](#kit) · [Model plan: High for the flows](#model-and-effort-plan) · Guide: [Flows that must be correct](guide.md#flows-that-must-be-correct), [Ground rules](guide.md#ground-rules-for-all-four), [1. Stock reservation](guide.md#1-stock-reservation-prevents-overselling), [2. Checkout and payment](guide.md#2-checkout-and-payment), [3. Order state machine](guide.md#3-order-state-machine)

### Ground rules (check every diff in this phase against them)
- [ ] Every invariant is a constraint or one conditional statement; nothing reads, checks in TypeScript, then writes
- [ ] Transactions are short: nothing inside one awaits the payment provider, Redis, Meilisearch or email
- [ ] `tx` is passed explicitly to every service a use case calls
- [ ] Rows are locked in a fixed order: lines sorted by edition ID, then warehouse ID
- [ ] Every state change writes its row, its history or audit row, and its outbox message in one transaction
- [ ] Every call to the payment provider carries an idempotency key made from our own payment or refund ID
- [ ] Race tests run against real Postgres

### Pricing and cart
- [ ] `price_lists` per channel and currency; `prices` (`amount_minor`, `currency`, `starts_at`/`ends_at`) for scheduled prices
- [ ] `coupons` (`max_redemptions`, `redeemed`) and `coupon_redemptions`, with `UNIQUE (coupon_id, customer_id)` for once-per-customer codes
- [ ] Totals calculation in the `pricing` module (prices, coupons, tax and shipping, in minor units), unit-tested
- [ ] Tax rates, and shipping zones and rates, applied at checkout
- [ ] Order-level discounts split across lines by largest remainder, so the shares add up exactly; unit-tested
- [ ] `carts` in Postgres (`status` `open` or `checked_out`), cached in the cache Redis, with guest carts
- [ ] The live price-and-availability endpoint from phase 1 now reads price lists and stock (available = `on_hand - reserved`)

### Flow 1: Stock reservation

Always true: for every stock level, `0 <= reserved <= on_hand`, and `reserved` equals the sum of its `held` and `committed` reservations.

- [ ] `warehouses`, and `stock_levels` (`on_hand`, `reserved`, `version`) with `UNIQUE (edition_id, warehouse_id)`, `CHECK (on_hand >= 0)` and `CHECK (reserved >= 0 AND reserved <= on_hand)`
- [ ] `reservations` (`status`, `qty`, `expires_at`). Status goes `held` → `committed` → `fulfilled`, or `held`/`committed` → `released`
- [ ] `stock_movements` is append-only:
  - the app's role has no `UPDATE` or `DELETE` grant on it;
  - `on_hand` changes only in the same transaction as a movement;
  - a correction is a new movement with a reason code.
- [ ] A sourcing order of warehouses for each edition
- [ ] Reserve inside the checkout transaction, with the lines sorted, using the conditional update `UPDATE stock_levels SET reserved = reserved + $qty WHERE … AND on_hand - reserved >= $qty RETURNING id` ([SQL](guide.md#1-stock-reservation-prevents-overselling)):
  - each line comes from one warehouse, the first in the sourcing order that covers the whole quantity;
  - no row returned means try the next warehouse.
- [ ] When no warehouse can cover a line, roll back the whole transaction and answer 409 `out_of_stock`, naming the lines
- [ ] In the same transaction:
  - insert the `reservations` row (`held`, `expires_at` 15 minutes ahead);
  - write the outbox message `reservation.expire` with `availableAt` set to `expires_at`. Not a BullMQ delayed job: one added after the commit is lost if the process dies first.
- [ ] Ebook and audiobook lines reserve nothing
- [ ] Release routine ([SQL](guide.md#1-stock-reservation-prevents-overselling)):
  1. Outside any transaction, cancel the payment at the provider (`PaymentProvider.cancel()`).
  2. If the provider confirms the cancel, or no payment was ever created, release in one transaction:
     - `UPDATE orders SET status = 'expired' … WHERE id = $order_id AND status = 'pending_payment'`. No row means it was paid, cancelled or put on hold in the meantime, so stop;
     - run the release CTE (reservations `held` → `released`, `reserved` reduced per edition and warehouse);
     - give back held coupon redemptions;
     - write the history, audit and outbox rows.
- [ ] If the provider says the payment succeeded, don't release; the webhook's handler marks the order paid
- [ ] If the payment is still processing (a bank transfer or QR payment in flight), extend `expires_at` and check again, up to the payment method's own expiry
- [ ] A payment method that can't be cancelled at the provider must expire before the reservation does (for example a QR code valid for less than 15 minutes)
- [ ] Cancelling an unpaid order (customer or staff) runs the same routine and ends in `cancelled`
- [ ] Sweeper every minute on one instance (`@Cron` with `@OnOneInstance` and `@WithoutOverlapping`):
  - finds orders still `pending_payment` more than 2 minutes past `expires_at`;
  - handles every overdue row on each run, so a missed run loses nothing.
- [ ] Commit, in the transaction that marks the order paid: `held` → `committed`, `expires_at` cleared, `on_hand` unchanged (the book is still on the shelf)
- [ ] Cancel after payment, before shipping: `committed` → `released`, `reserved` goes down, then the refund rule in flow 3 runs
- [ ] Invariant check every hour on one instance:
  - compares `reserved` with the sum of open reservations, and `on_hand` with the sum of movements;
  - any difference is a bug, so it pages someone.
- [ ] Launch gate for editions flagged hot:
  - a Lua script on the queue/state Redis takes copies from a per-edition count only if enough remain;
  - everyone else gets 409 `sold_out` before reaching Postgres.
- [ ] Launch gate bookkeeping:
  - copies go back to the count when the conditional update then fails, and on every release and expiry;
  - a job resets each count from Postgres (`on_hand - reserved`) every 30 seconds;
  - when Redis is unreachable, skip the gate (fail open). Postgres still prevents overselling.
- [ ] Per-customer launch limit (for example 2 copies per edition), with the same conditional update on a per-customer counter, if you want it
- [ ] Metrics: reservations expired unpaid, gate rejections, deadlock retries, invariant differences (alert on any)
- [ ] Proof: 100 parallel checkouts for 10 copies give exactly 10 orders, `reserved = 10` and no constraint errors. Repeat it:
  - with two warehouses;
  - with multi-line carts listing the same titles in opposite orders;
  - with the gate on.
- [ ] Proof: fire the expiry and the payment webhook for the same order at the same moment, 50 times. Every order ends in exactly one consistent state:
  - paid, with its stock committed; or
  - expired, with its stock released and the payment refunded.
- [ ] Proof: the invariant check passes after every concurrency test

### Flow 2: Checkout and payment

Always true: one `Idempotency-Key` creates at most one order and one payment; an order is marked paid only on payment state the API has checked itself; every successful charge ends as a paid order or a refund.

- [ ] `PaymentProvider` port with create, cancel, status, refund and settlement-report calls:
  - adapters for the chosen providers (Stripe, Opn, 2C2P/PromptPay);
  - a fake provider for tests that counts its calls.
- [ ] `POST /v1/store/checkout` with `@nestjs/idempotency`'s `@Idempotent({ required: true })` (exact version). Keys are scoped to the customer, or to the cart for a guest
- [ ] Protocol answers:
  - 400 `IDEMPOTENCY_KEY_REQUIRED` for a missing key;
  - 422 `IDEMPOTENCY_KEY_REUSED` for the same key with a different body;
  - 409 `IDEMPOTENCY_KEY_IN_USE` with `Retry-After` while the first request is still running;
  - a finished request replayed with `Idempotent-Replayed: true`.
- [ ] Postgres idempotency store (the `idempotency_keys` table) written from the docs' recipe, keeping records 24 hours; the package's `idempotencyStoreContract` tests pass against it
- [ ] `orders` has `UNIQUE (cart_id, checkout_key)`, so a retry that gets past the package finds the existing order and resumes
- [ ] The cart is converted with `UPDATE carts SET status = 'checked_out' WHERE id = $cart_id AND status = 'open'`:
  - a second tab gets 409 `cart_already_checked_out` with the existing order's ID;
  - the cart reopens if that order expires or is cancelled.
- [ ] Transaction 1, part 1: price the cart again on the server (prices, promotions, coupons, tax, shipping). If the total differs from `expectedTotal`, answer 409 `price_changed` with the new totals
- [ ] Transaction 1, part 2: insert the order (`pending_payment`) and its `order_items`, copying titles, ISBNs, prices, discounts, tax, and each line's share of order discounts
- [ ] Transaction 1, part 3: reserve stock (flow 1), and hold coupons with `UPDATE coupons SET redeemed = redeemed + 1 WHERE id = $coupon_id AND redeemed < max_redemptions`
- [ ] Transaction 1, part 4: insert the `payments` row (`creating`, with the amount and currency from the order), plus the outbox messages `reservation.expire` (delayed) and `order.created`
- [ ] Step 2, outside any transaction: create the payment at the provider:
  - the payment ID is the provider's idempotency key;
  - our order and payment IDs go in its metadata;
  - the call runs through a `@nestjs/resilience` policy with a 10-second timeout and a circuit breaker;
  - the amount always comes from the order row.
- [ ] Transaction 2: store the provider's payment ID and the client secret or redirect URL, and move the payment to `requires_action`. Answer 201 with the order ID and the payment details
- [ ] If step 2 or transaction 2 fails, answer with a 5xx problem:
  - 502 for a provider error, 504 for a timeout, 503 with `Retry-After` while the circuit is open;
  - the order stays `pending_payment`;
  - a retry with the same key resumes at step 2.
- [ ] A "check now" endpoint for the return page: a server-to-server status request to the provider, applied through the webhook's handler. The browser's redirect is never trusted
- [ ] Webhook intake at `POST /v1/webhooks/payments/:provider`:
  - the app is created with `rawBody: true`;
  - `@nestjs/webhooks` (exact version) verifies the signature over the raw body and rejects stale timestamps;
  - the route has its own rate limit and body-size limit.
- [ ] Signature schemes:
  - Stripe's is built in;
  - Opn and 2C2P each need a custom `WebhookSignatureScheme`;
  - for a provider whose webhooks can't be verified, treat them only as a hint and fetch the payment from its API before acting.
- [ ] Bad signatures get 401, and a run of them raises an alert
- [ ] Each event is handled in one transaction (`processInTransaction`):
  - record the event ID; a duplicate is acknowledged with 200 and skipped;
  - store the raw payload in `payment_events` (unique on the provider's event ID);
  - apply the change and write the outbox messages;
  - answer well within the provider's timeout.
- [ ] Late, duplicate and out-of-order events: apply only transitions the state machine allows, and fetch the payment from the provider when an event disagrees with ours
- [ ] Before anything is marked paid, check that:
  - the amount and currency match the payment row;
  - our IDs are in the provider's metadata;
  - this is the order's current payment.
  
  Any mismatch puts the order `on_hold` and raises an alert.
- [ ] Mark paid, one transaction shared by the webhook, reconciliation and "check now": `UPDATE orders SET status = 'paid', payment_status = 'paid', paid_at = now(), version = version + 1 WHERE id = $order_id AND status = 'pending_payment'`
- [ ] One row updated: commit the reservations, confirm the coupon redemptions, mark the payment `succeeded`, and write history, audit and `order.paid`
- [ ] No row updated:
  - already paid by this payment: a duplicate, do nothing;
  - already paid by a different payment (the customer paid twice): refund this one automatically;
  - expired (a late payment): reserve every line again and mark it paid, or refund automatically, email the customer and count it;
  - cancelled: refund automatically.
- [ ] Reconciliation every 5 minutes on one instance: fetch from the provider the state of payments still `creating`, `requires_action` or `processing` after 10 minutes, and of refunds still `pending`, and pass it to the webhook's handler
- [ ] Each order reconciliation fixes means a webhook went missing, so count them. Alert when:
  - more than a handful turn up in an hour; or
  - a payment the provider shows as succeeded has gone 30 minutes without its order being paid.
- [ ] Daily: match the provider's settlement report against `payments` and `refunds` (amounts, fees, currencies), and send any differences to finance
- [ ] Proof: five parallel requests with one key create one order and make one provider call; the others get 409 or the replay. The same key with a different body gets 422
- [ ] Proof: make the provider call fail, then retry with the same key: one order, one payment. The same after killing the API between transaction 1 and the provider call
- [ ] Proof: two tabs, two keys, one cart give one order and one 409
- [ ] Proof, webhooks:
  - a valid signature marks the order paid once;
  - a tampered body gets 401;
  - the same event twice has one effect;
  - `succeeded` after expiry re-reserves or refunds;
  - a wrong amount holds the order;
  - out-of-order events end in the right state.
- [ ] Proof: with webhooks switched off, reconciliation alone gets every paid order to `paid`

### Flow 3: Order state machine
- [ ] Three independent state fields:
  - `orders.status`, the lifecycle;
  - `orders.payment_status`: `unpaid` → `paid` → `partially_refunded` → `refunded`;
  - `shipments.status`: `pending` → `packed` → `shipped` → `delivered` (or `returned`, `lost`).
  
  A refund in progress lives on its `refunds` row (`pending` → `succeeded` or `failed`), not on the order.
- [ ] `OrderStateMachine` in the `orders` module is the only writer of `status` and `payment_status`. Only that module imports the `orders` tables (the dependency-cruiser rule)
- [ ] The allowed transitions are data in code, copied from the [transition table](guide.md#3-order-state-machine). Anything else is rejected with 409 `invalid_transition`, and a unit test walks every status × event pair
- [ ] Each transition is one conditional update in the caller's transaction: `UPDATE orders … WHERE id = $order_id AND status = $from RETURNING version`. No row means another change got there first: reload the order and decide again (a cancel that loses to a payment becomes "cancel a paid order", which also refunds)
- [ ] The same transaction writes:
  - an `order_status_history` row (from, to, event, actor, reason);
  - an `audit_logs` row, whose actor is a staff member, the customer or `system:<job name>`;
  - an outbox message `order.<event>` keyed `order:<id>`.
- [ ] `audit_logs` table, partitioned by month
- [ ] Staff actions send `If-Match` with the order's version: 412 if it changed
- [ ] Refund cap:
  - `payments` has `captured_minor` and `refunded_minor`, with `CHECK (refunded_minor <= captured_minor)`;
  - a refund reserves its amount with `UPDATE payments SET refunded_minor = refunded_minor + $amount WHERE id = $payment_id AND refunded_minor + $amount <= captured_minor RETURNING refunded_minor`.
- [ ] The `refunds` row (`pending`) is inserted in the same transaction, and its ID is the provider's idempotency key. The provider is called after the commit
- [ ] The refund's webhook moves it to `succeeded`, or to `failed`, which gives the amount back with the reverse update. `payment_status` follows
- [ ] Cancelling some lines of a paid order is a line change, not an order transition: release those lines' reservations and refund their net amounts (after their share of order discounts, fixed at checkout)
- [ ] Proof: the transition test above
- [ ] Proof: a cancel and a payment webhook for the same order at once; exactly one wins, and the other decides again correctly
- [ ] Proof: two parallel partial refunds that together exceed the captured amount; exactly one succeeds
- [ ] Proof: one history row per transition

### Emails, customers and account
- [ ] `notifications` module, sending from the worker through outbox handlers: order confirmation, payment received, late-payment refund. Check `@nestjs/mail` first, as `AGENTS.md` asks; use Mailpit locally
- [ ] Each send is recorded in `notifications`, unique on (event ID, template):
  - the row's ID is the email provider's idempotency key where it supports one;
  - a retry finds the row and doesn't send again once it's marked sent.
- [ ] `customers` module: profiles and addresses, plus account endpoints for a customer's own orders, scoped to the owner in the query itself
- [ ] Sensitive personal data encrypted at the field level (envelope encryption, keys in a KMS)
- [ ] E2E test of the checkout flow with supertest

### Money-path monitoring
- [ ] Metrics: how long payment webhooks take to arrive; orders fixed by reconciliation; late payments; automatic refunds
- [ ] Observe production rule: "`POST /v1/store/checkout` calls the payment provider's create-payment endpoint at most once"

**Done when:** every flow proof in this phase passes in CI against real Postgres, the outbox proofs from phase 1 still pass, and reconciliation repairs a deliberately dropped webhook.

**Fill in:** 100 checkouts for 10 copies: \_\_\_\_\_\_ · Expiry vs webhook ×50: \_\_\_\_\_\_ · Dropped webhook repaired after: \_\_\_\_\_\_ · What I caught in the diffs: \_\_\_\_\_\_

- **Before:** "These four flows move money and stock, so each one starts with its proof test, red first." / "Bốn luồng này liên quan đến tiền và tồn kho, nên luồng nào cũng bắt đầu bằng proof test, đỏ trước."
- **During:** "This UPDATE succeeds only if on_hand minus reserved still covers the quantity. Postgres re-checks the WHERE against the newest version of the row, so two checkouts can't both take the last copy." / "Câu UPDATE này chỉ thành công khi on_hand trừ reserved vẫn đủ số lượng. Postgres kiểm tra lại WHERE trên phiên bản mới nhất của dòng, nên hai lượt checkout không thể cùng lấy cuốn cuối cùng."
- **After:** "100 parallel checkouts for 10 copies gave exactly 10 orders with reserved = 10, and reconciliation repaired the webhook we dropped." / "100 lượt checkout song song cho 10 cuốn cho ra đúng 10 đơn với reserved = 10, và reconciliation đã sửa được webhook mà mình cố tình làm rơi."
- **If they ask** "Why not SELECT … FOR UPDATE, or a Redis lock?": "A conditional UPDATE checks and writes in one statement under the default isolation level, holds the row lock only for that statement, and has the CHECK constraint behind it. A Redis lock adds a second system that can fail, and the database still has to be right." / "UPDATE có điều kiện vừa kiểm tra vừa ghi trong một câu lệnh ở mức isolation mặc định, chỉ giữ lock dòng trong câu lệnh đó, và có CHECK constraint làm chốt chặn. Lock bằng Redis thêm một hệ thống nữa có thể hỏng, mà database vẫn phải đúng."
- **If they ask** "What if the payment webhook and the expiry arrive together?": "Both start with the same conditional update on the order, WHERE status = 'pending_payment'. Whichever commits first wins, and the other updates no row. We also cancel at the provider before releasing stock, so a late success becomes a new reservation or an automatic refund." / "Cả hai đều bắt đầu bằng cùng một UPDATE có điều kiện trên đơn hàng, WHERE status = 'pending_payment'. Bên nào commit trước thì thắng, bên kia không cập nhật được dòng nào. Mình còn hủy ở phía provider trước khi trả hàng về kho, nên một thanh toán thành công muộn sẽ được giữ hàng lại hoặc hoàn tiền tự động."

## Phase 3: Operations (4 weeks)

[Kit](#kit) · [Model plan: High for refunds and stock, Medium for admin endpoints](#model-and-effort-plan) · Guide: [1. Stock reservation](guide.md#1-stock-reservation-prevents-overselling), [3. Order state machine](guide.md#3-order-state-machine), [Modules](guide.md#modules), [Security](guide.md#security), [Admin back-office](guide.md#admin-back-office-inside--web)

### Fulfilment and shipping
- [ ] `allocate`: every physical line assigned to a warehouse and a pick list
- [ ] `shipments`: split shipments, packing slips, and carrier labels and tracking through a carrier adapter
- [ ] When a shipment is confirmed as shipped, for each line:
  - `on_hand` and `reserved` both go down by the quantity;
  - the reservation becomes `fulfilled`;
  - a `stock_movements` row records it (type `shipment`, with the shipment's ID).
- [ ] The order's status follows its shipments: `partially_shipped`, then `shipped` once every physical line has shipped, then `delivered` once every shipment is delivered
- [ ] Return-window job on one instance: `delivered` → `completed`
- [ ] Hold and release:
  - staff (or a risk signal) can put a `paid` or `allocated` order `on_hold`;
  - staff release it, with a reason, back to the status it came from.

### Returns and refunds
- [ ] `returns` module: `requested` → `approved` → `received` → `inspected` → `closed`
- [ ] Items inspected as sellable are restocked with a `stock_movements` row; their refunds follow the refund rule, by each line's net amount
- [ ] Admin refund endpoint:
  - takes an `Idempotency-Key` and needs `orders:refund`;
  - above the finance threshold, it also needs the finance role and a fresh sign-in (a recent `auth_time` after a `max_age=0` round trip to the identity provider).
- [ ] Staff cancel a `paid`, `allocated` or `on_hold` order: stock released, full refund
- [ ] Manual orders (for example taken by phone), with an `Idempotency-Key`

### Inventory operations
- [ ] Adjustments with reason codes, each one a new movement
- [ ] Shortages: an adjustment that would drop `on_hand` below `reserved` is rejected by the check. The answer lists the affected order lines, which staff move to another warehouse or cancel before posting the count
- [ ] Transfers between warehouses, stock counts, low-stock alerts

### Purchasing
- [ ] Suppliers, purchase orders to distributors, and receiving stock (a `receiving` movement)

### Promotions
- [ ] `promotions`: automatic deals (such as 3-for-2 on a category) and the rules for which deals can combine. Admin endpoints for promotions and coupons
- [ ] Unit tests for promotion stacking

### Audit, reports, customers and settings
- [ ] Every admin change writes `audit_logs`; a job creates next month's partition ahead of time; an endpoint backs the audit log viewer
- [ ] `reporting` on the read replica:
  - sales by title, author, publisher and format;
  - sell-through, stock value, return rate;
  - CSV export as a BullMQ job.
- [ ] Customer profiles and staff notes
- [ ] Endpoints to export and delete a customer's data, for privacy laws such as PDPA and GDPR
- [ ] Settings endpoints: users and roles (a role change needs a fresh sign-in), tax, shipping zones and rates, payment methods

**Done when:** staff can run a full day without touching the database.

**Fill in:** Tasks staff still needed the database for: \_\_\_\_\_\_ · Refund and shipment proofs: \_\_\_\_\_\_

- **Before:** "Operations: the goal is that staff never need the database to get through a day." / "Vận hành: mục tiêu là nhân viên không cần đụng database trong cả ngày làm việc."
- **During:** "Stock leaves on_hand only when the shipment ships, with a movement row, so a stock count matches the shelf." / "Hàng chỉ bị trừ khỏi on_hand khi lô hàng thực sự được gửi đi, kèm một dòng movement, nên kiểm kê khớp với kệ."
- **After:** "Two staff refunding the same order at once can't go over what was paid, because the cap is in SQL." / "Hai nhân viên cùng hoàn tiền một đơn cùng lúc cũng không vượt quá số đã thanh toán, vì giới hạn nằm trong SQL."
- **If they ask** "Why three status fields on an order?": "One status can't say 'delivered and partly refunded' or 'partly shipped'. The lifecycle, the payment and the shipments change independently, and one OrderStateMachine is the only writer of the order's two fields." / "Một trạng thái không thể diễn tả 'đã giao và hoàn tiền một phần' hay 'mới gửi một phần'. Vòng đời, thanh toán và vận chuyển thay đổi độc lập, và chỉ một OrderStateMachine được ghi hai trường trạng thái của đơn hàng."

## Phase 4: Growth (ongoing)

[Kit](#kit) · [Model plan: Medium; High for pre-orders and download URLs](#model-and-effort-plan) · Guide: [6. Roadmap](guide.md#6-phased-roadmap), [2. Business areas](guide.md#2-what-the-system-covers-business-areas)

- [ ] Reviews, with moderation
- [ ] Wishlists
- [ ] "Readers also bought"
- [ ] Ebooks and audiobooks:
  - signed download URLs with download limits, and optional watermarking;
  - digital-only orders go `paid` → `completed` when their entitlements are issued;
  - their own tax rules.
- [ ] Pre-orders tied to release dates. They reserve against a per-edition pre-order allowance with the same conditional update as stock
- [ ] Backorders
- [ ] ONIX feeds, imported as BullMQ jobs
- [ ] Loyalty
- [ ] Multi-currency: price lists per currency, with minor units per currency
- [ ] LINE or SMS notifications
- [ ] Analytics events carry the event ID, so the data warehouse can drop duplicates

**Done when:** not fixed; each item is done when it has been through the loop.

**Fill in:** Items shipped: \_\_\_\_\_\_

- **Before:** "Growth items are independent, so we pick them by business value." / "Các hạng mục tăng trưởng độc lập với nhau, nên mình chọn theo giá trị kinh doanh."
- **During:** "Pre-orders reuse the reservation's conditional update, against a per-edition pre-order allowance." / "Pre-order dùng lại UPDATE có điều kiện của phần giữ hàng, nhưng trên hạn mức pre-order của từng edition."
- **After:** "Each item went through the same loop: spec, failing test, implement, verify." / "Mỗi hạng mục đều đi qua cùng một vòng: đặc tả, test đỏ, triển khai, kiểm chứng."
- **If they ask** "What changes with ebooks?": "No stock to reserve, signed download URLs with limits, optional watermarking, different tax rules, and a digital-only order completes when its entitlements are issued." / "Không cần giữ hàng, link tải có chữ ký và giới hạn số lần tải, watermark tùy chọn, quy định thuế khác, và đơn chỉ có hàng số sẽ hoàn tất khi cấp quyền tải."

## Phase 5: Hardening (before launch)

Runs alongside phases 3–4.

[Kit](#kit) · [Model plan: High, security review](#model-and-effort-plan) · Guide: [Testing](guide.md#testing), [Security](guide.md#security), [5. Infrastructure](guide.md#5-infrastructure-and-devops), [6. Roadmap](guide.md#6-phased-roadmap)

- [ ] k6 load tests: catalog reads, and a simulated book-launch rush with the gate on
- [ ] Autoscaling: the API on CPU, the workers on queue depth
- [ ] Try `NodeAdapter` from `@nestjs/platform-node` (Nest 12.3+; the scaffold uses Express) against the k6 numbers. Keep it only if it's faster and the e2e tests pass on the same adapter
- [ ] Run the outbox proofs once through the connection pooler
- [ ] `/security-review` on the branch, and `/code-review high` on the money paths
- [ ] Penetration test
- [ ] Disaster recovery: targets of at most 5 minutes of data loss (RPO) and back online within 1 hour (RTO), proven by a restore drill
- [ ] Runbooks for:
  - dead letters and invariant differences;
  - reconciliation spikes;
  - an open circuit to the payment provider;
  - runs of bad webhook signatures;
  - secret rotation.
- [ ] Alerts on the service targets
- [ ] Webhook signing secrets and provider API keys rotated with an overlap period
- [ ] Every flow proof green on the release candidate

**Done when:** the launch checklist is signed off.

**Fill in:** k6 results (p95, errors): \_\_\_\_\_\_ · Restore drill (RPO / RTO): \_\_\_\_\_\_ · Penetration test findings: \_\_\_\_\_\_

- **Before:** "Hardening runs alongside phases 3 and 4, not after them." / "Hardening chạy song song với phase 3 và 4, không phải đợi xong mới làm."
- **During:** "k6 simulates a launch rush: the gate turns most buyers away before Postgres, and Postgres still decides who gets the last copies." / "k6 giả lập đợt mở bán: gate chặn phần lớn người mua trước khi tới Postgres, và Postgres vẫn quyết định ai lấy được những cuốn cuối cùng."
- **After:** "The launch checklist is signed off: load tests, penetration test, restore drill, runbooks and alerts." / "Launch checklist đã được ký duyệt: load test, pentest, diễn tập khôi phục, runbook và cảnh báo."
- **If they ask** "Is this production-ready?": "The money paths are proven by race tests on real Postgres, reconciliation repairs missed webhooks, invariants are checked every hour, and every alert has a runbook." / "Các luồng tiền đã được chứng minh bằng race test trên Postgres thật, reconciliation sửa các webhook bị lỡ, bất biến được kiểm tra mỗi giờ, và cảnh báo nào cũng có runbook."

## End of every phase: show the result

[Model plan: none](#model-and-effort-plan)

- [ ] Stop adding scope; open items move to the next phase's list
- [ ] `git log --oneline` for the phase, as a memory aid
- [ ] Run the phase's done-when check live
- [ ] Give the 60-second summary below

**Fill in:** What I built: \_\_\_\_\_\_ · Design choice and why: \_\_\_\_\_\_ · Evidence: \_\_\_\_\_\_ · Trade-off: \_\_\_\_\_\_ · Next step: \_\_\_\_\_\_

- **Before:** "Let me stop here and show what this phase delivered." / "Em dừng ở đây và trình bày phase này đã làm được gì ạ."
- **During (the summary):** "In phase \[N\] I built \[scope\]. I chose \[option\] because \[reason\]. Evidence: \[proofs\] went from red to green against real Postgres, typecheck and lint are clean, and the mutation check shows the tests guard the logic. Trade-off: \[x\]. Next: \[y\]. The AI wrote most of the code; I owned the spec, the design choices and the review, and corrected it at \[catch\]." / "Ở phase \[N\] em đã làm \[phạm vi\]. Em chọn \[hướng\] vì \[lý do\]. Bằng chứng: \[các proof\] chuyển từ đỏ sang xanh trên Postgres thật, typecheck và lint sạch, và thử phá logic cho thấy test thật sự bảo vệ nó. Đánh đổi: \[x\]. Bước tiếp theo: \[y\]. AI viết phần lớn code; em chịu trách nhiệm đặc tả, lựa chọn thiết kế và review, và đã sửa nó ở \[lỗi bắt được\]."
- **If unfinished:** "I didn't get to \[X\]. Next I'd do \[steps\], and prove it with \[test\]." / "Em chưa kịp làm \[X\]. Tiếp theo em sẽ \[các bước\], và chứng minh bằng \[test\]."

## After launch

[Kit](#kit)

- [ ] Watch Observe for errors, slow endpoints and broken production rules. For agent questions about production, add its MCP server (Pro plan and above): `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`
- [ ] Every day: dead letters at 0, invariant differences at 0, reconciliation counts and settlement differences reviewed
- [ ] Restore drill every quarter
- [ ] Before upgrading any pre-1.0 first-party package: read its changelog, then run every flow proof
- [ ] Move to Drizzle v1 once it's final
- [ ] Move tokens to ES256 with a JWKS endpoint once another service must verify them; add an OpenTelemetry exporter if a company collector must receive traces
- [ ] Move to Node 26 before Node 24's end of life on 2028-04-30
- [ ] After each phase, write down where the AI went wrong and what to change in the kit, then update the skills

**Fill in:** AI mistakes I caught: \_\_\_\_\_\_ · Kit changes: \_\_\_\_\_\_
