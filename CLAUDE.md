# Project instructions: bookstore-api

@AGENTS.md

The bookstore's API: NestJS 12 on Node.js 24, PostgreSQL through Drizzle, Redis. It is a modular monolith built as one image and run as two processes: `src/main.ts` serves HTTP, and `src/worker.ts` runs the outbox relay, queues and scheduled jobs. The storefront is a separate repo beside this one, `bookstore-web`. The two share only the contract: the OpenAPI spec this API publishes, described in `bookstore-web/docs/api.md`.

What to build is in `docs/`: `guide.md` is the design (section 3 is this repo), `checklist-a-be.md` has the boxes, `sprint-plan.md` has the order. Area rules live in `.claude/rules/` and load when you read or edit matching files. If you reach files through the shell instead, read the matching rule file first.

## Commands
<!-- Update this list when a script is added or renamed. -->
- Install: `npm install` (Node 24.9 or later, as `engines` and `.nvmrc` say; Jest needs it to load Nest 12's packages)
- Dev: copy `.env.example` to `.env`, then `npm run start:dev`: the API on http://localhost:4000, and `curl.exe -i http://localhost:4000/health/live` to check it. `src/config/env.ts` checks every variable at startup, and a missing or malformed one stops the boot with an error naming it
- Typecheck: `npm run typecheck` (`tsc --noEmit`, tests included)
- Lint and format: `npm run lint` (oxlint, type-aware), `npm run format`
- Tests: `npm test` (unit), `npm run test:e2e` (supertest). One file: `npm test -- src/path/to/file.spec.ts`. The e2e tests take their environment from `test/setup-env.ts`, never from `.env`, and build the app with `createTestApp()` (`test/create-test-app.ts`), which calls `configureApp()` as `main.ts` does. Tests of a whole process start it with ts-node (`test/support.ts`)
- Module boundaries: `npm run deps:check` (dependency-cruiser, rules in `.dependency-cruiser.cjs`). Code outside a module imports only its `index.ts`; an `index.ts` imports nothing from its own `infra/`, and no other file re-exports from it
- Local services: `docker compose up -d`, then `docker compose ps` until all three are healthy, each published on 127.0.0.1 only: Postgres 18 on host port 5433 (user, password and database `bookstore`), Valkey 8 as the Redis on 6379, Mailpit with SMTP on 1025 and its inbox at http://localhost:8025
- Still to come: `npm run test:int` (step 1.3: integration on Testcontainers; Docker must be running), `npm run test:flows` (step 3.3: the guide's flow proofs)

## How to work
- Work in small, reviewable steps. Don't edit files until the plan is agreed; when I say "go", implement only the agreed step.
- If `SESSION.md` exists, read it before any task. Its acceptance criteria are the spec; its constraints are hard limits.
- Cite file:line for every claim about the code.
- If something is ambiguous, ask instead of assuming.
- Match existing patterns (naming, error handling, test style) before introducing new ones.
- Keep diffs minimal. Don't reformat or rename unrelated code. No new dependencies without asking.
- Never modify an existing test to make it pass. If a test looks wrong, explain why and stop.
- After each change, report: files changed, assumptions made, and the exact command that verifies it.
- Commit only when I ask.
- NestJS 12 is newer than what you remember. Before using one of its APIs, check the installed types in `node_modules`, the `nestjs` skills in `.claude/skills/`, or the docs chapter `AGENTS.md` points to. Check Nest's first-party packages before adding a library or writing your own.
- This project is CommonJS and its tests run on Jest. The Nest skills' examples assume ESM and Vitest: here it is `jest.fn()`, and relative imports have no `.js`.
- The design decisions are the guide's. If a rule, a skill or a package default disagrees with `docs/guide.md`, follow the guide and say so.

## Code rules
- TypeScript strict. No `any`, no `@ts-ignore`, no `as` casts to silence errors or on external data, no non-null `!` without a stated reason.
- Every async call is awaited or deliberately handled. No floating promises, no `forEach(async ...)`.
- Validate all external input at the boundary: request bodies, queries and params with class-validator DTOs through the global `ValidationPipe`; env vars at startup; provider and webhook payloads before they are used.
- Never swallow errors. Log them with context. Never expose stack traces, SQL or driver messages to clients.

## Workflow
For any fix, optimization or feature, follow this order:
1. `/diagnose <task>`: read-only analysis, root causes with file:line, two fix options.
2. `/repro-test <behavior>` for a bug or feature, or `/baseline <target>` for an optimization: evidence before change.
3. `/implement <option>`: the agreed minimal change.
4. `/verify`: typecheck, lint, tests, after-numbers, mutation check, uncovered edge cases.

Use `/debug <symptom>` when the cause of a bug is unknown, `/scaffold-feature <feature>` to build a new module phase by phase, and the `diff-reviewer` subagent for a fresh review before committing. Branches that touch money, stock or sign-in also get `/code-review high`.

## Definition of done
- The failing test now passes, unchanged.
- Typecheck and lint are clean, and the full test suite is green, including `test:int` and `test:flows` once they exist.
- Optimizations report before and after numbers from the same measurement.
- An endpoint change comes with the regenerated OpenAPI spec, and a schema change with its migration.
- The diff contains no unrelated changes.
