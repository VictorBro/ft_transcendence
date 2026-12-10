# The attempt and the page views: `attempt.ts`, `redact.ts`, `view.ts`, `feedback.ts`

> Part of [lesson-player-core](README.md). PR **#175** (attempt, redact, feedback) and **#174**
> (view.ts). Small additions in #197 (the reference card of a typed gap).
> Files: [attempt.ts](../../../../packages/shared/src/lessons/player/attempt.ts),
> [redact.ts](../../../../packages/shared/src/lessons/player/redact.ts),
> [view.ts](../../../../packages/shared/src/lessons/player/view.ts),
> [feedback.ts](../../../../packages/shared/src/lessons/player/feedback.ts). All mine.
> The API that calls them (`attempts.service.ts`) and the HMAC (`attempt-ref.ts`) are **Anaïs's**
> (#190).

---

## 1. What it is for

The plan holds every answer. The browser must get **none** of them before the learner has answered.
And once a page is answered, it must stay answered. These files do that:

- `attempt.ts` moves one learner through one lesson: one page at a time, forward only. It scores and
  **locks** each page, and gives each exam page a **deadline**.
- `redact.ts` builds the **page view**: what the browser may see of the current page, without keys,
  with **refs** instead of ids.
- `view.ts` is the **contract**: strict Zod schemas of everything the browser may receive or send.
- `feedback.ts` builds the correction of a page, **only after** it is locked.

### Technical words

| Word | Simple explanation |
|---|---|
| **State machine** | Something that is always in one state (here: "on page 3, these answers locked") and moves to the next state with a rule. |
| **Lock (an answer)** | Once a page is submitted, its answers and points never change. |
| **Deadline** | For an exam page: the time when it must be submitted, in milliseconds. |
| **Grace** | 2 extra seconds for network delay (`GRACE_MS = 2000`, like placement's `NETWORK_GRACE_S`). |
| **HMAC** | A "keyed hash": a short fingerprint of a text made with a secret key. Same key + same text = same fingerprint. Without the key, you cannot guess it or reverse it. |
| **Ref** | The HMAC of an internal path (for example `ex-ch-sg-1/ex-ch-sg-1#o:c-2`), in base64url, cut to 16 characters. |
| **base64url** | A way to write bytes with letters, digits, `-` and `_`, safe in a URL. |
| **`never` check** | A TypeScript trick: in the `default` of a `switch`, assign the value to type `never`. If a case is missing, the code does not compile. |

---

## 2. The code, piece by piece

### 2.1 The state, and starting

```ts
export interface AttemptState {
  /** The cursor: the index of the page the learner is on. */
  page: number;
  /** The deadline of the exam page at the cursor, in ms; null elsewhere. */
  deadline: number | null;
  /** The locked answers, by unit id. */
  answers: Record<string, LockedAnswer>;
  /** When the last page locked; null while the attempt runs. */
  completedAt: number | null;
}

export function start(plan: LessonPlan, now: number): AttemptState {
  return enter(plan, { page: 0, deadline: null, answers: {}, completedAt: null }, 0, now);
}

function enter(plan: LessonPlan, state: AttemptState, index: number, now: number): AttemptState {
  const page = plan.pages[index];
  const deadline = page?.role === 'exam' && page.timeLimitS ? now + page.timeLimitS * 1000 : null;
  return { ...state, page: index, deadline };
}
```

- The state is small and plain JSON: the API stores it in its `LessonAttempt` row.
- `now` is a parameter. The functions **never** read the clock, so a test can say "now is 121 s
  later" without waiting.
- The deadline is set when the cursor **reaches** an exam page, not at the start of the lesson. Each
  exam page has its own countdown.

### 2.2 Reading the answers: refs back to ids

The browser sends answers keyed by **refs**. Before scoring, `readAnswers` finds which unit, option or
token each ref means:

```ts
export function readAnswers(page, answers, ref): Record<string, UnitResponse> | null {
  const byRef = new Map(page.units.map((u) => [ref(paths.unit(u)), u]));
  const out: Record<string, UnitResponse> = {};
  for (const [key, answer] of Object.entries(answers)) {
    const unit = byRef.get(key);
    const response = unit && readAnswer(page, unit, answer, ref);
    if (!unit || !response) return null;
    out[unit.id] = response;
  }
  return out;
}
```

- It recomputes the ref of every unit of **this page** and looks the key up.
- An unknown ref (a unit of another page, or of another attempt, which has another secret) or an
  answer of the wrong shape refuses **the whole page** (`null`). The API answers 400.
- For an order, every token must be known and none may appear twice.

### 2.3 `submit`: score, lock, move on

```ts
export function submit(plan, state, index, answers, now, ref): SubmitResult {
  if (state.completedAt !== null || index !== state.page) return { ok: false, error: 'stale' };
  const page = plan.pages[index];
  // A late exam page locks blank whatever it holds, so its answers are not even read.
  const late = page.role === 'exam' && state.deadline !== null && now > state.deadline + GRACE_MS;
  const responses = late ? {} : readAnswers(page, answers, ref);
  if (!responses) return { ok: false, error: 'invalidAnswer' };

  const locked = { ...state.answers };
  for (const unit of page.units) {
    if (locked[unit.id]) continue;
    const response = responses[unit.id] ?? null;
    locked[unit.id] = { response, ...scoreUnit(unit, response), timedOut: late };
  }
  const feedback =
    page.role === 'practice'
      ? page.units.map((u) => unitFeedback(page, u, locked[u.id], ref))
      : null;

  const last = index + 1 >= plan.pages.length;
  const next: AttemptState = last
    ? { ...state, answers: locked, deadline: null, completedAt: now }
    : enter(plan, { ...state, answers: locked }, index + 1, now);
  return { ok: true, state: next, feedback, closed: last };
}
```

In plain words:

1. **Stale?** Only the page at the cursor, in a running attempt. A replay of page 3 when the cursor
   is on 4 is refused: `stale` (the API answers 409 `attempt.stale`).
2. **Late?** An exam page after its deadline + 2 s: the answers are ignored. Every unit is locked as
   blank and `timedOut: true`, shown "Out of time" in the results.
3. **Score and lock** every unit of the page. A unit with no answer is locked too, as 0. A unit that
   is already locked is never changed.
4. **Feedback** only on a practice page. On an exam page, nothing: the corrections come in the
   results.
5. **Move on**: the next page (with its deadline if it is an exam page), or close the attempt.

`submit` returns a **new** state; it never changes the old one (`{ ...state }`). The API writes the
new state in the same transaction.

### 2.4 The page view: `pageView`

```ts
export function pageView(plan: LessonPlan, index: number, ref: RefOf): PageView {
  const page = plan.pages[index];
  if (!page) throw new Error(`Lesson ${plan.lessonId} has no page ${index}`);
  return {
    index,
    role: page.role,
    scored: isScored(page),
    instructions: page.instructions,
    items: page.items.map((item) => itemView(plan, page, item, ref)),
  };
}
```

`itemView` has **one case per item type**, and ends with:

```ts
    default: {
      const unhandled: never = item;
      throw new Error(`No page view for item type ${(unhandled as Item).type}`);
    }
```

If someone adds a new item type and forgets its case here, TypeScript refuses to compile. A new type
can never be sent "by default" with its keys.

The rules, from the comment at the top of `redact.ts`:

- A **presentation item** (an introduction, flashcards, an explanation, the model dialogue, a
  document) is sent **whole**: it teaches, there is nothing to hide.
- An **exercise** is sent as its units, **with no key**: no accepted answer, no right option or
  order, no faulty token, no explanation, and no mark on which tokens are distractors.
- **Reading**: the exam document only with the exam page, and the genre never.

### 2.5 One unit without its key

```ts
function unitView(plan, page, unit, ref, options): UnitView {
  const base = { ref: ref(paths.unit(unit)), prompt: { ...unit.prompt } };
  const order = (list) => (options === 'shuffle' ? byRef(list) : list);
  switch (unit.kind) {
    case 'choice':
      return {
        ...base,
        kind: 'choice',
        options: order(
          unit.options.map((o) => ({
            ref: ref(paths.option(page, unit.itemId, o.id)),
            text: o.text,
            lang: o.lang,
          })),
        ),
        // ...
      };
    case 'order':
      // A token bank is always shuffled; the distractors are in it, unmarked.
      // ...
  }
}
```

Compare with the plan's unit: `correct`, `explanation`, `answer`, `accepted`, `acceptedOrders`,
`faultyTokenId` are simply **not copied**. Only the ref, the prompt and the texts to show are.

### 2.6 Refs: why and how

```ts
export const paths = {
  unit: (unit) => unit.id,
  item: (page, itemId) => `${page.pageId}/${itemId}`,
  option: (page, itemId, id) => `${page.pageId}/${itemId}#o:${id}`,
  token: (page, itemId, id) => `${page.pageId}/${itemId}#t:${id}`,
  card: (page, itemId, id) => `${page.pageId}/${itemId}#c:${id}`,
};

/** Sorts a list by its elements' refs: the shuffle of one attempt. */
const byRef = <T extends { ref: Ref }>(list: T[]) =>
  [...list].sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
```

**Why not send the ids?** Ids in lesson files are written by people and often say the answer: a gap
`gap-livre`, a unit ending in `/je`. Even the **order** of options can leak: authors often write the
right one first.

**How a ref is made.** The core does not know how: it receives a function `ref(path)`. The API
(Anaïs, #190) passes this one:

```ts
// apps/api/src/lessons/attempt-ref.ts (Anaïs)
export const refOf =
  (secret: Uint8Array): RefOf =>
  (path) =>
    createHmac('sha256', secret).update(path).digest('base64url').slice(0, 16);
```

Each attempt has a random 32-byte secret, stored in the database and never sent. So:

- the same path in the same attempt always gives the same ref (nothing to store);
- another attempt gives other refs;
- sorting a list by ref **shuffles** it, differently for each attempt, and the order says nothing.

Lists whose order **means** something keep it: true then false, the gender options, the persons of a
conjugation, the words of a sentence to correct.

Passing `ref` as a function keeps the core pure: no `node:crypto` in the shared package, which the
browser also imports.

### 2.7 The contract: `view.ts`

```ts
/** 16 base64url characters: an HMAC of an internal id, valid in one attempt only. */
export const RefSchema = z.string().regex(/^[A-Za-z0-9_-]{16}$/);

export const AnswerSchema = z.union([
  z.strictObject({ text: z.string().max(300), gender: GenderSchema.optional() }),
  z.strictObject({ option: RefSchema }),
  z.strictObject({ tokens: z.array(RefSchema).max(32) }),
  z.strictObject({ token: RefSchema, text: z.string().max(300) }),
]);

export const SubmitPageSchema = z.strictObject({
  attemptId: z.uuid(),
  answers: z.record(RefSchema, AnswerSchema),
});
```

- Every object is a `strictObject`: **any field not listed fails the parse**. The API parses every
  reply with these schemas before sending it. If a key ever slipped into a page view, the request
  would fail with an error instead of leaking.
- The same schemas check what the browser **sends**: a text of 301 characters or 33 tokens is
  refused before it reaches `submit`.
- The browser also parses what it receives, so a broken reply shows an error instead of a broken
  page.

The rule written at the top of `view.ts`: **the keys only come after the lock**. They exist only in
`UnitFeedbackSchema` (a practice page, once checked) and `ResultsSchema` (once the attempt is
finished). `PageViewSchema` has none.

### 2.8 The feedback of a locked unit

```ts
export function unitFeedback(page, unit, locked, ref): UnitFeedback {
  // A typed gap names its reference card only now, after Check: in the page view it would give the answer away.
  // ...
  return {
    ref: ref(paths.unit(unit)),
    outcome: locked.outcome,
    points: locked.points,
    scored: isScored(page),
    answer: unit.answer,
    explanation: unit.explanation,
    ...closest(unit, locked),
    ...(unit.kind === 'choice' ? { correct: unit.correct.map(option) } : {}),
    ...(unit.kind === 'order' ? { order: unit.acceptedOrders[0].map(token) } : {}),
    ...(unit.kind === 'spot' ? { faulty: token(unit.faultyTokenId) } : {}),
    // ...
  };
}
```

It takes a `LockedAnswer`, so it can only be called **after** the lock. The right option, order and
faulty token are sent as **refs**, so the browser can highlight them on the screen it already shows.

### 2.9 The results

`results(plan, state)` builds the grade sheet when the attempt is closed: the score (`roundScore`),
the practice and exam tallies, one line per scored step (a functions exam per part), and one row per
unit with "yours", the answer, the points, `timedOut`, red marks for typed answers, and the
explanation in en, fr and de. The API adds a `finish` block (XP, daily goal) from other people's
code, then stores the whole sheet, so the results page shows the same thing later.

---

## 3. Diagrams

### 3.1 The life of an attempt

```mermaid
stateDiagram-v2
  [*] --> OnPage: start(plan, now), cursor 0
  OnPage --> OnPage: submit a practice or presentation page (lock, feedback, cursor + 1)
  OnPage --> OnExamPage: cursor reaches an exam page (deadline = now + timeLimitS)
  OnExamPage --> OnExamPage: submit on time (lock, no feedback, next deadline)
  OnExamPage --> OnExamPage: submit after deadline + 2 s (all blank, Out of time)
  OnPage --> Closed: submit the last page
  OnExamPage --> Closed: submit the last page
  Closed --> [*]: results(plan, state)
```

### 3.2 Sequence: from plan to page view

```mermaid
sequenceDiagram
  participant API as attempts.service (Anaïs)
  participant RED as redact.ts pageView
  participant REF as refOf(secret) (Anaïs)
  participant V as view.ts PageViewSchema
  API->>RED: pageView(plan, cursor, ref)
  loop each item of the page
    RED->>RED: presentation item: copy whole
    RED->>REF: ref("pageId/itemId") and ref("...#o:optionId")
    REF-->>RED: 16-character refs
    RED->>RED: exercise: units without keys, lists sorted by ref
  end
  RED-->>API: PageView
  API->>V: parse (strictObject: an unknown field throws)
  V-->>API: ok
  API-->>API: send to the browser
```

### 3.3 Flowchart: may this field go to the browser?

```mermaid
flowchart TD
  F["a field of the plan"] --> P{"part of a presentation item?"}
  P -->|"yes"| SEND["send it"]
  P -->|"no"| K{"is it a key: accepted answers, correct option, order, faulty token, explanation?"}
  K -->|"no: prompt, option text, token text"| SENDREF["send it, named by a ref"]
  K -->|"yes"| L{"unit locked?"}
  L -->|"no"| HIDE["never sent"]
  L -->|"yes, practice page"| FB["send in the feedback"]
  L -->|"yes, exam page"| RES["send in the results, when the attempt is closed"]
```

---

## 4. A concrete example: an exam page on time, and one too late

The lesson `fr-subject-pronouns` ends with three exam pages: `exam-sg` (120 s, 4 typed gaps),
`exam-pl` (120 s, 4 typed gaps) and `exam-order` (150 s, 3 word orders).

1. The learner submits the exam info page at `now = 1 000 000` ms. The cursor moves to `exam-sg`, an
   exam page with `timeLimitS: 120`, so `deadline = 1 000 000 + 120 000 = 1 120 000`.
2. The browser shows a countdown from `view(...).remainingMs` = `deadline − now`.
3. The learner submits at `now = 1 110 000`: before the deadline. `late = false`. The 4 typed answers
   are read and scored (for example "il" → 1 point). No feedback. The cursor moves to `exam-pl` with
   `deadline = 1 110 000 + 120 000 = 1 230 000`.
4. The learner walks away and submits `exam-pl` at `now = 1 233 000`. That is 3 s after the deadline,
   more than the 2 s grace: `late = true`. The answers are **not read**. The 4 units are locked as
   `{ response: null, outcome: 'unanswered', points: 0, timedOut: true }`.
5. The cursor moves to `exam-order`. After it, the attempt closes, and the results show the
   `exam-pl` rows as "Out of time".

---

## 5. Possible questions at the defence

**Q: Why can't the browser keep the score itself?**
A: It would need the answers. The server scores, locks, and only then sends the correction.

**Q: What stops someone from sending an answer to an old page?**
A: `submit` only accepts the index of the cursor, once. An old or repeated index gets `stale`, and
the API answers 409.

**Q: What stops someone from sending an option of another page, or from another attempt?**
A: `readAnswers` only knows the refs of this page, computed with this attempt's secret. Any other ref
is unknown, and the whole page is refused (400).

**Q: Why an HMAC and not a random id stored in the database?**
A: With an HMAC, the same secret and path always give the same ref, so nothing needs storing: every
request computes them again. One secret per attempt is enough.

**Q: Why sort the options by ref?**
A: It is a shuffle that changes for each attempt and needs no random number at request time: the
same attempt always shows the same order, even after a reload.

**Q: Why is the time passed as `now` instead of calling `Date.now()`?**
A: Pure functions: tests use a fake clock ("submit 3 s after the deadline"), and the API uses one
time for the whole request.

**Q: Why a 2 second grace on exam pages?**
A: The request takes time to travel. A learner who clicks at the last second should not lose the
page. The placement exam uses the same 2 s.

**Q: What does `strictObject` protect against?**
A: A key added to a view by mistake. Without it, Zod would quietly drop or keep extra fields; with
it, the parse fails, the API answers with an error, and a test catches it.

**Q: What is the `never` check in `redact.ts`?**
A: The `default` case assigns the item to a variable of type `never`. If a new item type is added
without its own case, TypeScript sees that the item can still be that type there, and the build
fails. So a new type cannot leak its keys by default.
