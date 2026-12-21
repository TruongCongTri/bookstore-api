# Execution guide: each step, its prompts and its commands

Written on 2026-12-20 from the [sprint plan](sprint-plan.md), the [guide](guide.md), checklists [A](checklist-a-be.md) and [B](checklist-b-fe.md), and the Claude kit, as they stood that day. It covers both repos; from `bookstore-web` it's at `../bookstore-api/docs/execution-guide.md`.

The sprint plan gives the order, the guide the design and the checklists the boxes. This file is how to carry them out. It splits each sprint into steps of half a day to three days, and says for each step what it covers, what goes into `SESSION.md`, what to type into Claude Code, which commands to run, and how you know it's done. The guide decides: where this file disagrees with it, fix this file.

Contents: [1. How to use this guide](#1-how-to-use-this-guide) · [2. Setup, before sprint 1](#2-setup-before-sprint-1) · [3. The loop for every step](#3-the-loop-for-every-step) · [4. Other routines](#4-other-routines) · [5. Commands](#5-commands) · [6. Where each module and feature is built](#6-where-each-module-and-feature-is-built) · [7. The sprints, step by step](#7-the-sprints-step-by-step) · [8. When something goes wrong](#8-when-something-goes-wrong)

## 1. How to use this guide

Each step is one branch, one `SESSION.md` and one run of [the loop](#3-the-loop-for-every-step). Its card has:

- **A line under the title:** how long the step should take, the effort to set before `/implement`, and `/code-review high` when the branch touches money, stock, sign-in or checkout.
- **Covers:** what gets built, and where its boxes are. "A0" means checklist A, phase 0; the quoted name is the subsection.
- **SESSION.md:** the acceptance criteria to start from. Add the rest from the boxes, with the status and error `code` of every answer.
- **Prompts:** what to type into the Claude Code panel, in order. The rest of the loop (`/implement`, `/verify`, the review, the merge) follows every card and isn't repeated.
- **Packages:** what the step adds. Claude asks before adding a dependency; these are the ones the plan already chose.
- **Commands:** what you run yourself in VS Code's terminal (PowerShell), beyond the loop's.
- **Done when:** the check that closes the step.
- **You:** what only you can do: accounts, decisions, approvals.

Within a repo, run the steps in their order. The API's and the web's steps in one sprint can interleave. Script names marked * don't exist yet: the step that adds a script picks its name and writes it into that repo's `CLAUDE.md`, under Commands.

What to set in the model picker, from the checklists' model plans:

| Loop step | Model and effort | Mode |
|---|---|---|
| Writing `SESSION.md` | None: you write the spec | |
| `/repo-map`, `/diagnose`, `/debug` | Opus 5.5; the skills set their own effort | Plan |
| `/repro-test`, `/baseline` | Opus 5.5; the skills set their own effort | Manual |
| `/implement` | Opus 5.5 at the card's effort: Medium for routine work; High for money, stock, sign-in, checkout, the outbox, caching and the contract. Sonnet 5.5 at High for pure scaffolding | Manual |
| `/verify` | Opus 5.5; the skill sets High | Manual |
| Review | Nothing: `diff-reviewer` runs on Opus at High by itself | |

A skill's effort may still be set after it finishes, so check the Effort row before `/implement`.

## 2. Setup, before sprint 1

#### 0.1 · Machine and repos
*30 minutes · you*

- Start Docker Desktop and keep it running: Testcontainers needs it from step 1.3. `docker info` answers once it's up.
- `node -v` must show 24.9 or later.
- Optional, to open pull requests from the terminal: `winget install GitHub.cli`, then `gh auth login`. Without it, open them on github.com.
- In `bookstore-api`: `npm install`, then `npm test` and `npm run test:e2e` once, and note anything already red. Update the Nest skills with `npx @nestjs/skills add --agent claude`, and commit what it changes.
- In `bookstore-web`: `npm install`, then `Copy-Item .env.example .env.local`. Every value in it is optional while the stand-in is in use.
- Boxes: A "Before you start", kit and toolchain.

#### 0.2 · Decisions
*Half a day · you decide; Claude writes them in*

- Confirm or change each of the sprint plan's [answers to the open decisions](sprint-plan.md#answers-to-the-open-decisions). Pick the payment gateway and the container host, and open their sandbox and staging accounts.
- In `bookstore-api`, in Manual mode so that you approve each edit:

```text
Write these decisions into docs/guide.md section 7, the sprint plan's assumed answers and the matching open questions in ../bookstore-web/docs/api.md: <your answers, one per line>
```

- Commit the docs in each repo: `git commit -am "docs: record the decisions"`.
- Boxes: A and B "Before you start", the decisions.

#### 0.3 · The kit
*10 minutes · you*

The kit has been in both repos since 2026-12-20 (`b2f6f7f` in the API, `d4ca212` in the web). In each repo:

- Keep `SESSION.md` out of git, once: `Add-Content -Path .git\info\exclude -Value "SESSION.md" -Encoding ascii`
- Open the folder in VS Code, then the Claude Code panel. `/memory` lists `CLAUDE.md`, `/skills` lists `scaffold-feature`, and `/agents` lists the project's `diff-reviewer`.
- Personal skills win over a project's skills of the same name. If `~/.claude/skills` has its own `baseline`, `optimize-patterns` or `slice-patterns`, those run instead of the kit's tailored ones. To use the kit's, from either repo: `foreach ($s in 'baseline','optimize-patterns','slice-patterns') { Copy-Item ..\claude-kit\.claude\skills\$s\SKILL.md $HOME\.claude\skills\$s\SKILL.md -Force }`
- Skip `/pair-session`: each `CLAUDE.md` already holds its rules, as the kit's README says. The checklists' loops still tell you to start with it.
- Boxes: A "Kit copied into the repo and committed", and A and B "Kit skills on in `/skills`".

#### 0.4 · Regression checks until step 1.7
*As needed*

Until Playwright is in the repo, the checks are the Puppeteer scripts in `probe-scripts`, the folder beside the repos; its `README.md` lists them. Against a production build:

```powershell
# in bookstore-web
$env:CIRCLE_NODE_TOTAL = "5"; npm run build
npx next start -p 3100
# in a second terminal
cd ..\probe-scripts\shot
npm install                  # once
node verify.mjs              # the 16-step flow
node hashes.mjs              # the home page's section addresses
```

`api-test.mjs`, one folder up, checks the site's own API routes and the webhook: `$env:BASE = "http://localhost:3100"; $env:SECRET = "<REVALIDATE_SECRET from .env.local>"; node api-test.mjs`.

## 3. The loop for every step

Everything here is typed in the Claude Code panel unless it's in a PowerShell block. Use one conversation per step: start a new one with the next step, since `SESSION.md` carries what a step needs.

**1. Start.** In the terminal, in the repo:

```powershell
git switch main; git pull
git switch -c s1.3-database                     # s<sprint>.<step>-<name>
Copy-Item ..\claude-kit\SESSION.md .\SESSION.md
```

Fill in `SESSION.md`: the task, the box, the sprint, the guide section, the type (build or fix, or optimize), the card's criteria as Given / When / Then lines with the status and `code` of each answer, the constraints, what's out of scope, and done-when. The spec is yours: no AI here. In your first step in each repo, run `/repo-map`; it's in the prompts of steps 1.1 and 1.6.

**2. Diagnose,** in Plan mode:

```text
/diagnose <the card's diagnose line>
```

It maps the flow with file:line for each claim, ranks the causes, gives two options and lists what it assumed. In the web, a proposal that uses one of Next's APIs should cite its page in `node_modules/next/dist/docs/`; in the API, Nest 12's installed types or the `nestjs` skills. Open one or two of the files it cites, choose an option, and write the choice and the reason into the Log in `SESSION.md`.

**3. Failing test,** in Manual mode:

```text
/repro-test <a behaviour from the card>
```

It must fail on an assertion, not on a compile error, a missing setting or a refused connection. Commit it, so the history shows the test came first:

```powershell
git add -A; git commit -m "test: <step>"
```

For an optimization, `/baseline <target>` takes this place, and its number goes into the Log. A card that names evidence instead of a test (tooling, CI, ported checks) shows that evidence at step 5.

**4. Implement.** Set the card's effort in the model picker, then:

```text
/implement option A
```

Run `git diff --stat` and read every hunk:
- API: inside a transaction, every read and write uses its `tx`; an invariant is a constraint or one conditional statement, never read, check, then write; no network call inside a transaction; the error codes are the guide's; the test file is untouched.
- Web: no API token reaches the browser; `"use client"` only on the leaves that need it; nothing server-side behind `NEXT_PUBLIC_`; no second copy of a contract type; what's cached, and under which tag, is the guide's; the test file is untouched.

When the test passes: `git add -A; git commit -m "feat: <step>"`.

**5. Verify:**

```text
/verify
```

It runs typecheck, lint, the target test and the full suite, reruns the baseline if there is one, and names the line that makes the change work. Check that line yourself: delete it, run the target test and watch it fail, `git restore <file>`, and watch it pass. Then cover one or two of the edge cases it lists:

```text
Add tests for edge cases 1 and 3 from /verify, beside the others
```

**6. Review.** The reviewer reads uncommitted changes unless it's told otherwise, and the loop has committed, so give it the branch:

```text
Use the diff-reviewer subagent to review this branch: git diff main...HEAD
```

Fix what it marks blocking (`Fix findings 1 and 2`), run `/verify` again if code changed, and commit.

**7. Docs and boxes.** The branch already holds the docs its change needs: in the API, the regenerated spec and any migration; in the web, `README.md`, and `docs/api.md` together with `lib/api/contracts.ts` and `lib/api/endpoints.ts` when the contract moved; in either, `CLAUDE.md`'s Commands when a script was added. Both checklists live in `bookstore-api/docs`: tick the step's boxes there, copy the Log's "Caught in the diff" into the phase's **Fill in** line, and commit (`git commit -am "docs: tick 4.4"`).

**8. Merge.** Before a repo has CI (the API until step 1.5, the web until 1.6):

```powershell
git switch main; git merge --ff-only s1.3-database; git push
git branch -d s1.3-database
```

Once it has CI, push the branch and open a pull request, so that CI runs:

```powershell
git push -u origin s1.3-database
gh pr create --fill                             # or open it on github.com
```

If the card says `/code-review high`, run it now: `/code-review high s1.3-database`. When CI is green, fast-forward `main`, and GitHub marks the pull request merged:

```powershell
git switch main; git pull; git merge --ff-only s1.3-database; git push
git branch -d s1.3-database; git push origin --delete s1.3-database
```

If `main` moved in the meantime, rebase first (`git switch s1.3-database; git rebase main; git push --force-with-lease`) and wait for CI again.

## 4. Other routines

**A new module or route: `/scaffold-feature`.** It plans first and stops. After you approve, it builds one phase, runs the checks and stops again.

```text
/scaffold-feature <the card's feature line>
go                           # once you've read the plan, the file tree and the contract
next                         # after each phase's checks pass
```

- In the API: P1 contract (DTOs, routes that throw `NotImplementedException` until P3, error codes, and the `docs/api.md` row for a storefront resource), P2 schema (tables, constraints, an index per filter and sort, the migration, seed data), P3 module (repository, use cases, controllers, mappers, permissions, `If-Match` on admin edits), P4 tests (unit, integration on real Postgres, a flow proof for money or stock), P5 events (outbox messages, the worker's handlers, the storefront's tags).
- In the web: P1 contract (`endpoints.ts`, the types, `cache.ts`, `docs/api.md`), P2 data (the cached read, or the route handler or server action with its cross-site check and what it expires), P3 UI (the route with its loading, error and not-found states, its metadata, its words in `lib/copy.ts`), P4 tests (Playwright on the production build, unit tests, axe).
- Commit after each phase (`git commit -m "feat(<module>): P2 schema"`), then finish with steps 5 to 8 of the loop.

**A bug whose cause is unknown:**

```text
/debug <input> -> expected <x>, got <y>
Check hypothesis 2
/repro-test <the behaviour the confirmed cause breaks>
/implement <the fix>
/verify
```

**An optimization.** Before and after come from the same measurement. In the web that's a production build on port 3100, never `next dev`, with frame timings on the real GPU after a warm-up run.

```text
/baseline <endpoint or page>
/diagnose <what is slow, with the baseline number>
/implement option A
/verify
```

**A contract change:** a field, filter, error code or cache tag that crosses the repos. The API's DTOs change first, then the regenerated spec (`npm run openapi`*), then the API's code, then the web. Until step 3.4, the web changes `docs/api.md`, `lib/api/contracts.ts`, `lib/api/endpoints.ts` and the stand-in's answer in one commit; after it, `npm run api:types`* regenerates the types, and `docs/api.md` still changes with them. A new cached resource needs its tag on both sides: in the web's `lib/api/cache.ts` (`TAGS` and `TAG_PATTERN`) and in the API's refresh consumer. `oasdiff` fails a breaking change, so add first, move the web, then remove.

```text
/diagnose contract change: <what>. List every file on both sides that changes, in order
```

**The end of a sprint**, from the checklists' "End of every phase":
1. Stop adding scope; what's left moves to the next sprint.
2. Run the sprint's done-when live. Each sprint below ends with it.
3. Look over `git log --oneline` for the sprint in each repo, then give the 60-second summary in your own words. The checklists have its frame.
4. Check that `README.md`, `docs/api.md` and each `CLAUDE.md`'s Commands say what was built.
5. Write down where Claude went wrong and what the kit should say instead, and change the kit if it should.

**Changing the kit.** The guide decides, so change it first, then the file in `claude-kit`, then copy the kit into both repos again with the commands in `claude-kit/README.md`. If a repo's `CLAUDE.md` gained commands since the last copy, make the same change in the kit's copy first, or the copy undoes it; `git diff` shows what a copy changed. Commit with `git add CLAUDE.md .claude; git commit -m "chore: update the Claude kit"`.

## 5. Commands

In PowerShell, from the repo's root. "From" is the step that adds the command; * marks a suggested script name.

**bookstore-api**

| What | Command | From |
|---|---|---|
| Install | `npm install` | now |
| Local services | `docker compose up -d`; stop them with `docker compose down` | 1.1 |
| The API, reloading on change | `npm run start:dev`. It listens on `PORT`: 4000 locally, because the web's dev server holds 3000 | now; `PORT` from 1.2 |
| The worker | `npm run start:worker`* | 3.1 |
| Typecheck | `npm run typecheck`; before 1.1, `npx tsc --noEmit` | 1.1 |
| Lint, format | `npm run lint`, `npm run format` | now |
| Unit tests | `npm test`; one file: `npm test -- src/path/to/file.spec.ts` | now |
| Integration tests | `npm run test:int`, with Docker running | 1.3 |
| Flow proofs | `npm run test:flows` | 3.3 |
| E2E | `npm run test:e2e` | now |
| Module boundaries | `npm run deps:check` | 1.1 |
| Migrations | `npm run db:generate`* after a schema change; `npm run db:migrate`* to apply them | 1.3 |
| Seed | `npm run db:seed`* | 2.2 |
| OpenAPI spec | `npm run openapi`* | 1.4 |
| Build, production run | `npm run build`, then `npm run start:prod` | now |
| Health | `curl.exe -i http://localhost:4000/health/ready`. Type `curl.exe`: in Windows PowerShell, `curl` is another command | 1.2, 1.3 |
| E-mail sent locally | Mailpit, at http://localhost:8025 | 1.1 |
| Observe | `npx @nestjs/observe link`: you approve a code in the browser, and it writes the keys into `.env` | 3.5 |
| Nest skills | `npx @nestjs/skills add --agent claude` | now |
| Load tests | `k6 run load-tests/<script>.js`; install k6 with `winget install k6 --source winget` | 12.1 |

**bookstore-web**

| What | Command | From |
|---|---|---|
| Install, settings | `npm install`; `Copy-Item .env.example .env.local` | now |
| Dev server | `npm run dev`, on port 3000. If one is running already, use it | now |
| Typecheck | `npm run typecheck`*; before 1.6, `npx tsc --noEmit` | 1.6 |
| Lint | `npm run lint` | now |
| Build | `$env:CIRCLE_NODE_TOTAL = "5"; npm run build`. Four workers, because the stand-in reads sanhobooks.com from each; don't retry a failed build at once | now, until 3.6 |
| Run a build | `npx next start -p 3100` | now |
| E2E | `npx playwright test`, against the build on 3100; `npx playwright show-report` for the report | 1.7 |
| Against the local API | in `.env.local`, `SANHO_API_URL=http://localhost:4000/v1` and the shared `REVALIDATE_SECRET`, then build. Remove the URL to go back to the stand-in | 2.5 |
| Generated types | `npm run api:types`* | 3.4 |
| Format | `npx prettier --print-width 140 --write <file>`, only on a file you created or one that already passes `--check` | now |

## 6. Where each module and feature is built

| Module or feature | Repo | Steps | Boxes |
|---|---|---|---|
| Toolchain, layout, module boundaries | API | 1.1 | A0 |
| Config, logs, request ids, health, shutdown | API | 1.2, 1.3 | A0 |
| Database layer, migrations, the transaction helper | API | 1.3 | A0 |
| HTTP conventions, problem documents, pagination, OpenAPI | API | 1.4 | A0 |
| CI and the image | Both | 1.5, 1.6, 3.6 | A0, B0 |
| Playwright and the ported probes | Web | 1.7, 3.6, 8.6 | B0, B2 |
| `catalog`: books, shelves, featured books, filter options | API | 2.1–2.3, 2.5, 10.1 | A1 |
| `content`: posts, pages, site settings, checkout options | API | 2.4, 10.1 | A1 |
| Outbox, worker, scheduled jobs | API | 3.1–3.3 | A1 |
| Page refreshes (the webhook) | Both | 3.2 | A1, B1 |
| Generated types; the stand-in retired | Web | 3.4, 3.6 | B0 |
| Staging, deploys, Observe | Both | 3.5 | A0, B0 |
| `identity`: customers | API | 4.1–4.3 | A0 |
| Sign-in through the web's server, account screens | Web | 4.4, 4.5 | B0 |
| `pricing` | API | 5.1 | A2 |
| `cart` | Both | 5.2, 5.4 | A2, B2 |
| `inventory`: stock model, reservations, expiry | API | 5.3, 6.4, 6.5 | A2 |
| `orders` and the state machine, with COD | API | 6.1–6.3 | A2 |
| `payments` and checkout | API | 7.1–7.6 | A2 |
| Checkout, the transfer QR, the confirmation page | Web | 8.3, 8.4 | B2 |
| `notifications` | API | 4.2, 8.1 | A0, A2 |
| `customers` and the account pages | Both | 8.2, 8.5 | A2, B2 |
| `identity`: staff | API | 9.1 | A0 |
| The admin area and `/api/bff` | Web | 9.4 | B0, B3 |
| Admin orders, `fulfillment` | Both | 9.2, 9.3, 9.5 | A3, B3 |
| Catalogue admin, pictures | Both | 10.1, 10.2, 10.4, 10.5 | A1, B1 |
| `inventory`: receiving, adjustments, shortages | Both | 10.3, 10.4 | A3, B3 |
| Refunds, `returns` | Both | 11.1, 11.2, 11.4 | A2, A3, B3 |
| Coupons | Both | 5.1, 11.3, 11.4 | A2, A3, B3 |
| `audit`, `reporting`, privacy, dead letters | Both | 6.2, 11.3, 11.4 | A1, A3, B3 |
| Load, security, budgets, production, launch | Both | 12.1–12.6 | A5, B5 |
| Search, the work and edition split, more warehouses, the Redis gate and the rest of [left out on purpose](sprint-plan.md#left-out-on-purpose) | | none | left unticked |

## 7. The sprints, step by step

### Sprint 1 · Foundations and CI

[In the plan](sprint-plan.md#sprint-1--foundations-and-ci): API 6 days, web 2. Boxes: [A phase 0](checklist-a-be.md#phase-0-foundations-2-weeks) except Identity, and the CI part of [B phase 0](checklist-b-fe.md#phase-0-foundations-2-weeks).

#### 1.1 · API · Toolchain, layout and boundaries
*1 day · implement at Medium*

Covers Node 24 pinned in `engines` and `.nvmrc`; the `typecheck` and `deps:check` scripts; the guide's [repo layout](guide.md#repo-layout) (`src/config`, `src/common`, `src/infra`, `src/modules/<module>/` with `store`, `admin`, `application`, `domain` and `infra`, then `drizzle/` and `test/`); dependency-cruiser rules (modules meet only through exported services or events, and only a module's own code imports its tables); exact versions for pre-1.0 packages; and `docker-compose.yml` with Postgres, Redis (`noeviction` with AOF, since it holds queues and locks) and Mailpit. The plan leaves out the second Redis and Meilisearch; MinIO joins in step 10.2. Boxes: A0 "Repo, layout and boundaries".

- **SESSION.md:**
  - Given a file in `src/modules/a` that imports a table from `src/modules/b/infra`, when `npm run deps:check` runs, then it fails and names both files.
  - Given `docker compose up -d`, when the services settle, then `docker compose ps` shows Postgres, Redis and Mailpit healthy.
- **Evidence instead of a failing test:** plant that import, show `deps:check` failing, then remove it.
- **Packages:** `dependency-cruiser` (dev).

```text
/repo-map
/diagnose 1.1 toolchain and layout: the Node 24 pin, the guide's folder layout, dependency-cruiser rules for the module boundaries, and docker-compose with Postgres, Redis and Mailpit. Two options for expressing "only a module's own code imports its tables".
```

- **Commands:** `docker compose up -d`, `docker compose ps`, `npm run deps:check`, `npm run typecheck`.
- **Done when:** both criteria hold, and `npm test` still passes on the sample controller, which goes when the first module lands.

#### 1.2 · API · Config and runtime
*1.5 days · implement at Medium*

Covers `@nestjs/config` validated at boot, so that a missing or malformed variable stops it, with a committed `.env.example`; `PORT` 4000 locally; JSON logs (`ConsoleLogger` with `json: true`, and `redact` for passwords, tokens and personal data); the request id (the caller's `X-Request-Id`, or a new one) on every log line; `/health/live`, public, unthrottled and outside `/v1`; `app.useSecurityHeaders()` with CORS off; `enableShutdownHooks()`, with keep-alive at 65 s and headers at 66 s; and `ObserveModule` through `forRootAsync`, on only when its keys exist, with no `'YOUR_APP_KEY'` placeholders and the health routes ignored. What `main.ts` sets up must reach the tests too, which don't run `main.ts`. Boxes: A0 "Config and secrets", "Observability and health", "Runtime".

- **SESSION.md:**
  - Given `DATABASE_URL` is missing, when the API boots, then it exits with a message that names the variable.
  - Given a request with `X-Request-Id: abc`, when it's handled, then every log line about it is JSON and carries that id.
  - Given no `OBSERVE_APP_KEY`, when the API boots, then Observe stays off and sends nothing.
  - Given `SIGTERM` during a slow request, then the request finishes before the process exits.
- **Packages:** `@nestjs/config`, `@nestjs/terminus`, `class-validator`, `class-transformer`.

```text
/diagnose 1.2 config and runtime: config validated at boot, JSON logs with redaction, the request id, /health/live, security headers, graceful shutdown, and ObserveModule through forRootAsync. Two options for where main.ts's setup lives so that the tests get it too.
/repro-test the API refuses to boot when DATABASE_URL is missing, naming the variable
/repro-test every log line of a request carries the X-Request-Id it came with
```

- **Commands:** `npm run start:dev`, then `curl.exe -i -H "X-Request-Id: abc" http://localhost:4000/health/live`.
- **Done when:** the criteria pass, and the terminal shows JSON log lines.

#### 1.3 · API · Database layer
*1.5 days · implement at High*

Covers `@nestjs/drizzle` with `drizzle-orm` pinned to the 0.45 line, and `pg`; the schema conventions (UUIDv7 keys, `timestamptz`, money as `bigint({ mode: 'number' })` minor units with a `char(3)` currency, a `version` column on what admins edit); drizzle-kit migrations in `drizzle/`, run as their own command and never at boot, each with a short `lock_timeout`; two database roles, one owning the migrations and the app's holding only its grants; the transaction helper, which reruns the whole transaction up to 3 times, with jitter, on `40P01` and `40001`; constraint errors answered as 409, found by walking `error.cause` for `23505` and `23514`; `/health/ready` on Postgres and Redis; and Testcontainers behind `npm run test:int`. Boxes: A0 "Database", and the readiness check in "Observability and health".

- **SESSION.md:**
  - Given a transaction that fails with `40P01`, when the helper runs it, then it reruns the whole transaction, at most 3 times, before the error surfaces.
  - Given a unique violation inside a use case, when the request ends, then the answer is 409 `problem+json`, never 500.
  - Given the app's role, when it tries `DROP TABLE`, then Postgres refuses.
  - Given Postgres is stopped, when `/health/ready` is called, then 503, while `/health/live` stays 200.
- **Packages:** `@nestjs/drizzle`, `drizzle-orm` (exact, 0.45.x), `pg`; `drizzle-kit`, `testcontainers` and `@testcontainers/postgresql` (dev).
- **Watch for:** how drizzle-kit wraps each migration in a transaction, before anyone writes `CREATE INDEX CONCURRENTLY`.

```text
/diagnose 1.3 database layer: the @nestjs/drizzle wiring, where the transaction helper and the constraint-error mapping live, migrations as their own command with lock_timeout, and two options for creating the two database roles
/repro-test the transaction helper reruns the whole transaction on 40P01 and 40001, at most 3 times, on Testcontainers Postgres
/repro-test a unique violation inside a use case answers 409, not 500
```

- **Commands:** `npm run db:generate`*, `npm run db:migrate`*, `npm run test:int`; `docker compose stop postgres` to see `/health/ready` answer 503.
- **Done when:** `npm run test:int` passes, and `npm run db:migrate`* is the only way a migration runs.

#### 1.4 · API · HTTP conventions and OpenAPI
*1 day · implement at High (the contract)*

Covers URI versioning with the route groups `/v1/store`, `/v1/admin` and `/v1/webhooks`; the global `ValidationPipe` (whitelist, forbid unknown fields, transform); the RFC 9457 problem filter with `code`, `requestId` and field `errors`, and a generic 500; the cursor pagination, `filter[…]` and `sort` helpers that answer the web's `meta.nextCursor` and `meta.limit` (an allowlist; `limit` from 1 to 100, 24 by default; an unknown filter, a bad limit or a cursor the API didn't make is a 400); the `If-Match` helper (428 when it's missing, 412 when it's stale); and `@nestjs/swagger` with its CLI plugin, emitting OpenAPI 3.0, browsable at `/docs` outside production and written to `openapi.json` by a script. Boxes: A0 "HTTP conventions".

- **SESSION.md:**
  - Given `?limit=101`, `?filter[nope]=1` or a cursor the API didn't make, when a list is called, then 400 `problem+json`, with `errors` naming the field.
  - Given an unexpected exception, then 500 with a generic title and the `requestId`, and the stack only in the log.
  - Given `npm run openapi`*, then `openapi.json` is OpenAPI 3.0.
- **Packages:** `@nestjs/swagger`.
- **Watch for:** Express reads `filter[name]` as one flat key. The helper in `src/common/` is the only code that parses it.

```text
/diagnose 1.4 HTTP conventions: /v1 route groups, the problem+json filter, ValidationPipe, the cursor and filter[...] helpers that answer ../bookstore-web/docs/api.md's meta.nextCursor and meta.limit, the If-Match helper, and the spec written to a file. Two options for encoding the cursor.
/repro-test a list answers 400 problem+json for limit=101, an unknown filter[...] and a cursor the API didn't make, through a test-only controller
```

- **Done when:** the 400s pass over HTTP, and `npm run openapi`* writes the spec.

#### 1.5 · API · CI and the image
*1 day · implement at Medium*

Covers one GitHub Actions workflow on every pull request: lint, typecheck, `deps:check`, unit and integration tests (GitHub's Ubuntu runners have Docker, so Testcontainers works), a migration check that fails when the schema changed without a committed migration, and the OpenAPI spec published as an artifact, with `oasdiff` against `main`'s spec failing on breaking changes. Also one Dockerfile on Node 24 for the API and the worker, which differ only in their command. Boxes: A0 "CI/CD and environments", the GitHub Actions box; its image scan and SBOM can come later.

- **Evidence instead of a failing test:** a pull request with a planted lint error fails the lint job, and one that removes a DTO field fails `oasdiff`.

```text
/diagnose 1.5 CI: one workflow for pull requests running lint, typecheck, deps:check, npm test, test:int, the migration check, the spec artifact and oasdiff against main's spec, and one Dockerfile for the API and the worker. Two options for where oasdiff gets main's spec, and what it does before main has one.
```

- **Commands:** `docker build -t bookstore-api .`, then push and open a pull request (loop step 8).
- **Done when:** a pull request runs every job green, and the planted failures fail the right jobs.

#### 1.6 · Web · CI
*Half a day · implement at Medium*

Covers the `typecheck` script and one GitHub Actions workflow on pull requests: lint, typecheck and build. The build reads sanhobooks.com through the stand-in, as a local build does, so the workflow sets `CIRCLE_NODE_TOTAL=5` and never retries a failed build by itself. Playwright stays out of CI until step 3.6 builds against staging, because the testing rule keeps tests off sanhobooks.com. Boxes: B0 "CI/CD and environments", the GitHub Actions box.

- **Evidence instead of a failing test:** a pull request with a planted type error fails typecheck.

```text
/repo-map
/diagnose 1.6 web CI: a typecheck script, and one workflow for pull requests running lint, typecheck and build with CIRCLE_NODE_TOTAL=5 and no automatic retry
```

- **Done when:** a pull request runs the three jobs green.

#### 1.7 · Web · Playwright and the ported checks
*1.5 days · implement at Medium*

Covers `@playwright/test`, configured to run against the production build on port 3100, and `e2e/` tests ported from `probe-scripts`: the 16-step flow (`shot/verify.mjs`: the tour, a book, a far book, the theme, Esc, Back and Forward, a shelf page, the reef, the reader, reduced motion), the contract test (`api-test.mjs`: the site's own API routes, the webhook's answers, page status codes and payload sizes), and the scroll and section-address checks (`shot/hashes.mjs`, `shot/climb.mjs`). Boxes: B0 "Scaffold", the Playwright part.

- **SESSION.md:**
  - Given the production build on 3100, when `npx playwright test` runs, then the flow's 16 checks pass with no page errors.
  - Given a tampered webhook body, an unknown tag or a body over 16 KB, then `/api/revalidate` answers 401 `BAD_SIGNATURE`, 400 `BAD_TAGS` or 413.
  - Given `/#tim-sach` opened afresh, then the page settles at that section and the address keeps the hash.
- **Evidence instead of a failing test:** these port checks that already pass, so `/verify`'s mutation check is what shows they guard something.
- **Packages:** `@playwright/test` (dev), then `npx playwright install chromium`.
- **Watch for:** wait for states, never for fixed times. Open `/#section` instead of scrolling past the tour, which pulls `scrollTo` jumps back. The home page's Enter opens a book only at the shelf. A book page holds its neighbours' articles, so select inside the current one. The webhook secret comes from `REVALIDATE_SECRET`, never from a test file.

```text
/diagnose 1.7 Playwright: a config for the production build on port 3100, and how to port ../probe-scripts/shot/verify.mjs, ../probe-scripts/api-test.mjs, shot/hashes.mjs and shot/climb.mjs into e2e/ so that they wait for states, not times
Port shot/verify.mjs to e2e/flow.spec.ts, one test per ok() check
Port api-test.mjs to e2e/api.spec.ts, reading the secret from REVALIDATE_SECRET
Port shot/hashes.mjs and shot/climb.mjs to e2e/sections.spec.ts
```

- **Commands:** build, `npx next start -p 3100`, `npx playwright test`, `npx playwright show-report`.
- **Done when:** the suite passes on the build, and deleting the line `/verify` names turns its test red.

**Sprint 1 is done when** a pull request on each repo runs CI green, and, with `docker compose up -d` and `npm run start:dev`, `curl.exe -i http://localhost:4000/health/ready` answers 200.

### Sprint 2 · Catalogue read API

[In the plan](sprint-plan.md#sprint-2--catalogue-read-api): API 8 days. Boxes: [A phase 1](checklist-a-be.md#phase-1-catalog-4-weeks), "Catalog module" and "Seed and speed".

#### 2.1 · Both · Fixtures from the stand-in
*1 day · implement at Medium*

Covers, in the web, a dev-only route handler that returns the stand-in's answer to any `/store/*` path unchanged, and is a 404 in a production build. In the API, a script you run once by hand: it asks that route, one request at a time, for the 16 endpoints and every item the web's build reads (each book's detail, each shelf, post and page), and saves each answer as a fixture in the API repo, under `test/fixtures/store/` for example. From then on, the API's tests and seed read only these files. Boxes: A1 "Seed and speed", the seed fixture.

- **SESSION.md:**
  - Given the dev server, when the dev route is asked for `/store/books`, then it answers exactly what the stand-in answers, status and body.
  - Given the production build, when the dev route is called, then 404.
  - Given the script, when it runs, then it writes one file per endpoint and item, with one request per file.

```text
# in bookstore-web, on its own branch
/diagnose 2.1 fixtures, web side: a dev-only route handler that returns the stand-in's answer to any /store/* path unchanged, and is a 404 in a production build
/repro-test the dev route answers 404 on the production build
# in bookstore-api, on its own branch
/diagnose 2.1 fixtures, API side: a script that asks the web's dev route, one request at a time, for the 16 endpoints and every item the web's build reads, and saves each answer under test/fixtures/store/
```

- **Commands:** in the web, `npm run dev`; in the API, `npm run fixtures:save`*, once.
- **You:** run the script yourself, once. It reads sanhobooks.com through the stand-in, so never in CI or in a loop.
- **Done when:** the fixtures are committed in `bookstore-api`, and the dev route answers 404 on the build at 3100.

#### 2.2 · API · Book endpoints
*2.5 days · implement at High (constraints from day one)*

Covers the six book endpoints in `bookstore-web/docs/api.md` (`/v1/store/books`, `/books/offers`, `/books/designs`, `/books/{id}`, `/books/{id}/design` and `/books/{id}/detail`) with their order (newest first), `filter[ids]`, `filter[slug]` (a book's slug or its old store slug) and their 400s; tables for books (an integer public id beside the UUIDv7 key, an ISBN-13 check), contributors, categories, pictures, designs and details, plus prices and stock levels with the guide's constraints from day one; the seed loader from the fixtures; and contract tests that compare each answer over the seeded database with its fixture. `filter[shelf]` waits for 2.3. Boxes: A1 "Catalog module", the parts the site reads.

- **SESSION.md:**
  - Given the seeded database, when each of the six endpoints is called as the web calls it, then its answer equals its fixture.
  - Given `filter[ids]` with 101 ids, or one that isn't a positive integer, then 400.
  - Given a stock level written with `reserved` above `on_hand`, then the check constraint refuses it.

```text
/scaffold-feature catalogue books: the six GET /v1/store/books endpoints exactly as ../bookstore-web/docs/api.md and ../bookstore-web/lib/api/contracts.ts describe them, integer public ids beside UUIDv7 keys, prices and stock levels with the guide's constraints, the seed loader from test/fixtures/store, and contract tests that compare each answer with its fixture
go
next
```

- **Commands:** `npm run db:generate`*, `npm run db:migrate`*, `npm run db:seed`*, `npm run openapi`*, `npm run test:int`.
- **Done when:** the six contract tests pass, and `openapi.json` has the six paths.

#### 2.3 · API · Shelves, featured books and filter options
*1.5 days · implement at Medium*

Covers `/v1/store/shelves` (in the reef's order), `/shelves/{slug}`, `/home/featured` (in the tour's order) and `/catalog/filters`, their tables and seed, and `filter[shelf]` on `/books`, with contract tests as in 2.2. Boxes: A1 "Catalog module", and "Content module" for the shelves and featured books.

```text
/scaffold-feature shelves, featured books and filter options: GET /v1/store/shelves, /shelves/{slug}, /home/featured and /catalog/filters as ../bookstore-web/docs/api.md describes them, filter[shelf] on /books, and contract tests against the fixtures
```

- **Done when:** the four contract tests and the `filter[shelf]` test pass, and an unknown shelf answers 404.

#### 2.4 · API · Posts, pages, site settings and checkout options
*1.5 days · implement at Medium*

Covers `/v1/store/posts` (newest first, `filter[kind]`), `/posts/{slug}`, `/pages` (`filter[group]`: `legal` or `landing`), `/pages/{slug}`, `/site` and `/checkout/options`, with rich text as blocks, never HTML, and contract tests as in 2.2. Boxes: A1 "Content module".

```text
/scaffold-feature posts, pages, site settings and checkout options: GET /v1/store/posts, /posts/{slug}, /pages, /pages/{slug}, /site and /checkout/options as ../bookstore-web/docs/api.md describes them, rich text as blocks, and contract tests against the fixtures
```

- **Done when:** each of the 16 endpoints has a passing contract test.

#### 2.5 · API · Speed and the CI gate
*1.5 days · implement at Medium*

Covers a baseline of the list endpoints on a 10k-title copy of the seed, since 70 titles hide a missing index; an index for every filter and sort, until `EXPLAIN (ANALYZE, BUFFERS)` shows index scans; compressed answers; and the 16 contract tests running in CI. Then a local web build against the local API. Boxes: A1 "Seed and speed".

```text
/baseline GET /v1/store/books with filter[ids] and filter[shelf], and GET /v1/store/books/offers, on a 10k-title copy of the seed
/diagnose the plans from the baseline: which filters and sorts lack an index, and whether compression belongs in the app or in front of it
/implement option A
/verify
```

- **Commands:** in the web's `.env.local`, `SANHO_API_URL=http://localhost:4000/v1`; then build, `npx next start -p 3100`, and read the build log's `[api]` lines.
- **Done when:** the Log has the numbers before and after, and CI runs the 16 contract tests.

**Sprint 2 is done when** all 16 contract tests pass in CI.

### Sprint 3 · The web runs on the real API (M1)

[In the plan](sprint-plan.md#sprint-3--the-web-runs-on-the-real-api-m1): API 5 days, web 2, infrastructure 1.5. Boxes: [A phase 1](checklist-a-be.md#phase-1-catalog-4-weeks), "Flow 4" and "Cache and page refreshes"; [B phase 0](checklist-b-fe.md#phase-0-foundations-2-weeks), "Typed API client".

#### 3.1 · API · Worker and outbox
*2 days · implement at High*

Covers `src/worker.ts` (`NestFactory.createApplicationContext()`, shutdown hooks, no HTTP server) and its start script; `@nestjs/outbox` at an exact version with its Postgres store, whose tables (messages, dead letters, the consumer inbox) a migration creates; `outbox.add(tx, …)` only inside the business transaction, with thin payloads and the guide's keys (`edition:<id>` for catalogue edits); the relay only in the worker, the API setting `relay: { enabled: false }` as a real boolean; consumers with the inbox on, writing through `ctx.processInTransaction`; attempts and backoff per consumer, and `NonRetryableMessageError` for a poison message; and a worker that stops claiming on shutdown. Boxes: A1 "Flow 4", all but its proofs and metrics.

- **SESSION.md:**
  - Given a catalogue edit that rolls back, then no message exists; given one that commits, then exactly one.
  - Given `outbox.add` with the plain database handle, then it throws `OutboxTransactionRequiredError`.
  - Given the API process, then it never publishes; only the worker does.
- **Packages:** `@nestjs/outbox` (exact).

```text
/diagnose 3.1 worker and outbox: src/worker.ts as an application context, @nestjs/outbox with its Postgres store at an exact version, the relay only in the worker, and consumers with the inbox. Use the installed package's types, not memory. Two options for sharing modules between main.ts and worker.ts.
/repro-test a message exists if and only if its transaction committed
```

- **Commands:** `npm run db:generate`*, `npm run db:migrate`*, `npm run start:worker`*.
- **Done when:** the criteria pass on Testcontainers.

#### 3.2 · API · Page refreshes
*1.5 days · implement at High*

Covers the refresh consumer in the worker. For each catalogue message, it posts the tags that `bookstore-web/docs/api.md` lists for that edit to the web's `POST /api/revalidate`, with `X-Signature: sha256=<hex HMAC-SHA256 of the raw body>`, signing the exact bytes it sends. A 5xx, a 503 or no answer is retried with backoff until it succeeds or reaches the dead letters; a 400, 401 or 413 goes straight to the dead letters. Also the catalogue use case, and a small script, that change a price and write the message: a bare SQL `UPDATE` writes none, and the page would wait for its five-minute refresh. Boxes: A1 "Cache and page refreshes", the refresh consumer.

- **SESSION.md:**
  - Given a price changed through the use case, when the worker runs, then the web receives `edition:<id>` with a valid signature.
  - Given the web answers 503, then the message is retried with backoff; given 401, it goes to the dead letters at once.

```text
/diagnose 3.2 page refreshes: a consumer that maps catalogue messages to the tags in ../bookstore-web/docs/api.md ("Which tags to send") and posts them signed to /api/revalidate. Two options: @nestjs/webhooks' sender, or a signed fetch through a @nestjs/resilience policy.
/repro-test a price changed through the catalogue use case posts edition:<id> to the web with a valid signature
```

- **Commands:** the web's build on 3100 with `REVALIDATE_SECRET` set, and the same secret in the API's `.env`; `npm run start:worker`*.
- **Done when:** changing a price through the script refreshes its book page on 3100 within seconds.

#### 3.3 · API · Scheduled jobs and the outbox proofs
*1.5 days · implement at High · `/code-review high`*

Covers `@nestjs/schedule` with `@nestjs/locks` on Redis at an exact version, so that each scheduled job runs on one instance; the inbox prune, keeping 14 days; the metrics (age of the oldest unpublished message, dead letters, handler failures per consumer, duplicates the inbox skipped); and `npm run test:flows` with the guide's four outbox proofs. Boxes: A1 "Flow 4" (its proofs and metrics, the inbox prune) and "Worker jobs".

- **SESSION.md**, the four proofs:
  - Given the worker is killed between a handler and its delete, when it restarts, then the effect has happened once.
  - Given three messages with one key, then they're handled in commit order.
  - Given a poison message, then it lands in the dead letters and raises an alert.
  - Given three workers, then no message is published by two of them at once.
- **Packages:** `@nestjs/schedule`, `@nestjs/locks` (exact).

```text
/diagnose 3.3 scheduled jobs and outbox proofs: one-instance jobs with @nestjs/schedule and @nestjs/locks on Redis, the inbox prune, the metrics, and a test:flows suite that can kill a worker between a handler and its delete
/repro-test killing the worker between a handler and its delete still applies the effect once
/repro-test messages with one key are handled in commit order
/repro-test a poison message lands in the dead letters
/repro-test three workers never publish the same message at the same time
```

- **Commands:** `npm run test:flows`.
- **Done when:** the four proofs pass in CI.

#### 3.4 · Web · Types from the API's spec
*1 day · implement at High*

Covers `openapi-typescript` generating the types from the API's `openapi.json` into `lib/api/`; every import of `lib/api/contracts.ts` moved to them, and the file deleted; a CI check that fails when the generated types are stale; and `docs/api.md` updated where it names the hand-written file, and in its open question 4. `lib/api/http.ts` keeps checking envelopes. Boxes: B0 "Typed API client", the types and the CI check.

- **Evidence instead of a failing test:** regenerate from a spec with one field removed. Typecheck fails where the web reads it, and so does the CI check.
- **Packages:** `openapi-typescript` (dev).
- **Watch for:** where the spec is published is one of the things to agree with the API side ("Before you start" in both checklists). It decides how CI fetches it.

```text
/diagnose 3.4 generated types: openapi-typescript from the API's openapi.json replacing lib/api/contracts.ts, every import moved, and a CI check for stale types. Two options for where the web gets the spec.
/implement option A
```

- **Commands:** `npm run api:types`*, `npm run typecheck`.
- **Done when:** `lib/api/contracts.ts` is gone, typecheck is clean, and stale types fail CI.

#### 3.5 · Infrastructure · Staging and Observe
*1.5 days · implement at Medium · mostly you*

Covers staging for the API, the worker, managed Postgres with point-in-time recovery, Redis and the web, deployed on every merge to `main`; `npm run db:migrate`* as a job before each deploy; the seed on staging; secrets in the host's secret store, never in a repo; `NODE_ENV=production`, so that the first-party packages refuse in-memory stores; and Observe linked. Boxes: A0 "CI/CD and environments" (the staging deploy) and "Observability and health" (Observe linked); B0 "CI/CD and environments" (hosting and staging).

- **You:** create the Render project (a web service, a background worker, Render Postgres and Key Value) and the Vercel project; set the secrets; run `npx @nestjs/observe link` in `bookstore-api` and approve its code in the browser. Never paste the keys into a conversation. Production gets its own pair in 12.4.

```text
/diagnose 3.5 staging: a deploy workflow on merge to main that runs db:migrate as its own job, then deploys the API and worker containers to <host>, and the web with SANHO_API_URL and REVALIDATE_SECRET. How staging gets the seed. List every secret and where it lives.
/implement option A
```

- **Commands:** `npx @nestjs/observe link`; after a merge, `curl.exe -i https://<staging API>/health/ready`.
- **Done when:** a merge to `main` deploys both repos, `/health/ready` answers 200 on staging, and Observe shows its traces.

#### 3.6 · Web · On the real API, with the stand-in retired
*1 day · implement at High*

Covers a build against staging (`SANHO_API_URL` set to the staging API), Playwright against it, and the build log's `[api]` lines read. Then the stand-in goes: `lib/mock-api`, the `mock://` base URL and the dev route from 2.1, with a missing `SANHO_API_URL` stopping the build with a clear message. Playwright joins CI, against a build on staging's data. `README.md` ("Data"), `.env.example`, `docs/api.md` ("Status") and `CLAUDE.md` (the stand-in and `CIRCLE_NODE_TOTAL`) are updated. Boxes: B0 "Typed API client" (the rest) and "CI/CD and environments" (Playwright in CI).

- **SESSION.md:**
  - Given `SANHO_API_URL` unset, when the web builds, then it stops with a message naming the variable.
  - Given staging, when the build runs, then every page renders from `bookstore-api`, and Playwright passes.

```text
/diagnose 3.6 retire the stand-in: every reference to lib/mock-api and the mock:// base URL, what a missing SANHO_API_URL should do, which docs and CLAUDE.md lines mention the stand-in, and how Playwright runs in CI against staging
/repro-test the build stops with a clear message when SANHO_API_URL is unset
```

- **Commands:** `$env:SANHO_API_URL = "https://<staging API>/v1"; npm run build`, then `npx next start -p 3100` and `npx playwright test`.
- **Done when:** the criteria hold, and Playwright runs in CI.

**Sprint 3 is done when (M1)** staging renders every page from `bookstore-api`, with Playwright green against it; a price changed through the catalogue script shows on its book page within seconds; and the outbox proofs pass in CI.

### Sprint 4 · Accounts and sign-in

[In the plan](sprint-plan.md#sprint-4--accounts-and-sign-in): API 4.5 days, web 3.5. Boxes: [A phase 0](checklist-a-be.md#phase-0-foundations-2-weeks), "Identity and access"; [B phase 0](checklist-b-fe.md#phase-0-foundations-2-weeks), "Auth".

#### 4.1 · API · Customer sign-in and tokens
*2 days · implement at High · `/code-review high`*

Covers the `identity` module on `@nestjs/authentication` at an exact version: sign-up; sign-in with `PasswordHasher` (scrypt, with `needsRehash()` checked at sign-in); 10-minute access tokens from `TokenService` (HS256, with a secret of at least 32 bytes); refresh tokens rotated on every use and kept in a Postgres store as hashes only, where reusing an old one revokes its whole chain; sign-out revoking the chain; and the token endpoints the web's server calls. The API sets no cookies. `UV_THREADPOOL_SIZE` is sized so that a burst of sign-ins can't stall checkout. Boxes: A0 "Identity and access", the customer boxes.

- **SESSION.md:**
  - Given a refresh token that was already rotated, when it's used again, then 401, and the whole chain is revoked, so the newer token fails too.
  - Given a wrong password or an unknown e-mail, then the same 401.
  - Given an access token older than 10 minutes, then 401.
- **Packages:** `@nestjs/authentication` (exact).

```text
/diagnose 4.1 customer sign-in: an identity module on @nestjs/authentication at an exact version, its PasswordHasher and TokenService, a Postgres refresh-token store that keeps hashes only, and the token endpoints the web's route handlers call. Use the installed types and the nestjs-auth skill.
/repro-test reusing a rotated refresh token revokes its whole chain
/repro-test sign-in answers the same 401 for a wrong password and an unknown e-mail
```

- **Done when:** the criteria pass on Testcontainers.

#### 4.2 · API · E-mail verification and password reset
*1 day · implement at High · `/code-review high`*

Covers verification and reset tokens (single use, expiring, stored hashed); their e-mails, sent from the worker through an outbox message, to Mailpit locally, with `@nestjs/mail` checked first as `AGENTS.md` asks; and a reset that revokes every refresh chain of the account. Boxes: A0 "Identity and access", as the plan's sprint 4 extends it.

- **SESSION.md:**
  - Given a sign-up, then one verification e-mail reaches Mailpit.
  - Given a reset link, when it's used a second time, then it's refused.
  - Given a reset, then every refresh chain of the account is revoked.
- **Packages:** `@nestjs/mail`.

```text
/diagnose 4.2 verification and reset: single-use expiring tokens stored hashed, e-mails sent from the worker through the outbox to Mailpit, and @nestjs/mail checked first
/repro-test a password reset link works once and revokes every refresh chain of the account
```

- **Commands:** Mailpit at http://localhost:8025.
- **Done when:** the criteria pass, and the e-mails show in Mailpit.

#### 4.3 · API · Guard, permissions and rate limits
*1.5 days · implement at High · `/code-review high`*

Covers a global guard with `@Public()` on the storefront reads, the webhooks and health; roles and permission strings with `@nestjs/authorization` (`@Can()`); and `@nestjs/throttler` on Redis, registered after authentication so that it counts per account as well as per address. It is strict on sign-in, and loose enough on `/v1/store/*` for the web build's few hundred reads in a minute or two, with 429 and `Retry-After` past the limit. The HTTP adapter trusts the load balancer. Boxes: A0 "Identity and access" (the guard, roles, policies and throttler).

- **SESSION.md:**
  - Given no token, when a route without `@Public()` is called, then 401, while the storefront reads stay public.
  - Given repeated failed sign-ins from one address, when they pass the limit, then 429 with `Retry-After`.
  - Given 300 storefront reads in two minutes, then none answers 429.
- **Packages:** `@nestjs/authorization`, `@nestjs/throttler` and a Redis storage for it.

```text
/diagnose 4.3 guard and rate limits: a global guard with @Public(), roles and permission strings on @nestjs/authorization, and @nestjs/throttler on Redis after authentication, strict on sign-in and loose on /v1/store/* for the web build's burst
/repro-test a route without @Public() answers 401 without a token, while the storefront reads stay public
/repro-test failed sign-ins past the limit answer 429 with Retry-After
```

- **Done when:** the criteria pass, and a web build against the local API gets no 429.

#### 4.4 · Web · Sign-in through the web's server
*2 days · implement at High · `/code-review high`*

Covers `app/api/auth/*` route handlers (sign-up, sign-in, sign-out, refresh) that call the API's token endpoints server to server and set httpOnly, Secure cookies on the site's own domain; server components and server actions attaching the token; one refresh on a 401, and sign-out when the refresh is refused; a `Sec-Fetch-Site` (or `Origin`) check on every route handler that changes state; and `proxy.ts` sending visitors who aren't signed in away from account pages. Read Next's own guides on route handlers, cookies and `proxy.ts` in `node_modules/next/dist/docs/` first. Boxes: B0 "Auth", the customer boxes.

- **SESSION.md:**
  - Given a signed-in visitor, then no answer body and no cookie the page's scripts can read holds a token.
  - Given a POST with `Sec-Fetch-Site: cross-site` to a route handler that changes state, then 403.
  - Given an expired access token, then the server refreshes once and the request succeeds; given a refused refresh, the visitor is signed out.

```text
/diagnose 4.4 sign-in route handlers: app/api/auth/* calling the API's token endpoints, httpOnly cookies, one refresh on a 401, the Sec-Fetch-Site check, and proxy.ts redirects. Read node_modules/next/dist/docs/ on route handlers, cookies and proxy.ts first, and cite the pages you used.
/repro-test a cross-site POST to a route handler that changes state answers 403
/repro-test after sign-in, no token is readable by the page's scripts
```

- **Done when:** the criteria pass on the production build, against a local API.

#### 4.5 · Web · Account screens
*1.5 days · implement at Medium*

Covers the sign-up, sign-in, check-your-e-mail, verify, forgot-password and reset screens: validated in the browser and on the server, the API's field errors beside each field (branching on `status` and `code`, never on `detail`), labels and the keyboard, the three themes, and the words in `lib/copy.ts`. Boxes: B0 "Auth", the sign-up and sign-in screens.

```text
/scaffold-feature customer sign-up, sign-in, e-mail verification and password reset screens on the route handlers from 4.4, with the API's field errors beside each field and the words in lib/copy.ts
go
next
```

- **Done when:** Playwright signs up, reads the verification e-mail in Mailpit, verifies and signs in, against a local API.

**Sprint 4 is done when** a customer signs up, verifies by e-mail and signs in on staging, and the tests show that no token reaches the browser, that a reused refresh token signs the chain out, and that a cross-site POST is refused.

### Sprint 5 · Pricing, cart and stock model

[In the plan](sprint-plan.md#sprint-5--pricing-cart-and-stock-model): API 5.5 days, web 2.5. Boxes: [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks), "Pricing and cart" and the start of "Flow 1"; [B phase 2](checklist-b-fe.md#phase-2-commerce-core-5-weeks), "Cart".

#### 5.1 · API · Totals
*2 days · implement at High · `/code-review high`*

Covers the `pricing` module: totals in whole đồng from dated sale prices, coupons and a delivery fee by zone, with order discounts split across lines by largest remainder, so that the shares add up exactly. Pure functions with unit tests. Money is an integer with its currency, and nothing divides by 100. Boxes: A2 "Pricing and cart" (the totals, the zones, the split).

- **SESSION.md:**
  - Given a 10,000 đ discount over three equal lines, then the shares are 3,334, 3,333 and 3,333, and they sum to 10,000.
  - Given a sale price that ends at midnight in Vietnam (UTC+7), then one second later the regular price applies.

```text
/diagnose 5.1 totals: a pricing module computing totals in whole đồng from dated prices, coupons and a delivery fee by zone, with order discounts split by largest remainder, as pure functions with unit tests
/repro-test a 10,000 đ discount over three equal lines splits into 3,334, 3,333 and 3,333
/repro-test a sale price that ends at midnight in Vietnam no longer applies one second later
```

- **Done when:** the criteria pass, with coverage of at least 80% on the module.

#### 5.2 · API · Carts
*1.5 days · implement at Medium*

Covers carts in Postgres (`status` `open` or `checked_out`) for guests, by cart id, and for signed-in customers: create, set lines, and read with the API's totals and availability, with ownership checked in the query. No Redis cache: the plan leaves the cache Redis out. Boxes: A2 "Pricing and cart" (carts).

- **SESSION.md:**
  - Given another customer's cart id, then 404.
  - Given a line for a book that doesn't exist, then 400 naming the line.

```text
/scaffold-feature carts in Postgres for guests and signed-in customers: create, set lines, and read with the API's totals and availability, with ownership checked in the query
go
next
```

- **Done when:** the criteria pass, and the cart's totals match 5.1's for the same lines.

#### 5.3 · API · Stock model
*2 days · implement at High · `/code-review high`*

Covers one warehouse, with `warehouse_id` kept in the schema; `reservations` (`status`, `qty`, `expires_at`); the append-only `stock_movements`, on which the app's role has no `UPDATE` or `DELETE` grant (a correction is a new movement with a reason code), with `on_hand` changed only in the same transaction as a movement; offers computed from prices and `on_hand - reserved`; and a stock change writing an outbox message that sends the `offers` tag. Boxes: A2 "Flow 1" (the tables and the append-only log) and "Pricing and cart" (offers that read stock).

- **SESSION.md:**
  - Given the app's role, when it updates or deletes a stock movement, then Postgres refuses.
  - Given a receiving movement of 5, then `on_hand` rises by 5 in the same transaction, and the web is sent `offers`.
  - Given `reserved` equal to `on_hand`, then the offer shows the book out of stock.

```text
/diagnose 5.3 stock model: reservations and an append-only stock_movements with the grants that enforce it, on_hand changed only with a movement, offers from prices and on_hand - reserved, and the offers tag sent on a stock change
/repro-test the app's database role can't update or delete a stock movement
/repro-test a receiving movement raises on_hand in the same transaction and sends the offers tag
```

- **Done when:** the criteria pass on Testcontainers.

#### 5.4 · Web · The server cart at checkout
*2.5 days · implement at High · `/code-review high`*

Covers the browser cart kept as built, in `localStorage`, so that the 3D cart code isn't rewritten. When checkout starts, a route handler (with the cross-site check) copies it to an API cart and keeps a guest's cart id in an httpOnly cookie. A review step, dynamic and never cached, shows the API's totals and availability and marks lines that are out of stock. Boxes: B2 "Cart", as the plan adapts it.

- **SESSION.md:**
  - Given a browser cart with two books, when checkout starts, then the review shows the API's totals for those lines.
  - Given a price changed in the API's database, when the review loads, then it shows the new price, with no rebuild.
  - Given a book out of stock, then its line is marked and checkout can't go on.

```text
/diagnose 5.4 server cart at checkout: a route handler that copies the browser's cart to an API cart (a guest's id in an httpOnly cookie, the cross-site check) and an uncached review step with the API's totals and availability, leaving the 3D cart code as it is
/repro-test the review step shows a price changed in the API's database without a rebuild
```

- **Done when:** the criteria pass on the production build.

**Sprint 5 is done when** a price or stock change made in the database shows in the review step.

### Sprint 6 · Orders and stock reservation

[In the plan](sprint-plan.md#sprint-6--orders-and-stock-reservation): API 8 days. Boxes: [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks), "Flow 1" and "Flow 3".

#### 6.1 · Docs · Cash on delivery in the state machine
*Half a day · you decide*

Covers COD in the guide's [order state machine](guide.md#3-order-state-machine) and in [stock reservation](guide.md#1-stock-reservation-prevents-overselling), before any code: which statuses and events a COD order passes through, what holds its stock (the 15-minute expiry suits a payment, not a delivery), and when it counts as paid ("COD collected", in 9.2). In `bookstore-api`:

```text
/diagnose cash on delivery in the guide's order state machine (section 3, flow 3) and stock reservation (flow 1): the statuses and events a COD order needs, what holds and releases its stock, and when it counts as paid. Two options, each as rows for the transition table.
Write option A into docs/guide.md's transition table and flow 1, and into the sprint plan's assumed answers
```

- **Done when:** the guide's table has the COD rows, and you've read them.

#### 6.2 · API · Orders, history and the audit log
*1.5 days · implement at High*

Covers `orders` (`status`, `payment_status`, `checkout_key`, `version`, and `UNIQUE (cart_id, checkout_key)`), `order_items` (the title, ISBN, price and discount share copied at purchase), `order_status_history`, and `audit_logs` partitioned by month, with a job that creates next month's partition ahead of time. Only the tables: the state machine writes them in 6.3. Boxes: A2 "Flow 3" (the three state fields and `audit_logs`); A3 "Audit, reports, customers and settings" (the partition job).

- **SESSION.md:**
  - Given an order for a cart and a checkout key, when a second one is inserted with the same pair, then 409.
  - Given the partition job, when it runs, then next month's `audit_logs` partition exists.

```text
/diagnose 6.2 orders schema: orders, order_items with the copied title, ISBN, price and discount share, order_status_history, and audit_logs partitioned by month with a job for next month's partition. Two options for how drizzle-kit handles the partitioned table.
/repro-test a second order for the same cart and checkout key answers 409
```

- **Done when:** the criteria pass, and the migration applies on a fresh database.

#### 6.3 · API · OrderStateMachine
*2 days · implement at High · `/code-review high`*

Covers one `OrderStateMachine` in `orders`, the only writer of `status` and `payment_status`, with dependency-cruiser keeping every other module off the table; the transitions as data, copied from the guide's table with the COD rows from 6.1; each transition one conditional update in the caller's transaction (`WHERE id = $id AND status = $from RETURNING version`), where no row means reload and decide again; the same transaction writing a history row, an audit row and an `order.<event>` message keyed `order:<id>`; and 409 `invalid_transition` for anything else. Boxes: A2 "Flow 3" (the state machine and its proofs).

- **SESSION.md:**
  - Given each status and event pair, then the allowed ones move to the table's status, and the rest answer 409 `invalid_transition`.
  - Given a transition, then one history row, one audit row and one outbox message are written in its transaction.
  - Given two transitions on one order at once, then exactly one updates the row, and the other reloads and decides again.

```text
/diagnose 6.3 OrderStateMachine: transitions as data from the guide's table with the COD rows, one conditional update per transition in the caller's tx, and the three writes. Two options for how "no row" reloads and decides again.
/repro-test every status and event pair either moves to the table's status or answers 409 invalid_transition
/repro-test a transition writes one history row, one audit row and one order.<event> message in its transaction
```

- **Done when:** the criteria pass, the transition test walking every pair.

#### 6.4 · API · Reserve and commit, with their proofs
*2 days · implement at High · `/code-review high`*

Covers reserving inside the order's transaction, with the lines sorted by edition id, then warehouse id, and the guide's conditional update (`… WHERE on_hand - reserved >= $qty RETURNING id`); 409 `out_of_stock` naming the lines when it can't; the `reservations` rows (`held`, `expires_at` 15 minutes ahead) and the delayed `reservation.expire` message (`availableAt`) in the same transaction; and commit on payment (`held` to `committed`, `on_hand` unchanged). The proofs come first. Boxes: A2 "Flow 1" (reserve, commit and the proofs).

- **SESSION.md:**
  - Given 10 copies, when 100 order attempts run in parallel, then exactly 10 orders exist, `reserved = 10`, and no constraint error was raised.
  - Given carts with the same titles in opposite orders, when they're placed in parallel, then none deadlocks.
  - Given the last copy and two attempts, then one reserves it, and the other gets 409 `out_of_stock` naming the line.

```text
/diagnose 6.4 reserve and commit: the guide's conditional update in sorted order inside the order's transaction, the reservations row and the reservation.expire message, and commit on payment. Reason through two attempts for the last copy interleaving.
/repro-test 100 parallel order attempts for 10 copies create exactly 10 orders and leave reserved = 10
/repro-test carts with the same titles in opposite orders, placed in parallel, never deadlock
```

- **Commands:** `npm run test:flows`.
- **Done when:** the proofs pass against Testcontainers Postgres.

#### 6.5 · API · Release, expiry, the sweeper and the invariant check
*2 days · implement at High · `/code-review high`*

Covers the release routine: cancel at the provider first (until 7.1, every order takes the "no payment was created" path), then the conditional order update and the guide's release CTE, giving back coupon holds and writing the history, audit and outbox rows. Cancelling an unpaid order goes through the same routine. Also the `reservation.expire` handler; the sweeper, every minute on one instance (`@Cron` with `@OnOneInstance` and `@WithoutOverlapping`), for orders still `pending_payment` 2 minutes past `expires_at`; and the hourly invariant check on one instance, which alerts on any difference. Boxes: A2 "Flow 1" (release, the sweeper, the invariant check).

- **SESSION.md:**
  - Given an unpaid reservation past `expires_at`, when the expiry runs, then the order is `expired`, the reservation `released`, and `reserved` back down.
  - Given an order paid a moment before its expiry runs, then the expiry updates no row and changes nothing.
  - Given a stock level whose `reserved` differs from its open reservations, then the invariant check reports it.
  - Given each concurrency test, then the invariant check passes after it.

```text
/diagnose 6.5 release and expiry: the release routine with the guide's CTE, the reservation.expire handler, the one-instance sweeper and the hourly invariant check
/repro-test an unpaid reservation past expires_at is released, and reserved goes back down
/repro-test the invariant check reports a stock level whose reserved differs from its open reservations
```

- **Done when:** the criteria pass, and `npm run test:flows` runs the invariant check after each proof.

**Sprint 6 is done when** 100 parallel order attempts for 10 copies give exactly 10 orders and `reserved = 10`, carts with the same titles in opposite orders don't deadlock, and the invariant check passes after each run: `npm run test:flows`, in CI.

### Sprint 7 · Checkout and payment

[In the plan](sprint-plan.md#sprint-7--checkout-and-payment): API 8.5 days. Boxes: [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks), "Flow 2".

#### 7.1 · API · The payment provider port
*1.5 days · implement at High · `/code-review high`*

Covers the `PaymentProvider` port (create, cancel, status, refund, settlement report); a fake provider that counts its calls, and fails, times out or succeeds late on command; and the bank-transfer adapter (VietQR through the chosen gateway), built from its documentation. Every call goes through a `@nestjs/resilience` policy (a 10-second timeout and a circuit breaker), with our own payment or refund id as the idempotency key. A QR code that can't be cancelled must expire before the 15-minute reservation does. Boxes: A2 "Flow 2" (the port, the adapter, the fake).

- **You:** the gateway's sandbox account. Confirm its webhook signature scheme, its cancel call and its QR expiry before the adapter is written ([risk 3](sprint-plan.md#risks)).
- **Packages:** `@nestjs/resilience` (exact); the gateway's SDK only if its documentation needs one.

```text
/diagnose 7.1 payment provider: the PaymentProvider port, a fake that counts its calls and fails on command, and the VNPAY adapter from its docs (<link>), every call through @nestjs/resilience with our id as the idempotency key
/repro-test the fake provider sees one create call per payment id, however often the call is retried
```

- **Done when:** the criterion passes, and the adapter creates and cancels a payment in the sandbox.

#### 7.2 · API · The Postgres idempotency store
*1 day · implement at High · `/code-review high`*

Covers `@nestjs/idempotency` at an exact version, and its store in Postgres (`idempotency_keys`), written from the docs' recipe and keeping records 24 hours. The package ships only an in-memory store, and refuses it in production. Boxes: A2 "Flow 2" (the Postgres store).

- **Packages:** `@nestjs/idempotency` (exact).

```text
/diagnose 7.2 idempotency store: the Postgres store from @nestjs/idempotency's docs recipe for the installed version, records kept 24 hours, and its idempotencyStoreContract tests
/repro-test the package's idempotencyStoreContract passes against the Postgres store
```

- **Done when:** the package's `idempotencyStoreContract` tests pass against the store.

#### 7.3 · API · POST /v1/store/checkout
*2 days · implement at High · `/code-review high`*

Covers the guide's [flow 2](guide.md#2-checkout-and-payment), steps 1 to 4: `@Idempotent({ required: true })`, with keys scoped to the customer or a guest's cart. Transaction 1 prices the cart again (409 `price_changed` when `expectedTotal` differs), converts the cart (409 `cart_already_checked_out` when another key got there first), inserts the order and its lines, reserves, holds coupons, inserts the `payments` row, and writes `reservation.expire` and `order.created`. The provider call happens outside any transaction, and transaction 2 records `requires_action`. The answer is 201 with the order and payment details, or 502, 504, or 503 with `Retry-After`; a retry resumes through `UNIQUE (cart_id, checkout_key)`. A COD checkout follows the rows from 6.1 and skips the provider. Boxes: A2 "Flow 2" (the checkout boxes).

- **SESSION.md:**
  - Given five parallel requests with one key, then one order and one provider call; the others get 409 `IDEMPOTENCY_KEY_IN_USE` or the replay.
  - Given the same key with a different body, then 422 `IDEMPOTENCY_KEY_REUSED`; given no key, 400 `IDEMPOTENCY_KEY_REQUIRED`.
  - Given the provider failed, when the same key is retried, then one order and one payment.
  - Given two keys for one cart, then one order and one 409 `cart_already_checked_out`.

```text
/diagnose 7.3 checkout: POST /v1/store/checkout as the guide's flow 2 steps 1 to 4, with @nestjs/idempotency, the cart conversion, and UNIQUE (cart_id, checkout_key) for resumes; nothing inside a transaction waits on the network. Reason through a retry after the provider call failed.
/repro-test five parallel checkouts with one Idempotency-Key create one order and make one provider call
/repro-test a retry with the same key after the provider failed creates no second order or payment
/repro-test two keys for one cart give one order and one 409 cart_already_checked_out
```

- **Done when:** the criteria pass on Testcontainers, with the fake provider.

#### 7.4 · API · Payment webhooks and mark paid
*2 days · implement at High · `/code-review high`*

Covers `POST /v1/webhooks/payments/:provider`, on an app created with `rawBody: true`: `@nestjs/webhooks` at an exact version verifies the signature over the raw body, through a custom `WebhookSignatureScheme` for the gateway; stale timestamps are refused; the route has its own rate and body-size limits; a bad signature gets 401, and a run of them alerts. Each event is one transaction: its id recorded (a duplicate is acknowledged with 200 and skipped), the raw payload kept in `payment_events`, the change applied and the outbox written. Before anything is marked paid, the amount, the currency, our ids in the metadata and the order's current payment are checked, and any mismatch puts the order `on_hold`. Mark paid is one conditional update, with its four "no row" cases. Locally, the gateway's sandbox reaches your machine through a tunnel. Boxes: A2 "Flow 2" (the webhook and mark-paid boxes).

- **SESSION.md:**
  - Given a tampered body, then 401, and nothing changes.
  - Given the same event twice, then the order is marked paid once.
  - Given a success after the order expired, then its lines are reserved again, or the payment is refunded.
  - Given the wrong amount, then the order goes `on_hold`, and an alert is raised.
- **Packages:** `@nestjs/webhooks` (exact).

```text
/diagnose 7.4 payment webhooks: @nestjs/webhooks with a custom WebhookSignatureScheme for VNPAY, event de-duplication in payment_events, the checks before marking paid, and mark paid with its four "no row" cases
/repro-test a tampered webhook body answers 401 and changes nothing
/repro-test the same webhook event twice marks the order paid once
/repro-test a payment that succeeds after its order expired reserves the lines again or refunds
/repro-test a webhook with the wrong amount puts the order on_hold
```

- **Done when:** the criteria pass, and a sandbox payment marks a staging order paid.

#### 7.5 · API · Check now and reconciliation
*1 day · implement at High · `/code-review high`*

Covers the "check now" endpoint the return page calls (a server-to-server status request, applied through the webhook's handler), and reconciliation every 5 minutes on one instance, for payments still `creating`, `requires_action` or `processing` after 10 minutes and refunds still `pending`. It counts what it repairs, and alerts on more than a handful in an hour, or on a success left unpaid for 30 minutes. The daily settlement match waits for the gateway's report format. Boxes: A2 "Flow 2" (check now and reconciliation).

```text
/diagnose 7.5 reconciliation: a check-now endpoint and a 5-minute one-instance job that fetch payment state from the provider and pass it through the webhook's handler, with the counts and alerts
/repro-test with webhooks switched off, reconciliation alone brings a paid order to paid
```

- **Done when:** the criterion passes.

#### 7.6 · API · The flow 2 proofs
*1 day · implement at High · `/code-review high`*

Covers the proofs still open: the API killed between transaction 1 and the provider call, the expiry and the payment webhook fired together 50 times, and events that arrive out of order. Boxes: A2 "Flow 1" and "Flow 2", their proofs.

```text
/repro-test the expiry and the payment webhook for one order, fired together 50 times, always end paid with stock committed, or expired with stock released and the payment refunded
/repro-test killing the API between transaction 1 and the provider call, then retrying with the same key, gives one order and one payment
/repro-test a refund event that arrives before its payment's success still ends in the right state
```

- **Done when:** every flow 1 and flow 2 proof passes in CI.

**Sprint 7 is done when** the flow 2 proofs pass, the expiry racing the webhook 50 times always ends in one consistent state, and reconciliation alone repairs a dropped webhook: `npm run test:flows`, in CI.

### Sprint 8 · Checkout on the web (M2)

[In the plan](sprint-plan.md#sprint-8--checkout-on-the-web-m2): API 2.5 days, web 5.5. Boxes: [A phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks), "Emails, customers and account"; [B phase 2](checklist-b-fe.md#phase-2-commerce-core-5-weeks).

#### 8.1 · API · Order e-mails
*1 day · implement at Medium*

Covers the `notifications` module: outbox handlers in the worker that send the order confirmation, payment received and late-payment refund e-mails through `@nestjs/mail`. Each send is recorded in `notifications`, unique on (event id, template), and that row's id is the e-mail provider's idempotency key where the provider takes one. Boxes: A2 "Emails, customers and account" (the e-mails).

```text
/diagnose 8.1 order e-mails: a notifications module whose outbox handlers send the order confirmation, payment received and late-payment refund e-mails, each recorded once on (event id, template)
/repro-test the same order.paid message handled twice sends one e-mail
```

- **Done when:** the criterion passes, and the three e-mails show in Mailpit.

#### 8.2 · API · Profile, addresses and own orders
*1.5 days · implement at High · `/code-review high`*

Covers the `customers` module: profile and addresses; a customer's own orders, scoped to the owner in the query itself; and cancelling an unpaid order through 6.5's release routine, which is why this step reviews like a stock change. Boxes: A2 "Emails, customers and account" (customers).

- **SESSION.md:**
  - Given another customer's order id, then 404.
  - Given a paid order, when its customer cancels it, then 409 `invalid_transition`.

```text
/scaffold-feature customer account API: profile, addresses, the customer's own orders scoped in the query, and cancelling an unpaid order through the release routine
go
next
```

- **Done when:** the criteria pass, and a cancelled order's stock is released.

#### 8.3 · Web · Checkout
*2.5 days · implement at High · `/code-review high`*

Covers the checkout page, dynamic and never cached: one `Idempotency-Key` per attempt (`crypto.randomUUID()`), reused on retries and double clicks, and new only when the request changes (after confirming a `price_changed` total, or editing the cart); `expectedTotal` sent; a route handler that forwards the key, with the cross-site check; COD or bank transfer. Every answer gets a tested screen state: 409 `price_changed` (show the new totals and ask to confirm), `out_of_stock` (mark the lines), `cart_already_checked_out` (link to the order), `IDEMPOTENCY_KEY_IN_USE` (wait for `Retry-After`, then retry with the same key), a replay (success), and 502, 503 and 504 (a "try again" that keeps the key). Boxes: B2 "Checkout".

- **SESSION.md:** one Given / When / Then per answer above.

```text
/diagnose 8.3 checkout page: one Idempotency-Key per attempt, kept across retries and double clicks, forwarded by a route handler with the cross-site check, and a screen state for every answer in SESSION.md
/repro-test a double click on the place-order button sends one key twice and shows one order
/repro-test a 409 price_changed shows the new total and asks to confirm, and the confirmed retry sends a new key
```

- **Done when:** each answer's screen state has a passing test.

#### 8.4 · Web · The transfer QR and the confirmation page
*1.5 days · implement at High · `/code-review high`*

Covers the bank-transfer QR from the 201 answer, with a countdown that ends before the reservation does; and a confirmation page that never trusts the redirect. It shows "confirming your payment", asks the API to check now, and polls the order until it's paid, expired or on hold. Boxes: B2 "Payment confirmation".

```text
/diagnose 8.4 transfer QR and confirmation: the QR and its countdown from the checkout answer, and a confirmation page that asks the API to check now and polls the order until it is paid, expired or on hold
/repro-test opening the return address of an unpaid order shows "confirming", never "paid"
```

- **Done when:** the criterion passes, and a sandbox payment turns the page to paid.

#### 8.5 · Web · Account pages
*1 day · implement at Medium*

Covers the account pages, dynamic: orders with their status, payment status and shipments; addresses and profile; and cancel for an unpaid order. Boxes: B2 "Account".

```text
/scaffold-feature account pages: orders with their status, payment status and shipments, addresses and profile, and cancel for an unpaid order, through the API from 8.2
go
next
```

- **Done when:** Playwright cancels an unpaid order from the account.

#### 8.6 · Web · The journey on staging
*Half a day · implement at Medium*

Covers a Playwright journey from the home page to an order in the account: a book, the cart, checkout, payment in the gateway's sandbox, the confirmation and the account, once with COD and once with bank transfer. You can write it at the start of the sprint; it turns green when 8.5 lands. Boxes: B2 "End to end". That box's journey also finds the order in the admin, which comes in sprint 9, and runs on each pull request's preview environment; the plan asks only for staging.

```text
/repro-test the journey from the home page to an order in the account, once with COD and once with bank transfer in the gateway's sandbox
```

- **Done when:** both journeys pass on staging.

**Sprint 8 is done when (M2)** the journey passes on staging for both COD and bank transfer.

### Sprint 9 · Admin: orders and shipping

[In the plan](sprint-plan.md#sprint-9--admin-orders-and-shipping): API 4.5 days, web 3.5. Boxes: [A phase 3](checklist-a-be.md#phase-3-operations-4-weeks), "Fulfilment and shipping"; [B phase 3](checklist-b-fe.md#phase-3-operations-4-weeks), "Orders".

#### 9.1 · API · Staff sign-in
*1.5 days · implement at High · `/code-review high`*

Covers staff sign-in through one OIDC provider, with MFA enforced there and checked in the token's `amr` or `acr`; an allow-list; and the roles (catalogue manager, inventory clerk, customer service, finance, marketing, admin) mapped to permission strings such as `orders:refund`. Boxes: A0 "Identity and access", the staff boxes.

- **You:** create the OIDC application at the provider, with the admin host's redirect address.

```text
/diagnose 9.1 staff sign-in: OIDC through @nestjs/authentication with <provider>, an allow-list, roles mapped to permission strings, and the amr check for MFA
/repro-test a staff member who isn't on the allow-list gets 403 on every admin route
```

- **Done when:** the criterion passes, and a staff account signs in on staging.

#### 9.2 · API · Admin orders
*2 days · implement at High · `/code-review high`*

Covers `/v1/admin/*` with its guard, permissions and rate limits; `If-Match` on every change (428 when it's missing, 412 when it's stale), from the order's `version`; order search, and the timeline from the status history; and cancel, hold and release with a reason, and "COD collected", each through `OrderStateMachine`. Boxes: A3 "Fulfilment and shipping" (hold and release); A2 "Flow 3" (`If-Match` on staff actions).

- **SESSION.md:**
  - Given a stale `If-Match`, then 412; given none, 428.
  - Given a role without the cancel permission, when it cancels an order, then 403.
  - Given a delivered COD order, when staff mark the cash collected, then it's paid.

```text
/scaffold-feature admin orders API: search, timeline, cancel, hold and release with a reason, and COD collected, each change through OrderStateMachine with If-Match and a permission
go
next
```

- **Done when:** the criteria pass.

#### 9.3 · API · Shipments
*1 day · implement at High · `/code-review high`*

Covers shipments with tracking codes. Marking one shipped lowers `on_hand` and `reserved`, makes the reservations `fulfilled` and writes a `shipment` movement, in one transaction with the order's transition, and the order follows its shipments to `shipped` and `delivered`. Carrier labels and split shipments aren't in this sprint. Boxes: A3 "Fulfilment and shipping".

```text
/diagnose 9.3 shipments: a shipment with a tracking code whose "shipped" lowers on_hand and reserved, marks the reservations fulfilled and writes a shipment movement, in one transaction with the order's transition
/repro-test shipping an order lowers on_hand and reserved by its quantities and writes one shipment movement per line
```

- **Done when:** the criterion passes, and the invariant check still passes after it.

#### 9.4 · Web · The admin area
*2 days · implement at High · `/code-review high`*

Covers an admin route group that loads none of the 3D code, served on the admin subdomain, mostly client-side, noindex and never cached; `__Host-` cookies scoped to that host; staff sign-in through the OIDC provider, finished in a route handler that goes through the API; navigation built from the staff member's roles, which is cosmetic, since the API decides; and `/api/bff/[...path]`, which forwards only to the API's admin paths, with the token and the cross-site check. Read Next's guides on route groups, `proxy.ts` and cookies first. Boxes: B0 "Auth" (staff and the bff); B3, the admin's setup.

- **Packages:** the guide names shadcn/ui, TanStack Table and Query, react-hook-form and zod for the admin; approve each as Claude asks. The storefront's own query cache (`lib/api/queryClient.ts`) may do instead of TanStack Query.

```text
/diagnose 9.4 admin area: a route group on its own host that loads no 3D code, __Host- cookies, staff sign-in through the API, and /api/bff/[...path] forwarding only to the API's admin paths. Read node_modules/next/dist/docs/ on route groups, proxy.ts and cookies first.
/repro-test the admin's first load fetches no three.js chunk
/repro-test /api/bff refuses a path outside the API's admin paths, and a cross-site request
```

- **Done when:** the criteria pass, and staff sign in on staging's admin host.

#### 9.5 · Web · Order screens
*1.5 days · implement at Medium*

Covers the order table (search, cursor pages, the API's own filter and sort names) and the order page: the timeline, cancel (with `If-Match`; a 412 shows what changed), hold and release with a reason, ship with a tracking code, COD collected, and a printable packing slip. Boxes: B3 "Orders"; B2 "Admin: orders".

```text
/scaffold-feature admin order screens: a table with search and cursor pages, and an order page with its timeline, cancel, hold and release, ship with a tracking code, COD collected and a printable packing slip; a 412 shows what changed
go
next
```

- **Done when:** Playwright takes an order from paid to shipped through the screens.

**Sprint 9 is done when** staff take an order from paid to delivered on staging without touching the database.

### Sprint 10 · Admin: catalogue, stock and content

[In the plan](sprint-plan.md#sprint-10--admin-catalogue-stock-and-content): API 5 days, web 3.5. Boxes: [A phase 1](checklist-a-be.md#phase-1-catalog-4-weeks), the admin endpoints, and [A phase 3](checklist-a-be.md#phase-3-operations-4-weeks), "Inventory operations"; [B phase 1](checklist-b-fe.md#phase-1-catalog-4-weeks), "Admin: catalog and content".

#### 10.1 · API · Catalogue editing
*2 days · implement at High*

Covers creating and editing a book (summary, a price with dates, design, detail, an ISBN-13 check digit, and 409 on a duplicate ISBN), shelf order and picks, featured books, publish scheduling (a one-instance job), and edits to policy pages and site settings. Every edit takes `If-Match` and writes an audit row and an outbox message in one transaction, so that the web gets the right tags. Boxes: A1 "Catalog module" (the admin endpoints and scheduled publishing) and "Content module".

- **SESSION.md:**
  - Given an edit with a stale `If-Match`, then 412, and nothing changes.
  - Given a book edit, then the web receives the tags `docs/api.md` lists for it.
  - Given a bad ISBN-13 check digit, then 400; given a duplicate ISBN, 409.

```text
/scaffold-feature admin catalogue API: create and edit a book (summary, dated price, design, detail), shelf order and picks, featured books, publish scheduling, policy pages and site settings; each edit with If-Match, an audit row and an outbox message in one transaction
go
next
```

- **Done when:** the criteria pass.

#### 10.2 · API · Pictures
*1.5 days · implement at Medium*

Covers upload to object storage through `@nestjs/storage`, with MinIO added to `docker-compose.yml` for local work; renditions for `sm` and `lg`; the cover colours computed on upload, the way the web's `scripts/bake-cover-colours.mjs` computes them today; the `ImageAsset` answer; and `Access-Control-Allow-Origin: *` on the picture host, because the 3D scene draws pictures into WebGL. The host goes into the web's `NEXT_PUBLIC_IMAGE_SOURCES`. Boxes: A1 "Catalog module" (cover upload).

- **Packages:** `@nestjs/storage`, `sharp`.

```text
/diagnose 10.2 pictures: upload through @nestjs/storage to MinIO locally, sm and lg renditions, cover colours computed on upload as ../bookstore-web/scripts/bake-cover-colours.mjs does, and CORS on the picture host for WebGL
/repro-test an uploaded cover answers an ImageAsset with sm and lg renditions and its colours
```

- **Done when:** the criterion passes, and an uploaded cover shows on the 3D shelf.

#### 10.3 · API · Receiving and adjustments
*1.5 days · implement at High · `/code-review high`*

Covers receiving (a `receiving` movement) and adjustments with reason codes, each a new movement; and the shortage answer: an adjustment that would take `on_hand` below `reserved` is refused by the check constraint, and the answer lists the order lines holding the stock. Boxes: A3 "Inventory operations" (adjustments and shortages) and "Purchasing" (receiving).

```text
/diagnose 10.3 receiving and adjustments: movements with reason codes, and the shortage answer that lists the order lines holding the stock when the check constraint refuses an adjustment
/repro-test an adjustment below reserved is refused with the affected order lines, and on_hand doesn't change
```

- **Done when:** the criterion passes, and the invariant check passes after it.

#### 10.4 · Web · Catalogue and stock screens
*2.5 days · implement at Medium*

Covers the book editor (it sends `If-Match`, and a 412 shows "changed since you opened it" with a reload), the price and stock panel (dated prices, receiving, adjustments with a reason, the shortage list), shelf order, featured picks and cover upload. Boxes: B1 "Admin: catalog and content"; B3 "Inventory".

```text
/scaffold-feature admin catalogue screens: the book editor with If-Match and its 412 state, a price and stock panel with receiving, adjustments and the shortage list, shelf order, featured picks and cover upload
go
next
```

- **Done when:** Playwright adds, prices, stocks and publishes a book through the screens.

#### 10.5 · Web · Policy and settings editors
*1 day · implement at Medium*

Covers editors for the policy pages, with rich text as blocks, never HTML, and for the site settings; each save refreshes the storefront through the API's webhook. Boxes: B1 "Admin: catalog and content".

```text
/scaffold-feature admin editors for the policy pages, with rich text as blocks, and the site settings
go
next
```

- **Done when:** an edited policy shows on the storefront within seconds.

**Sprint 10 is done when** a new book is added, priced, stocked and published from the admin, and appears on the storefront through the webhook.

### Sprint 11 · Refunds, returns, coupons, reports (M3)

[In the plan](sprint-plan.md#sprint-11--refunds-returns-coupons-reports-m3): API 5 days, web 3. Boxes: [A phase 3](checklist-a-be.md#phase-3-operations-4-weeks) and [B phase 3](checklist-b-fe.md#phase-3-operations-4-weeks).

#### 11.1 · API · Refunds
*2 days · implement at High · `/code-review high`*

Covers the refund cap as one conditional update (`refunded_minor + $amount <= captured_minor`) backed by its `CHECK`; the `refunds` row (`pending`) in the same transaction, its id the provider's idempotency key, and the provider called after the commit; the refund's webhook moving it to `succeeded`, or to `failed`, which gives the amount back; line refunds by net amount; the admin refund endpoint, with an `Idempotency-Key` and `orders:refund`; and cancelling a paid order (release, then a full refund). The plan leaves out step-up sign-in for large refunds. Boxes: A2 "Flow 3" (the refund cap and its proof); A3 "Returns and refunds" (the endpoint and cancel).

```text
/diagnose 11.1 refunds: the refund cap as one conditional update with its CHECK, the pending refunds row as the provider's idempotency key, the provider called after the commit, and line refunds by net amount
/repro-test two parallel partial refunds that together exceed the captured amount: exactly one succeeds
/repro-test a failed refund gives its amount back to the payment
```

- **Done when:** the criteria pass, and a sandbox refund completes on staging.

#### 11.2 · API · Returns
*1 day · implement at High · `/code-review high`*

Covers a simple return flow (`requested`, `approved`, `received`, `inspected`, `closed`), a restocking movement for each item inspected as sellable, and its refund by the line's net amount. Boxes: A3 "Returns and refunds" (the module).

```text
/scaffold-feature returns: requested, approved, received, inspected and closed, with a restocking movement for sellable items and a refund by each line's net amount
go
next
```

- **Done when:** a return restocks and refunds on Testcontainers, and the invariant check passes after it.

#### 11.3 · API · Coupons, reports, customer data, the audit log and dead letters
*2 days · implement at Medium*

Covers coupon admin (create, limits, end dates); a sales CSV, run on the primary, because the plan leaves out the read replica the guide puts reports on; customer data export and delete, where orders stay for the accounts and the person is removed or anonymized; the endpoint behind the audit log viewer; and the dead-letter endpoints over `OutboxDeadLetters` (list, requeue, and purge once reviewed). Boxes: A3 "Promotions" (coupons) and "Audit, reports, customers and settings"; A1 "Flow 4" (the dead-letter endpoints).

```text
/scaffold-feature coupon admin API: create, edit and end coupons with their redemption limits
/scaffold-feature admin read endpoints: the audit log, a sales CSV by title and by day, and the outbox dead letters with requeue and purge
/diagnose customer data export and delete: what an export holds, and what a delete removes or anonymizes while orders stay for the accounts
```

- **Done when:** each part has its tests, and a requeued dead letter is handled.

#### 11.4 · Web · Operations screens
*3 days · implement at High for refunds, Medium for the rest · `/code-review high` on the refund branch*

Covers the refund screen (one `Idempotency-Key` per refund attempt, line refunds by net amount) and the return steps; coupons; the audit log viewer; the dead-letter list with requeue; and the coupon field at checkout, which makes a new `Idempotency-Key` when it changes the request. Boxes: B3 "Orders" (refunds and returns), "Customers and merchandising" (coupons) and "Settings" (the audit log and dead letters); B2 "Checkout" (the coupon field).

```text
/scaffold-feature admin refund and return screens: a refund with one Idempotency-Key per attempt, line refunds by net amount, and the return steps
/scaffold-feature admin coupons, the audit log viewer and the dead-letter list with requeue
/diagnose the coupon field at checkout: where it sits, what each API answer shows, and when it makes a new Idempotency-Key
```

- **Done when:** Playwright refunds a line and applies a coupon at checkout on staging.

**Sprint 11 is done when (M3)** staff run a full day on staging from the admin screens alone. Each time someone still needs the database, note it in A3's **Fill in** line.

### Sprint 12 · Hardening and launch (M4)

[In the plan](sprint-plan.md#sprint-12--hardening-and-launch-m4): 8 days across both repos. Boxes: [A phase 5](checklist-a-be.md#phase-5-hardening-before-launch) and [B phase 5](checklist-b-fe.md#phase-5-hardening-before-launch).

#### 12.1 · Both · Load tests
*1.5 days*

Covers k6 scripts in `load-tests/`, with thresholds that fail the run, for catalogue reads and a checkout rush. They run against staging with a 10k-title seed, never against sanhobooks.com, in three profiles: load (50 virtual users, p95 under 300 ms, errors under 1%), stress (stepping from 50 to 400) and peak (10 to 500 in 10 seconds, errors back under 1% within a minute, no copy oversold). The numbers decide whether the parts the plan left out (the cache Redis, a replica, a connection pooler) come in. Boxes: A5 "k6 load tests"; B5 "Launch rush through the web app".

```text
/diagnose 12.1 load tests: k6 scripts for catalogue reads and a checkout rush with the testing rule's three profiles and thresholds, run against staging on a 10k-title seed
/baseline the checkout rush: the peak profile against 20 copies of one title
/diagnose the k6 results: the first limit hit, and two options
```

- **Commands:** `winget install k6 --source winget`, then `k6 run load-tests/catalogue.js`* and `k6 run load-tests/checkout-rush.js`*.
- **Done when:** the three profiles pass their thresholds, and the results are in A5's **Fill in** line.

#### 12.2 · Both · Security and code review
*1 day*

Covers `/code-review high` on the API's money paths (it takes a path as its target), a security review of the web's route handlers and checkout CSP, and `/security-review` on each hardening branch before it merges, since that command reviews a branch's pending changes. Each finding becomes a step through the loop. Boxes: A5 and B5, the security review.

```text
# in bookstore-api: the money paths, one at a time
/code-review high src/modules/inventory
/code-review high src/modules/orders
/code-review high src/modules/payments
# in bookstore-web
Review app/api and proxy.ts for security: the cross-site checks, cookie scope, what /api/bff forwards, the revalidate HMAC and the checkout CSP; each finding with file:line and a failure scenario
# on each hardening branch, before it merges
/security-review
```

- **Done when:** every blocking finding is fixed through the loop, or written down with a reason.

#### 12.3 · Both · Bot protection, the checkout CSP and budgets
*2 days · implement at High · `/code-review high`*

Covers bot protection on sign-in and checkout (one provider, checked by the API too); a strict Content-Security-Policy on checkout, with a reviewed list of the gateway's scripts; Lighthouse CI on the home page, a book page and checkout (LCP under 2.5 s, CLS under 0.1, TBT under 200 ms, confirmed against the 3D home page before CI enforces them); and a bundle limit that counts the 3D chunk on its own. Boxes: A0 "Bot protection on sign-in and checkout"; B2 the checkout CSP and bot protection; B5 "Budgets enforced in CI".

- **Packages:** `@lhci/cli` (dev), a bundle-size checker, and the bot-protection provider's library.

```text
/baseline Lighthouse on the production build for the home page, a book page and checkout, median of 5 runs
/diagnose 12.3 CSP and budgets: a CSP for checkout that allows only the gateway's scripts, Lighthouse CI with the budgets in SESSION.md, and a bundle limit that counts the 3D chunk on its own. Read node_modules/next/dist/docs/ on CSP first.
```

- **Done when:** CI fails a pull request that breaks a budget, and checkout loads only the reviewed scripts.

#### 12.4 · Infrastructure · Production, alerts and runbooks
*1.5 days · mostly you*

Covers production, with its secrets in a secrets manager and its own Observe key pair; alerts on the oldest outbox message (over a minute), dead letters (over 0), invariant differences, reconciliation repairs, runs of bad webhook signatures and the service targets; and a runbook for each, plus an open circuit to the gateway, secret rotation, pages left stale because revalidation failed, sign-in and refresh failures, and the gateway's scripts being down. Boxes: A5 runbooks, alerts and secret rotation; B5 runbooks and alerts.

```text
Draft docs/runbooks/<alert>.md for each alert in SESSION.md: what it means, how to confirm it, what to do, and how to close it
```

- **Done when:** each alert fires once in a drill on staging, and its runbook got someone to the fix.

#### 12.5 · Infrastructure · The restore drill
*Half a day · you*

Restore production's database to a point in time on a new instance, then measure the data lost (5 minutes at most) and the time until the site is back (1 hour at most). Write both into A5's **Fill in** line. Boxes: A5 "Disaster recovery".

- **Done when:** both numbers are within their targets.

#### 12.6 · Both · The cut-over rehearsal and the launch
*1.5 days · you, with Claude for the checklist*

Covers entering the real opening stock (the public store only says "in stock"), a rehearsed switch to production (the web's `SANHO_API_URL`, DNS and the webhook secret), and the launch conditions in the [answers to the open decisions](sprint-plan.md#answers-to-the-open-decisions): payments leave sandbox mode only with a merchant account, a legal review of the policies and a penetration test. Boxes: A5 "Every flow proof green on the release candidate"; B5.

```text
Draft a cut-over checklist from docs/sprint-plan.md's sprint 12 and both checklists' phase 5: each step, who does it, how to check it, and how to roll it back
```

- **Done when:** the rehearsal runs end to end with no step improvised.

**Sprint 12 is done when (M4)** every proof passes on the release candidate, and the restore drill meets its targets.

## 8. When something goes wrong

| What happens | What to type or do |
|---|---|
| A new test fails for the wrong reason: a compile error, a missing setting, a refused connection | `It fails with <error>. Make it fail on the assertion.` For Testcontainers, check that Docker Desktop is running |
| Claude edited a test to make it pass | `git restore <test file>`, then `The test is the spec: make the code pass it unchanged` |
| Claude uses an API the installed version doesn't have | `Check that in node_modules (the package's types; for Next, node_modules/next/dist/docs/) and cite the file` |
| A step grows past its card | `Stop. List what's done and what's left.` Then put what's left into a new step with its own `SESSION.md` |
| A bug with no known cause | `/debug <input> -> expected <x>, got <y>`, as in [section 4](#4-other-routines) |
| Something got slow | `/baseline` first, then `/diagnose`, as in [section 4](#4-other-routines) |
| CI fails | `/debug CI job <job> fails: <the error lines from its log>` |
| A rule or a skill disagrees with the guide | The guide wins. Say so in the conversation, then fix the rule in `claude-kit` and copy it in again ([section 4](#4-other-routines)) |
| A web build fails while the stand-in is in use | Don't retry at once: it reads sanhobooks.com. Read the `[api]` lines first |
| An error on staging or in production | In Observe, open it and click **Copy agent prompt**, then paste that into the conversation. On Observe's Pro plan, its MCP server answers directly: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp` |
| The conversation is long, and Claude loses the thread | Start a new conversation. `SESSION.md` carries the step |
