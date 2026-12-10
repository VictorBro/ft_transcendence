# Technical concepts of the demo module, explained simply

Back to the [README](README.md).

---

## 1. Fixed-seed PRNG (pseudo-random generator)

**PRNG** = *Pseudo-Random Number Generator*. It is a small formula that produces a series of numbers that **look** random, but is in fact **entirely computed** from a starting number: the **seed**.

**Analogy: a book of random numbers.** The seed is the page number where you start reading. Two people who open the book at the same page read exactly the same series.

JavaScript's `Math.random()` has a seed you don't choose: each run gives a different series. That is why we don't use it here.

In [demo.clock.ts](../../../../apps/api/src/demo/demo.clock.ts):

```ts
/** A 32-bit seed from a text: FNV-1a, so each email gets its own run of scores. */
export function seedOf(text: string): number { /* ... */ }

/** A number in [0, 1), the same series for the same seed: mulberry32. */
export type Random = () => number;
export function randomFrom(seed: number): Random { /* ... */ }
```

- **`seedOf`** turns a text (e.g. `"demo-anna@example.com/fr"`) into a 32-bit number with the **FNV-1a** hash (a simple, fast hash: each character is mixed into a number with an XOR and a multiplication).
- **`randomFrom(seed)`** returns a **function**: each call gives the next number in the series, between 0 (included) and 1 (excluded). The algorithm is called **mulberry32**. Its state (`state`) is kept in a **closure** (a variable captured by the function).
- **`Math.imul`** does a 32-bit multiplication like in C, and `>>> 0` forces the result into a positive 32-bit integer. This is what makes the computation **identical on every machine**.

### Why it is deterministic

**Deterministic** = same inputs → same result, every time.

- The seed depends **only** on the email and the language: not on the time, not on chance.
- The generator only uses exact integer operations.
- So anna **always** has the same series of scores. Two seeds on the same day write the same rows.

### Why it is useful

- **Reproducible**: a bug seen on the demo reproduces for every team member.
- **Testable**: `demo.planner.spec.ts` can check exact results.
- **Stable**: eva's demo page always shows "level finished".

### The small tricks in the code

- **One series per learner AND per language** (`randomOf(email, course)` uses `` `${email}/${course.lang}` ``): adding a German course does not shift the French scores.
- **`pastScore` always draws two numbers**: the 1st decides "passed or failed" (`< passRate`), the 2nd decides the value. Even if `passRate` changes, each score consumes two draws: the following scores do not move in the series.
  - passed: between `LESSON_PASS_MARK` (70) and 100;
  - failed: between 0 and 69.
- **A new series for the replay**: `daysToAttemptAll` consumes its own series to **count** the days. `planCourse` creates a new one **with the same seed**. So the replay gets exactly the scores used for the computation.

---

## 2. The injected (simulated) clock

Code that calls `new Date()` everywhere depends on the real time: there is no way to "go back" 12 days. Here, each function receives the current instant as a parameter:

- `seedDemo(prisma, { runNow })`: the instant of the run (the seed passes `new Date()`, the e2e test passes a fixed date);
- `lessons.today(userId, lang, timeZone, now)` and `lessons.finish(user, lang, id, score, now)`: the real services accept the instant as a parameter.

We say the clock is **injected** (the way a dependency is injected). This is what makes the day-by-day replay possible, and it is also what lets the e2e test use a fixed date.

---

## 3. The planner is "pure"

A **pure function** has no side effects (no database, no network, no real time) and always returns the same result for the same inputs. `demo.planner.ts` and `demo.clock.ts` are pure: we test them without a database in [demo.planner.spec.ts](../../../../apps/api/src/demo/demo.planner.spec.ts).

The planner **does not choose** the lessons. It only says "on that day, 3 lessons finished, at 19:00, 19:10, 19:20, with these scores". It is `LessonsService.today` that says **which** lessons, as for a real learner following their page of the day.

The times:
- **past days**: from 19:00 local time, spaced by `LESSON_MINUTES` (10 min);
- **today**: spread evenly between local midnight and `runNow`, the first just after midnight, none in the future.

---

## 4. Time zones

A learner's "day" depends on **their** time zone. At 00:03 in Tokyo on 26 October, it is still the 25th in UTC. The streak must count the 26th.

`atLocalTime(day, minutes, timeZone)` finds the UTC instant of "`day` at `minutes` after midnight in `timeZone`":
1. write the wanted time as if it were UTC;
2. subtract the time zone's offset at that instant (measured with `Intl.DateTimeFormat`);
3. **measure the offset again** at the result, because on a daylight saving change day the offset can be different.

The tests check, for example, that midnight on 29 March 2026 in Berlin = `2026-03-28T23:00:00Z`.

---

## 5. Simulating the rules: `daysToAttemptAll`

For eva, the profile says `{ untilAllAttempted: 6 }`: "6 lessons a day until everything has been attempted". How many days? It depends on:
- the number of ready lessons in the level;
- the scores, because a failed lesson is offered **first** the next day.

The function replays the **real** rules (`plan`, `merge` from `roadmap.rules.ts`) on made-up days (starting on 1 January 2000): these rules only **compare** days, so the number found is the same on the real days. Safety net: beyond 365 days, the profile is badly written (a `passRate` of 0 would never finish), and we throw an error.

---

## 6. Idempotence and cleanup

**Idempotent** = you can run it again without breaking anything: the final result is the same.

`seedDemo` starts with `prisma.user.deleteMany({ where: { email: { in: DEMO_EMAILS } } })`: the six exact addresses (`demo-anna@example.com` … `demo-felix@example.com`), not a `demo-*` pattern. The **cascading** delete also removes the courses and results, the friendships and the conversations (messages from the other side included). Then it recreates everything. Exact addresses touch **no** other account: not an e2e test account (`browser-`, `learner-`, `replay-`…), nor someone who signs up as `demo-me@example.com` on a server, where the seed runs on every deploy.
