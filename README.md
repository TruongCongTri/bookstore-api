<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
$ cp .env.example .env
$ docker compose up -d
$ npm run db:roles
$ npm run db:migrate
```

The API checks its variables in `.env` at startup, and a missing or malformed one stops it with an error naming the variable.

It connects to Postgres as `DATABASE_URL`'s role, which reads and writes rows but can't create, alter or drop a table. `npm run db:roles` makes that role and the migration role (`MIGRATION_DATABASE_URL`), logged in as `DATABASE_ADMIN_URL`, the compose superuser; run it again to change a password. It takes back any grant that lets the app's role create a table or a schema, and refuses, changing nothing, roles it can't put right: one with `CREATEDB`, say, or an app role that can create through another role. `npm run db:migrate` applies the migrations in `drizzle/` as the migration role. The API never migrates at boot.

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

It listens on `PORT`, 4000 locally (the web's dev server has 3000). To check it:

```bash
$ curl -i -H "X-Request-Id: abc" http://localhost:4000/health/live
$ curl -i http://localhost:4000/health/ready
```

`/health/live` says the process is up. `/health/ready` says Postgres and Redis answer, or answers 503 naming the one that doesn't. After `SIGTERM`, `/health/ready` answers 503 for `SHUTDOWN_GRACE_MS` (5 s) while the API goes on serving, so that the load balancer stops sending requests. Then the server closes, the requests in flight finish, and the database pool and the Redis client close last. `/health/live` answers 503 during the grace period too: terminus fails every check once shutdown begins.

Logs are JSON lines, on stdout (errors on stderr), each carrying the request id: the caller's `X-Request-Id` when it's a short token, a new one otherwise. Responses return it in `X-Request-Id`. NestJS Observe stays off until `npx @nestjs/observe link` writes its keys to `.env`.

## Database

- A module's tables live in `src/modules/<module>/infra/tables.ts`, built with the column helpers in `src/infra/database/columns.ts`: UUIDv7 ids that Postgres makes, `timestamptz`, money as a `bigint` count of minor units with a `char(3)` currency (`minorUnits()` in `src/common/money.ts` gives each currency's), and a `version` column on what admins edit. Column names are the keys in snake_case.
- After a schema change, `npm run db:generate -- --name <what-changed>` writes the migration to `drizzle/`. Commit it with the change.
- drizzle-kit runs every pending migration in one transaction, so no migration can use `CREATE INDEX CONCURRENTLY`. A migration that waits on a lock fails after 5 s, instead of holding up every query behind it: run it again when the table is quieter.
- A write goes through `Transactions.run(tx => ...)`. When Postgres stops it on a deadlock or a serialization failure, it runs again, at most 3 more times. A write that breaks a unique or check constraint answers 409 (`code: "conflict"`), and other database errors a generic 500, both as problem documents (see HTTP conventions). Logs name the SQLSTATE and the constraint, never the query's values.
- A query still unanswered after 10 s fails, and its connection is closed, so a network that stops answering can't leave every connection in the pool taken. The OS probes a connection quiet for 10 s, and closes it once Postgres stops answering.

## HTTP conventions

The contract with the storefront is `openapi.json`, an OpenAPI 3.0 document. `npm run openapi` builds the app, then writes it from the routes and the DTOs, which the `@nestjs/swagger` plugin describes from their types, class-validator rules and comments. The plugin calls every `number` a number, so an integer field also takes `@ApiProperty({ type: 'integer' })`. Commit it with any change to a route or a DTO. It reads the environment as the API does, so `DATABASE_URL` must be set, but it connects to nothing. Outside production, http://localhost:4000/docs browses the same document and `/docs-json` serves it.

- **Route groups:** `@StoreController('books')` serves `/v1/store/books`, `@AdminController` serves `/v1/admin/...` and `@WebhookController` serves `/v1/webhooks/...` (`src/common/route-groups.ts`). The health checks stay at `/health/*`, outside the groups and the document.
- **Validation:** each body, query and path parameter typed as a DTO class is checked by that class, and its values reach the handler converted, as the DTO's class.
  - A field the DTO doesn't declare is refused, and so is one named like a member of `Object.prototype` (`valueOf`, `__proto__`), which class-transformer would otherwise drop without a word. A body that isn't a DTO, as a webhook's may be, is left as it came.
  - A parameter typed as a primitive, such as `@Param('id') id: number`, is converted but never checked: `abc` reaches the handler as `NaN`. So a route takes its path parameters as a DTO: `@Param() { id }: IdParamDto` for a public id, a positive integer that Postgres's `integer` holds, or `UuidParamDto` (`src/common/params.dto.ts`).
  - An integer in a query or a path is read only when it's written in digits, after a minus at most (`integerFrom`, `src/common/integers.ts`): `0x10`, `1e1` or ` 10` is a 400.
- **Errors:** every error is an RFC 9457 problem document, `application/problem+json`, with `type`, `title`, `status`, `code` and `requestId` (the `X-Request-Id`).
  - Below 500, a `detail`. For `code: "validation_failed"`, also the failing fields in `errors`, named as the request names them: `limit`, `filter[ids]`, `lines[0].quantity`.
  - An `HttpException`'s code is its `errorCode`, as in `new ConflictException('…', { errorCode: 'out_of_stock' })`, or else its status's name in snake case, such as `not_found`.
  - An unexpected error answers a generic 500 and goes to the log with its stack.
  - The health checks keep terminus's report.
- **Lists:** a list takes `limit` (1 to 100, 24 by default), `cursor` (the previous page's `meta.nextCursor`), `sort` and `filter[name]`, and answers `{ "data": [...], "meta": { "nextCursor": ..., "limit": ... } }`.
  - `defineList()` (`src/common/pagination.ts`) names a list's sorts with the types of their keys, and makes and reads its cursors. A cursor is unsigned base64url JSON of the list, the sort and the last row's key, read back strictly: one made by another list or for another sort, or one that isn't a cursor, is a 400 naming `cursor`. So is one whose key holds a value Postgres would refuse: an integer beyond its `integer`, or a text with NUL.
  - A list's query DTO extends `PageQueryDto`, takes `sort` with `@IsIn(list.sorts)` and `filter` with `@ListFilter(() => XFilterDto)`. `@IdList()` reads `filter[ids]=3,1,2`: at most 100 positive integers that Postgres's `integer` holds.
  - A parameter, a sort or a filter the list doesn't take is a 400 naming it as the query wrote it, such as `filter[nope]`, on a list without filters too.
  - Express reads `filter[ids]` as one flat key. `parseQuery` (`src/common/query.ts`) is the one place that reads it.
- **Admin edits:** `@IfMatchVersion()` gives the version the caller read.
  - Without `If-Match`, or with `*`, the edit is a 428.
  - A value that isn't a version of ours in quotes (a weak ETag, say) is a 412, and so is a stale version: throw `StaleVersionException` when the conditional `UPDATE ... WHERE version = ...` changes nothing.
  - The answer's `ETag` is the new version, `etagOf(version)`, such as `"3"`.

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# integration tests: Postgres 18 and Valkey 8 in Docker, through Testcontainers
$ npm run test:int

# test coverage
$ npm run test:cov
```

The unit and e2e tests need no Postgres or Redis. The e2e run starts one Jest worker per five CPU threads, at least one (`maxWorkers` in `test/jest-e2e.json`): the tests that start the whole app with ts-node give each boot 30 s, and with every file running at once they came within a few seconds of it. The integration tests need Docker running, and each test file gets a database of its own, a copy of the one the run migrates. Their containers publish ports on 127.0.0.1 only and run without Ryuk, Testcontainers' cleanup container: the run stops them, and `docker ps -a --filter label=bookstore-api.int` finds any that a crashed run left.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
