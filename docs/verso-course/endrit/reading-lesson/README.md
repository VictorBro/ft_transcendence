# The reading lesson in the browser: `kinds/reading.tsx`

> PR involved: **#203** "feat(web): #148 the reading lesson" (squash `0778fce`). The 12 original commits of the PR (`refs/pr/203`) are all under my name (VYAntares).
> **Mine** (created in #203): [reading.tsx](../../../../apps/web/components/lesson/kinds/reading.tsx), [reading.test.tsx](../../../../apps/web/components/lesson/kinds/reading.test.tsx), [reading-start.tsx](../../../../apps/web/components/lesson/kinds/reading-start.tsx), [lib/lesson/reading.ts](../../../../apps/web/lib/lesson/reading.ts), [lib/lesson/reading.test.ts](../../../../apps/web/lib/lesson/reading.test.ts), [countdown.tsx](../../../../apps/web/components/lesson/countdown.tsx), [lib/utils/clock.ts](../../../../apps/web/lib/utils/clock.ts).
> **Not mine, touched by me in #203**: **Bastian**'s lesson player (bastian-schnitzler, #192 and #197): [player.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/player.tsx), [exam-timer.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/exam-timer.tsx), [controls.tsx](../../../../apps/web/components/lesson/controls.tsx), [kinds/index.ts](../../../../apps/web/components/lesson/kinds/index.ts), [lesson.css](../../../../apps/web/app/lesson.css); and the player's shared core, also by Bastian (#174): [player/kinds/reading.ts](../../../../packages/shared/src/lessons/player/kinds/reading.ts), [kind.ts](../../../../packages/shared/src/lessons/player/kinds/kind.ts), [view.ts](../../../../packages/shared/src/lessons/player/view.ts).
> **Explained elsewhere**: the schema and validation of reading lessons (`schemas/reading.ts`, `validation/reading.ts`, `domain/readingLesson.ts`, mine, #142): [../shared-lessons/schemas.md](../shared-lessons/schemas.md), [../shared-lessons/validation.md](../shared-lessons/validation.md), [../shared-lessons/domain.md](../shared-lessons/domain.md). The Playwright tests of #203: [../e2e-roadmap/README.md](../e2e-roadmap/README.md). The whole player (in English): [docs/web/07-lesson-player.md](../../../web/07-lesson-player.md).

## 1. What it is for

We have 4 types of lessons: vocabulary, grammar, functions, reading. Bastian wrote the **lesson player**: the page that plays a lesson, page after page. It could play the first three types. Not reading: a reading lesson could not start.

**#203 adds reading.** A reading lesson has 5 steps:

| Step | What the learner sees |
|---|---|
| `flashcards` | cards to flip: the meaning on the front, the key word on the back |
| `matching` | match each key word to its meaning |
| `skim` | the text with a countdown, then a question **from memory** |
| `detail` / `structure` | the text **next to** the questions (multiple choice, true/false, putting sentences back in order) |
| `exam` | the timed exam, on a **second** text |

The hard part is the **skim**. The text stays on screen for a few seconds (45 in the example). Then it disappears, and the question opens. You answer from memory. And if you reload the page, you must not get time back, or see the text again.

**The idea that makes it simple**: Bastian's player never asks "what type of lesson is this?". It has a **directory**: for each type of block, the component that knows how to draw it. I wrote the reading components and added them to the directory. I changed almost nothing in his code.

### Technical words

| Word | Simple explanation |
|---|---|
| **React component** | A function that receives data and returns a piece of the page. |
| **Client component** (`'use client'`) | A component that also runs in the browser. So it can react to clicks and have state. |
| **Hydration** | The server first sends a "frozen" HTML page. Then React hooks into it in the browser and brings it to life. Like a model you plug into the mains. |
| **Hook** | A React function named `use…` that gives the component a power. `useState`: a value that changes. `useEffect`: code run after rendering, in the browser. `useRef`: a small box that keeps a value without redrawing. |
| **Item** | A block of a page (a text, a question…). |
| **Renderer** | The component that draws one type of item. |
| **`hold`** | A function given by the player: "block the Check button". |
| **`keep`** | A function given by the player: "keep this small value in the browser". |
| **`localStorage`** | A small notebook in the browser, key → text, that survives a reload. |
| **Screen reader** | Software that reads the page aloud for blind people. The `role` and `aria-…` attributes give it information. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [kinds/reading.tsx](../../../../apps/web/components/lesson/kinds/reading.tsx) | The 7 reading components (`readingRenderers`) | me (#203) |
| [kinds/reading-start.tsx](../../../../apps/web/components/lesson/kinds/reading-start.tsx) | `KeyWords`: the "5 key words" line on the intro page | me (#203) |
| [lib/lesson/reading.ts](../../../../apps/web/lib/lesson/reading.ts) | The logic with no display: find the key words in the text, compute the countdown | me (#203) |
| [countdown.tsx](../../../../apps/web/components/lesson/countdown.tsx) | `Countdown`: the timer box, for the skim **and** the exam | me (#203) |
| [lib/utils/clock.ts](../../../../apps/web/lib/utils/clock.ts) | `clock(45)` → `0:45` | me (#203) |
| [lib/lesson/reading.test.ts](../../../../apps/web/lib/lesson/reading.test.ts), [kinds/reading.test.tsx](../../../../apps/web/components/lesson/kinds/reading.test.tsx) | The tests | me (#203) |
| [kinds/index.ts](../../../../apps/web/components/lesson/kinds/index.ts) | The directory of lesson types. I added the `reading` line. | Bastian (#192) |
| [controls.tsx](../../../../apps/web/components/lesson/controls.tsx) | The answer buttons. I added `useOrderFocus` and the `labelledBy` option. | Bastian (#192) |
| [exam-timer.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/exam-timer.tsx) | The exam timer. It now uses my `Countdown` box. | Bastian (#192) |
| [player.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/player.tsx) | The player. A single line changed (`reading_keyword_matching` in `SLIDING_ITEMS`). | Bastian (#192, #197) |
| [lib/lesson/lesson-client.ts](../../../../apps/web/lib/lesson/lesson-client.ts) | `loadKept` / `saveKept`: what is behind `keep`. I only use it. | Bastian (#192) |
| [lesson.css](../../../../apps/web/app/lesson.css) | The styles. I added the "Reading (#148)" block at the end. | Bastian (#192) |
| [player/kinds/reading.ts](../../../../packages/shared/src/lessons/player/kinds/reading.ts) | Reading in the shared core. I changed `start` (the number of key words). | Bastian (#174) |
| [kind.ts](../../../../packages/shared/src/lessons/player/kinds/kind.ts), [view.ts](../../../../packages/shared/src/lessons/player/view.ts) | The data shapes sent to the browser. I only changed comments. | Bastian (#174) |

### Diagram of the files and dependencies

```mermaid
flowchart LR
  subgraph BASTIAN["Bastian's player"]
    PLAYER["player.tsx (hold, keep)"]
    REG["kinds/index.ts (directory)"]
    EXAM["exam-timer.tsx"]
    CTRL["controls.tsx"]
    LC["lesson-client.ts (localStorage)"]
    SHARED["shared core: kinds/reading.ts, view.ts"]
  end
  subgraph MOI["My files (#203)"]
    READ["kinds/reading.tsx"]
    START["reading-start.tsx (KeyWords)"]
    LIB["lib/lesson/reading.ts"]
    CD["countdown.tsx"]
    CLK["lib/utils/clock.ts"]
  end
  PLAYER -->|"looks up the component"| REG
  REG --> READ
  REG --> START
  READ --> LIB
  READ --> CD
  READ --> CTRL
  EXAM --> CD
  CD --> CLK
  PLAYER -->|"keep"| LC
  SHARED -->|"pages and number of key words"| PLAYER
```

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what is cut, and the comments are explanations added here. The exact code is in the linked file.

### 3.1 Plugging into Bastian's player

**In simple words.** The player receives a page. For each block, it looks at its type (`reading_document`, `reading_choice`…) and looks up the component in the directory. I added my components to that directory.

Bastian's player ([player.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/play/player.tsx)):

```tsx
const Renderer = ITEM_RENDERERS[item.type] as React.ComponentType<ItemProps> | undefined;
// ...
return <Renderer item={item} {...props} />;
```

My line in the directory ([kinds/index.ts](../../../../apps/web/components/lesson/kinds/index.ts)):

```ts
{ kind: 'reading', renderers: readingRenderers, startFields: [KeyWords] },
```

And the list of my components ([reading.tsx](../../../../apps/web/components/lesson/kinds/reading.tsx)):

```tsx
export const readingRenderers: ItemRenderers = {
  reading_flashcards: ReadingFlashcards,
  reading_keyword_matching: KeywordMatching,
  reading_document: ReadingDocument,
  reading_skim_choice: SkimChoice,
  // ...
};
```

With this line, `playable('reading')` becomes true: the lesson can start. The server already knew how to play reading (the shared core). It did not change.

### 3.2 The intro page: only "5 key words"

**In simple words.** Before starting, the lesson has an intro page. For reading, I show the number of key words. Nothing else.

**Why nothing else?** At first, I also showed the lesson's "situation". Then I saw that it **gave away the answer** to the skim question. Example: in `fr-reading-a-travel-blog`, the situation says that Camille is writing "pour raconter ses trois jours à Marseille". And the correct skim answer is "Pour raconter ses trois jours à Marseille". So I removed it (commit `42b7510a`). The genre (text message, blog…) is not shown either, for the same reason.

In the shared core ([player/kinds/reading.ts](../../../../packages/shared/src/lessons/player/kinds/reading.ts)):

```ts
start: (brief) => ({ words: brief.keywords.length }),
```

### 3.3 Highlighting the key words: `markKeywords`

**In simple words.** The text arrives in paragraphs, with the list of key words. They have to be highlighted. `markKeywords` splits a paragraph into pieces: "normal text" or "key word". Three rules:

1. Every time the word appears ("avant" twice → two highlights).
2. Longest first: "on se voit" wins over "on".
3. Whole words only: "avant" is not highlighted in "aup**avant**".

```ts
const WORD_CHAR = /[\p{L}\p{N}]/u; // a letter (é, ß, ü…) or a digit

export function markKeywords(paragraph: string, highlights: readonly string[]): Segment[] {
  const marks = [...new Set(highlights.filter((h) => h.trim() !== ''))].sort(
    (a, b) => b.length - a.length,   // longest first
  );
  // ... for each word: every position found with indexOf,
  // kept only if it is a whole word and does not overlap another one
}
```

The search is case-sensitive: "Après" does not highlight "après-midi". The `DocumentText` component then puts each key word in a `<mark>` tag. We never inject raw HTML: React treats the text as text.

### 3.4 The skim countdown: a deadline

**In simple words.** We do not count "45 seconds left". We write down the **end time**: "the skim ends at 14:05:30". At any moment, time left = end time − now. Like a kitchen timer set to a precise time: if you leave the room and come back, it has not fallen behind.

Why? Two reasons:
- A hidden tab slows down its timers. With a deadline, the display catches up on its own.
- After a reload, we find the same deadline. The time does not start again from zero.

The skim has two phases: `reading` (you read, with a deadline) and `question` (the text is put away).

```ts
export type SkimState = { phase: 'reading'; deadline: number } | { phase: 'question' };
```

This state is kept in the browser, with `keep`, as a short string: `"reading:1045000"` or `"question"`. On load, `readSkim` reads this string back:

```ts
export function readSkim(kept: string | null, now: number, seconds: number): SkimState {
  if (kept === 'question') return { phase: 'question' };
  // ... otherwise we read the deadline back, or create one: now + seconds * 1000
  // A deadline too far away was not written by us: we start over.
  return deadline <= now ? { phase: 'question' } : { phase: 'reading', deadline };
}
```

The server does not keep this deadline (this is stated in #203). It is **this browser's** timer. The **exam** timer, on the other hand, comes from the server.

### 3.5 The skim component: `SkimDocument`

**In simple words.** This component does four things:

1. **It waits for hydration.** The server knows neither the browser's time nor its `localStorage`. So at first the state is `null`, and the text is not shown.
2. **It starts the timer.** Every 250 ms, it reads the time again. At zero, it puts the text away.
3. **It blocks the Check button** while you are reading (`hold`).
4. **It moves the focus** to the question when the text disappears.

```tsx
const [state, setState] = useState<SkimState | null>(null); // null before hydration

// 1. After hydration: we read the kept state back, or create one.
useEffect(() => {
  const at = Date.now();
  const kept = readSkim(keep.load(SKIM_KEY), at, seconds);
  keep.save(SKIM_KEY, skimValue(kept));
  setState(kept);
  // ...
}, [keep, seconds]);

// 2. The timer: every 250 ms.
const tick = () => {
  // ...
  if (secondsLeft(deadline, at) === 0) timeUp();
};

// 3. Check blocked while reading.
hold('skim', reading && feedback === null ? { kind: 'block' } : null);
```

When the time is up, or when the learner clicks "I've finished reading", the `open` function makes the switch:

```tsx
function open(byHand: boolean) {
  const next: SkimState = { phase: 'question' };
  keep.save(SKIM_KEY, skimValue(next)); // a reload will not show the text again
  // ... decides whether the focus should go to the question
  setState(next);
}
```

**The focus.** The focus is "the active element" of the page, the one that receives the keyboard. If the clicked button disappears, the focus falls to the very top of the page. A keyboard user would be lost. So we put it on the "Answer from memory" heading. With the timer, we only do this if the focus was inside the lesson: if it is in a menu, we do not steal it.

**`useEffectEvent`** (a React 19 hook): it lets the timer call `open` without restarting the timer on every new render.

Depending on the state, the page shows four different things: see diagram 4.2.

**Why nothing before hydration?** Otherwise, after a reload once the skim is over, the server would have shown the whole text for a moment. This was a remark from Victor in review (commit `c2007535`).

### 3.6 Hiding the question while reading: a CSS rule

**In simple words.** The text and the question are two separate blocks. The player draws them one after the other. They do not talk to each other. How do you hide the question while the text is open?

With CSS. The text carries a `data-skim="reading"` label while reading. The rule says: "if the page contains this label, hide the question".

```css
.lesson-items:has([data-skim='reading']) .reading-skim-question {
  display: none;
}
```

`:has()` means "a parent that contains…". When the text changes its label (`data-skim="question"`), the question appears. No need to touch Bastian's player.

### 3.7 The questions and the feedback

**In simple words.** Each question reuses Bastian's choice control (`ChoiceControl`). After "Check", a note (`ReadingNote`) says "Correct", or "Incorrect" with: the correct answer in green, the learner's answer struck through in red, and the explanation.

For a screen reader, colours say nothing. So we add invisible text "Correct answer:" and "Your answer:":

```tsx
<p className="font-semibold text-green-400">
  <span className="sr-only">{t('correctAnswer')}: </span>
  <span lang={lang}>{feedback.answer}</span>
</p>
```

`sr-only` = "only for the screen reader" (hidden on screen).

### 3.8 Putting sentences back in order

**In simple words.** You click a sentence: it moves from "Pieces to place" to "Your order", or the other way round. So the clicked button disappears, and the focus would be lost. I wrote the `useOrderFocus` hook in [controls.tsx](../../../../apps/web/components/lesson/controls.tsx): after the click, it puts the focus on the neighbouring sentence. Bastian now also uses it for his word order (`OrderControl`).

```ts
// Before the change: we note where the piece comes from.
focus.moved('placed', n);
// After rendering: focus on the piece at the same position, otherwise the last one.
(same[Math.min(move.index, same.length - 1)] ?? other.at(-1))?.focus();
```

### 3.9 A single timer box: `Countdown`

**In simple words.** The exam already had a timer (Bastian). The skim needed one too. Rather than copying, I pulled the box out into `Countdown`. Both use it. The box turns red in the last 10 seconds.

I used the occasion to fix the screen reader: before, it read "Time left" without the time. Now it reads "Time left: 0:45".

```tsx
<span role="timer" aria-label={`${label}: ${clock(seconds)}`}>
  {clock(seconds)}
</span>
```

And the exam is down to one line:

```tsx
return <Countdown label={t('timeLeft')} seconds={seconds} total={limitS} testId="time-left" />;
```

### 3.10 The text next to the questions

**In simple words.** On a wide enough screen, the text is on the left and the questions on the right. The text stays stuck at the top when you scroll. On a phone, everything is stacked.

We use a **container query**: a CSS rule that looks at the width of a block (here the lesson card), not the width of the screen.

```css
@container reading-task (min-width: 634px) {
  .lesson-items > .reading-doc-slot.is-side {
    position: sticky;  /* stays stuck at the top */
    float: left;
    width: calc(53% - 16px);
    /* ... */
  }
}
```

**Why 634 px?** The mockups switch to "side by side" at 700 px. The card has 66 px of margins and borders: 700 − 66 = 634.

## 4. The execution path

### 4.1 Sequence: the skim page

```mermaid
sequenceDiagram
  autonumber
  participant API as API
  participant P as Player (Bastian)
  participant SD as SkimDocument (me)
  participant LS as localStorage (keep)
  participant CSS as lesson.css

  API-->>P: skim page: the text (45 s) + the question
  P->>SD: draws the text
  SD-->>CSS: empty HTML, label data-skim=reading
  CSS->>CSS: question hidden
  Note over SD: hydration
  SD->>LS: read reading:skim back
  LS-->>SD: nothing (first visit)
  SD->>SD: deadline = now + 45 s
  SD->>LS: keep "reading:deadline"
  SD->>P: hold: Check blocked
  loop every 250 ms
    SD->>SD: time left = deadline - now
  end
  alt click on I've finished reading
    SD->>SD: open(true)
  else time at zero
    SD->>SD: open(false)
  end
  SD->>LS: keep "question"
  SD-->>CSS: label data-skim=question
  CSS->>CSS: the question appears
  SD->>P: Check unblocked
  P->>API: Check
  API-->>P: feedback
  P->>SD: the text comes back above the note
```

### 4.2 Decision: what does `SkimDocument` draw?

```mermaid
flowchart TD
  A["SkimDocument"] --> B{"Before hydration?"}
  B -->|"yes"| E["None of the text. Question hidden, Check blocked."]
  B -->|"no"| C{"Page already checked?"}
  C -->|"yes"| F["The text comes back, above the note"]
  C -->|"no"| D{"Question phase?"}
  D -->|"yes"| G["Text put away: the question shows"]
  D -->|"no"| H["Timer + I've finished reading button + text"]
```

### 4.3 Decision: after a reload (`readSkim`)

```mermaid
flowchart TD
  K["Value kept in the browser"] --> Q{"Is it 'question'?"}
  Q -->|"yes"| Q1["Question phase: the text does not come back"]
  Q -->|"no"| M{"A valid deadline?"}
  M -->|"no (nothing, or odd)"| N["New deadline: now + seconds"]
  M -->|"yes"| P{"Already past?"}
  P -->|"yes"| Q1
  P -->|"no"| R["Reading phase: the same countdown carries on"]
  N --> R
```

## 5. A concrete example, step by step

The sample lesson **`fr-reading-a-text-message`** ("Reading a text message"): [brief](../../../../packages/shared/test/fixtures/samples/briefs/fr-reading-a-text-message.json) and [content](../../../../packages/shared/test/fixtures/samples/lessons/fr-reading-a-text-message.json). This is the one the test plays.

**Intro.** 5 key words: `samedi`, `on se voit`, `la gare`, `avant`, `après`. The page shows "5 key words". Nothing about Léa, nothing about "text message".

**The skim.** The text is a text message from Léa (`Jeudi 18:42`). One paragraph: "Samedi soir, on mange chez moi avec Paul. On fait des crêpes ! Mais avant, on se voit à 15 h au café de la gare ? Après le café, on va au cinéma à 17 h." Duration: **45 s**.

1. The server sends the page without the text. The question "Pourquoi Léa écrit-elle à Tom ?" is there, but hidden by the CSS.
2. Hydration. Say it is `1 000 000` ms (the value in the tests). Deadline: `1 045 000`. The browser keeps `"reading:1045000"`.
3. The timer shows `0:45`. The screen reader reads "Time to skim: 0:45".
4. The key words are highlighted 6 times: `samedi`, `avant` (twice), `on se voit`, `la gare`, `Après`. "Samedi soir" is not highlighted: capital letter.
5. The learner reloads at `1 035 000`. We read `"reading:1045000"` back. **10 s** are left, not 45. The box is red.
6. At `1 045 000`, the time is at zero. The text disappears, the browser keeps `"question"`, the focus goes to "Answer from memory", Check is unblocked.
7. They reload again: the value is `"question"`. The text does not come back.
8. They answer and click Check. The text comes back above, with the "Correct" note.

**Next.** The detail questions next to the same text, then the sentence order, then the exam on a second text message (from Paul, `Vendredi 9:15`), with no highlighted words.

## 6. The tests

| File | What it checks |
|---|---|
| [lib/lesson/reading.test.ts](../../../../apps/web/lib/lesson/reading.test.ts) (12 tests) | The `markKeywords` rules (every occurrence, longest first, whole word). The countdown: new, kept after a reload, over, odd value → start over. And `clock`. |
| [kinds/reading.test.tsx](../../../../apps/web/components/lesson/kinds/reading.test.tsx) (11 tests) | Plays the whole "Reading a text message" lesson on the real shared core, all right (Score 100) then all wrong (Score 0). Checks the HTML of each page: "5 key words" without the situation, the skim empty before hydration, the `0:45` timer, the 6 highlights, the "Correct answer" / "Your answer" notes, the exam text only at the exam. |
| [player/outline.test.ts](../../../../packages/shared/src/lessons/player/outline.test.ts) (Bastian, touched by me) | The intro gives the number of key words, and never the situation or the genre. |
| Playwright tests | See [../e2e-roadmap/README.md](../e2e-roadmap/README.md). |

The component test turns the components into HTML with `renderToStaticMarkup`, with no browser. **Limit**: no effects, no CSS. So it only sees the "before hydration" skim. That is why I export `SkimOpen` (the open skim) to test it separately, and why Playwright checks the real behaviour.

Commands, from the root:

```bash
pnpm --filter @ft/web test     # all the tests of apps/web
pnpm --filter @ft/shared test  # including outline.test.ts
make test                      # all the unit tests of the repo
```

To run only mine: `cd apps/web && pnpm exec vitest run lib/lesson/reading.test.ts components/lesson/kinds/reading.test.tsx`.

For Vitest to read the `.tsx` tests, #203 added `components/**/*.test.tsx` to [vitest.config.mts](../../../../apps/web/vitest.config.mts).

## 7. The concepts I need to be able to explain

1. **The component directory.** The player looks up a component by block type. Adding reading = adding components, without changing the player.
2. **Server first, then hydration.** Whatever depends on the browser (time, `localStorage`, focus) happens after hydration, in a `useEffect`.
3. **A deadline, not a counter.** Survives hidden tabs and reloads.
4. **Do not trust storage blindly.** An odd value → start over.
5. **Two blocks linked by CSS.** `:has()` hides the question while the text is open.
6. **`hold`.** A block can block the player's Check button.
7. **Logic separate from display.** `lib/lesson/reading.ts` does not use React: easy to test.
8. **Accessibility.** Timer read out with the time, hidden "Correct answer" text, focus moved when a button disappears.
9. **Do not give away the answer.** The intro shows neither the situation nor the genre.

## 8. Possible questions at the oral defence

**Q: What did you change in Bastian's player?**

A: Almost nothing. One line in the directory, one line in `player.tsx`, the exam using my `Countdown` box, and `useOrderFocus` in `controls.tsx`. The rest is in my files.

**Q: Why a deadline and not "seconds left"?**

A: A hidden tab slows down timers, and a reload would reset the counter. With a deadline, we recompute the time left every time.

**Q: Why is the skim timer not on the server, like the exam one?**

A: #203 chose it that way: the server does not keep a deadline for the skim. It is a practice page: what matters is that the text disappears before the question. Keeping it in the browser is enough, without changing the API. *(Reason inferred from the code, the PR does not spell it out.)*

**Q: What happens if you reload during the skim? And after?**

A: During: you get the same deadline back, the time keeps going down. After: the kept value is "question", the text does not come back.

**Q: Why show nothing before hydration?**

A: The server does not know whether the skim is over. If it drew the text, you would see it for a moment after a reload.

**Q: How is the question hidden? Why not shared React state?**

A: With a CSS rule using `:has()`. The two blocks are drawn separately by the player. Shared state would have meant changing the player. CSS is enough, and works even before hydration.

**Q: What stops you from clicking Check without reading?**

A: `hold('skim', { kind: 'block' })`: the player disables Check while the text is open.

**Q: Why not show the situation on the intro page?**

A: It gave away the skim answer. Example: "pour raconter ses trois jours à Marseille".

**Q: How do you highlight the key words?**

A: Every time they appear, longest first, whole words only, with no overlap. React displays the text as text: no HTML injection possible.

**Q: How do you test components without a browser?**

A: I turn them into HTML and play the whole lesson on the real shared core. Limit: no effects and no CSS. The real behaviour is checked by Playwright.

**Q: What did you do for accessibility?**

A: The timer is read out with the time. The note has hidden "Correct answer" text. Each choice group is named by its question. The focus is moved when a button disappears. Several points came from Victor's review.
