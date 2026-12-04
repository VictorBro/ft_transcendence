# Lessons API (`apps/api/src/lessons/`)

> PRs involved: **#128** (today, list, detail, search) and **#178** (the `lessons:author` tool, two of whose tests live in this folder). For the full path of a request (throttler, pipe, filter), also read [request-lifecycle.md](request-lifecycle.md).

## 1. What this module is for

A learner has **one course per language** (the `UserLevel` table). Each course has a **level** (A1 … C2), set by the placement test.

This module answers three questions from the front end:

1. **"What do I do today?"** → `GET /api/courses/:lang/today`
2. **"Show me all the lessons of my level, with search, filters, sorting and pages"** → `GET /api/courses/:lang/lessons`
3. **"Show me a single lesson"** → `GET /api/courses/:lang/lessons/:id`

Two important rules:

- **The `brief` never leaves the database.** The `brief` is a column of `Lesson` that holds the whole content of the lesson. These routes must not send it. So every Prisma query has an **explicit `select`** (the exact list of columns to read).
- **Errors are codes, not sentences.** No course → `404 course.notFound`. Course without a level (before placement) → `409 course.notPlaced`.

### Technical words used here

| Word | Simple explanation |
|---|---|
| **Controller** | The class that receives the HTTP request. It says "this URL calls this method". Here it computes nothing: it hands over to the service. |
| **Service** | The class that does the real work (reading the database, computing). Nest creates it and gives it to the controller (dependency injection). |
| **Module** | The Nest box that declares "these controllers + these services go together". |
| **DTO** (Data Transfer Object) | The shape of the data coming in or going out. Here, a class built from a Zod schema in `@ft/shared`. |
| **Pipe** | A customs officer: it checks (and can transform) a parameter **before** the controller method receives it. |
| **Guard** | A bouncer: it decides whether the request may go through (valid session? too many requests?). |
| **Exception filter** | The after-sales service: it catches an error and builds the JSON error response. |
| **Prisma** | The ORM: it translates `prisma.lesson.findMany(...)` into SQL for PostgreSQL. |
| **`select`** | The "shopping list" given to Prisma: "read only these columns". A column that was not asked for cannot leak. |
| **Zod** | A schema library: it checks that an object has the right shape (`.parse()` throws an error otherwise). |

## 2. The files

### What I wrote (or co-wrote)

| File | Role |
|---|---|
| [lessons.controller.ts](../../../../apps/api/src/lessons/lessons.controller.ts) | The `today`, `lessons`, `lessons/:id` routes. Each method is one line: it calls the service. It creates `new Date()` once per request, so that the service receives the time as a parameter (easier to test). |
| [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | `LessonsService`: reads the course, the lessons of the level, the results, and builds the responses. Defines `COURSE_SELECT` and `RESULT_SELECT`. Each response is validated by its shared schema (`TodaySchema`, `LessonPageSchema`, `LessonCardSchema`) before it goes out. |
| [lesson-search.ts](../../../../apps/api/src/lessons/lesson-search.ts) | `searchLessons` (keep → sort → cut into pages) and `bareVowels` (the German `ae`/`oe`/`ue` trick). Pure functions, no database. |
| [course-lookup.ts](../../../../apps/api/src/lessons/course-lookup.ts) | `checkCourse` (404 / 409), `findLesson` (404 `lesson.notFound`), and `LESSON_SELECT` (the columns of a lesson card, without `brief`). Plain functions, reused by other files. |
| [lessons.dto.ts](../../../../apps/api/src/lessons/lessons.dto.ts) | The DTOs created with `createZodDto(...)`. `LessonQueryDto` validates the `?q=…&sort=…` parameters. The others document the responses in Swagger (`/api/docs`). |
| [lessons.module.ts](../../../../apps/api/src/lessons/lessons.module.ts) | Imports `GatewayModule` and `LlmModule`. Declares `LessonsController`, `AttemptsController`, `DiscussionController`, `LessonsService`, `AttemptsService`, `DiscussionService`. Exports `LessonsService`. |
| [lesson-search.spec.ts](../../../../apps/api/src/lessons/lesson-search.spec.ts) | Unit tests for the search: text, accents, German, filters, sorting, groups, pages. |
| [course-lookup.spec.ts](../../../../apps/api/src/lessons/course-lookup.spec.ts) | Tests for `checkCourse` and `findLesson` (with a fake Prisma client). |
| [lesson-complete.spec.ts](../../../../apps/api/src/lessons/lesson-complete.spec.ts), [lesson-edits.spec.ts](../../../../apps/api/src/lessons/lesson-edits.spec.ts) | (#178) They test the `scripts/lessons/` tool (`lessons:author`), not the HTTP routes. They live here because they are about lessons. |
| [lessons.e2e-spec.ts](../../../../apps/api/test/lessons.e2e-spec.ts) | End-to-end test: real Nest app, real database, HTTP requests with Supertest. Checks 401, 400, 404, 409, 200, and that the `brief` never shows up (a `brief-secret-marker` marker is searched for in the responses). |

### The neighbours (not written by me)

| File | Author / PR | Link with my code |
|---|---|---|
| [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) | ninisse (#120, ticket #80) | `plan`, `levelProgress`, `courseDay`, `statusOf`…: the rules that `today` calls. |
| [goal.ts](../../../../apps/api/src/lessons/goal.ts) and `applyFinish` in `lessons.service.ts` | luca-mattei (#141); `applyFinish` pulled out into a function by ninisse (#190) | Finishing a lesson and the daily goal. They reuse `checkCourse` and `findLesson`. |
| [gamification.ts](../../../../apps/api/src/lessons/gamification.ts), [gamification.rules.ts](../../../../apps/api/src/lessons/gamification.rules.ts), `GET achievements` route | ninisse (#132 and #180, tickets #94 and #95) | XP, rank, challenge, achievements. Added to `today` later (`xp`, `challenge`, `earnedToday`). |
| [attempts.controller.ts](../../../../apps/api/src/lessons/attempts.controller.ts) | ninisse (#190, ticket #145) | The lesson player (attempts), under the same `courses/:lang` prefix. |
| `ready` field and `readyOnly` option | bastian-schnitzler (#171, ticket #84) | A lesson that is not ready yet is listed but never proposed. |
| `ready` in `LESSON_SELECT` and on the cards, `soon` status (filter, groups, sorting) | luca-mattei (#196, ticket #87) | The list also shows the lessons not written yet. |
| [discussion.controller.ts](../../../../apps/api/src/lessons/discussion.controller.ts), `discussion.service.ts` | luca-mattei (#201) | The lesson tutor (questions to the LLM with `streamText`), under the same `courses/:lang` prefix. |

### Diagram of the files and their dependencies

```mermaid
flowchart LR
  subgraph shared["packages/shared (@ft/shared)"]
    SCH["schemas/lesson.ts (LessonCardSchema, LessonQuerySchema, foldText)"]
    LANG["schemas/language.ts (LanguageSchema)"]
    ERR["schemas/errors.ts (ERROR_CODES)"]
  end

  subgraph api["apps/api/src"]
    VP["validation.pipe.ts (LangParam, CodeValidationPipe)"]
    AUTHD["auth/auth.decorators.ts (CurrentUser)"]
    PRISMA["prisma/prisma.service.ts"]
    subgraph lessons["lessons/"]
      MOD["lessons.module.ts"]
      CTRL["lessons.controller.ts"]
      DTO["lessons.dto.ts"]
      SVC["lessons.service.ts"]
      LOOK["course-lookup.ts"]
      SEARCH["lesson-search.ts"]
      RULES["roadmap.rules.ts (neighbour)"]
      GOAL["goal.ts (neighbour)"]
      GAMI["gamification*.ts (neighbour)"]
    end
  end

  MOD --> CTRL
  MOD --> SVC
  CTRL --> SVC
  CTRL --> DTO
  CTRL --> VP
  CTRL --> AUTHD
  DTO --> SCH
  VP --> LANG
  SVC --> PRISMA
  SVC --> LOOK
  SVC --> SEARCH
  SVC --> RULES
  SVC --> GOAL
  SVC --> GAMI
  SVC --> SCH
  SEARCH --> SCH
  LOOK --> SCH
  LOOK -.->|"error codes"| ERR
```

## 3. The HTTP routes

The global prefix is `api` (set in [app.setup.ts](../../../../apps/api/src/app.setup.ts)), so the real URL starts with `/api`. `:lang` is `en`, `fr` or `de` (`LEARNABLE_LANGUAGES`). All routes require a session (`ft.sid` cookie).

### Errors shared by the three routes

| Status | `message` | When |
|---|---|---|
| 401 | `"auth.sessionRequired"` | No session (the global `AuthGuard` refuses). |
| 400 | `["course.unknownLanguage"]` | `:lang` is not `en`/`fr`/`de` (the `LangParam` pipe refuses). It is an **array**, because the pipe always returns a list of codes. |
| 404 | `"course.notFound"` | The user has no course in this language. |
| 429 | `"server.rateLimited"` | More than 100 requests per minute on this route for this account (the default of `RATE_LIMIT_PER_MINUTE`, see [../throttler/README.md](../throttler/README.md)). |

### `GET /api/courses/:lang/today`

- **Parameters**: `lang` (path).
- **Responses**: `200` (`TodaySchema`), `401`, `400`, `404`, **`409 course.notPlaced`** (course without a level).
- **Content**: the course day, the goal (`target`), the lessons done (`done`), proposed (`proposed`) and extra (`extra`), the day streak (`streak`), the progress in the level, the next level, then the XP, the challenge and the day's achievements (added by gamification, #180, ticket #95).

Example (shortened):

```json
{
  "day": "2026-11-15",
  "target": 3,
  "met": false,
  "done": [
    {
      "id": "fr-greetings-and-goodbyes", "level": "A1", "position": 1,
      "kind": "functions", "topic": null, "theme": "daily_life",
      "title": "Bonjour, au revoir", "summary": "Saluer et prendre congé.", "ready": true,
      "status": "done", "score": 85, "day": "2026-11-15",
      "finishedAt": "2026-11-15T08:12:00.000Z"
    }
  ],
  "proposed": [],
  "extra": [],
  "streak": { "current": 4, "best": 9, "today": false },
  "progress": { "total": 120, "attempted": 12, "passed": 10, "needed": 96, "comingSoon": 0, "complete": false },
  "levelAfter": "A2",
  "xp": { "total": 340, "rank": 3, "rankStart": 300, "nextRankAt": 600 },
  "challenge": { "code": "vocabulary", "done": false },
  "earnedToday": []
}
```

> The values are made up for the example. The **shape** is the one of `TodaySchema` ([packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts)).

### `GET /api/courses/:lang/lessons`

- **Parameters**: `lang` (path) + search parameters (query string), all optional:

| Parameter | Values | Default | If the value is wrong |
|---|---|---|---|
| `q` | free text (cut at 100 characters) | `''` | `''` |
| `status` | list `todo,done,failed,soon` (`soon` = lesson not ready yet) | `[]` (no filter) | unknown values ignored |
| `kind` | list `grammar,vocabulary,functions,reading` | `[]` | ignored |
| `topic`, `theme` | lists | `[]` | ignored |
| `sort` | `position`, `score`, `finishedAt` | `position` | `position` |
| `dir` | `asc`, `desc` | `asc` | `asc` |
| `group` | `none`, `status`, `day`, `kind` | `none` | `none` |
| `page` | integer ≥ 1 (digits only) | `1` | `1` |

  Each field of `LessonQuerySchema` has a `.catch(...)`: **a badly written URL never gives 400**, it falls back to the default value.
- **Responses**: `200` (`LessonPageSchema`), `401`, `400` (language), `404`, **`409 course.notPlaced`**.

Example for `GET /api/courses/fr/lessons?q=coeur&page=1`:

```json
{
  "day": "2026-11-15",
  "levelTotal": 120,
  "items": [
    {
      "id": "fr-le-coeur", "level": "A1", "position": 7,
      "kind": "vocabulary", "topic": null, "theme": "health",
      "title": "Le cœur", "summary": "…", "ready": true,
      "status": "todo", "score": null, "day": null, "finishedAt": null
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

> `id`, `theme` and `title` are made up. `levelTotal` = all the lessons of the level, `total` = those that pass the filters, `pageSize` = `LESSONS_PAGE_SIZE` = 20.

### `GET /api/courses/:lang/lessons/:id`

- **Parameters**: `lang`, `id` (e.g. `fr-verb-etre-present`).
- **No 409 here**: you can open a lesson even before placement.
- **Responses**: `200` (`LessonCardSchema`), `401`, `400` (language), `404 course.notFound` (no course), `404 lesson.notFound` (unknown id, malformed id, or a lesson from another language).

Example (taken from the e2e test, before placement):

```json
{
  "id": "fr-test-alpha", "level": "A1", "position": 9001,
  "kind": "grammar", "topic": "nouns_and_determiners", "theme": null,
  "title": "Le cœur du testeur", "summary": "Une leçon de test.", "ready": true,
  "status": "todo", "score": null, "day": null, "finishedAt": null
}
```

> The `GET /api/courses/:lang/achievements` route is in the same controller, but it comes from gamification (#180, ticket #95), not from me.

## 4. Diagrams

### 4.1 Full path of a `GET /api/courses/fr/lessons?q=coeur` request

```mermaid
sequenceDiagram
  autonumber
  participant C as Client (browser or Next.js)
  participant MW as Express middlewares (httpMetrics, session)
  participant TG as IdentityThrottlerGuard (global)
  participant AG as AuthGuard (global)
  participant P as Pipes (LangParam, CodeValidationPipe)
  participant CT as LessonsController
  participant S as LessonsService
  participant L as course-lookup.ts
  participant DB as Prisma / PostgreSQL
  participant SR as lesson-search.ts
  participant F as ErrorCodeFilter (global)

  C->>MW: GET /api/courses/fr/lessons?q=coeur (cookie ft.sid)
  MW->>MW: starts the timer, loads the session from Redis
  MW->>TG: request
  TG->>TG: key = user:id, counts the requests on this route
  alt more than 100 in 1 minute
    TG-->>F: ThrottlerException 429 server.rateLimited
  end
  TG->>AG: ok
  AG->>DB: reloads the user (findById)
  alt no session or user deleted
    AG-->>F: UnauthorizedException 401 auth.sessionRequired
  end
  AG->>P: request.user = user
  P->>P: LangParam checks lang = fr
  alt unknown language
    P-->>F: BadRequestException 400 course.unknownLanguage
  end
  P->>P: LessonQueryDto reads q, sort, page... (default values if wrong)
  P->>CT: listLessons(user, fr, query)
  CT->>S: lessons(user.id, fr, timeZone, now, query)
  S->>DB: userLevel.findUnique select COURSE_SELECT
  DB-->>S: course or null
  S->>L: checkCourse(course, placed: true)
  alt no course
    L-->>F: NotFoundException 404 course.notFound
  else course without a level
    L-->>F: ConflictException 409 course.notPlaced
  end
  par in parallel (Promise.all)
    S->>DB: lesson.findMany where lang, level select LESSON_SELECT (with ready)
  and
    S->>DB: lessonResult.findMany select RESULT_SELECT
  end
  DB-->>S: lessons of the level + results (never a brief)
  S->>S: toCard for each lesson (status, score, day)
  S->>SR: searchLessons(cards, query, fr)
  SR-->>S: items, total, page
  S->>S: LessonPageSchema.parse(...)
  S-->>CT: page of lessons
  CT-->>C: 200 JSON
  F-->>C: on error, JSON statusCode + message (a code)
```

### 4.2 The decisions (which status comes out?)

```mermaid
flowchart TD
  A["Request GET /api/courses/:lang/..."] --> T{"Fewer than 100 requests per minute on this route?"}
  T -->|"no"| R429["429 server.rateLimited"]
  T -->|"yes"| S{"Valid session?"}
  S -->|"no"| R401["401 auth.sessionRequired"]
  S -->|"yes"| LG{"lang in en, fr, de?"}
  LG -->|"no"| R400["400 course.unknownLanguage"]
  LG -->|"yes"| C{"Course found (userId + lang)?"}
  C -->|"no"| R404C["404 course.notFound"]
  C -->|"yes"| W{"Which route?"}
  W -->|"today or lessons"| N{"Does the course have a level?"}
  N -->|"no (no placement)"| R409["409 course.notPlaced"]
  N -->|"yes"| OK1["200 Today or LessonPage"]
  W -->|"lessons/:id"| F{"id well formed?"}
  F -->|"no"| R404L["404 lesson.notFound (no SQL query)"]
  F -->|"yes"| D{"Lesson found in this language?"}
  D -->|"no"| R404L2["404 lesson.notFound"]
  D -->|"yes"| OK2["200 LessonCard"]
```

### 4.3 The `searchLessons` search (keep, sort, cut)

```mermaid
flowchart LR
  IN["Cards of the level + query"] --> FOLD["foldText(q) then split into words"]
  FOLD --> KEEP{"For each card: filters AND text?"}
  KEEP -->|"no"| DROP["Card dropped"]
  KEEP -->|"yes"| SORT["Sort: group, then sort/dir, then position"]
  SORT --> CUT["Page = min(requested page, last page)"]
  CUT --> OUT["items (20 max), total, page"]
```

For the text, every typed word must be found in the title **or** the summary (after `foldText`). In German only, we also try `bareVowels`.

```mermaid
flowchart TD
  W["Typed word (already folded by foldText)"] --> P1{"Contained as is in the folded title or summary?"}
  P1 -->|"yes"| YES["The word is found"]
  P1 -->|"no"| DE{"Language = de?"}
  DE -->|"no"| NO["Not found: card dropped"]
  DE -->|"yes"| P2{"bareVowels(word) in the folded text?"}
  P2 -->|"yes"| YES
  P2 -->|"no"| P3{"bareVowels(word) in bareVowels(text)?"}
  P3 -->|"yes"| YES
  P3 -->|"no"| NO
```

## 5. The key points of the code, explained

### 5.1 The explicit `select` (why the brief never leaves)

Without `select`, Prisma reads **all** the columns. The `Lesson` table has a `brief` column (the full content). So we always give a list:

```ts
// course-lookup.ts
export const LESSON_SELECT = {
  id: true,
  level: true,
  position: true,
  kind: true,
  topic: true,
  theme: true,
  title: true,
  summary: true,
  ready: true,
} as const;
```

- `as const` tells TypeScript that the values are exactly `true`. Thanks to that, `Prisma.LessonGetPayload<{ select: typeof LESSON_SELECT }>` computes the exact type of the row (`LessonRow`).
- `COURSE_SELECT` and `RESULT_SELECT` (in the service) do the same for `UserLevel` and `LessonResult`. `RESULT_SELECT` also reads the linked lesson… but through `LESSON_SELECT`, so still without `brief`.
- **Second safety belt**: `LessonCardSchema` is a `z.strictObject`. If an extra field (like `brief`) came in, `.parse()` would fail (500) instead of sending it.
- The e2e test puts a `brief-secret-marker` marker in a brief and checks that it shows up in no response.

### 5.2 `checkCourse` and `findLesson` (course-lookup.ts)

- They are **plain functions**, not a service. Reason: finishing a lesson (#141) calls them inside a transaction, with its `tx`. A function that receives the Prisma client as a parameter works with `this.prisma` and with `tx`.
- `checkCourse(row, { placed: true })`: `null` → 404 `course.notFound`. `level === null` → 409 `course.notPlaced`. The **TypeScript overloads** (the first two signatures) say: with `placed: true`, the returned `level` is never `null`.
- `findLesson(db, lang, id)`: first checks the id format with `LessonIdSchema.safeParse`. Malformed → 404 **without an SQL query**. Otherwise `findFirst({ where: { id, lang }, select: LESSON_SELECT })`. Not found → 404 `lesson.notFound`.
- **Order**: we call `checkCourse` before `findLesson`. Without a course, the response must be `course.notFound`, not `lesson.notFound`.
- **Why 404 and not 400 for a malformed id?** The front end shows a 404 as "not there", a 400 as an error.

### 5.3 404 or 409?

- **404 Not Found**: the resource does not exist (no course in this language).
- **409 Conflict**: the resource exists, but its **state** prevents the action (the course exists, but has no level yet). Without a level, we don't know which lessons to show.
- `lessons/:id` does not require a level: you can open a single lesson before placement.

### 5.4 Accent-insensitive search

`foldText` comes from `@ft/shared` ([lesson.ts](../../../../packages/shared/src/schemas/lesson.ts)):

```ts
export function foldText(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(FOLDED_LETTER, (letter) => FOLDED_LETTERS[letter as FoldedLetter])
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}
```

`FOLDED_LETTERS` = `{ ß: 'ss', œ: 'oe', æ: 'ae' }`, and `FOLDED_LETTER` is the regex `[ßœæ]` built from its keys. `normalize('NFD')` turns "é" into an "e" followed by a separate accent, then `replace(/\p{M}/gu, '')` removes those accents.

- **NFD** ("decomposed" Unicode normalization) splits an accented letter into the base letter + a diacritic mark. `\p{M}` = "all diacritic marks". We remove them.
- `ß`, `œ`, `æ` do not decompose: we replace them by hand.
- Result: `"Éléphant"` → `"elephant"`, `"Mädchen"` → `"madchen"`, `"cœur"` → `"coeur"`.

`bareVowels` (German only): `text.replace(/([aou])e/g, '$1')`. Someone without a German keyboard types `maedchen` for `Mädchen`. `bareVowels("maedchen")` = `"madchen"` → found. Not in French: `coeur` would become `cour`, a different word.

### 5.5 Sorting and pages

- Three rules chained with `||`: the **group**, then the chosen **sort**, then the **position**. `0` (a tie) counts as `false`, so `||` moves on to the next rule.
- `nullsLast`: a lesson never started (score `null`) is always at the end, in ascending **and** descending order.
- Page too big (`page=99`) → we return the last page. Zero results → empty page 1.
- `.sort()` is called on the array returned by `.filter()` (a copy): the input is not modified (a test checks this).

### 5.6 Why `new Date()` in the controller?

The service receives the time as a parameter. So a test can give it any date. The course day is computed in the **user's time zone** (`user.timeZone`), and never before the last known day (`latestDay`): someone travelling west does not go back to a day that is already over.

### 5.7 `Promise.all`

In `load()`, reading the lessons and reading the results do not depend on each other. `Promise.all` runs them **at the same time**: less waiting.

## 6. What actually happens?

Scenario: Alice is logged in, she has a French course at level A1. The front end calls:

```
GET /api/courses/fr/lessons?q=Coeur&sort=score&page=0
Cookie: ft.sid=...
```

1. **Express middlewares.** `httpMetrics` starts a timer (for Prometheus). `express-session` reads the `ft.sid` cookie and loads the session from Redis: `req.session.userId = "alice-id"`.
2. **`IdentityThrottlerGuard`.** Alice has a `userId`, so the key is `user:alice-id` (not her IP). It is her 3rd request of the minute on this route: limit 100, it goes through.
3. **`AuthGuard`.** The route is not `@Public()`. It reloads Alice from the database (`findById`). She exists: `request.user = { id, timeZone: "Europe/Paris", … }`.
4. **Pipes.** `LangParam` checks `"fr"` with `LanguageSchema`: OK. The global `CodeValidationPipe` validates `@Query()` with `LessonQueryDto`: `q` becomes `"Coeur"`, `sort` = `"score"`, `page=0` is invalid (minimum 1) → `.catch(1)` replaces it with `1`. No 400.
5. **Controller.** `listLessons` calls `this.lessons.lessons("alice-id", "fr", "Europe/Paris", new Date(), query)`.
6. **Service, `load()`.**
   - `userLevel.findUnique({ where: { userId_lang }, select: COURSE_SELECT })` → `{ id: "c1", level: "A1", … }`.
   - `checkCourse(..., { placed: true })`: there is a course and a level → we continue.
   - In parallel: the 120 `fr` A1 lessons (with `LESSON_SELECT`, which contains `ready`) and all the results of the course (`RESULT_SELECT`).
   - The course day is computed in Alice's time zone.
7. **Cards.** Each lesson becomes a card: with a result, status `done` (score ≥ 70) or `failed`. Without a result, `todo` with `score/day/finishedAt` set to `null`.
8. **`searchLessons`.** `foldText("Coeur")` = `"coeur"`. We keep the cards whose folded title or summary contains `"coeur"` (e.g. "Le cœur" → `"le coeur"`). Sorted by ascending score, `null` at the end, ties broken by position. Page 1: the first 20.
9. **Output validation.** `LessonPageSchema.parse(...)`. Each card is a strict object: no `brief` possible.
10. **Response.** `200` with `{ day, levelTotal: 120, items, total, page: 1, pageSize: 20 }`. `httpMetrics` stops the timer when the response is closed.

Variant: Bob has a French course, but has not taken the placement test. Step 6: `level === null` → `checkCourse` throws `ConflictException('course.notPlaced')`. The global filter sees a valid code and lets Nest respond:

```json
{ "statusCode": 409, "message": "course.notPlaced", "error": "Conflict" }
```

## 7. The tests

| Test | What it proves |
|---|---|
| `lesson-search.spec.ts` | `CAFE` finds "Au café"; `coeur` finds "Le cœur" but never "La cour"; `maedchen` finds "Das Mädchen" in German only; all the words must be found; combined filters; sorting with `null` at the end; `page=99` → last page. |
| `course-lookup.spec.ts` | 404 / 409 from `checkCourse`; `findLesson` searches in the right language with `LESSON_SELECT`; a malformed id does not touch the database (`findFirst` never called). |
| `lessons.e2e-spec.ts` | 401 when anonymous; 400 for `klingon`; 404 without a German course; 409 before placement; a lesson still opens before placement; search, filters, sorting, pages over HTTP; you never see other people's results; after moving to A2, only the A2 lessons are listed; **never a brief**; Swagger documents the routes. |

Commands (scripts from `apps/api/package.json`): `pnpm --filter @ft/api test` for the unit tests, `pnpm --filter @ft/api test:e2e` for the e2e tests (database required).

## 8. Possible questions at the oral defence

**Q: Why a `select` on every Prisma query?**

A: Without `select`, Prisma reads all the columns, including `brief` (the full content of the lesson). With an explicit list, a column that was not asked for cannot leak. On top of that, `LessonCardSchema` is strict: an extra field would make the response fail.

**Q: What is the difference between 404 and 409 here?**

A: 404 = no course in this language. 409 = the course exists but has no level (placement not done), so we don't know which lessons to show.

**Q: Why does `lessons/:id` never return 409?**

A: A single lesson can be opened before placement. We call `checkCourse` without `placed: true`.

**Q: How does the accent-free search work?**

A: `foldText` lowercases, replaces `ß/œ/æ`, then normalizes to NFD (the letter and the accent are split) and removes the accents with `\p{M}`. We fold the typed text and the title/summary the same way, then do an `includes`.

**Q: What is `bareVowels` and why only in German?**

A: It removes the `e` after `a/o/u`: `maedchen` → `madchen`, to find `Mädchen`. In French, `coeur` would become `cour`, a different word.

**Q: Why is the search done in JavaScript and not in SQL?**

A: A level has at most 320 lessons, already loaded to compute the statuses. Filtering in memory lets us use exactly the same `foldText` as the rest of the project. *(This is my reading of the code: it loads all the lessons of the level then calls `searchLessons`.)*

**Q: What happens with `?page=0&sort=foo`?**

A: Nothing bad: each field of `LessonQuerySchema` has a `.catch(...)`. `page` falls back to 1, `sort` to `position`. Never a 400.

**Q: Why are `checkCourse` and `findLesson` functions and not service methods?**

A: Finishing a lesson calls them in a transaction with `tx`. A function that receives the Prisma client as a parameter works with both.

**Q: Why `checkCourse` before `findLesson`?**

A: Without a course, the right response is `course.notFound`. If we looked up the lesson first, we could respond `lesson.notFound`.

**Q: What exactly does the controller do?**

A: It binds a URL to a method, gets the user (`@CurrentUser`), the validated language (`LangParam`) and the parameters (`LessonQueryDto`), then calls the service. It contains no logic.

**Q: Why validate the response with Zod before sending it?**

A: To guarantee that the front end gets exactly the promised shape. An invalid card = corrupted data = a 500 visible in the logs, rather than a wrong response hidden away.

**Q: What did you not write in this folder?**

A: The roadmap rules (`roadmap.rules.ts`), finishing a lesson and the goal (`goal.ts`, `applyFinish`, #141), gamification (#132, #180), attempts (`attempts.*`, #190), the `soon` status and `ready` on the cards (#196) and the tutor (`discussion.*`, #201).
