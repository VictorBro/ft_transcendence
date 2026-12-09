# Award XP: storing what a finish or a goal change earned

> PR: **#180** (closes #95), "feat: 95 award xp".
> Module claimed for the evaluation: [Gamification](../../../modules/gamification.md) (Minor, 1 point).
> The rules this part calls (XP, challenge, achievements): [../gamification-rules/](../gamification-rules/README.md).
> The whole path of one request, file by file: [flow.md](flow.md).

## 1. What it is for

[gamification-rules](../gamification-rules/README.md) is the calculator: pure functions that
read numbers and give an answer. This part is **the person who uses the calculator**. When a
learner finishes a lesson, or lowers their daily goal, `award()`:

1. **reads** what the rules need from the database (the ready lesson kinds, the counts of
   results, the achievements already stored);
2. **asks** the rules (`xpForFinish`, `challengeFor`, `challengeMet`, `earned`);
3. **writes** the answer: XP on the course row, the challenge columns, one row per new
   achievement;
4. **returns** what was gained, so the results page can show "+120 XP, challenge done, new
   badge: 10 lessons passed".

All of this happens **inside the same database transaction** as the lesson result. Either
everything is saved, or nothing is. And the course row is **locked** during that transaction, so
two finishes at the same moment cannot both win the day's challenge.

The part also adds the two reads of what was stored: the XP, rank and challenge in
`GET /api/courses/:lang/today`, and the new route `GET /api/courses/:lang/achievements`.

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Transaction** | A group of database writes that succeed or fail together. If one write fails, PostgreSQL cancels all of them ("rollback"). In Prisma: `prisma.$transaction(async (tx) => { ... })`, and every write uses `tx`. |
| **`tx`** | The Prisma client of the current transaction (`Prisma.TransactionClient`). A write with `tx` is part of the transaction. A write with `this.prisma` would not be. |
| **Lock (`FOR UPDATE`)** | A SQL clause that reserves a row until the transaction ends. A second transaction that asks for the same row **waits** until the first one has finished, then reads what it wrote. |
| **Course row** | The `UserLevel` row: one language for one learner. It holds `xp`, `streak`, `bestStreak`, `lastChallengeDay`... |
| **Course day** | The date (`YYYY-MM-DD`) in the learner's time zone, never earlier than a day already recorded. Computed by `currentDay()` (Luca's `goal.ts`). |
| **Increment** | `xp: { increment: 120 }` tells PostgreSQL "add 120 to what is stored", instead of "store this number". |
| **Upsert** | "Update or insert": update the row if it exists, create it if not. |
| **Primary key** | The columns that identify a row. Two rows can never have the same key. For `UserAchievement`, it is the pair `(userLevelId, code)`. |
| **Migration** | A SQL file that changes the database structure. Prisma runs them in order. |
| **e2e test (Supertest)** | A test that starts the real NestJS app with a real database and sends real HTTP requests. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [apps/api/src/lessons/gamification.ts](../../../../apps/api/src/lessons/gamification.ts) | `award()`, and the helpers it uses: `readyKinds`, `challengeJustDone`, `statsAfter`. Types `AwardEvent` and `Award`. | me (#180) |
| [apps/api/prisma/migrations/20261107184854_add_gamification/migration.sql](../../../../apps/api/prisma/migrations/20261107184854_add_gamification/migration.sql) | Adds 4 columns to `UserLevel` (`xp`, `lastChallengeDay`, `lastChallengeCode`, `challengesDone`) and creates the `UserAchievement` table. | me (#180) |
| [apps/api/prisma/schema.prisma](../../../../apps/api/prisma/schema.prisma) | The same changes in the Prisma schema (`UserLevel` fields, `model UserAchievement`). The rest of the file is the team's. | me for these lines (#180) |
| [apps/api/src/lessons/lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | `applyFinish()` calls `award()`. `today()` sends `xp`, `challenge`, `earnedToday`. `achievements()` builds the page data. `challengeOfToday()`. | me: `applyFinish` (#190, award call in #180), `achievements()`, `challengeOfToday()` and the 3 new fields of `today()` (#180). `today()` itself and `load()` are Endrit's (#128). In #196, Luca changed which list `today()` passes to `challengeOfToday`. |
| [apps/api/src/courses/courses.service.ts](../../../../apps/api/src/courses/courses.service.ts) | `setGoal()`: changing the daily goal can meet the day, so it calls `award()` too. | **Luca** (#141): the lock and the goal write. Me (#180): 3 lines (`currentDay`, `meetGoal`, `award`) and the comment. **Victor** (#181): the socket event sent after the commit. |
| [apps/api/src/lessons/goal.ts](../../../../apps/api/src/lessons/goal.ts) | `lockCourse`, `currentDay`, `meetGoal`, `dayOf`, `GoalOutcome`. | **Luca** (#141), not mine. I only call it. |
| [apps/api/src/lessons/attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts) | `submit()`: the last page of an attempt calls `applyFinish()`. | me (#190) for that call |
| [apps/api/src/lessons/lessons.controller.ts](../../../../apps/api/src/lessons/lessons.controller.ts) | The route `GET achievements`. | me for that route (#180) |
| [apps/api/src/lessons/lessons.dto.ts](../../../../apps/api/src/lessons/lessons.dto.ts) | `AchievementListDto`, for Swagger. | me for that line (#180) |
| [packages/shared/src/schemas/lesson.ts](../../../../packages/shared/src/schemas/lesson.ts) | `FinishResultSchema`: what a finish answers. | Bastian (#103) wrote it; I added `xpGained`, `challengeJustDone`, `newAchievements` (#180) |
| [apps/api/test/gamification.e2e-spec.ts](../../../../apps/api/test/gamification.e2e-spec.ts) | 18 e2e tests, real database, real HTTP. | me (#180) |
| [apps/api/src/courses/courses.service.spec.ts](../../../../apps/api/src/courses/courses.service.spec.ts) | Unit tests of `setGoal`, with a fake database. | Luca (#141) for most of `setGoal`'s tests; me (#180) for the XP and `streak7` ones |
| [apps/api/test/finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | e2e tests of a finish: result, goal, streak. | mostly Luca (#141), then me (#190, a few lines in #180) |

**What I rely on that is not mine.** `lockCourse()` and `meetGoal()` are Luca's (#141), in
[goal.ts](../../../../apps/api/src/lessons/goal.ts):

- `lockCourse()` runs `SELECT ... FOR UPDATE` on the course row, then reads it with Prisma. It is
  what makes two finishes at the same moment run one after the other.
- `meetGoal()` counts the lessons finished on the course day. If that reaches the daily goal for
  the first time that day, it moves the streak and writes it. It returns a `GoalOutcome`:
  `justMet`, `doneCount`, `streak`, `bestStreak`.

`award()` was written to plug into them: it takes the `tx` and the locked row from the caller, and
it reads the streak from what `meetGoal()` returned.

### File diagram

```mermaid
flowchart LR
  subgraph callers["Who calls award()"]
    AT["attempts.service.ts<br/>submit(): last page"]
    LS["lessons.service.ts<br/>applyFinish()"]
    CS["courses.service.ts<br/>setGoal() (Luca, #141)"]
  end
  subgraph mine["gamification.ts (mine, #180)"]
    AW["award()"]
    CJ["challengeJustDone()"]
    RK["readyKinds()"]
    SA["statsAfter()"]
  end
  G["goal.ts (Luca, #141)<br/>lockCourse, currentDay, meetGoal"]
  R["gamification.rules.ts<br/>xpForFinish, challengeFor,<br/>challengeMet, earned"]
  RR["roadmap.rules.ts<br/>target, levelProgress"]
  DB[("PostgreSQL<br/>UserLevel, LessonResult,<br/>UserAchievement, Lesson")]

  AT --> LS
  LS --> G
  CS --> G
  LS --> AW
  CS --> AW
  AW --> CJ --> RK
  AW --> SA
  CJ --> R
  AW --> R
  SA --> RR
  CJ --> RR
  RK --> DB
  SA --> DB
  AW --> DB
```

## 3. The code, piece by piece

### 3.1 The database: what is stored

The migration adds 4 columns to the course row:

```sql
ALTER TABLE "UserLevel" ADD COLUMN     "challengesDone" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastChallengeDay" DATE,
ADD COLUMN     "lastChallengeCode" TEXT,
ADD COLUMN     "xp" INTEGER NOT NULL DEFAULT 0;
```

| Column | Meaning |
| --- | --- |
| `xp` | The XP total. The rank is **not** stored: `rankOf(xp)` computes it when needed. |
| `lastChallengeDay` | The last course day the challenge was done. `null` if never. |
| `lastChallengeCode` | Which challenge it was, that day. |
| `challengesDone` | How many challenges were done, ever. Read by `challenges10` and `challenges50`. |

And one table for the achievements:

```sql
CREATE TABLE "UserAchievement" (
    "userLevelId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserAchievement_pkey" PRIMARY KEY ("userLevelId","code")
);
-- ... foreign key to UserLevel, ON DELETE CASCADE
```

- **One row per earned achievement.** An achievement not earned has no row.
- **The primary key is `(userLevelId, code)`**: the database itself refuses to store the same
  achievement twice for one course.
- **`day`** is the course day it was earned. The page shows it, and `today()` uses it to list
  "earned today".
- **`ON DELETE CASCADE`**: when the course (or the user) is deleted, its achievements go too. An
  e2e test checks it ("removes the achievements with the user").

What is **not** stored: today's challenge before it is done, the rank, the bars of the
achievements. They are all computed from the stored numbers.

### 3.2 `AwardEvent`: what happened

```ts
export type AwardEvent =
  | {
      type: 'finish';
      goal: GoalOutcome;                          // what meetGoal returned
      lesson: { kind: LessonKind; level: Level }; // for the challenge and levelA1...levelC2
      score: number;                              // this attempt's score
      oldBest: number | null;                     // the best before, null on a first finish
      countedToday: boolean;
    }
  | { type: 'goal'; goal: GoalOutcome };
```

Two things can earn something:

- **a finish**: a lesson ended. It can earn lesson XP, goal XP, the challenge, achievements.
- **a goal change**: the learner lowered their daily goal, and the lessons already done today now
  reach it. It can earn goal XP and the streak achievements. Nothing else: no lesson was played.

The `|` makes a **union type**: an event is one shape **or** the other. The `type` field says
which. Inside `if (event.type === 'finish')`, TypeScript knows `event.score` exists.

**Why `goal` comes from `meetGoal()`, not from the course row.** `lockCourse()` loaded the row
**before** `meetGoal()` wrote the new streak. Example: Alice had a 6-day streak, and this finish
meets today's goal. The loaded row still says `bestStreak: 6`. `meetGoal()` returns
`bestStreak: 7`. If `award()` read the row, it would miss `streak7`. So the event carries the
`GoalOutcome`, and `statsAfter()` reads `event.goal.bestStreak`.

### 3.3 `award()`: the main function

```ts
export async function award(tx, course, day, event): Promise<Award> {
  // A goal change that does not meet the day gains nothing and moves no stat.
  if (event.type === 'goal' && !event.goal.justMet) {
    return { xpGained: 0, challengeJustDone: false, newAchievements: [] };
  }
  // ...
```

**Step 0: leave early.** A goal change that does not meet the day changes nothing (no XP, no
counter moved), so there is nothing to read or write.

```ts
  const challengeCode =
    event.type === 'finish' ? await challengeJustDone(tx, course, day, event) : null;
  const challenge = challengeCode !== null;
```

**Step 1: the challenge.** Only a finish can do it. `challengeJustDone()` (3.4) returns the code
if this finish does today's challenge for the first time, else `null`.

```ts
  const xpGained =
    (event.type === 'finish' ? xpForFinish(event.countedToday, event.oldBest, event.score) : 0) +
    (event.goal.justMet ? GOAL_XP : 0) +
    (challenge ? CHALLENGE_XP : 0);
```

**Step 2: the XP.** Three parts, added together:

| Part | When | How much |
| --- | --- | --- |
| the lesson | a finish | `xpForFinish(...)`: 10 if it counts today, plus the points above the old best (see [gamification-rules 3.2](../gamification-rules/README.md)) |
| the goal | `meetGoal()` just met the day | `GOAL_XP` = 20 |
| the challenge | step 1 found it | `CHALLENGE_XP` = 30 |

```ts
  if (xpGained > 0) {
    await tx.userLevel.update({
      where: { id: course.id },
      data: {
        xp: { increment: xpGained },
        ...(challenge && {
          lastChallengeDay: new Date(day),
          challengesDone: { increment: 1 },
          lastChallengeCode: challengeCode,
        }),
      },
    });
  }
```

**Step 3: write the course row.**

- `if (xpGained > 0)`: nothing gained, no write. A challenge always gives 30 XP, so "no XP" also
  means "no challenge".
- `xp: { increment: xpGained }`: "add to what is stored". See the next point for why.
- `...(challenge && { ... })`: the **spread** `...` copies the fields of an object into this one.
  If `challenge` is `false`, `false && {...}` gives `false`, and `...false` adds nothing. If it is
  `true`, the three challenge columns are added. It is a short way to write "add these fields only
  if".

**Only these 4 columns are written. Never the whole row.** `meetGoal()` may have just written
`streak`, `bestStreak` and `lastGoalDay` on the same row. `course` is the row loaded **before**
that. If `award()` wrote back `course.streak`, it would put the old streak back and erase
`meetGoal()`'s work. So `award()` names only its own columns, and adds to `xp` instead of setting
it.

```ts
  const challengesDone = course.challengesDone + (challenge ? 1 : 0);
  const stats = await statsAfter(tx, course, event, challengesDone);
```

**Step 4: the numbers for the achievements.** `statsAfter()` (3.5) counts what `earned()` reads.
`challengesDone` is computed here, not read again: the row was loaded before step 3, so it is the
old count plus this challenge.

```ts
  const stored = await tx.userAchievement.findMany({
    where: { userLevelId: course.id },
    select: { code: true },
  });
  const have = new Set(stored.map((row) => row.code));
  const newAchievements = earned(stats).filter((code) => !have.has(code));
```

**Step 5: keep only the new ones.** `earned()` lists **everything** the numbers reach, old or new.
We remove what is already stored. A `Set` is a list without duplicates, with a fast `has()`.

```ts
  if (newAchievements.length > 0) {
    // skipDuplicates on top of the lock: the primary key stores a code once, whatever happens.
    await tx.userAchievement.createMany({
      data: newAchievements.map((code) => ({ userLevelId: course.id, code, day: new Date(day) })),
      skipDuplicates: true,
    });
  }

  return { xpGained, challengeJustDone: challenge, newAchievements };
}
```

**Step 6: store the new achievements**, all in one `INSERT`, with today's course day.
`skipDuplicates: true` turns a duplicate key into "skip this row" instead of an error. With the
lock, a duplicate should not happen. This is a second safety net.

**Step 7: return** what was gained. `applyFinish()` puts it in the finish answer.

### 3.4 `challengeJustDone()` and `readyKinds()`: once a day

```ts
async function challengeJustDone(tx, course, day, event): Promise<ChallengeCode | null> {
  if (course.lastChallengeDay !== null && dayOf(course.lastChallengeDay) === day) {
    return null;                          // already done today
  }
  const code = challengeFor(course.id, day, await readyKinds(tx, course));
  const met = challengeMet(code, {
    kind: event.lesson.kind,
    score: event.score,
    doneCount: event.goal.doneCount,      // after this finish
    target: target(DailyGoalSchema.parse(course.dailyGoal)),
  });
  return met ? code : null;
}
```

1. **Already done today?** Then stop: the challenge pays once per day. `dayOf()` (Luca's) turns
   the stored date into `YYYY-MM-DD`.
2. **Which challenge today?** `challengeFor()` from the rules, with the ready kinds of the level.
3. **Did this finish do it?** `challengeMet()` from the rules. `doneCount` is the count **after**
   this finish, so the 7th lesson with a goal of 6 does `beyondGoal`.

```ts
export async function readyKinds(db, course): Promise<LessonKind[]> {
  if (course.level === null) return [];
  const rows = await db.lesson.findMany({
    where: { lang: course.lang, level: course.level, ready: true },
    select: { kind: true },
    distinct: ['kind'],
  });
  return rows.map((row) => row.kind);
}
```

The lesson kinds that have at least one **ready** lesson at the course's level. `distinct` gives
each kind once. `GET today` reads the same thing (from the lessons it already loaded, in
`challengeOfToday()`), so the challenge shown and the challenge paid are the same.

**Why store `lastChallengeCode`?** The challenge depends on the level's ready kinds. If the learner
changes level in the afternoon, the challenge computed again could be another one. So once the
challenge is done, `GET today` shows the **stored** code, not a new one:

```ts
function challengeOfToday(course, day, lessons) {
  const done = course.lastChallengeDay !== null && dayOf(course.lastChallengeDay) === day;
  if (done && course.lastChallengeCode !== null) {
    return { code: ChallengeCodeSchema.parse(course.lastChallengeCode), done };
  }
  const readyKinds = lessons.filter((lesson) => lesson.ready).map((lesson) => lesson.kind);
  return { code: challengeFor(course.id, day, readyKinds), done };
}
```

An e2e test checks it: "keeps a done challenge under the code it was done under, after a level
change".

### 3.5 `statsAfter()`: the numbers `earned()` reads

```ts
async function statsAfter(tx, course, event, challengesDone): Promise<AchievementStats> {
  const finished = await tx.lessonResult.count({ where: { userLevelId: course.id } });
  const passed = await tx.lessonResult.count({
    where: { userLevelId: course.id, score: { gte: LESSON_PASS_MARK } },
  });
  const stats = { finished, passed, bestStreak: event.goal.bestStreak, challengesDone, levels: {} };

  if (event.type === 'finish') {
    const level = event.lesson.level;
    // ... read that level's lessons and this course's results at that level
    stats.levels[level] = levelProgress(lessons, results /* ... */);
  }
  return stats;
}
```

| Stat | Where it comes from |
| --- | --- |
| `finished` | count of `LessonResult` rows. One row per lesson, so a lesson done 3 times counts once. |
| `passed` | the rows with `score >= LESSON_PASS_MARK` (70). The stored score is the best one. |
| `bestStreak` | `event.goal.bestStreak`: **after** `meetGoal()` (see 3.2). |
| `challengesDone` | given by `award()`: old count + this challenge. |
| `levels` | only the **finished lesson's** level, through `levelProgress()` (mine, #120). |

**Why only one level?** A finish can only complete the level of its own lesson. The other levels
did not change, so there is nothing new to earn there. A goal change completes no level, so
`levels` stays empty. And `earned()` treats a level that is not there as "not complete" (see
[gamification-rules 3.6](../gamification-rules/README.md)).

**The counts are read after the write.** `applyFinish()` writes the `LessonResult` row **before**
calling `award()`, and everything is in the same transaction. So `count()` already sees this
lesson.

**"One query at a time"**: the comment in the code says why the queries are not run with
`Promise.all`. A transaction runs on one database connection, so they would wait for each other
anyway.

### 3.6 `applyFinish()`: the caller on a finish

```ts
export async function applyFinish(tx, course, lesson, score, timeZone, now) {
  const day = await currentDay(tx, course, timeZone, now);
  const old = await tx.lessonResult.findUnique({ /* this course, this lesson */ });

  const result = merge(old ? toRuleResult(old) : undefined, lesson, score, day, now);
  await tx.lessonResult.upsert({ /* score: the best of the two, day: today */ });

  const goal = await meetGoal(tx, course, day);
  // A lesson finished twice in a day counts once: the first time.
  const countedToday = old === null || dayOf(old.day) !== day;
  const rewards = await award(tx, course, day, {
    type: 'finish', goal, lesson, score,
    oldBest: old?.score ?? null,
    countedToday,
  });
  return shared.player.ResultsFinishSchema.parse({
    countedToday, doneCount: goal.doneCount, target: /* ... */, goalJustMet: goal.justMet,
    best: result.score,
    ...rewards,               // xpGained, challengeJustDone, newAchievements
  });
}
```

The order matters:

1. **the result first**, so the counts see this lesson;
2. **then the goal** (`meetGoal`, Luca's), so the streak is up to date;
3. **then `award()`**, with what `meetGoal()` returned.

- `old` is read **before** the upsert: it gives `oldBest` (the stored best, or `null` on a first
  finish) and `countedToday` (`true` if the lesson had no result today yet).
- `old?.score ?? null`: `?.` gives `undefined` if `old` is `null`; `??` replaces `undefined` (or
  `null`) with `null`.
- `...rewards` copies the three fields of `Award` into the answer.

`applyFinish()` does not open the transaction and does not lock. Its caller did:
`attempts.service.ts` `submit()` (the last page of a real attempt), or `LessonsService.finish()`
(used only by the demo replay of the seed, "no route calls it").

### 3.7 `setGoal()`: the caller on a goal change (Luca's method)

```ts
async setGoal(user, lang, dto, now) {
  const course = await this.prisma.$transaction(async (tx) => {
    const locked = checkCourse(await lockCourse(tx, user.id, lang));       // Luca
    const course = await tx.userLevel.update({ /* dailyGoal: dto.dailyGoal */ }); // Luca
    // ...
    const day = await currentDay(tx, course, user.timeZone, now);           // me (#180)
    const goal = await meetGoal(tx, course, day);                           // me (#180)
    await award(tx, course, day, { type: 'goal', goal });                   // me (#180)
    return CourseSchema.parse(course);
  });
  this.sockets.toUser(user.id, SERVER_EVENTS.COURSE_UPDATED, { lang });   // Victor (#181)
  return course;
}
```

Luca's #141 already met the day when the goal is lowered. I added the `award()` call, so a lower
goal that meets the day gains `GOAL_XP` and can earn `streak7`, like a finish would. The answer of
this route does not change: it is still the course. The page reads the new XP from `GET today`.

### 3.8 The reads: `today()` and `achievements()`

`GET today` (Endrit's method, #128) got three fields from me:

```ts
xp: { total: course.xp, ...rankOf(course.xp) },
challenge: challengeOfToday(course, day, lessons),
earnedToday: ACHIEVEMENTS.map((achievement) => achievement.code).filter((code) =>
  earnedCodes.has(code),
),
```

- `xp`: the stored total, and the rank computed from it.
- `challenge`: today's code and `done` (3.4).
- `earnedToday`: the codes whose `day` is today, in the order of `ACHIEVEMENTS`, not the order of
  the rows.

`GET achievements` (mine) answers all 16 achievements, with their bars:

```ts
const stats: AchievementStats = {
  finished: results.length,
  passed: results.filter((result) => statusOf(result) === 'done').length,
  bestStreak: course.bestStreak,
  challengesDone: course.challengesDone,
  levels: Object.fromEntries(LEVELS.map((level) => [level, levelProgress(/* ... */)])),
};
return AchievementListSchema.parse({
  items: ACHIEVEMENTS.map((achievement) => ({
    code, day: days.get(code) ?? null, ...progress(code, stats), level: /* ... */
  })),
});
```

Here, **all 6 levels** are computed, because the page draws the 6 level bars. `day` is the stored
day, or `null` if not earned. Same checks as `today`: 404 without a course, 409 before the
placement test.

**A bar can go down, a badge cannot.** The bar is the current state. If a level later gets a new
ready lesson, its bar drops, but the stored achievement keeps its row and its day.

## 4. Diagrams

### 4.1 Sequence: the last page of an attempt

```mermaid
sequenceDiagram
  autonumber
  participant W as Browser
  participant AT as attempts.service submit()
  participant G as goal.ts (Luca)
  participant LS as applyFinish()
  participant AW as award()
  participant DB as PostgreSQL

  W->>AT: POST .../attempt/pages/:index (last page)
  AT->>DB: BEGIN
  AT->>G: lockCourse()
  G->>DB: SELECT ... FOR UPDATE (a second finish waits here)
  AT->>LS: applyFinish(tx, course, lesson, score)
  LS->>DB: read the old result, upsert the new one
  LS->>G: meetGoal(tx, course, day)
  G-->>LS: justMet, doneCount, streak, bestStreak
  LS->>AW: award(tx, course, day, finish event)
  AW->>DB: ready kinds (if the challenge is not done today)
  AW->>DB: UPDATE UserLevel: xp += gained, challenge columns
  AW->>DB: counts, level progress, stored codes
  AW->>DB: INSERT the new UserAchievement rows
  AW-->>LS: xpGained, challengeJustDone, newAchievements
  LS-->>AT: finish answer
  AT->>DB: COMMIT (the lock is released)
  AT-->>W: results page data
```

### 4.2 Decision: what does this event earn?

```mermaid
flowchart TD
  A["award(event)"] --> B{"goal change that did not meet the day?"}
  B -->|"yes"| Z["return 0 XP, nothing new"]
  B -->|"no"| C{"a finish?"}
  C -->|"no: goal change"| X["xp = GOAL_XP"]
  C -->|"yes"| D{"challenge already done today?"}
  D -->|"yes"| E["no challenge"]
  D -->|"no"| F{"challengeMet(today's code)?"}
  F -->|"yes"| G["challenge: +CHALLENGE_XP"]
  F -->|"no"| E
  E --> H["xp = xpForFinish + GOAL_XP if justMet + challenge XP"]
  G --> H
  X --> I{"xp > 0?"}
  H --> I
  I -->|"yes"| J["UPDATE xp increment, challenge columns"]
  I -->|"no"| K["no write"]
  J --> L["statsAfter, earned, minus stored"]
  K --> L
  L --> M{"new codes?"}
  M -->|"yes"| N["createMany, skipDuplicates"]
  M -->|"no"| O["return"]
  N --> O
```

### 4.3 Decision: two finishes at the same moment

```mermaid
flowchart TD
  A["finish 1 and finish 2 arrive together"] --> B["both: lockCourse"]
  B --> C["finish 1 gets the row; finish 2 waits"]
  C --> D["finish 1: challenge met, lastChallengeDay = today, COMMIT"]
  D --> E["finish 2 gets the row, reads lastChallengeDay = today"]
  E --> F["challengeJustDone: already done today, null"]
  F --> G["finish 2 gains its lesson XP only"]
```

## 5. A concrete example

Alice, the same as in [gamification-rules section 5](../gamification-rules/README.md). Before her
lesson, in the database:

| Table | Values |
| --- | --- |
| `UserLevel` | `xp` 250, `bestStreak` 6, `challengesDone` 4, `lastChallengeDay` 2026-01-04, `dailyGoal` 60 |
| `LessonResult` | 11 rows (9 with a score of 70 or more), 1 of them on 2026-01-05 |
| `UserAchievement` | `firstLesson`, `streak3` |

She sends the last page of a **grammar** lesson she has never done. The server scores it **80**.

1. `submit()` opens the transaction and calls `lockCourse()`: the course row is locked.
2. `applyFinish()`: `currentDay()` gives **2026-01-05**. `old` is `null` (never done).
3. The `LessonResult` row is created: score 80, day 2026-01-05. Now 12 rows, 10 of them passed.
4. `meetGoal()`: 2 lessons today, the goal is 6 lessons. Not met. It returns
   `{ justMet: false, doneCount: 2, streak: ..., bestStreak: 6 }`.
5. `countedToday` = `true` (`old` is `null`). `award()` is called with
   `{ type: 'finish', score: 80, oldBest: null, countedToday: true, lesson: { kind: 'grammar', ... } }`.
6. Not a goal change, so no early return.
7. `challengeJustDone()`: `lastChallengeDay` is 2026-01-04, not today, so go on. `readyKinds()`
   returns the 4 kinds. `challengeFor()` gives **`grammar`**. `challengeMet()` → `true`.
8. `xpGained` = `xpForFinish(true, null, 80)` (90) + 0 (goal not met) + 30 (challenge) = **120**.
9. One `UPDATE` on `UserLevel`: `xp` + 120 → **370**, `lastChallengeDay` 2026-01-05,
   `challengesDone` + 1 → **5**, `lastChallengeCode` `grammar`.
10. `statsAfter()`: `finished` 12, `passed` 10, `bestStreak` 6, `challengesDone` 5, and the
    progress of her level.
11. `earned()` → `['firstLesson', 'passed10', 'streak3']`. Stored: `firstLesson`, `streak3`. New:
    **`passed10`**.
12. One `INSERT` into `UserAchievement`: `passed10`, day 2026-01-05.
13. `award()` returns `{ xpGained: 120, challengeJustDone: true, newAchievements: ['passed10'] }`.
14. The finish answer: `countedToday: true, doneCount: 2, target: 6, goalJustMet: false, best: 80,
    xpGained: 120, challengeJustDone: true, newAchievements: ['passed10']`.
15. `COMMIT`. The lock is released.

**If she redoes the same lesson right after, with 60:** `old` is the row from step 3.
`countedToday` is `false` (already done today) and `oldBest` is 80. `xpForFinish(false, 80, 60)`
= 0. The goal is not met, and the challenge is already done today. `xpGained` = 0: **no
`UPDATE`**. `earned()` gives the same 3 codes, all stored: nothing new. The best score stays 80.

## 6. The tests

| File | Number | What it checks |
| --- | ---: | --- |
| [gamification.e2e-spec.ts](../../../../apps/api/test/gamification.e2e-spec.ts) | 18 | Real app, real database. The challenge shown is the one paid; never a kind with no ready lesson; **two last pages at the same moment pay the challenge once**; `GOAL_XP` on the finish that meets a goal of 30, and only on it; `GOAL_XP` once when the goal drops from 60 to 30 (and not again after 60 → 30 a second time); `streak7` from a lower goal; a lower retake gains nothing and never loses XP; a higher retake gains only the difference; `streak7` from a finish, once; `levelA1` from the finish that completes A1, not before; `today` shows the exact XP, rank, challenge and `earnedToday`; the done challenge keeps its code after a level change; the 16 achievements with their days; an attempt closed before #95 still reads; 404 and 409 on the achievements route; achievements deleted with the user; Swagger documents the route. |
| [courses.service.spec.ts](../../../../apps/api/src/courses/courses.service.spec.ts) | 3 of mine | `setGoal` with a fake database: exactly `xp: { increment: 20 }` when the lower goal meets the day; `streak7` stored when the streak goes from 6 to 7; no XP and no achievement read while the goal is not reached. |
| [finish.e2e-spec.ts](../../../../apps/api/test/finish.e2e-spec.ts) | 15 | Mostly Luca's: the result, the goal and the streak of a finish. I adapted it in #180 for the new fields of the answer. |

**How does the race test work?** It opens its own transaction and takes the course lock itself.
While it holds it, it sends the two last pages. Both block on `lockCourse()`. The test waits until
PostgreSQL shows 2 sessions waiting behind its own (`waitForBlocked`, which asks
`pg_blocking_pids`; the helper is copied from Luca's `finish.e2e-spec.ts`), then lets the lock go. The two finishes then
run one after the other. The test checks that exactly one has `challengeJustDone: true`, and that
`challengesDone` is 1.

Commands, from the repo root:

```sh
# unit tests, no database
pnpm --filter @ft/api exec vitest run src/courses/courses.service.spec.ts

# e2e: the database and Redis must run, with the Makefile's DATABASE_URL
make stores-up
make ci            # everything CI runs, the Supertest e2e suite included
```

`make ci` runs every check. To run only these two e2e files, the variables `DATABASE_URL`,
`REDIS_URL` and `SESSION_SECRET` must be set as the Makefile sets them, then:

```sh
pnpm --filter @ft/api exec vitest run --config vitest.config.e2e.mts test/gamification.e2e-spec.ts test/finish.e2e-spec.ts
```

(If `@ft/shared` was changed since its last build, run `pnpm --filter @ft/shared build` first: the
API imports its built files.)

## 7. Concepts I must be able to explain

- **Transactions**: all or nothing. Why the result, the goal and the rewards are in one.
- **Row lock (`FOR UPDATE`)**: what it does, why two finishes at once then run one after the
  other, and why that makes "once a day" true. The lock is Luca's `lockCourse()`.
- **Pure rules vs service**: `award()` reads and writes, the rules decide.
- **Write only your own columns**: why `award()` never writes back the whole row, and why `xp` is
  an increment.
- **Data computed, not stored**: the rank, the challenge before it is done, the bars.
- **Primary key as a safety net**: `(userLevelId, code)` + `skipDuplicates`.
- **Union types**: `AwardEvent` is a finish or a goal change, `type` tells which.
- **e2e vs unit tests**: the unit tests of `setGoal` use a fake database; the e2e tests use the
  real one and real HTTP, which is the only way to test a race.

## 8. Possible questions at the defence

**Q: Where is the XP stored, and the rank?**

A: The XP total is a column of the course row, `UserLevel.xp`. The rank is not stored: `rankOf()`
computes it from the XP each time `GET today` is read. Storing it would mean two values that can
disagree.

**Q: Why is `award()` called inside the caller's transaction, and not in its own?**

A: So the lesson result, the streak and the rewards are saved together or not at all. If the
rewards failed after the result was saved, the learner would have a finished lesson with no XP.
And the caller already holds the course lock: a second transaction could not take it.

**Q: Two tabs send the last page at the same moment, and both do the challenge. What happens?**

A: Both call `lockCourse()`, which is `SELECT ... FOR UPDATE`. The first one gets the row, the
second waits. The first writes `lastChallengeDay` = today and commits. The second then reads the
row again, sees the challenge done today, and gains only its lesson XP. The e2e test "awards the
challenge once when two last pages that both do it arrive together" checks exactly this.

**Q: Why `xp: { increment }` and not `xp: course.xp + xpGained`?**

A: `award()` writes only its own columns. `meetGoal()` may have just written the streak on the
same row. Writing only `xp` (as an increment) and the challenge columns never undoes that. Under
the lock, both forms would give the same number, but the increment does not depend on the row
loaded earlier.

**Q: Why does `award()` read `bestStreak` from `meetGoal()` and not from the course row?**

A: The row was loaded before `meetGoal()` wrote. If this finish turns a 6-day streak into 7, the
row still says 6. Reading it would miss `streak7`. The e2e test "returns streak7 from the finish
that turns a streak of 6 into 7, and only once" checks it.

**Q: How do you make sure an achievement is never stored twice?**

A: Three ways. `award()` removes the codes already stored before inserting. The lock stops two
finishes from doing it at the same time. And the primary key `(userLevelId, code)` makes the
database refuse a duplicate, with `skipDuplicates` turning that into a skip instead of an error.

**Q: Why store `lastChallengeCode`, if the challenge can be computed?**

A: It can be computed from the course, the day and the ready kinds of the level. If the learner
changes level after doing the challenge, the computed one may change. The stored code keeps
showing the challenge they actually did.

**Q: A learner lowers their goal from 60 to 30 minutes after three lessons. What do they gain?**

A: The day is now met (3 lessons, goal 3). `setGoal()` calls `meetGoal()`, which writes the
streak, then `award()` with a goal event: `GOAL_XP` = 20, and maybe a streak achievement. No lesson
XP and no challenge: no lesson was played. If they go back to 60 and down to 30 again, nothing
more: the day is already met. The e2e test "adds GOAL_XP once when the goal drops from 60 to 30
after three finishes" checks it.

**Q: Why does `statsAfter()` compute only one level?**

A: A finish can only complete the level of its own lesson. The other levels did not change. Loading
them would cost queries for nothing. The achievements page, on the other hand, computes all 6,
because it draws the 6 bars.

**Q: Which part of this is yours, and which is not?**

A: Mine: `gamification.ts`, the migration and the new Prisma fields, the award call in
`applyFinish()` (which I wrote in #190), the three new fields of `today()`, the achievements route,
and the e2e tests. Not mine: `lockCourse()` and `meetGoal()` (Luca, #141), `setGoal()` itself
(Luca), the socket event after the commit (Victor, #181), and `today()` itself (Endrit, #128).
