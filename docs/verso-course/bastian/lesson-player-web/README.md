# The lesson player in the browser (Next.js)

> PR **#192** (issue #146: the lesson page, the player, the results and the grammar lesson), with
> additions in **#197** (the hooks the vocabulary and functions kinds needed).
> This folder has two files:
>
> | File | What it explains |
> | --- | --- |
> | [README.md](README.md) (this file) | The three pages, the player, the unit controls, the navigation and the results. |
> | [data-flow.md](data-flow.md) | How the player talks to the server: the lesson client, the tab memory, the drafts, a Check, a 409, the exam countdown. |
>
> The items of each kind (grammar, vocabulary, functions renderers, flashcards, gender page, matching
> pairs, speech) are in [lesson-kinds-web/](../lesson-kinds-web/README.md). The shared core the server runs
> (plan, score, attempt, page views) is in [lesson-player-core/](../lesson-player-core/README.md).

---

## 1. What it is for

A learner opens a lesson, plays it page by page, and sees the results. That is three URLs:

| URL | Page | What it shows |
| --- | --- | --- |
| `/learn/fr/lessons/fr-subject-pronouns` | the **lesson page** | title, objective, minutes, outline, and one button: Start, Resume, or See your results |
| `/learn/fr/lessons/fr-subject-pronouns/play` | the **player** | one page of the lesson at a time |
| `/learn/fr/lessons/fr-subject-pronouns/results` | the **results** | the score, each part, each answer with the right one and why |

The one rule of the whole web part: **the browser never scores.** The server holds the attempt (part
3). The player only shows the page view the server sends, collects the answers, posts them, and shows
what comes back. If someone changes the JavaScript, they can change what they see, not their score.

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Server Component** | A React component that runs only on the server (Next.js App Router). It can `await` the API. `page.tsx` files are. |
| **Client Component** | A component marked `'use client'`: it also runs in the browser and can have state and clicks. `player.tsx` is one. |
| **Hydration** | The browser receives HTML first, then React "wakes it up" and attaches the clicks. Code in `useEffect` runs only after that. |
| **`force-dynamic`** | Tells Next.js to render the page on every request, never from a cache. |
| **Router cache** | Next.js keeps pages already seen. Back and Forward show them **as first rendered**, without asking the server. |
| **`localStorage`** | A small key-value store in the browser that survives a reload. |
| **Page view** | What the server sends of one page: items and units, with refs, without answers (see part 3). |
| **Ref** | A random-looking id the server gives each unit and option for this attempt. |
| **Draft** | An answer typed or picked but not sent yet. |
| **Registry** | A map from item type to the React component that draws it. |
| **Hold** | A way for an item to hold back the page's main button (e.g. "turn every card first"). |
| **Roving tabindex** | In a group of radio buttons, only one is reachable with Tab; the arrow keys move inside. Native radios work like that. |
| **`<dialog>`** | The HTML modal. `showModal()` gives the focus trap and Escape for free. |
| **Fragment** | The `#part-2` part of a URL. The server never sees it. |
| **`:target`** | A CSS selector for the element whose id is in the fragment. It works without JavaScript. |

---

## 2. The files

`L` = `apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/`

| File | Role | Author |
| --- | --- | --- |
| [L/page.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/page.tsx) | The lesson page (server). | mine (#192) |
| [L/lesson-actions.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/lesson-actions.tsx) | The button by stage, Retake with a confirm, `FreshOnReturn`. | mine (#192) |
| [L/play/page.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/play/page.tsx) | The player route (server): redirects when nothing is running. | mine (#192) |
| [L/play/player.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/play/player.tsx) | The player (client). | mine (#192, #197). **Luca** (#205) put his `Discussion` component into the discussion page slot and its button label; **Endrit** (#203) added the reading board to `SLIDING_ITEMS`. |
| [L/play/exam-timer.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/play/exam-timer.tsx) | The exam countdown logic. | mine (#192). **Endrit** (#203) moved the drawing into his `Countdown` component (`components/lesson/countdown.tsx`, not mine). |
| [L/results/page.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/results/page.tsx) | The results (server). | mine (#192, #197). **Anaïs** (#199) added the XP card `FinishXp` at the top and moved the buttons into it. |
| [components/lesson/results-review.tsx](../../../../apps/web/components/lesson/results-review.tsx) | The results layout: sidebar of parts, one panel per part. | mine (#192); Anaïs (#199) removed its `actions` prop |
| [components/lesson/controls.tsx](../../../../apps/web/components/lesson/controls.tsx) | B1, the unit controls: text, choice, order, spot, and the feedback note. | mine (#192, #197). **Endrit** (#203) added `useOrderFocus`, `PlacedPieceLabel` and `labelledBy`. |
| [components/lesson/board.tsx](../../../../apps/web/components/lesson/board.tsx) | B2, the matching board (pairs or drag). | mine |
| [components/lesson/units.tsx](../../../../apps/web/components/lesson/units.tsx) | `Units`, `Hint`, `ItemCard`. | mine |
| [components/lesson/navigation.tsx](../../../../apps/web/components/lesson/navigation.tsx) | The sidebar timeline and the phone point strip. | mine |
| [components/lesson/confirm-dialog.tsx](../../../../apps/web/components/lesson/confirm-dialog.tsx) | The yes/no `<dialog>`. | mine |
| [components/lesson/rich-text.tsx](../../../../apps/web/components/lesson/rich-text.tsx) | Draws the simple Markdown of an explanation. | mine (the parser `parseRichText` is Endrit's) |
| [components/lesson/types.ts](../../../../apps/web/components/lesson/types.ts) | `AnswerProps`, `Hold`, `ItemProps`, `KindParts`: the web-side contract. | mine (#192, #197) |
| [components/lesson/kinds/index.ts](../../../../apps/web/components/lesson/kinds/index.ts) | The registry: `ITEM_RENDERERS`, `START_FIELDS`, `START_FACTS`, `playable`. | mine; Endrit (#203) added the reading line |
| [lib/lesson/lesson.ts](../../../../apps/web/lib/lesson/lesson.ts) | `loadLesson`, `lessonTitle`, `lessonPaths`, `lessonStage`. | mine |
| [lib/lesson/lesson-client.ts](../../../../apps/web/lib/lesson/lesson-client.ts) | The attempt routes, the tab memory, the drafts. See [data-flow.md](data-flow.md). | mine |
| [lib/lesson/cursor.ts](../../../../apps/web/lib/lesson/cursor.ts) | `Cursor`, `cursorOf`. | mine |
| [lib/lesson/history.ts](../../../../apps/web/lib/lesson/history.ts) | Where ✕ goes: Back, or the lesson page. | mine |
| [lib/lesson/navigation.ts](../../../../apps/web/lib/lesson/navigation.ts) | `lessonPoints`, `SECTION_COLORS`. | mine |
| [lib/i18n/localized.ts](../../../../apps/web/lib/i18n/localized.ts) | `pick`, `pickNative`. | mine |
| [lib/lesson/result-part.ts](../../../../apps/web/lib/lesson/result-part.ts), [lib/lesson/result-score-tone.ts](../../../../apps/web/lib/lesson/result-score-tone.ts) | `#part-n` to a part; a score to a colour. | mine |
| [app/lesson.css](../../../../apps/web/app/lesson.css) | All the lesson styles, after the mockups. | mine; Endrit added the reading styles (#203) and changed paths in comments (#215) |
| [app/globals.css](../../../../apps/web/app/globals.css) | The `@import './lesson.css'` and the `lesson-slide` and `lesson-flash` animations. | team file; these lines mine |
| [e2e/support/lesson-play.ts](../../../../e2e/support/lesson-play.ts) | Plays a lesson in the browser from the lesson file. | mine; Endrit added `playToLastPage`, `finishThroughApi` (#202) and the reading skim (#203); Luca one line (#205) |
| [e2e/tests/lesson.spec.ts](../../../../e2e/tests/lesson.spec.ts), [e2e/tests/lesson-regressions.spec.ts](../../../../e2e/tests/lesson-regressions.spec.ts) | The Playwright tests. | mine |

**Not mine, used here:** the API routes `courses/:lang/lessons/:id/attempt` (Anaïs, #190);
`apiFind` (Anaïs, #104, built on my `fetchJson`); `Discussion` (Luca, #205); `Countdown` (Endrit,
#203); `FinishXp` and `loadXp` (Anaïs, #199). `clientGet` and `clientPost` are mine from #57, see
[api-client/](../api-client/README.md).

Some commits of #192 are signed `Heinz Ruehman`: that is one of my Git identities
([code-ownership.md](../../../code-ownership.md), "Les personnes").

---

## 3. The code, piece by piece

### 3.1 The three routes and `loadLesson`

In plain words: the three pages need the same two things from the API, the **card** (title, level,
best score) and the **attempt read** (the outline and the attempt). `loadLesson` reads both and
decides where to send the learner when something is wrong.

```ts
// lib/lesson/lesson.ts
export async function loadLesson(lang: string, id: string): Promise<LessonData> {
  const { courses } = await requireCourses();            // no session: /login
  // ... not a language or not an id: notFound()
  // ... no course, or no level: redirect to /onboarding?lang=...
  const { read, card } = await readLesson(parsedLang.data, parsedId.data);
  for (const result of [read, card]) {
    if (result.status === 'signed-out') redirect('/login');
    if (result.status === 'not-found') notFound();
    if (result.status === 'unavailable') throw new Error(`Could not load the lesson: ${result.reason}`);
  }
  // ...
}

const readLesson = cache(async function readLesson(lang: Language, id: string) {
  const base = `/api/courses/${lang}/lessons/${id}`;
  const [read, card] = await Promise.all([
    apiFind(lessons.player.AttemptReadSchema, `${base}/attempt`),
    apiFind(LessonCardSchema, base),
  ]);
  return { read, card };
});
```

- `Promise.all`: the two reads run at the same time.
- `cache(...)` (React): within one request, the page **and** its `generateMetadata` both call it, but
  the API is asked once.
- Every answer is checked with a Zod schema (`AttemptReadSchema`). A view with an extra field (a key!)
  is refused.

`lessonStage` turns the attempt into what the lesson page offers:

```ts
// lib/lesson/lesson.ts
export function lessonStage(attempt: AttemptRead['attempt']): LessonStage {
  if (attempt === null) return 'new';
  if (attempt.current === null) return 'finished';
  return attempt.current.role === 'exam' ? 'exam' : 'running';
}
```

All three pages have `export const dynamic = 'force-dynamic'`: the attempt changes with every page, so
nothing may come from a cache.

### 3.2 The lesson page

In plain words: a server page that draws the outline the server built (part 3, `lessonOutline`), and
one client component for the button.

- Sections get a letter (A, B, C...) and a colour from `SECTION_COLORS`. The exam section has no points
  and shows "N pages · M questions" instead.
- Kind-specific facts come from the **registry**, never from an `if (kind)`:

```tsx
// L/page.tsx
{[t('aboutMinutes', { minutes: outline.minutes }),
  ...START_FACTS.map((fact) => fact(outline, (key, values) => t(key, values)))]
  .filter(Boolean).join(' · ')}
// ...
{START_FIELDS.map((Field, n) => <Field key={n} outline={outline} lang={course} />)}
```

`LessonActions` shows one button by stage:

| Stage | Button | Element |
| --- | --- | --- |
| `new` | Start the lesson | `<button>`: posts, then opens the player |
| `running` | Resume the lesson | `<Link>`: works without JavaScript |
| `exam` | Resume the exam, with "Exam in progress. The timer of the current page is running." | `<Link>` |
| `finished` | See your results + Retake the lesson | `<Link>` + `<button>` with a `ConfirmDialog` |
| any, kind not playable | Coming soon (disabled) | |

Start calls `startAttempt` (POST), remembers the attempt in the tab, then `router.push(playPath)`. Push,
not replace: Back from the player comes back to the lesson page.

`playable(kind)` is true when the registry has parts for that kind. In #192 only grammar had them, so
vocabulary, functions and reading showed "Coming soon" (a review point: before, their items said
"cannot be shown yet" and the server recorded a failed result). Today all four kinds are registered.

`FreshOnReturn` is explained in [data-flow.md](data-flow.md#4-back-forward-and-freshonreturn).

### 3.3 The player route

```tsx
// L/play/page.tsx
const stage = lessonStage(read.attempt);
if (read.attempt === null || stage === 'new' || stage === 'finished' || !playable(read.outline.kind)) {
  redirect(paths.page);
}
return <LessonPlayer lang={course} id={card.id} outline={read.outline} initial={read.attempt} ... />;
```

**One URL for every page.** The page number is not in the URL. The server's attempt is the only truth:
a reload, a second tab or another device all land on the real page. "Previous" does not exist,
because the attempt only moves forward.

### 3.4 The player: what it holds

`LessonPlayer` is a client component. Its main state:

| State | Meaning |
| --- | --- |
| `view` | The `AttemptView` on show: `attemptId`, `current` (the page view), `remainingMs`, `practice`, `results`. |
| `drafts` | The answers not sent yet, by unit ref. |
| `checked` | After Check on a practice page: the feedback by ref, and the next attempt to show on Continue. |
| `flash` | The page was all right: a green flash, then the next page on its own. |
| `pending`, `error` | A post is running; its error message. |
| `timedOut` | The exam page whose countdown reached zero here: stays locked even if its post fails. |
| `holds` | What the items hold the main button back with. |
| `receivedAt` | When the view was asked for, in this tab's clock: the exam deadline counts from it. |

And refs (values that do not cause a re-render): `sent` (which page index a post is running for),
`activeView`, `finished`, `flashTimer`, `moved` (focus the new heading).

A page is **locked** when:

```ts
// L/play/player.tsx
const locked = pending || checked !== null || ranOut || timedOut === page.index;
```

### 3.5 The main button

In plain words: there is one main button. Its label and action depend on the page role, unless the page
was just checked, or an item borrows it.

```ts
// L/play/player.tsx
const button = (() => {
  if (checked) return { label: t('continue'), onClick: next };
  if (step?.onStep) return { label: step.label ?? t('continue'), onClick: step.onStep };
  switch (page.role) {
    case 'practice':  return { label: t('check'), onClick: () => void post() };
    case 'examIntro': return { label: t('startExam'), onClick: () => void post() };
    case 'exam':      return { label: lastExam ? t('finishExam') : t('next'), onClick: () => void post() };
    case 'discussion':return { label: t('continueToExam'), onClick: () => void post() };   // Luca, #205
    default:          return { label: t('continue'), onClick: () => void post() };
  }
})();
```

Every move posts the page, even a presentation page with no answers: the server moves the cursor.

**Holds** (added in #197 for the new kinds). An item calls `hold(key, value)`:

| Kind | Effect | Example |
| --- | --- | --- |
| `block` | The button is disabled, with a message. | "Flip every card to continue." |
| `nudge` | The first press only shows the item's notes; the second press sends. | The article note of the translation exam. |
| `step` | The item borrows the button for its own step. | "Next line" in a functions dialogue. |

Holds only count **before** the page is sent: Continue after a Check is never held.

**Double-click guard** (VictorBro's review of #192): the second click of a double-click would land on
the next page's Check and send it blank. So:

```tsx
onClick={(event) => {
  if (event.detail > 1) return;   // only single clicks; a key press has detail 0
  if (nudging && !nudged && !step) { setNudged(true); return; }
  button.onClick();
}}
```

### 3.6 Drawing the items: the registry

```tsx
// L/play/player.tsx
function Item({ item, ...props }: Omit<ItemProps, 'item'> & { item: ItemView }) {
  const Renderer = ITEM_RENDERERS[item.type] as React.ComponentType<ItemProps> | undefined;
  if (!Renderer) return <ItemCard><p className="text-slate-400">{t('unavailable')}</p></ItemCard>;
  return <Renderer item={item} {...props} />;
}
```

```ts
// components/lesson/kinds/index.ts
const KINDS: KindParts[] = [
  { kind: 'grammar', renderers: grammarRenderers, startFields: [NewVerbs] },
  { kind: 'vocabulary', renderers: vocabularyRenderers, startFields: [], startFacts: [wordCount] },
  { kind: 'functions', renderers: functionsRenderers, startFields: [Situation] },
  { kind: 'reading', renderers: readingRenderers, startFields: [KeyWords] },   // Endrit, #203
];
export const ITEM_RENDERERS: ItemRenderers = Object.assign({}, ...KINDS.map((k) => k.renderers));
```

This is the same idea as the kind modules on the server (part 3): the host never asks which kind a
lesson is. `ItemRenderers` is typed `{ [T in ItemViewType]?: ComponentType<ItemProps<T>> }`, so each
renderer receives exactly its own item shape.

Every renderer gets the same props (`AnswerProps` in `types.ts`): `lang`, `answers`, `onAnswer`,
`feedback`, `locked`, `hold`, `nudged`, `keep`, `outline`. The renderers hold no answer state
themselves: the drafts live in the player.

The items are inside `<div key={page.index}>`: a new page gives new components, so nothing from the
last page stays.

### 3.7 B1: the unit controls (`controls.tsx`)

In plain words: one control per unit kind of the page view. They have **no state**: the draft comes in
as `value`, every change goes out through `onChange`.

```tsx
// components/lesson/controls.tsx
export function UnitControl(props: ControlProps<UnitView['kind']>) {
  switch (props.unit.kind) {
    case 'text':   return <TextControl {...(props as ControlProps<'text'>)} />;
    case 'choice': return <ChoiceControl {...(props as ControlProps<'choice'>)} />;
    case 'order':  return <OrderControl {...(props as ControlProps<'order'>)} />;
    case 'spot':   return <SpotControl {...(props as ControlProps<'spot'>)} />;
  }
}
```

| Control | What the learner does | Answer sent |
| --- | --- | --- |
| `TextControl` | types, in the gap when the prompt has text around it | `{ text }` |
| `ChoiceControl` | picks one option (radio group, arrow keys) | `{ option: <ref> }` |
| `OrderControl` | taps words from the bank into the sentence, and back | `{ tokens: [<ref>, ...] }` |
| `SpotControl` | picks the wrong word, then types or selects its correction | `{ token: <ref>, text }` |

Details worth knowing:

- **The right answer only comes from the feedback.** Before Check, the page view has no answer. After,
  `ChoiceControl` paints `feedback.correct` green and a wrong pick red.
- **Half point** (accent or capital wrong): `TextControl` shows the amber note and marks the wrong
  letters (`feedback.marks`) under the field. A wrong answer shows the expected one in green beside the
  field, the **accepted form nearest** to what was typed (`feedback.accepted`).
- **Radios** select and never clear, like native radios. `radioArrows` + `rovingTab` give the arrow
  keys and a single Tab stop.
- `SpotControl` keeps what was typed for each word in a ref, so moving with the arrow keys loses no
  correction (a #192 fix).
- `maxLength={300}` on text inputs: the answer schema in `view.ts` also caps a text at 300.

`Units` (in `units.tsx`) draws the units of an item one under the other with `data-unit={unit.ref}`.
The ref says nothing about the answer, so it is safe in the HTML, and the e2e tests use it.

### 3.8 B2: the matching board and the Firefox drag fix (`board.tsx`)

`MatchingBoard` has two layouts. `pairs` (the default of the kinds) is in `matching-pairs.tsx` (part 5).
`drag` is here: a bank of options above the rows; drag one onto a row, or click the option then the row.
Each option is used once: giving it to a row empties the row that had it.

The Firefox fix (#192): **Firefox never starts a drag from a `<button>`.** So an option is a `div` with
the button role, which the keyboard can still use:

```tsx
// components/lesson/board.tsx
<div
  role="button"
  tabIndex={locked ? -1 : 0}
  aria-disabled={locked}
  draggable={!locked}
  onDragStart={(e) => e.dataTransfer.setData('text/plain', option.ref)}
  onClick={() => { if (!locked) clickOption(option.ref); }}
  onKeyDown={(e) => {
    if (locked || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    clickOption(option.ref);
  }}
  // ...
>
```

The drop handler checks that the dragged text is one of the board's option refs, and does nothing on a
locked board.

### 3.9 The header and the navigation

`PlayerHeader`:

- **✕** leaves the player. During the exam it asks first ("Leave the exam? The timer of this page keeps
  running..."). Where it goes: see [data-flow.md](data-flow.md#5-where--goes-lesson-historyts).
- **Progress bar** by **seconds**, not by page count: `done / total` of the outline's page durations. A
  long dialogue page counts more than a short gap.
- **Header score**: the practice points as a share of 100, weighted by the practice weight (35) when
  the lesson has an exam. The exam never moves it during the lesson.

```ts
// L/play/player.tsx
const practiceWeight = hasExam ? lessons.player.POLICY.practiceWeight : 100;
earned: practice.possible === 0 ? 0
  : Math.round((10 * practiceWeight * practice.earned) / practice.possible) / 10,
```

`LessonNavigation` draws the sidebar timeline (the outline's points, then "Final exam") and, on phones,
a strip of numbered markers with a tooltip. `lessonPoints` maps each page to its point: a presentation
page is a point; consecutive practice pages of the same step are one point. During the exam the sidebar
shows the exam pages instead ("Exam page 1", "2 questions · 120 s").

### 3.10 The results page

A server page. It shows the saved results (from `read.attempt.results`), redirects to the lesson page
when there are none.

- `ResultsReview` draws a sidebar of parts (Final exam first, then the exam parts if split, then each
  scored practice step) and one panel per part.
- The parts are **links** `#part-1`, `#part-2`... The selected part comes from the fragment:

```ts
// lib/lesson/result-part.ts
export function resultPart(hash: string, count: number, fallback: number): number {
  const match = /^#part-([1-9]\d*)$/.exec(hash);
  if (match === null) return fallback;
  const index = Number(match[1]) - 1;
  return Number.isSafeInteger(index) && index >= 0 && index < count ? index : fallback;
}
```

- The hash is read with `useSyncExternalStore` (subscribe to `hashchange`; on the server it is `''`).
  Without JavaScript, CSS `:target` shows the part. Deep links, reload, Back and Forward all work.
- Colours follow the percentage: `resultScoreTone` gives `score-excellent` (≥ 90), `score-passed`
  (≥ 70), `score-partial` (≥ 50), else `score-low`.
- Each row (`ResultRow`): an icon, the prompt (a gap as `before ___ after`), "Your answer" (with the
  wrong letters underlined for a half point), "Correct answer", the points (one decimal at most: 7.5,
  12), and the explanation. A gender row (`GenderRow`) is "cahier: ~~Feminine~~ → Masculine".

---

## 4. Diagrams

### 4.1 Files and dependencies

```mermaid
flowchart TD
  subgraph server["Server Components"]
    LP["lessons/[id]/page.tsx"]
    PP["play/page.tsx"]
    RP["results/page.tsx"]
  end
  subgraph client["Client Components"]
    LA["lesson-actions.tsx<br/>LessonActions, RetakeLesson, FreshOnReturn"]
    PL["play/player.tsx<br/>LessonPlayer, PlayerHeader"]
    ET["play/exam-timer.tsx"]
    RR["results-review.tsx"]
    NAV["navigation.tsx"]
    REG["kinds/index.ts (registry)"]
    CTRL["controls.tsx, board.tsx, units.tsx"]
  end
  subgraph lib["apps/web/lib"]
    LL["lesson.ts<br/>loadLesson"]
    LC["lesson-client.ts<br/>routes, tab memory, drafts"]
    LH["lesson-history.ts"]
  end
  API[("API /attempt (Anaïs, #190)")]
  LP --> LL
  PP --> LL
  RP --> LL
  LL --> API
  LP --> LA
  PP --> PL
  RP --> RR
  LA --> LC
  PL --> LC
  PL --> LH
  PL --> ET
  PL --> NAV
  PL --> REG
  REG --> CTRL
  LC --> API
```

### 4.2 From the lesson page to the first page

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next.js server
  participant A as API
  B->>N: GET /learn/fr/lessons/fr-subject-pronouns
  N->>A: GET .../attempt and GET .../lessons/fr-subject-pronouns
  A-->>N: outline + attempt null, card
  N-->>B: lesson page, button "Start the lesson"
  B->>A: POST .../attempt { locale: "en" }
  A-->>B: AttemptView (page 0)
  B->>B: rememberAttempt, router.push(/play)
  B->>N: GET .../play
  N->>A: GET .../attempt
  A-->>N: outline + attempt (page 0)
  N-->>B: player HTML for page 0
  B->>B: hydration: newerAttempt, loadDrafts
```

### 4.3 What the lesson page offers

```mermaid
flowchart TD
  A["loadLesson"] --> P{"playable(kind)?"}
  P -->|"no"| CS["Coming soon<br/>(+ See your results if finished)"]
  P -->|"yes"| S{"lessonStage(attempt)"}
  S -->|"new"| ST["button Start the lesson"]
  S -->|"running"| RS["link Resume the lesson"]
  S -->|"exam"| RE["link Resume the exam + warning"]
  S -->|"finished"| FI["link See your results + Retake (confirm)"]
```

More diagrams (a Check, the page states, Back and Forward) are in [data-flow.md](data-flow.md).

---

## 5. A concrete example, step by step

The e2e test lesson `fr-subject-pronouns`, a learner with an English interface.

1. The learner opens `/en/learn/fr/lessons/fr-subject-pronouns`. `loadLesson` reads the card and the
   attempt (none yet). The page shows the grammar sections and **Start the lesson**. (`NewVerbs`, grammar's start
   field, draws nothing here: this brief has no new verbs.)
2. Click: `POST .../attempt { locale: 'en' }`. The answer is an `AttemptView` at page 0. The tab
   remembers it, and the router pushes `/play`.
3. The play route reads the attempt again and renders the player at page 0, an explanation. The button
   says **Continue**. Click: the page is posted with no answers; the server moves the cursor to page 1.
4. Page 2 is the gap choice "Anna est canadienne et ___ habite à Montréal." The grammar renderer draws a
   `ChoiceControl` with four options (`il`, `elle`, `tu`, `je`), each with its ref. The button is
   **Check**.
5. The learner picks `elle`. `onAnswer(unitRef, { option: refOfElle })` puts it in `drafts`, and an
   effect saves the drafts in `localStorage` under `ft.lesson.drafts.fr.fr-subject-pronouns.<attemptId>`.
6. Check: `post()` sends only this page's refs. The server answers `{ feedback: [...], attempt }` with
   `outcome: 'fully_correct'`.
7. `grammar_gap_choice` skips its feedback when right (`typeSkipsFeedbackWhenRight`), and every answer
   is right, so: green flash for 700 ms (no matching board, so no slide delay), then the next page. A
   screen reader hears "All correct".
8. If the answer had been `il`: the page shows the feedback (`elle` green, `il` red, the explanation),
   the button becomes **Continue**, and the header score already counts the page.
9. Later, the exam pages show **Next** and the countdown. The last one says **Finish the exam**. Its
   answer has `current: null`: the drafts are cleared, and the router **replaces** `/play` with
   `/results`, so Back from the results goes to the lesson page.

---

## 6. Tests

```bash
pnpm --filter @ft/web test        # vitest: lib/*.test.ts
pnpm --filter @ft/e2e run test:e2e tests/lesson.spec.ts tests/lesson-regressions.spec.ts   # needs the stack (make up)
make test-e2e                     # the whole browser suite, see e2e-browsers/
```

| Test | What it checks |
| --- | --- |
| [lib/lesson/lesson.test.ts](../../../../apps/web/lib/lesson/lesson.test.ts) | `loadLesson`: card + attempt; 404 for a bad language, id or lesson not ready; onboarding without a level; `/login` when signed out; throws when the API is away. `lessonStage`, `lessonPaths`. |
| [lib/lesson/lesson-client.test.ts](../../../../apps/web/lib/lesson/lesson-client.test.ts) | The routes; a view with a key in it is refused; the tab memory; the drafts (sweep, bad data, no storage). |
| [lib/lesson/history.test.ts](../../../../apps/web/lib/lesson/history.test.ts) | ✕ goes back only when the player was opened from the lesson page. |
| [lib/lesson/navigation.test.ts](../../../../apps/web/lib/lesson/navigation.test.ts) | Consecutive practice pages are one point; one colour per section. |
| [lib/lesson/result-part.test.ts](../../../../apps/web/lib/lesson/result-part.test.ts), [lib/lesson/result-score-tone.test.ts](../../../../apps/web/lib/lesson/result-score-tone.test.ts), [lib/i18n/localized.test.ts](../../../../apps/web/lib/i18n/localized.test.ts) | The small helpers. |
| [e2e/tests/lesson.spec.ts](../../../../e2e/tests/lesson.spec.ts) | A grammar lesson from the lesson page to the results (and they stay after reloads), retake; place kept through reloads, Back and Forward; a second tab gets a 409 and catches up; the countdown at zero posts the drafts (Playwright's fake clock); "time ran out while you were away" (Chromium only, it waits a real exam page); every French A1 grammar, vocabulary and functions lesson plays to its results. |
| [e2e/tests/lesson-regressions.spec.ts](../../../../e2e/tests/lesson-regressions.spec.ts) | An old exam refresh cannot rewind a submitted page; result fragments with and without JavaScript; matching curves on phones; corrections beside typed answers; yellow feedback waits for Continue, green goes on; a retake found through a 409 restores its own drafts. |

`lesson-play.ts` builds the plan from `content/` with `buildPlan` (the shared core), so the test knows
the right answers, then types and clicks them through the page like a learner. The console guard
(part 2) fails the test on any browser error.

---

## 7. Concepts to be able to explain

- **Thin client, authoritative server**: the browser shows and collects; the server scores and locks.
- **Server vs Client Components**, and why the three `page.tsx` are server and the player is client.
- **Hydration**: why some work waits for `useEffect` (localStorage, the tab memory, the exam re-read).
- **`force-dynamic`** and React `cache()` per request.
- **The router cache** and why Back can show an old page (see data-flow.md).
- **Registry pattern** on the web side, mirroring the kind modules on the server.
- **Controlled components**: controls without state, value in, change out.
- **Accessibility**: radio groups with roving tabindex, `<dialog>`, focus on the new heading, `role="status"`
  announcements, `lang` attributes on course-language text.
- **Progressive enhancement**: Resume and results parts are links and work without JavaScript.

---

## 8. Possible questions at the defence

**Q: Why does the browser never score?**
A: Anyone can change the JavaScript in their browser. If the browser scored, a learner could send a
perfect score. The server has the plan and the answers; the browser only gets page views without keys.

**Q: Why is the page number not in the URL?**
A: The attempt only moves forward, and the server owns it. One URL for the player means a reload, a
second tab or another device always show the real page. A page number in the URL could be edited to go
back.

**Q: Why are the three pages Server Components?**
A: They need the session cookie and the API, and they render the first HTML quickly, without JavaScript.
Only the parts with clicks (the button, the player) are Client Components.

**Q: What happens if two tabs play the same lesson?**
A: The second tab posts an old page index. The server answers 409. The player reads the attempt again
and shows the real page with a message. Playwright tests this.

**Q: How do you stop a double-click from sending the next page blank?**
A: The button ignores clicks with `event.detail > 1`. A keyboard press has `detail` 0, so it still
works. Also `sent` remembers the page index a post is running for, so the timer and a click cannot both
send.

**Q: Why are the drafts in `localStorage` and not on the server?**
A: They are not answers yet. Keeping them in the browser makes a reload keep what was typed, without a
request per key press. They are keyed by attempt id and swept when another attempt of the lesson loads.

**Q: Why did you write a `div` with `role="button"` in the board?**
A: Firefox never starts a drag from a `<button>`. The `div` is draggable, has `tabIndex` and handles
Enter and Space, so the keyboard can do everything the mouse does.

**Q: How does a new kind add its items on screen?**
A: It adds one entry in `KINDS` in `components/lesson/kinds/index.ts`: its renderers by item type and
its start fields. The player is not changed. That is how #197 and #203 added their kinds.

**Q: Why is the progress bar by seconds and not by pages?**
A: Pages differ a lot: a dialogue can take two minutes, a gap fifteen seconds. Seconds from the outline
show the real share of the lesson done.

**Q: Why does finishing replace the URL instead of pushing?**
A: So Back from the results goes to the lesson page, not to a player with no page left.

**Q: How do the results work without JavaScript?**
A: Each part is a link to `#part-n` and a panel with that id. CSS `:target` shows the selected panel.
With JavaScript, `useSyncExternalStore` follows the hash for the sidebar state.
