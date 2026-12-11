# Bastian: my parts, explained for the defence

One folder per part of the project I worked on, in simple English. Each `README.md` has the same eight
sections: what it is for (with a table of technical words), the files and who wrote them, the code piece
by piece, mermaid diagrams, a concrete example step by step, the tests and how to run them, the
concepts to know, and possible questions at the defence.

Authorship follows [docs/code-ownership.md](../../code-ownership.md): each folder says plainly what is
not mine. My numbers and PRs are in [ma-trace.md](ma-trace.md).

## Reading order

| # | Folder | Code | PRs |
| - | ------ | ---- | --- |
| 1 | [placement-exam-api/](placement-exam-api/README.md): the placement exam on the server | `apps/api/src/placement/` | #71 |
| 2 | [e2e-browsers/](e2e-browsers/README.md): every browser test on Chromium, Firefox and WebKit, and the signup limit | `e2e/`, `.github/workflows/e2e.yml`, `apps/api/src/throttler/` | #169, #172, #177, #192 |
| 3 | [lesson-player-core/](lesson-player-core/README.md): the lesson player's plan, scoring and attempt (**priority**) | `packages/shared/src/lessons/player/` | #174, #175 |
| 4 | [lesson-player-web/](lesson-player-web/README.md): the lesson page, the player and the results in Next.js | `apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/`, `components/lesson/`, `lib/lesson-*.ts` | #192, #197 |
| 5 | [lesson-kinds-web/](lesson-kinds-web/README.md): the grammar, vocabulary and functions screens | `apps/web/components/lesson/kinds/`, `matching-pairs.tsx`, `flashcards.tsx`, `gender-page.tsx`, `speech.tsx` | #192, #197 |
| 6 | [daily-goal-page/](daily-goal-page/README.md): the course page with today's lessons | `apps/web/app/[locale]/(dashboard)/learn/[lang]/` | #186 |
| 7 | [api-client/](api-client/README.md): how the web app calls the API | `apps/web/lib/api/api-client.ts`, `apps/web/lib/api/api.ts`, `infra/caddy/` | #57, #192 |
| 8 | [lesson-contracts/](lesson-contracts/README.md): the shared lesson schemas and the content checks | `packages/shared/src/schemas/lesson.ts`, `apps/api/src/lessons/*-files.spec.ts` | #103, #114 |
| 9 | [ready-flag-and-french-a1/](ready-flag-and-french-a1/README.md): playable lessons only, the first French A1 lessons and outline | `Lesson.ready`, `roadmap.rules.ts`, `content/` | #171, #107, #127 |
| 10 | [dev-tooling/](dev-tooling/README.md): no commit on main, no `make` outside the devcontainer, PR history commands | `.husky/pre-commit`, `Makefile`, `.devcontainer/` | #31, #62, #57, #114 |
| 11 | [docs-site/](docs-site/README.md): the GitHub Pages site with the milestones and data models | `docs/index.html`, `docs/site/` | #102, #112, #114, #118, #170 |

Parts 3 to 6 are one feature from bottom to top: the rules on the server (3), the player in the browser
(4), the screens of each lesson kind (5), and the page that proposes the lessons (6). Read them in that
order.

## Files per folder

- **placement-exam-api/**: [README](placement-exam-api/README.md)
- **e2e-browsers/**: [README](e2e-browsers/README.md) · [signup-budget](e2e-browsers/signup-budget.md)
- **lesson-player-core/**: [README](lesson-player-core/README.md) · [plan-and-score](lesson-player-core/plan-and-score.md) · [attempt-and-redact](lesson-player-core/attempt-and-redact.md) · [kinds](lesson-player-core/kinds.md)
- **lesson-player-web/**: [README](lesson-player-web/README.md) · [data-flow](lesson-player-web/data-flow.md)
- **lesson-kinds-web/**: [README](lesson-kinds-web/README.md)
- **daily-goal-page/**: [README](daily-goal-page/README.md)
- **api-client/**: [README](api-client/README.md)
- **lesson-contracts/**: [README](lesson-contracts/README.md)
- **ready-flag-and-french-a1/**: [README](ready-flag-and-french-a1/README.md)
- **dev-tooling/**: [README](dev-tooling/README.md)
- **docs-site/**: [README](docs-site/README.md)

## Map of the parts

How the parts connect, from the content files to the browser. Dotted lines are parts that support the
others without being on the path of a request.

```mermaid
flowchart TB
  subgraph content["Content and contracts"]
    P8["8 lesson-contracts<br/>schemas/lesson.ts, content checks"]
    P9["9 ready-flag-and-french-a1<br/>Lesson.ready, French A1"]
  end
  subgraph server["Server (NestJS + @ft/shared)"]
    P1["1 placement-exam-api<br/>sets the course level"]
    P3["3 lesson-player-core<br/>plan, score, attempt, views"]
  end
  subgraph web["Web (Next.js)"]
    P7["7 api-client<br/>clientGet / apiGet"]
    P6["6 daily-goal-page<br/>today's lessons"]
    P4["4 lesson-player-web<br/>lesson page, player, results"]
    P5["5 lesson-kinds-web<br/>grammar, vocabulary, functions"]
  end
  subgraph support["Around the code"]
    P2["2 e2e-browsers<br/>3 browser engines"]
    P10["10 dev-tooling<br/>guards, PR history"]
    P11["11 docs-site<br/>milestones, data models"]
  end
  P8 --> P9
  P9 -->|ready lessons only| P6
  P8 -->|Today, LessonCard| P6
  P1 -->|level| P6
  P3 -->|page views over HTTP| P4
  P7 --> P6
  P7 --> P4
  P4 -->|one renderer per item type| P5
  P6 -->|start a lesson| P4
  P2 -.->|tests| P4
  P2 -.->|tests| P6
  P10 -.-> server
  P10 -.-> web
  P11 -.->|documents| content
```
