# How the player talks to the server: `lesson-client.ts`, `lesson-history.ts`, the player's moves

> Part of [lesson-player-web](README.md). PR **#192**.
> Files: [lesson-client.ts](../../../../apps/web/lib/lesson/lesson-client.ts),
> [lesson-cursor.ts](../../../../apps/web/lib/lesson/cursor.ts),
> [lesson-history.ts](../../../../apps/web/lib/lesson/history.ts),
> [lesson-actions.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/lesson-actions.tsx)
> (`FreshOnReturn`),
> [player.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/play/player.tsx)
> and [exam-timer.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/lessons/%5Bid%5D/play/exam-timer.tsx).
> All mine. The routes on the server are **Anaïs's** (#190); `clientGet` and `clientPost` are mine
> from #57 (part 7, API client).

---

## 1. What it is for

The server owns the attempt. But the browser has its own problems:

- **Back and Forward** show pages from the router cache, as they were first rendered. A lesson page
  from the cache can say "Start" when the attempt is already at page 5.
- **A reload** must keep what was typed but not sent.
- **Two tabs**, or a phone and a laptop, can play the same lesson.
- **The exam countdown** runs in the browser, but the server decides. A hidden tab gets its timers
  slowed down.

These files solve each of those, without ever letting the browser decide a score.

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Cursor** | Where the attempt is: its id and the current page index (`null` once finished). |
| **Tab memory** | A `Map` in the JavaScript of this tab. It is lost on reload, kept across Back and Forward. |
| **Stale** | Older than what we know. A stale page shows an older cursor. |
| **409 Conflict** | The HTTP status the server sends when the posted page is not the current one. |
| **`router.refresh()`** | Asks Next.js to render the current page again on the server. |
| **`history.state`** | An object stored with each browser history entry. It survives reload and Forward. |
| **Deadline** | The moment an exam page closes, as a timestamp. |
| **`useEffectEvent`** | A React hook: a function that always sees the latest props, but does not restart the effect. |
| **Fake clock** | Playwright's `page.clock`: moves the tab's time forward without waiting. |

---

## 2. The three routes

```ts
// lib/lesson/lesson-client.ts
function attemptPath(lang: Language, id: string) {
  return `/api/courses/${lang}/lessons/${id}/attempt`;
}

export function startAttempt(lang, id, locale) {          // POST .../attempt { locale }
  return clientPost(P.AttemptViewSchema, attemptPath(lang, id), { locale });
}
export function readAttempt(lang, id) {                   // GET .../attempt
  return clientGet(P.AttemptReadSchema, attemptPath(lang, id));
}
export function submitPage(lang, id, index, attemptId, answers) {   // POST .../attempt/pages/:index
  return clientPost(P.PageResultSchema, `${attemptPath(lang, id)}/pages/${index}`, { attemptId, answers });
}
```

- `startAttempt` starts, resumes, or (after the results) retakes. The `locale` decides the mother tongue
  of the plan (part 3).
- `submitPage` sends the **page index** and the **attempt id**. The server refuses with 409 when either
  is not the current one. That is how a second tab finds out.
- Each answer is parsed with the strict Zod schema of `view.ts`. If the server ever sent a key, the
  parse would fail: a test checks "rejects a view with a key in it".
- The result is an `ApiResult`: `{ ok: true, data }` or `{ ok: false, code, status }`. No exceptions to
  catch in the player.

---

## 3. A Check, step by step (`post()` in the player)

In plain words: send only this page's answers, once. Then either show the feedback, or flash green and
go on, or just go on.

```ts
// L/play/player.tsx
async function post(afterZero = false) {
  if (!page || sent.current === page.index) return;   // already sent: a timer and a click cannot both send
  sent.current = page.index;
  const refs = new Set(unitRefs(page));
  const answers = Object.fromEntries(Object.entries(drafts).filter(([ref]) => refs.has(ref)));
  // ...
  const asked = Date.now();
  const result = await submitPage(lang, id, page.index, view.attemptId, answers);
  // ...
  if (!result.ok) {
    sent.current = null;
    if (result.status === 409 || afterZero || timedOut === page.index) return reread(result.code, result.status);
    setError(errorMessage(result.code, result.status));
    return;
  }
  const { feedback, attempt } = result.data;
  rememberAttempt(lang, id, attempt, asked);
  // ... the page is locked on the server: drop its drafts
  if (feedback === null || page.role !== 'practice') { setDrafts(rest); show(attempt, asked); return; }

  setChecked({ feedback: byRef, next: attempt, at: asked });
  const allRight = feedback.every((f) => f.outcome === 'fully_correct');
  const skip = page.items.every((item) => lessons.player.typeSkipsFeedbackWhenRight(item.type));
  if (allRight && skip) {
    const delay = page.items.some((item) => SLIDING_ITEMS.has(item.type)) ? MATCH_SLIDE_MS : 0;
    setFlash(true);
    flashTimer.current = window.setTimeout(() => { /* ... */ show(attempt, asked); }, delay + FLASH_MS);
  }
}
```

| Case | What the learner sees |
| --- | --- |
| Not a practice page (presentation, exam, exam info, discussion) | The next page at once. The exam has **no feedback** until the results. |
| Practice, some answer not fully right | The feedback on the page; the button becomes **Continue**. |
| Practice, all right, and every item type skips its feedback | A green flash (700 ms, after the 1200 ms slide of a matching board, `MATCH_SLIDE_MS`), then the next page. |
| Error 409, or any error after the countdown | `reread`: read the attempt, show the real page, and the message. |
| Other error | The message under the page; the learner can press again. |

`show(next, askedAt)` moves to a new page: it clears `checked`, `flash`, `error`, `holds`, sets
`moved` (so the new heading takes the focus) and scrolls to the top. When `next.current` is `null`
the attempt is over: it clears the drafts and **replaces** the URL with the results.

The flash timer is kept in a ref and cleared when the player unmounts (a #192 fix: a ✕ during the
700 ms no longer moved a page nobody sees).

---

## 4. Back, Forward and `FreshOnReturn`

### 4.1 The problem

The learner starts, plays to page 5, then presses Back. Next.js shows the lesson page **from its
cache**, as it was rendered before the start: "Start the lesson". That is wrong.

### 4.2 The tab memory

Every time the player gets an attempt, it writes it into a `Map` of this tab:

```ts
// lib/lesson/lesson-client.ts
interface Seen { view: AttemptView; at: number }   // at: Date.now() when it was asked for
const seen = new Map<string, Seen>();
export function rememberAttempt(lang, id, view, at = Date.now()) { seen.set(key(lang, id), { view, at }); }
```

### 4.3 Is the page on show older than what this tab saw?

```ts
// lib/lesson/lesson-client.ts
export function isStale(lang: Language, id: string, rendered: Cursor | null): boolean {
  const last = seen.get(key(lang, id));
  if (!last) return false;
  const mine = cursorOf(last.view)!;
  if (rendered === null || rendered.attemptId !== mine.attemptId) return true;
  const position = (index: number | null) => index ?? Infinity;   // finished = the furthest
  return position(rendered.index) < position(mine.index);
}
```

Attempts only move forward, so "older" is simply "a smaller page index of the same attempt".

### 4.4 `FreshOnReturn`

The lesson page and the results page render `<FreshOnReturn cursor={cursorOf(read.attempt)} />`. It
draws nothing. After hydration:

```ts
// L/lesson-actions.tsx
useEffect(() => {
  if (!isStale(lang, id, cursor)) {
    refreshed.current = false;
  } else if (refreshed.current) {
    forgetAttempt(lang, id);     // refreshed once and still different: the server is newer
    refreshed.current = false;
  } else {
    refreshed.current = true;
    router.refresh();            // ask the server for this page again
  }
}, [lang, id, cursor, router]);
```

The second branch handles a **retake on another device**: after a refresh, the server's attempt is
still different from the tab's, so the server is the newer one. The tab forgets its attempt, so the
next visit does not refresh twice again. A page the server just rendered is left alone: no double read.

### 4.5 The player after Forward

Forward to `/play` also comes from the cache, with the attempt of the first render. So after
hydration the player takes the newer of the two:

```ts
// lib/lesson/lesson-client.ts
export function newerAttempt(lang, id, rendered, renderedAt): Seen {
  const last = seen.get(key(lang, id));
  if (!last || last.view.attemptId !== rendered.attemptId) return { view: rendered, at: renderedAt };
  const position = (v: AttemptView) => (v.current === null ? Infinity : v.current.index);
  return position(last.view) >= position(rendered) ? last : { view: rendered, at: renderedAt };
}
```

Another attempt id means a retake: the rendered one wins.

---

## 5. Where ✕ goes (`lesson-history.ts`)

In plain words: ✕ should act like Back when the learner came from the lesson page, and go to the
lesson page otherwise (a direct link, a retake from the results). Going "back" from a direct visit would
leave the site.

```ts
// lib/lesson/history.ts
export function preparePlayerNavigation(playPath: string) {      // before the push to /play
  const lessonPath = playPath.replace(/\/play$/, '');
  pendingSource = window.location.pathname.endsWith(lessonPath) ? window.location.pathname : null;
}
export function recordPlayerOrigin(pagePath: string) {            // in the player, once mounted
  if (pendingSource?.endsWith(pagePath) && window.location.pathname.endsWith(`${pagePath}/play`)) {
    window.history.replaceState({ ...window.history.state, [marker]: pendingSource }, '');
  }
  pendingSource = null;
}
export function playerHasLessonOrigin(pagePath: string): boolean {
  const source: unknown = window.history.state?.[marker];
  return typeof source === 'string' && source.endsWith(pagePath);
}
```

The mark is written into `history.state` of the player entry, so it survives a reload and Forward.
`{ ...window.history.state, ... }` keeps Next.js's own state in that object. Then:

```ts
// L/play/player.tsx (PlayerHeader)
function leave() {
  if (playerHasLessonOrigin(pagePath)) router.back();
  else router.replace(pagePath);
}
```

---

## 6. The drafts

What the learner typed or picked is kept in `localStorage`, so a reload keeps it.

```ts
// lib/lesson/lesson-client.ts
const DRAFTS = 'ft.lesson.drafts.';
// key: ft.lesson.drafts.<lang>.<lessonId>.<attemptId>   value: { "<unit ref>": <answer>, ... }
```

- **Keyed by attempt.** Loading the drafts of one attempt **sweeps** the other keys of the same lesson
  (an attempt left behind, retaken or finished elsewhere). Other lessons are left alone.
- **Checked when read.** Each entry is parsed: a bad ref, a bad answer or broken JSON is dropped.
- **Never required.** Every access is inside `try/catch`: private mode, storage off or full, the page
  still works, the drafts just live in memory.
- **Cleared** when the attempt finishes (`clearDrafts`), and a page's refs are dropped once it is
  locked on the server.
- `loadKept`/`saveKept` keep an item's own note next to the drafts (`<draft key>:<note key>`), for
  example how many lines of an exam dialogue are shown (#197).

In the player, the drafts are saved by an effect, not inside the state updater (a review fix in #192),
and only after they were loaded (`loaded`), so the empty first state never overwrites what was stored.

When the server shows a **different attempt** (a retake found through a 409), `show` loads that
attempt's drafts at the same time as the view, so the save effect can never write the old attempt's
answers under the new key. `lesson-regressions.spec.ts` has a test for it.

---

## 7. The exam countdown

### 7.1 Who decides

The server sets a **deadline** when the learner enters an exam page and refuses late answers after
`deadline + GRACE_MS` (2 s), counting them blank (part 3). The browser's countdown only helps the
learner, and posts the drafts at zero.

### 7.2 The time base

The server sends `remainingMs` with each view. The browser computes its own deadline:

```tsx
// L/play/player.tsx
<ExamTimer deadline={receivedAt + view.remainingMs} ranOut={ranOut} onZero={zero} limitS={...} />
```

`receivedAt` is the time the request was **sent**, not when the answer arrived. So the tab's deadline is
never later than the server's: the network delay is spent on the learner's side, safely.

### 7.3 Re-reading after hydration

The `remainingMs` in the server-rendered HTML is old by the time React wakes up: the HTML, the script
and the hydration can take longer than the 2 s grace. After Back and Resume, the remembered view is as
old as the visit. So on an exam page the player reads the attempt again, timed from that request,
before the countdown shows:

```ts
// L/play/player.tsx (hydration effect)
const asked = Date.now();
void readAttempt(lang, id).then((result) => {
  // ... ignore it if the player moved on meanwhile (activeView, sent)
  activeView.current = fresh;
  setView(fresh);
  setReceivedAt(asked);
  rememberAttempt(lang, id, fresh, asked);
});
```

`activeView` is a ref updated as soon as the cursor moves. Without it, a slow re-read could arrive after
a submit and rewind the player (test: "an old exam refresh cannot rewind a submitted page").

### 7.4 The timer itself

```ts
// L/play/exam-timer.tsx
const left = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
useEffect(() => {
  if (ranOut) return;
  const interval = setInterval(() => {
    const now = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    setSeconds(now);
    if (now === 0) { clearInterval(interval); zero(); }
  }, 250);
  return () => clearInterval(interval);
}, [deadline, ranOut]);
```

It counts **to a deadline**, not ticks: a hidden tab gets its timers throttled, but `deadline - Date.now()`
is always right when it runs again. `zero` is wrapped in `useEffectEvent`, so a new `onZero` does not
restart the interval.

### 7.5 At zero, and "ran out while you were away"

- **At zero in the tab:** `zero()` sets `timedOut` (the page stays locked even if the post fails) and
  calls `post(true)`. If the post fails, the player reads the attempt again instead of unlocking.
- **Came back too late:** the server sends `remainingMs: 0`. The page shows locked with "Time ran out
  while you were away. This page counts as unanswered." The timer never calls `onZero`
  (`ranOut`), so the learner reads the note first, then presses Next.

---

## 8. Diagrams

### 8.1 A Check on a practice page

```mermaid
sequenceDiagram
  participant U as Learner
  participant P as LessonPlayer
  participant S as localStorage
  participant A as API (attempt)
  U->>P: picks an option
  P->>P: drafts[ref] = { option }
  P->>S: saveDrafts (effect)
  U->>P: Check
  P->>P: sent = page.index
  P->>A: POST pages/2 { attemptId, answers of this page }
  A-->>P: { feedback, attempt (page 3) }
  P->>P: rememberAttempt, drop this page's drafts
  alt all right and type skips feedback
    P-->>U: green flash 700 ms
    P->>P: show(page 3)
  else otherwise
    P-->>U: feedback, button Continue
    U->>P: Continue
    P->>P: show(page 3)
  end
```

### 8.2 The states of one page

```mermaid
stateDiagram-v2
  [*] --> open
  open --> pending: Check / Next / Continue
  pending --> open: error (not 409)
  pending --> reread: 409 or error after zero
  reread --> open: real page shown
  pending --> checked: practice, some answer wrong
  pending --> flash: practice, all right, skips feedback
  pending --> nextPage: other roles
  checked --> nextPage: Continue
  flash --> nextPage: after 700 ms
  nextPage --> [*]
```

### 8.3 What `post()` does with the answer

```mermaid
flowchart TD
  A["post()"] --> B{"sent == page.index?"}
  B -->|"yes"| X["do nothing"]
  B -->|"no"| C["POST the page"]
  C --> D{"ok?"}
  D -->|"no"| E{"409, or after zero?"}
  E -->|"yes"| R["reread: GET attempt, show it + message"]
  E -->|"no"| M["show the error, allow a new press"]
  D -->|"yes"| F{"practice page with feedback?"}
  F -->|"no"| N["show(next page)"]
  F -->|"yes"| G{"all right and every item skips feedback?"}
  G -->|"yes"| H["flash, then show(next page)"]
  G -->|"no"| I["show feedback, Continue"]
```

### 8.4 `FreshOnReturn`

```mermaid
flowchart TD
  A["lesson page hydrated"] --> B{"isStale(rendered cursor)?"}
  B -->|"no"| C["nothing to do"]
  B -->|"yes"| D{"already refreshed once?"}
  D -->|"no"| E["router.refresh()"]
  E --> A
  D -->|"yes"| F["forgetAttempt: the server is newer"]
```

---

## 9. A concrete example: an exam page with the countdown

`fr-subject-pronouns`, exam page `exam-sg` (4 items, 120 s limit). Times are this tab's clock.

1. At 10:00:00.000 the learner presses **Start the exam**, and the player sends the post (`asked` =
   10:00:00.000). The request reaches the server at, say, 10:00:00.150. The server moves the cursor to
   `exam-sg` and sets its deadline to that moment plus 120 s: 10:02:00.150. In the same answer it sends
   `remainingMs` = deadline - now = 120 000.
2. The player sets `receivedAt` = 10:00:00.000, so the tab's deadline is
   10:00:00.000 + 120 000 ms = 10:02:00.000. That is 150 ms **earlier** than the server's: the travel
   time of the request comes out of the tab's countdown.
3. The learner switches tabs. The browser slows the 250 ms interval. Back at 10:01:30, the next tick
   computes `deadline - now` = 30 s and shows `0:30`: no drift.
4. At 10:02:00.000 the timer reaches 0. `zero()` sets `timedOut` and posts the drafts. The server
   receives them around 10:02:00.150, well before `deadline + 2 s` = 10:02:02.150, so they count.
5. Other case: the learner presses Back at 10:00:30 and comes back with **Resume the exam** at 10:02:10.
   A read never locks a page, but the deadline is past, so the server sends `remainingMs: 0`. The
   player shows the page locked with "Time ran out while you were away", `0:00`, and **Next**. The post
   of Next arrives after `deadline + 2 s`, so the server counts every unit of the page blank.

The fake-clock test ("posts the drafts when the countdown reaches zero") does step 4 without waiting:
`learner.clock.fastForward(exam.timeLimitS * 1000)` moves only the tab's clock. Step 5 needs the
server's clock, so its test really waits, on Chromium only.

---

## 10. Possible questions at the defence

**Q: Why keep a tab memory if the server has the attempt?**
A: Back and Forward do not ask the server; they show the cached page. The tab memory lets the page know
it is older than what the tab saw, and refresh itself once.

**Q: Why refresh only once, then forget?**
A: If the page is still different after a refresh, the server is newer than the tab (a retake on
another device). Refreshing again would loop. Forgetting makes the next visit normal.

**Q: Why does the countdown count to a deadline instead of counting seconds down?**
A: Browsers slow timers in hidden tabs. Counting ticks would drift. `deadline - Date.now()` is right
whenever the code runs.

**Q: Why is `receivedAt` the time the request was sent?**
A: The network delay then comes out of the learner's time in the browser, never adds to it. The tab's
countdown ends before the server's deadline, and the server also gives 2 s of grace.

**Q: What if the post at zero fails?**
A: The page stays locked (`timedOut`), and the player reads the attempt again. The server's word counts.

**Q: Why send only the current page's refs?**
A: The server checks every ref against the current page. Old drafts from another page would be refused.
It also keeps the request small.

**Q: What prevents the countdown and a click from both sending a page?**
A: The ref `sent` holds the index of the page being posted. A second call for the same index returns at
once.

**Q: Why is there no Previous button?**
A: A page is locked once posted; the attempt only moves forward (part 3). The navigation only shows the
way.
