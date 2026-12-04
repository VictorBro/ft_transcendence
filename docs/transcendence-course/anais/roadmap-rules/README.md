# Roadmap rules: daily goal, streak, level completion

> PR: **#120** (closes #80), "feat(api): roadmap rules for the daily goal, streak and level #80".
> File: [apps/api/src/lessons/roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts).
> Used by: `today()` (Endrit, #128), `meetGoal()` (Luca, #141), the gamification
> ([../award-xp/](../award-xp/README.md)), the demo learners (Endrit, #143).

## 1. What it is for

The course page answers questions like: "Which lessons today?", "Did I meet my goal?", "How long
is my streak?", "Is my level complete?". **All these rules live in one file**, as pure functions.
No other file decides them.

The idea is the same as for [gamification-rules](../gamification-rules/README.md): the
**calculator** (this file) and **the people who use it** (the services, which read the database
and write the answer).

```ts
/*
 * Pure on purpose: no clock, no database, no default time zone. The caller
 * supplies `now` and `timeZone` explicitly, so a test never has to mock one.
 */
```

Even "today" is not read inside: the caller passes `now` and the learner's `timeZone`. A test can
say "it is 23:30 in Tokyo" without changing the computer's clock.

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Daily goal** | 10, 30 or 60 minutes a day (`DAILY_GOALS`). |
| **Target** | The goal in lessons: minutes ÷ `LESSON_MINUTES` (10) → 1, 3 or 6. |
| **Course day** | `YYYY-MM-DD` in the learner's time zone, never before a day already recorded. |
| **Streak** | Days in a row with the goal met. `bestStreak` is the record. `lastGoalDay` is the last day it was met. |
| **Status** | `todo` (no result), `done` (best score ≥ 70), `failed` (best score < 70). |
| **Ready** | A lesson whose content is written and checked by the seed. Only ready lessons are offered and counted. |
| **`Intl.DateTimeFormat`** | The JavaScript tool that knows every time zone and turns a moment into a local date. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) | The rules: `target`, `statusOf`, `merge`, `doneOn`, `isMet`, `queue`, `plan`, `levelProgress`, `levelAfter`, `localDay`, `courseDay`, `previousDay`, `metOn`, `currentStreak`. | me (#120, 234 of 254 lines). **Bastian** (#171) added the `ready` flag: `RuleLesson.ready`, the ready filter in `plan` and `levelProgress`, and their comments. Bastian (#186) added `comingSoon`. |
| [roadmap.rules.spec.ts](../../../../apps/api/src/lessons/roadmap.rules.spec.ts) | 53 unit tests. | me (#120); Bastian added the tests of the `ready` flag (#171, #186) |
| [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | 2 lines of #120 in the shared constants. The file is the team's. | me for those lines |

**Who calls these rules (not my code):** `today()` and `load()` in `lessons.service.ts`
(Endrit, #128); `meetGoal()` and `currentDay()` in `goal.ts` (Luca, #141); the demo learners
(Endrit, #143). I wrote the rules so they could plug them in.

### File diagram

```mermaid
flowchart LR
  R["roadmap.rules.ts<br/>(pure)"]
  S["@ft/shared<br/>LESSON_MINUTES, EXTRA_COUNT,<br/>LESSON_PASS_MARK, LEVEL_PASS_SHARE, LEVELS"]
  T["lessons.service.ts today()<br/>(Endrit)"]
  G["goal.ts meetGoal, currentDay<br/>(Luca)"]
  A["gamification.ts / .rules.ts<br/>(me)"]
  D["demo/ (Endrit)"]
  R --> S
  T --> R
  G --> R
  A --> R
  D --> R
```

## 3. The code, piece by piece

### 3.1 The goal in lessons: `target` and `isMet`

```ts
export function target(goal: DailyGoal): number {
  return goal / LESSON_MINUTES;          // 10 → 1, 30 → 3, 60 → 6
}
export function isMet(doneCount: number, goal: DailyGoal): boolean {
  return doneCount >= target(goal);
}
```

### 3.2 A lesson's status, and a finish: `statusOf`, `merge`

```ts
export function statusOf(result?: RuleResult): LessonStatus {
  if (result === undefined) return 'todo';
  return result.score >= LESSON_PASS_MARK ? 'done' : 'failed';   // 70
}

export function merge(old, lesson, score, day, now): RuleResult {
  return {
    lessonId: lesson.id, level: lesson.level,
    score: Math.max(old?.score ?? 0, score),   // the best score stays
    day, finishedAt: now,                       // the day moves to this finish
  };
}
```

`merge` is what `applyFinish` writes: **the best score is kept**, but the **day always moves** to
the last finish, even a worse redo. So a review done today counts for today's goal.

### 3.3 Today's lessons: `doneOn`, `queue`, `plan`

```ts
export function doneOn(results, day) {
  return results.filter((result) => result.day === day).sort(/* by finishedAt */);
}
```

The lessons finished on that day. There is **one result per lesson**, so a lesson done six times
today still counts once.

```ts
export function queue(lessons, results, day): LessonId[] {
  // the lessons not finished today
  // 1. not passed yet (todo or failed), by position
  // 2. then the passed ones, least recently finished first
}
```

The order in which lessons are offered. New and failed lessons first, in the course order. Then
reviews, the **oldest** first, so a review rotates instead of showing the same lesson every day.

```ts
export function plan(lessons, results, day, goal) {
  const done = doneOn(results, day).map((result) => result.lessonId);
  const ready = lessons.filter((lesson) => lesson.ready);           // Bastian, #171
  const upNext = queue(ready, results, day);
  const proposedCount = Math.max(0, target(goal) - done.length);
  return {
    done,
    proposed: upNext.slice(0, proposedCount),
    extra: upNext.slice(proposedCount, proposedCount + EXTRA_COUNT),  // 3 more
  };
}
```

The three lists of the course page:

| List | What |
| --- | --- |
| `done` | finished today, **any level**: a lesson done this morning stays here after a level change at noon |
| `proposed` | what is left to reach the goal: `target − done`, never below 0 |
| `extra` | 3 more, for a learner who wants to do more |

### 3.4 Level completion: `levelProgress`

```ts
export function levelProgress(lessons, results): Today['progress'] {
  const ready = lessons.filter((lesson) => lesson.ready);
  const ids = new Set(ready.map((lesson) => lesson.id));
  const relevant = results.filter((result) => ids.has(result.lessonId));
  const total = ready.length;
  const attempted = relevant.length;
  const passed = relevant.filter((result) => statusOf(result) === 'done').length;
  const needed = Math.ceil(LEVEL_PASS_SHARE * total);       // 80 %, rounded up
  return {
    total, attempted, passed, needed,
    comingSoon: lessons.length - total,                      // Bastian, #186
    complete: total > 0 && attempted === total && passed >= needed,
  };
}
```

A level is **complete** when: it has at least one ready lesson, **every** ready lesson has been
tried, and **at least 80 %** of them are passed.

- `Math.ceil`: 80 % of 11 is 8.8 → **9**. You cannot pass 0.8 of a lesson.
- `total > 0`: an empty level is never "complete". Without it, 0 = 0 and 0 ≥ 0 would say yes.
- Only results of **this level's ready lessons** count.

### 3.5 Days and time zones: `localDay`, `courseDay`, `previousDay`

```ts
export function localDay(at: Date, timeZone: string): CourseDay {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(at);
  // ...
  return `${part('year')}-${part('month')}-${part('day')}`;
}
```

The date of a moment in a time zone. 2026-01-05 at 23:30 UTC is already **2026-01-06** in Tokyo.

- `'en'` is pinned: with some locales (`fa-IR`), the same moment would be written in another
  calendar.
- `formatToParts`, not `format`: the order and separators of `format` depend on the locale. With
  parts, we build `YYYY-MM-DD` ourselves.

```ts
export function courseDay(now: Date, timeZone: string, latestDay: CourseDay | null): CourseDay {
  const today = localDay(now, timeZone);
  return latestDay !== null && latestDay > today ? latestDay : today;
}
```

**The day never goes back.** If a learner flies west (Tokyo → New York), their local date can go
back to yesterday. The course day then stays at the newest day already recorded. Comparing
`YYYY-MM-DD` strings works, because they sort like dates.

```ts
export function previousDay(day: CourseDay): CourseDay {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date - 1)).toISOString().slice(0, 10);
}
```

`Date.UTC` handles the edges: day 0 of January is 31 December of the year before.

### 3.6 The streak: `metOn`, `currentStreak`

```ts
export function metOn(streak: CourseStreak, day: CourseDay): CourseStreak {
  if (streak.lastGoalDay !== null && day <= streak.lastGoalDay) {
    return streak;                                   // already met that day, or earlier: no change
  }
  const consecutive = streak.lastGoalDay !== null && previousDay(day) === streak.lastGoalDay;
  const next = consecutive ? streak.streak + 1 : 1;
  return { streak: next, bestStreak: Math.max(streak.bestStreak, next), lastGoalDay: day };
}
```

**Writing** the streak when a day is met:

| Case | Result |
| --- | --- |
| the same day again (or earlier) | nothing changes: no double count |
| the day right after `lastGoalDay` | streak + 1 |
| after a gap, or the first time | streak = 1 |
| always | `bestStreak` = the max |

```ts
export function currentStreak(streak: CourseStreak, day: CourseDay): number {
  return streak.lastGoalDay === day || streak.lastGoalDay === previousDay(day) ? streak.streak : 0;
}
```

**Reading** the streak for the page: still alive if the goal was met **today or yesterday**
(today is not over yet). Otherwise 0. It writes nothing.

## 4. Diagrams

### 4.1 Sequence: a page view and a finish

```mermaid
sequenceDiagram
  autonumber
  participant T as today() (Endrit)
  participant G as meetGoal() (Luca)
  participant R as roadmap.rules.ts
  T->>R: courseDay(now, timeZone, latestDay)
  T->>R: plan(lessons, results, day, goal)
  R-->>T: done, proposed, extra
  T->>R: currentStreak(streak, day), levelProgress(lessons, results)
  Note over G: on a finish or a lower goal
  G->>R: isMet(doneCount, goal)
  G->>R: metOn(streak, day)
  R-->>G: new streak, or the same one
```

### 4.2 Decision: `metOn`

```mermaid
flowchart TD
  A["metOn(streak, day)"] --> B{"lastGoalDay set and day <= lastGoalDay?"}
  B -->|"yes"| S["unchanged"]
  B -->|"no"| C{"previousDay(day) = lastGoalDay?"}
  C -->|"yes"| D["streak + 1"]
  C -->|"no"| E["streak = 1"]
  D --> F["bestStreak = max, lastGoalDay = day"]
  E --> F
```

### 4.3 Decision: is the level complete?

```mermaid
flowchart TD
  A["ready lessons of the level"] --> B{"total > 0?"}
  B -->|"no"| N["not complete"]
  B -->|"yes"| C{"attempted = total?"}
  C -->|"no"| N
  C -->|"yes"| D{"passed >= ceil(0.8 × total)?"}
  D -->|"no"| N
  D -->|"yes"| Y["complete"]
```

## 5. A concrete example

Alice, French A1, goal **30 minutes** (target 3), time zone `Europe/Paris`. The level has 12 ready
lessons. Her streak: 4, best 6, `lastGoalDay` 2026-01-04.

1. **2026-01-05 at 08:00 in Paris.** `courseDay` → `2026-01-05`. `currentStreak` → 4 (met
   yesterday).
2. `plan`: `done` = [] → `proposed` = the first 3 of the queue, `extra` = the next 3.
3. She finishes 3 lessons. After the 3rd, `isMet(3, 30)` → true. `metOn({4, 6, '2026-01-04'},
   '2026-01-05')`: the day after → **streak 5**, best 6, `lastGoalDay` 2026-01-05.
4. She does a 4th one. `metOn` again with the same day → no change. The streak is not counted twice.
5. **She skips 2026-01-06.** On 2026-01-07, `currentStreak` → `lastGoalDay` is 2026-01-05, neither
   today nor yesterday → **0**. When she meets the goal that day, `metOn` → **streak 1**.
6. **Level:** 12 tried, 9 passed. `needed` = ceil(9.6) = 10 → not complete. One more passed →
   complete.

## 6. The tests

| File | Number | What it checks |
| --- | ---: | --- |
| [roadmap.rules.spec.ts](../../../../apps/api/src/lessons/roadmap.rules.spec.ts) | 53 | Every function: the target for 10/30/60; status at 69 and 70; `merge` keeps the best and moves the day; a lesson redone counts once; queue order (not passed by position, then reviews oldest first); `plan` never proposes below 0, extra is 3; level completion at the edges (80 % rounded up, empty level, other levels ignored, ready only); `localDay` gives each zone's own date, and one day across a daylight saving change; `courseDay` never goes back; `previousDay` over month and year ends; `metOn` same day, next day, gap; `currentStreak` today, yesterday, older. |

```sh
pnpm --filter @ft/api exec vitest run src/lessons/roadmap.rules.spec.ts
```

## 7. Concepts I must be able to explain

- **Pure functions** and why the clock and time zone are parameters.
- **Time zones**: a moment vs a date; `Intl.DateTimeFormat` with `formatToParts`.
- **Why the course day never goes back**, and why string comparison works on `YYYY-MM-DD`.
- **Streak write vs read**: `metOn` writes when a day is met; `currentStreak` reads for the page.
- **Rounding up** for "80 % passed".
- **Edge cases**: an empty level, a lesson redone the same day, a level change mid-day.

## 8. Possible questions at the defence

**Q: Why is "today" a parameter and not `new Date()` inside?**

A: So the rules are pure and testable. A test can say "23:30 in Tokyo" without mocking the clock.
The service passes the real `now` and the user's time zone.

**Q: How do you compute the learner's date?**

A: `Intl.DateTimeFormat` with their time zone, and `formatToParts` to build `YYYY-MM-DD`. The locale
is pinned to `'en'`, so the calendar is always the Gregorian one.

**Q: A learner flies from Tokyo to New York. Can they meet "yesterday's" goal again?**

A: No. `courseDay` never returns a day before the newest one already recorded. And `metOn` ignores a
day before or equal to `lastGoalDay`.

**Q: When does a streak break?**

A: It is not written when it breaks. `currentStreak` shows 0 when the goal was met neither today nor
yesterday. The next day the goal is met, `metOn` starts again at 1.

**Q: Why 80 % rounded up?**

A: "80 % of 11 lessons" is 8.8. You cannot pass 0.8 of a lesson, so 9 are needed. Rounding down would
accept less than 80 %.

**Q: Can an empty level be complete?**

A: No: `complete` needs `total > 0`. Without it, 0 attempted of 0 and 0 passed of 0 would say yes.

**Q: A lesson redone 5 times today: does it count 5 times for the goal?**

A: No. There is one result row per lesson, so `doneOn` counts it once.

**Q: What did Bastian change in your file?**

A: In #171 he added the `ready` flag: only lessons with written content are offered by `plan` and
counted by `levelProgress`. In #186 he added `comingSoon`, the number of lessons planned but not ready.

**Q: Why do reviews rotate?**

A: Passed lessons are sorted by their last finish, oldest first. A review done today goes to the end,
so tomorrow another one is offered.
