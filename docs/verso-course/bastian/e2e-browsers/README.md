# Firefox and WebKit: every browser test on three engines

> PRs: **#169** (closes #159, run every suite on Firefox and WebKit), **#177** (closes #176, the
> second visit in a new tab), **#172** (closes #34, the signup limit), and parts of **#192** (the
> layout gate on WebKit, the 429 cooldown, the throttler regression test).
> The claimed module this part defends: [Support for 2 additional browsers](../../../modules/browsers.md)
> (Minor, 1 point).
> The signup budget has its own page: [signup-budget.md](signup-budget.md).
> Not mine: the console gate itself (VictorBro, #2), the CI split in 8 jobs and the Playwright image
> (VictorBro, #198 and #200), `BROWSERS` and `make playwright-all` (VictorBro). Section 2 gives the
> details.

---

## 1. What it is for

The subject asks that the site works in Chrome, with **no error and no warning in the browser
console**. The module "Support for 2 additional browsers" asks for two more browsers, "fully
supported, tested, documented".

We have a big suite of browser tests written with **Playwright**. Before #169, it only ran on
Chromium (the engine of Chrome). My work was to make **every** test also run on **Firefox** and
**WebKit** (the engine of Safari), on every pull request, and to fix what broke.

What broke was not the pages a user sees. It was the **tests**: each engine does small things
differently.

- Each engine has its **own words** for "a request was cancelled".
- Firefox sometimes **never says** "the network is idle".
- Firefox and WebKit **complain** when a test leaves a page too fast, while Chromium stays quiet.
- WebKit applies the phone layout (the `viewport` tag) **a bit later** than the others.
- Three engines sign up **three times more accounts**, all from the same address, and hit the API's
  signup limit. That part is in [signup-budget.md](signup-budget.md).

### The image: one exam, three examiners

Imagine the same driving test checked by three examiners. They all check the same things. But one
writes "cancelled", another "aborted", the third "interrupted". One of them never says "you can go
now", so you have to watch the road yourself. My work was to teach the test sheet the words of each
examiner, so that a real mistake is still caught and a normal thing is not counted as a mistake.

### Technical words

| Word | Simple explanation |
|---|---|
| **Playwright** | A tool that drives a real browser from a test: open a page, click, type, read the screen. |
| **Engine** | The program inside a browser that draws pages and runs JavaScript. Chromium (Chrome, Edge), Gecko (Firefox), WebKit (Safari). |
| **Project** (Playwright) | One configuration of the suite. We have three: `chromium`, `firefox`, `webkit`. Each test runs once per project. |
| **Spec** | A test file, for example `auth.spec.ts`. |
| **Worker** | A process that runs tests in parallel with other workers. We use 2. |
| **Fixture** | Something a test asks for by name (`signedIn`, `onboarded`...) that Playwright prepares before and cleans after. |
| **Console gate** | Our rule: a test fails if the page logs any console error, any warning, any uncaught exception, or any failed request. |
| **`networkidle`** | Playwright's signal that no request has been open for 500 ms. |
| **Prefetch** | Next.js loads the pages behind visible links in advance, so a click is instant. |
| **CI** | "Continuous Integration": GitHub runs the checks on every pull request. |
| **Rate limit** | The API refuses a client that sends too many requests in a minute, with HTTP 429. |
| **Viewport tag** | `<meta name="viewport" content="width=device-width">`: tells a phone to use its real width instead of pretending to be 980 px wide. |

---

## 2. The files

| File | Role | Author |
|---|---|---|
| [e2e/playwright.config.ts](../../../../e2e/playwright.config.ts) | The Playwright config. I added the `firefox` and `webkit` projects and the rule in the comment above them. | file by VictorBro (#2); the two projects mine (#169); the `lesson`/`rest` split VictorBro (#198) |
| [e2e/package.json](../../../../e2e/package.json) | The `browsers` script installs the three browsers. | team file; one line mine (#169), one in #192 |
| [e2e/support/console-guard.ts](../../../../e2e/support/console-guard.ts) | The console gate. | **about half VictorBro** (#2: `watchConsole`, `formatViolations`, `isExpectedDocumentFailure`). Mine (#169): the words of each engine, the Firefox allowances on Grafana pages, `trackRequests` and the new `settle()`. `isExpectedRefusal` is Luca's (#205), `isRemovedAvatar` VictorBro's (#193) |
| [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts) | The sign up / log in / log out tests. I added `signOut()`, which waits for the redirect, and `logInSlot()` before each form login. | team file; those parts mine (#169, #172) |
| [e2e/tests/time-zone.spec.ts](../../../../e2e/tests/time-zone.spec.ts) | The time zone sync test. I made its second visit open a new tab. | Luca's file; the second tab mine (#177) |
| [e2e/support/layout.ts](../../../../e2e/support/layout.ts) | `expectFitsTheScreen`: a page must fit a 360 px phone. I added the wait for the viewport tag. | Luca's file (#68/#75); the wait mine (#192) |
| [e2e/tests/layout-gate.spec.ts](../../../../e2e/tests/layout-gate.spec.ts) | Tests the layout check itself, with a late viewport tag (WebKit) and with none. | mine (#192) |
| [e2e/support/routes.ts](../../../../e2e/support/routes.ts) | The list of pages the console gate visits. I added the lesson page. | team file; 6 lines mine (#192) |
| [e2e/support/session.ts](../../../../e2e/support/session.ts) | Accounts for the tests (`signUp`, worker fixtures). Uses my signup budget. | team file; the budget calls mine (#169, #172, #192) |
| [e2e/support/signup-budget.ts](../../../../e2e/support/signup-budget.ts), [e2e/tests/signup-budget.spec.ts](../../../../e2e/tests/signup-budget.spec.ts) | The signup and login budget, see [signup-budget.md](signup-budget.md). | mostly mine (#172, #169, #192) |
| [.github/workflows/e2e.yml](../../../../.github/workflows/e2e.yml) | The CI workflow. I made it install and run the three browsers. | file by VictorBro; three engines mine (#169); today's 8-job matrix and Playwright image are VictorBro's (#189, #198, #200) |
| [.devcontainer/Dockerfile](../../../../.devcontainer/Dockerfile) | The system libraries the three browsers need, so `make` can run them in the devcontainer. | VictorBro's file; the list of libraries mine (#169), updated since |
| [Makefile](../../../../Makefile), [compose.override.yml](../../../../compose.override.yml) | `playwright install` for the three browsers; the comment on the browser cache volume. | team files; one line each mine (#169). `BROWSERS ?= chromium` and `make playwright-all` came later (VictorBro) |
| [README.md](../../../../README.md#browser-support) | The "Browser support" section. | I wrote the first version (#169); rewritten since by the team |
| [apps/api/src/auth/auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts) | `@ThrottleByIp(...)` on `signup`. | VictorBro's file; the limit went 10 → 30 in my #31, back to 10 in my #172, then to `RATE_LIMITS.signup` (20) in VictorBro's #198 |
| [apps/api/test/error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | I added the test that pins the signup limit number. | Endrit's file (#126); that test mine (#172), updated by VictorBro to 20 |
| [apps/api/src/throttler/throttler-storage.spec.ts](../../../../apps/api/src/throttler/throttler-storage.spec.ts) | A regression test for a bug in `@nestjs/throttler`. | mine (#192) |

### File and dependency diagram

```mermaid
flowchart LR
  CFG["playwright.config.ts: projects chromium, firefox, webkit"] --> SPECS["e2e/tests/*.spec.ts"]
  SPECS --> GUARD["console-guard.ts: watchConsole, settle"]
  SPECS --> SESSION["session.ts: signUp, fixtures"]
  SPECS --> LAYOUT["layout.ts: expectFitsTheScreen"]
  SESSION --> BUDGET["signup-budget.ts"]
  AUTHSPEC["auth.spec.ts"] --> BUDGET
  BUDGET -.->|"POST /api/auth/signup and /login"| API["API: @ThrottleByIp"]
  CI[".github/workflows/e2e.yml"] -->|"--project=browser"| CFG
  MAKE["Makefile: make playwright-all"] -->|"--project=browser"| CFG
  DOCKER[".devcontainer/Dockerfile: browser libraries"] -.-> MAKE
```

---

## 3. The code, piece by piece

### 3.1 Three projects, one rule

```ts
  // The additional browsers minor: every spec runs on all three engines. A spec
  // that cannot hold on one of them says so with a test.skip naming the engine
  // and the reason, never by dropping the project. Run one with --project.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
```

- A **project** runs the whole suite in one browser. Three projects = every test three times.
- `devices['Desktop Firefox']` is Playwright's preset: the user agent, screen size, and so on.
- The rule in the comment matters at the defence: if a test cannot work on one engine, it must say
  so with `test.skip(browserName === 'webkit', 'reason')`. It must never quietly remove an engine.
  The list of those skips is in [browsers.md](../../../modules/browsers.md#limits-and-choices).

Elsewhere in the same file (not mine, but useful to know): `retries: 0`. A test that fails once and
passes the second time means the **app** is flaky, and the console gate must not hide that.

### 3.2 The console gate: each engine's words

The gate listens to the page and collects "violations". VictorBro wrote the base. Before #169, it
knew only Chromium's words. I changed this:

```ts
/**
 * A navigation cancels in-flight prefetches, and every engine reports each one
 * as a failed request, in its own words: Chromium `net::ERR_ABORTED`, Firefox
 * `NS_BINDING_ABORTED`, WebKit `cancelled` (or `Load request cancelled`). That
 * is the browser working correctly, not the app breaking.
 */
const IGNORED_REQUEST_FAILURES =
  /^(net::ERR_ABORTED|NS_BINDING_ABORTED|cancelled|Load request cancelled)$/;
```

When you click a link, Next.js stops the prefetches that are still loading. That is normal. Every
engine reports it as a "failed request", but with different words. The regex accepts exactly these
four messages, from start (`^`) to end (`$`). Any other failure, like a 500 or a CORS error, still
fails the test.

```ts
const ALLOWED_MESSAGES: RegExp[] = [
  /^\[JavaScript Warning: "Fingerprinting Protection is altering screen\.availWidth/,
  /^\[JavaScript Warning: "Failed to create WebGL context: WebGL creation failed:/,
  /^\[JavaScript Warning: "WEBGL_debug_renderer_info is deprecated in Firefox/,
];

function isAllowed(text: string, page: Page): boolean {
  return (
    new URL(page.url()).pathname.startsWith('/grafana/') &&
    ALLOWED_MESSAGES.some((pattern) => pattern.test(text))
  );
}
```

- These three warnings come from **Grafana's** login page (the monitoring dashboard), not from our
  code. Firefox logs them when Grafana's JavaScript reads the screen size or probes the GPU.
- They are allowed **only on `/grafana/` pages**. If the same warning appeared on one of our pages,
  the test would still fail.
- Each entry has a comment saying where it comes from and when to remove it. An allowed message is
  a hole in the gate, so it must be justified.

### 3.3 `settle()`: waiting until the page is quiet

Console messages arrive a bit after the page loads. If a test checked the list right after
`goto`, it would read an empty list and pass a page that throws half a second later. So the gate
waits first. Before #169 it waited for `networkidle`. That broke on Firefox:

- **Firefox** sometimes never reports `networkidle`, even when every request finished (seen on
  `/api/docs`).
- **Chromium** sometimes never reports a Next.js `_rsc` request as finished, so counting requests
  alone can wait forever there.

So `settle()` takes **whichever comes first**: the engine's own `networkidle`, or our own count.

```ts
function trackRequests(page: Page): void {
  // ...
  page.on('request', (request) => {
    tracker.inFlight.add(request);
    tracker.lastActivity = Date.now();
  });
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  // ...
}

export async function settle(page: Page): Promise<void> {
  // ...
  const quiet = (async () => {
    await page.waitForLoadState('load');
    while (!settled && (tracker.inFlight.size > 0 || Date.now() - tracker.lastActivity < QUIET_MS)) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  })();
  // ... timeout after SETTLE_TIMEOUT_MS that lists the requests still open
  try {
    await Promise.race([page.waitForLoadState('networkidle'), quiet, timeout]);
  } finally {
    settled = true;
    clearTimeout(timer);
  }
}
```

- `trackRequests` keeps a set of open requests per page, and the time of the last change.
- "Quiet" = the `load` event happened, no request is open, and nothing moved for `QUIET_MS = 500` ms.
- `Promise.race` returns as soon as the first of the three promises settles.
- `SETTLE_TIMEOUT_MS = 20_000`: if nothing settles in 20 s, the test fails **with the list of
  requests still open**, instead of a bare "test timeout" that tells you nothing.
- `finally` stops the loop and the timer, so nothing keeps running after the test.

### 3.4 Do not leave a page too fast

Firefox and WebKit report a navigation that was cut off. Chromium usually does not. Two tests
navigated away too fast.

**Sign out** in `auth.spec.ts`:

```ts
  /**
   * Waits for the redirect home before returning. Without it, the next goto
   * races the sign-out navigation: Chromium usually lets the goto win, Firefox
   * aborts it (NS_BINDING_ABORTED) and WebKit reports it interrupted.
   */
  const signOut = async (page: Page) => {
    await openMenu(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/en$/);
    expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  };
```

The click starts a redirect to the home page. The test now waits for that URL before doing anything
else. The last line checks that the session is really gone: `/api/auth/me` answers 401. (The URL
alone does not prove it: the button redirects home even if the logout request failed.)
`openMenu` was added later by Endrit, when the sign out button moved into the header menu (#220).

**The second visit in a new tab** (#177) in `time-zone.spec.ts`. The test checks that the browser's
time zone is saved once (one `PATCH /api/users/me`), then never again. It used to "visit again" by
navigating the same page away right after a `router.refresh()`. That cut off the refresh, and
Firefox and WebKit then logged cancellations **from the old page, after the new page had loaded**.
The gate could not tell them from the new page's own messages.

```ts
    // On the context, so the second tab below is counted too.
    page.context().on('request', (request) => {
      if (isProfilePatch(request)) patches += 1;
    });
    // ...
    const next = await page.context().newPage();
    const nextViolations = watchConsole(next);
    await next.goto(home);
    await settle(next);
    expect(patches).toBe(1);
```

- A **context** is like a browser profile: tabs in the same context share cookies, so the second
  tab is the same signed-in user.
- The PATCH counter listens on the **context**, so it counts requests from both tabs.
- Each tab has its own console gate. The first page is left alone, nothing is cut off.
- Result written in the PR: 0 failures in 24 local runs on the three browsers, against 4 in 24
  before.

### 3.5 The phone layout check on WebKit (#192)

`expectFitsTheScreen` (Luca) checks that a page fits a 360 px wide phone. On WebKit, the page
sometimes looked 980 px wide: a streamed page can add its viewport tag a little late, and WebKit
applies it a frame later. I added a wait:

```ts
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /width\s*=\s*device-width/,
  );
  await expect
    .poll(() => page.evaluate(() => document.documentElement.clientWidth), {
      message: `${route}: the layout viewport did not settle to ${screen}px`,
    })
    .toBe(screen);
```

- First: the viewport tag must exist. A page without it is still a real bug, and still fails.
- Then: `expect.poll` asks the page its width again and again until it is the phone width.

[layout-gate.spec.ts](../../../../e2e/tests/layout-gate.spec.ts) tests the check itself: one page
adds its viewport tag after 200 ms (on WebKit it starts at 980 px, then must pass), and one page has
no viewport tag (it must fail with an error that mentions "viewport").

---

## 4. Diagrams

### 4.1 Sequence: one test under the console gate, on one engine

```mermaid
sequenceDiagram
  participant T as Test (one project)
  participant G as console-guard.ts
  participant P as Page (Chromium, Firefox or WebKit)
  participant S as Production stack (Caddy, web, api)
  T->>G: watchConsole(page) before the first goto
  G->>P: listen to console, pageerror, request, requestfailed
  T->>P: goto("/en/learn/fr")
  P->>S: document, scripts, _rsc fetches, prefetches
  P-->>G: events (each one counted, errors kept)
  T->>G: settle(page)
  G-->>T: first of networkidle, quiet 500 ms, or 20 s error
  T->>T: expect(violations).toEqual([])
```

### 4.2 Flowchart: is this message a violation?

```mermaid
flowchart TD
  E["event from the page"] --> K{"kind?"}
  K -->|"console log, info"| IGN["ignored"]
  K -->|"console error or warning"| A{"on a /grafana/ page and in ALLOWED_MESSAGES?"}
  K -->|"uncaught exception"| A
  K -->|"failed request"| R{"reason is ERR_ABORTED, NS_BINDING_ABORTED, cancelled or Load request cancelled?"}
  R -->|"yes"| IGN
  R -->|"no"| A
  A -->|"yes"| IGN
  A -->|"no"| V["violation: the test fails"]
```

### 4.3 Flowchart: `settle()`

```mermaid
flowchart TD
  S["settle(page)"] --> W{"watchConsole called first?"}
  W -->|"no"| ERR["throw: call watchConsole first"]
  W -->|"yes"| RACE["race three promises"]
  RACE --> N["engine says networkidle"]
  RACE --> Q["load event, then 0 open requests for 500 ms"]
  RACE --> TO["20 s passed"]
  N --> DONE["return: the test can read the violations"]
  Q --> DONE
  TO --> FAIL["fail, listing the requests still open"]
```

### 4.4 How one pull request runs the browsers today

```mermaid
flowchart LR
  PR["pull request"] --> WF["e2e workflow"]
  WF --> C1["chromium, lesson"]
  WF --> C2["chromium, rest"]
  WF --> C3["chromium, content"]
  WF --> F1["firefox, lesson"]
  WF --> F2["firefox, rest"]
  WF --> W1["webkit, lesson"]
  WF --> W2["webkit, rest 1"]
  WF --> W3["webkit, rest 2"]
  C1 & C2 & C3 & F1 & F2 & W1 & W2 & W3 --> GATE["playwright (production stack): green only if all eight pass"]
```

The 8 jobs and the gate job are VictorBro's (#189, #198, #200). In #169 the three engines ran one
after the other in one job.

---

## 5. A concrete example, step by step

The console gate visits `/en/learn/fr` signed in, on **Firefox**.

1. `watchConsole(page)` attaches its listeners and starts counting requests.
2. `page.goto('/en/learn/fr')`. The page loads. Next.js prefetches the links on the page (for
   example the lesson pages).
3. The test, or the gate's next route, navigates. Next.js cancels two prefetches still loading.
   Firefox fires `requestfailed` twice with the reason `NS_BINDING_ABORTED`.
4. The regex `IGNORED_REQUEST_FAILURES` matches `NS_BINDING_ABORTED`: not a violation. On Chromium
   the same two events would say `net::ERR_ABORTED`, on WebKit `cancelled`.
5. `settle(page)`. Firefox does not report `networkidle` this time. Our count does: after the `load`
   event, the open set is empty and nothing moved for 500 ms. `settle` returns after about half a
   second.
6. `violations` is `[]`: the test passes on Firefox.

If instead the page had logged `console.error("x is undefined")`, step 6 would fail and print:

```
  1. [console.error] x is undefined
      at https://localhost/_next/static/chunks/....js:1:234
```

---

## 6. The tests

| File | What it checks |
|---|---|
| [e2e/tests/console.spec.ts](../../../../e2e/tests/console.spec.ts) | Every route of `routes.ts`, signed out and signed in: no console error, warning, exception or failed request. On the three engines. (Not my file, but it is the main user of my changes.) |
| [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts) | Sign up, log in, log out through the forms, with `signOut()` waiting for the redirect. |
| [e2e/tests/time-zone.spec.ts](../../../../e2e/tests/time-zone.spec.ts) | One PATCH of the time zone, then none on the next visit (in a new tab). |
| [e2e/tests/layout-gate.spec.ts](../../../../e2e/tests/layout-gate.spec.ts) | The phone check waits for a late viewport tag, and still fails without one. |
| [e2e/tests/signup-budget.spec.ts](../../../../e2e/tests/signup-budget.spec.ts) | The budget waits out a 429, stops after three 429s, does not retry a 500 (see [signup-budget.md](signup-budget.md)). |
| [apps/api/test/error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | "sends server.rateLimited on the twenty-first signup in a minute from one address". |
| [apps/api/src/throttler/throttler-storage.spec.ts](../../../../apps/api/src/throttler/throttler-storage.spec.ts) | One route leaving its block must not reset the signup counter's timers. |

Commands, inside the devcontainer:

```bash
# the whole browser suite on the three engines, as CI runs it
make playwright-all

# only the two additional engines
make test-e2e BROWSERS="firefox webkit"

# one engine on a stack that is already up
pnpm --filter @ft/e2e run test:e2e --project=firefox

# the API tests above
pnpm --filter @ft/api test        # throttler-storage.spec.ts
pnpm --filter @ft/api run test:e2e  # error-codes.e2e-spec.ts (needs db and redis, see make ci)
```

`make test-e2e` and `make playwright-all` first restart the API on the fixture LLM, run the suite,
then put back the provider from `.env` (VictorBro's Makefile logic).

---

## 7. The concepts I must be able to explain

1. **What a browser engine is**, and why Firefox and WebKit are a real test (different code, not
   Chrome with another name). WebKit in Playwright is Safari's engine, not the Safari app.
2. **Playwright projects, workers and fixtures.** One project per engine. Why we chose a fixed
   2 workers (3 in CI) and no retries.
3. **The console gate.** Why the subject cares about the console, what counts as a violation, and
   why every allowance is narrow and commented.
4. **Asynchronous events in a browser.** Why you must wait before reading the console, and why
   `Promise.race` of two signals is safer than one.
5. **Navigation and cancelled requests.** Why prefetches are cancelled, why that is not a bug, and
   why a test must not cut off its own page.
6. **Browser contexts and tabs.** A new tab in the same context = same cookies, same user.
7. **The viewport tag** and why WebKit can apply it late.
8. **Rate limits and 429**, and why the test suite fits the limit, not the other way round (see
   [signup-budget.md](signup-budget.md)).

---

## 8. Possible questions at the defence

**Q: Which browsers do you support, and how do you prove it?**
A: Chromium, Firefox and WebKit (Safari's engine). Every Playwright test runs on the three, on
every pull request: the CI shows six green jobs (three engines × two parts). The README has a
"Browser support" section with the limits.

**Q: Why Firefox and WebKit, and not Edge?**
A: Edge uses Chromium, the same engine as Chrome, so it would test nothing new. Firefox and WebKit
are the two other big engines, and Playwright ships both.

**Q: Is WebKit the same as Safari?**
A: No. It is the engine inside Safari, built by Playwright. It catches engine differences, but not
everything of the Safari app. We say so in the limits.

**Q: What did you have to fix to make the tests pass on Firefox and WebKit?**
A: Mostly the tests, not the pages: each engine's words for a cancelled request, `settle()` that does
not rely only on `networkidle`, waiting for redirects before the next page, a new tab for a second
visit, waiting for the viewport tag on WebKit, and pacing signups. In the app, I fixed the drag on
the lesson board for Firefox (it never starts a drag from a `<button>`), see
[lesson-player-web](../lesson-player-web/README.md#38-b2-the-matching-board-and-the-firefox-drag-fix-boardtsx).

**Q: Why not just ignore all failed requests on Firefox?**
A: Then a real bug, like a request answering 500, would pass. The regex accepts four exact messages
that mean "cancelled", nothing else.

**Q: Why are the Grafana warnings allowed only on `/grafana/` pages?**
A: They come from Grafana's own JavaScript. On our pages, the same warning would mean our code does
something wrong, so it must still fail.

**Q: Why not use `networkidle` like before?**
A: Firefox sometimes never reports it, so tests waited until timeout. But counting requests alone
fails on Chromium, which sometimes never reports a Next.js request as finished. Taking whichever
comes first works on all three.

**Q: Why zero retries? Retries would make CI greener.**
A: A test that fails, then passes on retry, shows a flaky **app**. For a console gate, a retry would
hide a real problem. (This choice was in the config before me; I kept it.)

**Q: Why open a new tab in the time zone test instead of just going to the page again?**
A: Going to the page again cut off a `router.refresh()` still running. Firefox and WebKit then logged
cancellations from the old page after the new page loaded, and the gate counted them against the new
page. A new tab in the same context is the same user, and nothing is cut off.

**Q: Why does `make` run only Chromium?**
A: To stay fast on a laptop. `make playwright-all` runs the three, and CI always runs the three.
(`BROWSERS ?= chromium` is VictorBro's later change.)

**Q: How do you handle a test that cannot run on one engine?**
A: With a `test.skip` that names the engine and the reason, never by removing the project. The
skips are listed in `docs/modules/browsers.md`.

**Q: What is the signup limit and why did the tests hit it?**
A: The API allows 20 signups a minute from one address today (it was 10 after my #172). All browsers
of a test run come from the same address, and three engines need three times more accounts. The
suite now books a time for each signup, see [signup-budget.md](signup-budget.md).
