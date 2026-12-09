# The lesson player core: `packages/shared/src/lessons/player/`

> PRs: **#174** (the plan, the scoring and the view shapes) and **#175** (the attempt core and the
> page views), both for issue #144. Small fixes later in #192 and #197.
> The logic is a **port of my own prototype** (`bastian-schnitzler/lesson_prototype`, commit
> `c806f47`), rewritten as pure TypeScript for the server.
> This folder has four pages:
>
> | Page | What it explains |
> |---|---|
> | **README.md** (this page) | What the core is for, the files, the big picture, the tests, the defence questions. |
> | [plan-and-score.md](plan-and-score.md) | `buildPlan`: a lesson file becomes pages of answer units. `score.ts`: how one answer and a whole lesson are scored. |
> | [attempt-and-redact.md](attempt-and-redact.md) | `attempt.ts`: start, submit, view, results. `redact.ts` and `view.ts`: what the browser may see, refs instead of ids. |
> | [kinds.md](kinds.md) | One module per lesson kind (grammar, vocabulary, functions, reading), and how a new kind plugs in. |

---

## 1. What it is for

A lesson is a JSON file written by our content tools: steps, pages, items (an explanation, a gap to
fill, words to put in order...). To **play** it, three programs need the same rules:

- the **API** must score the answers, and must never send the answers before the learner has
  answered;
- the **browser** must know the shape of what it receives;
- the **tests** must play a lesson the same way the browser does.

So I wrote the rules **once**, in the shared package `@ft/shared`, as **pure TypeScript**: no React,
no database, no `node:crypto`, not even `Date.now()`. The API (Anaïs's attempts service, #190) calls
these functions inside its database transaction. The web app (my lesson page, #192) only reads the
view shapes.

The core answers five questions:

| Question | File | Main function |
|---|---|---|
| What pages does this lesson have, and what are the answers on each page? | `plan.ts` | `buildPlan` |
| Is this answer right, half right, or wrong? What is the lesson score? | `score.ts` | `scoreUnit`, `lessonResults` |
| Which page is the learner on, what did they answer, is the exam time up? | `attempt.ts` | `start`, `submit`, `view`, `results` |
| What may the browser see of this page? | `redact.ts`, `view.ts` | `pageView`, the Zod schemas |
| What does each lesson kind do differently? | `kinds/*.ts` | `kindModule` |

### The image: an exam paper and its answer key

Think of a teacher with a printed exam.

- The **plan** is the teacher's copy: every question **and** its answer key. It never leaves the
  teacher's desk (the server).
- The **page view** is the student's copy of one page: the questions, no answers. It is
  "redacted": the answers are blacked out.
- The **attempt** is the student's answer sheet. A page handed in is **locked**: you cannot change
  it afterwards. You hand in pages one by one, in order, never going back.
- The **feedback** is the corrected page, handed back only after it was locked.
- The **results** are the final grade sheet, given when the last page is handed in.

### Technical words

| Word | Simple explanation |
|---|---|
| **Pure function** | A function whose result depends only on its arguments, and that changes nothing outside. Same input, same output. Easy to test. |
| **Shared package** | Code in `packages/shared`, imported by the API and by the web app as `@ft/shared`. |
| **Brief** | The description of a lesson: its words, rules, roles... (`content/briefs/*.json`). |
| **Content file** | The playable lesson: steps → pages → items (`content/lessons/*.json`). Vocabulary lessons have none: they are built from the brief. |
| **Item** | One thing on a page: an explanation, a gap, a matching board, flashcards... It has a `type`. |
| **Unit** | **One answer** the learner gives. An item can have several (a matching board with 6 rows = 6 units). Scored 0, ½ or 1. |
| **Plan** | The lesson flattened into pages, each with its units and keys. Built on every request, never stored. |
| **Kind** | The type of lesson: `grammar`, `vocabulary`, `functions`, `reading`. |
| **Practice page** | A page with exercises, corrected right away. |
| **Exam page** | A timed page, corrected only in the results. |
| **Cursor** | The index of the page the learner is on. |
| **Lock** | Once a page is handed in, its answers are final. |
| **Redact** | Remove the secret parts (the answers) before sending. |
| **Ref** | A random-looking name (16 characters) given to each unit, option and token instead of its real id. An HMAC (see [attempt-and-redact.md](attempt-and-redact.md)). |
| **Zod `strictObject`** | A schema that refuses any field it does not list. |
| **Discriminated union** | A type that is one of several shapes, told apart by one field (`kind` or `type`). |

---

## 2. The files

All in [packages/shared/src/lessons/player/](../../../../packages/shared/src/lessons/player/).

| File | Role | Author |
|---|---|---|
| [index.ts](../../../../packages/shared/src/lessons/player/index.ts) | What the package exports, as `lessons.player`. | mine (#174, #175); one export line by Endrit (#203) |
| [plan.ts](../../../../packages/shared/src/lessons/player/plan.ts) | `buildPlan`, the `PlanPage` and `PlanUnit` types, `wordOrder`, `genderOptions`. | mine (#174) |
| [score.ts](../../../../packages/shared/src/lessons/player/score.ts) | `normalizeAnswer`, `classifyAnswer`, `answerMarks`, `scoreUnit`, `lessonResults`, `roundScore`, `storedScore`, `POLICY`. | mine (#174, #175) |
| [attempt.ts](../../../../packages/shared/src/lessons/player/attempt.ts) | `start`, `submit`, `view`, `results`, `readAnswers`, `GRACE_MS`. | mine (#175, #197) |
| [feedback.ts](../../../../packages/shared/src/lessons/player/feedback.ts) | `unitFeedback`: the correction of one locked unit. `answerText` for the results. | mine (#175, #197) |
| [redact.ts](../../../../packages/shared/src/lessons/player/redact.ts) | `pageView`: one page without its keys, `paths` for the refs. | mine (#175, #197) |
| [view.ts](../../../../packages/shared/src/lessons/player/view.ts) | The strict Zod schemas of everything the browser may see. | mine (#174, #197); one line by Endrit (#203) |
| [outline.ts](../../../../packages/shared/src/lessons/player/outline.ts) | `lessonOutline`: the start page, the sidebar, the progress bar. | mine (#174) |
| [kinds/](../../../../packages/shared/src/lessons/player/kinds/) | `kind.ts` (the `KindModule` interface), `index.ts` (`kindModule`), `grammar.ts`, `vocabulary.ts`, `functions.ts`, `reading.ts`, `contentFile.ts`. See [kinds.md](kinds.md). | mine (#174); `kind.ts` and `reading.ts` touched by Endrit (#203) |
| [readingPlan.ts](../../../../packages/shared/src/lessons/player/readingPlan.ts) | The units of a reading lesson. | mine (#174) |
| [motherTongue.ts](../../../../packages/shared/src/lessons/player/motherTongue.ts) | The language of the native prompts. | mine (#174) |
| [articleHint.ts](../../../../packages/shared/src/lessons/player/articleHint.ts) | Says if an exam answer starts with an article. | mine (#174, #197) |
| [copy.ts](../../../../packages/shared/src/lessons/player/copy.ts) | The fixed texts the player adds (the discussion page, the exam heading...). | mine (#174, #175); touched by Luca (#201) and Endrit (#203) |
| [fixtures.testing.ts](../../../../packages/shared/src/lessons/player/fixtures.testing.ts) | Loads real lessons from `content/` for the tests. | mine |
| `*.test.ts` | The tests (section 6). | mine; `attempt.test.ts` touched by Anaïs, `plan.test.ts` by Luca, `outline.test.ts` by Endrit |
| [../domain/functionsLesson.ts](../../../../packages/shared/src/lessons/domain/functionsLesson.ts) | I added `functionsTerms` and `expressionDisplay`. | Endrit's file (#142); those two functions mine (#174) |
| [../index.ts](../../../../packages/shared/src/lessons/index.ts) | Exports `player` from `lessons`. | Endrit's file; 2 + 6 lines mine (#174, #192) |

What I rely on, not mine:

- The lesson **schemas and validators** in `packages/shared/src/lessons/schemas/`, `validation/` and
  `domain/` (`vocabularyLesson`, `lessonCopy`...). Endrit ported them from my prototype in #142 and
  extended them to German and English in #162. My core trusts that a lesson which passed those
  validators is well formed.
- The **attempts API** (`apps/api/src/lessons/attempts.service.ts`, `attempt-ref.ts`), by Anaïs
  (#190). It stores the attempt, computes the refs with an HMAC, and calls my functions.

### File and dependency diagram

```mermaid
flowchart LR
  subgraph shared["@ft/shared lessons.player (mine)"]
    PLAN["plan.ts buildPlan"]
    KINDS["kinds/ grammar, vocabulary, functions, reading"]
    SCORE["score.ts"]
    ATT["attempt.ts start, submit, view, results"]
    FB["feedback.ts"]
    RED["redact.ts pageView"]
    VIEW["view.ts Zod schemas"]
    OUT["outline.ts"]
  end
  SCHEMAS["lessons/schemas, validation, domain (Endrit, #142)"]
  API["apps/api attempts.service.ts (Anaïs, #190)"]
  WEB["apps/web lesson page and player (mine, #192)"]
  PLAN --> KINDS
  PLAN --> SCHEMAS
  KINDS --> SCHEMAS
  ATT --> PLAN
  ATT --> SCORE
  ATT --> RED
  ATT --> FB
  FB --> SCORE
  RED --> VIEW
  OUT --> KINDS
  SCORE --> KINDS
  API -->|"buildPlan, start, submit, view, results"| ATT
  API -->|"parses replies with"| VIEW
  WEB -->|"parses replies with"| VIEW
```

---

## 3. The big picture, piece by piece

The details are on the three other pages. Here is the path of one lesson, in order.

### 3.1 From the database row to a plan

```ts
export function buildPlan(lesson: LessonSource, motherTongue: Locale): LessonPlan {
  const kind = kindModule(lesson.brief.kind);
  const content = kind.content(lesson.brief, lesson.content);
  const unitsOf = kind.units(lesson.brief, content, motherTongue);
  // ... every page of every step gets its units
  pages = kind.arrange(pages);
  pages = withExamIntro(withDiscussion(pages));
  // ...
}
```

The API stores each lesson as `{ brief, content }`. `buildPlan` turns it into a list of pages, each
with its **units** (one per answer). The plan holds every key, so it never leaves the server. It is
rebuilt on every request and never stored. More in [plan-and-score.md](plan-and-score.md).

### 3.2 An attempt is a small state

```ts
export interface AttemptState {
  page: number;                          // the cursor
  deadline: number | null;               // the exam page's deadline, in ms
  answers: Record<string, LockedAnswer>; // the locked answers, by unit id
  completedAt: number | null;            // when the last page locked
}
```

That is **all** the API stores (plus the attempt id, a secret and the mother tongue). Everything else
is computed from the plan. More in [attempt-and-redact.md](attempt-and-redact.md).

### 3.3 One submit

```ts
export function submit(plan, state, index, answers, now, ref): SubmitResult {
  if (state.completedAt !== null || index !== state.page) return { ok: false, error: 'stale' };
  // ... read the answers (refs → ids), or refuse the whole page
  // ... score and lock every unit of the page
  // ... feedback on a practice page, nothing on an exam page
  // ... move the cursor, or close the attempt on the last page
}
```

- Only the page **at the cursor** is accepted, and only once.
- The time comes in as `now`. The function never reads the clock, so tests use a fake time.

### 3.4 What the browser gets

```ts
export function pageView(plan: LessonPlan, index: number, ref: RefOf): PageView { /* ... */ }
```

A page **without its keys**, where every unit, option and token is named by a **ref**, not by its id.
The API parses it with `PageViewSchema` (a `strictObject`) before sending: a key that slipped in
makes the parse fail instead of reaching the learner.

### 3.5 The score

```ts
export const POLICY = { practiceWeight: 35, examWeight: 65, orthographyCredit: 0.5 } as const;
```

- One answer: 1 point if right, ½ if only an accent or a capital is wrong, 0 otherwise.
- The lesson: **35 % practice + 65 % exam**. More in [plan-and-score.md](plan-and-score.md).

---

## 4. Diagrams

### 4.1 Sequence: one page of a lesson, end to end

```mermaid
sequenceDiagram
  participant B as Browser (lesson player, #192)
  participant A as API attempts.service (Anaïs, #190)
  participant DB as PostgreSQL
  participant C as @ft/shared player (mine)
  B->>A: POST /api/courses/fr/lessons/fr-subject-pronouns/attempt/pages/2 {attemptId, answers by ref}
  A->>DB: BEGIN, lock the course, read the lesson row and the attempt row
  A->>C: buildPlan({brief, content}, motherTongue)
  C-->>A: plan (pages, units, keys)
  A->>C: submit(plan, state, 2, answers, now, refOf(secret))
  C-->>A: {ok, state, feedback, closed}
  alt last page
    A->>C: results(plan, state), lessonResults, storedScore
    A->>DB: write the score, XP, daily goal (others' code)
  end
  A->>C: view(plan, state, attemptId, ref, now, results)
  C-->>A: AttemptView (next page without keys)
  A->>DB: UPDATE the attempt row, COMMIT
  A-->>B: {feedback, attempt} parsed with PageResultSchema
```

### 4.2 Flowchart: what `submit` decides

```mermaid
flowchart TD
  S["submit(page index, answers)"] --> F{"attempt finished, or index is not the cursor?"}
  F -->|"yes"| STALE["refuse: stale (API: 409)"]
  F -->|"no"| L{"exam page and now > deadline + 2 s?"}
  L -->|"yes"| BLANK["ignore the answers: every unit blank, Out of time"]
  L -->|"no"| R{"every ref known and every answer of the right kind?"}
  R -->|"no"| BAD["refuse: invalidAnswer (API: 400)"]
  R -->|"yes"| SC["score each unit, lock it"]
  BLANK --> SC
  SC --> P{"practice page?"}
  P -->|"yes"| FB["build the feedback"]
  P -->|"no"| NOFB["no feedback"]
  FB --> LAST{"last page?"}
  NOFB --> LAST
  LAST -->|"yes"| CLOSE["completedAt = now, closed"]
  LAST -->|"no"| NEXT["cursor + 1; an exam page gets now + its countdown as deadline"]
```

---

## 5. A concrete example, step by step

A learner with an **English** interface opens the French A1 lesson `fr-subject-pronouns`.

1. **Mother tongue.** `motherTongue('en', 'fr')` = `'en'`: the native prompts and explanations
   are in English.
2. **Plan.** `buildPlan` uses the grammar module. The lesson file has 11 steps. Each page gets its
   units. The step `feedback` (a feedback placeholder) becomes the **discussion** page, and an exam
   info page is added before the 3 exam pages.
3. **Start.** `start(plan, now)` gives `{ page: 0, deadline: null, answers: {}, completedAt: null }`.
   Page 0 is the explanation of the singular pronouns: no units.
4. **A practice page.** Page 2 is the gap choice `ex-ch-sg-1`: "Anna est canadienne et ___ habite à
   Montréal." with the choices `il`, `elle`, `tu`, `je`. Its one unit has the id
   `ex-ch-sg-1/ex-ch-sg-1` and `correct: ['c-2']` (`elle`).
5. **What the browser sees.** The unit and its four options, each with a 16-character ref, sorted
   by ref (so the order changes for each attempt), and no `correct`, no explanation.
6. **The answer.** The learner picks `elle`. The browser sends `{ "<unit ref>": { "option": "<ref of
   elle>" } }`.
7. **Submit.** `readAnswers` finds the unit and the option by their refs: `{ option: 'c-2' }`.
   `scoreUnit` → `{ outcome: 'fully_correct', points: 1 }`. The unit is locked. The feedback now
   carries the explanation "Anna is a woman, so we use elle." and the ref of the right option.
   The cursor moves to page 3.
8. **The end.** On the last exam page, `submit` sets `completedAt` and `closed: true`. `results`
   builds the grade sheet: 35 % of the practice percentage plus 65 % of the exam percentage, and one
   row per unit with "yours", the answer, the points and the explanation in en, fr and de.

---

## 6. The tests

All in [packages/shared/src/lessons/player/](../../../../packages/shared/src/lessons/player/). They
use real lessons from `content/` (through `fixtures.testing.ts`).

| File | What it checks |
|---|---|
| [plan.test.ts](../../../../packages/shared/src/lessons/player/plan.test.ts) | Vocabulary built from the brief, groups interleaved, no listening; a discussion page before the exam info page in every kind; every exam page has its countdown; the full stop left out of word orders; plurale tantum nouns; `motherTongue`; `articleHint`. |
| [score.test.ts](../../../../packages/shared/src/lessons/player/score.test.ts) | Full / accent only / incorrect / blank; ligatures and umlauts (`soeur`, `Maedchen`, `Strasse`); the red marks; every unit kind; 35/65 weights ("80 % and 60 % give 67"); rounding halves up. |
| [attempt.test.ts](../../../../packages/shared/src/lessons/player/attempt.test.ts) | Score and lock a page; refuse another index, a replay, a finished attempt; refuse a ref of another attempt; the exam deadline with its 2 s grace; close on the last page; the results rows. |
| [redact.test.ts](../../../../packages/shared/src/lessons/player/redact.test.ts) | **The leak test**: no string of a page view is a key. Shuffled lists sorted by ref, another secret gives another order; the exam document only on the exam page. |
| [view.test.ts](../../../../packages/shared/src/lessons/player/view.test.ts) | Refs are exactly 16 base64url characters; the schemas reject any unlisted key; the four answer shapes. |
| [outline.test.ts](../../../../packages/shared/src/lessons/player/outline.test.ts) | The sections of each kind; the minutes; no genre or situation for reading. |

```bash
# every test of the shared package (from the repo root, in the devcontainer)
pnpm --filter @ft/shared test

# only the player
pnpm --filter @ft/shared exec vitest run src/lessons/player
```

---

## 7. The concepts I must be able to explain

1. **Why a shared, pure core.** One set of rules for the API, the browser and the tests. Pure
   functions are easy to test and safe to run inside a database transaction.
2. **Server-side scoring.** The browser never scores and never has the keys. It only shows what the
   server sends.
3. **Redaction and refs.** Why ids can leak answers, and how an HMAC per attempt hides them and
   shuffles lists.
4. **Strict schemas as a safety net.** `strictObject` makes a leak a loud error.
5. **The attempt as a state machine.** Forward only, one page at a time, locked answers, a deadline
   for exam pages, time passed in as an argument.
6. **Text normalisation.** Unicode NFC/NFD, why "café" can be two different byte strings, how
   accents and capitals give half a point.
7. **The kind modules.** An interface (`KindModule`) instead of `if (kind === ...)` everywhere: a new
   kind adds one file. TypeScript's `never` check makes a missing item type a compile error.

---

## 8. Possible questions at the defence

**Q: Why put the lesson logic in `@ft/shared` and not in the API?**
A: Three places need the same rules: the API scores, the browser reads the shapes, and the e2e
tests build the plan to play a lesson. One copy means they can never disagree.

**Q: Why must the functions be pure?**
A: The API calls them inside a database transaction. A pure function has no side effect, so it is
safe there, and the tests need no database and no real clock: `now` is an argument.

**Q: Why does the browser not score the answers itself? It would be faster.**
A: Then it would need the answers, and anyone could read them in the network tab. The server keeps
the keys and sends the correction only after the page is locked.

**Q: How do you make sure no answer leaks to the browser?**
A: Three layers: `pageView` builds each item field by field and leaves the keys out; the reply is
parsed with a `strictObject` schema that rejects any unlisted field; and a leak test checks that no
string in a page view is a key.

**Q: What is a ref, and why not just send the ids?**
A: Ids in the lesson files can give the answer (`gap-livre`, a unit ending in `/je`). A ref is an
HMAC of the id with a secret of the attempt, cut to 16 characters: it says nothing, and it changes
with each attempt. Sorting a list by its refs also shuffles it.

**Q: Why can't the learner go back to a previous page?**
A: An answered page is locked and its correction was shown. Going back would let a learner change an
answer after seeing the right one.

**Q: What happens if the learner sends an exam page late?**
A: After its deadline plus 2 seconds (`GRACE_MS`), the page is locked with every unit blank and "Out
of time". The answers are not even read.

**Q: How is "un cafe" scored when the answer is "un café"?**
A: Half a point: `orthography_only`. Only an accent or a capital differs. "une café" is wrong: 0.

**Q: Why 35 % practice and 65 % exam?**
A: The exam is the real test, done without help and on time; practice is where you learn. The weights
come from the lesson specification (every brief's `scoring` block), and `POLICY` holds them.

**Q: Why is the plan rebuilt on every request instead of stored?**
A: It is cheap to build, and storing it would duplicate the lesson. If a lesson changes, a stored
plan would be out of date. The attempt only stores answers by unit id and the cursor.

**Q: How do you add a fifth kind of lesson?**
A: Write one module that implements `KindModule` and add it to `KINDS` in `kinds/index.ts`. The
shared files never test the kind. For the page views, TypeScript refuses to compile until every new
item type has a case in `redact.ts` (the `never` check).

**Q: What did you take from the prototype, and what is new?**
A: The plan, the outline and the scoring rules come from my prototype. New for the server: pure
functions with the time passed in, the kind modules, the attempt core, the redaction with refs, and
the strict view schemas.

**Q: Which parts around it are not yours?**
A: The lesson schemas and validators (Endrit's port of my prototype, #142, #162), and the API that
stores attempts and computes refs (Anaïs, #190). The reading lesson in the browser is Endrit's
(#203).
