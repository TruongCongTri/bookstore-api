# B: Frontend checklist (`bookstore-web`)

Use this to build `bookstore-web` from [guide.md](guide.md), one roadmap phase at a time. Every step the guide gives the web app has a box here; the API's steps are in [A: Backend checklist](checklist-a-be.md). Each box that adds behaviour goes through [the loop](#the-loop-for-every-step), which is the small-problem routine run one step at a time. Tick each box as you go. The links under each heading jump to the two tables below and to the part of the guide the steps come from.

**The storefront's read side already exists.** It was built before this checklist, to a different layout from the one phases 0 and 1 describe: no `src/` folder, no `[locale]` segment, no shadcn in the storefront, and `/book/[slug]` where the boxes say `/books/[slug]`. The guide's [section 4](guide.md#as-built) describes it as built. Where a box and the site disagree, the site stays: tick the box if the site already does what it asks, and skip it if it only asks for the old layout. The [sprint plan](sprint-plan.md) follows the site as built.

## Kit

| Playbook section | File in the kit | How it loads |
| --- | --- | --- |
| Session rules | `CLAUDE.md` in `bookstore-web`, from the kit's `web/` folder (copied in phase 0; it loads `AGENTS.md`), plus `/pair-session` | Every session / on command |
| Conventions for each area | `.claude/rules/`: `architecture.md`, `contracts.md`, `web.md`, `testing.md` | `architecture.md` every session; the others when Claude reads or edits a matching file |
| Spec for the current step | `SESSION.md`, kept out of git | Read by every workflow skill |
| Repo map + diagnosis | `/repo-map`, `/diagnose` | On command; edit tools removed for that turn |
| Failing test | `/repro-test` (Vitest and React Testing Library for components, Playwright for journeys) | On command |
| Implementation | `/implement` | On command; uses your current effort |
| A whole route, one phase at a time | `/scaffold-feature` | On command |
| Verify + mutation check + edge cases | `/verify` | On command |
| Fetch waterfalls, re-renders | `optimize-patterns` skill | Automatic when relevant |
| `Idempotency-Key` rules the checkout must follow | `slice-patterns` skill | Automatic when relevant |
| Debug a bug | `/debug` | On command or automatic |
| Diff review | `diff-reviewer` subagent (Opus, read-only). Its Web row checks for `res.json() as T`, a second copy of an API type, calls to the API from the browser, server settings behind `NEXT_PUBLIC_`, and `"use client"` on pages | Ask for it by name, or automatic |
| Branch and security review | `/code-review high`, `/security-review` | On command |

## Model and effort plan

| Step | Model · effort | Mode | Why |
| --- | --- | --- | --- |
| Before you start: decisions | None | — | The business owns these answers |
| Loop 1: spec | None | — | You own the spec |
| Loop 2: diagnose | Opus 5.5 · High | Plan | Reading unfamiliar code needs capability; High verifies its file:line claims |
| Loop 3: failing test | Opus 5.5 · High | Manual | The tests are the spec; they must fail for the right reason |
| Loop 4: implement routine work (scaffold, UI components, admin tables and forms, report screens) | Sonnet 5.5 · High for scaffolding; Opus 5.5 · Medium otherwise | Manual | The plan is fixed, so a faster loop |
| Loop 4: implement caching, auth and checkout (Cache Components and tags, the backend-for-frontend, cookies and CSRF, idempotency keys, payment pages) | Opus 5.5 · High | Manual | Bugs here leak data, show stale prices or charge twice |
| Loop 5: verify | Opus 5.5 · High (`/verify`) | Manual | Finding gaps needs breadth |
| Loop 6: review | `diff-reviewer` (Opus · High, read-only); `/code-review high` on auth and checkout branches | — | Fresh eyes on a diff it didn't write |
| Phase 5: security and speed | Opus 5.5 · High (`/security-review`; `optimize-patterns` with Lighthouse numbers) | Manual | Breadth over speed |
| End of a phase: show the result | None | — | The summary is in your words |

Set them in the Claude Code panel: click the model name at the bottom of the prompt box for the model and the Effort row; the mode indicator sits next to it.

## The loop for every step

[Kit](#kit) · [Model plan](#model-and-effort-plan)

Start each working session with `/pair-session`, then take each box that adds behaviour through these steps.

1. **Spec, no AI.** Write `SESSION.md`: the box, the guide section it comes from, acceptance criteria as Given/When/Then (including what the screen shows for each API error code), constraints, done-when. Keep it out of git once per clone: `Add-Content -Path .git\info\exclude -Value "SESSION.md" -Encoding ascii`.
2. **Diagnose, Plan mode.** `/repo-map` once, then `/diagnose <the box>`: where it fits, which pattern to follow, two options with trade-offs. Next.js caching APIs change between releases, so check any it proposes against the installed version's types. Pick an option and note it in the Log section of `SESSION.md`.
3. **Failing test, Manual mode.** `/repro-test <behaviour>`: a component test with Vitest and React Testing Library, or a Playwright journey. Mocked API responses use the generated types, so they can't drift from the spec. Confirm it's red for the right reason, then `git commit -m "test: <step>"`.
4. **Implement.** `/implement <option>`, then `git diff --stat`. Read every hunk:
   - no API token reaches the browser;
   - `"use client"` sits only on the leaves that need it;
   - no server setting sits behind `NEXT_PUBLIC_`;
   - API types are the generated ones;
   - what's cached, and under which tag, is the guide's;
   - the test file is untouched.
   
   When the tests are green, `git commit -m "feat: <step>"`.
5. **Verify.** `/verify`, or run `npm run typecheck`, `npm run lint`, `npm test` and `npx playwright test` yourself. Run Lighthouse for page work. Mutation check by hand: remove the line `/verify` names, show red, `git restore <file>`, show green. Add 1–2 of the edge cases it lists.
6. **Review.** "Use the diff-reviewer subagent to review my changes." Auth and checkout branches also get `/code-review high`.
7. **Tick the box**, and add what you caught to the phase's **Fill in** line.

## Before you start

[Kit](#kit) · [Model plan: decisions, none](#model-and-effort-plan) · Guide: [1. Stack](guide.md#1-key-stack-decisions), [7. Open decisions](guide.md#7-open-decisions), [A: Before you start](checklist-a-be.md#before-you-start)

Decisions from A's list that shape the web app:
- [ ] Hosting (decision 5): Vercel, or Node containers behind a CDN
- [ ] Payment providers (decision 4): what the browser shows for each method (hosted card fields, a redirect, or a QR code)
- [ ] Languages and currencies (decision 2): for example Thai and English
- [ ] Ebooks and audiobooks (decision 1): download pages or not
- [ ] When the money is taken (decision 8): checkout copy says "charged now" or "charged when it ships"

Toolchain and contract:
- [ ] Node 24 LTS pinned in `engines`, `.nvmrc`, and the Docker base image if you run containers
- [ ] Agreed with the API side:
  - where the OpenAPI spec is published;
  - the token endpoints the route handlers call;
  - the HMAC secret for `/api/revalidate`.
- [ ] Error codes the UI must handle:
  - `out_of_stock`, `sold_out`, `price_changed`, `cart_already_checked_out`;
  - `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_REUSED`, `IDEMPOTENCY_KEY_IN_USE`;
  - `invalid_transition`, plus 412 and 428 on admin edits;
  - 502, 503 and 504 on checkout.
- [ ] Kit skills on in `/skills`, and Claude lists `diff-reviewer` when asked which subagents it can use

**Fill in:** Hosting: \_\_\_\_\_\_ · Payment UI per method: \_\_\_\_\_\_ · Languages: \_\_\_\_\_\_

- **Before:** "The web app follows the API's decisions; from them I only need hosting, how payment looks in the browser, and the languages." / "Web app đi theo các quyết định phía API; em chỉ cần chốt hosting, cách thanh toán hiển thị trên trình duyệt và ngôn ngữ."
- **During:** "Does the provider give us hosted card fields, a redirect or a QR code? That decides the checkout screens." / "Provider cho mình hosted card fields, redirect hay mã QR? Điều đó quyết định các màn hình checkout."
- **After:** "The contract with the API is agreed: where the spec is published, the token endpoints, the revalidation secret and the error codes." / "Đã thống nhất hợp đồng với API: nơi publish spec, các endpoint token, secret cho revalidate và danh sách mã lỗi."
- **If they ask** "How do you keep two repos in sync?": "The web app's client is generated from the API's OpenAPI spec in CI, and the API's CI runs oasdiff, so a breaking change fails a build before it reaches us." / "Client của web app được sinh từ OpenAPI spec của API trong CI, và CI của API chạy oasdiff, nên thay đổi phá vỡ tương thích sẽ làm build fail trước khi tới phía web."

## Phase 0: Foundations (2 weeks)

[Kit](#kit) · [Model plan: Sonnet for scaffolding, High for auth](#model-and-effort-plan) · Guide: [1. Stack](guide.md#1-key-stack-decisions), [Auth pattern](guide.md#auth-pattern-the-web-app-as-a-thin-backend), [Repo layout](guide.md#repo-layout-1), [5. Infrastructure](guide.md#5-infrastructure-and-devops)

### Scaffold
- [ ] `create-next-app` on Next.js 16.5: App Router, TypeScript, Tailwind, React 19. Cache Components switched on in `next.config.ts`
- [ ] shadcn/ui in `src/components/ui/`; TanStack Query and TanStack Table; react-hook-form with zod
- [ ] next-intl with a `[locale]` segment and `src/i18n/`
- [ ] Layout from the guide:
  - `src/app/[locale]/(storefront)/` and `src/app/admin/`;
  - `src/app/api/`, holding `auth/*`, `bff/[...path]` and `revalidate`;
  - `src/proxy.ts`, `src/lib/api/`, `src/features/`, `src/components/ui/`, `src/i18n/`;
  - `e2e/` for Playwright.
- [ ] `proxy.ts` (v16's replacement for `middleware.ts`) handles only locale, host routing (admin vs store) and redirects for visitors who aren't signed in. The API makes every real permission decision
- [ ] `/admin/*` served on the admin subdomain: mostly client-side, `noindex`, never cached
- [ ] `CLAUDE.md` and `.claude/` for this repo, copied from the kit and committed (the commands are in `claude-kit/README.md`): the stack, the scripts, and the rules below (no API token in the browser, one copy of each API type). It keeps loading the `AGENTS.md` that `create-next-app` wrote
- [ ] Vitest with React Testing Library, axe, and Playwright installed, each with one passing test
- [ ] Scripts: `typecheck` (`tsc --noEmit`), `lint`, `test`

### Typed API client
- [ ] `openapi-typescript` generates the types in `src/lib/api/` from the API's published spec, in CI. No hand-written API types and no `res.json() as T`
- [ ] `openapi-fetch` clients:
  - a server client that attaches the access token;
  - a browser client that only calls the web app's own route handlers.
- [ ] CI fails when the generated types are out of date with the spec
- [ ] `problem+json` error codes mapped to translated messages, and the API's field errors mapped onto form fields
- [ ] The request ID is forwarded on every API call

### Auth: the web app as a thin backend
- [ ] `app/api/auth/*` route handlers call the API's token endpoints server to server (sign-in, refresh, sign-out)
- [ ] They set httpOnly, Secure cookies on the web app's own domain, so the browser never holds an API token
- [ ] Server components and server actions attach the token to each API call:
  - on a 401, refresh once and retry;
  - when the refresh is refused (reusing an old refresh token revokes its chain), sign the user out.
- [ ] `/api/bff/[...path]` forwards the admin data tables' calls to the API with the token attached, and only to the API's own paths
- [ ] Every route handler that changes state rejects cross-site requests by checking `Sec-Fetch-Site` (or `Origin`). Server actions already compare `Origin` with `Host`; custom route handlers don't
- [ ] Staff cookies scoped to the admin host only, with the `__Host-` prefix
- [ ] Customer sign-up, sign-in and OAuth sign-in screens
- [ ] Staff sign-in through company SSO (OIDC): the admin host sends staff to the identity provider and finishes the sign-in in a route handler that goes through the API
- [ ] Admin navigation built from the staff member's roles. This is cosmetic; the API checks every permission
- [ ] No server setting behind `NEXT_PUBLIC_`; the API allows no browser origins, so every call goes through server code or the backend-for-frontend

### CI/CD and environments
- [ ] GitHub Actions: lint, typecheck, unit tests, build, the generated-client check, and a dependency scan
- [ ] Hosting per decision 5: Vercel, or Node containers behind a CDN
- [ ] A preview environment for each PR, where Playwright runs; every merge deploys to staging
- [ ] Environments go dev → staging → production, with the same feature flags as the API (Unleash or GrowthBook)

**Done when:** every merge deploys to staging, and a customer and a staff member can both sign in on a preview environment.

**Fill in:** Staging URL: \_\_\_\_\_\_ · Cookie names and hosts: \_\_\_\_\_\_ · CSRF check on route handlers tested: \_\_\_\_\_\_

- **Before:** "The browser never holds an API token; the web app's route handlers keep it in httpOnly cookies." / "Trình duyệt không bao giờ giữ token của API; route handler của web app giữ nó trong cookie httpOnly."
- **During:** "This route handler changes state, so it rejects cross-site requests by Sec-Fetch-Site first; server actions already compare Origin with Host." / "Route handler này thay đổi dữ liệu nên chặn request cross-site bằng Sec-Fetch-Site trước; server action thì đã tự so Origin với Host."
- **After:** "A customer and a staff member can sign in on the preview, and every merge deploys to staging." / "Khách hàng và nhân viên đều đăng nhập được trên preview, và mỗi lần merge đều deploy lên staging."
- **If they ask** "Why a backend-for-frontend instead of calling the API from the browser?": "The token stays on the server, the API can refuse every browser origin, and staff cookies are limited to the admin host by the __Host- prefix. The cost is that our route handlers become the CSRF target, so they check Fetch Metadata." / "Token nằm ở server, API có thể từ chối mọi origin từ trình duyệt, và cookie của nhân viên chỉ dùng được trên host admin nhờ tiền tố __Host-. Cái giá là route handler của mình trở thành mục tiêu CSRF, nên chúng phải kiểm tra Fetch Metadata."

## Phase 1: Catalog (4 weeks)

[Kit](#kit) · [Model plan: High for caching, Medium for admin screens](#model-and-effort-plan) · Guide: [Pages and rendering](guide.md#pages-and-rendering), [SEO and performance](guide.md#seo-and-performance), [Admin back-office](guide.md#admin-back-office-inside--web), [4. Outbox](guide.md#4-outbox-pattern-reliable-events)

### Storefront pages
- [ ] `/`: a static shell with cached sections (`'use cache'`, `cacheTag`), refreshed when content is published
- [ ] `/books/[slug]`: book data cached under the tag `edition:{id}`; price and stock streamed in live inside `<Suspense>`
- [ ] `/authors/[slug]`, `/series/[slug]`, `/category/[...path]` and `/publishers/[slug]`: cached per page, with live filters, refreshed by tag
- [ ] A work page that groups all of a work's formats, and one canonical URL per edition
- [ ] `/search`: instant search as you type, marked `noindex`, never cached
- [ ] Money formatted from minor units with the currency's own number of decimals (`Intl.NumberFormat`), never divided by a hard-coded 100
- [ ] Independent fetches start together, with no waterfalls; `"use client"` only on the leaves that need it

### Refresh from the API
- [ ] `/api/revalidate` verifies the HMAC with a timing-safe compare (401 on a mismatch), then revalidates the tags it was sent. Repeating a call does no harm
- [ ] Test: edit a title in admin; the book page shows the change after the API's outbox calls `/api/revalidate`

### SEO
- [ ] JSON-LD `Book` markup with `workExample` for each format, plus `Offer` (price and availability), `isbn`, author and breadcrumbs
- [ ] A sitemap index split into chunks, built by paging through the API with a cursor
- [ ] `hreflang` tags for each language, and social preview images generated with `next/og`
- [ ] Book covers served through an image CDN with an image loader

### Admin: catalog and content
- [ ] Data tables with TanStack Table and Query through `/api/bff/...`, using cursor pagination and the API's own `filter[…]` and `sort` names
- [ ] Editor for works and editions (react-hook-form with zod):
  - it sends `If-Match` with the version it loaded;
  - a 412 shows "changed since you opened it" with a reload.
- [ ] Contributors (roles and display order) and series (reading position)
- [ ] CSV import that shows the API's validation report
- [ ] Cover upload
- [ ] Publish scheduling and SEO fields
- [ ] Home-page sections and curated lists (staff picks, award winners)

### Budgets and tests
- [ ] Lighthouse CI on the home page and a book page, and a JavaScript bundle size limit; both fail the build
- [ ] axe on the storefront templates, and visual comparison tests on the main page templates

**Done when:** Lighthouse scores 90 or more against the API's 10k-title seed.

**Fill in:** Lighthouse (home / book page): \_\_\_\_\_\_ · Bundle limit: \_\_\_\_\_\_ · Revalidation test: \_\_\_\_\_\_

- **Before:** "Catalog pages are cached; only price and stock stream in live." / "Các trang catalog được cache; chỉ giá và tồn kho là stream trực tiếp."
- **During:** "The book page is tagged edition:{id}. When the API's outbox calls /api/revalidate with that tag, only that page refreshes." / "Trang sách được gắn tag edition:{id}. Khi outbox của API gọi /api/revalidate với tag đó, chỉ trang đó được làm mới."
- **After:** "Lighthouse is 90 or more on the home and book pages, with 10k titles loaded." / "Lighthouse đạt từ 90 trở lên ở trang chủ và trang sách, với 10 nghìn đầu sách."
- **If they ask** "What if a revalidation call fails?": "It's signed and safe to repeat, so the outbox retries it until it succeeds or lands in the dead letters with an alert. And price and stock never come from the cache." / "Lời gọi có chữ ký và gọi lại nhiều lần cũng không sao, nên outbox thử lại cho tới khi thành công hoặc vào dead letter kèm cảnh báo. Mà giá và tồn kho vốn không bao giờ lấy từ cache."

## Phase 2: Commerce core (5 weeks)

[Kit](#kit) · [Model plan: High for checkout](#model-and-effort-plan) · Guide: [2. Checkout and payment](guide.md#2-checkout-and-payment), [Auth pattern](guide.md#auth-pattern-the-web-app-as-a-thin-backend), [Pages and rendering](guide.md#pages-and-rendering), [Security](guide.md#security), [A: Phase 2](checklist-a-be.md#phase-2-commerce-core-5-weeks)

### Cart
- [ ] `/cart` is fully dynamic and never cached; totals always come from the API
- [ ] A guest's cart ID lives in an httpOnly cookie set by a route handler
- [ ] An expired or cancelled order reopens its cart, and the cart page says so

### Checkout
- [ ] `/checkout/*` is fully dynamic and never cached
- [ ] Idempotency key:
  - the browser makes one `Idempotency-Key` per checkout attempt (`crypto.randomUUID()`);
  - it reuses the key on retries and double clicks;
  - the route handler forwards it to the API.
- [ ] A new key only when the request changes: after the customer confirms a `price_changed` total, or edits the cart. The same key with a different body gets 422
- [ ] The request sends `expectedTotal`: the total the customer was shown
- [ ] Answers handled:
  - 409 `price_changed`: show the new totals and ask the customer to confirm;
  - 409 `out_of_stock`: mark the lines it names;
  - 409 `sold_out`: the launch gate turned the customer away;
  - 409 `cart_already_checked_out`: link to the existing order;
  - 409 `IDEMPOTENCY_KEY_IN_USE`: wait for `Retry-After`, then retry with the same key;
  - a replay (`Idempotent-Replayed: true`): treat it as success.
- [ ] 502, 504, or 503 with `Retry-After`: a "try again" button that retries with the same key
- [ ] Payment uses the provider's hosted card fields, redirect or QR code from the 201 answer. Card data never touches our code, which keeps PCI scope at SAQ A
- [ ] A strict Content-Security-Policy on the checkout page, with a reviewed list of the scripts it loads
- [ ] Bot protection on the sign-in and checkout pages, matching the API's choice

### Payment confirmation
- [ ] The return page never trusts the redirect:
  - it shows "confirming your payment";
  - it asks the API to check the payment now;
  - it polls the order until it's paid, expired or on hold.

### Account
- [ ] `/account/*` is fully dynamic and shows:
  - orders, each with its status, payment status and shipments;
  - addresses and profile.
- [ ] A customer can cancel an unpaid order

### Admin: orders (read only for now)
- [ ] Order search and the order timeline, from the status history

### End to end
- [ ] Playwright journey on every PR's preview environment: browse → cart → pay (test mode) → order visible in admin
- [ ] Lighthouse CI covers checkout too

**Done when:** the Playwright journey passes on the preview environment, and every checkout answer above has a tested screen state.

**Fill in:** Playwright run: \_\_\_\_\_\_ · Checkout states tested: \_\_\_\_\_\_ · CSP script list: \_\_\_\_\_\_

- **Before:** "In the browser, checkout has two rules: one idempotency key per attempt, and never trust the redirect." / "Ở phía trình duyệt, checkout có hai quy tắc: mỗi lần thử một idempotency key, và không bao giờ tin vào redirect."
- **During:** "A double click sends the same key twice, so the API creates one order and replays the answer." / "Bấm đúp sẽ gửi cùng một key hai lần, nên API chỉ tạo một đơn và trả lại kết quả cũ."
- **After:** "On every PR, Playwright pays in test mode and finds the order in admin." / "Ở mỗi PR, Playwright thanh toán ở test mode và tìm thấy đơn hàng trong trang admin."
- **If they ask** "Why does the return page poll instead of just saying 'paid'?": "Anyone can open the return URL. An order is paid only once the API has checked the payment itself, from a signed webhook or a status request, so the page asks the API and waits." / "Ai cũng mở được URL trả về. Đơn hàng chỉ được coi là đã thanh toán khi API tự kiểm tra, qua webhook có chữ ký hoặc truy vấn trạng thái, nên trang này hỏi API và chờ."

## Phase 3: Operations (4 weeks)

[Kit](#kit) · [Model plan: Medium for screens, High for refunds](#model-and-effort-plan) · Guide: [Admin back-office](guide.md#admin-back-office-inside--web), [3. Order state machine](guide.md#3-order-state-machine), [Security](guide.md#security), [A: Phase 3](checklist-a-be.md#phase-3-operations-4-weeks)

### Orders
- [ ] Cancel, sending `If-Match`; a 412 shows what changed
- [ ] Hold and release, with a reason
- [ ] Partial refund:
  - an `Idempotency-Key` per refund attempt;
  - above the finance threshold, step up first (back to the identity provider with `max_age=0`), then retry.
- [ ] Split shipments, packing slips and shipping labels
- [ ] Manual orders (for example taken by phone), with an `Idempotency-Key`
- [ ] Returns (RMAs): `requested` → `approved` → `received` → `inspected` → `closed`, with restocking and refund

### Inventory
- [ ] Stock by warehouse, and adjustments with reason codes
- [ ] Shortages: when the API rejects a count, show the affected order lines so staff can move them to another warehouse or cancel them, then post the count
- [ ] Transfers between warehouses, stock counts, low-stock alerts
- [ ] Purchase orders and receiving

### Customers and merchandising
- [ ] Customer profiles and notes
- [ ] Privacy data requests (export and delete)
- [ ] Promotions and coupons

### Reports
- [ ] Sales by title, author, publisher and format; sell-through; stock value; return rate; CSV export

### Settings
- [ ] Users and roles (a role change steps up first), tax, shipping zones and rates, payment methods
- [ ] Audit log viewer
- [ ] Outbox dead letters: list, requeue, and purge once reviewed

**Done when:** staff can run a full day from the admin screens without touching the database.

**Fill in:** Tasks with no screen yet: \_\_\_\_\_\_ · 412 and step-up flows tested: \_\_\_\_\_\_

- **Before:** "Every admin action that changes an order sends If-Match, so a stale screen can't cancel an order that just shipped." / "Mọi thao tác admin thay đổi đơn hàng đều gửi If-Match, để một màn hình cũ không hủy được đơn vừa được gửi đi."
- **During:** "This refund is above the finance threshold, so it sends me back to the identity provider first." / "Khoản hoàn tiền này vượt ngưỡng của bộ phận tài chính, nên hệ thống bắt em đăng nhập lại ở identity provider trước."
- **After:** "Staff can run a full day from these screens." / "Nhân viên có thể làm việc cả ngày chỉ với các màn hình này."
- **If they ask** "Isn't hiding buttons by role enough?": "No. The screen only hides what you can't use; the API checks every permission with @Can() policies." / "Không đủ. Giao diện chỉ ẩn những gì không dùng được; API mới là nơi kiểm tra mọi quyền bằng policy @Can()."

## Phase 4: Growth (ongoing)

[Kit](#kit) · [Model plan: Medium](#model-and-effort-plan) · Guide: [6. Roadmap](guide.md#6-phased-roadmap), [Admin back-office](guide.md#admin-back-office-inside--web), [A: Phase 4](checklist-a-be.md#phase-4-growth-ongoing)

- [ ] Reviews on book pages, with the moderation screen
- [ ] Wishlists
- [ ] "Readers also bought" on the book page
- [ ] Ebooks and audiobooks: formats on the work page, and a download page with the API's signed links and the downloads left
- [ ] Pre-orders by release date, and backorder messages
- [ ] ONIX import screen with its validation report
- [ ] Loyalty
- [ ] Multi-currency: prices shown in the customer's currency

**Done when:** not fixed; each item is done when it has been through the loop.

**Fill in:** Items shipped: \_\_\_\_\_\_

- **Before:** "Growth features are independent, so we ship them by business value." / "Các tính năng tăng trưởng độc lập với nhau, nên mình làm theo giá trị kinh doanh."
- **During:** "The download page only shows links the API signed, with the downloads left." / "Trang tải chỉ hiện link do API ký, kèm số lượt tải còn lại."
- **After:** "Each item went through the same loop: spec, failing test, implement, verify." / "Mỗi hạng mục đều đi qua cùng một vòng: đặc tả, test đỏ, triển khai, kiểm chứng."
- **If they ask** "What changes in the web app for ebooks?": "Formats are grouped on the work page, there's a download page with signed, limited links from the API, and a digital-only order has no shipping step." / "Các định dạng được gom trên trang work, có trang tải với link có chữ ký và giới hạn từ API, và đơn chỉ có hàng số thì không có bước giao hàng."

## Phase 5: Hardening (before launch)

Runs alongside phases 3–4.

[Kit](#kit) · [Model plan: High, security and speed](#model-and-effort-plan) · Guide: [SEO and performance](guide.md#seo-and-performance), [Security](guide.md#security), [Testing](guide.md#testing), [6. Roadmap](guide.md#6-phased-roadmap)

- [ ] Budgets enforced in CI: Lighthouse CI on the home page, a book page and checkout; the bundle size limit; axe; visual comparisons
- [ ] Launch rush through the web app, alongside A's k6 run: book pages come from the cache while price and stock stream in
- [ ] `/security-review` of the route handlers (CSRF checks, cookie scope, the backend-for-frontend's forwarding, the revalidate HMAC) and of the checkout CSP and its script list
- [ ] Penetration test that includes the web app's route handlers
- [ ] Runbooks for:
  - pages left stale because revalidation failed;
  - sign-in and refresh failures;
  - the payment provider's scripts being down.
- [ ] Alerts on the web app's service targets

**Done when:** the launch checklist is signed off.

**Fill in:** Lighthouse (home / book page / checkout): \_\_\_\_\_\_ · Penetration test findings: \_\_\_\_\_\_

- **Before:** "Hardening runs alongside phases 3 and 4." / "Hardening chạy song song với phase 3 và 4."
- **During:** "The checkout page's CSP allows only the provider's scripts; adding one needs a review." / "CSP của trang checkout chỉ cho phép script của provider; muốn thêm script nào cũng phải review."
- **After:** "Budgets, accessibility and visual tests now fail the build when they slip." / "Ngân sách hiệu năng, accessibility và visual test giờ sẽ làm build fail nếu bị tụt."
- **If they ask** "Is the web app production-ready?": "Budgets and accessibility are enforced in CI, the payment page loads only reviewed scripts, every route handler that changes state checks CSRF, and the full purchase journey runs on every PR." / "Ngân sách hiệu năng và accessibility được kiểm tra trong CI, trang thanh toán chỉ tải script đã review, mọi route handler thay đổi dữ liệu đều kiểm tra CSRF, và toàn bộ hành trình mua hàng chạy ở mỗi PR."

## End of every phase: show the result

[Model plan: none](#model-and-effort-plan)

- [ ] Stop adding scope; open items move to the next phase's list
- [ ] `git log --oneline` for the phase, as a memory aid
- [ ] Run the phase's done-when check live
- [ ] Give the 60-second summary below

**Fill in:** What I built: \_\_\_\_\_\_ · Design choice and why: \_\_\_\_\_\_ · Evidence: \_\_\_\_\_\_ · Trade-off: \_\_\_\_\_\_ · Next step: \_\_\_\_\_\_

- **Before:** "Let me stop here and show what this phase delivered." / "Em dừng ở đây và trình bày phase này đã làm được gì ạ."
- **During (the summary):** "In phase \[N\] I built \[scope\]. I chose \[option\] because \[reason\]. Evidence: the Playwright journey is green, Lighthouse is \[score\], typecheck and lint are clean, and the mutation check shows the tests guard the logic. Trade-off: \[x\]. Next: \[y\]. The AI wrote most of the code; I owned the spec, the design choices and the review, and corrected it at \[catch\]." / "Ở phase \[N\] em đã làm \[phạm vi\]. Em chọn \[hướng\] vì \[lý do\]. Bằng chứng: hành trình Playwright xanh, Lighthouse đạt \[điểm\], typecheck và lint sạch, và thử phá logic cho thấy test thật sự bảo vệ nó. Đánh đổi: \[x\]. Bước tiếp theo: \[y\]. AI viết phần lớn code; em chịu trách nhiệm đặc tả, lựa chọn thiết kế và review, và đã sửa nó ở \[lỗi bắt được\]."
- **If unfinished:** "I didn't get to \[X\]. Next I'd do \[steps\], and prove it with \[test\]." / "Em chưa kịp làm \[X\]. Tiếp theo em sẽ \[các bước\], và chứng minh bằng \[test\]."

## After launch

[Kit](#kit)

- [ ] Lighthouse and bundle numbers checked on every release
- [ ] Read the release notes before each Next.js upgrade, then rerun the Playwright journey and Lighthouse
- [ ] Move to Node 26 before Node 24's end of life on 2028-04-30
- [ ] After each phase, write down where the AI went wrong and what to change in the kit, then update the skills

**Fill in:** AI mistakes I caught: \_\_\_\_\_\_ · Kit changes: \_\_\_\_\_\_
