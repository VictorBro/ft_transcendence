# Gamification rules: XP, ranks, the daily challenge, achievements

> PR: **#132** (closes #94), and the rules were extended in **#180** (closes #95).
> Module claimed for the evaluation: [Gamification](../../../modules/gamification.md) (Minor, 1 point).
> This part is the **rules only**: pure functions and shared constants, no database.
> How the result is stored when a lesson ends: [../award-xp/](../award-xp/README.md).
> What the learner sees: [../gamification-pages/](../gamification-pages/README.md).
> The constants and Zod schemas in detail: [schemas.md](schemas.md).

## 1. What it is for

The subject asks for at least 3 gamification features, stored in the database, with visual
feedback and clear rules. We built three:

- **XP with ranks**: you earn points (XP) when you finish a lesson, meet your daily goal or do
  the day's challenge. XP makes you climb ranks: rank 1, rank 2, rank 3...
- **A daily challenge**: each day, each course gets one small task out of six, for example
  "finish a grammar lesson" or "score 90% or more".
- **16 achievements**: badges you earn once and keep, for example "first lesson" or "7 days in
  a row".

Everything is **per course**. A course is one language for one learner (one `UserLevel` row). A
learner who studies French and German has two ranks and two sets of achievements.

The work is cut in two pieces. Think of a calculator and the person who uses it:

- **`gamification.rules.ts` is the calculator.** You give it numbers ("12 lessons finished, 10
  passed, best streak 6 days"). It gives you an answer ("that earns `firstLesson`, `passed10`,
  `streak3`", because 12 ≥ 1 lesson, 10 ≥ 10 passed and 6 ≥ 3 days: each achievement is a
  number to reach, see 3.6). It never fetches anything itself: not the database, not the time, not a random
  number. Same numbers in, same answer out, every time. This is called a **pure function**.
- **`award()` is the person using the calculator.** It reads the numbers from the database, types
  them into the calculator, and writes the answer back to the database. It is explained in
  [award-xp](../award-xp/README.md).

Why cut it like this? **To test it easily.**

- Testing the calculator is simple: call `earned({ bestStreak: 7, ... })` and check that the answer
  is `streak3` and `streak7`. No database to start. The 32 tests of `gamification.rules.spec.ts`
  run in a few milliseconds.
- If the maths was mixed with the database reads, every test would have to start PostgreSQL,
  create a user and add lessons, just to check one `>=`.

The same idea is used for the daily goal and the streak, in
[roadmap.rules.ts](../roadmap-rules/README.md).

### Technical words

| Word | Simple explanation |
| --- | --- |
| **XP** | "Experience points". A number that only goes up. |
| **Rank** | A step on the XP ladder. We say "rank" and never "level", because "level" already means the CEFR level (A1 to C2) everywhere in the app. |
| **CEFR level** | The European language levels: A1 (beginner) up to C2 (expert). |
| **Course** | One language for one learner: the `UserLevel` row in the database. Its `id` is used in the challenge hash. |
| **Course day** | **A date**, `YYYY-MM-DD`: which day it is for the learner. It is the date in the learner's own time zone, never the server's, and it never goes back to an earlier day (see `courseDay()` in [roadmap-rules](../roadmap-rules/README.md)). Each finished lesson is filed under one course day. |
| **Daily goal** | **A quantity**: how many lessons to do in one course day. Stored as 10, 30 or 60 minutes; `target()` turns it into 1, 3 or 6 lessons of 10 minutes. Not the same thing as the course day: "on course day 2026-01-05, Alice did 2 lessons out of her goal of 6". |
| **Pure function** | A function whose result depends only on its arguments. Same input, same output, every time. No database, no clock, no `Math.random`. |
| **Hash** | A function that turns a text into a number that looks random but is always the same for the same text. Like a fingerprint. |
| **FNV-1a, MurmurHash3** | Two well-known, small hash algorithms. We use FNV-1a, then the last step of MurmurHash3 to "mix" the bits. |
| **`as const`** | By default, TypeScript sees `['grammar', 'vocabulary', ...]` as "a list of strings" (`string[]`) and forgets which ones. `as const` tells it "these values are fixed, keep each one". Then a type built from the list, like `ChallengeCode`, is exactly `'grammar' \| 'vocabulary' \| 'functions' \| 'reading' \| 'score90' \| 'beyondGoal'`, not any string. Writing `'gramar'` is an error in the editor, before the code runs. See 3.4. |
| **Zod schema** | A description of what valid data looks like. `Schema.parse(data)` checks it at runtime. |
| **Shared package** | `@ft/shared` (`packages/shared`): code imported by both the API and the web app, so both read the same numbers. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [packages/shared/src/schemas/gamification.ts](../../../../packages/shared/src/schemas/gamification.ts) | The XP prices, `RANK_STEP`, the 6 `CHALLENGES`, the 16 `ACHIEVEMENTS`, and the Zod schemas of what the API sends (`XpSchema`, `ChallengeSchema`, `AchievementSchema`, `AchievementListSchema`). | me (#132, #180) |
| [packages/shared/src/schemas/gamification.test.ts](../../../../packages/shared/src/schemas/gamification.test.ts) | Tests of the constants and the schemas. | me (#132, #180) |
| [packages/shared/src/schemas/index.ts](../../../../packages/shared/src/schemas/index.ts) | One line: `export * from './gamification';`. The rest of the file is the team's. | me for that line (#132) |
| [apps/api/src/lessons/gamification.rules.ts](../../../../apps/api/src/lessons/gamification.rules.ts) | The pure rules: `xpForFinish`, `rankOf`, `possibleChallenges`, `challengeFor`, `challengeMet`, `progress`, `earned`. | me (#132, #180); Bastian rewrote the comment on `earned()` in #171 |
| [apps/api/src/lessons/gamification.rules.spec.ts](../../../../apps/api/src/lessons/gamification.rules.spec.ts) | Unit tests of every rule. | me (#132, #180) |

**Why Bastian shows up on `gamification.rules.ts`.** His PR #171 added the `ready` flag on lessons
(a lesson is "ready" when its content is written). After that, a level is "complete" when every
**ready** lesson is done, not every planned one. He changed only the comment above `earned()` to
say so. The code of the rules is mine.

**What I rely on that is not mine.** `progress()` and `earned()` read `Today['progress']`, the
level progress computed by `levelProgress()` in [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts).
I wrote `levelProgress()` too (#120), but the `ready` filter in it is Bastian's (#171). See
[roadmap-rules](../roadmap-rules/README.md).

### File and dependency diagram

```mermaid
flowchart LR
  subgraph shared["packages/shared (API and web)"]
    G["schemas/gamification.ts<br/>LESSON_XP, GOAL_XP, CHALLENGE_XP, RANK_STEP<br/>CHALLENGES, ACHIEVEMENTS, Zod schemas"]
    L["schemas/lesson.ts<br/>LESSON_KINDS, Today, XpSchema used in Today"]
    I["schemas/item.ts<br/>Level"]
  end
  subgraph api["apps/api/src/lessons"]
    R["gamification.rules.ts<br/>pure rules"]
    RR["roadmap.rules.ts<br/>levelProgress"]
    A["gamification.ts<br/>award() - see award-xp"]
    S["lessons.service.ts<br/>today(), achievements()"]
  end
  W["apps/web<br/>pages - see gamification-pages"]

  G --> I
  L --> G
  R --> G
  R -.->|"reads the shape of"| RR
  A --> R
  S --> R
  W --> G
```

`gamification.ts` (the shared file) imports **only** `./item`. This is on purpose: `lesson.ts`
imports `gamification.ts`, and `@ft/shared` is built to CommonJS. In CommonJS, if two files import
each other, one of them is still `undefined` when the other one loads. So the lesson kinds are
written out again in `CHALLENGES` instead of being imported from `lesson.ts`, and a test checks
that both lists match.

## 3. The code, piece by piece

### 3.1 The prices

```ts
export const LESSON_XP = 10;    // a finish, once per lesson per day
export const GOAL_XP = 20;      // meeting the daily goal
export const CHALLENGE_XP = 30; // doing the day's challenge
export const RANK_STEP = 100;   // rank n to n + 1 costs n of these
```

These four numbers are in the **shared** package. The API uses them to give XP. The web app uses
the same values to write the "How it works" panel. If someone changes a price, both sides change
together: the page can never show a rule the API does not apply.

### 3.2 `xpForFinish`: what a finish is worth

```ts
export function xpForFinish(countedToday: boolean, oldBest: number | null, score: number): number {
  return (countedToday ? LESSON_XP : 0) + Math.max(0, score - (oldBest ?? 0));
}
```

In plain words: **10 XP for the first finish of this lesson today, plus every point you add to
your best score on it.**

- `countedToday`: is this the first time today that this lesson counts? The caller decides
  ([award-xp](../award-xp/README.md)).
- `oldBest`: your best score on this lesson before this finish, or `null` if you never did it.
- `Math.max(0, ...)`: a worse score gives 0, never negative XP. **XP never goes down.**

The examples come straight from the tests:

| Situation | Calculation | XP |
| --- | --- | --- |
| First finish ever, score 80 | 10 + (80 − 0) | **90** |
| Same lesson, same day, score 95 | 0 + (95 − 80) | **15** |
| Same lesson, same day, score 60 | 0 + max(0, 60 − 95) | **0** |
| Next day, score 95 (best is already 95) | 10 + 0 | **10** |

Why can't a learner cheat by sending "score 100"? Because the score does not come from the
browser. Since #145 the server grades the answers it stored itself
([lesson-attempts](../lesson-attempts/README.md)). A finish at score 0 still gives 10 XP: finishing
is what the daily goal counts.

Why the "+ points gained" part? Redoing a lesson to do better is rewarded, but redoing it ten
times a day for the same score is not.

### 3.3 `rankOf`: which rank for an XP total

Going from rank n to rank n + 1 costs **n × 100** XP. So each rank is a bit longer than the one
before:

| Rank | Starts at | Costs to reach next |
| --- | ---: | ---: |
| 1 | 0 | 100 |
| 2 | 100 | 200 |
| 3 | 300 | 300 |
| 4 | 600 | 400 |
| 5 | 1000 | 500 |

The start of rank n is `100 × (0 + 1 + ... + (n − 1))`, which is `100 × n(n − 1) / 2`:

```ts
function rankStartOf(rank: number): number {
  return (RANK_STEP * rank * (rank - 1)) / 2;
}

export function rankOf(xp: number): Omit<Xp, 'total'> {
  const rank = Math.floor((1 + Math.sqrt(1 + (8 * xp) / RANK_STEP)) / 2);
  return { rank, rankStart: rankStartOf(rank), nextRankAt: rankStartOf(rank + 1) };
}
```

`rankStartOf` uses a known sum: `1 + 2 + ... + k = k(k + 1) / 2`. Rank n has `1 + ... + (n − 1)`
steps behind it, which is `(n − 1)n / 2`. Check for rank 4: `100 × 4 × 3 / 2 = 600`.

`rankOf` does the opposite of `rankStartOf`: from an XP total, it finds the rank. The question is
"what is the **highest** rank whose start is ≤ my XP?". The easiest way to see it is a loop:

```ts
let rank = 1;
while (rankStartOf(rank + 1) <= xp) rank += 1;
// 370 XP: rank 2 starts at 100 ≤ 370, go up; rank 3 starts at 300 ≤ 370, go up;
//         rank 4 starts at 600 > 370, stop. Rank 3.
```

The real code gives the same answer **without a loop**. It solves `100 × n(n − 1) / 2 = xp`, an
equation with `n²` in it, with the quadratic formula (the discriminant), and rounds down with
`Math.floor`: you stay in a rank until you reach the start of the next one.

Square roots on a computer are often a tiny bit off. Could 300 XP give 2.9999, so rank 2? No: on a
rank boundary, `1 + 8xp / 100` is a perfect square (49 at 300 XP, and √49 is exactly 7), which
`Math.sqrt` returns exactly. The tests check 299 → rank 2, 300 → rank 3, 600 → rank 4.

`Omit<Xp, 'total'>` means "the `Xp` type without its `total` field". The caller adds the total:
`{ total: course.xp, ...rankOf(course.xp) }`.

It returns three numbers: the rank, and the **two ends of the progress bar** (`rankStart` and
`nextRankAt`). The page draws the bar with them and does not need to know the formula.

Example: 250 XP → `8 × 250 / 100 = 20`, `√21 ≈ 4.58`, `(1 + 4.58) / 2 ≈ 2.79`, rounded down to
**rank 2**. The bar goes from **100** to **300**.

### 3.4 The daily challenge: `possibleChallenges` and `challengeFor`

There are six challenges, in a fixed order:

```ts
export const CHALLENGES = [
  'grammar', 'vocabulary', 'functions', 'reading', // finish a lesson of this kind
  'score90',                                       // score 90% or more
  'beyondGoal',                                    // one lesson more than the daily goal
] as const;
```

(`functions` is the "everyday phrases" kind of lesson.)

**What `as const` does here.** Without it, TypeScript would only remember "a list of strings"
(`string[]`). With it, TypeScript keeps each exact value. The code then builds a type from the
list:

```ts
export const ChallengeCodeSchema = z.enum(CHALLENGES);
export type ChallengeCode = z.infer<typeof ChallengeCodeSchema>;
// ChallengeCode = 'grammar' | 'vocabulary' | 'functions' | 'reading' | 'score90' | 'beyondGoal'

const a: ChallengeCode = 'gramar'; // error in the editor: a typo is caught before the code runs
const b: ChallengeCode = 'grammar'; // fine
```

Add a 7th challenge to the list, and `ChallengeCode` knows it at once: nothing else to update. The
16 achievement codes work the same way (`AchievementCode`, see 3.6).

**Step 1: which challenges can this course do?** A level may not have every kind of lesson ready.
For example, French A1 has no ready reading lesson. Asking the learner to "finish a reading
lesson" there would be impossible. So:

```ts
export function possibleChallenges(readyKinds: Iterable<LessonKind>): ChallengeCode[] {
  const kinds = new Set<string>(readyKinds);
  return CHALLENGES.filter(
    (code) => code === 'score90' || code === 'beyondGoal' || kinds.has(code),
  );
}
```

`score90` and `beyondGoal` are always possible. A lesson kind is possible only if the level has a
ready lesson of that kind. This was added in #180, after the first version (#132) could pick an
impossible challenge.

`new Set(readyKinds)` puts the kinds in a set, so `kinds.has('reading')` answers "is there a ready
reading lesson?". `filter` goes through the six codes and keeps the ones that pass.

Examples (the first and the last come from the tests):

| `readyKinds` | Result | Why |
| --- | --- | --- |
| `['grammar', 'vocabulary', 'functions']` (French A1) | `grammar, vocabulary, functions, score90, beyondGoal` | no ready reading lesson, so no `reading` |
| `['grammar', 'vocabulary', 'functions', 'reading']` | all 6 | every kind is ready |
| `[]` | `score90, beyondGoal` | nothing ready; two challenges always stay |
| `['reading', 'grammar', 'reading']` | `grammar, reading, score90, beyondGoal` | the duplicate counts once (the `Set`), and the order is `CHALLENGES`'s, not the input's |

Two things matter for `challengeFor` below:

- **The list is never empty**: at least `score90` and `beyondGoal`. `challengeFor` divides by its
  length (`% possible.length`), and `% 0` would give `NaN`, then `possible[NaN]` is `undefined`,
  and `ChallengeSchema` would make the whole `GET today` answer fail.
- **But at a level with no ready lesson, can `score90` or `beyondGoal` be done?** In practice, no:
  the lessons list shows only the current level's lessons (`lessons()` in
  [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts)), so there is nothing to
  play from the app. (The API itself would accept a ready lesson of another level, because
  `findLesson()` in [course-lookup.ts](../../../../apps/api/src/lessons/course-lookup.ts) filters
  on `id`, `lang` and `ready` but not on `level`. But no button leads there.) So the real reason to
  keep these two is the one above: the list must never be empty, so the course page always shows,
  even on a day when the challenge cannot be done.
- **The order is always `CHALLENGES`'s, never the input's.** `challengeFor` does not pick a
  challenge by name: it computes a **position** (`hash % length`) and takes what is at that
  position. So if the order of the list changed, the challenge would change too.

  `readyKinds` comes from the database (`findMany` with `distinct`, and no `orderBy`), and
  PostgreSQL does not promise any order then. Imagine the list kept the database's order. Same
  course, same day, so same hash, say position 0:

  | Call | Database order | List if it kept that order | Position 0 |
  | --- | --- | --- | --- |
  | 10:00 | `grammar`, `reading` | grammar, reading, score90, beyondGoal | grammar |
  | 10:05 | `reading`, `grammar` | reading, grammar, score90, beyondGoal | **reading** |

  The learner would reload the page and see another challenge. The real code filters `CHALLENGES`,
  whose order is fixed in the code. `readyKinds` only answers "is this kind there?", never "in
  which order?". So both calls give `grammar, reading, score90, beyondGoal`, and position 0 is
  `grammar` both times.

**Step 2: pick one, the same way every time.**

```ts
export function challengeFor(userLevelId: string, day: CourseDay, readyKinds: Iterable<LessonKind>): ChallengeCode {
  const possible = possibleChallenges(readyKinds);
  return possible[fmix32(fnv1a(`${userLevelId}:${day}`)) % possible.length];
}
```

The text `"<course id>:<day>"` goes through a hash, which gives a big number. `% possible.length`
turns it into a position in the list.

Say the hash of Alice's course and day is 23 (a made-up small number; the real one is a 32-bit
number):

| Alice's level | Possible list | Calculation | Challenge |
| --- | --- | --- | --- |
| every kind ready (6) | grammar, vocabulary, functions, reading, score90, beyondGoal | 23 % 6 = 5 | `beyondGoal` |
| French A1 (5) | grammar, vocabulary, functions, score90, beyondGoal | 23 % 5 = 3 | `score90` |
| nothing ready (2) | score90, beyondGoal | 23 % 2 = 1 | `beyondGoal` |

This is why a **level change during the day can change the day's challenge**: the list changes
length. Once a challenge is done, its code is saved (`lastChallengeCode`) and does not move.

The important idea: **the challenge is computed, not stored.** The same course on the same day
always gets the same challenge, on any server, at any time. So:

- no table of "today's challenges",
- no job at midnight to pick new ones,
- nothing to clean up.

The database only stores **when** a challenge was done and **which code** it was
(`lastChallengeDay`, `lastChallengeCode`, see [award-xp](../award-xp/README.md)).

**Why two hash steps?** FNV-1a alone has a weakness: the last bit of its output follows the last
bit of its input. Our inputs differ by one day at a time (`...:2026-01-01`, `...:2026-01-02`), so
`% 6` would jump between even and odd positions, day after day. Only three of the six challenges
could come on a given day. `fmix32` (the last step of MurmurHash3) mixes the bits: changing one
input bit changes about half the output bits. A test checks this over 600 days.

```ts
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
```

`Math.imul` multiplies like a 32-bit computer does: it wraps around. A normal `*` in JavaScript
works on decimals (doubles) and would give a different, too-big number. `>>> 0` turns the result
into a positive 32-bit integer.

**Why not `Math.random()`?** A random pick would have to be saved somewhere, or the learner would
see a new challenge on every reload.

### 3.5 `challengeMet`: did this finish do the challenge?

```ts
export function challengeMet(code: ChallengeCode, finish: { kind: LessonKind; score: number; doneCount: number; target: number }): boolean {
  switch (code) {
    case 'score90':    return finish.score >= 90;
    case 'beyondGoal': return finish.doneCount > finish.target;
    case 'grammar': case 'vocabulary': case 'functions': case 'reading':
      return finish.kind === code;
    default: {
      const unreachable: never = code;
      return unreachable;
    }
  }
}
```

- `score90` looks at **this attempt's** score, not the best score. Redoing a lesson already at 95
  and getting 50 does not meet it.
- `beyondGoal` uses `>`, not `>=`. `doneCount` is the number of lessons done today **after** this
  one, and `target` is the goal in lessons (a goal of 60 minutes is 6 lessons of 10 minutes). The
  6th lesson meets the goal, and only the **7th** is "beyond".
- The `default` branch with `never` is a TypeScript trick. If someone adds a 7th challenge and
  forgets it here, the code does not compile.

### 3.6 Achievements: `ACHIEVEMENTS`, `earned` and `progress`

The 16 achievements have **two shapes**:

```ts
export const ACHIEVEMENTS = [
  { code: 'firstLesson', stat: 'finished', target: 1 },   // a counter
  { code: 'passed10', stat: 'passed', target: 10 },
  // ... passed25, passed50, streak3, streak7, streak30, streak100, challenges10, challenges50
  { code: 'levelA1', level: 'A1' },                         // a CEFR level complete
  // ... levelA2 to levelC2
] as const satisfies readonly ({ code: string } & ({ stat: string; target: number } | { level: Level }))[];
```

| Group | Codes | Earned when |
| --- | --- | --- |
| Lessons | `firstLesson`, `passed10`, `passed25`, `passed50` | 1 lesson finished; 10, 25, 50 lessons passed |
| Streaks | `streak3`, `streak7`, `streak30`, `streak100` | best streak of 3, 7, 30, 100 days |
| Challenges | `challenges10`, `challenges50` | 10, 50 challenges done |
| Levels | `levelA1` ... `levelC2` | that CEFR level is complete |

A code is saved in the database (`UserAchievement`), so **a code never changes once shipped**.

`earned` is the list of what the numbers reach:

```ts
export function earned(stats: AchievementStats): AchievementCode[] {
  return ACHIEVEMENTS.filter((achievement) =>
    'level' in achievement
      ? stats.levels[achievement.level]?.complete === true
      : stats[achievement.stat] >= achievement.target,
  ).map((achievement) => achievement.code);
}
```

- A **counter** is earned when the stat reaches the target (`bestStreak >= 7`...).
- A **level** is earned when `levelProgress()` says it is `complete`: every ready lesson of the
  level attempted **and** at least 80% of them passed (`LEVEL_PASS_SHARE`, rounded up). Why not
  just compare the bar? An empty level has a target of 0, and `0 >= 0` would give the badge for
  nothing.
- `earned` says what is reached **now**. It does not know what was already saved. `award()` keeps
  only the new codes ([award-xp](../award-xp/README.md)).
- Once earned, an achievement is kept for good, even if new lessons are added to the level later.

`progress` gives the numbers for an achievement's bar:

```ts
if ('level' in achievement) {
  const level = stats.levels[achievement.level];
  if (level === undefined) return { current: 0, target: 0 };
  return {
    current: Math.min(level.attempted, level.total) + Math.min(level.passed, level.needed),
    target: level.total + level.needed,
  };
}
return { current: Math.min(stats[achievement.stat], achievement.target), target: achievement.target };
```

- A counter: "4 of 7 days". `Math.min` caps it, so the bar never overfills.
- A level has two conditions (all attempted, enough passed), so the bar adds both halves. It is
  full only when both are met. Example: 12 ready lessons, 10 needed, 12 attempted, 8 passed →
  `12 + 8 = 20` of `12 + 10 = 22`.

`AchievementStats` is typed from `ACHIEVEMENTS`: it has one number per `stat` an achievement names.
If someone adds an achievement with a new stat, the code that builds the stats no longer compiles
until it loads that stat.

## 4. Diagrams

### 4.1 Sequence: where the rules are called

The rules are called by two pieces of code from [award-xp](../award-xp/README.md): `award()` when
something is earned, and `lessons.service.ts` when the course page or the achievements page asks
for data.

```mermaid
sequenceDiagram
  autonumber
  participant AS as attempts.service (last exam page)
  participant LS as lessons.service applyFinish
  participant AW as gamification.ts award()
  participant RU as gamification.rules.ts
  participant DB as PostgreSQL

  AS->>LS: finish(score computed by the server)
  LS->>AW: award(tx, course, event finish)
  Note over AW: challenge already done today (lastChallengeDay)? then skip it
  AW->>DB: ready lesson kinds of the course's level
  AW->>RU: challengeFor(course.id, day, readyKinds)
  RU-->>AW: e.g. grammar
  AW->>RU: challengeMet(grammar, kind, score, doneCount, target)
  RU-->>AW: true or false
  AW->>RU: xpForFinish(countedToday, oldBest, score)
  RU-->>AW: e.g. 90
  AW->>DB: xp += total, challenge columns
  AW->>DB: counts: finished, passed, bestStreak, challengesDone, levels
  AW->>RU: earned(stats)
  RU-->>AW: codes reached now
  AW->>DB: createMany the new ones
  Note over LS,DB: later: GET today calls rankOf and challengeFor,<br/>GET achievements calls progress for each code
```

### 4.2 Decision: which challenge today?

```mermaid
flowchart TD
  A["challengeFor(courseId, day, readyKinds)"] --> B["possibleChallenges(readyKinds)"]
  B --> C{"for each of the 6 codes"}
  C -->|"score90 or beyondGoal"| K["keep"]
  C -->|"a lesson kind"| D{"the level has a ready lesson of this kind?"}
  D -->|"yes"| K
  D -->|"no"| X["drop"]
  K --> E["list of 2 to 6 codes, in CHALLENGES order"]
  X --> E
  E --> F["text = courseId:day"]
  F --> H["fnv1a(text), then fmix32"]
  H --> I["index = hash % list length"]
  I --> J["today's challenge = list[index]"]
```

### 4.3 Decision: is an achievement earned?

```mermaid
flowchart TD
  A["one achievement from ACHIEVEMENTS"] --> B{"'level' in achievement?"}
  B -->|"no: a counter"| C{"stats[stat] >= target?"}
  C -->|"yes"| E["earned"]
  C -->|"no"| N["not yet"]
  B -->|"yes: a CEFR level"| D{"levelProgress of that level computed?"}
  D -->|"no"| N
  D -->|"yes"| F{"complete: total > 0, attempted = total, passed >= needed?"}
  F -->|"yes"| E
  F -->|"no"| N
  E --> G["award() stores it only if it is not stored yet"]
```

## 5. A concrete example

Alice studies French. Her course row has the id `fixed-course-id` (the id the tests use). All four
lesson kinds are ready at her level. Today is **2026-01-05**. She has **250 XP**, a best streak
of **6 days**, 11 lessons finished (9 of them passed, at 70 or more) and 4 challenges done. She
already has `firstLesson` and `streak3`. Her daily goal is 60 minutes, which `target()` turns into
6 lessons, and this is her 2nd lesson today. She has not done today's challenge yet.

1. **Today's challenge.** `challengeFor('fixed-course-id', '2026-01-05', LESSON_KINDS)`: the list
   has all 6 codes, and the hash points to **`grammar`** (this exact value is pinned by a test).
2. She finishes a **grammar** lesson she has never done, with a score of **80**.
3. **XP for the finish.** `xpForFinish(true, null, 80)` = 10 + 80 = **90**.
4. **Challenge.** `challengeMet('grammar', { kind: 'grammar', score: 80, doneCount: 2, target: 6 })`
   → **true**. She gets `CHALLENGE_XP` = **30**.
5. **Goal.** 2 lessons out of 6: not met, so no `GOAL_XP`.
6. Total gained: 90 + 30 = **120**. New total: 250 + 120 = **370 XP**.
7. **Rank.** `rankOf(370)`: `8 × 370 / 100 = 29.6`, `√30.6 ≈ 5.53`, `(1 + 5.53) / 2 ≈ 3.27`
   → **rank 3**, bar from **300** to **600**. She went up from rank 2.
8. **Achievements.** After this lesson, Alice has 12 lessons finished, 10 passed, a best streak of
   6 days and 5 challenges done. Her level is not complete.

   `earned()` is the calculator: it looks at these numbers and lists **every** achievement they
   reach, old or new. It does not know what Alice already has, because it does not read the
   database. It goes through the list:

   | Achievement | Needs | Alice has | Reached? |
   | --- | --- | ---: | --- |
   | `firstLesson` | 1 lesson finished | 12 | yes |
   | `passed10` | 10 lessons passed | 10 | yes |
   | `passed25` | 25 lessons passed | 10 | no |
   | `streak3` | a 3-day streak | 6 | yes |
   | `streak7` | a 7-day streak | 6 | no |
   | `challenges10` | 10 challenges done | 5 | no |

   So `earned()` answers `['firstLesson', 'passed10', 'streak3']`.

   Then `award()` compares this list with what is **already saved** for Alice. `firstLesson` was
   saved after her very first lesson, and `streak3` on the day she reached 3 days in a row. So
   only **`passed10`** is new: this lesson took her from 9 passed to 10. Only that one is saved,
   and shown as "new".

Steps 3 to 8 are done by `award()`, in the same database transaction as the lesson result. See
[award-xp](../award-xp/README.md).

## 6. The tests

| File | Number | What it checks |
| --- | ---: | --- |
| [gamification.rules.spec.ts](../../../../apps/api/src/lessons/gamification.rules.spec.ts) | 32 | `xpForFinish` with the four examples above; `rankOf` at the edges (99 → rank 1, 100 → rank 2, 299 → 2, 300 → 3, 600 → 4), and each rank starts where the last one ended; `challengeFor` gives the same code for the same course and day, spreads the six codes over 600 days (each between 70 and 130 times), does **not** follow the day's parity, never picks `reading` without a ready reading lesson, and two exact values are pinned; `challengeMet` at 89 and 90, the redo at 50, `beyondGoal` at the 6th and 7th finish; `earned` and `progress` on counters, levels, an empty level and the order. |
| [gamification.test.ts](../../../../packages/shared/src/schemas/gamification.test.ts) | 22 | `CHALLENGES` starts with exactly `LESSON_KINDS` (the copy cannot drift); 16 unique achievement codes, one level code per CEFR level, the order kept; the four prices are 10, 20, 30, 100; each schema accepts good data and rejects bad data (see [schemas.md](schemas.md)). |

**Why pin the hash?** If someone changes the hash, nothing breaks, but every learner's challenge
of the day changes at once. The pinned test turns red, so the change has to be on purpose.

**Why test the prices?** In #132, nothing read `GOAL_XP` or `CHALLENGE_XP` yet. Without this test,
a typo in them would have shipped unseen.

Commands, from the repo root:

```sh
pnpm --filter @ft/api exec vitest run src/lessons/gamification.rules.spec.ts
pnpm --filter @ft/shared exec vitest run src/schemas/gamification.test.ts
make test    # every unit test of the repo
```

## 7. Concepts I must be able to explain

- **Pure functions, and why they make testing easy**: same input, same output. No database, no clock,
  no random. The service around them does the input and output.
- **Shared constants**: one file read by both the API and the web, so the rules shown on the page
  are the rules applied.
- **Deterministic pick with a hash**: same text, same number. `% length` to choose in a list.
  Why mixing (`fmix32`) is needed when inputs are very close.
- **32-bit math in JavaScript**: numbers are doubles, `Math.imul` and `>>> 0` give 32-bit results.
- **The rank formula**: triangular numbers, `n(n − 1) / 2`, and solving it back with a square root.
- **TypeScript types from data**: `as const`, `satisfies`, `(typeof ACHIEVEMENTS)[number]['code']`,
  and the `never` check in a `switch`.
- **Zod**: `z.enum`, `.refine` for rules between two fields (see [schemas.md](schemas.md)).
- **CommonJS import cycles**: why `gamification.ts` imports only `./item`.

## 8. Possible questions at the defence

**Q: Which three gamification features did you build, and why these?**

A: XP with ranks, a daily challenge and achievements. The subject asks for at least three and says
three done well are better than six done poorly. They fit a learning app: they reward finishing
lessons and coming back every day.

**Q: Why are the rules pure functions, outside the service?**

A: So they can be tested without a database, a clock or randomness. The service loads the numbers,
calls the rules and saves the answer. `gamification.rules.spec.ts` runs 32 tests in milliseconds.

**Q: How is the daily challenge chosen? Where is it stored?**

A: It is not stored. `challengeFor` hashes `"<course id>:<day>"` and takes the result modulo the
number of possible challenges. The same course and day always give the same code. Only the day it
was done and its code are saved, in `lastChallengeDay` and `lastChallengeCode`.

**Q: Why not use `Math.random()`?**

A: A random pick changes on every call. We would need a table to remember it, and a job at
midnight to pick the next one. The hash gives a different-looking challenge each day with nothing
to store.

**Q: Why two hash functions?**

A: FNV-1a alone keeps the parity of its input. Consecutive days differ by one, so with `% 6` the
pick would alternate between even and odd positions: only three challenges possible on a given day.
`fmix32` mixes the bits. A test checks it over 600 days.

**Q: Can a learner cheat to get XP?**

A: Not by sending a score: since #145 the server grades the answers it stored. Redoing a lesson
gives XP only once a day, plus only the points above the best score. XP never goes down.

**Q: Why say "rank" and not "level"?**

A: "Level" already means the CEFR level (A1 to C2), and both are shown on the same page. Two
meanings for one word would confuse the learner and the code.

**Q: Why are the ranks longer and longer?**

A: Rank n to n + 1 costs n × 100 XP. The first ranks come fast, to motivate. Later ranks take
longer, so a rank still means something after months.

**Q: What if a level has no reading lesson and the challenge is "reading"?**

A: That cannot happen since #180: `possibleChallenges` keeps a lesson kind only when the level has
a ready lesson of that kind. `score90` and `beyondGoal` are always possible.

**Q: If a level has no ready lesson at all, `score90` and `beyondGoal` are kept. But how can the
learner do them without a lesson?**

A: In practice they cannot: the lessons list shows only the current level, so there is nothing to
play. They are kept so that the list is never empty. `challengeFor` does `% possible.length`, and
`% 0` gives `NaN`, then an `undefined` challenge, and `ChallengeSchema` would make the whole course
page answer fail. With two codes always there, the page shows, even on a day when the challenge
cannot be done. (The API would accept a lesson of another level, since `findLesson()` does not
filter on the level, but no button in the app leads there.)

**Q: Why is the "level complete" achievement not just "the bar is full"?**

A: A level with no lessons has a bar of 0 out of 0, which would count as full. `earned` asks
`levelProgress().complete` instead, which needs at least one lesson.

**Q: Why are the constants in `packages/shared` and not in the API?**

A: The web page shows the rules ("10 XP per lesson", the rank thresholds). With one shared file,
the page cannot show a number the API does not use.

**Q: What happens if you add a 7th challenge?**

A: `challengeMet` no longer compiles (the `never` check) until it handles it, the shared test that
counts six codes fails, and the pinned hash test probably changes. It is hard to forget a place.
