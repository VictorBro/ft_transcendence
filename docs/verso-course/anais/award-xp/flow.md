# The path of one request, file by file

> Back to the part: [README.md](README.md).

This page follows three requests from the browser to the database and back, and says who wrote
each step. It is the "map" to have in mind before opening the code.

All routes are under the global prefix `/api`, and all need a session (see the auth part of the
team).

## 1. The last page of a lesson: `POST /api/courses/:lang/lessons/:id/attempt/pages/:index`

| # | File and function | What it does | Author |
| --- | --- | --- | --- |
| 1 | [attempts.controller.ts](../../../../apps/api/src/lessons/attempts.controller.ts) `submit()` | Reads the URL and the body, calls the service with `new Date()`. | me (#190) |
| 2 | [attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts) `submit()` | Opens `prisma.$transaction`. | me (#190) |
| 3 | [goal.ts](../../../../apps/api/src/lessons/goal.ts) `lockCourse()` | `SELECT ... FOR UPDATE` on the course row, then reads it. | Luca (#141) |
| 4 | `attempts.service.ts` `submit()` | Checks the attempt, scores the page. On the last page, computes the lesson score. | me (#190), see [lesson-attempts](../lesson-attempts/README.md) |
| 5 | [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) `applyFinish()` | `currentDay()`, reads the old result, upserts the new one (best score kept). | me (#190) |
| 6 | `goal.ts` `meetGoal()` | Counts today's lessons; if the goal is reached for the first time today, writes the streak. | Luca (#141) |
| 7 | [gamification.ts](../../../../apps/api/src/lessons/gamification.ts) `award()` | XP, challenge, achievements (see the [README](README.md), section 3.3). | me (#180) |
| 8 | `applyFinish()` | Builds the finish answer, checked by `ResultsFinishSchema`. | me (#190, #180) |
| 9 | `attempts.service.ts` `submit()` | Saves the attempt with its results, then the transaction commits. | me (#190) |

```mermaid
flowchart TD
  A["attempts.controller submit()"] --> B["attempts.service submit()<br/>$transaction"]
  B --> C["goal.ts lockCourse()<br/>(Luca)"]
  C --> D["score the last page"]
  D --> E["applyFinish()"]
  E --> F["upsert LessonResult"]
  F --> G["goal.ts meetGoal()<br/>(Luca)"]
  G --> H["gamification.ts award()"]
  H --> I["finish answer"]
  I --> J["save the attempt, COMMIT"]
```

## 2. Lowering the daily goal: `PATCH /api/courses/:lang`

| # | File and function | What it does | Author |
| --- | --- | --- | --- |
| 1 | [courses.controller.ts](../../../../apps/api/src/courses/courses.controller.ts) | Calls `setGoal()` with the body `{ dailyGoal }`. | me (#60), one line changed by Luca (#141) |
| 2 | [courses.service.ts](../../../../apps/api/src/courses/courses.service.ts) `setGoal()` | Opens the transaction, `lockCourse()`, writes the new goal and the active language. | Luca (#141) |
| 3 | `setGoal()` | `currentDay()`, `meetGoal()`, `award()` with `{ type: 'goal', goal }`. | me (#180) |
| 4 | `setGoal()` | After the commit, sends `COURSE_UPDATED` to the user's other tabs. | Victor (#181) |

The answer is the course (`lang`, `dailyGoal`, `level`), not the XP. The page reads the new XP
from `GET today`.

## 3. The reads: `GET /api/courses/:lang/today` and `GET /api/courses/:lang/achievements`

No transaction, no lock: they only read.

| Route | Function | What comes from my work | Author of the rest |
| --- | --- | --- | --- |
| `GET today` | `LessonsService.today()` | `xp` (stored total + `rankOf`), `challenge` (`challengeOfToday()`), `earnedToday` (the rows whose `day` is today) | Endrit (#128) for `today()` and `load()` |
| `GET achievements` | `LessonsService.achievements()` | the whole function: 16 items, each with `progress()` and its day | — |

```mermaid
flowchart LR
  T["GET today"] --> L["load(): course, lessons, results, day<br/>(Endrit)"]
  L --> X["xp: rankOf(course.xp)"]
  L --> C["challengeOfToday()<br/>stored code if done today,<br/>else challengeFor()"]
  L --> E["earnedToday: UserAchievement rows of today"]
  A["GET achievements"] --> S["stats: counts, bestStreak,<br/>challengesDone, 6 levels"]
  S --> P["progress() for each of the 16"]
  S --> D["day: the stored row, or null"]
```

## 4. What each step writes

| Step | Table | Columns |
| --- | --- | --- |
| `applyFinish()` | `LessonResult` | `score` (the best), `day`, `finishedAt` |
| `meetGoal()` (Luca) | `UserLevel` | `streak`, `bestStreak`, `lastGoalDay` |
| `award()` | `UserLevel` | `xp`, `lastChallengeDay`, `lastChallengeCode`, `challengesDone` |
| `award()` | `UserAchievement` | one row per new code: `userLevelId`, `code`, `day` |

Each step writes **its own** columns of `UserLevel`. That is why `award()` never writes the whole
row back: it would erase what `meetGoal()` just wrote.
