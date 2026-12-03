# Side module · The demo learners (PR #143, issue #85)

> Author: Endrit (#143). Additions by others since: Bastian (#171: the replay only takes "ready" lessons, and `slice(0, offered.length)` instead of an error), Victor (#181: `new SocketsService()`; #193: `lastActiveDay`).

> Files in this folder:
> - **README.md** (this file): the role, the trigger, the files, the diagrams, a real example, the oral questions.
> - [concepts.md](concepts.md): fixed-seed PRNG, determinism, injected clock, time zones, explained simply.

---

## 1. What is this module for?

When you start the app in development, the database is empty: no user has a streak, results, or a completed level. To test or show the pages ("Today", the streak, "Recently active", "Start A2"...), you need accounts **that already have a past**.

The `demo` module creates **6 demo learners** (`demo-anna@example.com` … `demo-felix@example.com`) with weeks of history.

**The key idea: we don't build the database rows by hand.** We **replay** each learner's life, **day by day**, by calling the API's **real services** (`AuthService.signUp`, `CoursesService.createCourse` / `setLevel`, `LessonsService.today` / `finish`), with a **simulated clock** (we pass them the date instead of reading the real time).

**Analogy: a VCR.** We have each character's script (`demo.data.ts`). The planner (`demo.planner.ts`) cuts the script into days. The replay (`demo.ts`) "plays" each day in front of the real services, moving the clock forward by hand. Since the real rules decide, the streaks, results and completed levels are **necessarily consistent**. And if the rules change later (XP, for example, #95), the demo learners pick that up automatically.

---

## 2. When and how it is triggered

The module is **never** called by the running API. It is called by the **seed** ([apps/api/prisma/seed.ts](../../../../apps/api/prisma/seed.ts)), the script that fills the database.

**Seed**: the script that puts the starting data into the database (question bank, lessons, and here the demo learners).

### The condition

In `seed.ts`, `demoSkipReason(env)`: `DEMO_PASSWORD` must be **non-empty**. Otherwise: "DEMO_PASSWORD is empty".

`NODE_ENV` no longer plays any role (at first, `NODE_ENV=development` was also required): the demo exists in a checkout **and** on a server, as soon as `DEMO_PASSWORD` is set.

Then `demoPassword(env)` checks the password with the **same rules as sign-up** (`PasswordSchema`: 12 to 128 characters, one lowercase letter, one uppercase letter, one digit). If it is invalid, the seed **fails right away, before writing anything**.

The demo code is loaded with a **dynamic** `import()`, only when needed: "a seed without `DEMO_PASSWORD` doesn't even read the demo code".

### Who runs the seed?

| Path | Runs the seed? | Demo created? |
|---|---|---|
| `make` (target `all`: ci → run → …) | yes, via `run` → `db-ready` → `seed` | yes if `.env` has `DEMO_PASSWORD` set ([.env.example](../../../../.env.example) leaves it empty) |
| `make dev` (dev stack, hot reload) | yes, via `db-ready` → `seed` | same |
| `make run` / `make seed` / `make db-ready` | yes | same |
| Deployment ([compose.deploy.yml](../../../../compose.deploy.yml), `migrate` service) | yes, `prisma migrate deploy && db:seed` | **yes** if the server's `.env` has `DEMO_PASSWORD`: this container receives `DATABASE_URL` and `DEMO_PASSWORD`, nothing else |
| Without a `.env` file | yes | **no**: `DEMO_PASSWORD` missing |

[Makefile](../../../../Makefile) details: `make seed` builds the "tooling" image and then runs `docker run --rm --network … --env-file .env <image> pnpm --filter @ft/api run db:seed`. So the seed reads the repo's `.env` (**not** the variables from the compose files). `DEMO_PASSWORD` is a "seed only" key (`SEED_ONLY` in [scripts/check-env-example.sh](../../../../scripts/check-env-example.sh)): on a server, only the one-off `migrate` service receives it, never a long-running service.

The `db:seed` script is `tsx prisma/seed.ts` ([apps/api/package.json](../../../../apps/api/package.json)).

### Order in the seed

```
seedQuestionBank  →  seedLessons  →  (if allowed) seedDemo(prisma, { runNow: new Date(), password })
```

The lessons must be loaded **first**, because the demo learners play the database's "ready" lessons.

---

## 3. The files and their role

| File | Role |
|---|---|
| [demo.data.ts](../../../../apps/api/src/demo/demo.data.ts) | **The scripts**, as pure data: `DEMO_PROFILES` (6 profiles), `DEMO_FRIENDSHIPS` and `DEMO_MESSAGES` (what they share), `demoEmail`, `demoDisplayName`, `DEMO_EMAILS`, `SMALLEST_LEVEL = 12` |
| [demo.planner.ts](../../../../apps/api/src/demo/demo.planner.ts) | **The planner**, pure (no database): `planCourse` turns a course into a list of days (level changes, times and scores of finished lessons). `daysToAttemptAll` computes how many days it takes to attempt everything |
| [demo.clock.ts](../../../../apps/api/src/demo/demo.clock.ts) | **Time and randomness**, pure: `daysBefore`, `atLocalTime` (midnight or 7 pm in a time zone), `seedOf` (seed from a string), `randomFrom` (fixed-seed random generator, type `Random`), `pastScore` |
| [demo.ts](../../../../apps/api/src/demo/demo.ts) | **The replay**: `seedDemo` (deletes then recreates the 6), `buildLearners` (builds them one by one, skips one that fails), `replayLearner` (one learner, returns their id), `replayCourse` (one course, day by day), `seedDemoSocial` (friendships, requests, messages) |
| [demo.planner.spec.ts](../../../../apps/api/src/demo/demo.planner.spec.ts) | Unit tests for the planner, the clock and the data: profiles, 12 ready lessons in `content/`, friendships and messages (no database) |
| [demo.e2e-spec.ts](../../../../apps/api/test/demo.e2e-spec.ts) | **e2e** test against a real Postgres: replays the profiles of anna, ben, chloe, david and eva under other emails and checks the "Today" page, then `buildLearners` and `seedDemoSocial` |
| [seed.ts](../../../../apps/api/prisma/seed.ts) | The trigger: `demoSkipReason`, `demoPassword`, then `seedDemo` |
| [lessons.service.ts](../../../../apps/api/src/lessons/lessons.service.ts) | `today(...)` and `finish(...)`. `finish` exists **only for the replay**: no HTTP route calls it |
| [roadmap.rules.ts](../../../../apps/api/src/lessons/roadmap.rules.ts) | The real rules reused by the planner: `plan`, `merge`, `localDay`, `previousDay` |

### The 6 profiles (summary of `demo.data.ts`)

| Profile | Time zone | What the page shows (on French A1, the demo level) |
|---|---|---|
| anna | Europe/Zurich | streak 3, today's goal reached, `streak3` earned today |
| ben | America/New_York | streak 10, "Reach today's goal to keep it", 1 of 3 today (10 min a day until this morning, 30 since); his A1 results survive a switch to A2 and back |
| chloe | Asia/Tokyo | streak 0, best 7 (goal raised to 30 two days ago, missed); today 2 of 3, one of them failed |
| david | Europe/London | streak 6 still alive, 0 today |
| eva | Europe/Berlin | French A1 complete, "Start A2" |
| felix | UTC | no French; his English course has no level → lands on step 2 of onboarding |

Each level has **12 ready lessons** in `content/` (`SMALLEST_LEVEL = 12`, and a unit spec checks that French A1 has at least that many). anna, ben, chloe and david finish **fewer than 12 lessons in total**, today included (3, 11, 10 and 6): one lesson stays unattempted, so the level is never completed, and today's scores land on lessons not yet passed, so each of today's cards shows the score written in the data (75 for ben, 85 and 40 for chloe).

Between them (`DEMO_FRIENDSHIPS`, `DEMO_MESSAGES`): anna is friends with ben and chloe, has a request from felix waiting for her (the badge) and one she sent to david, and 2 unread messages from ben (the chat badge); chloe and anna exchanged 3 messages, read, one day before the seed; ben and david, and eva and chloe, are friends too.

Each course in a profile has: `lang`, `level` (or `null`), `switches` (level changes, "N days ago"), `goal` (daily goal in minutes), `goalChanges` (goal changes, "N days ago": a `setGoal` at local midnight, before that day's lessons), `passRate` (share of lessons passed in the past), `days` (number of lessons finished on each past day, yesterday first, **or** `{ untilAllAttempted: n }`), `todayScores` (today's scores, **fixed**).

### File dependency diagram

```mermaid
flowchart LR
  seed["prisma/seed.ts (db:seed)"]
  demo["demo.ts (seedDemo, buildLearners, replayLearner, seedDemoSocial)"]
  planner["demo.planner.ts (planCourse, daysToAttemptAll)"]
  clock["demo.clock.ts (Random, atLocalTime, pastScore)"]
  data["demo.data.ts (DEMO_PROFILES, DEMO_FRIENDSHIPS, DEMO_MESSAGES)"]
  rules["lessons/roadmap.rules.ts (plan, merge, localDay)"]
  auth["AuthService"]
  courses["CoursesService"]
  lessons["LessonsService (today, finish)"]
  pair["friends/pair.ts (pairKey)"]
  prisma["PrismaService (Postgres)"]
  e2e["test/demo.e2e-spec.ts"]
  unit["demo.planner.spec.ts"]

  seed -->|"dynamic import()"| demo
  demo --> data
  demo --> planner
  demo --> auth
  demo --> courses
  demo --> lessons
  demo --> pair
  demo --> prisma
  planner --> clock
  planner --> rules
  planner --> data
  clock --> rules
  auth --> prisma
  courses --> prisma
  lessons --> prisma
  e2e --> demo
  e2e --> clock
  e2e --> data
  unit --> planner
  unit --> clock
```

`demo.ts` is in `src/` (not in `prisma/`) **on purpose**: if a service gains a dependency, it's the **typecheck** that breaks, not the seed when it runs.

The services are built **by hand** (`new AuthService(prisma)`, `new CoursesService(prisma, new SocketsService())`...), because the seed runs with `tsx`, **outside NestJS** (no dependency injection). The `SocketsService` isn't attached to any socket server: the replay's level and goal changes notify nobody.

---

## 4. The full execution path

### 4.1 Sequence diagram

```mermaid
sequenceDiagram
  autonumber
  actor Dev as Developer
  participant M as Makefile (make seed)
  participant S as prisma/seed.ts
  participant D as demo.ts
  participant P as demo.planner.ts
  participant Ck as demo.clock.ts
  participant Svc as Real services (Auth, Courses, Lessons)
  participant DB as Postgres

  Dev->>M: make (or make dev, make seed)
  M->>S: docker run --env-file .env ... pnpm --filter @ft/api run db:seed
  S->>S: demoSkipReason(env) then demoPassword(env)
  S->>DB: seedQuestionBank then seedLessons
  S->>D: dynamic import then seedDemo(prisma, runNow = new Date(), password)
  D->>DB: deleteMany of the six DEMO_EMAILS (exact addresses)
  loop for each of the 6 DEMO_PROFILES (buildLearners)
    Note over D: if it fails: log "skipped", its account deleted, next profile
    D->>Svc: auth.signUp(email, displayName, password)
    D->>DB: user.update(timeZone, lastActiveDay = activeDay(runNow))
    D->>Svc: auth.findById (read again: the time zone changed)
    loop for each course of the profile, in order
      D->>Svc: courses.createCourse(lang, goal)
      D->>Svc: courses.setLevel(level) if level not null
      opt days = untilAllAttempted
        D->>DB: ready lessons of the level, by position
      end
      D->>P: planCourse(email, timeZone, course, runNow, lessons)
      P->>Ck: seedOf(email/lang) then randomFrom(seed)
      P->>Ck: daysBefore, atLocalTime(day, 7pm), pastScore(random, passRate)
      P-->>D: list of PlannedDay, oldest to today
      loop each planned day
        D->>Svc: courses.setLevel(...) for each switch that day
        D->>Svc: courses.setGoal(goal, local midnight) if the day changes the goal
        alt no lesson finished that day
          Note over D: day skipped (a missed day is part of the story)
        else lessons finished
          D->>Svc: lessons.today(userId, lang, timeZone, time of the 1st finish)
          Svc-->>D: proposed + extra (ids of the day's lessons)
          loop each planned finish
            D->>Svc: lessons.finish(user, lang, id, score, at)
            Svc->>DB: transaction: result, streak, XP...
          end
        end
      end
    end
  end
  D-->>Dev: seeded 6 of 6 demo learners: demo-anna@example.com, ...
  D->>DB: seedDemoSocial: friendships, requests, conversations, messages (one transaction)
  D-->>Dev: seeded 6 demo friendships and requests, 5 messages
```

### 4.2 The decisions

```mermaid
flowchart TD
  A["seed.ts starts"] --> C{"DEMO_PASSWORD non-empty?"}
  C -->|"no"| SKIP["log: demo learners skipped"]
  C -->|"yes"| D{"Valid password (PasswordSchema)?"}
  D -->|"no"| FAIL["Immediate error, nothing is written"]
  D -->|"yes"| E["Questions + lessons, then seedDemo"]
  E --> F["Delete the 6 demo accounts (DEMO_EMAILS)"]
  F --> G["For each profile: signUp"]
  G --> H{"signUp fails? (e.g. username demo.anna already taken by another account)"}
  H -->|"yes"| FAIL2["log: demo learner X skipped, its account deleted"]
  FAIL2 -->|"next profile"| G
  H -->|"no"| I{"Type of the course's days?"}
  I -->|"list [3, 0, 3]"| J["Number of days = length of the list"]
  I -->|"untilAllAttempted: n"| K["daysToAttemptAll: simulates the rules until every lesson has a result"]
  K --> K2{"More than 365 days?"}
  K2 -->|"yes"| FAIL3["Error: profile bug, the learner is skipped too"]
  K2 -->|"no"| J
  J --> L["For each day: switches, goal change, then finishes"]
  L --> M{"Finishes that day?"}
  M -->|"no"| L
  M -->|"yes"| N["today(): proposed lessons then extra"]
  N --> O["finish() on the first N (no more than what is offered)"]
  O --> L
```

Note: if the level of an "extra" course has no ready lesson, `today()` offers none, and the replay finishes **nothing** that day instead of making the seed fail (`slice(0, offered.length)`). Today every level has 12 ready lessons, so the "extra" courses do finish lessons; the `slice` is there for a database without lessons.

---

## 5. What actually happens? Step-by-step example

Assumption: `.env` contains `DEMO_PASSWORD=Correct-Horse-9`, and we run `make seed` on 26 October 2026 at 10:00 UTC.

1. `make seed` builds the tooling image and runs `pnpm --filter @ft/api run db:seed` in a container, with `.env`.
2. `demoSkipReason` returns `null` (all good), `demoPassword` validates the password.
3. The questions, then the lessons, are loaded.
4. `seedDemo` is imported, then called with `runNow = 2026-10-26T10:00Z`.
5. It deletes the six users `demo-anna@example.com` … `demo-felix@example.com`, by their exact addresses (`DEMO_EMAILS`, never a `demo-*` pattern) (the cascade deletes their courses and results, their friendships and their conversations). Anyone logged in as `demo.anna` is logged out: new ids.
6. **anna** (Europe/Zurich, French A1, goal 10 min, `days: [1, 1]`, `todayScores: [80]`):
   - `signUp` creates `demo-anna@example.com` (username `demo.anna`);
   - we write her time zone and `lastActiveDay` (she shows up in "Recently active" without having opened a socket);
   - `createCourse(fr, 10)` then `setLevel(A1)`;
   - `planCourse`: today for her = `localDay(runNow, 'Europe/Zurich')` = `2026-10-26`. The oldest day = 2 days before. The generator is initialised with `seedOf('demo-anna@example.com/fr')`.
     - **24 October**: 1 finish at 19:00 Zurich time, score drawn by `pastScore(random, 0.8)`.
     - **25 October**: 1 finish at 19:00, next score from the same sequence.
     - **26 October (today)**: 1 finish with the fixed score 80, placed halfway between local midnight and `runNow`.
   - For each day: `lessons.today(...)` at the time of the first finish gives the proposed lessons; `lessons.finish(...)` finishes the first one with the planned score. The real rules compute the streak (3), today's goal reached, and `streak3`, earned today.
7. **eva** (French A1, `untilAllAttempted: 6`): `daysToAttemptAll` simulates, with the **real** `plan` and `merge` functions, days of 6 lessons until every ready A1 lesson has a result (a failed lesson comes back first the next day, so it depends on the scores; with 12 ready lessons: 3 days of 6). Then `planCourse` creates **a new random sequence with the same seed**: the replay gets **exactly the same scores** as the ones used for the calculation. With `passRate: 0.9`, more than 80% pass: the level is complete, the page shows "Start A2".
8. The other 4 follow the same path. For ben and chloe, a `setGoal` at local midnight raises the goal from 10 to 30 (ben today, chloe two days ago). End: `seeded 6 of 6 demo learners: demo-anna@example.com, …`. Then `seedDemoSocial` writes the friendships, the request and the messages: `seeded 6 demo friendships and requests, 5 messages`.
9. If you run `make seed` again **on the same day**, you get the same scores, days, streaks and results. Not the same XP: the daily challenge depends on the course id, a new uuid on every seed. On another day, the dates shift so that "today" is always the day of the run.

---

## 6. The e2e test (`demo.e2e-spec.ts`)

- It runs against a **real Postgres** (`pnpm --filter @ft/api run test:e2e`, also run by CI in [ci.yml](../../../../.github/workflows/ci.yml)).
- It **never uses** the real demo accounts or `seedDemo` (which would delete the six demo learners from the database). It replays the profiles of **anna**, **ben**, **chloe**, **david** and **eva** under `replay-<name>-<stamp>@example.com` emails, and only their French course. eva has a fixed email (`replay-eva-pinned@example.com`): her completed level depends on the scores, so on the email.
- CI doesn't load lessons: the test creates fake lessons `fr-test-demo-aa`, `-ab`... to reach 12 ready lessons in A1 (`SMALLEST_LEVEL`), the size the profiles are written for.
- The instant is **injected**: `RUN_NOW` = 00:03 in Tokyo on 26/10/2026 (still the 25th in UTC).
- Checks:
  - anna: streak `{ current: 3, best: 3, today: true }`, goal reached, 1 lesson at 80, `streak3` in `earnedToday`;
  - ben: streak `{ current: 10, best: 10, today: false }`, 1 lesson done at 75 (`done`), target 3 (goal 30), level not complete, `streak7` earned, still in A1 after the A2 → A1 switch, and all his A1 results kept;
  - chloe: day `2026-10-26`, streak `{ current: 0, best: 7 }`, scores `[85, 40]`, statuses `['done', 'failed']`, level not complete, `streak7` earned;
  - chloe's first finish of the day is stored on `2026-10-25` in UTC but counts for **her** day, the 26th: proof that time zones are handled correctly;
  - david: streak `{ current: 6, best: 6, today: false }`, nothing today, level not complete;
  - eva: all lessons attempted, level complete, `levelAfter` A2, `levelA1` earned;
  - `buildLearners`: a learner whose username is already taken, and one that fails after signing up, are skipped without leaving an account; the next one is built;
  - `seedDemoSocial` on six bare users: 1 pending request for anna, 2 unread messages from ben, friends with chloe, not with felix; without ben, no rows from ben.
- `afterAll` deletes its users (all the `replay-*` ones) then its fake lessons (users first: their results would block deleting the lessons).

---

## 7. Possible oral questions

**Q: Why replay with the real services instead of inserting the rows directly?**

A: So that the data follows **all** the rules (streak, goal, completed level). Writing rows by hand risks impossible states. And when a rule changes (XP), the demo follows without changing anything.

**Q: What is an "injected clock"?**

A: The code doesn't read `new Date()` itself: it receives the instant as a parameter (`now`, `at`). So we can make it believe it's 12 days ago, at 7 pm.

**Q: How are the scores "random" but always the same?**

A: A pseudo-random generator (mulberry32) initialised with a **seed** computed from the email and the language (`seedOf`, FNV-1a hash). Same seed → same sequence of numbers → same scores.

**Q: Why one seed per learner AND per language?**

A: So that adding an "extra" course doesn't shift the French course's scores.

**Q: Why does `pastScore` always draw two numbers?**

A: So that changing the `passRate` doesn't shift all the following scores: each score always consumes exactly two draws.

**Q: Why are today's scores fixed?**

A: So that today's state (what the page shows) never depends on chance.

**Q: Can the demo show up in production?**

A: Yes, on a server whose `.env` has `DEMO_PASSWORD`: the deployment's `migrate` service passes it to the seed, and the 6 are recreated on every release. Only `migrate` receives the password, never the api. Without `DEMO_PASSWORD`, the demo is skipped, and the demo code isn't even imported, but learners already created stay, with the old password: the command to delete them is in [deployment.md](../../../operations/deployment.md#demo-learners).

**Q: What happens if you run the seed again?**

A: It deletes the 6 demo accounts and recreates them, with their friendships and messages. So the learners' "today" is always the day of the run.

**Q: And if a learner fails during a deployment?**

A: `buildLearners` notes it in the log ("skipped"), deletes what it wrote and moves on to the next one: the seed finishes without an error, so the deployment continues. The password, on the other hand, is checked before any write: a bad one makes the seed fail right away.

**Q: Why do anna, ben, chloe and david finish fewer than 12 lessons?**

A: A level is complete when all its lessons are attempted and 80% are passed, and a failed lesson comes back first. With 12 ready lessons, finishing 12 or more ends up attempting everything: the level would be complete, as for eva. And today's scores would land on lessons already passed, where the best score is kept (ben's 75 would show as 93). With fewer than 12, one lesson stays unattempted, and each of today's cards shows its score. To get a long streak with few lessons, ben and chloe start at 10 minutes (one lesson a day), then raise the goal with `goalChanges`.

**Q: Why are the friendships and messages written directly, without the services?**

A: Nothing follows from them (no streak, no result), so there is no rule to enforce by replaying them. And the services get in the way: `FriendsService` wants Redis for presence, `MessagesService.send` sets the real time and uses up a rate limit. So `seedDemoSocial` writes the rows in a transaction, with the same keys as `MessagesService.send` (`pairKey`, smallest id first), and a unit spec checks the rules (messages only between accepted friends, one row per pair).

**Q: Why does `finish` exist in `LessonsService` if no route calls it?**

A: It's for the replay: finishing a lesson with a given score, at a given instant, in a transaction, going through the same logic (`applyFinish`) as the real game.

**Q: How do you handle time zones?**

A: `atLocalTime` computes the UTC instant that corresponds to "midnight" or "7 pm" in the learner's time zone, measuring the offset twice for daylight-saving change days. The e2e test checks it with chloe in Tokyo.

**Q: What is `daysToAttemptAll`?**

A: For eva, we don't know in advance how many days it takes to attempt everything (a failed lesson comes back first). We simulate the real rules (`plan`, `merge`) day by day with the same scores as the replay, until every lesson has a result. Safeguard: 365 days maximum.

**Q: Why are the services created with `new`?**

A: The seed runs outside NestJS (with `tsx`), so there's no dependency injection. We build the services by hand with the same `PrismaService`.
