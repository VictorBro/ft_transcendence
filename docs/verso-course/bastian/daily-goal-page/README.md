# The daily goal page (the course page)

> PR **#186** (issue #86: the daily goal page). Reviewed by Endrit.
> The course page `/learn/fr` shows what to do **today**: the lessons done, the lessons proposed until
> the daily goal, the streak, and the level settings.

---

## 1. What it is for

Before #186 the course page had a placeholder ("roadmap soon") and a practice row. #186 made it the
learner's day:

- a **streak line** ("3 day streak, today included."),
- a **Today card**: "10 min goal: 0 of 1 lesson", a progress bar, the lessons done today, then the
  proposed ones with one **Next up**,
- **More lessons** past the target,
- a **level complete** card with "Start A2" when the level is done,
- in the side column, the course settings: the **level** and the **daily goal**, and the level's
  numbers (attempted, passed, coming soon, best streak).

The **rules** (which lessons, how many, the streak) are computed on the server by Anaïs's
`roadmap.rules.ts` and sent as one `Today` object by `GET /api/courses/:lang/today`. My work is the
page that shows it, the settings that change it, and a few small server and schema additions.

### Technical words

| Word | Plain meaning |
| --- | --- |
| **Daily goal** | Minutes a day: 10, 30 or 60 (`DAILY_GOALS`). |
| **Target** | Lessons a day: the goal divided by `LESSON_MINUTES` (10), so 1, 3 or 6. |
| **Done / proposed / extra** | Lessons finished today; lessons offered until the target; up to a few more. |
| **Met** | Done today ≥ target. |
| **Streak** | Days in a row with the goal met. |
| **Ready** | A lesson that can be played (part 9). Only ready lessons are proposed. |
| **Coming soon** | Lessons of the level that are not ready yet. |
| **Server Component** | A component rendered on the server only; the page works without JavaScript. |
| **`router.refresh()`** | Re-renders the current page on the server with fresh data, keeping client state. |
| **`useTransition`** | A React hook that marks an update as non-urgent and tells when it is still running. |
| **Serial queue** | Runs async tasks one after another, in order. |
| **Race** | Two async actions finishing in an order that gives a wrong result. |
| **`transpilePackages`** | A Next.js option to compile a workspace package that ships TypeScript source. |
| **`@source`** | A Tailwind CSS v4 directive: an extra folder to scan for class names. |

---

## 2. The files

`D` = `apps/web/app/[locale]/(dashboard)/learn/[lang]/`

| File | Role | Author |
| --- | --- | --- |
| [D/today.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/today.tsx) | `StreakLine`, `TodayCard`, `DoneRow`, `LessonRow`, `MoreLessons`, `LevelComplete` (server components). | mine (#186) |
| [D/page.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/page.tsx) | The course page. | **created by Victor** (#64), touched by many. Mine (#186): `loadToday`, the `empty` case, the main column (streak, level complete, Today, More lessons, See all) and the settings and stats in the side column. **Not mine:** the `CourseMenu` wrapper and the stat icons (Endrit, #220), `NewToday`, `RankLine` and `ChallengeCard` (Anaïs, #199). |
| [D/start-level.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/start-level.tsx) | "Start A2" on the level complete card. | mine (#186) |
| [D/direct-level-picker.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/direct-level-picker.tsx) | The level select with a Save button. | mine (#186); Endrit (#220) changed its layout classes |
| [D/goal-picker.tsx](../../../../apps/web/app/%5Blocale%5D/%28dashboard%29/learn/%5Blang%5D/goal-picker.tsx) | The goal select, saved on change. | **created by Victor** (#64). Mine (#186): moved to `useCourseSave`, the optimistic value and the fallback. Endrit (#220) changed its layout classes. |
| [lib/courses/use-course-save.ts](../../../../apps/web/lib/courses/use-course-save.ts) | The one save path for course settings. | mine (#186) |
| [lib/utils/serial-queue.ts](../../../../apps/web/lib/utils/serial-queue.ts), [lib/utils/serial-queue.test.ts](../../../../apps/web/lib/utils/serial-queue.test.ts) | Runs writes in order. | mine (#186) |
| [lib/lesson/lessons.ts](../../../../apps/web/lib/lesson/lessons.ts) | `loadToday`, `lessonPath`. | mine (#186); `loadLessonPage` is Luca's (#196) |
| [packages/ui/src/components/ProgressBar.tsx](../../../../packages/ui/src/components/ProgressBar.tsx) | `ProgressBar`, `progressPercent`. | mine (#186) |
| [packages/ui/src/components/components.test.tsx](../../../../packages/ui/src/components/components.test.tsx) | The `ProgressBar` tests. | mine for that block; file created by Victor (#2) |
| [packages/ui/src/index.ts](../../../../packages/ui/src/index.ts) | Exports `ProgressBar`. | Victor's file; 2 lines mine |
| [apps/web/next.config.ts](../../../../apps/web/next.config.ts) | `transpilePackages: ['@ft/ui']`. | team file; 2 lines mine |
| [apps/web/app/globals.css](../../../../apps/web/app/globals.css) | `@source '../../../packages/ui/src';` | team file; 3 lines mine |
| [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | `progress.comingSoon` in `TodaySchema`. | file by others; these lines mine (#186) |
| [apps/api/src/lessons/roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) | `comingSoon: lessons.length - total` in `levelProgress`. | **Anaïs's file** (#120); one line mine (#186) |
| [e2e/tests/today.spec.ts](../../../../e2e/tests/today.spec.ts) | The page in a browser. | mine (#186); small changes by Luca (#196) and Victor (#198) |
| [e2e/tests/placement.spec.ts](../../../../e2e/tests/placement.spec.ts) | Two tests moved here from `course.spec.ts` (see 3.6). | file by others; those tests moved by me |
| [apps/api/test/lessons.e2e-spec.ts](../../../../apps/api/test/lessons.e2e-spec.ts) | Checks `comingSoon`. | file by others; that check mine |

---

## 3. The code, piece by piece

### 3.1 Reading the day

In plain words: the page reads the courses (the guard), then the day, once.

```ts
// lib/lesson/lessons.ts
export async function loadToday(lang: Language): Promise<Today | 'signed-out'> {
  const result = await apiGet(TodaySchema, `/api/courses/${lang}/today`);
  if (result.status === 'unavailable') {
    throw new Error(`Could not load today's lessons: ${result.reason}`);
  }
  return result.status === 'signed-out' ? 'signed-out' : result.data;
}
```

- An API that does not answer **throws**, so the error page shows instead of an empty day that would
  look like "nothing to do".
- A 401 means the session ended between the two reads: the page redirects to `/login`.

```tsx
// D/page.tsx
const today = await loadToday(course.lang);
if (today === 'signed-out') redirect('/login');
const { progress } = today;
const empty = progress.total === 0;   // no ready lesson in the level: nothing to propose
```

Order matters: the guard (`requireCourses`, language check, course with a level) runs first, so a
course that cannot open never asks for its day.

### 3.2 The Today card

In plain words: done rows, then proposed rows until the target. Met: only the done rows.

```tsx
// D/today.tsx
const [next, ...rest] = today.met ? [] : today.proposed;
// ...
<p>{today.met ? t('goalReached')
  : t('goalProgress', { minutes: dailyGoal, done: today.done.length, target: today.target })}</p>
<ProgressBar value={today.done.length} max={today.target} label={t('goalBar')} />
```

- **Next up** is the first proposed lesson, with the primary button; the others get a secondary one.
- `DoneRow`: a check icon for passed, a circling arrow for "not passed yet". The two differ **in
  shape, not only in colour** (for colour-blind learners). A failed row says "Not passed yet, best 0%.
  Counts for today.": a finished lesson counts for the goal even when failed.
- A lesson done today in another level (the learner changed level mid-day) keeps its row, with a
  level badge.
- `LessonRow` links have `prefetch={false}`: a row the learner only sees is not a lesson opened.
- Course-language titles get `lang={lang}`, so a screen reader uses the right voice.

**A goal raised after it was met** is not met any more. The server sends `met: false` with the new
target, and the card shows "1 of 3" and proposes the rest. The streak keeps today
(`streak.today`).

### 3.3 Streak line and level complete

```tsx
// D/today.tsx
if (streak.current === 0) return <p>{t('streakStart')}</p>;   // "Reach your daily goal to start a streak."
return <p>{t(streak.today ? 'streakToday' : 'streakKeep', { count: streak.current })}</p>;
```

The plurals are ICU messages in en, fr and de (`{count, plural, one {...} other {...}}`).

`LevelComplete` shows when `progress.complete` (every ready lesson attempted and enough passed): "You
finished A1: 12 of 12 attempted, 10 passed, 10 needed." with **Start A2** and a link to the placement
test. After C2 (`levelAfter === null`) it only says "You finished C2, the top level."

### 3.4 One save path: `useCourseSave`

In plain words: three controls change course settings (goal, level, Start A2). They all save the same
way: write, show the error in the interface language, then `router.refresh()` so the server renders the
page for the new setting.

```ts
// lib/courses/use-course-save.ts
export function useCourseSave() {
  const [run] = useState(serialQueue);               // one queue per component
  const inFlight = useRef(0);
  const [writing, setWriting] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // ...
  async function save(write: () => Promise<ApiResult<unknown>>): Promise<boolean> {
    inFlight.current += 1;
    setWriting(true);
    try {
      const result = await run(write);
      if (!result.ok) { setError(errorMessage(result.code, result.status)); return false; }
      startRefresh(() => router.refresh());
      return true;
    } finally {
      inFlight.current -= 1;
      if (inFlight.current === 0) setWriting(false);
    }
  }
  return { pending: writing || refreshing, error, save };
}
```

- `useState(serialQueue)` passes the **function**: React calls it once, so the queue lives as long as
  the component.
- `pending` stays true **until the refresh has rendered** (`useTransition`), so a button cannot send
  the same save twice in between.
- `inFlight` counts writes: `writing` goes false only when the last one ends.
- `save` returns whether it worked, so the caller can fall back.

### 3.5 Writes in order: `serialQueue`

```ts
// lib/utils/serial-queue.ts
export function serialQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return function run<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task);
    tail = result.catch(() => undefined);
    return result;
  };
}
```

- Each task starts after the previous one (`tail.then(task)`).
- `tail = result.catch(...)`: a failed task does not stop the next ones, but the caller still gets
  the failure from `result`.

Why: a learner picks 30 then 60 quickly. Without the queue, the two PATCH requests could arrive in the
other order and the server would keep 30.

### 3.6 The two pickers

**GoalPicker** saves on change (three values, no other field, so a button would add a click):

```ts
// D/goal-picker.tsx
setValue(next);                      // show the pick at once
const pick = ++latest.current;
const saved = await save(() => clientPatch(CourseSchema, `/api/courses/${lang}`, { dailyGoal: next }));
if (!saved && pick === latest.current) setValue(dailyGoal);   // refused: back to the stored goal
```

The fallback happens only if no newer pick came after it: the newest pick is what the learner sees.
The select is never disabled while saving, so the focus stays on it.

**DirectLevelPicker** saves with a **button**. On a closed `<select>`, every arrow key fires `change`:
saving on change would rewrite the course at each level a keyboard user looks at. The Save button
shows only when the pick differs, and a `role="status"` line announces "Level saved: A2", since the
page re-renders without moving the focus.

```tsx
// D/direct-level-picker.tsx
{value === level ? null : <button type="button" onClick={onSave} aria-disabled={pending}>{t('saveLevel')}</button>}
```

Changing level keeps the progress of the old level; only the proposal follows. The old "change level"
dialog (`ChangeLevel`, from the placement work) left the course page in #186. It is still on the
placement result screen, so I moved its two e2e tests from `course.spec.ts` to `placement.spec.ts`.

**StartLevel** is one button: `save(() => setCourseLevel(lang, { level }))`, the same write as the
level picker.

### 3.7 `ProgressBar` in the shared UI package

```tsx
// packages/ui/src/components/ProgressBar.tsx
export function progressPercent(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.round((Math.min(Math.max(value, 0), max) / max) * 100);
}
export function ProgressBar({ value, max, label, className, ...props }: ProgressBarProps) {
  // ...
  return (
    <div {...props} role="progressbar" aria-label={label} aria-valuemin={0}
         aria-valuemax={Math.max(max, 0)} aria-valuenow={shown} className={cn('h-2 w-full ...', className)}>
      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${percent}%` }} />
    </div>
  );
}
```

- No `'use client'`: no state, no handlers, so it renders on the server and works without JavaScript.
- `{...props}` comes **first**, so a caller cannot override the role or the ARIA values.
- A value past max stops at full; an empty max reads as empty (no division by zero).

Two config lines make the package usable in the web app:

```ts
// apps/web/next.config.ts
transpilePackages: ['@ft/ui'],     // @ft/ui ships TypeScript source, not a build
```

```css
/* apps/web/app/globals.css */
@source '../../../packages/ui/src';   /* Tailwind scans @ft/ui for its class names */
```

Without the second line, Tailwind would not generate `bg-indigo-500` used only inside `@ft/ui`, and
the bar would be invisible.

### 3.8 "Coming soon" on the server

```ts
// apps/api/src/lessons/roadmap.rules.ts (Anaïs's file, my line)
comingSoon: lessons.length - total,   // total counts the ready lessons only
```

So the page can say "3 coming soon" and "See all 15 A1 lessons" (ready + coming soon).

---

## 4. Diagrams

### 4.1 Files

```mermaid
flowchart TD
  P["D/page.tsx (server)"] --> LT["lib/lesson/lessons.ts loadToday"]
  LT --> API[("GET /api/courses/:lang/today<br/>rules: roadmap.rules.ts (Anaïs)")]
  P --> T["D/today.tsx<br/>StreakLine, TodayCard, MoreLessons, LevelComplete"]
  T --> PB["@ft/ui ProgressBar"]
  T --> SL["D/start-level.tsx"]
  P --> DL["D/direct-level-picker.tsx"]
  P --> GP["D/goal-picker.tsx"]
  SL --> CS["lib/courses/use-course-save.ts"]
  DL --> CS
  GP --> CS
  CS --> SQ["lib/utils/serial-queue.ts"]
  CS --> RF["router.refresh()"]
  RF --> P
```

### 4.2 Changing the goal twice quickly

```mermaid
sequenceDiagram
  participant U as Learner
  participant G as GoalPicker
  participant Q as serialQueue
  participant A as API
  participant N as Next.js server
  U->>G: pick 30
  G->>G: show 30 (pick #1)
  G->>Q: PATCH dailyGoal 30
  U->>G: pick 60
  G->>G: show 60 (pick #2)
  G->>Q: PATCH dailyGoal 60 (waits)
  Q->>A: PATCH 30
  A-->>Q: 200
  Q->>A: PATCH 60
  A-->>Q: 200
  G->>N: router.refresh() (in a transition)
  N-->>G: page for goal 60
```

### 4.3 What the Today card shows

```mermaid
flowchart TD
  A["Today from the API"] --> E{"progress.total == 0?"}
  E -->|"yes"| N["Lessons for this level are on their way."]
  E -->|"no"| C{"progress.complete?"}
  C -->|"yes"| LC["Level complete card + Start next level"]
  C --> M{"met?"}
  LC --> M
  M -->|"yes"| R["Daily goal reached + done rows"]
  M -->|"no"| P["goal progress + done rows + Next up + proposed rows"]
  R --> X["More lessons (extra), See all"]
  P --> X
```

---

## 5. A concrete example: a day with goal 10, then raised to 30

The third test of `today.spec.ts` plays this day for a new learner at French A1.

1. **Morning.** Goal 10 min, so target = 10 / 10 = **1** lesson. Nothing done: "10 min goal: 0 of 1
   lesson", one **Next up** row with Start, the progress bar at 0, "Reach your daily goal to start a
   streak."
2. **One lesson, failed.** The learner finishes the proposed lesson with 0 %. It still counts:
   done = 1 ≥ target 1, so **met**. The card says "Daily goal reached", the row "Not passed yet, best
   0%. Counts for today.", no Start button. The streak line: "1 day streak, today included."
3. **Goal raised to 30.** GoalPicker shows 30 at once and PATCHes. The refresh brings target =
   30 / 10 = **3**, done 1, so not met: "30 min goal: 1 of 3 lessons" and **2** Start rows
   (3 − 1). The streak still includes today: it was met earlier.
4. **Level A2.** The learner picks A2 and presses Save. The proposal is now A2 lessons. The A1 lesson
   done today stays in the done rows, with an "A1" badge.
5. **Back to A1.** The A1 progress was kept: "Attempted 1 of N".

---

## 6. Tests

```bash
pnpm --filter @ft/web test       # serial-queue.test.ts
pnpm --filter @ft/ui test        # components.test.tsx (ProgressBar)
pnpm --filter @ft/e2e run test:e2e tests/today.spec.ts   # needs the stack (make up)
pnpm --filter @ft/api run test:e2e   # lessons.e2e-spec.ts (needs db and redis)
```

| Test | What it checks |
| --- | --- |
| [serial-queue.test.ts](../../../../apps/web/lib/utils/serial-queue.test.ts) | A task starts only after the one before has finished; a failed task does not stop the next, and its caller still gets the error. |
| [components.test.tsx](../../../../packages/ui/src/components/components.test.tsx) ("ProgressBar") | The percent, clamping, empty max, the ARIA values. |
| [today.spec.ts](../../../../e2e/tests/today.spec.ts) | A fresh day proposes the target with one Next up; the proposal is in the server HTML (no JavaScript); a day: failed lesson counts, goal met, raised, level changed and back. |
| [placement.spec.ts](../../../../e2e/tests/placement.spec.ts) | Cancel or Escape on another level saves nothing; a refused level keeps the picker open and says why. |
| [lessons.e2e-spec.ts](../../../../apps/api/test/lessons.e2e-spec.ts) | `progress` counts ready lessons, and the rest as `comingSoon`. |

The `today.spec.ts` comment says why one learner plays a whole day: every account costs a signup, and
signups are rate-limited (part 2).

---

## 7. Concepts to be able to explain

- **Server renders, client only saves**: the day is computed on the server and rendered as HTML; the
  client components only write settings and ask for a refresh.
- **`router.refresh()` + `useTransition`**: fresh server data without a full reload, with a pending
  state until it lands.
- **Ordering async writes** with a promise chain, and why a failure must not break the chain.
- **Optimistic UI** with a fallback, and the "latest pick wins" check.
- **Keyboard and `<select>`**: why the level saves with a button and the goal on change.
- **A shared UI package** in a monorepo: TypeScript source, `transpilePackages`, Tailwind `@source`.
- **Accessibility**: `role="progressbar"` with ARIA values, `role="status"` announcements, icons that
  differ in shape, `lang` on course-language text.

---

## 8. Possible questions at the defence

**Q: Why is the Today card a Server Component?**
A: It only shows data. Rendering it on the server gives the proposal in the first HTML, without
JavaScript. A test reads the raw HTML to check it.

**Q: Who decides which lessons are proposed?**
A: The server, in Anaïs's `roadmap.rules.ts`: not-passed lessons first by position, then passed ones
least recently finished. The page only shows the `Today` object.

**Q: Why does a failed lesson count for the goal?**
A: The goal is about practice time. The lesson was played to the end. The row says "Counts for today."
so the learner knows.

**Q: Why a serial queue?**
A: Two quick changes could reach the server in the wrong order, and the older value would win. The
queue sends them one after another, in the order the learner made them.

**Q: Why does the goal save on change, but the level needs a Save button?**
A: On a closed select, the arrow keys fire `change` for every option. For the level that would rewrite
the course at each level a keyboard user passes. The goal has only three values, and changing it is
harmless.

**Q: What happens if the goal save fails?**
A: The error shows under the select, and the select goes back to the stored goal, unless a newer pick
came after it.

**Q: Why does `pending` wait for the refresh?**
A: Between the write and the new render, the button would still show the old state. A second click
there would send the same save again.

**Q: Why `transpilePackages` and `@source`?**
A: `@ft/ui` has no build step; it ships `.tsx`. Next.js must compile it, and Tailwind must scan its
files, or the classes used only there would be missing from the CSS.

**Q: What does "coming soon" count?**
A: The lessons of the level that are not ready yet: `lessons.length - total`, where `total` counts
only ready lessons.

**Q: What happens on a level with no ready lesson?**
A: `progress.total` is 0. The page says "Lessons for this level are on their way." and shows no goal
and no challenge, but still the streak and the settings.
