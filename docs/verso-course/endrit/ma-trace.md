# My footprint in Verso — EA (VYAntares)

> Summary taken from an old `CODE_OWNERSHIP.md` analysis of `origin/main` as of 2026-11-05 (that file is not in the repo).
> The numbers in section 1 can be recomputed with the commands in the table. The per-file percentages in the following sections come from the old analysis: they are orders of magnitude, which cannot be recomputed here.
> The up-to-date list of files touched is [docs/code-ownership.md](../../code-ownership.md): since then, 11 more PRs are in my name (#195, #202, #203, #206, #208, #214, #215, #218, #219, #220, #222), for a total of 29.
> `code-ownership.md` was computed after #222 was merged: it counts 29 PRs, and lists the 5 files from #222.
> Git identities: `VYAntares <endroahm@hotmail.com>` and `EA <endroahm@hotmail.com>` (same person).

## 1. In numbers

Only numbers that can be recomputed:

| Metric | Value | How to recompute it |
| --- | ---: | --- |
| PRs merged into `main` that I opened, up to #215 | 29 | `gh pr list --repo VictorBro/ft_transcendence --author VYAntares --state merged --base main --limit 300 --search 'merged:<2026-11-27' --json number --jq length` |
| Period (first and last of these PRs) | 2026-08-22 → 2026-11-26 | the same command with `--json number,mergedAt` |
| Files touched (created or modified, even by one line) | 704 | [docs/code-ownership.md](../../code-ownership.md), section « En un coup d'œil » (in French), with its calculation method |
| … of which code (`apps`, `packages`, `e2e`) | 267 | same |

The line shares from the old analysis (total, per area) are no longer given here: nobody can recompute them without that file.

My role in one sentence: **I own the lessons domain**, from the database to the content: reading and search through the API, shared validators, the generation tool with Claude Code, seed, demo, error codes, question generation by LLM. I also built a few pieces around it: the online status, the reading lesson, the tutor and its voice, the header menu, the 2FA guards and the API startup checks.

## 2. My areas of the repo

The list of files I touched, folder by folder, is in [docs/code-ownership.md](../../code-ownership.md). The areas where I am most present: the lesson schemas and validators in `packages/shared/src/lessons/` (ported from Bastian's prototype, `bastian-schnitzler/lesson_prototype@928484d`, in #142, then extended in #162), the content generation tooling, and the backend for lessons, the daily goal and the demo.

## 3. The backend modules I worked on (`apps/api`)

### `src/lessons/` — reading and searching lessons (#128, #178)

- `lessons.controller.ts` (71 %): `GET courses/:lang/today`, `GET courses/:lang/lessons`, `GET courses/:lang/lessons/:id`. Returns 404 without a course and 409 before placement.
- `lessons.service.ts` (80 %): every Prisma query has an explicit `select`, so the brief never leaves the database.
- `lesson-search.ts` (100 %): `searchLessons`, `bareVowels`, accent-insensitive search.
- `course-lookup.ts` (94 %): `checkCourse`, `findLesson`.
- `lessons.dto.ts`, `lessons.module.ts`. Tests: `lesson-search.spec.ts`, `course-lookup.spec.ts`, `lesson-complete.spec.ts`, `lesson-edits.spec.ts`.
- _Not mine in this folder_: lesson completion and goal (Luca, #141), roadmap/streak rules (ninisse), gamification (ninisse).

### `src/demo/` — demo learners (#143), 100 %

- `demo.ts` (`seedDemo`, `replayLearner`), `demo.planner.ts` (`planCourse`, `daysToAttemptAll`), `demo.clock.ts` (`Random` with a fixed seed), `demo.data.ts` (`DEMO_PROFILES`).

### `src/llm/` + `src/question-generation/` — question generation by LLM (#69, #111, #121)

- `llm.provider.ts` (`LlmProvider`, token `LLM_PROVIDER`), `llm.module.ts`, `llm.factory.ts`, `fixture.provider.ts`, `gemini.provider.ts`.
- `prompts/question-batch.prompt.ts` (`buildQuestionBatchPrompt`), `question-batch.ts`, restocking with retry (`question-stock.service.ts`); when there is no unseen question left, placement serves the oldest question already seen again (`UserSeenQuestion`, in `placement/placement-question.service.ts`).
- Docs: `QUESTION_GENERATION.md` (94 %), `GEMINI_PROVIDER.md` (78 %).
- Reworked later by VictorBro (#104, #130) and ninisse.

### Foundation — error codes (#126)

- `error-code.filter.ts` (100 %): invalid JSON → `request.invalid`, body > 100 kB → `request.tooLarge`, any other status without a code (unknown route 404, crash 500…) → `server.unexpected`.
- `validation.pipe.ts` (81 %): `CodeValidationPipe`, `LangParam`.

### `prisma/seed.ts` (77 %) — seed (#58, #140, #142, #143)

- `seedQuestionBank`, `findContentDir`, duplicate `sourceId` values refused before the transaction, seeding lessons from the outlines.
- Migration `add_lesson_content` (#142).

### `src/throttler/` (#20)

- `identity-throttler.guard.ts` + spec (100 % in my name, but VictorBro reworked them in #21, commit `e2768146`, merged into my #20: see the warning in 5).

### `scripts/lessons/` — the `lessons:author` tool (#178)

- `author.ts`, `prompt.ts` (`systemPrompt`, `lessonPrompt`, `issuesPrompt`, `PROMPT_VERSION`), `providers/claude.ts`, `providers/chat.ts` (`QuotaError`, `RateLimitError`, `retryRateLimits`), `check.ts`, `check-draft.ts`, `edits.ts`, `reply.ts`, `times.ts`, `report.ts`, the `author-lessons` skill.
- Drives the Claude Code CLI through `child_process` in a "write, validate, fix" loop.

### `src/presence/` — online status (#195)

- `presence.service.ts`: one Redis counter per user (`presence:<userId>`), +1 per open tab, −1 per closed tab after a grace period. Accepted friends are notified when you go from 0 to 1, and from 1 to 0.
- Plugged into VictorBro's WebSocket gateway (#181). See [presence/](presence/README.md).

### `src/prisma/` and `src/redis/` — startup checks (#222)

- `PrismaService.onModuleInit` runs a real `SELECT 1`, with 5 s maximum per connection. `RedisService` gives up if the first connection fails, and reconnects after that.
- Both services are VictorBro's (#3); I only changed how they start. See [startup-checks/](startup-checks/README.md).

### `src/auth/` — 2FA guards (#219)

- `two-factor.service.ts`: `setup` and `enable` refuse with `twoFactor.alreadyEnabled` (409) when 2FA is already on. The 2FA itself is VictorBro's (#5). See [two-factor-guards/](two-factor-guards/README.md).

### API e2e tests (`apps/api/test/`)

- `lessons.e2e-spec.ts` (95 %), `demo.e2e-spec.ts` (94 %), `error-codes.e2e-spec.ts` (86 %), `seed.e2e-spec.ts` (68 %).

## 4. Outside the backend

- **`packages/shared/src/lessons/`** (#142, #162): `schemas/*` (vocabulary, grammar, reading, functions, `artifactCommon`), `validation/*` (`validateBrief`, `validateContent`, `checkGrammarContent`…), `domain/*` (`parseRichText`, `vocabularyLesson`, `lessonCopy`…), `validateLesson`. Ported from Bastian's prototype (`bastian-schnitzler/lesson_prototype@928484d`), then extended to DE and EN.
- **Frontend** (#20, #125): chat page and `(mode)` shell (deleted since by VictorBro: the other modes in #64, the chat page and the shell in #200), `healthz/upstream`, parts of `lib/api/api.ts` and `lib/auth/session.ts`, addressing learners with tu in French.
- **Frontend, since 2026-11-05**: the reading lesson (#203, [reading-lesson/](reading-lesson/README.md)), the tutor in Markdown and the natural "Listen" voice (#214, [tutor-and-voice/](tutor-and-voice/README.md)), the header menu and the phone screens (#220, [header-menu/](header-menu/README.md)), the green dot (#195), the password checked in the browser to turn off 2FA (#218).
- **Browser tests**: the roadmap and lesson loop on real lessons (#202, [e2e-roadmap/](e2e-roadmap/README.md)).
- **Texts**: the privacy policy aligned with what the platform does (#206), tu everywhere in French (#125, #208). See [privacy-and-tu/](privacy-and-tu/README.md).
- **Docs**: `docs/content/lessons.md` (98 %), decisions on lessons, goal and streak (#139).
- **Content**: FR outlines A2–C2, FR/EN/DE briefs and lessons from A1 to C2.

## 5. My PRs, one by one

| Date | PR | What I did | Lines remaining (code / all) |
| --- | --- | --- | ---: |
| 08-22 | #20 | First version of the chat and the home page (front), throttling guard by identity | 947 / 947 |
| 09-18 | #58 | Seed of the question bank from `content/items` | 302 / 662 |
| 10-02 | #69 | Question generation by LLM when the pool is empty (provider, prompt, retry) | 317 / 317 |
| 10-04 | #111 | Default Gemini model: `gemini-3.6-flash` | 4 / 4 |
| 10-09 | #121 | FR outlines A2 to C2, LLM and question generation docs | 1 659 / 10 173 |
| 10-09 | #126 | An error code in every API error response (filter and pipe) | 443 / 443 |
| 10-08 | #125 | Addressing learners with tu in French | 62 / 62 |
| 10-13 | #128 | Lessons API: today, list, detail, accent-insensitive search | **1 896** / 1 896 |
| 10-21 | #140 | Seed of the lessons from the outlines | 32 / 32 |
| 10-21 | #139 | Doc of the decisions on lessons, daily goal and streak | 527 / 527 |
| 10-21 | #133 | New branding (see the warning below) | 346 / 346 |
| 10-28 | #142 | Port of the lesson schemas and validators from the prototype to `@ft/shared` | **7 211** / 17 551 |
| 10-29 | #143 | Demo learners on the dev stacks | 1 200 / 1 200 |
| 10-30 | #162 | Lesson validators for German and English | 437 / 437 |
| 11-01 | #178 | The `lessons:author` tool: Claude Code writes and validates the lessons | **1 935** / 1 935 |
| 11-02 | #183 | FR briefs and lessons, A1 to C2 | 16 / 64 573 |
| 11-03 | #184 | EN briefs and lessons, A1 to C2 | 0 / 61 329 |
| 11-03 | #185 | DE briefs and lessons, A1 to C2 | 1 / 66 509 |
| 11-12 | #195 | Online status: Redis counter, friends' green dot | — |
| 11-18 | #202 | Browser test of the roadmap and lessons on real lessons | — |
| 11-20 | #203 | The reading lesson in the browser | — |
| 11-20 | #206 | Privacy policy aligned with what the platform does | — |
| 11-20 | #208 | Consistent tu in French in the lessons and the prompt | — |
| 11-23 | #214 | The tutor's Markdown and a natural voice for "Listen" | — |
| 11-23 | #218 | The password to turn off 2FA checked in the browser | — |
| 11-23 | #219 | Refuse setup and enable when 2FA is already on | — |
| 11-23 | #220 | Header menu, course cards, phone screens | — |
| 11-26 | #215 | Reorganization of `docs/`, one page per module | — |
| 11-26 | #222 | Stop the API at startup on a bad `DATABASE_URL` or `REDIS_URL` | — |

The PRs after #185 are not in the old analysis: no line count for them.

**Contributions in other people's PRs** (hidden by the squash): #104 placement (+178 lines, 47 % of them in `change-level.tsx`), #29 onboarding migration (+145, with `schemas/item.ts`), #24 and #27 (small touch-ups).

**Branch `feat/86-daily-goal-page`** (daily goal page + e2e tests): merged on 2026-11-05 into bastian-schnitzler's PR #186. Its original commits are all by bastian-schnitzler.

### Warning: code in my name that I did not write

- `apps/web/components/shell/shell.tsx` and `throttle-by-ip.decorator.ts` (`@ThrottleByIp`): written by VictorBro (#21, commit `e2768146`, merged into my #20). The same commit also reworks `identity-throttler.guard.ts` and its test.
- The branding files from #133: the original commit is by `eahmeti`, an identity that Git does not link to my account. They have been deleted since (commit `0b00fa7`).
- `lib/api/api.test.ts` and `e2e/support/session.ts`: about 40 to 45 % written by VictorBro.

## 6. What I need to be able to explain

1. The structure of a lesson (brief + content) for the 4 types, and what each validator checks.
2. Advanced Zod: `superRefine`, strict schemas, localized texts, aggregation of issues in `validateLesson`.
3. Prisma: explicit `select`, pagination, idempotent seed in a transaction, duplicate detection.
4. NestJS: 404 and 409 statuses, exception filters, pipes, the `ERROR_CODES` contract between the API and the front end.
5. Accent-insensitive search (Unicode normalization).
6. LLM provider abstraction and injection by token (`LLM_PROVIDER`).
7. `lessons:author`: driving the CLI through `child_process`, versioned prompts, handling quotas and 429s.
8. What comes from the prototype (#142) and what I adapted afterwards (#162).
9. Presence: why one Redis counter per person, why wait before subtracting 1, why only friends see the dot.
10. API startup: why `$connect()` is not enough, and when Redis should give up or retry.
11. The reading lesson: the hover countdown, and how a new lesson type plugs into Bastian's player.
12. The 2FA guards: which states are refused, with which error code.
