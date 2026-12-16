# Anaïs — my modules

What I (`avarrett` on GitHub, `ninisse` in Git) built, explained for the defence, in simple English.
One folder per part. Each folder has: what it is for, the files and **who wrote what**, the code piece
by piece, mermaid diagrams, a step-by-step example, the tests with their commands, the concepts, and
possible defence questions.

The full list of files I touched is in [docs/code-ownership.md](../../code-ownership.md). My work in
numbers is in [ma-trace.md](ma-trace.md).

## Reading order

| # | Folder | Code | PRs |
| - | ------ | ---- | --- |
| 1 | [gamification-rules/](gamification-rules/README.md) — XP, ranks, the daily challenge, the 16 achievements (pure rules) | `apps/api/src/lessons/gamification.rules.ts`, `packages/shared/src/schemas/gamification.ts` | #132, #180 |
| 2 | [gamification-rules/schemas.md](gamification-rules/schemas.md) — the Zod schemas of the gamification | `packages/shared/src/schemas/gamification.ts` | #132, #180 |
| 3 | [award-xp/](award-xp/README.md) — storing XP, the challenge and achievements, under the course lock | `apps/api/src/lessons/gamification.ts`, migration `add_gamification` | #180 |
| 4 | [award-xp/flow.md](award-xp/flow.md) — the path of one request, file by file | `attempts.service.ts`, `lessons.service.ts`, `courses.service.ts` | #180, #190 |
| 5 | [gamification-pages/](gamification-pages/README.md) — rank, challenge, results card, achievements page | `apps/web/components/courses/gamification.tsx`, `achievements/page.tsx` | #199 |
| 6 | [lesson-attempts/](lesson-attempts/README.md) — the server runs every lesson: start, pages, finish | `apps/api/src/lessons/attempts.*`, `attempt-ref.ts` | #190 |
| 7 | [lesson-attempts/grading.md](lesson-attempts/grading.md) — how a lesson is scored (Bastian's core) | `packages/shared/src/lessons/player/score.ts` (not mine) | #175 (Bastian), #190 |
| 8 | [roadmap-rules/](roadmap-rules/README.md) — daily goal, streak, level completion, time zones | `apps/api/src/lessons/roadmap.rules.ts` | #120 |
| 9 | [courses-api/](courses-api/README.md) — start a course, change its goal and level | `apps/api/src/courses/` | #60 |
| 10 | [avatar-upload/](avatar-upload/README.md) — upload an avatar (my first version, Victor's rework) | `users.controller.ts`, `users.service.ts`, profile edit page | #42 |
| 11 | [placement-web/](placement-web/README.md) — the placement exam page (my part, not Victor's screens) | `placement/page.tsx`, `placement-exam.tsx`, `lib/placement-*.ts` | #104 |
| 12 | [onboarding-migration/](onboarding-migration/README.md) — the first tables: courses and the question bank | migration `add_user_levels_and_question_bank` | #29 |

## Files per folder

- **gamification-rules/**: `apps/api/src/lessons/gamification.rules.ts` + `.spec.ts`;
  `packages/shared/src/schemas/gamification.ts` + `.test.ts`; one line of
  `packages/shared/src/schemas/index.ts`.
- **award-xp/**: `apps/api/src/lessons/gamification.ts`; migration
  `20261107184854_add_gamification`; my lines in `schema.prisma`, `lessons.service.ts`
  (`applyFinish`, `achievements`, `challengeOfToday`, 3 fields of `today`), `courses.service.ts`
  (`award` call), `lessons.controller.ts` (achievements route), `lessons.dto.ts`, `lesson.ts`
  (`FinishResultSchema` fields); `apps/api/test/gamification.e2e-spec.ts`.
- **gamification-pages/**: `apps/web/components/courses/gamification.tsx`;
  `apps/web/app/[locale]/(dashboard)/learn/[lang]/achievements/page.tsx`; `apps/web/lib/gamification/achievements.ts`;
  `apps/web/lib/gamification/xp-breakdown.ts` + `.test.ts`; my lines in the course page, the results page and
  `messages.test.ts`; `e2e/tests/gamification.spec.ts`.
- **lesson-attempts/**: `apps/api/src/lessons/attempts.controller.ts`, `attempts.service.ts`,
  `attempt-ref.ts` + `.spec.ts`; migration `20261103225542_add_lesson_attempt`; my change in
  `apps/api/prisma/seed.ts`; the counter in `metrics.ts`; `apps/api/test/attempts.e2e-spec.ts`,
  `attempts.fixtures.ts`.
- **roadmap-rules/**: `apps/api/src/lessons/roadmap.rules.ts` + `.spec.ts`.
- **courses-api/**: `apps/api/src/courses/` (controller, service, DTOs, module, spec);
  `apps/api/test/courses.e2e-spec.ts`; migration `20260917234934_add_active_lang`; `CoursesSchema` and
  `SetGoalSchema` in `packages/shared/src/schemas/course.ts`.
- **avatar-upload/**: `apps/api/src/users/users.controller.ts` and `users.service.ts` (avatar parts),
  `apps/api/src/app.setup.ts`, `apps/api/Dockerfile`, `compose.yml`, the profile edit page,
  `apps/web/components/common/avatar.tsx`.
- **placement-web/**: `apps/web/lib/placement/placement-client.ts` + `.test.ts`, `placement-schema.ts`;
  `apps/web/app/[locale]/(dashboard)/learn/[lang]/placement/page.tsx` and `placement-exam.tsx`;
  `useCallback` in `apps/web/lib/i18n/error-message.ts`; the first version of `e2e/tests/placement.spec.ts`.
- **onboarding-migration/**: migration `20260913181513_add_user_levels_and_question_bank`; the first
  `UserLevel`, `QuestionBank`, `UserSeenQuestion` models; the signup throttle line in
  `auth.controller.ts`.

## How the parts fit together

```mermaid
flowchart TD
  OM["onboarding-migration<br/>UserLevel table (#29)"] --> CA["courses-api<br/>start a course, goal, level (#60)"]
  CA --> PW["placement-web<br/>placement exam page (#104)"]
  PW -->|"sets the level"| CA
  RR["roadmap-rules<br/>goal, streak, level complete (#120)"] --> AX
  GR["gamification-rules<br/>XP, ranks, challenge, achievements (#132)"] --> AX["award-xp<br/>store what was earned (#180)"]
  LA["lesson-attempts<br/>server-run lessons (#190)"] -->|"last page: applyFinish"| AX
  AX --> GP["gamification-pages<br/>what the learner sees (#199)"]
  AU["avatar-upload (#42)"]
```

## Not mine, but close to my code

- **Luca** (#141): `lockCourse`, `meetGoal`, `currentDay` in `goal.ts`, and `setGoal`. My
  `award()` and `applyFinish()` run inside them.
- **Bastian** (#175): the lesson player core (plan, submit, scoring, views) that my attempts server
  calls. (#171, #186): the `ready` flag in my roadmap rules.
- **Endrit** (#128): `today()`, `load()`, `checkCourse`, `findLesson`. (#32): the question bank columns.
- **Victor**: the rework of my avatar upload (`f1c9a94`), the placement screens (`dc9acfb`), the
  socket gateway (#181), and the Prisma checks of #29.
