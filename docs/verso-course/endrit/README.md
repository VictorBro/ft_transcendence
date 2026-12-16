# My modules — contents

One folder per module I worked on. Each folder has mermaid diagrams (files, execution path, decisions), a concrete step-by-step example and a "Possible questions at the oral" section.

The full list of files I touched is in [docs/code-ownership.md](../../code-ownership.md). My path through the project, in numbers, is in [ma-trace.md](ma-trace.md).

## Suggested reading order

| # | Folder | Code | PR |
| - | ------ | ---- | -- |
| 1 | [shared-lessons/](shared-lessons/README.md) — lesson schemas and validators (**priority**) | `packages/shared/src/lessons/` | #142, #162 |
| 2 | [lessons-api/](lessons-api/README.md) — today, list, detail and search routes | `apps/api/src/lessons/` | #128, #178 |
| 3 | [lessons-api/request-lifecycle.md](lessons-api/request-lifecycle.md) — the life of a NestJS request | `app.setup.ts`, `app.module.ts` | — |
| 4 | [error-codes/](error-codes/README.md) — an error code in every response | `error-code.filter.ts`, `validation.pipe.ts` | #126 |
| 5 | [throttler/](throttler/README.md) — request limit per identity | `apps/api/src/throttler/` | #20 |
| 6 | [startup-checks/](startup-checks/README.md) — reject a bad `DATABASE_URL` or `REDIS_URL` at startup | `prisma.service.ts`, `redis.service.ts` | #222 |
| 7 | [seed/](seed/README.md) — fill the database from `content/` | `apps/api/prisma/seed.ts` | #58, #140, #142, #143 |
| 8 | [llm-question-generation/](llm-question-generation/README.md) — LLM-generated questions | `apps/api/src/llm/`, `question-generation/` | #69, #111, #121 |
| 9 | [lessons-author/](lessons-author/README.md) — the `lessons:author` tool | `apps/api/scripts/lessons/` | #178 |
| 10 | [demo/](demo/README.md) — demo learners | `apps/api/src/demo/` | #143 |
| 11 | [presence/](presence/README.md) — online status: Redis counter, friends' green dot | `apps/api/src/presence/`, `presence-dot.tsx`, `lib/realtime/presence.ts` | #195 |
| 12 | [reading-lesson/](reading-lesson/README.md) — the reading lesson in the browser | `components/lesson/kinds/reading.tsx`, `lib/lesson/reading.ts` | #203 |
| 13 | [tutor-and-voice/](tutor-and-voice/README.md) — tutor answers in Markdown, "Listen" voice | `tutor-answer.tsx`, `lib/speech/voice.ts` | #214 |
| 14 | [header-menu/](header-menu/README.md) — header menu, course cards, phone screens | `header-menu.tsx`, `course-menu.tsx`, `scroll-lock.ts` | #220 |
| 15 | [two-factor-guards/](two-factor-guards/README.md) — 2FA safeguards | `two-factor.service.ts`, `two-factor-panel.tsx` | #218, #219 |
| 16 | [e2e-roadmap/](e2e-roadmap/README.md) — browser test of the roadmap and the lessons | `e2e/tests/roadmap.spec.ts`, `e2e/support/lesson-play.ts` | #202, #203, #220 |
| 17 | [privacy-and-tu/](privacy-and-tu/README.md) — an honest privacy policy, informal "tu" in French | `lib/legal/content/`, `messages/fr.json`, `content/` | #206, #125, #208 |

## Files by folder

- **shared-lessons/** : [README](shared-lessons/README.md) · [schemas](shared-lessons/schemas.md) · [validation](shared-lessons/validation.md) · [domain](shared-lessons/domain.md) · [questions-oral](shared-lessons/questions-oral.md)
- **lessons-api/** : [README](lessons-api/README.md) · [request-lifecycle](lessons-api/request-lifecycle.md)
- **error-codes/** : [README](error-codes/README.md)
- **throttler/** : [README](throttler/README.md)
- **startup-checks/** : [README](startup-checks/README.md)
- **seed/** : [README](seed/README.md)
- **llm-question-generation/** : [README](llm-question-generation/README.md) · [providers](llm-question-generation/providers.md) · [prompt](llm-question-generation/prompt.md)
- **lessons-author/** : [WORKFLOW (summary)](lessons-author/workflow.md) · [README](lessons-author/README.md) · [CONCEPTS](lessons-author/concepts.md)
- **demo/** : [README](demo/README.md) · [CONCEPTS](demo/concepts.md)
- **presence/** : [README](presence/README.md)
- **reading-lesson/** : [README](reading-lesson/README.md)
- **tutor-and-voice/** : [README](tutor-and-voice/README.md)
- **header-menu/** : [README](header-menu/README.md)
- **two-factor-guards/** : [README](two-factor-guards/README.md)
- **e2e-roadmap/** : [README](e2e-roadmap/README.md)
- **privacy-and-tu/** : [README](privacy-and-tu/README.md)

## How it all fits together

```mermaid
flowchart LR
  OUT["content/outlines"] --> AUTH["lessons:author"]
  AUTH -->|"validates with"| SH["@ft/shared lessons"]
  AUTH --> FILES["content/briefs + content/lessons"]
  FILES --> SEED["prisma/seed.ts"]
  SEED -->|"validates with"| SH
  SEED --> DB[("PostgreSQL")]
  SEED -->|"if DEMO_PASSWORD"| DEMO["demo"]
  DEMO --> DB
  START["startup-checks"] -.->|"SELECT 1 at startup"| DB
  START -.->|"first connection"| REDIS[("Redis")]
  CLIENT["Next.js front end"] -->|"GET courses/:lang/..."| API["lessons API"]
  API --> DB
  API -.->|"errors"| ERR["ErrorCodeFilter"]
  CLIENT -->|"POST placement"| PQ["placement"]
  PQ --> LLM["question-generation + LLM"]
  LLM --> DB
  CLIENT --> READ["reading lesson"]
  CLIENT --> TUTOR["tutor + voice"]
  CLIENT --> MENU["header menu"]
  CLIENT --> TFA["2FA safeguards"]
  TFA --> API2["auth API"]
  CLIENT <-->|"WebSocket"| PRES["presence"]
  PRES --> REDIS
  E2E["e2e-roadmap (Playwright)"] -.->|"plays real lessons"| CLIENT
```
