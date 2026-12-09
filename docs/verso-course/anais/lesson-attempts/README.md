# Lesson attempts: the server runs every lesson

> PR: **#190** (closes #145), "feat: 145 lesson attempts".
> How a page and a lesson are scored (Bastian's shared core): [grading.md](grading.md).
> What happens when the last page closes the attempt: [../award-xp/](../award-xp/README.md).

## 1. What it is for

Before #190, a lesson ended with `PUT /api/courses/:lang/lessons/:id/result { score }`: **the
browser sent its own score**. Anyone could send `{ "score": 100 }` with `curl`. The route was
hidden behind a `LESSON_STUB` flag for that reason.

#190 replaces it. **The server runs the attempt from start to end**:

- the browser asks to **start** a lesson; the server creates an attempt row;
- the browser sends **one page of answers at a time**; the server scores it, saves it and moves a
  cursor to the next page;
- on the **last page**, the server computes the lesson score itself and records the result
  (`applyFinish`).

The browser never sends a score, never sees the correct answers before the results, and cannot
answer a page twice or skip one.

| Route | What it does |
| --- | --- |
| `GET /api/courses/:lang/lessons/:id/attempt` | The lesson's outline and the learner's attempt (`null` before the first start). Read only. |
| `POST /api/courses/:lang/lessons/:id/attempt { locale }` | Start (201), resume the one in progress (200), or retake after the results (201). |
| `POST /api/courses/:lang/lessons/:id/attempt/pages/:index { attemptId, answers }` | Submit the page at the cursor: its feedback, then the attempt. |

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Attempt** | One run of one lesson by one learner: a `LessonAttempt` row. |
| **Plan** | The list of pages and units of a lesson, built from the lesson row by `buildPlan()` (Bastian's). **Never stored**: rebuilt on each request. |
| **Unit** | One question inside a page. |
| **Cursor** | `page`: the index of the page the learner must answer now. |
| **Ref** | The name the browser uses for a unit or an option, instead of the real internal path. |
| **HMAC** | A hash computed with a secret key. Without the key, you cannot compute or guess it. |
| **Practice / exam pages** | Practice pages give feedback right away. Exam pages have a time limit and show nothing until the results. |
| **Grace** | 2 seconds (`GRACE_MS`) of tolerance after an exam deadline, for network delay. |
| **`FOR SHARE`** | A SQL lock that lets other readers in but blocks writers until the transaction ends. |
| **Stale** | "Out of date": a request for a page that is not the cursor, an old attempt, a replay. Answered `409 attempt.stale`. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [apps/api/src/lessons/attempts.controller.ts](../../../../apps/api/src/lessons/attempts.controller.ts) | The 3 routes, with Swagger. | me (#190) |
| [apps/api/src/lessons/attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts) | `read`, `start`, `submit`; `findSource`, `stateOf`, `dataOf`, `viewOf`. | me (#190, 10 lines in #180). **Luca** added `findAttempt()` in #201 (the lesson discussion). |
| [apps/api/src/lessons/attempt-ref.ts](../../../../apps/api/src/lessons/attempt-ref.ts) | `newSecret()` and `refOf()`: the HMAC refs. | me (#190) |
| [apps/api/src/lessons/attempt-ref.spec.ts](../../../../apps/api/src/lessons/attempt-ref.spec.ts) | 3 unit tests of the refs. | me (#190) |
| [apps/api/prisma/migrations/20261103225542_add_lesson_attempt/migration.sql](../../../../apps/api/prisma/migrations/20261103225542_add_lesson_attempt/migration.sql) | The `LessonAttempt` table. | me (#190) |
| [apps/api/prisma/seed.ts](../../../../apps/api/prisma/seed.ts) | One change: when a lesson's content is edited, its **unfinished** attempts are deleted in the same transaction. The seed itself is Endrit's. | me for that change (#190) |
| [apps/api/src/lessons/lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | `applyFinish()`: records the result of the last page. | me (#190) |
| [apps/api/src/metrics/metrics.ts](../../../../apps/api/src/metrics/metrics.ts) | The counter `ft_lesson_attempts_total` (started, completed). The rest of the file is the team's. | me for that counter (#190) |
| [apps/api/test/attempts.e2e-spec.ts](../../../../apps/api/test/attempts.e2e-spec.ts), [attempts.fixtures.ts](../../../../apps/api/test/attempts.fixtures.ts) | e2e tests. | me (#190) |
| [apps/api/test/finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | Rewritten to finish through attempts instead of the old `PUT`. | Luca (#141), adapted by me (#190) |

**What is not mine, and what I rely on:**

- **The attempt core is Bastian's** (#175, `packages/shared/src/lessons/player/`): `buildPlan`,
  `start`, `submit`, `view`, `results`, `lessonResults`, `storedScore`, and the strict schemas
  (`AttemptViewSchema`, `PageResultSchema`...). They are pure functions: they take a state and
  return a new one. **My part is the server around them**: the routes, the database row, the
  secret, the locks, the transaction, and the finish. See [grading.md](grading.md).
- `lockCourse()` is Luca's (#141). `checkCourse()` / `findLesson()` are Endrit's (#128).
- The socket event `COURSE_UPDATED` uses Victor's gateway (#181).

### File diagram

```mermaid
flowchart LR
  C["attempts.controller.ts<br/>3 routes"] --> S["attempts.service.ts<br/>read, start, submit"]
  S --> REF["attempt-ref.ts<br/>newSecret, refOf (HMAC)"]
  S --> CORE["@ft/shared lessons.player<br/>buildPlan, start, submit, view, results<br/>(Bastian, #175)"]
  S --> G["goal.ts lockCourse<br/>(Luca, #141)"]
  S --> F["lessons.service.ts<br/>applyFinish"]
  F --> AW["gamification.ts award"]
  S --> DB[("LessonAttempt<br/>Lesson, UserLevel")]
  S --> M["metrics.ts<br/>ft_lesson_attempts_total"]
```

## 3. The code, piece by piece

### 3.1 The table: what an attempt stores

```sql
CREATE TABLE "LessonAttempt" (
    "id" UUID NOT NULL,
    "userLevelId" UUID NOT NULL,      -- the course
    "lessonId" TEXT NOT NULL,
    "motherTongue" "Locale" NOT NULL, -- fixed at the start
    "secret" BYTEA NOT NULL,          -- 32 random bytes, never sent
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "page" INTEGER NOT NULL DEFAULT 0,-- the cursor
    "deadline" TIMESTAMP(3),          -- of the exam page at the cursor
    "answers" JSONB NOT NULL DEFAULT '{}',
    "completedAt" TIMESTAMP(3),
    "results" JSONB,                  -- written once, when the attempt closes
    -- ...
);
CREATE UNIQUE INDEX ... ON "LessonAttempt"("userLevelId", "lessonId");
```

- **One attempt per course and lesson** (the unique index). A retake deletes the old one and
  creates a new one.
- **The plan is not stored.** Only the state: cursor, deadline, locked answers, end time.
- **`ON DELETE CASCADE`** on both foreign keys: deleting the course or the lesson deletes its
  attempts.

### 3.2 The refs: hiding the internal paths

```ts
export const newSecret = () => randomBytes(32);

export const refOf =
  (secret: Uint8Array): RefOf =>
  (path) =>
    createHmac('sha256', secret).update(path).digest('base64url').slice(0, 16);
```

Inside a lesson, a unit has an internal path that says where it is, which can give away the
answer. The browser never sees that path. It sees a **ref**: the HMAC-SHA256 of the path with the
attempt's secret, cut to 16 characters.

- **Same secret + same path → same ref.** So nothing needs to be stored: every request rebuilds
  the refs.
- **Another attempt → another secret → other refs.** A ref copied from another attempt or another
  learner is unknown: `400 attempt.invalidAnswer`.
- `refOf(secret)` returns a **function** (`(path) => ref`): the core calls it for each path.

### 3.3 `findSource()`: the lesson, and the seed

```ts
async function findSource(db, lang, id, { share = false } = {}) {
  const lesson = await findLesson(db, lang, id, { readyOnly: true });   // 404 if unknown or not ready
  if (share) {
    await db.$queryRaw`SELECT 1 FROM "Lesson" WHERE id = ${lesson.id} FOR SHARE`;
  }
  const { brief, content } = await db.lesson.findUniqueOrThrow({ /* ... */ });
  // ...
}
```

The **seed** can rewrite a lesson's content while someone is playing it. If that happens in the
middle of an attempt, the cursor and refs would point into another lesson. Two pieces protect it:

1. In the seed, an edited lesson and the **deletion of its unfinished attempts** are written in
   one transaction (my change in `seed.ts`).
2. `start` and `submit` hold the lesson row `FOR SHARE`. The seed must wait for them before it can
   write, and an attempt that comes after the seed reads the new content and finds no old row.

### 3.4 `start()`: start, resume or retake

```ts
const started = await this.prisma.$transaction(async (tx) => {
  const course = checkCourse(await lockCourse(tx, userId, lang), { placed: true });
  const { lesson, source } = await findSource(tx, lang, id, { share: true });
  const old = await tx.lessonAttempt.findUnique({ where: { userLevelId_lessonId: key } });

  if (old && old.completedAt === null) {                    // in progress → resume
    return { created: false, attempt: this.parse(plan, old, now) };
  }
  if (old) await tx.lessonAttempt.delete({ where: { id: old.id } });  // finished → retake

  const motherTongue = shared.player.motherTongue(locale, lang);
  const row = await tx.lessonAttempt.create({
    data: { ...key, motherTongue, secret: newSecret(), startedAt: now,
            ...dataOf(shared.player.start(plan, now.getTime())) },
  });
  return { created: true, attempt: this.parse(plan, row, now) };
});
if (started.created) lessonAttempts.inc({ lang, event: 'started' });
```

| Situation | Result | HTTP |
| --- | --- | --- |
| no attempt | a new one | 201 |
| one in progress | the same one, unchanged: no restart before the results | 200 |
| a finished one | deleted, and a new one with a **new secret** | 201 |

- **The course lock** makes two parallel starts give one attempt (tested).
- **The mother tongue is fixed at the start**: the language of the instructions does not change in
  the middle of a lesson.
- **The metric is counted after the commit**: a start that rolled back started nothing.
- The controller turns `created: false` into **200** (`response.status(HttpStatus.OK)`), because a
  POST answers 201 by default.

### 3.5 `submit()`: one page

```ts
const { closed, page } = await this.prisma.$transaction(async (tx) => {
  const course = checkCourse(await lockCourse(tx, user.id, lang), { placed: true });
  const { lesson, source } = await findSource(tx, lang, id, { share: true });
  const row = await tx.lessonAttempt.findUnique({ /* this course, this lesson */ });
  if (!row || row.id !== body.attemptId) throw new ConflictException('attempt.stale');

  const plan = shared.player.buildPlan(source, row.motherTongue);
  const result = shared.player.submit(plan, stateOf(row), index, body.answers, now.getTime(), refOf(row.secret));
  if (!result.ok) {
    throw result.error === 'stale'
      ? new ConflictException('attempt.stale')
      : new BadRequestException('attempt.invalidAnswer');
  }

  let results = null;
  if (result.closed) {                                   // the last page
    const sheet = shared.player.results(plan, result.state);
    const { total } = shared.player.lessonResults(plan, result.state.answers);
    const score = shared.player.storedScore(total);
    const finish = await applyFinish(tx, course, lesson, score, user.timeZone, now);
    results = { ...sheet, finish };
  }
  const updated = await tx.lessonAttempt.update({ /* new state, and results once */ });
  // ...
});
if (closed) {
  lessonAttempts.inc({ lang, event: 'completed' });
  this.sockets.toUser(user.id, SERVER_EVENTS.COURSE_UPDATED, { lang });
}
```

Step by step:

1. **Lock the course**, then hold the lesson `FOR SHARE`.
2. **The right attempt?** No row, or another `attemptId` (an old tab after a retake) → `409`.
3. **Rebuild the plan** and call Bastian's `submit()` with the stored state. It refuses a page
   that is not the cursor, or a finished attempt (`stale`), and an unknown ref or a wrong kind of
   answer (`invalid`). Otherwise it scores and locks every unit of the page, and moves the cursor.
4. **The last page** (`result.closed`): the server computes the lesson score **from the locked
   answers**, and calls `applyFinish()` in the **same transaction**. The result row, the goal, the
   streak and the XP are saved together with the closed attempt.
5. **Save the new state**, and the results once.
6. **After the commit**: the metric, and `COURSE_UPDATED` to the learner's other tabs.

**Two last pages at the same time** (two tabs): both wait on the course lock. The first closes the
attempt. The second then reads `completedAt` set, and `submit()` answers `stale`. One finish only
(tested: "gives one finish for two parallel last submits").

### 3.6 `viewOf()` and the strict schemas: nothing leaks

```ts
private parse(plan, row, now) {
  return shared.player.AttemptViewSchema.parse(viewOf(plan, row, now));
}
```

Every answer goes through a **strict** schema (`z.strictObject`): a key that is not in the schema
makes the parse **fail**, instead of being sent. So a correct answer cannot leave by mistake before
the results. An e2e test checks "leaks no key before the results".

`viewOf()` also fills `EARNED_NOTHING` (`xpGained: 0`...) into the results of attempts closed
**before** #180, which have no XP fields. Only on the way out: the stored row is not changed.

### 3.7 `read()`: read only

`GET attempt` never starts a timer and never locks a late page. After an exam deadline, it shows
`remainingMs: 0`, but writes nothing (tested: "a GET after the deadline changes no row"). The late
page is locked blank only when it is submitted.

## 4. Diagrams

### 4.1 Sequence: a whole lesson

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant API as attempts.service
  participant CORE as shared player (Bastian)
  participant DB as PostgreSQL
  B->>API: POST attempt { locale }
  API->>DB: lock course, lesson FOR SHARE, create LessonAttempt (secret)
  API->>CORE: buildPlan, start, view
  API-->>B: 201 page 0 (refs only)
  loop each page
    B->>API: POST attempt/pages/:index { attemptId, answers }
    API->>DB: lock course, read the attempt
    API->>CORE: submit(plan, state, index, answers, now, refOf)
    CORE-->>API: new state, feedback (or stale / invalid)
    API->>DB: save state
    API-->>B: feedback + next page
  end
  Note over API,DB: last page: results, storedScore, applyFinish (award) in the same transaction
  API-->>B: results with finish (xpGained...)
```

### 4.2 Decision: what does `POST attempt` do?

```mermaid
flowchart TD
  A["POST attempt"] --> B{"attempt for this course and lesson?"}
  B -->|"no"| N["create, new secret → 201"]
  B -->|"yes"| C{"completedAt set?"}
  C -->|"no: in progress"| R["return it unchanged → 200"]
  C -->|"yes: finished"| D["delete it"] --> N
```

### 4.3 Decision: what does `POST pages/:index` answer?

```mermaid
flowchart TD
  A["POST pages/:index"] --> B{"course placed? lesson ready?"}
  B -->|"no"| E1["404 / 409"]
  B -->|"yes"| C{"row exists and id = attemptId?"}
  C -->|"no"| S["409 attempt.stale"]
  C -->|"yes"| D["core submit()"]
  D -->|"stale: finished, or index ≠ cursor"| S
  D -->|"invalid: unknown ref, wrong kind"| I["400 attempt.invalidAnswer"]
  D -->|"ok"| F{"last page?"}
  F -->|"no"| G["save state → 200 feedback + next page"]
  F -->|"yes"| H["score, applyFinish, save results → 200 results"]
```

## 5. A concrete example

Alice starts a grammar lesson with 3 practice pages and 2 exam pages, in English.

1. `POST attempt { locale: 'en' }`: no attempt yet. The server creates a row with a new secret,
   `page: 0`, `answers: {}`. Answer **201**, page 0, with refs like `"kX3...Q"` (16 characters).
2. She reloads the tab: the app sends `POST attempt` again. The attempt is in progress → **200**,
   the same one, still on page 0. Nothing restarts.
3. `POST pages/0 { attemptId, answers }`: page 0 scored and locked, cursor → 1. Feedback for page 0.
4. She sends `POST pages/0` again (a double click): the cursor is 1, so **409 attempt.stale**.
5. Pages 1 and 2, then page 3: the first exam page. `deadline` is set to now + its time limit.
6. She answers page 3 one second after the deadline: inside the 2 s grace, so it is graded.
7. Page 4, the last one: `closed`. The core computes the results. The total is turned into a whole
   number by `storedScore`: 80. `applyFinish(..., 80, ...)` writes the result, meets the goal if
   reached, and `award()` gives the XP. All in the same transaction.
8. Answer: the results, with `finish: { xpGained: 120, ... }`. After the commit, her other tab gets
   `COURSE_UPDATED`.
9. Later, she clicks "Retake": `POST attempt`. The old attempt is finished → deleted, new attempt
   with a **new secret**: the old refs mean nothing any more.

## 6. The tests

| File | Number | What it checks |
| --- | ---: | --- |
| [attempt-ref.spec.ts](../../../../apps/api/src/lessons/attempt-ref.spec.ts) | 3 | A ref has the form `RefSchema` accepts; same secret and path → same ref; another path or secret → another ref. |
| [attempts.e2e-spec.ts](../../../../apps/api/test/attempts.e2e-spec.ts) | e2e | 409 before placement; 201 then 200 for the same attempt; **two parallel starts give one attempt**; 404 for an unknown, unready or other-language lesson; 409 for another index; 400 for an unknown ref or one from another attempt, and nothing locked; feedback of that page only; 409 for the same page again; exam page with its countdown and **no key leaked before the results**; graded inside the 2 s grace; later → locked blank, "Out of time", and a GET after the deadline changes no row; the result written once with **the server's score**; **one finish for two parallel last submits**; retake: a higher score raises the best, a lower one keeps it; a reseed deletes the unfinished attempts of an edited lesson. |
| [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | e2e | Luca's tests of the result, goal and streak, now going through attempts. |

```sh
pnpm --filter @ft/api exec vitest run src/lessons/attempt-ref.spec.ts
make ci     # includes the Supertest e2e suite (needs make stores-up)
```

## 7. Concepts I must be able to explain

- **Never trust the client**: why the score is computed on the server, and what the old `PUT` route
  allowed.
- **A state machine on the server**: a cursor, one page at a time, no replay, no skip.
- **HMAC**: a hash with a secret key; why refs need no storage and cannot be reused.
- **Transactions and locks**: the course lock against parallel starts and last pages, `FOR SHARE`
  against the seed.
- **Strict schemas** as a guard against leaking answers.
- **Pure core vs server**: Bastian's core decides, my service loads, locks and saves.
- **Status codes**: 201 vs 200, 400 vs 404 vs 409.

## 8. Possible questions at the defence

**Q: Why not let the browser send the score at the end?**

A: Anyone could send 100 with `curl`. Before #190 that route existed, hidden behind a flag. Now the
browser sends only answers, page by page, and the server scores them.

**Q: Can I answer a page twice, or skip to the last page?**

A: No. The server keeps a cursor. A page that is not the cursor, a replay, or a finished attempt
answers `409 attempt.stale`.

**Q: What is a ref, and why HMAC?**

A: The browser does not see the internal path of a unit, only an HMAC-SHA256 of it with the
attempt's 32-byte secret, cut to 16 characters. Same secret and path give the same ref, so nothing
is stored. Without the secret, you cannot build or guess one. A new attempt has a new secret, so old
refs stop working.

**Q: Two tabs send the last page at the same moment. Two results?**

A: No. Both lock the course row. The first closes the attempt and records the finish. The second
then sees the attempt finished and gets `409`. The e2e test "gives one finish for two parallel last
submits" checks it.

**Q: Why is `applyFinish` in the same transaction as the last page?**

A: So the closed attempt, the result, the goal, the streak and the XP are all saved or none. A crash
in between cannot leave a closed attempt without its result.

**Q: What happens if the seed changes a lesson while I play it?**

A: The seed deletes the unfinished attempts of an edited lesson, in the same transaction as the edit.
`start` and `submit` hold the lesson row `FOR SHARE`, so the seed waits for them. After it, the old
attempt is gone: the next request gets `409`, and a new start uses the new content.

**Q: How do you make sure the answers are not sent before the results?**

A: Every answer is parsed with a strict shared schema. A key that is not in the schema makes the
parse fail. An e2e test checks the exam pages leak no key.

**Q: Why is the plan not stored?**

A: It can be rebuilt from the lesson row each time, by a pure function. Storing it would duplicate
the lesson, and could disagree with it.

**Q: Is the scoring yours?**

A: No. The core (`buildPlan`, `submit`, the scoring, the views) is Bastian's (#175), in
`@ft/shared`. I wrote the server around it: routes, table, secret and refs, locks, transaction,
finish, metrics, and the e2e tests.

**Q: Why does a retake get a new secret?**

A: So the refs of the old attempt are worthless. A saved request from the old attempt cannot be
replayed into the new one.
