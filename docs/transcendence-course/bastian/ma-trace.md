# My trace in ft_transcendence: Bastian (`bastian-schnitzler`)

> Every number below can be reproduced: the command is next to it, or it points to
> [docs/code-ownership.md](../../code-ownership.md), which explains how it counts.
> Git identities: `bastian-schnitzler`, `Bastian Schnitzler`, `Bastian`, `baschni`, `Heinz Ruehman`
> (from code-ownership.md, "Les personnes").

**My role in one sentence:** I built the **lesson player** from the shared rules to the screens (plan,
scoring, attempt, the player and the grammar, vocabulary and functions lessons), the **daily goal
page**, the **placement exam API** and the **web app's API client**, and around them the lesson
contracts, the ready flag, the three-browser test suite, the team's dev tooling and the docs site.

## 1. In numbers

| Indicator | Value | How to reproduce it |
| --- | ---: | --- |
| PRs I opened, merged into `main` (up to #215) | 21 | `gh pr list --repo VictorBro/ft_transcendence --author bastian-schnitzler --state merged --base main --limit 300 --search 'merged:<2026-11-27' --json number --jq length` |
| … the same, all merged PRs (one more: #127, merged into #122) | 22 | the same command without `--base main` |
| Period (first and last of the 21) | 2026-09-13 (#31) → 2026-11-18 (#197) | the same command with `--json number,mergedAt` |
| PRs of others where I wrote commits | 1 (#122) | code-ownership.md, "En un coup d'œil", column "PR (a aidé)" |
| Files touched (created or changed, even one line) | 212 | code-ownership.md, "En un coup d'œil", with its method |
| … of which code (`apps`, `packages`, `e2e`) | 165 | same |
| Others' PRs I reviewed on GitHub (a submitted review) | 9 | `gh api -X GET search/issues -f q='repo:VictorBro/ft_transcendence is:pr reviewed-by:bastian-schnitzler -author:bastian-schnitzler' --jq .total_count` (review comments posted as plain PR comments are not counted) |

If `gh pr list` is not available (it uses GitHub's GraphQL API), the REST search gives the same
counts: `gh api -X GET search/issues -f q='repo:VictorBro/ft_transcendence is:pr is:merged author:bastian-schnitzler base:main merged:<2026-11-27' --jq .total_count`
(21; without `base:main`, 22). I checked the values above with it on 2026-12-01.

The 212 files by area, counted from my section of code-ownership.md ("Ses fichiers (212)"):

| Area | Files |
| --- | ---: |
| API (`apps/api`) | 37 |
| Web (`apps/web`) | 68 |
| Shared code (`packages/`) | 39 |
| Browser tests (`e2e/`) | 21 |
| Content (`content/`) | 25 |
| Documentation (`docs/`) | 8 |
| Infra, CI and repository root | 14 |

"Touched" is not "wrote": a file I changed by one line counts the same as a file I wrote. Each folder of
this course says which parts of a file are mine.

## 2. My PRs, by part

| PR | Title (short) | Explained in |
| --- | --- | --- |
| #31 | husky pre-commit and Makefile devcontainer guard | [dev-tooling/](dev-tooling/README.md) |
| #57 | generic API client | [api-client/](api-client/README.md) (and `croot` in [dev-tooling/](dev-tooling/README.md)) |
| #62 | merged PR overview commands | [dev-tooling/](dev-tooling/README.md) |
| #71 | placement exam API | [placement-exam-api/](placement-exam-api/README.md) |
| #102 | docs site and lessons data model page | [docs-site/](docs-site/README.md) |
| #103 | lesson contracts and content checks | [lesson-contracts/](lesson-contracts/README.md) |
| #107 | French A1 outline | [ready-flag-and-french-a1/](ready-flag-and-french-a1/README.md) |
| #112 | docs pages, live issue state | [docs-site/](docs-site/README.md) |
| #114 | rename to `LessonDraftFile`, docs, commitlint rule | [lesson-contracts/](lesson-contracts/README.md), [dev-tooling/](dev-tooling/README.md) |
| #118 | docs pages update | [docs-site/](docs-site/README.md) |
| #127 | German outline fixes (merged into #122) | [ready-flag-and-french-a1/](ready-flag-and-french-a1/README.md) |
| #169 | every e2e suite on Firefox and WebKit | [e2e-browsers/](e2e-browsers/README.md) |
| #170 | docs site: milestones 2 and 3 | [docs-site/](docs-site/README.md) |
| #171 | French A1 lessons and the ready flag | [ready-flag-and-french-a1/](ready-flag-and-french-a1/README.md) |
| #172 | signup limit back to 10 a minute | [e2e-browsers/](e2e-browsers/README.md) |
| #173 | wording on shipped pages | not explained here: text changes in `messages/*.json`, the course page and the course chooser, and the placement spec that reads them |
| #174 | lesson player: plan, scoring, view shapes | [lesson-player-core/](lesson-player-core/README.md) |
| #175 | lesson player: attempt core and page views | [lesson-player-core/](lesson-player-core/README.md) |
| #177 | second visit in a new tab (e2e) | [e2e-browsers/](e2e-browsers/README.md) |
| #186 | daily goal page | [daily-goal-page/](daily-goal-page/README.md) |
| #192 | lesson page, player and grammar lesson | [lesson-player-web/](lesson-player-web/README.md), [lesson-kinds-web/](lesson-kinds-web/README.md) |
| #197 | vocabulary and functions lessons | [lesson-kinds-web/](lesson-kinds-web/README.md), [lesson-player-web/](lesson-player-web/README.md) |

To list them yourself: `gh pr list --repo VictorBro/ft_transcendence --author bastian-schnitzler --state merged --limit 300 --json number,title,baseRefName`.

## 3. My areas of the repository

The full list of files is in code-ownership.md. Where I am most present:

- **`packages/shared/src/lessons/player/`**: the lesson player's domain (plan, score, attempt, redact,
  views, kind modules). Mine from #174 and #175, a port of my own `lesson_prototype`. Endrit added the
  reading kind (#203). See [lesson-player-core/](lesson-player-core/README.md).
- **`apps/web/components/lesson/` and the lesson routes**: the player, the controls, the matching
  boards, flashcards, gender page, speech, and the lesson, play and results pages (#192, #197). Not
  mine there: the discussion (Luca), the countdown and the reading screens (Endrit), the XP on the
  results (Anaïs).
- **`apps/web/lib/`**: the API client (#57) and the lesson client, history, navigation and gap helpers
  (#192, #197).
- **The course page** `apps/web/app/[locale]/(dashboard)/learn/[lang]/`: `today.tsx`, `start-level.tsx`
  and the daily goal page logic (#186). The page file and the goal picker were created by Victor.
- **`apps/api/src/placement/`**: the placement exam API (#71).
- **`packages/shared/src/schemas/lesson.ts`** and the content checks (#103, #114).
- **`e2e/`**: the Firefox and WebKit projects, the signup budget, the lesson specs (#169, #172, #177,
  #192).
- **Tooling and docs**: the commit and Makefile guards, the PR history commands, the GitHub Pages site.

What is **not** mine, though it is close to my work: the lesson file schemas and validators (Endrit,
#142), the lessons API for today, list and search (Endrit, #128, and Luca), the roadmap and
gamification rules (Anaïs), the lesson discussion with the tutor (Luca), and the 204 lessons beyond the
first French A1 dozen (Endrit).
