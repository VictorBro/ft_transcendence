# Browser tests: the roadmap and lesson loop (`roadmap.spec.ts`)

> Related PR: **#202** "test(e2e): #96 the roadmap and lesson loop on real lessons" (squash `bc624d3`). Then **#203** (squash `0778fce`, the reading lesson #148), which adds three reading cases to the same file. Then **#220** (squash `8586314`), which creates `menu.ts`.
> My files: [roadmap.spec.ts](../../../../e2e/tests/roadmap.spec.ts) (created in #202, extended in #203) and [menu.ts](../../../../e2e/support/menu.ts) (created in #220). In [lesson-play.ts](../../../../e2e/support/lesson-play.ts), I wrote `playToLastPage` (#202) and `skimDocument` (#203).
> **Not mine**: `lesson-play.ts` was **created by Bastian** (`bastian-schnitzler`, #192, then #197). **Luca** also changed it (#205: the "Continue to the exam" button). [console-guard.ts](../../../../e2e/support/console-guard.ts) and [live.ts](../../../../e2e/support/live.ts) are VictorBro's. [session.ts](../../../../e2e/support/session.ts) is shared (VictorBro, Luca, Bastian, me). The Playwright config and the CI workflow are mostly VictorBro's and Bastian's.
> See also: [../throttler/README.md](../throttler/README.md) (the limit of 100 requests per minute) and [../seed/README.md](../seed/README.md) (how lessons get into the database).

## 1. What it is for

### The idea in simple words

An **end-to-end test** ("e2e") plays the part of a **real user**. A robot opens a real browser. It goes to the real site. It clicks the real buttons. The site talks to the real API and the real database. Nothing is fake.

`roadmap.spec.ts` tests **a learner's main path** (issue #96):

1. They sign up and pick a course: French, level A1.
2. They pick a **daily goal**: 10, 30 or 60 minutes a day.
3. The course page **suggests** lessons to them.
4. They play a lesson, page by page, up to the results.
5. The day's goal is reached. Their day **streak** starts.
6. They find the lesson again in the list, marked **Passed**.

The test uses the **real lessons** from the [`content/`](../../../../content/) folder. They are the ones learners play. If a real lesson breaks the play screen, the test breaks too.

### The real problem: knowing the answers

The browser **never** receives the right answers. Otherwise, a learner could cheat by reading the page.

So how does the robot know what to answer? It does what a student with the teacher's book would do. It reads the lesson again directly from `content/`. It builds the same list of questions and answers as the API (the "plan"). Then it finds each question on screen by its text.

### What the file checks (13 cases)

| Case | In one sentence |
|---|---|
| goal 10 | The suggested lesson meets the goal and starts a one-day streak. |
| goal 30 | A lesson with zero right answers still counts for the day. |
| goal 60 | The course page suggests six lessons. |
| two tabs | Two lessons finished at the same time only meet the goal once. |
| retake a lesson | Retaking a lesson on the same day raises the best score to 100. |
| lesson list | The Passed filter, page 2 through the address, and the list without JavaScript. |
| Coming soon | A lesson that isn't ready: "Coming soon" in the list, a 404 page if you go to its address. |
| grammar, vocabulary, functions | One lesson of each kind played at 100, then Passed in the list. |
| reading (#203) | A reading lesson played at 100, with the countdown skipped using a fake clock. |
| reading and reload (#203) | Reloading the page gives no extra time and does not show the hidden text again. |
| tablet and phone (#203) | The text to read is next to the questions on a tablet, above them on a phone. |

### Technical words

| Word | Simple explanation |
|---|---|
| **Playwright** | A library that drives real browsers (Chromium, Firefox, WebKit) from code. Like a remote control for a browser. |
| **Spec** | A test file (`*.spec.ts`). |
| **Fixture** | Something Playwright sets up before the test and cleans up after. Here: an account that is already signed up. |
| **`freshLearner`** | A fixture: a brand-new account, created just for this test. |
| **`onboarded`** | A fixture: an account shared between several tests, already enrolled in French A1. |
| **Locator** | A way to find an element on the page. For example "the button called Start the lesson". |
| **`getByRole`** | Finding an element by its role (button, link, heading) and its name, the way a screen reader would. |
| **Assertion** | A check: `expect(...)`. If it is false, the test fails. |
| **Retrying assertion** | `toBeVisible()` does not look just once. It keeps retrying for up to 10 seconds. No need to write "wait 2 seconds". |
| **`page.request`** | Calling the API directly, with the logged-in user's cookies. Like going through the back door instead of the shop window. |
| **Context** | A "clean" browser, with its own cookies. Two contexts for the same account = two tabs. |
| **Console guard** | A watcher on the browser console. An error or a warning = the test fails. |
| **Hydration** | Next.js first sends a "dead" HTML page. Then React makes the buttons active. A click that comes too early does nothing. |
| **Lesson plan** | The list of a lesson's pages and questions, with the right answers. |
| **Unit** | One question in the plan. |
| **429** | The HTTP "too many requests" code. It comes with `Retry-After`: the number of seconds to wait. |
| **Daily goal** | One lesson counts for 10 minutes. So 10 min = 1 lesson, 30 = 3, 60 = 6. |
| **Streak** | The number of days in a row on which the goal was reached. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [e2e/tests/roadmap.spec.ts](../../../../e2e/tests/roadmap.spec.ts) | The 13 cases. | me (#202, #203) |
| [e2e/support/lesson-play.ts](../../../../e2e/support/lesson-play.ts) | Plays a lesson: in the browser, or directly through the API. | **Bastian** (creation), me (`playToLastPage`, `skimDocument`), **Luca** (#205) |
| [e2e/support/menu.ts](../../../../e2e/support/menu.ts) | `openMenu`: opens the header menu. Used by other specs (auth, locale, onboarding…), not by `roadmap.spec.ts`. | me (#220) |
| [e2e/support/session.ts](../../../../e2e/support/session.ts) | The test accounts (`freshLearner`, `onboarded`) and `placeCourse`. | VictorBro, Luca, Bastian, me |
| [e2e/support/console-guard.ts](../../../../e2e/support/console-guard.ts) | The console watcher (`watchConsole`) and `settle`. | VictorBro |
| [e2e/support/live.ts](../../../../e2e/support/live.ts) | `liveConnection`: waits until the real-time connection (WebSocket) is ready. | VictorBro |
| [e2e/playwright.config.ts](../../../../e2e/playwright.config.ts) | The settings: 3 browsers, no retries, 2 tests in parallel. | VictorBro, Bastian, Luca |
| [.github/workflows/e2e.yml](../../../../.github/workflows/e2e.yml) | The automatic run on GitHub for every PR. | VictorBro, Bastian |
| [e2e/package.json](../../../../e2e/package.json) | The `test:e2e` script. | team |
| [Makefile](../../../../Makefile) | `make test-e2e`, `make playwright`, `make playwright-all`. | team |

### Diagram of the files and dependencies

```mermaid
flowchart LR
  SPEC["tests/roadmap.spec.ts (me)"]
  LP["support/lesson-play.ts (Bastian, me, Luca)"]
  SES["support/session.ts (test accounts)"]
  CG["support/console-guard.ts (watcher)"]
  LIVE["support/live.ts (WebSocket ready)"]
  MENU["support/menu.ts (me)"]
  OTHER["other specs: auth, locale, onboarding..."]
  SHARED["@ft/shared (buildPlan)"]
  CONTENT["content/ (the lessons as JSON)"]
  STACK["the real site (Caddy, web, api, database)"]

  SPEC --> LP
  SPEC --> SES
  SPEC --> CG
  SPEC --> LIVE
  OTHER --> MENU
  LP -->|"reads the lessons again"| CONTENT
  LP -->|"builds the plan"| SHARED
  SPEC -->|"https://localhost"| STACK
  STACK -.->|"the seed copied"| CONTENT
```

The `content/` folder is used twice. The **seed** copies it into the database: that is what the site shows. And `lesson-play.ts` reads it again: that is how it knows the answers.

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what is cut, and the comments are explanations added here. The exact code is in the linked file.

### 3.1 Picking the lessons on its own

**What happens.** The test does not contain a hand-written list of lessons. It looks in `content/` for every French A1 lesson that is ready. Then it sorts them from shortest to longest.

**Why.** A new lesson gets tested without anyone having to remember to add it. And the cases that play several lessons take the shortest ones: each page is a request, and the API only accepts 100 per minute.

```ts
const BY_LENGTH = KINDS.flatMap((kind) => contentLessons(LANG, LEVEL, kind))
  .map((id) => {
    const { pages } = lessonPlan(id);
    return { id, pages: pages.length, units: pages.flatMap((p) => p.units).length };
  })
  .sort((a, b) => a.pages - b.pages || a.units - b.units || a.id.localeCompare(b.id))
  .map(({ id }) => id);
const SHORTEST = BY_LENGTH[0]!;
```

- `contentLessons` reads the files in `content/briefs/` and keeps the right language, the right level and the right kind.
- We sort by number of pages, then of questions, then by name. The name breaks ties: the order is always the same.

### 3.2 Opening a page without leaving a mess

**What happens.** Before doing anything on a page, the test waits for it to be **quiet**: real-time connection ready, no request still in flight.

**Why.** Leaving a page that is still working writes a warning to the console. The watcher would fail the test for nothing. It is like waiting for someone to finish their sentence before you leave.

```ts
async function visit(page: Page, url: string): Promise<void> {
  const live = liveConnection(page);
  await page.goto(url);
  await live;
  await settle(page);
}
```

We "arm" the wait for the WebSocket **before** opening the page. Otherwise, the response could arrive before we are listening.

### 3.3 A full case: "goal 10"

**What happens, step by step.**

1. A new account is created.
2. The console watcher starts listening.
3. The account is placed in French A1 with 10 minutes a day.
4. We ask the API which lesson it suggests.
5. We open the course page. We see "Reach your daily goal to start a streak."
6. We click Start, then "Start the lesson".
7. We play the whole lesson with the right answers.
8. We see "Daily goal reached", then "1 day streak, today included."
9. The console must have stayed clean.

```ts
test('goal 10: the proposed lesson meets the goal and starts the streak', async ({
  freshLearner: page,
}) => {
  const violations = watchConsole(page);
  await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 10 });
  const [proposed] = (await readToday(page)).proposed;
  // ...
  await page.getByRole('button', { name: 'Start the lesson' }).click();
  await page.waitForURL(/\/play$/);
  await playToResults(page, proposed!.id);
  await expect(page.getByText('Daily goal reached')).toBeVisible();
  // ...
  await expect(page.getByText('1 day streak, today included.')).toBeVisible();
  expectSilent(violations);
});
```

**Why a new account?** Playing a lesson changes the account's goal and streak. Other tests read these values on the shared account. A new account bothers nobody.

**Why does `placeCourse` go through the API?** Picking the course is not what we are testing here. Another test (onboarding) already checks those screens. Going through the API is faster.

### 3.4 The "two tabs" case: the race

**What happens.** The goal is 3 lessons. We finish one. Then we take two other lessons up to their **last page**, in two tabs. And we send the two last pages **at exactly the same time**.

**What we check.** Only one of the two responses says "goal just met" (`goalJustMet`).

**Why this is a real risk.** Picture two cashiers reading the same "2 lessons done" counter at the same moment. Each adds theirs and shouts "3, goal reached!". We would have counted it twice. On the API side, `lockCourse` in [goal.ts](../../../../apps/api/src/lessons/goal.ts) (Luca's) locks the course row (`FOR UPDATE`): the second one waits for the first to finish. The test proves this lock works.

```ts
const sendOne = await playToLastPage(page.request, LANG, second!);
const sendOther = await playToLastPage(other.request, LANG, third!);
const finished = await Promise.all([sendOne(), sendOther()]);

const met = finished.map((attempt) => attempt.results!.finish.goalJustMet);
expect(met.filter(Boolean), 'the goal met by one of the two').toHaveLength(1);
```

`Promise.all` starts both at the same time and waits for both.

### 3.5 `playToLastPage`: getting ready without finishing (my part of `lesson-play.ts`)

**What happens.** The function plays a lesson through the API, **every page except the last one**. Then it returns a **function** that will send the last page when we call it.

**Why a function?** A promise goes off right away, like a letter already posted. A function is a letter ready in your hand: you post it when you want. Here, we want to post both at the same time.

```ts
while (attempt.current !== null && attempt.current.index < last) await sendCurrent();
expect(attempt.current?.index, `${id}: the cursor on its last page`).toBe(last);
return async () => {
  const finished = await sendCurrent();
  expect(finished.current, `${id}: finished by its last page`).toBeNull();
  return finished;
};
```

Before #202, there was only `finishThroughApi`, which played everything in one go. Now, `finishThroughApi` simply uses `playToLastPage` and then calls the function.

### 3.6 Waiting when the API says "too many requests" (Bastian)

**What happens.** If the API answers 429, the test waits for the given number of seconds, then retries. At most 3 times.

**Why.** The API accepts 100 requests per minute per account (my guard, see [../throttler/README.md](../throttler/README.md)). A lesson through the API is one request per page. If we still go over after 3 waits, the limit is not the expected one: we fail on purpose.

```ts
const response = await request.post(url, { data });
if (response.status() !== 429) return response;
if (waits === MAX_RATE_LIMIT_WAITS) {
  throw new Error(`${url}: still 429 after ${waits} waits for the rate limit`);
}
const seconds = Number(response.headers()['retry-after'] ?? '5');
```

### 3.7 `playLesson`: playing in the browser (Bastian)

**What happens.** It is a loop:

1. Which page is on screen? The player writes it into a `data-page-index` attribute.
2. We answer that page's questions, with a learner's gestures: typing, ticking, clicking the words in order.
3. We click the main button (Check, Continue, Next…).
4. We start again, until the results page.

```ts
for (;;) {
  if (/\/results$/.test(new URL(page.url()).pathname)) return;
  const index = await pageIndex(page);
  if (stop?.(index)) return;
  await answerPage(page, plan.pages[index]!, (unit) => isRight(order.get(unit.id) ?? 0), {
    skim,
  });
  await sendPage(page);
  // ...
}
```

- `share` says what share of the answers must be right: 1 = all right, 0 = all wrong, 0.5 = one in two.
- `stop` lets us stop on a specific page (useful for reading).
- A wrong typed answer is `'zzz'`. A wrong order is the right order reversed.

### 3.8 `skimDocument`: the "skim" page (my part, #203)

**What happens in a reading lesson.** A page shows a text for a limited time. Then the text disappears and a question opens: "Answer from memory".

**What the function checks.**

- While reading: the question is hidden, and the Check button is disabled.
- We put the text away: either with the "I've finished reading" button, or by **skipping the time**.
- Afterwards: the text is gone, the question is visible and has **focus** (the keyboard cursor is on it), Check is enabled.

**Skipping the time.** The countdown runs in the browser. `page.clock.install()` replaces the browser's clock with a fake one. `fastForward` moves it forward in one jump. The test does not wait a real minute.

```ts
if (how === 'finish') {
  await finished.click();
} else {
  const [m, s] = (await page.getByTestId('skim-time-left').innerText()).split(':').map(Number);
  await page.clock.fastForward((m! * 60 + s! + 1) * 1000);
}
await expect(reading).toHaveCount(0);
await expect(question).toBeFocused();
```

### 3.9 `openMenu` (#220)

**What happens.** Since #220, the header keeps its links behind a **Menu** button. `openMenu` opens that menu.

**The trap.** The button arrives in the HTML before React makes it active (hydration). A click that comes too early is lost. So we **retry**: "if the menu is not open, click; then check that it is open".

```ts
await expect(async () => {
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true', { timeout: 1_000 });
}).toPass();
```

`aria-expanded="true"` is the attribute that says "this menu is open". The button's name is a parameter, because in German it is called `Menü`.

## 4. The execution path

### 4.1 Sequence: the "goal 10" case

```mermaid
sequenceDiagram
  autonumber
  participant T as roadmap.spec.ts
  participant LP as lesson-play.ts
  participant C as content/
  participant B as Browser
  participant A as API
  participant D as Database

  T->>B: new account (freshLearner)
  T->>B: the watcher listens to the console
  T->>A: place the course: French A1, 10 min
  T->>A: which lesson do you suggest?
  A-->>T: the suggested lesson
  T->>B: open the course page, click Start
  T->>LP: play the lesson
  LP->>C: read the lesson again
  LP->>LP: build the plan (the answers)
  loop each page
    LP->>B: answer, click Check then Continue
    B->>A: send the page
    A->>D: save
  end
  A->>D: last page: goal and streak (under lock)
  B-->>T: "Your results", "Daily goal reached"
  T->>B: course page: "1 day streak, today included."
  T->>T: console clean?
```

### 4.2 Decision: after a click on the main button

```mermaid
flowchart TD
  A["Click on the main button"] --> R{"Page type?"}
  R -->|"exercise"| P{"Is the correction shown?"}
  P -->|"yes"| P2["Click on Continue"]
  P -->|"no (moves on by itself)"| W
  P2 --> W
  R -->|"exam"| E{"Message 'Type the article before the word.'?"}
  E -->|"yes"| E2["Second click, which sends"]
  E -->|"no"| W
  E2 --> W
  R -->|"other"| W
  W["Wait for the next page or the results"] --> X{"Did the player reject the page?"}
  X -->|"yes"| F["The test fails with the message shown"]
  X -->|"no"| OK["We carry on"]
```

### 4.3 Decision: the API answers 429

```mermaid
flowchart TD
  S["Send the request"] --> Q{"429 response?"}
  Q -->|"no"| OK["We keep the response"]
  Q -->|"yes"| M{"Already waited 3 times?"}
  M -->|"yes"| ERR["Failure: the limit is not the expected one"]
  M -->|"no"| WAIT["Wait Retry-After seconds"]
  WAIT --> S
```

### 4.4 On GitHub (CI)

**CI** (continuous integration) runs the tests automatically on every PR.

```mermaid
flowchart LR
  PR["A PR"] --> M["3 browsers x 2 parts, + 1 on Chromium, + 1 on WebKit = 8 jobs"]
  M --> S1["Start the real site (production)"]
  S1 --> S2["Check that Caddy answers"]
  S2 --> S3["Create the tables and fill the database (seed)"]
  S3 --> S4["Run Playwright"]
  S4 --> G["One last job: is everything green?"]
```

The tests are split into parts to go faster: the specs that play lessons (`roadmap.spec.ts` is one of them), and everything else. On Chromium, a third part plays every French A1 lesson, and "everything else" is cut in two on WebKit, the slowest.

## 5. A concrete step-by-step example

**The "retake a lesson" case, on the shortest lesson.**

Today, the three shortest French A1 lessons are:

| Lesson | Pages | Questions |
|---|---|---|
| `fr-indefinite-articles-and-noun-gender` | 13 | 33 |
| `fr-here-there-now-tomorrow` | 14 | 34 |
| `fr-er-verbs-present` | 14 | 41 |

So the shortest is `fr-indefinite-articles-and-noun-gender`. *(Computed on the current `content/`. If a shorter lesson comes along, the test will pick it up on its own.)*

1. A new account is placed in French A1, 10 minutes a day.
2. We open the lesson and click "Start the lesson".
3. We play with one right answer in two: out of 33 questions, 16 are right.
4. The API gives a score **under 100**. The lesson page shows "Best score:" with that score.
5. On the results page, we click "Retake the lesson", then confirm with "Retake".
6. We do land back on the lesson's **first page**.
7. We replay everything right: "Score: 100 / 100".
8. The lesson page shows "Best score: 100%".
9. The console stayed clean.

**The other lessons played.** Grammar: `fr-er-verbs-present`. Vocabulary: `fr-alphabet-and-accents`. Functions: `fr-greetings-and-goodbyes` (the first in alphabetical order). Reading: `fr-reading-a-travel-blog`, in French A2, because A1 does not have a ready reading lesson yet.

## 6. The tests

This folder **is** a test. Here is how to run it.

| Command | What it does |
|---|---|
| `make test-e2e` | Starts the site on the fixture tutor, without an LLM key, runs all the browser tests, then puts back the provider named in `.env`. |
| `make playwright` | The site must already be running. Runs the tests on Chromium, then deletes the test accounts from the database. Refuses an api on a real LLM provider, unless `E2E_REAL_LLM=1` is set. |
| `make playwright-all` | Like `make test-e2e`, on all three browsers, like the CI. |
| `pnpm --filter @ft/e2e run test:e2e roadmap.spec.ts --project=chromium` | Only this file, on Chromium (the site must be running). |
| `make report` | Shows the latest Playwright report on port 9323. |

Three settings to know in [playwright.config.ts](../../../../e2e/playwright.config.ts):

- **We test the production site**, at `https://localhost`, through Caddy. Not the development server: it writes warnings to the console, and the watcher would always fail.
- **No retries** (`retries: 0`). If a test passes on the second try, the application is what is flaky. A retry would hide the bug.
- **Three browsers**: Chromium, Firefox, WebKit. The subject asks for several browsers.

A lesson played page by page takes a long time. So the file gives each case 4 minutes (`timeout: 240_000`), instead of the default 30 seconds.

## 7. The concepts to be able to explain

1. **E2e test or unit test.** A unit test checks a single function, quickly, with fakes. An e2e test checks the whole system, more slowly, without fakes. It catches what a unit test does not see: a real lesson that breaks the screen, a button that does not become active.
2. **Knowing the answers without cheating.** The test reads `content/` again and builds the same plan as the API. No special route for tests, no reading from the database.
3. **Checks that retry.** We never write "wait 2 seconds". We write "this text must be visible", and Playwright waits up to 10 seconds.
4. **A new account when something changes.** Otherwise, one test would get in the way of the others.
5. **The race and the lock.** Two finishes at the same time must only count the goal once. The database lock puts them in a queue. The test proves it.
6. **The clean console.** Zero errors, zero warnings: it is a requirement of the subject. Hence the waits before leaving a page.
7. **The fake clock.** We skip the countdown instead of waiting for it.
8. **Without JavaScript.** The lesson list must show even without JavaScript, because the server builds it.
9. **Tablet and phone.** We change the window size (834 px, then 390 px) and compare the position of the text and the questions.

## 8. Possible questions at the oral defence

**Q: Why Playwright and not Cypress or Selenium?**

A: Playwright drives all three engines (Chromium, Firefox, WebKit) with the same code, and the subject asks for several browsers. It retries its checks on its own and can handle several tabs and a fake clock. The choice was made at the start of the project (VictorBro's config).

**Q: Why the real lessons and not a test lesson?**

A: They are the ones learners play. A fake lesson could work while a real one breaks the screen. And new lessons get tested with no list to maintain.

**Q: The browser doesn't have the answers. How does the test answer correctly?**

A: It reads the lesson again from `content/` and builds the same plan as the API, with `buildPlan`. It finds each question on screen by its text.

**Q: Why a new account per case?**

A: Playing a lesson changes the goal and the streak. The shared account must keep its own for other tests. The only case that only reads ("Coming soon") uses the shared account.

**Q: What does the two-tabs case prove?**

A: That the goal is only counted once when two lessons finish at the same time. On the API side, a lock (`FOR UPDATE`) makes the two finishes go through one after the other.

**Q: Why does `playToLastPage` return a function and not a promise?**

A: A promise goes off right away. A function waits until you call it. With two functions ready, we send the two last pages at the same moment.

**Q: What about the limit of 100 requests per minute?**

A: We play the shortest lessons. And on a 429, the test waits for the given time, at most 3 times.

**Q: Why no retry when a test fails?**

A: The test checks the console. If it passes on the second try, the application is what is flaky. A retry would hide the bug.

**Q: Why the production site and not the development server?**

A: The development server writes warnings to the console. The watcher would always fail, or we would have to ignore messages, and we would miss the real problems.

**Q: How do you test the countdown without waiting?**

A: With a fake clock: `page.clock.install()`, then `fastForward` by the time left. Another case uses real time, to check that a reload gives no extra time.

**Q: What is `openMenu` for?**

A: To open the header menu (#220). A click before hydration is lost, so the function retries until it sees `aria-expanded="true"`.

**Q: Is all of `lesson-play.ts` yours?**

A: No. Bastian created it (#192, #197) and Luca changed it (#205). I added `playToLastPage` (#202) and `skimDocument` (#203).
