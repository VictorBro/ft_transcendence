# My trace in Verso — Anaïs (`avarrett`)

> Git identity: `ninisse`. Every number below can be checked with the command next to it, or comes
> from [docs/code-ownership.md](../../code-ownership.md), which explains its own method.

**My role in one sentence:** I built the **learner's progress** on the server and its pages: the
course and its daily goal, the roadmap rules (goal, streak, level completion), the server-run lesson
attempts, and the gamification (XP and ranks, daily challenge, achievements), plus the first versions
of the avatar upload and of the placement exam page.

## 1. In numbers

| Indicator | Value | How to check it |
| --- | ---: | --- |
| PRs merged on `main` that I authored | 9 | `git log --author=ninisse --format='%h %s' main` (one squash commit per PR) |
| Period (first and last of these squash commits) | 2026-09-13 → 2026-11-20 | `git log --author=ninisse --format=%ad --date=short main \| sort \| sed -n '1p;$p'` |
| PRs of others I helped on | 0 | [code-ownership.md](../../code-ownership.md), "En un coup d'œil" |
| Files touched (created or changed, even by one line) | 88 | [code-ownership.md](../../code-ownership.md), "En un coup d'œil", with its method |
| … of which code (`apps`, `packages`, `e2e`) | 79 | same |

**Careful with the size of the squash commits.** `git show --shortstat` on #29, #42 and #104 counts
other people's commits too, because those PRs were squashed with them (see section 3). Do not quote
those totals as mine.

## 2. My PRs

| PR | Title | Part | Mine in it |
| --- | --- | --- | --- |
| #29 | feat: onboarding db migration with eval | [onboarding-migration/](onboarding-migration/README.md) | my commit `9c17019` only: the migration (3 tables, enums, indexes) and the signup throttle line |
| #42 | feat: avatar upload | [avatar-upload/](avatar-upload/README.md) | the first version; Victor's `f1c9a94` reworked it in the same PR |
| #60 | feat(api): courses api for languages, levels and daily goals | [courses-api/](courses-api/README.md) | all of it |
| #104 | feat: 50 placement and result | [placement-web/](placement-web/README.md) | the first placement frontend (6 commits, 2026-09-26 to 2026-10-03); not the screens, not the API |
| #120 | feat(api): roadmap rules for the daily goal, streak and level #80 | [roadmap-rules/](roadmap-rules/README.md) | all of it |
| #132 | feat: #94 gamification rules and schemas | [gamification-rules/](gamification-rules/README.md) | all of it |
| #180 | feat: 95 award xp | [award-xp/](award-xp/README.md) | all of it |
| #190 | feat: 145 lesson attempts | [lesson-attempts/](lesson-attempts/README.md) | all of it (the player core it calls is Bastian's #175) |
| #199 | feat: 97 gamification pages | [gamification-pages/](gamification-pages/README.md) | all of it |

To list the commits inside a squashed PR: `git log --all --format='%h %an %s' -- <file>` on one of
its files, as done in each part.

## 3. Shared PRs: who did what

- **#29**: Victor added `scripts/check-prisma-drift.sh` and `scripts/check-prisma-format.sh`
  (`83bc7ab`), the PR title script, Makefile, CONTRIBUTING and docs changes. Endrit (#32, merged into
  #29) adapted `QuestionBank` to the content files and made `sourceId` unique.
- **#42**: Victor (`f1c9a94`) added the magic bytes check, relative URLs, `DELETE me/avatar`, the drawn
  default (`lib/social/avatar.ts`), `AvatarTooLargeFilter` and all the tests.
- **#104**: Victor (`bd0d66d`, `dc9acfb`, `c2aa327`, `deaf799`) split my exam component into three
  screens, added the level override and the instant retake, and changed the placement API, the item
  bank and the LLM part. Endrit (`90866f8`) changed the look.

**Note for the defence:** [docs/modules/orm.md](../../modules/orm.md) (section on who did what)
credits me with `check-prisma-drift.sh` and `check-prisma-format.sh`. They are Victor's (`83bc7ab`),
in my PR #29. `code-ownership.md` does not list them under my name. I did not change `orm.md` here.

## 4. My areas of the repo

The full list, folder by folder, is in [code-ownership.md](../../code-ownership.md). The areas where
I am most present:

- `apps/api/src/lessons/`: `gamification.rules.ts`, `gamification.ts`, `roadmap.rules.ts`,
  `attempts.controller.ts`, `attempts.service.ts`, `attempt-ref.ts`, and `applyFinish` /
  `achievements` in `lessons.service.ts`.
- `apps/api/src/courses/`: the courses API.
- `apps/api/prisma/migrations/`: `add_user_levels_and_question_bank` (with Endrit),
  `add_active_lang`, `add_lesson_attempt`, `add_gamification`.
- `packages/shared/src/schemas/gamification.ts`.
- `apps/web`: `components/courses/gamification.tsx`, the achievements page, `lib/gamification/achievements.ts`,
  `lib/gamification/xp-breakdown.ts`, `lib/placement/placement-client.ts`, `lib/placement/schema.ts`.
- Tests: `gamification.e2e-spec.ts`, `attempts.e2e-spec.ts`, `courses.e2e-spec.ts`,
  `roadmap.rules.spec.ts`, `gamification.rules.spec.ts`, `e2e/tests/gamification.spec.ts`.

## 5. What others built on top of my code

- **Luca** (#141) wrote `goal.ts` (`lockCourse`, `meetGoal`) and rewrote `setGoal`; my rules
  (`isMet`, `metOn`, `courseDay`) are what it calls.
- **Luca** (#201) added `findAttempt()` to my `attempts.service.ts` for the lesson discussion.
- **Bastian** (#171, #186) added the `ready` flag and `comingSoon` to my roadmap rules.
- **Endrit** (#143) uses my roadmap rules in the demo learners; (#220) changed one class of
  `ChallengeCard`.
- **Victor** (#181) sends `COURSE_UPDATED` after my writes.
