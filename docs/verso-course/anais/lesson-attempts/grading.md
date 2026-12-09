# How a lesson is scored (Bastian's core, used by my server)

> Back to the part: [README.md](README.md).
> **Not my code.** The scoring is in
> [packages/shared/src/lessons/player/score.ts](../../../../packages/shared/src/lessons/player/score.ts)
> and [attempt.ts](../../../../packages/shared/src/lessons/player/attempt.ts), written by
> **Bastian** (#175). This page explains it briefly, because my server calls it and stores its
> result. What is mine is in section 4.

## 1. One unit: 1, 0.5 or 0 point

Each unit (one question) is locked with an outcome and a number of points:

| Outcome | Points | Example (a text answer) |
| --- | ---: | --- |
| `fully_correct` | 1 | the expected answer |
| `orthography_only` | 0.5 | close to an accepted answer: a spelling slip |
| `incorrect` | 0 | a wrong answer |
| `unanswered` | 0 | empty |

A unit **not locked** counts 0. So the score of an unfinished attempt can only grow.

## 2. One lesson: practice 35 %, exam 65 %

```ts
export const POLICY = { practiceWeight: 35, examWeight: 65, orthographyCredit: 0.5 } as const;

export const percent = (t: Tally) => (t.possible ? (100 * t.earned) / t.possible : 0);

const total =
  practice.possible && exam.possible
    ? (POLICY.practiceWeight * percent(practice) + POLICY.examWeight * percent(exam)) / 100
    : practice.possible
      ? percent(practice)
      : percent(exam);
```

- A `Tally` is `{ earned, possible }`, with **one possible point per unit**.
- `percent` turns it into a percentage.
- With both practice and exam pages, the total is **35 % practice + 65 % exam**. With only one of
  them, it is that one's percentage.

**Example:** practice 8 / 10 = 80 %, exam 16 / 20 = 80 % → 0.35 × 80 + 0.65 × 80 = **80**.
Practice 10 / 10 = 100 %, exam 10 / 20 = 50 % → 35 + 32.5 = **67.5**.

## 3. Rounding: one decimal on screen, a whole number in the database

```ts
const exact = (x: number) => Number(x.toFixed(6));
export const roundScore = (total: number) => Math.round(exact(total * 10)) / 10; // 63.75 → 63.8
export const storedScore = (total: number) => Math.round(exact(total));          // 69.5 → 70
```

- The results page shows one decimal (`roundScore`).
- `LessonResult.score` stores a **whole number** (`storedScore`).
- `exact()` first cuts to 6 decimals. Floating point can store 63.75 as 63.74999999999999, which
  would round down. Cut to 6 decimals, it is 63.75 again, and rounds up.

**Why it matters for me:** 67.5 is stored as **68**. The XP (`xpForFinish`) and "passed" (≥ 70)
read the stored whole number, not the decimal one. A Playwright test of #199 checks it: "XP is
counted on it, not on the raw 86.5".

## 4. Exam deadlines and the 2-second grace

```ts
export const GRACE_MS = 2000;
// in submit():
const late = page.role === 'exam' && state.deadline !== null && now > state.deadline + GRACE_MS;
const responses = late ? {} : readAnswers(page, answers, ref);
```

An exam page gets a deadline when the cursor enters it. A page that arrives up to 2 s late is still
graded (network delay). Later, it is locked **blank**, whatever it contains: its answers are not
even read.

The time `now` is the **server's** clock (`new Date()` in the controller), not the browser's. A
learner cannot change their clock to get more time.

## 5. What my server does with it

```ts
// attempts.service.ts submit(), on the last page (mine, #190)
const sheet = shared.player.results(plan, result.state);
// From the exact total: sheet.score is already cut to one decimal.
const { total } = shared.player.lessonResults(plan, result.state.answers);
const score = shared.player.storedScore(total);
const finish = await applyFinish(tx, course, lesson, score, user.timeZone, now);
```

- `sheet` is the results page (score with one decimal, the steps, every answer).
- The stored score is computed again from the **exact** `total`, not from `sheet.score`. Rounding
  twice (to one decimal, then to a whole number) could give another number: 69.46 → 69.5 → 70,
  while 69.46 → 69 directly.
- `applyFinish` keeps the **best** score of the lesson (`merge`: `Math.max(old, new)`), but moves
  the day to this finish.

## 6. Questions

**Q: Who computes the score, and with which weights?**

A: Bastian's shared core: 1, 0.5 or 0 point per unit, then 35 % practice and 65 % exam. My server
calls it on the last page, on the server, with the locked answers.

**Q: Why is the stored score computed from `total` and not from the score shown?**

A: The shown score is already rounded to one decimal. Rounding it again to a whole number can give
another result than rounding the exact total once. The comment in the code says so.

**Q: Can a learner get more time on an exam by changing their clock?**

A: No. The deadline and `now` are the server's times. After the deadline plus 2 s, the page is
locked blank.
