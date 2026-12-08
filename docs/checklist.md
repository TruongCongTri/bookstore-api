# A: Checklist for a small problem

Use this when the task is "giải quyết một bài toán nhỏ": build or fix a small feature. Tick each box as you go; the links in every step jump back to the two tables below. Full details: Part 2 ·.

## Kit: playbook section, file, how it loads

| Playbook section | File in the kit | How it loads |
| --- | --- | --- |
| Session rules | `CLAUDE.md`, plus `/pair-session` for repos you don't own | Every session / on command |
| SESSION.md template (Phase 1) | `SESSION.md` | Read by every workflow skill |
| Phase 2 diagnosis + repo map | `/diagnose`, `/repo-map` | On command; edit tools removed for that turn |
| Phase 3 failing tests | `/repro-test` | On command |
| Phase 4 implementation | `/implement` | On command; uses your current effort |
| Phase 5 verify + edge cases | `/verify` | On command |
| Prompt pack B (build a slice) | `slice-patterns` skill | Automatic when relevant |
| Prompt pack C (debug a bug) | `/debug` | On command or automatic |
| Diff review checklist | `diff-reviewer` subagent (Opus, read-only) | Ask for it by name, or automatic |

## Claude model and effort plan (small problem)

| Step | Model · effort | Mode | Why |
| --- | --- | --- | --- |
| Day before: practice repo | Sonnet 5.5 · High | Manual | Routine scaffolding; High makes it run the tests |
| Phase 0: minute 0 | Opus 5.5 · High | Manual | Set once, before the clock matters |
| Phase 1: analyze | None | — | You own the spec |
| Phase 2: diagnose | Opus 5.5 · High | Plan | Reading unfamiliar code needs capability; High verifies its file:line claims |
| Phase 3: failing tests | Opus 5.5 · High | Manual | The tests are the spec; they must fail for the right reason |
| Phase 4: implement | Opus 5.5 · Medium; High for idempotency, locks, webhooks | Manual | Plan is fixed, so a faster loop; concurrency stays on High |
| Phase 5: verify | Opus 5.5 · High (`/verify`) | Manual | Finding gaps needs breadth |
| Phase 6: show the result | None | — | The summary is in your words |

Set them in the Claude Code panel: click the model name at the bottom of the prompt box for the model and the Effort row; the mode indicator sits next to it. The word `ultrathink` in a prompt buys one deeper turn.

## Before: day before and 30 minutes before

[Kit table](#myqrdb9g2w1.227) · [Model plan: day before](#myqrdb9g2w1.1009)

- [ ] Kit installed at user level; `/skills` shows the kit skills set to On; Claude lists `diff-reviewer` when asked which subagents it can use
- [ ] One timed rehearsal of a small-problem drill, e.g. `POST /extract` with Zod, a retry and a timeout ([Sonnet · High for the practice repo](#myqrdb9g2w1.1009), Opus for the drill)
- [ ] Re-read Prompt packs B and C in the Part 2 tab
- [ ] 30 minutes before: Claude Code panel open; Opus · Effort High · Manual ([model plan](#myqrdb9g2w1.1009)); Node, pnpm and Docker work; Do Not Disturb on; fonts at 15–16 px

**Fill in:** Backup tool signed in: \_\_\_\_\_\_

- **Before:** "Before we start, I'll share my VS Code window. Is the font size readable for you?" / "Trước khi bắt đầu em share cửa sổ VS Code. Cỡ chữ như vậy anh/chị đọc rõ không ạ?"
- **During:** "I'm using Claude Code in the VS Code panel, on Opus." / "Em dùng Claude Code trong VS Code, model Opus."
- **After:** "I'm ready when you are." / "Em sẵn sàng rồi ạ."
- **If they ask** "Which AI tools will you use, and how?": "Claude Code with Opus. I start in Plan mode so you can see the analysis before any code changes, and I keep it on Manual so you see every edit." / "Claude Code với Opus. Em bắt đầu ở Plan mode để anh/chị thấy phần phân tích trước khi có thay đổi code, và để Manual để anh/chị thấy từng chỗ sửa."

## Phase 0 · Minute 0: receive the repo and start Claude (0–3 min)

[Kit: `/pair-session`, SESSION.md](#myqrdb9g2w1.227) · [Model plan: phase 0](#myqrdb9g2w1.1009)

- [ ] PowerShell: `git clone`, `cd`, `git switch -c live-session`, `code .`
- [ ] `pnpm install`, `docker compose up -d`, `pnpm test` once; note anything already red
- [ ] Ask before adding `SESSION.md`; exclude it from git (`Add-Content -Path .git\info\exclude -Value "SESSION.md" -Encoding ascii`)
- [ ] Panel: Opus · Effort High · Manual; type `/pair-session`

**Fill in:** Tests already failing before I start: \_\_\_\_\_\_

- **Before:** "Let me get the repo running while I read the task." / "Em cho repo chạy trước trong lúc đọc đề."
- **During:** "I'm running the suite once before touching anything, so any red later is mine." / "Em chạy test một lượt trước khi sửa gì, để nếu sau này đỏ thì em biết là do em."
- **After:** "My plan: analyze first, then prompt the AI for a read-only diagnosis, generate the change in small steps, and verify with tests." / "Kế hoạch của em: phân tích trước, prompt AI chẩn đoán ở chế độ chỉ đọc, sinh code từng bước nhỏ, rồi kiểm chứng bằng test."
- **If they ask** "Why the branch and the scratch file?": "So every AI change is reversible in one command, and the acceptance criteria stay in front of both me and the AI." / "Để mọi thay đổi của AI đều revert được bằng một lệnh, và tiêu chí nghiệm thu luôn nằm trước mắt cả em lẫn AI."

## Phase 1 · Analyze, no AI (0–5 min)

[Kit: SESSION.md](#myqrdb9g2w1.227) · [Model plan: phase 1, none](#myqrdb9g2w1.1009)

- [ ] Read the task; skim the README, the entry module, existing tests, and versions in `package.json`
- [ ] Ask 2–3 questions: inputs and outputs; error codes and response shape; edge cases (duplicates, empty input, limits); is a new dependency or migration allowed?
- [ ] Name the type out loud: a small problem, so tests come first
- [ ] Write `SESSION.md` on screen: task, acceptance criteria as Given/When/Then, constraints, done-when

**Fill in:** Task: \_\_\_\_\_\_ · AC 1: Given \_\_\_\_\_\_ when \_\_\_\_\_\_ then \_\_\_\_\_\_ · AC 2 (edge case): \_\_\_\_\_\_ · Constraints: \_\_\_\_\_\_

- **Before:** "Before I bring in AI, I want to pin down the spec with you." / "Trước khi dùng AI, em muốn chốt yêu cầu với anh/chị đã."
- **During:** "When \[edge case\] happens, should it return 400, 409 or 422?" / "Khi \[trường hợp biên\] thì trả lỗi gì ạ, 400, 409 hay 422?"
- **After:** "So: \[criteria\]. Done means tests for these pass and typecheck and lint are clean. Does that match?" / "Em xác nhận: \[tiêu chí\]. Xong nghĩa là test cho các tiêu chí này pass, typecheck và lint sạch. Đúng ý anh/chị chưa ạ?"
- **If they ask** "Why not start with the AI right away?": "The AI is only as good as the spec I give it. Three minutes here saves a rewrite later." / "AI chỉ tốt bằng đặc tả em đưa cho nó. Ba phút ở đây tiết kiệm cả một lần viết lại."

## Phase 2 · Analyze + prompt: read-only diagnosis (5–12 min)

[Kit: `/repo-map`, `/diagnose`](#myqrdb9g2w1.227) · [Model plan: phase 2, Opus · High · Plan](#myqrdb9g2w1.1009)

- [ ] Mode → Plan
- [ ] `/repo-map` if the repo is new to you
- [ ] `/diagnose <task from SESSION.md>`: where the feature fits, which existing patterns to follow, two design options with trade-offs
- [ ] Open 1–2 of the cited files yourself and confirm
- [ ] Pick an option, check with the interviewer, note it in the Log section of `SESSION.md`

**Fill in:** Option chosen: \_\_\_\_\_\_ because \_\_\_\_\_\_

- **Before:** "I'm switching to Plan mode so the AI can read but not change anything." / "Em chuyển sang Plan mode để AI chỉ đọc, không sửa gì."
- **During:** "I expect it to find the existing module pattern and how validation is done; that's what I'll check first." / "Em đoán nó sẽ tìm ra cấu trúc module và cách validate hiện có; em sẽ kiểm tra phần đó trước."
- **After:** "It proposes A and B. I'll go with A because it reuses the existing pattern, unless you'd prefer B?" / "AI đề xuất A và B. Em chọn A vì tận dụng pattern sẵn có. Anh/chị có muốn đi hướng B không ạ?"
- **If they ask** "How do you know the AI's plan is right?": "I don't trust it until I've opened the files it cites. It said \[X\] at line \[N\]; I checked, and it's true." / "Em không tin cho đến khi tự mở file nó dẫn. Nó nói \[X\] ở dòng \[N\], em đã kiểm tra và đúng."

## Phase 3 · Verify first: failing tests (12–20 min)

[Kit: `/repro-test`](#myqrdb9g2w1.227) · [Model plan: phase 3, Opus · High · Manual](#myqrdb9g2w1.1009)

- [ ] Mode → Manual
- [ ] `/repro-test <behavior>`: one test per acceptance criterion, edge cases as separate `it()` blocks
- [ ] Approve each edit as Claude asks; run the tests
- [ ] Confirm red for the right reason: an assertion, not a setup or connection error
- [ ] PowerShell: `git add -A`, then `git commit -m "test: specify <feature>"`

**Fill in:** Test file: \_\_\_\_\_\_ · Failure message: \_\_\_\_\_\_

- **Before:** "Tests first: they're the spec, and the AI isn't allowed to change them later." / "Viết test trước: test là đặc tả, và AI không được sửa nó về sau."
- **During:** "It's using the real database for the integration test, not a mock. Good." / "Nó dùng database thật cho integration test, không mock. Tốt."
- **After:** "Red for the right reason: the endpoint doesn't exist yet, not a setup error." / "Test đỏ đúng lý do: endpoint chưa có, không phải lỗi setup."
- **If they ask** "Why write the test before the code?": "A test that's red first proves it checks the right thing, and it locks the spec, so the AI can't make it pass by bending it." / "Test đỏ trước chứng minh nó kiểm đúng thứ cần kiểm, và nó khóa đặc tả để AI không thể bẻ cong cho pass."

## Phase 4 · Prompt + generate code (20–35 min)

[Kit: `/implement`, `diff-reviewer`](#myqrdb9g2w1.227) · [Model plan: phase 4, Medium; High for concurrency](#myqrdb9g2w1.1009)

- [ ] Effort → Medium (stay on High for idempotency, locks or webhooks)
- [ ] `/implement option A`
- [ ] Size check: `git diff --stat`. Too big? Hover the message, **Rewind code to here**, and narrow the step
- [ ] Read every hunk aloud: types, validation at the boundary, error mapping, transaction scope, test file untouched
- [ ] If time allows: "Use the diff-reviewer subagent to review my changes"
- [ ] Tests green → `git add -A`, `git commit -m "feat: <what>"`

**Fill in:** What I caught in the diff: \_\_\_\_\_\_

- **Before:** "The plan is agreed, so I'm dropping effort to medium for a faster loop." / "Hướng đã chốt nên em hạ effort xuống medium để lặp nhanh hơn."
- **During:** "Before I accept, I'm reading the diff: it validates input with the shared schema, maps errors to 409 and 422, and didn't touch the test." / "Trước khi accept em đọc diff: nó validate input bằng schema chung, map lỗi sang 409 và 422, và không đụng vào test."
- **After:** "Green, and the diff stays inside the files we planned. Committing." / "Test xanh, diff nằm đúng phạm vi đã thống nhất. Em commit."
- **If they ask** "What if the AI writes something wrong?": "That's what the diff review is for, like here: \[name your catch\]. I point it at the exact file and line, and it fixes only that." / "Đó là lý do em đọc diff, như chỗ này: \[lỗi bắt được\]. Em chỉ đúng file và dòng, và nó chỉ sửa chỗ đó."

## Phase 5 · Verify the result (35–45 min)

[Kit: `/verify`](#myqrdb9g2w1.227) · [Model plan: phase 5, Opus · High](#myqrdb9g2w1.1009)

- [ ] `/verify`, or run `pnpm tsc --noEmit`, `pnpm lint` and `pnpm test` yourself in PowerShell
- [ ] Mutation check by hand: remove the line `/verify` names, show red, `git restore <file>`, show green
- [ ] Add 1–2 of the edge-case tests it lists, and run them
- [ ] Commit; at about 10 minutes left, ask "polish or verify?"

**Fill in:** Mutation target: \_\_\_\_\_\_ · Edge cases added: \_\_\_\_\_\_

- **Before:** "Now evidence, not opinion: types, lint, tests." / "Giờ là bằng chứng, không phải cảm giác: type, lint, test."
- **During:** "I'll break the validation on purpose for ten seconds… red. Revert… green. So this test really guards it." / "Em cố tình phá phần validate mười giây… đỏ. Revert… xanh. Vậy test này thật sự bảo vệ logic."
- **After:** "Would you rather I polish this or add the next edge case?" / "Anh/chị muốn em hoàn thiện thêm hay thêm một trường hợp biên nữa ạ?"
- **If they ask** "Is this production-ready?": "Functionally, yes: tested and typed. For production I'd add structured logs with request ids, metrics, and a load test against the acceptance numbers." / "Về chức năng thì có: có test, có type. Lên production em sẽ thêm log có request id, metrics, và load test theo tiêu chí nghiệm thu."

## Phase 6 · Show the result (last 3–5 min)

[Model plan: phase 6, none](#myqrdb9g2w1.1009)

- [ ] Stop coding with 3–5 minutes left, even if unfinished
- [ ] `git log --oneline` as a memory aid
- [ ] Give the 60-second summary below

**Fill in:** What I built: \_\_\_\_\_\_ · Design choice and why: \_\_\_\_\_\_ · Evidence: \_\_\_\_\_\_ · Trade-off: \_\_\_\_\_\_ · Next step: \_\_\_\_\_\_

- **Before:** "Let me stop here and summarize." / "Em dừng ở đây và tóm tắt ạ."
- **During (the summary):** "I built \[feature\]. I chose \[option\] because \[reason\]. Evidence: \[N\] tests went from red to green, typecheck and lint are clean, and the mutation check shows the tests guard the logic. Trade-off: \[x\]. Next: \[y\]. The AI wrote most of the code; I owned the spec, the design choice and the review, and corrected it at \[catch\]." / "Em đã làm \[tính năng\]. Em chọn \[hướng\] vì \[lý do\]. Bằng chứng: \[N\] test từ đỏ sang xanh, typecheck và lint sạch, và thử phá logic cho thấy test thật sự bảo vệ nó. Đánh đổi: \[x\]. Bước tiếp theo: \[y\]. AI viết phần lớn code; em chịu trách nhiệm đặc tả, lựa chọn thiết kế và review, và đã sửa nó ở \[lỗi bắt được\]."
- **After:** "How does your team review AI-generated code today?" / "Hiện team mình review code do AI sinh ra như thế nào ạ?"
- **If they ask** "What would you do with more time?": "Observability and a load test against the acceptance numbers, then \[the remaining edge case\]." / "Thêm observability và load test theo tiêu chí nghiệm thu, rồi xử lý \[trường hợp biên còn lại\]."
- **If unfinished:** "I didn't get to \[X\]. Next I'd do \[steps\], and verify it with \[test\]." / "Em chưa kịp làm \[X\]. Tiếp theo em sẽ \[các bước\], và kiểm chứng bằng \[test\]."

## After the interview

[Kit table](#myqrdb9g2w1.227)

- [ ] Nothing to clean in their repo: `SESSION.md` is excluded from git and your work sits on `live-session`. Push only if they ask
- [ ] Within the hour, write down the task, where the AI went wrong, and what to change in the kit; update the skills

**Fill in:** Task they gave: \_\_\_\_\_\_ · AI mistakes I caught: \_\_\_\_\_\_ · Kit changes: \_\_\_\_\_\_

- **Before (closing):** "Thank you for the session. I enjoyed pairing on this." / "Em cảm ơn anh/chị, em rất thích buổi pair này."
- **If they ask** "Do you have questions for us?": pick 3–4 from the Part 3 tab, always including "What does success look like in the first 3 months?" / "Sau 3 tháng, người ở vị trí này được coi là thành công khi làm được những gì ạ?"
