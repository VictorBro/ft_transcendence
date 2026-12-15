# Placement exam: the web page

> PR: **#104**, "feat: 50 placement and result". It is a squash of **my commits** (2026-09-26 to
> 2026-10-03, the frontend of the placement exam) and of **several commits by Victor** (and one by
> Endrit) that reworked it and changed the API, the item bank and the LLM part. Most of the 91 files
> of #104 are **not mine**. This page covers only what is.
> The placement API (questions, scoring, level) is Victor's and Endrit's, not mine.

## 1. What it is for

A new learner does not know their CEFR level. The **placement exam** asks timed multiple-choice
questions and proposes a level. The API runs the exam (`/api/placement`). I built the **first
frontend**: the page at `/learn/:lang/placement`, the client calls to the API, the schema of its
answers, the state machine of the exam, and its tests.

Victor then reworked the screens: in `dc9acfb` he split my one big component into
`start-screen.tsx`, `question-screen.tsx` and `result-screen.tsx`, and added the level override,
the instant retake and the "one run per learner" logic.

| Route (API, not mine) | Used by my client for |
| --- | --- |
| `POST /api/placement { lang }` | start a run: returns the first question |
| `POST /api/placement/answers { questionId, choice }` | answer: returns the next question, or the result |
| `DELETE /api/placement` | quit (204, idempotent) |
| `GET /api/placement` | the current run, read by the page on the server |

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Client component** (`'use client'`) | A React component that runs in the browser: it has state (`useState`) and reacts to clicks. |
| **Server component** | Runs on the server before the HTML is sent; can read the session and call the API. |
| **Union schema** | `z.union([A, B])`: the data is an A **or** a B. |
| **Type guard** | A function `(x): x is T` that tells TypeScript which type a value is after an `if`. |
| **`useRef`** | A value kept between renders that does not cause a new render when it changes. |
| **`useCallback`** | Keeps the same function between renders, so components that depend on it do not re-run. |
| **`ApiResult<T>`** | The team's result type for browser calls: `{ ok: true, data }` or `{ ok: false, code, status }`. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [apps/web/lib/placement/placement-client.ts](../../../../apps/web/lib/placement/placement-client.ts) | `startPlacement`, `submitPlacementAnswer`, `quitPlacement`. | me, unchanged since |
| [apps/web/lib/placement/schema.ts](../../../../apps/web/lib/placement/schema.ts) | `PlacementStateSchema` (a question **or** a result) and `isPlacementResult`. | me, unchanged since |
| [apps/web/lib/placement/placement-client.test.ts](../../../../apps/web/lib/placement/placement-client.test.ts) | 13 unit tests of the client, with a fake `fetch`. | me; Victor added the "language" test and fields (26 lines) |
| [learn/[lang]/placement/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/placement/page.tsx>) | The server page: guards, reads the current run, picks what to show. | me; Victor added the "one run per learner" redirect (+22 lines) |
| [learn/[lang]/placement/placement-exam.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/placement/placement-exam.tsx>) | The client state machine: start, answer, quit. | **started by me, much changed by Victor**: since my last commit, +95 / −262 lines (`git diff ce5f5ec main`) |
| `start-screen.tsx`, `question-screen.tsx`, `result-screen.tsx` | The three screens. | **Victor** (`dc9acfb`), not mine |
| [apps/web/lib/placement/schema.test.ts](../../../../apps/web/lib/placement/schema.test.ts) | Tests of the schema. | **Victor** (my `placement.test.ts` was replaced) |
| [apps/web/lib/i18n/error-message.ts](../../../../apps/web/lib/i18n/error-message.ts) | `useErrorMessage`. I wrapped the returned function in `useCallback`. The hook is the team's. | me for `useCallback` |
| [e2e/tests/placement.spec.ts](../../../../e2e/tests/placement.spec.ts) | Playwright tests of the exam. | me first (≈200 lines), then Victor (+526 / −87 since) |
| `apps/web/messages/*.json` | The `Placement` sentences. | me first, then others |

To check the numbers above: `git log --all --format='%h %an %s' -- apps/web/lib/placement/placement-client.ts`
and `git diff --shortstat ce5f5ec main -- <file>` (`ce5f5ec` is my last commit on the branch).

### File diagram

```mermaid
flowchart LR
  P["page.tsx (server)<br/>me + Victor"] --> E["placement-exam.tsx (client)<br/>me, reworked by Victor"]
  P --> SC["placement-schema.ts<br/>me"]
  E --> CL["placement-client.ts<br/>me"]
  E --> SC
  E --> S1["start-screen.tsx<br/>Victor"]
  E --> S2["question-screen.tsx<br/>Victor"]
  E --> S3["result-screen.tsx<br/>Victor"]
  CL --> API["/api/placement<br/>(Victor, Endrit)"]
  CL --> SH["@ft/shared<br/>PlacementQuestionSchema,<br/>PlacementResultSchema"]
```

## 3. The code, piece by piece

### 3.1 The client calls: `placement-client.ts`

```ts
export function startPlacement(lang: Language): Promise<ApiResult<PlacementState>> {
  return clientPost(PlacementStateSchema, '/api/placement', { lang });
}
export function submitPlacementAnswer(questionId: string, choice: string | null) {
  return clientPost(PlacementStateSchema, '/api/placement/answers', { questionId, choice });
}
export function quitPlacement(): Promise<ApiResult<void>> {
  return clientDelete(z.void(), '/api/placement');
}
```

- Each call passes a **schema**: `clientPost` (the team's) parses the answer with it. A bad answer
  becomes an error, not a broken screen.
- `choice: string | null`: `null` is sent **on purpose** when the countdown runs out. "No answer"
  is an answer.
- `z.void()` for `DELETE`: the 204 has no body.

### 3.2 A question or a result: `placement-schema.ts`

```ts
export const PlacementStateSchema = z.union([PlacementQuestionSchema, PlacementResultSchema]);
export type PlacementState = z.infer<typeof PlacementStateSchema>;

export function isPlacementResult(state: PlacementState): state is PlacementResult {
  return 'report' in state;
}
```

After an answer, the API returns either the **next question** or the **result**. The union accepts
both. `isPlacementResult` is a **type guard**: after `if (isPlacementResult(state))`, TypeScript
knows `state` is a result, with its `report`.

### 3.3 The page: guards on the server

```ts
const { courses } = await requireCourses();             // not signed in → /login
const parsed = LanguageSchema.safeParse(lang);
if (!parsed.success) notFound();                        // unknown language → 404
const course = findCourse(courses, parsed.data);
if (course === null) redirect(`/onboarding?lang=${parsed.data}`);  // no course → onboarding
const result = await apiFind(PlacementStateSchema, '/api/placement');  // the current run, or none
// ... signed-out → /login, unavailable → error page
// Victor: a live run in another language → go there
return <PlacementExam lang={...} courseLevel={course.level} initial={...} />;
```

Unlike the course page, a course **without a level** is allowed here: that is who the exam is for.
The page reads the current run on the server, so a reload in the middle of the exam shows the same
question.

### 3.4 The exam: `placement-exam.tsx`

```ts
const [state, setState] = useState<PlacementState | null>(initial);
const answering = useRef<string | null>(null);

async function answer(questionId: string, choice: string | null) {
  if (answering.current === questionId) return;     // already answering this question
  answering.current = questionId;
  const result = await send(() => submitPlacementAnswer(questionId, choice));
  if (result.ok) { setState(result.data); /* ... */ return; }
  answering.current = null;
  if (RUN_GONE.has(result.code)) setState(null);    // run expired: back to Start
  fail(result);
}
```

What `state` decides:

| `state` | Screen |
| --- | --- |
| `null` | Start |
| a question | the question, with its countdown |
| a result (`isPlacementResult`) | the result |

**The `answering` guard.** A question can be answered by a click **and** by its timer. If both
fire, or the old question's timer fires just after the click, the same question would be sent twice
(the second time with `null`). `answering` remembers the question being answered and ignores a
second call for it. It is a `useRef`, not a state, because changing it must not re-render.

`RUN_GONE` (Victor's version): when the API says the run is gone, the screen goes back to Start
instead of leaving a dead question on screen.

### 3.5 `useErrorMessage` and `useCallback`

```ts
return useCallback(
  (code, status = 0) => t(isErrorCode(code) ? code : 'unknown', { status }),
  [t],
);
```

The hook turns an error code into a sentence in the user's language. Before my change, it returned a
**new function on each render**. A component that used it in an effect would run that effect again
on every render. `useCallback` keeps the same function as long as `t` is the same.

## 4. Diagrams

### 4.1 Sequence: one question

```mermaid
sequenceDiagram
  autonumber
  participant U as Learner
  participant E as placement-exam.tsx
  participant C as placement-client.ts
  participant API as /api/placement (not mine)
  U->>E: click an option (or the timer ends)
  E->>E: answering = questionId (ignore a second call)
  E->>C: submitPlacementAnswer(id, choice or null)
  C->>API: POST /api/placement/answers
  API-->>C: next question, or result
  C->>C: parse with PlacementStateSchema
  C-->>E: { ok: true, data }
  E->>E: setState(data) → question screen or result screen
```

### 4.2 Decision: what does the page show?

```mermaid
flowchart TD
  A["/learn/:lang/placement"] --> B{"signed in?"}
  B -->|"no"| L["/login"]
  B -->|"yes"| C{"known language?"}
  C -->|"no"| N["404"]
  C -->|"yes"| D{"course in that language?"}
  D -->|"no"| O["/onboarding?lang=..."]
  D -->|"yes"| E{"current run?"}
  E -->|"none"| S["Start screen"]
  E -->|"question"| Q["Question screen"]
  E -->|"result"| R["Result screen"]
```

## 5. A concrete example

1. Alice has just created her French course (level `null`). She opens `/learn/fr/placement`.
2. The page checks her session, the language and the course, then `GET /api/placement` answers 404:
   no run. `initial` is `null` → the Start screen.
3. She clicks Start: `startPlacement('fr')` → the first question. `state` is a question.
4. She clicks an option. `answering` = its id. `submitPlacementAnswer(id, 'b')` → the next question.
5. On a question, she waits: the countdown ends. The screen sends `submitPlacementAnswer(id, null)`.
   At the same moment she clicks: `answering` is already that id, so the click is ignored.
6. After the last question, the API returns a result. `isPlacementResult` → true → the result screen.
7. She reloads in the middle of a run: the page reads the run on the server and shows the same
   question.

## 6. The tests

| File | Number | What it checks |
| --- | ---: | --- |
| [placement-client.test.ts](../../../../apps/web/lib/placement/placement-client.test.ts) | 13 | Start: posts the language, returns the first question; the conflict code when a run is open; the onboarding guard; refuses a question without its language (Victor's); a dead network reported, not thrown. Answer: posts the choice; posts an explicit `null` when the countdown ran out; the result when the run ends; refuses a result without a target level; a question mismatch. Quit: the empty 204 is a success; a failure is not hidden. |
| [placement.spec.ts](../../../../e2e/tests/placement.spec.ts) | e2e | Playwright: my first tests ran the exam against the real backend; Victor extended them a lot. |

```sh
pnpm --filter @ft/web exec vitest run lib/placement/placement-client.test.ts lib/placement/schema.test.ts
```

## 7. Concepts I must be able to explain

- **Server vs client components**: the guards and the first read on the server, the exam in the
  browser.
- **Validating API answers** with a Zod schema on the client.
- **Union types and type guards**: a question or a result.
- **A double submit**, and why `useRef` (not `useState`) guards it.
- **`useCallback`** and why a new function on each render can cause extra work.
- **Being honest about a shared PR**: which commits are mine.

## 8. Possible questions at the defence

**Q: Which part of the placement exam is yours?**

A: The first frontend: the page, the client calls, the schema of the API's answers, the exam state
machine, the tests of the client, and the first Playwright tests. Victor then split my component into
three screens, added the level override, the instant retake and "one run per learner", and changed
the API. The API itself is not mine.

**Q: Why parse the API's answers in the browser?**

A: If the API changes or sends something unexpected, the parse fails and the page shows an error,
instead of a screen that breaks on a missing field.

**Q: How do you know if the API returned a question or the result?**

A: The schema is a union of both. `isPlacementResult` checks for the `report` field and tells
TypeScript which one it is.

**Q: What happens if the timer ends at the same moment as a click?**

A: `answering` (a `useRef`) holds the question being answered. The second call for the same question
is ignored. So the API gets one answer per question.

**Q: Why send `null` when the time runs out?**

A: "No answer in time" is an answer for the exam. Sending it moves the run on. The client test
"posts an explicit null when the countdown ran out" checks it.

**Q: Why does the page read the run on the server?**

A: So a reload shows the current question, not the Start screen, and the learner cannot restart a
run by reloading.

**Q: What did `useCallback` fix in `useErrorMessage`?**

A: The hook returned a new function on each render. Code that depended on it re-ran each time.
`useCallback` keeps the same function while the translations are the same.

**Q: Why is a course without a level allowed on this page?**

A: The exam is what gives the level. Other course pages send a learner without a level to the
onboarding; this one is where they go.
