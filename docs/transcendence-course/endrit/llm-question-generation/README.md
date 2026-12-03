# Module: question generation with an LLM (`llm/` + `question-generation/`)

> Code folders: [`apps/api/src/llm/`](../../../../apps/api/src/llm/) and [`apps/api/src/question-generation/`](../../../../apps/api/src/question-generation/).
>
> This folder contains three files:
>
> - **this README**: the overview, the full path, the concepts, the oral questions;
> - [providers.md](providers.md): the `LlmProvider` abstraction (interface, Gemini, Fixture, factory, token);
> - [prompt.md](prompt.md): the prompt sent to the LLM, a real example, validation and insertion.
>
> The two long "line by line" docs already exist, next to the code: [GEMINI_PROVIDER.md](../../../../apps/api/src/llm/GEMINI_PROVIDER.md) and [QUESTION_GENERATION.md](../../../../apps/api/src/question-generation/QUESTION_GENERATION.md). This course is the "for the oral" version: shorter, with diagrams.

---

## 1. What the module is for, in simple words

The placement test asks multiple-choice questions (MCQ). These questions are stored in the `QuestionBank` table of the database.

A question belongs to a **cell**: a language + a level + a category. Example: `fr / B1 / grammar`. There are 3 categories: `grammar`, `vocabulary`, `reading`.

The problem: a learner who retakes the test ends up having **seen everything** in a cell. The hand-written questions (the "seed", see [../seed/](../seed/README.md)) are not enough.

The solution: when a learner has almost no **unseen** questions left in a cell (3 or fewer), the API asks an **LLM** (a language model, here Google's Gemini) to write a new batch of questions. The API checks the batch, removes duplicates, then saves it.

### The analogy: a shop shelf

- The **question bank** is a shop aisle. Each cell is a shelf.
- The **learner** is a customer taking products from the shelf.
- `QuestionStockService` is the **stock manager**: when a shelf is almost empty, it places an order. It does not serve customers, it only restocks.
- The **LLM** is the **supplier**. The manager does not talk to the supplier directly: it goes through a **standard order form** (the `LlmProvider` interface).
- There are two possible suppliers:
  - **Gemini**: the real supplier, which delivers (and costs money);
  - **Fixture**: a "closed" supplier, which refuses every order. We use it when we have no API key (in development, in CI).
- If the delivery does not arrive, the shop **brings an old product back out**: the question the learner saw the longest time ago (table `UserSeenQuestion`). This is the **fallback**.
- If the supplier fails, the manager **waits 10 minutes** before ordering again (the "cooldown"), so as not to pay and spam for nothing.

---

## 2. Who wrote what (`git log` history)

What `git log` shows on these two folders:

| PR | Author (git) | What was done |
|---|---|---|
| #69 | EA | First version: `LlmProvider` + `LLM_PROVIDER` token (file `llm.interface.ts`), `FixtureProvider` that returned fake questions, `GeminiProvider`, a big `QuestionGenerationService` (folder `questions-generation/` with an **s**) that did everything: decide, call the LLM, retry, insert, **and** serve the question with the fallback on `UserSeenQuestion`. Script `scripts/try-generation.ts` (the `generation:try` command in `package.json` only arrives with #104). |
| #104 | ninisse (the PR), VictorBro (the LLM commits in it) | **Big refactor**. The PR is Anaïs's (`ninisse`), but its LLM changes come from Victor's commits, as [llm-interface.md](../../../modules/llm-interface.md#who-built-it) says. `llm.interface.ts` becomes `llm.provider.ts` with `StructuredRequest` (Zod schema) and `LlmError` (`retryable` field). `llm.factory.ts` added. `FixtureProvider` no longer returns fake questions: it fails. The service is split: `question-stock.service.ts` (restock) + `question-batch.ts` (pure functions) + `prompts/question-batch.prompt.ts`. Serving the question and the fallback move to `PlacementQuestionService`. |
| #111 | EA | Default model: `gemini-3.6-flash`. |
| #121 | EA | Teaching comments throughout the code + the `GEMINI_PROVIDER.md` and `QUESTION_GENERATION.md` docs. No visible logic change (the diff only touches comments). |
| #130 | VictorBro | Monitoring (Prometheus): `reason` field in `LlmError` (type `LlmFailure`), request / token / duration counters in Gemini, `showProvider` in the factory, `counted` and `failureReason` in the stock service. |
| #201 | luca-mattei | The lesson tutor: `streamText` in the interface, in Gemini and in the Fixture (which answers a fixed text), the new `DisabledProvider` (`LLM_PROVIDER=disabled`), and the Gemini timeout raised from 60 to 90 s. |

**What to say at the oral**: "I laid down the provider abstraction, the injection token, Gemini, the generation and the fallback in PR #69. Then the team refactored: validation moved into the provider, the service was split into "restock" and "serve", and metrics were added." The before / after detail is in [QUESTION_GENERATION.md §9](../../../../apps/api/src/question-generation/QUESTION_GENERATION.md) and [GEMINI_PROVIDER.md §13](../../../../apps/api/src/llm/GEMINI_PROVIDER.md).

---

## 3. The files and their role

### `llm/`: talking to an LLM, any LLM

| File | Role |
|---|---|
| [llm.provider.ts](../../../../apps/api/src/llm/llm.provider.ts) | The **contract**. The `LLM_PROVIDER` token (a `Symbol`), the `LlmProvider` interface (`generateStructured` for questions, `streamText` for the lesson tutor, and since then `info` and `check`, the key test on `/profile`), the `StructuredRequest` type (purpose, system, user, schema), the `LlmError` error class (`retryable`, `reason`, and `quota` for a 429: minute or day). |
| [llm.factory.ts](../../../../apps/api/src/llm/llm.factory.ts) | `createLlmProvider`: reads `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` and builds **the right** provider. Crashes at startup if the config is wrong. |
| [llm.module.ts](../../../../apps/api/src/llm/llm.module.ts) | The NestJS module. Registers the `LLM_PROVIDER` token with `useFactory` and **exports** it. |
| [gemini.provider.ts](../../../../apps/api/src/llm/gemini.provider.ts) | The real provider: a `fetch` HTTP call to the Gemini API, 90 s timeout, reading the reply, Zod validation, `LlmError` errors, metrics. |
| [fixture.provider.ts](../../../../apps/api/src/llm/fixture.provider.ts) | The "no key" provider: `generateStructured` **always fails** (`LlmError`, `retryable: false`, `reason: 'disabled'`). `streamText` (the tutor) returns a fixed text. No network, no cost. |
| [disabled.provider.ts](../../../../apps/api/src/llm/disabled.provider.ts) | `LLM_PROVIDER=disabled`: no LLM, not even the fixed tutor. `generateStructured` and `streamText` fail straight away with `reason: 'disabled'` (#201); `check` answers the `disabled` status. |
| `*.spec.ts` | The unit tests (Vitest) for each file. |

### `question-generation/`: filling the bank

| File | Role |
|---|---|
| [question-generation.module.ts](../../../../apps/api/src/question-generation/question-generation.module.ts) | Imports `LlmModule`, provides and exports `QuestionStockService`. |
| [question-stock.service.ts](../../../../apps/api/src/question-generation/question-stock.service.ts) | **The core.** `restock` (should we order?), `fill` (generate, deduplicate, insert), `generate` (LLM call + 1 retry if `retryable`). Threshold `RESTOCK_AT = 3`, pause `COOLDOWN_MS = 10 min`. |
| [question-batch.ts](../../../../apps/api/src/question-generation/question-batch.ts) | **Pure** functions (no database, no LLM): the `Cell` type, `freshItems` (removes duplicates), `toRows` (prepares the rows to insert), the `TIME_LIMIT_S` table. |
| [prompts/question-batch.prompt.ts](../../../../apps/api/src/question-generation/prompts/question-batch.prompt.ts) | `buildQuestionBatchPrompt(cell)`: builds the `system` + `user` text sent to the LLM. See [prompt.md](prompt.md). |

### Useful neighbouring files

| File | Why it matters |
|---|---|
| [packages/shared/src/schemas/item.ts](../../../../packages/shared/src/schemas/item.ts) | `generatedBatchSchema(category)`: the Zod schema that **validates** the LLM's reply. The constants `TOPICS`, `VOCABULARY_BATCH_SIZE = 10`, `READING_BATCH_SIZE = 5`, `OPTIONS_PER_ITEM = 4`. |
| [placement-question.service.ts](../../../../apps/api/src/placement/placement-question.service.ts) | **The caller.** Draws a question, triggers `restock` in the background, and does the **fallback** on `UserSeenQuestion`. |
| [placement.module.ts](../../../../apps/api/src/placement/placement.module.ts) | Imports `QuestionGenerationModule`. |
| [placement.controller.ts](../../../../apps/api/src/placement/placement.controller.ts) | The HTTP routes of the placement test. |
| [scripts/try-generation.ts](../../../../apps/api/scripts/try-generation.ts) | Manual script (`pnpm --filter @ft/api generation:try b1 grammar`): runs a real restock outside HTTP, to test Gemini. |
| [.env.example](../../../../.env.example) | The `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` variables. |

---

## 4. Who calls the module, and which HTTP routes trigger it

The wiring of the NestJS modules:

```mermaid
flowchart LR
  App["AppModule"] --> Placement["PlacementModule"]
  Placement --> QG["QuestionGenerationModule"]
  QG --> Llm["LlmModule"]
  Llm -->|"exports the token"| Token["LLM_PROVIDER"]
  QG -->|"exports"| Stock["QuestionStockService"]
  Placement -->|"injects"| PQS["PlacementQuestionService"]
  PQS -->|"calls restock()"| Stock
  Stock -->|"@Inject(LLM_PROVIDER)"| Token
```

**A single caller in the API**: `PlacementQuestionService.getNewQuestion`. It calls `this.stock.restock(...)` once per category, **on every question drawn**. (The `try-generation.ts` script calls it too, but by hand, outside HTTP.) The `LLM_PROVIDER` token has another client, outside this module: `DiscussionService`, the lesson tutor (#201), which calls `streamText`.

The routes that draw a new question (global prefix `api`, see `API_PREFIX` in [app.setup.ts](../../../../apps/api/src/app.setup.ts)):

| Route | Controller method | Triggers a draw? |
|---|---|---|
| `POST /api/placement` | `startPlacement` | **Yes**: the 1st question. |
| `POST /api/placement/answers` | `submitAnswer` | **Yes**: the next question (if the test is not over). Also when the question has expired (timeout). |
| `GET /api/placement` | `getPlacement` | **No**: read only, it reads the current question again. |
| `DELETE /api/placement` | `quitPlacement` | No. |

So: **no route is called "generate"**. Generation is a **side effect** of drawing a question, and it runs **in the background**.

---

## 5. The full execution path (sequence diagram)

Scenario: a learner answers a question. The API draws the next one. In the `fr / B1 / grammar` cell, they only have 2 unseen questions left.

```mermaid
sequenceDiagram
  autonumber
  actor U as Learner (browser)
  participant C as PlacementController
  participant PS as PlacementService
  participant PQ as PlacementQuestionService
  participant DB as PostgreSQL (Prisma)
  participant ST as QuestionStockService
  participant L as LlmProvider (Gemini or Fixture)

  U->>C: POST /api/placement/answers
  C->>PS: submitAnswer(userId, dto)
  PS->>PQ: getNewPlacementQuestion(userId, session)
  loop for each category still open
    PQ->>DB: questionBank.findMany (unseen, max 100)
    DB-->>PQ: 2 unseen questions
    PQ-)ST: void restock(cell, 2) without await
  end
  alt at least one unseen question left
    PQ->>PQ: draws at random (written before generated)
  else nothing unseen left
    PQ->>DB: userSeenQuestion.findFirst (the oldest seen)
    alt found
      DB-->>PQ: old question (fallback)
    else nothing at all
      PQ-->>C: 404 placement.poolExhausted
    end
  end
  PQ->>DB: userSeenQuestion.upsert (marks seen, updatedAt = now)
  PQ-->>U: the next question (HTTP response)

  Note over ST,L: In the background, after the HTTP response
  ST->>ST: unseen at most 3, not already running, not paused?
  ST->>L: generateStructured(request)
  alt success
    L-->>ST: items validated by Zod
  else retryable LlmError (network, per-minute 429, 5xx, invalid JSON)
    L-->>ST: LlmError retryable true
    ST->>L: 2nd and last attempt
    L-->>ST: items, or an error
  else non-retryable LlmError (Fixture, blocked prompt, 400, daily 429)
    L-->>ST: LlmError retryable false
  end
  alt items received
    ST->>DB: questionBank.findMany (question, readText of the cell)
    ST->>ST: freshItems then toRows
    ST->>DB: questionBank.createMany
    Note over ST: if 0 inserted, 10 min pause
  else error
    Note over ST: log warn, 10 min pause, status failed
  end
```

Key point: **drawing does not wait for generation**. The learner gets their question right away (or an old one as a fallback). The new questions will be used for the **next** draws. A Gemini call can take tens of seconds (timeout at 90 s): we do not make a human wait for that.

---

## 6. The decisions (flowchart)

### 6.1 `restock`: should we order?

Code: `restock` and `fill` in [question-stock.service.ts](../../../../apps/api/src/question-generation/question-stock.service.ts).

```mermaid
flowchart TD
  Start["restock(cell, unseen)"] --> Q1{"unseen > 3?"}
  Q1 -->|"yes"| Stocked["status stocked: nothing to do"]
  Q1 -->|"no"| Q2{"inFlight already has this cell?"}
  Q2 -->|"yes"| Busy["status busy: another restock is running"]
  Q2 -->|"no"| Q3{"Date.now() before coolingUntil?"}
  Q3 -->|"yes"| Cooling["status cooling: we wait"]
  Q3 -->|"no"| Fill["fill(): we place the order"]
  Fill --> Gen["generate(): LLM call"]
  Gen --> Ok1{"succeeded?"}
  Ok1 -->|"yes"| Dedup["freshItems: removes duplicates"]
  Ok1 -->|"no"| Retry{"LlmError and retryable?"}
  Retry -->|"yes"| Gen2["2nd attempt, the last"]
  Retry -->|"no"| Failed["status failed + 10 min pause"]
  Gen2 --> Ok2{"succeeded?"}
  Ok2 -->|"yes"| Dedup
  Ok2 -->|"no"| Failed
  Dedup --> Insert["createMany(toRows(...))"]
  Insert --> Count{"count == 0?"}
  Count -->|"yes"| Empty["status filled, 0 inserted + 10 min pause"]
  Count -->|"no"| Filled["status filled, N inserted"]
```

### 6.2 The draw on the placement side (where the fallback lives)

Code: `getNewQuestion` in [placement-question.service.ts](../../../../apps/api/src/placement/placement-question.service.ts).

```mermaid
flowchart TD
  A["getNewQuestion(userId, session)"] --> B["For each open category: findMany unseen (max 100)"]
  B --> C["void restock(cell, number found)"]
  C --> D{"At least one unseen question?"}
  D -->|"yes"| E{"Written questions (sourceId not null)?"}
  E -->|"yes"| F["Draws among the written ones"]
  E -->|"no"| G["Draws among the generated ones"]
  D -->|"no"| H["Fallback: userSeenQuestion.findFirst, oldest updatedAt, excluding the session's questions"]
  H --> I{"Found?"}
  I -->|"yes"| J["Serves the old question (seen_fallback metric)"]
  I -->|"no"| K["404 placement.poolExhausted"]
```

Why the fallback "rotates": serving a question does an `upsert` on `UserSeenQuestion` that resets `updatedAt` to now. So next time, the oldest one will be **a different one**.

---

## 7. What actually happens: a step-by-step example

Situation: Léa is taking the test in French. She is at level B1. With `LLM_PROVIDER=gemini`.

1. Léa sends `POST /api/placement/answers` with `{ questionId, choice: "soit" }`.
2. `PlacementService.submitAnswer` takes a Redis lock, checks the answer, adjusts the level. The test is not over: a new question is needed.
3. `PlacementQuestionService.getNewQuestion` looks, for `grammar`, for the B1 French questions that Léa has **never seen** (`userSeenQuestions: { none: { userId } }`). It finds **2**.
4. It calls `void this.stock.restock({ lang: 'fr', level: 'B1', category: 'grammar' }, 2)`. The word `void` means: "I start it, I don't wait".
5. It draws one of the 2 questions and returns it to Léa. **The HTTP response goes out.**
6. In parallel, `restock` sees `2 <= 3`, the key `"fr:B1:grammar"` is not in `inFlight`, no pause in progress. It starts `fill` and stores the promise in `inFlight`.
7. `generate` builds the request:
   - `purpose: "question-batch:grammar"` (for logs and metrics);
   - `schema: generatedBatchSchema('grammar')` (13 items, one per topic);
   - `system` and `user` coming from `buildQuestionBatchPrompt` (see [prompt.md](prompt.md)). The `user` is exactly: `Write 13 B1 grammar questions in "fr", one per topic.`
8. `GeminiProvider` sends a `POST` to `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent`, with the key in the `x-goog-api-key` header.
9. Gemini replies with JSON. The provider checks `finishReason === "STOP"`, joins the text back together, runs `JSON.parse`, then `schema.safeParse`. All good: it returns `{ items: [13 questions] }`.
10. `fill` reads the questions already in `fr/B1/grammar` and calls `freshItems`. Say 1 question was already there (same text, ignoring spaces and case): 12 are left.
11. `toRows` adds to each item `lang: 'fr'`, `level: 'B1'`, `category: 'grammar'`, `sourceId: null`, `timeLimitS: 60` (B1 grammar in `TIME_LIMIT_S`).
12. `createMany` inserts 12 rows. Log: `restocked fr:B1:grammar: 12 of 13 questions were new`.
13. `.finally` removes the key from `inFlight`. On the next draw, Léa has 12 new questions.

Same scenario with `LLM_PROVIDER=fixture`: at step 8, `FixtureProvider` throws `LlmError('LLM_PROVIDER=fixture writes no questions', false, 'disabled')`. No retry (`retryable: false`). `fill` catches the error, pauses the cell for 10 minutes, returns `failed`. When Léa has seen everything, the **fallback** will bring back her oldest question.

The detail of the prompt, the reply and the inserted rows is in [prompt.md](prompt.md).

---

## 8. The concepts I need to be able to explain

### 8.1 NestJS dependency injection (DI) by token

**Dependency injection**: a class does not create the objects it needs itself. It **asks** for them in its constructor, and NestJS **gives** them to it.

Usually, you ask by **class**: `constructor(private prisma: PrismaService)`. NestJS uses the class type as the "name".

But `LlmProvider` is an **interface**. In TypeScript, an interface **disappears at compile time**: nothing is left of it in JavaScript. So NestJS cannot use it as a name.

Solution: a **token**, that is, a name that exists at runtime. Here a `Symbol`:

```ts
// llm.provider.ts
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
```

The module says "under this name, here is the object":

```ts
// llm.module.ts (comments removed)
@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createLlmProvider({
          LLM_PROVIDER: config.get('LLM_PROVIDER'),
          LLM_API_KEY: config.get('LLM_API_KEY'),
          LLM_MODEL: config.get('LLM_MODEL'),
        }),
    },
  ],
  exports: [LLM_PROVIDER],
})
export class LlmModule {}
```

The service says "give me the object stored under this name":

```ts
// question-stock.service.ts
constructor(
  private readonly prisma: PrismaService,
  @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
) {}
```

`useFactory`: a function that Nest calls **only once, at startup**. What it returns is the shared object (a **singleton**: a single instance for the whole API). `Symbol` rather than a `'LLM_PROVIDER'` string: a `Symbol` is unique, no risk of collision with another provider that would have the same text.

### 8.2 Why a provider interface

- **The business code does not know about Gemini.** `QuestionStockService` just calls `generateStructured`. Changing supplier (OpenAI, Mistral…) = writing one more class and adding a `case` in the factory. The service does not move.
- **Tests without network and without cost.** In CI we run with `fixture`. In unit tests, we pass a fake object that follows the interface.
- **The compiler checks.** `class GeminiProvider implements LlmProvider`: if the method is missing, it does not compile.

This is the **Strategy pattern** (several interchangeable implementations of the same contract) combined with a **factory** (a function that chooses which one to build). Details and classDiagram: [providers.md](providers.md).

### 8.3 Environment variables: which provider, when

| `LLM_PROVIDER` | `LLM_API_KEY` | Result at startup |
|---|---|---|
| missing or `fixture` | ignored | `FixtureProvider` (default in `createLlmProvider` **and** in `compose.yml`) |
| `gemini` | set | `GeminiProvider`, model `LLM_MODEL` or `gemini-3.6-flash` by default |
| `gemini` | empty | **The API refuses to start**: `LLM_PROVIDER=gemini needs LLM_API_KEY` |
| `disabled` | ignored | `DisabledProvider`: no LLM call, everything fails with `reason: 'disabled'` |
| anything else (`gpt`…) | — | **The API refuses to start**: `LLM_PROVIDER must be "fixture", "gemini" or "disabled"` |

In deployment, [compose.deploy.yml](../../../../compose.deploy.yml) **requires** `LLM_PROVIDER` (`${LLM_PROVIDER:?...}`): you have to choose explicitly. Why crash at startup? Otherwise the error would only show up at the first restock, while a learner is using the app.

### 8.4 Retry, cooldown, `inFlight`: the safeguards

- **Retry (only one).** Only if the error is an `LlmError` with `retryable: true`. The **provider** decides, because it is the one that knows: a per-minute 429 or a 503 may go through on the 2nd attempt, an invalid key (401), a blocked prompt or a daily-quota 429 (refused for hours) will not.
- **10 min cooldown.** After a failure, or a batch with nothing new. Without it, a broken LLM would be called **on every question drawn** by every learner: wasted cost and logs.
- **`inFlight` (a `Map` cell → promise).** Prevents two restocks of the same cell at the same time, even if 50 learners draw at the same moment. It is safe because JavaScript runs one thing at a time: between `inFlight.has` and `inFlight.set` there is no `await`.
- **`restock` never rejects.** `fill` catches every error. This is required: the promise is not awaited (`void`), and a rejected promise without a `catch` ("unhandled rejection") can crash the Node process.
- **Known limit**: these `Map`s are in memory, so per process. With several API servers, each would have its own (you would need a Redis lock). The project runs with a single instance.

### 8.5 Validation: never trust the LLM

An LLM can return anything. Three barriers:

1. **`responseJsonSchema`** sent to Gemini: it constrains the shape of the JSON (fields, types, sizes).
2. **`schema.safeParse`** (Zod) in the provider: rechecks everything, including what JSON Schema cannot express (`.refine`: the answer is really among the options, 4 different options, one item per topic, distinct reading passages).
3. **The server itself sets** `level`, `timeLimitS` and `sourceId: null`. The model never chooses the level: a question cannot be filed under the wrong level.

And `sourceId: null` marks a question as **generated, not reviewed by a human**. Placement always serves written questions **before** generated ones.

### 8.6 Idempotence (here, in the broad sense)

**Idempotent**: doing the operation twice gives the same result as doing it once. Restock is **not** strictly idempotent (two restocks can add different questions). But it is **protected against duplicates**: `freshItems` compares the normalised text (`trim`, lowercase, collapsed spaces) of `readText + question` with what is already in the database **and** with the other items of the same batch. The seed, on the other hand, is truly idempotent: see [../seed/README.md](../seed/README.md).

### 8.7 No transaction here, and why that is acceptable

The insertion is **a single** `createMany`: a single SQL query, so atomic on its own. There are not several writes to keep together. (Small window: between the deduplication `findMany` and the `createMany`, another write could get in; `inFlight` prevents that for the same cell in the same process.)

---

## 9. The tests

| File | What it checks |
|---|---|
| [llm.factory.spec.ts](../../../../apps/api/src/llm/llm.factory.spec.ts) | The right provider depending on the variables, the config errors. |
| [llm.module.spec.ts](../../../../apps/api/src/llm/llm.module.spec.ts) | The `LLM_PROVIDER` token is indeed provided by the module. |
| [gemini.provider.spec.ts](../../../../apps/api/src/llm/gemini.provider.spec.ts) | Mocked `fetch`: body sent, key header, HTTP errors, blocking, cut-off reply, invalid JSON. |
| [gemini.provider.stream.spec.ts](../../../../apps/api/src/llm/gemini.provider.stream.spec.ts) | `streamText` with a fake `fetch` (the tutor, #201). |
| [gemini.provider.check.spec.ts](../../../../apps/api/src/llm/gemini.provider.check.spec.ts) | `check`, the key test (added later): a one-word `POST`, the key in the header, the status for each Google reply. |
| [fixture.provider.spec.ts](../../../../apps/api/src/llm/fixture.provider.spec.ts) | `generateStructured` always rejects, not retryable; `check` answers `fixture` without a call; `streamText` sends the fixed text, or fails on `#blocked`, `#timeout`, `#quota-day`, `#fail-midstream`. |
| [disabled.provider.spec.ts](../../../../apps/api/src/llm/disabled.provider.spec.ts) | `generateStructured` and `streamText` fail with `disabled`; `check` answers the `disabled` status. |
| [question-stock.service.spec.ts](../../../../apps/api/src/question-generation/question-stock.service.spec.ts) | stocked / busy / cooling / filled / failed, the retry, the pause. |
| [question-batch.spec.ts](../../../../apps/api/src/question-generation/question-batch.spec.ts) | `freshItems` and `toRows`. |
| [question-batch.prompt.spec.ts](../../../../apps/api/src/question-generation/prompts/question-batch.prompt.spec.ts) | The content of the prompt depending on the cell. |

Run: `pnpm --filter @ft/api test`.

---

## 10. Possible questions at the oral defence

**Q: What is this module for, in one sentence?**

A: When a learner has only 3 or fewer unseen questions left in a cell, it asks the LLM for a new batch, validates it, removes duplicates and saves it in `QuestionBank`.

**Q: Why an `LLM_PROVIDER` token and not just the class?**

A: `LlmProvider` is an interface. Interfaces disappear at compile time, Nest cannot use them as a key. The `Symbol` is a real value at runtime.

**Q: How does the API choose between Gemini and Fixture?**

A: At startup, `useFactory` calls `createLlmProvider` with `LLM_PROVIDER`. `fixture` by default. `gemini` requires `LLM_API_KEY`, otherwise the API does not start. `disabled` turns off any LLM.

**Q: Why doesn't the Fixture return fake questions?**

A: At first (#69) it did. But a fake question inserted into the database is served to learners as a real one. Now it fails, and the fallback takes over.

**Q: Does the learner wait for Gemini's reply?**

A: No. `restock` is called with `void`, without `await`. They get their question right away; the new ones will be used for the next draws.

**Q: What happens if Gemini is down?**

A: Retryable `LlmError` → a 2nd attempt. If that fails too: log, 10 min pause for this cell, `failed` status. The learner is not blocked: we serve them their oldest seen question.

**Q: Why retry only once, and not forever?**

A: Each call costs tokens. A blocked prompt or an invalid key will give the same result every time. The provider marks as `retryable` only transient errors (network, 408, per-minute 429, 5xx, invalid JSON).

**Q: How do you avoid 50 learners triggering 50 calls?**

A: The `inFlight` `Map`. The service is a singleton, so the `Map` is shared. If the cell is already in it: `busy` status.

**Q: What is the fallback on `UserSeenQuestion`?**

A: If there is no unseen question left at all, we serve the one the learner saw the longest time ago (`orderBy: { updatedAt: 'asc' }`), excluding the questions of the current session. Serving resets `updatedAt` to now, so the fallbacks rotate.

**Q: How do you check that the LLM did not write nonsense?**

A: Gemini receives a JSON Schema. Then Zod rechecks: number of items, 4 different options, answer present in the options, one item per topic in grammar. The level and the time are set by the server.

**Q: How do you recognise a duplicate?**

A: `itemKey` = passage + question, normalised (spaces, case). A `Set` of the keys already in the database; we keep only the items whose key is new.

**Q: What changes if we want to add OpenAI?**

A: An `OpenAiProvider implements LlmProvider` class, a `case 'openai'` in the factory. Nothing in `QuestionStockService` or in placement.

**Q: What is the limit of this design?**

A: `inFlight` and `coolingUntil` are in memory, so only valid for a single instance of the API. With several instances, you would need a shared lock (Redis).

**Q: Which HTTP route starts generation?**

A: None directly. `POST /api/placement` and `POST /api/placement/answers` draw a question, and each draw calls `restock` in the background. `GET /api/placement` is read only and draws nothing.
