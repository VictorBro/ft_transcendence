# The placement exam API: `apps/api/src/placement/`

> PR: **#71** (closes issue #48), merged on 2026-09-27.
> Two PRs by VictorBro were merged **into** #71 before it reached `main`: #100 (shuffle the options
> once) and #101 (rewrite of the tests). That is why their code shows up under my name in Git.
> Later changes by others: #69 (Endrit), #104 (a VictorBro commit inside Anaïs's PR), #126 (Endrit),
> #130 (VictorBro). Section 2 says who wrote what.
> The placement **page** in the browser is not mine (VictorBro, #104). It calls my API.

---

## 1. What it is for

A new learner picks a language, for example German. We do not know their level yet. Should they
start at A1 (beginner) or at C1 (advanced)? The **placement exam** answers that question.

It is a short quiz with multiple-choice questions. It is **adaptive**: the next question depends on
the answers so far. If you do well at B1, the exam jumps up to C1. If you fail at B1, it jumps down
to A2. At the end, it writes the level to your course, and shows a report of every answer.

The API I built does four things:

| Route | What it does |
|---|---|
| `POST /api/placement` | Start an exam in one language. Answers with the first question. |
| `GET /api/placement` | Show the current question again (after a reload), or the result if the exam ended. |
| `POST /api/placement/answers` | Send an answer. Answers with the next question, or the result. |
| `DELETE /api/placement` | Quit the exam. |

The hard parts are not the routes. They are:

- **Where to keep the exam while it runs.** I keep it in **Redis**, not in PostgreSQL.
- **Two requests at the same time** (a double click, two tabs). I use a **lock** in Redis.
- **The clock.** Each question has a time limit. A late answer counts as no answer.
- **Choosing the next level.** It is a **binary search** over the six levels.
- **Never leaking the answer** to the browser before the exam ends.

### The image: a driving test examiner

Think of an examiner with a notebook.

- The **notebook** is the Redis record. It holds where you are: your current level, how many
  mistakes you made at this level, which question you are on, and when it was shown to you.
- The examiner **locks the door** while writing in the notebook. A second person who knocks at the
  same time must wait. Otherwise two people would write on the same line.
- The notebook is **thrown away after one hour**. Nobody needs it after the exam.
- Only the **final grade** goes into the official register (PostgreSQL, the course level).

### Technical words

| Word | Simple explanation |
|---|---|
| **NestJS module** | A box that groups a controller and its services. `PlacementModule` is one. |
| **Controller** | The class that receives HTTP requests. It reads the request and calls a service. It has no logic. |
| **Service** | A class with the logic. Nest creates it once and gives it to whoever needs it. |
| **Dependency injection (DI)** | You write `constructor(private readonly x: XService)` and Nest passes `x` for you. You never write `new XService()`. |
| **DTO** | "Data Transfer Object": the shape of a request body. Here it is built from a Zod schema. |
| **Zod** | A library that checks that a value has the expected shape, and throws if not. |
| **Redis** | A very fast database that keeps everything in memory. Good for short-lived data. |
| **Redis hash** | One Redis key that holds several fields, like a small object: `{ lang: "de", level: "2", ... }`. |
| **Redis list** | One Redis key that holds an ordered list of strings. |
| **TTL** (time to live) | A countdown on a key. When it reaches zero, Redis deletes the key. |
| **Lock (mutex)** | A token that only one request can hold at a time. The others wait or give up. |
| **`SET NX EX`** | Redis command: "set this key only if it does Not eXist, and let it EXpire after N seconds". This is how we take the lock. |
| **Lua script** | A small program that Redis runs in one step. Nobody can run a command in the middle. |
| **`MULTI` / `exec`** | A Redis transaction: queue several commands, then run them all together. |
| **Binary search** | Find something in a sorted list by always looking in the middle and cutting the rest in half. |
| **Prisma** | The ORM: it lets the API read and write PostgreSQL with typed TypeScript calls instead of SQL. |
| **Upsert** | "Update or insert": update the row if it exists, create it if not. |

---

## 2. The files

All paths are relative to this folder. "Mine" means written in my commits in #71.

| File | Role | Author |
|---|---|---|
| [placement.controller.ts](../../../../apps/api/src/placement/placement.controller.ts) | The four routes. Each one calls `PlacementService`. Swagger annotations for `/api/docs`. | mine |
| [placement.dto.ts](../../../../apps/api/src/placement/placement.dto.ts) | `StartPlacementDto`, `SubmitAnswerDto`, ... built from the shared Zod schemas with `createZodDto`. | mine |
| [placement.module.ts](../../../../apps/api/src/placement/placement.module.ts) | Declares the controller and the four services. Imports `CoursesModule` and `QuestionGenerationModule`. | mine; the `QuestionGenerationModule` import is Endrit's (#69) |
| [placement.schema.ts](../../../../apps/api/src/placement/placement.schema.ts) | `ExamSessionSchema`: the shape of the run kept in Redis. | mine; `currentOptions` added by VictorBro (#100) |
| [placement.service.ts](../../../../apps/api/src/placement/placement.service.ts) | `PlacementService`: the four use cases (start, get, answer, quit). Takes the lock, calls the three helpers. | mine; the retake rules and `applied` are VictorBro's (#104), the metric counters VictorBro's (#130) |
| [placement-session.service.ts](../../../../apps/api/src/placement/placement-session.service.ts) | `PlacementSessionService`: everything about Redis. Save, load, delete the run; take and release the lock. | mine; `hasLiveSession` is VictorBro's (#104), `liveSessionLang` VictorBro's (#130) |
| [placement-progress.service.ts](../../../../apps/api/src/placement/placement-progress.service.ts) | `PlacementProgressService`: score an answer, move the level (binary search), check the clock, build the result. | mine; `applied` and the report's `level`/`readText` are VictorBro's (#104) |
| [placement-question.service.ts](../../../../apps/api/src/placement/placement-question.service.ts) | `PlacementQuestionService`: draw the next question, mark it seen, compute "questions left", shape what the browser gets. | mine; `shuffleOptions` is VictorBro's (#100); the restock call is Endrit's (#69), reworked by VictorBro (#104); "written before generated" and "oldest seen" are VictorBro's (#104) |
| [placement.service.spec.ts](../../../../apps/api/src/placement/placement.service.spec.ts), [placement-session.service.spec.ts](../../../../apps/api/src/placement/placement-session.service.spec.ts), [placement-progress.service.spec.ts](../../../../apps/api/src/placement/placement-progress.service.spec.ts), [placement-question.service.spec.ts](../../../../apps/api/src/placement/placement-question.service.spec.ts) | Unit tests. | I wrote the first versions; **VictorBro rewrote most of them** in #101 (merged into #71), then #104 and #130 added more |
| [placement.e2e-spec.ts](../../../../apps/api/test/placement.e2e-spec.ts) | Tests the real routes with a real database and Redis. | mine first ("e2e tests for all http errors"); rewritten by VictorBro in #101 |
| [placement.fixtures.ts](../../../../apps/api/test/placement.fixtures.ts) | German test questions for the e2e test. | **not mine**: VictorBro (#101) |
| [packages/shared/src/schemas/placement.ts](../../../../packages/shared/src/schemas/placement.ts) | The contract shared with the browser: `StartPlacementSchema`, `PlacementQuestionSchema`, `SubmitAnswerSchema`, `PlacementResultSchema`, `PLACEMENT_ROUNDS`. | file created by Luca (#59). Mine: `StartPlacementSchema`, `strictObject`, `maxQuestionsRemaining`, the `readText` rule. `applied` and `lang` are VictorBro's (#104) |
| [packages/shared/src/schemas/errors.ts](../../../../packages/shared/src/schemas/errors.ts) | The list of error codes. | team file. Mine: `placement.invalidChoice`, `placement.invalidSession`, `placement.onboardingIncomplete`, `placement.questionMismatch` |
| [apps/api/src/app.module.ts](../../../../apps/api/src/app.module.ts) | Registers `PlacementModule`. | team file; one import line is mine |
| [apps/api/src/courses/courses.module.ts](../../../../apps/api/src/courses/courses.module.ts) | I added `exports: [CoursesService]` so placement can call `setLevel`. | Anaïs/VictorBro's file; one line is mine |
| [Makefile](../../../../Makefile) | `make redis-ui`: opens RedisInsight on the dev Redis, to watch a run live. | team file; the `redis-ui` target is mine (#71) |

What I rely on, written by others:

- `CoursesService` (`listCoursesUser`, `setLevel`): the course of each language. `setLevel` also
  sends a WebSocket event (`COURSE_UPDATED`) so other tabs refresh.
- `QuestionStockService` (Endrit, #69, reworked by VictorBro): asks the LLM for new questions in the
  background when a level runs low.
- `AuthGuard` (VictorBro): registered for every route, it answers 401 when nobody is signed in, and
  puts the user on the request. `@CurrentUser()` reads it.
- `CodeValidationPipe` and `ErrorCodeFilter` (Endrit, #126): a Zod failure becomes a 400 with error
  codes; any `throw new ConflictException('placement.inProgress')` reaches the browser as
  `{ statusCode: 409, message: 'placement.inProgress' }`.

### File and dependency diagram

```mermaid
flowchart LR
  WEB["Browser: placement page (VictorBro)"] -->|"HTTP /api/placement"| CTRL["placement.controller.ts"]
  CTRL --> SVC["placement.service.ts (PlacementService)"]
  SVC --> SESS["placement-session.service.ts"]
  SVC --> PROG["placement-progress.service.ts"]
  SVC --> QUES["placement-question.service.ts"]
  SVC --> COURSES["CoursesService.setLevel (team)"]
  SESS --> REDIS[("Redis: user:id:eval, eval_questions, eval_lock")]
  PROG --> PG[("PostgreSQL: QuestionBank")]
  QUES --> PG
  QUES -->|"UserSeenQuestion upsert"| PG
  QUES -.->|"restock, not awaited"| STOCK["QuestionStockService (Endrit)"]
  SESS --> SCHEMA["placement.schema.ts (ExamSessionSchema)"]
  CTRL --> DTO["placement.dto.ts"]
  DTO --> SHARED["@ft/shared placement.ts"]
  QUES --> SHARED
  PROG --> SHARED
```

---

## 3. The code, piece by piece

### 3.1 Why four services and not one

At first, all the logic was in one big service. I split it so that each class has one job:

| Service | Its one job |
|---|---|
| `PlacementService` | The use cases. It decides the order of the steps, and holds the lock around them. |
| `PlacementSessionService` | Talk to Redis. Nothing else knows the Redis keys. |
| `PlacementProgressService` | The rules: is the answer right, which level is next, is the time up, what is the result. |
| `PlacementQuestionService` | Pick the next question in PostgreSQL, and shape what the browser sees. |

This also makes the tests easier: you can test the level rules without Redis.

### 3.2 The controller: thin on purpose

```ts
@Controller('placement')
export class PlacementController {
  constructor(private readonly placement: PlacementService) {}

  @Post()
  startPlacement(
    @CurrentUser() user: SessionUser,
    @Body() body: StartPlacementDto,
  ): Promise<PlacementQuestion> {
    return this.placement.startPlacement(user.id, body);
  }
  // ... @Get(), @Post('answers'), @Delete()
}
```

- `@Controller('placement')` + the global prefix `api` = the URL `/api/placement`.
- `@CurrentUser()` gives the signed-in user. There is no user id in the URL or in the body, so a
  learner can only ever touch **their own** exam.
- `@Body() body: StartPlacementDto`: the global Zod pipe checks the body **before** this method
  runs. `{ lang: "klingon" }` never reaches the service: it gets a 400.
- `@Delete()` has `@HttpCode(HttpStatus.NO_CONTENT)`: it answers 204 with no body.

### 3.3 The run in Redis: `ExamSessionSchema`

```ts
export const ExamSessionSchema = z.object({
  evalId: z.uuid(),
  lang: LanguageSchema,
  lo: z.number().int().min(0).max(6),
  hi: z.number().int().min(0).max(6),
  level: z.number().int().min(0).max(6).nullable(),
  mistakesPerLevel: z.number().int().min(0).max(PLACEMENT_ROUNDS.maxMistakes + 1),
  askedPerCategory: z.record(QuestionCategorySchema, /* ... */),
  totalAnswered: z.number().int().nonnegative(),
  answers: z.array(SubmitAnswerSchema),
  ended: z.boolean(),
  currentQuestionId: z.string().nullable(),
  currentOptions: z.array(z.string().min(1)).length(OPTIONS_PER_ITEM).nullable(),
  servedAt: z.iso.datetime(),
});
```

In plain words:

- `level` is an index in `LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']`. So `2` means B1.
- `lo` and `hi` are the two ends of the binary search: the answer is somewhere between them.
- `mistakesPerLevel` and `askedPerCategory` count what happened **at the current level** only.
  They go back to zero when the level changes.
- `answers` is the list of `{ questionId, choice }`. `choice: null` means "no answer in time".
- `currentQuestionId`, `currentOptions` and `servedAt` describe the question on screen now.

### 3.4 Saving and loading the run

The run is stored under **two** Redis keys:

| Key | Type | Holds |
|---|---|---|
| `user:<userId>:eval` | hash | every field except `answers` |
| `user:<userId>:eval_questions` | list | one JSON string per answer |
| `user:<userId>:eval_lock` | string | the lock token (section 3.5) |

```ts
async saveExamSession(userId: string, session: ExamSession): Promise<void> {
  const transaction = this.redis.client.multi().hSet(key, {
    evalId: session.evalId,
    lang: session.lang,
    level: session.level ?? '',
    // ... every field as a string
    ended: session.ended.toString(),
  });

  transaction.expire(key, PLACEMENT_REDIS_KEY_TTL).del(questionsListKey);
  for (const answer of session.answers) {
    transaction.rPush(questionsListKey, JSON.stringify(answer));
  }
  // ...
  await transaction.exec();
}
```

- A Redis hash only stores **strings**. So numbers become `"2"`, booleans `"true"`, objects JSON.
- `multi()` ... `exec()`: all commands run together. Nobody can read a half-saved run.
- `PLACEMENT_REDIS_KEY_TTL = 3600`: each save restarts a **one hour** countdown. An exam left open
  disappears by itself.
- The answer list is deleted and written again in full at each save. It is short (under 20
  answers), so this is simple and safe.

Loading does the opposite, and **checks** the result with Zod:

```ts
async loadExamSession(userId: string): Promise<ExamSession | null> {
  // ... hGetAll + lRange in one multi()
  if (!data || Object.keys(data).length === 0) {
    return null;
  }
  let session: ExamSession;
  try {
    const answers = rawAnswers.map((raw) => SubmitAnswerSchema.parse(JSON.parse(raw)));
    if (new Set(answers.map((answer) => answer.questionId)).size !== answers.length) {
      throw new Error('Duplicate question ID');
    }
    session = ExamSessionSchema.parse({ /* strings turned back into numbers, booleans... */ });
  } catch {
    await this.deleteSession(userId);
    throw new ConflictException('placement.invalidSession');
  }
  return session;
}
```

Why check data that we wrote ourselves? Because what is in Redis may come from an **older version**
of the code, or be broken. A broken run is deleted, and the browser gets a clear 409
`placement.invalidSession`. The learner can then start again. Without the check, the code would
crash later with a confusing error.

### 3.5 The lock: one request at a time

The problem: a learner double-clicks "Next". Two `POST /answers` arrive at the same moment. Both
load the same run, both add an answer, both save. The second save overwrites the first one, or the
learner skips a question. This is a **race condition**.

The fix: before changing the run, a request must take a lock in Redis.

```ts
async acquireLock(userId: string, ttlSeconds = PLACEMENT_LOCK_TTL_SECONDS): Promise<string | null> {
  const token = randomUUID();
  const result = await this.redis.client.set(this.evalLockKey(userId), token, {
    NX: true,
    EX: ttlSeconds,
  });
  if (result === null) return null;
  return token;
}
```

- `NX: true`: Redis sets the key **only if it does not exist yet**. If two requests try at the same
  time, Redis lets exactly one win. The other gets `null`.
- `EX: 5` (`PLACEMENT_LOCK_TTL_SECONDS`): if the API crashes while holding the lock, the lock
  disappears by itself after 5 seconds. The learner is not blocked forever.
- `token`: a random id, so we know **who** holds the lock.

Releasing it uses a small Lua script:

```ts
async releaseLock(userId: string, token: string): Promise<void> {
  const script = `if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) else return 0 end`;
  await this.redis.client.eval(script, { keys: [this.evalLockKey(userId)], arguments: [token] });
}
```

"Delete the lock **only if it still holds my token**." Why? Imagine request A is very slow. Its lock
expires after 5 s, and request B takes a new lock. When A finally finishes, a plain `DEL` would
remove **B's** lock. The token check prevents that. Lua makes "read, compare, delete" one single
step, so nothing can happen in between.

Two ways to wait:

- `startPlacement` calls `acquireLock` once. If it is taken, it answers 409 `placement.inProgress`
  at once: a second tab should not start a second exam.
- `submitAnswer` and `quitPlacement` call `acquireLockWithRetry`: up to 10 retries, 50 ms apart
  (about half a second). A double click just waits its turn.

Every use case releases the lock in a `finally` block, so it is freed even when an error is thrown.

### 3.6 Starting an exam

```ts
async startPlacement(userId: string, dto: StartPlacementDto): Promise<PlacementQuestion> {
  const lockToken = await this.sessionService.acquireLock(userId);
  if (!lockToken) {
    throw new ConflictException('placement.inProgress');
  }
  try {
    // Live in any language: a second tab must not wipe a run someone is answering.
    if (await this.sessionService.hasLiveSession(userId)) {
      throw new ConflictException('placement.inProgress');
    }
    const { courses } = await this.coursesService.listCoursesUser(userId);
    if (!courses.some((course) => course.lang === dto.lang)) {
      throw new ConflictException('placement.onboardingIncomplete');
    }
    const examSession: ExamSession = {
      evalId: randomUUID(),
      lang: dto.lang,
      lo: 0,
      hi: 5,
      level: LEVELS.indexOf(START_LEVEL), // START_LEVEL = 'B1', so 2
      mistakesPerLevel: 0,
      askedPerCategory: { grammar: 0, vocabulary: 0, reading: 0 },
      // ...
    };
    const newQuestion = await this.questionService.getNewPlacementQuestion(userId, examSession);
    await this.sessionService.saveExamSession(userId, examSession);
    // ...
    return newQuestion;
  } finally {
    await this.sessionService.releaseLock(userId, lockToken);
  }
}
```

- An exam starts at **B1**, in the middle of the six levels. That way the search needs as few
  levels as possible in both directions.
- The learner must already have a course in that language (they chose it at onboarding).
- `hasLiveSession` (VictorBro, #104) only refuses a run that is **still being answered**. A finished
  run, which only holds its report, can be replaced by a retake.
- The new run is saved only **after** the first question was drawn. If no question can be drawn,
  the old finished run (and its report) stays (VictorBro, #104).

### 3.7 Answering a question

```ts
async submitAnswer(userId: string, dto: SubmitAnswerDto): Promise<PlacementQuestion | PlacementResult> {
  const lockToken = await this.sessionService.acquireLockWithRetry(userId);
  if (!lockToken) {
    throw new ConflictException('placement.inProgress');
  }
  try {
    const [session, question, result] =
      await this.checkEndedOrTimedOutAndSaveNullAnswerIfTimedOut(userId);
    if (result !== undefined) return result;
    // ...
    if (dto.questionId !== session.currentQuestionId) {
      throw new ConflictException('placement.questionMismatch');
    }
    if (dto.choice !== null && !question.options.includes(dto.choice)) {
      throw new BadRequestException('placement.invalidChoice');
    }
    return await this.processAnswer(userId, dto.choice, question, session);
  } catch (error) {
    if (error instanceof NotFoundException && error.message === 'placement.poolExhausted') {
      await this.sessionService.deleteSession(userId);
    }
    throw error;
  } finally {
    await this.sessionService.releaseLock(userId, lockToken);
  }
}
```

The checks, in order:

1. **Ended or too late?** `checkEndedOrTimedOutAndSaveNullAnswerIfTimedOut` loads the run. If it
   already ended, it returns the result. If the time is up, it records `null` for the question
   (a wrong answer) and moves on. In both cases the learner's late answer is ignored.
2. **Right question?** The body carries `questionId`. If it is not the question on screen, it is an
   old click (for example the second click of a double click, which arrives after the first one
   moved to a new question). 409 `placement.questionMismatch`.
3. **Valid choice?** The choice must be one of the four options, or `null`. Otherwise 400.
4. **Process it** (next section).

If the bank has no question left for the level (`placement.poolExhausted`), the run is deleted, so
the learner can start again instead of being stuck.

### 3.8 Processing an answer

```ts
private async processAnswer(userId, choice, question, session) {
  if (session.answers.some((answer) => answer.questionId === question.id)) {
    throw new ConflictException('placement.invalidSession');
  }
  session.answers.push({ questionId: question.id, choice });
  session.totalAnswered += 1;
  this.progressService.adjustSessionFromAnswer(choice, question, session);

  const result = await this.progressService.getResult(session);
  if (result !== undefined) {
    if (result.applied) {
      await this.coursesService.setLevel(userId, session.lang, { level: result.targetLevel });
    }
    await this.sessionService.saveExamSession(userId, session);
    // ... metric
    return result;
  }

  const newQuestion = await this.questionService.getNewPlacementQuestion(userId, session);
  await this.sessionService.saveExamSession(userId, session);
  return newQuestion;
}
```

- The same question cannot be answered twice.
- `adjustSessionFromAnswer` updates the level (section 3.9).
- If the exam ended, the level is written to the course with `setLevel`, **unless** every answer
  timed out (`applied: false`, VictorBro, #104): someone who walked away measured nothing, so their
  course keeps its level.
- The ended run stays in Redis (for one hour), so a reload still shows the report.

### 3.9 Choosing the next level: the binary search

The rules come from `PLACEMENT_ROUNDS = { perCategory: 2, maxMistakes: 1 }` and the three
categories (grammar, vocabulary, reading):

- At each level, up to **6 questions**: 2 per category (`MAX_QUESTIONS_PER_LEVEL = 2 × 3`).
- **The second mistake** at a level means "this level is too hard": go **down**.
- **Six questions with at most one mistake** means "this level is fine": go **up**.

```ts
adjustSessionFromAnswer(answer: string | null, question: QuestionBank, session: ExamSession): void {
  const isCorrect = answer !== null && answer === question.answer;
  if (!isCorrect) {
    session.mistakesPerLevel += 1;
  }

  let levelChange: 'down' | 'stay' | 'up' = 'stay';
  if (session.mistakesPerLevel > PLACEMENT_ROUNDS.maxMistakes) {
    levelChange = 'down';
  } else {
    const askedInCurrentLevel = /* sum of askedPerCategory */;
    if (askedInCurrentLevel + 1 >= MAX_QUESTIONS_PER_LEVEL) {
      levelChange = 'up';
    }
  }
  // ... count the category
  if (levelChange === 'stay') {
    return;
  } else if (levelChange === 'up' && session.level === session.hi - 1) {
    session.level = session.hi;
    session.ended = true;
    return;
  } else if (levelChange === 'down' && session.level === session.lo) {
    session.level = session.lo;
    session.ended = true;
    return;
  }

  session.askedPerCategory = { grammar: 0, vocabulary: 0, reading: 0 };
  session.mistakesPerLevel = 0;

  if (levelChange === 'up') {
    session.lo = Math.min(session.hi, session.level + 1);
    session.level = Math.min(session.hi - 1, session.level + Math.ceil((session.hi - session.level) / 2));
  } else {
    session.hi = session.level;
    session.level = Math.max(session.lo, session.level - Math.ceil((session.level - session.lo) / 2));
  }
}
```

In plain words:

- `lo` is the lowest level still possible. `hi` is the highest.
- **Pass** a level: you are at least one level above it, so `lo` moves up. Jump halfway to `hi`.
- **Fail** a level: you are at most this level, so `hi` moves down to it. Jump halfway to `lo`.
- The exam **ends** when there is nowhere left to jump:
  - you pass the level just below `hi`: your level is `hi`;
  - you fail the lowest possible level `lo`: your level is `lo`.

The level written to the course is **the level you should learn next**. Pass B2 but fail C1, and
you are placed at C1.

`getMaxQuestionsRemaining` tells the browser how many questions there can be **at most** (for the
progress bar). It plays every possible up/down path with `maxProbes`, and keeps the longest one.
From the start (B1, `lo = 0`, `hi = 5`) the worst case visits 3 levels, so 3 × 6 = **18**
questions. The number can only go down as you answer.

### 3.10 The clock

```ts
export const NETWORK_GRACE_S = 2;

hasTimedOut(question: QuestionBank, servedAt: string): boolean {
  const elapsedS = Math.floor((Date.now() - new Date(servedAt).getTime()) / 1000);
  return elapsedS >= question.timeLimitS + NETWORK_GRACE_S;
}
```

- The **server** keeps the clock (`servedAt`), not the browser. A learner cannot cheat by changing
  the clock in the page.
- 2 seconds of grace cover the network delay.
- `GET /api/placement` sends `remainingS`, the seconds left, so a reload continues the countdown
  instead of restarting it.
- `GET` never changes anything (it is "read-only"). A timeout is recorded on the next `POST`.

### 3.11 Drawing the next question

```ts
for (const cat of pool) {
  const questions = await this.prisma.questionBank.findMany({
    where: {
      lang: session.lang,
      level,
      category: cat,
      userSeenQuestions: { none: { userId } },
    },
    orderBy: { sourceId: { sort: 'asc', nulls: 'last' } },
    take: LIMIT_UNSEEN_QUESTIONS_TO_RETRIEVE,
  });
  // ...
}
```

- `pool` is the categories that still have fewer than 2 questions at this level. That keeps the mix
  balanced: 2 grammar, 2 vocabulary, 2 reading.
- `userSeenQuestions: { none: { userId } }`: a Prisma **relation filter**. "Questions that this user
  has never seen", across all their exams.
- A random category is picked, then a random question in it.
- Written questions (with a `sourceId`) come before questions generated by the LLM, and when a user
  has seen everything, the question they saw longest ago is served again. Both rules are
  VictorBro's (#104).

Then `getNewPlacementQuestion` remembers the question:

```ts
examSession.currentQuestionId = question.id;
examSession.currentOptions = this.shuffleOptions(question.options);
examSession.servedAt = new Date().toISOString();
await this.prisma.userSeenQuestion.upsert({
  where: { userId_questionId: { userId, questionId: question.id } },
  create: { userId, questionId: question.id },
  update: { updatedAt: new Date() },
});
```

- `upsert` on the unique pair `(userId, questionId)`: a new row the first time, a new `updatedAt`
  when a seen question is served again.
- The options are shuffled **once** and stored (VictorBro, #100). The bank lists the right answer
  first in almost every question, so the order would give it away. Storing the order means a reload
  shows the same order.

### 3.12 Never leaking the answer

```ts
export const PlacementQuestionSchema = z
  .strictObject({
    lang: LanguageSchema,
    questionId: z.uuid(),
    // ...
    options: z.array(z.string().min(1)).length(OPTIONS_PER_ITEM),
    timeLimitS: z.number().int().positive(),
    remainingS: z.number().int().min(0),
    progress: z.strictObject({
      answered: z.number().int().min(0),
      maxQuestionsRemaining: z.number().int().positive(),
    }),
  })
```

The database row (`QuestionBank`) has a field `answer`. If someone passed the whole row to the
browser by mistake, the answer would leak. `createPlacementQuestion` builds the reply field by field
and parses it with this schema. `strictObject` **refuses unknown fields**: a reply that still has
`answer` throws an error instead of being sent. The answer is only sent in the final report.

---

## 4. Diagrams

### 4.1 Sequence: one answer, `POST /api/placement/answers`

```mermaid
sequenceDiagram
  participant B as Browser
  participant G as AuthGuard + Zod pipe
  participant C as PlacementController
  participant S as PlacementService
  participant R as Redis
  participant P as PostgreSQL
  B->>G: POST /api/placement/answers {questionId, choice}
  G->>C: user + valid SubmitAnswerDto (else 401 / 400)
  C->>S: submitAnswer(userId, dto)
  S->>R: SET user:id:eval_lock token NX EX 5 (retry up to 10x)
  S->>R: HGETALL eval + LRANGE eval_questions
  S->>P: findUnique QuestionBank (current question)
  Note over S: timed out? questionId matches? choice valid?
  S->>S: adjustSessionFromAnswer (binary search)
  alt exam ended
    S->>P: findMany QuestionBank (report)
    S->>P: setLevel on the course (if applied)
    S->>R: MULTI HSET + RPUSH + EXPIRE, EXEC
    S-->>B: 201 PlacementResult
  else next question
    S->>P: findMany unseen questions, upsert UserSeenQuestion
    S->>R: MULTI HSET + RPUSH + EXPIRE, EXEC
    S-->>B: 201 PlacementQuestion
  end
  S->>R: Lua: DEL lock if it still holds my token
```

### 4.2 Flowchart: the checks in `submitAnswer`

```mermaid
flowchart TD
  A["POST /answers"] --> L{"lock taken in about 0.5 s?"}
  L -->|"no"| E409a["409 placement.inProgress"]
  L -->|"yes"| R{"run in Redis?"}
  R -->|"no"| E404["404 placement.notFound"]
  R -->|"broken"| E409b["delete run, 409 placement.invalidSession"]
  R -->|"yes"| END{"already ended?"}
  END -->|"yes"| RES["return the result"]
  END -->|"no"| T{"time up?"}
  T -->|"yes"| NULL["record null answer, return next question or result"]
  T -->|"no"| Q{"questionId = current?"}
  Q -->|"no"| E409c["409 placement.questionMismatch"]
  Q -->|"yes"| C{"choice null or one of the options?"}
  C -->|"no"| E400["400 placement.invalidChoice"]
  C -->|"yes"| P["processAnswer"]
  P --> X{"bank empty for this level?"}
  X -->|"yes"| DEL["delete run, 404 placement.poolExhausted"]
  X -->|"no"| OK["201 next question or result"]
```

### 4.3 Flowchart: moving the level in `adjustSessionFromAnswer`

```mermaid
flowchart TD
  A["answer"] --> W{"correct?"}
  W -->|"no"| M["mistakesPerLevel + 1"]
  W -->|"yes"| N["no change"]
  M --> D{"mistakesPerLevel > 1?"}
  N --> D
  D -->|"yes"| DOWN["go down"]
  D -->|"no"| U{"6th question at this level?"}
  U -->|"yes"| UP["go up"]
  U -->|"no"| STAY["stay: next question, same level"]
  UP --> UE{"level = hi - 1?"}
  UE -->|"yes"| ENDHI["level = hi, exam ends"]
  UE -->|"no"| UPJ["lo = level + 1, jump halfway to hi, reset counters"]
  DOWN --> DE{"level = lo?"}
  DE -->|"yes"| ENDLO["level = lo, exam ends"]
  DE -->|"no"| DJ["hi = level, jump halfway to lo, reset counters"]
```

### 4.4 Flowchart: `startPlacement`

```mermaid
flowchart TD
  A["POST /api/placement {lang}"] --> L{"lock free?"}
  L -->|"no"| E1["409 placement.inProgress"]
  L -->|"yes"| LIVE{"a run still being answered, any language?"}
  LIVE -->|"yes"| E2["409 placement.inProgress"]
  LIVE -->|"no"| CO{"course in this language?"}
  CO -->|"no"| E3["409 placement.onboardingIncomplete"]
  CO -->|"yes"| DRAW{"a question to draw at B1?"}
  DRAW -->|"no"| E4["404 placement.poolExhausted, old report kept"]
  DRAW -->|"yes"| SAVE["save the new run in Redis, 201 first question"]
```

---

## 5. A concrete example, step by step

A learner, user id `u1`, has a German course and starts the exam.

**1. Start.** `POST /api/placement` with `{ "lang": "de" }`.

- The lock `user:u1:eval_lock` is free: it is taken for 5 s.
- No live run, a `de` course exists.
- New run: `level = 2` (B1), `lo = 0`, `hi = 5`, all counters at 0.
- A B1 question is drawn, marked seen, its options shuffled. Redis now holds
  `user:u1:eval = { lang: "de", level: "2", lo: "0", hi: "5", ended: "false", ... }`.
- Reply `201`:

```json
{
  "lang": "de",
  "questionId": "6f1c...",
  "category": "grammar",
  "level": "B1",
  "question": "...",
  "options": ["...", "...", "...", "..."],
  "timeLimitS": 30,
  "remainingS": 30,
  "progress": { "answered": 0, "maxQuestionsRemaining": 18 }
}
```

(The question text and time limit come from the bank; 30 is only an example value.)

**2. Six questions at B1, one mistake.** Each `POST /api/placement/answers` adds one answer. After
the 6th answer with only one mistake, the rule says **up**. B1 (2) is not `hi - 1` (4), so:
`lo = 3`, `level = min(4, 2 + ceil(3 / 2)) = 4` → **C1**. Counters back to 0.

**3. C1, two mistakes.** The second wrong answer at C1 says **down**. C1 (4) is not `lo` (3), so:
`hi = 4`, `level = max(3, 4 - ceil(1 / 2)) = 3` → **B2**.

**4. B2, six questions, no mistake.** Up. B2 (3) is `hi - 1` (3), so `level = hi = 4`, and
`ended = true`.

**5. The result.** `getResult` builds the report from the answers, in order, and
`targetLevel = LEVELS[4] = "C1"`. At least one answer was not a timeout, so `applied: true` and
`setLevel(u1, "de", { level: "C1" })` writes C1 to the course. Reply `201`:

```json
{ "lang": "de", "targetLevel": "C1", "applied": true, "report": [ { "chosen": "...", "correct": "...", "wasCorrect": true, "...": "..." } ] }
```

**6. A reload.** `GET /api/placement` loads the ended run and sends the same result again, for one
hour, until the key expires or the learner starts a retake.

---

## 6. The tests

| File | What it checks |
|---|---|
| [placement-progress.service.spec.ts](../../../../apps/api/src/placement/placement-progress.service.spec.ts) | `adjustSessionFromAnswer` (up, down, end at both sides), `hasTimedOut` with the grace, `getResult` (report in order, `applied`). |
| [placement-question.service.spec.ts](../../../../apps/api/src/placement/placement-question.service.spec.ts) | Draws only unseen questions of the right language and level, from open categories; the "oldest seen" fallback; `poolExhausted`; `getMaxQuestionsRemaining`; the reply never has the answer. |
| [placement-session.service.spec.ts](../../../../apps/api/src/placement/placement-session.service.spec.ts) | The lock: one holder at a time for 5 s, released only by its own token, waited for, given up after the retries. Save/load, the 1 hour expiry. |
| [placement.service.spec.ts](../../../../apps/api/src/placement/placement.service.spec.ts) | The use cases: start at B1, refuse a second run, a late answer scored as a timeout even if right, refuse while the lock is held, quit, metrics. |
| [placement.e2e-spec.ts](../../../../apps/api/test/placement.e2e-spec.ts) | The real routes: 401 without a session, 400 for bad bodies, 409 before the course exists, same question on every GET, a full run to a result that places the course, a retake replaces the finished run, each user sees only their own run. |
| [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) | The shared placement schemas (for example, `strictObject` refuses an `answer` field). |

Commands (inside the devcontainer, from the repo root):

```bash
# unit tests of the API only
pnpm --filter @ft/api test

# the e2e tests of the API need the database and Redis: make ci starts them,
# then runs every check, including:
pnpm --filter @ft/api run test:e2e

# everything the CI runs
make ci

# watch a run live in Redis while you take the exam in the browser
make redis-ui
```

---

## 7. The concepts I must be able to explain

1. **NestJS structure.** Module → controller → services, linked by dependency injection. Why the
   controller has no logic.
2. **Validation at the edge.** The DTOs come from Zod schemas in `@ft/shared`. The global pipe
   checks the body before the controller runs; a wrong body gives a 400 with an error code.
3. **HTTP status codes used here.** 201 (created: start, answer), 200 (GET), 204 (DELETE),
   400 (bad body or choice), 401 (not signed in), 404 (no run), 409 (conflict: busy, already
   running, mismatch, broken run).
4. **Redis as short-lived storage.** Hash, list, TTL, `MULTI`/`exec`. Why the run is not in
   PostgreSQL.
5. **Race conditions and a distributed lock.** `SET NX EX`, the token, the Lua compare-and-delete,
   `finally`.
6. **Binary search** over the levels, and the worst case of 18 questions.
7. **Server-side clock** and the grace period.
8. **Prisma queries.** The relation filter `none`, `upsert` on a compound unique key,
   `findMany` with `in`.
9. **Not leaking data.** `strictObject` on the reply.

---

## 8. Possible questions at the defence

**Q: Why keep the running exam in Redis and not in PostgreSQL?**
A: It is short-lived and changes at every answer. Nobody needs it after the exam. Redis keeps it in
memory, is fast, and deletes it by itself after one hour (TTL). PostgreSQL only keeps what lasts:
which questions a user has seen (`UserSeenQuestion`) and the course level.

**Q: What happens if the API restarts in the middle of an exam?**
A: Nothing is lost. The run is in Redis, not in the API's memory. The next request loads it again.

**Q: What is the lock for? Show me a bug it prevents.**
A: A double click sends two answers at once. Without a lock, both requests load the same run, both
add an answer and save, and one save overwrites the other. With the lock, the second request waits.
When it gets the lock, the question has changed, so it gets 409 `placement.questionMismatch`.

**Q: Why does the lock expire after 5 seconds?**
A: If the API crashes while it holds the lock, nobody would release it. The expiry frees it, so the
learner is blocked 5 seconds at most.

**Q: Why the random token and the Lua script? Why not just `DEL`?**
A: A slow request could lose its lock (expired) while another request takes a new one. A plain `DEL`
would then remove the other request's lock. The script deletes only if the key still holds my token,
and Lua runs it as one step, so nothing can happen between the read and the delete.

**Q: Why does start fail at once, while answer retries?**
A: Two starts at the same time mean two tabs: the second one should be told "an exam is running".
Two answers at the same time are usually a double click: waiting half a second is enough.

**Q: How do you choose the next level? Why a binary search?**
A: Six levels, start at B1. Pass a level (6 questions, at most 1 mistake): jump halfway up. Fail it
(2nd mistake): jump halfway down. It finds the level in at most 3 levels, so at most 18 questions.
Asking every level in order would take up to 6 levels.

**Q: Who keeps the clock, and why?**
A: The server. It stores `servedAt` when it serves a question. An answer later than
`timeLimitS + 2` seconds counts as no answer, even if it is right. A browser clock could be changed
by the user.

**Q: Why is `GET` read-only, even when the time is up?**
A: HTTP says `GET` must not change anything. A page may call it many times (reload, prefetch). The
timeout is recorded on the next `POST`.

**Q: How do you make sure the answer never reaches the browser?**
A: The reply is built field by field and parsed with a `strictObject` schema. If an `answer` field
were still in it, the parse would throw instead of sending it.

**Q: Why parse with Zod what you read from Redis? You wrote it yourself.**
A: It may come from an older version of the code, or be broken. A broken run is deleted and the
browser gets 409 `placement.invalidSession`, so the learner can start again instead of hitting a
crash later.

**Q: What if a learner lets every question time out?**
A: The exam still ends, but `applied` is false and the course level is not changed (VictorBro's
rule, #104): someone who walked away measured nothing.

**Q: What if the bank runs out of questions?**
A: First, questions the user saw longest ago are served again (VictorBro, #104), and Endrit's stock
service asks the LLM for new ones in the background. If there is really nothing, the API answers 404
`placement.poolExhausted` and deletes the run, so the learner can try again later.

**Q: Why four services?**
A: One job each: use cases, Redis, rules, questions. The rules can be tested without Redis or a
database, and only one class knows the Redis keys.

**Q: Which parts are not yours?**
A: The shuffled options (#100) and the test rewrite (#101) are VictorBro's, merged into my PR. The
retake rules, `applied`, and "written before generated" are VictorBro's (#104). The background
restock is Endrit's (#69). The metrics are VictorBro's (#130). The placement page is VictorBro's.
