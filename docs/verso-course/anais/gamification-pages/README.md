# Gamification pages: what the learner sees

> PR: **#199** (closes #97), "feat: 97 gamification pages".
> Module claimed for the evaluation: [Gamification](../../../modules/gamification.md) (Minor, 1 point).
> The rules: [../gamification-rules/](../gamification-rules/README.md). Where the numbers come from:
> [../award-xp/](../award-xp/README.md).

## 1. What it is for

The subject asks for gamification with **visual feedback** and **clear rules**. The API already
stores and sends everything (XP, rank, challenge, achievements). This part shows it, in three
places:

| Where | What is shown |
| --- | --- |
| **The course page** `/learn/:lang` | The rank line ("Rank 3 · 370 of 600 XP" and its bar), today's challenge, and the achievements earned today. |
| **The lesson results** `/learn/:lang/lessons/:id/results` | A card at the top: the XP of this finish, split into lesson / goal / challenge, the new achievements, the rank now, and the buttons to leave. |
| **The achievements page** `/learn/:lang/achievements` (new) | All 16 achievements in 4 groups, earned (with the day) or locked (with a bar), and a "How it works" column with every rule and number. |

**One rule for the whole part: no number is written by hand.** Every amount on screen ("+20 XP",
"rank 2 from 100 XP", "70% or more") comes from the shared constants of `@ft/shared`. If someone
changes `GOAL_XP`, the API and the page change together.

### Technical words

| Word | Simple explanation |
| --- | --- |
| **Next.js server component** | A React component that runs on the server. It can `await` data, and the browser receives plain HTML. All the components of this part are server components (`async function`). |
| **`getTranslations`** | From `next-intl`: gives a function `t('key', params)` that returns the sentence in the user's language (English, French, German), from `messages/*.json`. |
| **Message params** | `{xp}` in `"+{xp} XP"`: a hole filled by `t('xpGained', { xp: 120 })`. |
| **`ProgressBar`** | The team's bar component (`@ft/ui`). `value` and `max`. |
| **`RefreshOn`** | A small client component of the team. When the server sends a socket event (here `COURSE_UPDATED`), it calls `router.refresh()`: the server renders the page again. |
| **Playwright** | A tool that drives a real browser (Chromium, Firefox, WebKit) for end-to-end tests. |
| **`data-*` attribute** | An HTML attribute for tests: `data-achievement="passed10"`, `data-earned="true"`. Tests find elements by them, not by colour or class. |

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [apps/web/components/courses/gamification.tsx](../../../../apps/web/components/courses/gamification.tsx) | The shared pieces: `RankLine`, `ChallengeCard`, `NewToday`, `FinishXp`, `DoneMark`, `achievementTitle`. | me (#199); Endrit changed one class of `ChallengeCard` in #220 |
| [apps/web/app/[locale]/(dashboard)/learn/[lang]/achievements/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/achievements/page.tsx>) | The achievements page: the 4 groups, `AchievementCard`, `HowItWorks`. | me (#199) |
| [apps/web/lib/gamification/achievements.ts](../../../../apps/web/lib/gamification/achievements.ts) | `loadAchievements`, `loadXp`, `achievementParams`, `rankStartOf`, `achievementsPath`. | me (#199) |
| [apps/web/lib/gamification/xp-breakdown.ts](../../../../apps/web/lib/gamification/xp-breakdown.ts) | `xpBreakdown`: splits `xpGained` into lesson / goal / challenge. | me (#199) |
| [apps/web/lib/gamification/xp-breakdown.test.ts](../../../../apps/web/lib/gamification/xp-breakdown.test.ts) | 3 unit tests. | me (#199) |
| [apps/web/lib/i18n/messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) | One test of mine: every achievement and challenge code has a `title` and a `rule` in the messages. The rest of the file is the team's. | me for that test (#199) |
| [apps/web/app/[locale]/(dashboard)/learn/[lang]/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/page.tsx>) | The course page. I added `RankLine`, `ChallengeCard`, `NewToday`. | the page is the team's; my lines (#199) |
| [apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/results/page.tsx](<../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/lessons/[id]/results/page.tsx>) | The results page. I added `loadXp` and the `FinishXp` card, and moved the buttons into it. | the page is **Bastian's** (#146, #147/#149); these 20 lines are mine (#199) |
| `apps/web/messages/{en,fr,de}.json` | The `Gamification` sentences, in 3 languages. | me for that section (#199) |
| [e2e/tests/gamification.spec.ts](../../../../e2e/tests/gamification.spec.ts) | 3 Playwright tests. | me (#199) |

**What I rely on that is not mine:** `ProgressBar` (`@ft/ui`), `RefreshOn`, `apiGet` (in
`lib/api/api.ts`), `requireCourses` / `findCourse` (`lib/courses/courses.ts`), the `[locale]` routing of
`next-intl`. I use them as they are.

### File diagram

```mermaid
flowchart LR
  subgraph pages["Pages"]
    C["learn/[lang]/page.tsx<br/>course page"]
    R["lessons/[id]/results/page.tsx<br/>results"]
    A["achievements/page.tsx<br/>(new)"]
  end
  G["components/courses/gamification.tsx<br/>RankLine, ChallengeCard,<br/>NewToday, FinishXp"]
  L["lib/gamification/achievements.ts<br/>loadAchievements, loadXp,<br/>achievementParams, rankStartOf"]
  X["lib/gamification/xp-breakdown.ts"]
  S["@ft/shared<br/>constants + schemas"]
  API["API<br/>GET today, GET achievements"]

  C --> G
  R --> G
  R --> L
  A --> L
  G --> X
  G --> L
  L --> API
  L --> S
  X --> S
  A --> S
```

## 3. The code, piece by piece

### 3.1 Loading the data: `lib/gamification/achievements.ts`

```ts
export async function loadAchievements(lang: Language): Promise<AchievementList | 'signed-out'> {
  const result = await apiGet(AchievementListSchema, `/api/courses/${lang}/achievements`);
  if (result.status === 'unavailable') {
    throw new Error(`Could not load the achievements: ${result.reason}`);
  }
  return result.status === 'signed-out' ? 'signed-out' : result.data;
}
```

- `apiGet(schema, url)` (the team's helper) calls the API and **parses the answer with the
  schema**. So the page works only with checked data.
- Three outcomes: `ok` → the data; `signed-out` (401) → the page redirects to `/login`;
  `unavailable` → an error, and Next.js shows its error page.

```ts
export async function loadXp(lang: Language): Promise<Xp | null> {
  const result = await apiGet(TodaySchema, `/api/courses/${lang}/today`);
  return result.status === 'ok' ? result.data.xp : null;
}
```

For the results page. It **never throws**: if the XP cannot be read, the results page still
shows, only without the rank.

```ts
export function rankStartOf(rank: number): number {
  return (RANK_STEP * rank * (rank - 1)) / 2;   // 0, 100, 300, 600...
}
```

The same formula as the API's `rankStartOf`, for the "Rank 2 from 100 XP" lines of the rules.

```ts
export function achievementParams(code: AchievementCode) {
  const definition = ACHIEVEMENTS.find((achievement) => achievement.code === code)!;
  return 'level' in definition
    ? { level: definition.level, share: Math.round(LEVEL_PASS_SHARE * 100) }
    : { target: definition.target, mark: LESSON_PASS_MARK };
}
```

The holes of the sentences. "Pass {target} lessons ({mark}% or more)" gets `target: 10, mark: 70`.
A level gets `level: 'A1', share: 80`. The numbers come from the list, not from the messages file.

### 3.2 Splitting the XP: `xpBreakdown`

The API sends one number, `xpGained` (for example 120), and two flags, `goalJustMet` and
`challengeJustDone`. The card wants three rows. So:

```ts
const goal = finish.goalJustMet ? GOAL_XP : 0;            // 20 or 0
const challenge = finish.challengeJustDone ? CHALLENGE_XP : 0; // 30 or 0
if (finish.xpGained < goal + challenge) {
  return { rows: [], legacyGoal: finish.goalJustMet };
}
return {
  rows: [
    { source: 'lesson', xp: finish.xpGained - goal - challenge },
    ...(goal > 0 ? [{ source: 'goal', xp: goal }] : []),
    ...(challenge > 0 ? [{ source: 'challenge', xp: challenge }] : []),
  ],
  legacyGoal: false,
};
```

- The lesson's part is **what is left** after the goal and the challenge: 120 − 0 − 30 = 90.
- The rows always add up to `xpGained`.
- **The `legacyGoal` case.** An attempt finished **before** #180 has its results saved without
  XP: `xpGained` is 0, but `goalJustMet` can be `true`. Then 0 < 20 would give a negative lesson
  row. So no rows, and the card only says "Daily goal reached", without an amount that was never
  given.

### 3.3 The course page: `RankLine`, `ChallengeCard`, `NewToday`

```tsx
<RankLine xp={today.xp} lang={course.lang} />
{empty ? null : <ChallengeCard challenge={today.challenge} lang={course.lang} />}
<NewToday codes={today.earnedToday} lang={course.lang} />
```

All three read `GET today`, which the page already loads.

**`RankLine`**:

```tsx
<p>{t('rank', { rank: xp.rank, total: xp.total, next: xp.nextRankAt })}</p>   // "Rank 3 · 370 of 600 XP"
<ProgressBar value={xp.total - xp.rankStart} max={xp.nextRankAt - xp.rankStart} label={t('rankBar')} />
```

The bar does **not** run from 0 to 600, but from the **start of the rank** to the next one: 370
in rank 3 (300 to 600) gives 70 / 300. So the bar starts empty again at each new rank. A link
"Achievements and rules" follows.

**`ChallengeCard`**: the sentence of today's challenge, "+30 XP", and "Done" with a check when it
is done. If the challenge is a lesson kind (grammar, vocabulary, functions, reading), the sentence
is a **link** to the lessons of that kind:
`/learn/:lang/lessons?kind=grammar&group=status`. The card is hidden when the level has nothing
ready to play (`empty`), since no challenge can be done then.

**`NewToday`**: the achievements whose day is today, each a link to the achievements page.
Nothing earned today → no section at all (`return null`).

### 3.4 The results page: `FinishXp`

```tsx
const xp = await loadXp(course);   // the course's XP now, null without a level
// ...
<FinishXp finish={finish} xp={xp} lang={course} actions={<>{/* Retake, Back to course */}</>} />
```

The card, from top to bottom:

1. "+120 XP", big;
2. the rows from `xpBreakdown`: "Lesson +90 XP", "Challenge done +30 XP";
3. "New achievement": `passed10`'s title, with a check;
4. `RankLine`: the rank **after** this finish;
5. the buttons: "Retake the lesson" and "Back to course".

Before #199, the buttons were **after** the review of every answer. A long exam pushed them far
down. I moved them into the card, at the top. The old "Daily goal reached" line was removed: the
"Daily goal" row of the card says it now.

### 3.5 The achievements page

```tsx
const { courses } = await requireCourses();        // not signed in → /login
const parsed = LanguageSchema.safeParse(lang);
if (!parsed.success) notFound();                   // /learn/xx/achievements → 404
const course = findCourse(courses, parsed.data);
if (course === null || course.level === null) {
  redirect(`/onboarding?lang=${parsed.data}`);      // no course, or no placement yet
}
const list = await loadAchievements(course.lang);
```

The checks come **before** the API call, in this order: signed in, a known language, a course
with a level. So the API's 404 and 409 never reach this page.

**The four groups:**

```ts
const GROUPS = ['lessons', 'streaks', 'challenges', 'levels'] as const;

function groupOf(code: AchievementCode): Group {
  const definition = ACHIEVEMENTS.find((achievement) => achievement.code === code)!;
  if ('level' in definition) return 'levels';
  switch (definition.stat) {
    case 'bestStreak': return 'streaks';
    case 'challengesDone': return 'challenges';
    default: return 'lessons';            // finished, passed
  }
}
```

The group comes from the **shape** of the achievement (a level, or which stat it counts), not from
a list written by hand. Each group shows "1 of 4" earned.

**`AchievementCard`:**

| State | What it shows |
| --- | --- |
| earned (`day !== null`) | green border, a check, the title, the rule, "Earned on 5 January 2026" |
| locked (`day === null`) | grey, the title, the rule, a bar `current / target`, and "6 of 7 days" (or, for a level, "Attempted 12 of 12 · Passed 8, 10 needed") |

The date: `day` is a **course day**, not a moment. So it is formatted in UTC, exactly as written
(`new Date('2026-01-05T00:00:00.000Z')` with `timeZone: 'UTC'`). In another time zone, a moment at
midnight UTC could show the day before.

**`HowItWorks`**: the rules column. Every amount is a constant:

```tsx
<RuleRow rule={t('ruleLesson')} amount={amount(LESSON_XP)} />      // +10 XP
<RuleRow rule={t('rulePoints')} amount={amount(1)} />              // "Each point added to your best score": +1 XP
<RuleRow rule={t('ruleGoal')} amount={amount(GOAL_XP)} />          // +20 XP
<RuleRow rule={t('ruleChallenge')} amount={amount(CHALLENGE_XP)} />// +30 XP
{SHOWN_RANKS.map((rank) => /* "Rank 2" "from 100 XP" */ rankStartOf(rank))}
{CHALLENGES.map((code) => t(`challenges.${code}.rule`))}
```

**`RefreshOn events={[COURSE_UPDATED]}`**: if the learner finishes a lesson in another tab, the
server sends `COURSE_UPDATED`, and `RefreshOn` calls `router.refresh()`: the server renders the
page again with the new data.

### 3.6 Accessibility details

- **`DoneMark`**: "done" is shown by a **check shape**, not only by green. A colour-blind user
  sees it too. It is `aria-hidden`, because the text ("Done", "Earned on...") already says it.
- A locked card has a hidden text `t('locked')` (`sr-only`), read by a screen reader.
- Each bar has a `label`.
- Links have `min-h-11` (44 px): big enough to tap on a phone.
- The rules column is `tabIndex={0}`: it scrolls on its own on a wide screen, and the keyboard can
  reach its end.

## 4. Diagrams

### 4.1 Sequence: after the last page of a lesson

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant RP as results/page.tsx (server)
  participant API as API
  B->>RP: open /learn/fr/lessons/:id/results
  RP->>API: read the attempt (with results.finish)
  RP->>API: GET /api/courses/fr/today (loadXp)
  API-->>RP: xp: total, rank, rankStart, nextRankAt
  RP->>RP: FinishXp: xpBreakdown(finish), titles, RankLine
  RP-->>B: HTML: +120 XP, rows, new badge, rank bar, buttons
```

### 4.2 Decision: what does an achievement card show?

```mermaid
flowchart TD
  A["item from GET achievements"] --> B{"item.day !== null?"}
  B -->|"yes: earned"| C["green card, check,<br/>'Earned on' + day formatted in UTC"]
  B -->|"no: locked"| D["grey card, bar current / target"]
  D --> E{"item.level !== null?"}
  E -->|"yes"| F["'levelProgress': lessons attempted and passed"]
  E -->|"no"| G["'progress.<stat>': 6 of 7 days"]
```

### 4.3 Decision: the XP rows of the results card

```mermaid
flowchart TD
  A["finish: xpGained, goalJustMet, challengeJustDone"] --> B["goal = 20 or 0<br/>challenge = 30 or 0"]
  B --> C{"xpGained < goal + challenge?"}
  C -->|"yes: finished before #95"| D["no rows; 'Daily goal reached' if goalJustMet"]
  C -->|"no"| E["Lesson = xpGained - goal - challenge"]
  E --> F["+ Goal row if goal > 0"]
  F --> G["+ Challenge row if challenge > 0"]
```

## 5. A concrete example

Alice finishes her grammar lesson with 80 (the example of
[award-xp](../award-xp/README.md)). The API answers `xpGained: 120, goalJustMet: false,
challengeJustDone: true, newAchievements: ['passed10']`.

1. The results page calls `loadXp('fr')`: `{ total: 370, rank: 3, rankStart: 300, nextRankAt: 600 }`.
2. `xpBreakdown`: goal = 0, challenge = 30. 120 ≥ 30, so the rows are **Lesson +90 XP** and
   **Challenge done +30 XP**.
3. `achievementTitle('passed10')` with `{ target: 10, mark: 70 }` gives the title of `passed10`
   in her language.
4. The card: **+120 XP**, the two rows, "New achievement" with the badge, then
   **"Rank 3 · 370 of 600 XP"** with a bar at 70 / 300, then the two buttons.
5. She clicks "Back to course". `GET today` gives `challenge: { code: 'grammar', done: true }`
   and `earnedToday: ['passed10']`. The challenge card shows a check and "Done"; "New today" shows
   the `passed10` badge.
6. She clicks "Achievements and rules". 16 cards. In "Lessons": `firstLesson` and `passed10` green,
   "2 of 4". `passed25` grey, with a bar at 10 / 25.

## 6. The tests

| File | Number | What it checks |
| --- | ---: | --- |
| [xp-breakdown.test.ts](../../../../apps/web/lib/gamification/xp-breakdown.test.ts) | 3 | A finish with goal and challenge: the rows add up to `xpGained`. A finish from before #95: no rows, `legacyGoal`. A plain finish: one row. |
| [messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) | 1 of mine | Every code of `ACHIEVEMENTS` and `CHALLENGES` has a `title` and a `rule` in the messages. A new code without its sentences fails here, not on the page. |
| [gamification.spec.ts](../../../../e2e/tests/gamification.spec.ts) | 3 | Playwright, real browser and real stack. (1) A first finish: lesson XP, "First lesson", "Rank 1 · N of 100 XP", the buttons in the card; the course page; the achievements page (16 cards, 4 groups, "1 of 4", the earned date, a locked bar); then the challenge done, its "+30 XP" row, and rank 2 at 100 XP. (2) One click from the course page to the rules, with "+20 XP", "+30 XP", "from 100 XP". (3) Both pages render **without JavaScript**. |

Commands, from the repo root:

```sh
pnpm --filter @ft/web exec vitest run lib/gamification/xp-breakdown.test.ts lib/i18n/messages.test.ts
make test-e2e   # the whole Playwright suite on the production stack (long)
```

## 7. Concepts I must be able to explain

- **Server components**: the page runs on the server, awaits the API, sends HTML. Why the pages
  work without JavaScript.
- **One source for the numbers**: shared constants in `@ft/shared`, read by the API and the page.
- **i18n with params**: the API sends codes, the page translates them and fills the holes.
- **Validating API answers on the client**: `apiGet` with a Zod schema.
- **Accessibility**: shape and text, not only colour; labels on bars; tap size.
- **Unit vs e2e tests**: `xpBreakdown` is pure and unit-tested; the pages are tested in a browser.

## 8. Possible questions at the defence

**Q: Where are the gamification rules shown to the user?**

A: On the achievements page, in the "How it works" column: what each action gives, the XP needed
for ranks 1 to 6, the six challenges, and how achievements work. Every number comes from the shared
constants, so the page cannot disagree with the API.

**Q: Why does the rank bar start empty at each rank?**

A: It runs from the start of the current rank to the start of the next one (`total − rankStart`
out of `nextRankAt − rankStart`). A bar from 0 to 600 would barely move at high ranks. This way,
each rank feels like a new step.

**Q: The API sends only `xpGained`. How do you show three rows?**

A: `xpBreakdown`: the goal is 20 if `goalJustMet`, the challenge is 30 if `challengeJustDone`, and
the lesson is what is left. The rows always add up to `xpGained`. It is a pure function, with its
own tests.

**Q: What is `legacyGoal`?**

A: Results saved before the XP existed (#180) have `xpGained: 0` but can have `goalJustMet: true`.
Subtracting 20 would give a negative lesson row. So the card shows no amount, only "Daily goal
reached".

**Q: Why is the earned date formatted in UTC?**

A: `day` is a course day, a date without a time. Turned into a moment at midnight UTC and shown in
the reader's time zone, it could become the day before in America. Formatting it in UTC shows the
date as written.

**Q: How do you know every achievement has a translated title?**

A: A unit test in `messages.test.ts` compares the keys of the `Gamification` messages with the codes
of `ACHIEVEMENTS` and `CHALLENGES`. A missing sentence fails the test.

**Q: What happens on the achievements page if I open another tab and finish a lesson?**

A: The page has `RefreshOn` on `COURSE_UPDATED`. The server sends that event after the finish, and
`RefreshOn` asks the server to render the page again (`router.refresh()`). (The socket gateway is Victor's, #181.)

**Q: How is "done" shown to a colour-blind user?**

A: With a check icon (`DoneMark`) and text ("Done", "Earned on..."), not only green. Locked cards
have a hidden "locked" text for screen readers.

**Q: Why is the challenge a link?**

A: When the challenge is a lesson kind, the link opens the lessons of that kind, grouped by status.
One click to a lesson that does the challenge. A passed lesson stays in the list, because redoing it
also counts.
