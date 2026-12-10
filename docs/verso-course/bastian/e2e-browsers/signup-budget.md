# The signup budget: making the tests fit the API's limit

> PRs: **#172** (closes #34: restore the signup limit, and make the suite queue its signups),
> **#169** (the budget for three engines, and the login budget), **#192** (the shared 429
> cooldown, the throttler regression test).
> Main file: [e2e/support/signup-budget.ts](../../../../e2e/support/signup-budget.ts).
> Back to the part: [README.md](README.md).
> Not mine in this file: `perMinute` reading the limits from the environment (VictorBro, #198), the
> discussion budget (Luca, #205), today's default numbers (VictorBro, #198 and #237).

---

## 1. What it is for

`POST /api/auth/signup` is the most expensive public route of the API: each call hashes a password
with argon2 (slow on purpose) and writes a user row. So it has a **rate limit per address**: a
decorator `@ThrottleByIp(...)` on the route. Today it is `RATE_LIMITS.signup`, **20 a minute** by
default ([rate-limits.ts](../../../../apps/api/src/throttler/rate-limits.ts), VictorBro).

The history matters, because an evaluator may ask about it:

1. In my **#31**, the browser suite kept hitting the limit on a laptop, and I raised it from 10 to
   30. That made the app weaker to fix a test problem.
2. In **#172** I put it back to **10** and fixed the problem the right way: the **tests** wait for
   room in the limit, instead of the limit growing to fit the tests. I added an API test that pins
   the number, so nobody can change it again without noticing.
3. Later, VictorBro moved the limit to `rate-limits.ts` with a default of **20** (#198). The test now
   checks 20.

Why do the tests need so many signups? Each worker creates its own accounts, and some tests need a
fresh account. **All browsers of a run reach the API from the same address** (through Caddy, from the
same machine). So the whole run shares one budget. With three engines (#169), a run needs three times
more accounts.

### The image: a restaurant with a booking book

The restaurant (the API) accepts at most 20 guests per hour (per 65 seconds here). Without a booking
book, all the guests (the test workers) arrive at once and most are turned away (429). With the book,
each guest first writes their arrival time in a **shared book**. If the book already has 20 guests in
the last 65 seconds, the new guest books a later time and waits. Nobody is turned away.

The book must be shared between workers, which are separate processes. So it is a **file** on disk,
and only one worker may write in it at a time: a **lock**.

### Technical words

| Word | Simple explanation |
|---|---|
| **Rate limit** | The most requests a client may send in a time window. More gets HTTP 429 "Too Many Requests". |
| **`@ThrottleByIp`** | VictorBro's decorator: count this route per client address, even for a signed-in user. |
| **Sliding window** | "No more than N in **any** 65 seconds", not "N per clock minute". |
| **Booking / slot** | A send time written in the shared log before the request is sent. |
| **Lock with `mkdir`** | Creating a folder is atomic: if two processes try, exactly one succeeds. That makes a simple lock between processes. |
| **Stale lock** | A lock left by a worker that died. After 5 s it is removed. |
| **`Retry-After`** | A header on a 429: how long to wait (seconds, or a date). |
| **Cooldown file** | A file holding "nobody sends before this time", written after a 429 and read by every worker. |

---

## 2. The files

| File | Role | Author |
|---|---|---|
| [e2e/support/signup-budget.ts](../../../../e2e/support/signup-budget.ts) | The budget: `withLock`, `book`, `waitForBudget`, `requestWithBudget`, `deferBudget`, `signUpSlot`, `logInSlot`. | mine (#172, #169, #192), except `perMinute` (VictorBro, #198) and `DISCUSSIONS` (Luca, #205) |
| [e2e/tests/signup-budget.spec.ts](../../../../e2e/tests/signup-budget.spec.ts) | Tests of the budget logic, on temporary files. | mine (#192) |
| [e2e/support/session.ts](../../../../e2e/support/session.ts) | `signUp()` goes through `signUpRequest()`; worker fixtures get `WORKER_SIGNUP_TIMEOUT_MS`. | team file; those calls mine |
| [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts) | Calls `signUpSlot()` before the signup form, `logInSlot()` before the login form. | team file; those calls mine |
| [apps/api/test/error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | Pins the limit: the 21st signup in a minute from one address gets 429 `server.rateLimited`. | test mine (#172, with 10 and 11), number updated by VictorBro |
| [apps/api/src/throttler/throttler-storage.spec.ts](../../../../apps/api/src/throttler/throttler-storage.spec.ts) | Regression test for a timer bug in `@nestjs/throttler`. | mine (#192) |

---

## 3. The code, piece by piece

### 3.1 One budget per route

```ts
const WINDOW_MS = 65_000;

export interface Budget {
  perWindow: number;
  log: string;
}

const SIGNUPS: Budget = {
  perWindow: perMinute('SIGNUP_LIMIT_PER_MINUTE', 20),
  log: join(tmpdir(), 'ft-e2e-signups.json'),
};

const LOGINS: Budget = {
  perWindow: perMinute('LOGIN_LIMIT_PER_MINUTE', 20),
  log: join(tmpdir(), 'ft-e2e-logins.json'),
};
```

- `WINDOW_MS` is the API's 60 s window **plus 5 s of slack**. A slot is booked when the request is
  due, but the API counts it when it arrives, which can be a few seconds later on a busy machine.
- `perMinute` (VictorBro) reads the same environment variable as the API, with the same default, so
  the suite queues to the limit the API really runs with. `make playwright` passes the API
  container's values.
- The logs are in the **OS temp folder**, not in `test-results/`. They must survive between two runs:
  the API remembers the last minute even if Playwright restarted.

### 3.2 The lock between workers

```ts
/** mkdir is atomic: exactly one worker creates the directory, the rest retry. */
const withLock = async <T>(lock: string, body: () => Promise<T>): Promise<T> => {
  for (;;) {
    try {
      await mkdir(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
      const held = await stat(lock).catch(() => undefined);
      if (held !== undefined && Date.now() - held.mtimeMs > STALE_LOCK_MS) {
        await rm(lock, { recursive: true, force: true });
      } else {
        await sleep(20);
      }
    }
  }
  try {
    return await body();
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
};
```

- `mkdir` fails with `EEXIST` if the folder exists. So the first worker to create it "holds the
  lock"; the others wait 20 ms and try again.
- If the folder is older than `STALE_LOCK_MS = 5_000`, its owner probably crashed: remove it.
- `finally` always removes the folder, even if `body()` throws.

It is the same idea as the Redis lock of the placement exam (a token only one can hold, an expiry
for a crashed owner), but with the file system, because the workers share a disk, not a Redis.

### 3.3 Booking a slot

```ts
const book = ({ perWindow, log }: Budget): Promise<number> =>
  withLock(`${log}.lock`, async () => {
    const now = Date.now();
    const booked = (await readLog(log)).filter((at) => at > now - WINDOW_MS).sort((a, b) => a - b);

    const blocking = booked.at(-perWindow);
    const slot = Math.max(
      now,
      await blockedUntil(log),
      booked.at(-1) ?? now,
      blocking === undefined ? now : blocking + WINDOW_MS,
    );

    await writeFile(log, JSON.stringify([...booked, slot]));
    return slot;
  });
```

In plain words:

1. Read the log, and keep only bookings from the last 65 s.
2. `blocking = booked.at(-perWindow)`: the booking that is `perWindow` places back (with 20, the
   20th from the end). If it exists, the window is full: the new request must wait until that one
   is 65 s old.
3. The slot is the **latest** of four times: now; the end of a cooldown after a 429; the last booking
   (so times only grow); and `blocking + 65 s`.
4. Write the new booking, still under the lock, so no two workers get the same place.

### 3.4 Waiting for the slot

```ts
export const waitForBudget = async (budget: Budget, { extendTestTimeout = true }: SlotOptions) => {
  for (;;) {
    const wait = (await book(budget)) - Date.now();
    if (wait > 0) {
      if (extendTestTimeout) {
        const info = test.info();
        if (info.timeout > 0) info.setTimeout(info.timeout + wait);
      }
      await sleep(wait);
    }
    // A different request may have received a 429 after this slot was booked.
    if ((await blockedUntil(budget.log)) <= Date.now()) return;
  }
};
```

- A test that waits 40 s in the queue would fail on its 30 s timeout. So the wait is **added to the
  test's timeout**: the test is not punished for waiting its turn.
- Worker fixtures (accounts shared by all tests of a worker) pass `extendTestTimeout: false`: inside
  them, `test.info()` would answer with the timeout of whatever test triggered them. They use
  `WORKER_SIGNUP_TIMEOUT_MS` instead, long enough for three full windows plus 30 s.
- After the wait, if another worker got a 429 meanwhile (a cooldown), book again.

### 3.5 When the API still says 429 (#192)

Traffic outside the queue (for example a test sending a signup by hand) can still use the same
address budget. So the suite also listens to the API:

```ts
export async function requestWithBudget<T extends BudgetResponse>(budget, send, options = {}) {
  for (let attempt = 1; ; attempt += 1) {
    await waitForBudget(budget, options);
    const response = await send();
    if (response.status() !== 429) return response;
    await deferBudget(budget, response.headers()['retry-after']);
    if (attempt === MAX_SETUP_ATTEMPTS) return response;
  }
}
```

- Only a **429** is retried, up to `MAX_SETUP_ATTEMPTS = 3`. A 500 or a 409 is returned at once: an
  application failure must stay a failure.
- `deferBudget` reads `Retry-After` (seconds or a date; 65 s if missing) and writes the end time to
  the cooldown file, through a temporary file and `rename`, so a reader never sees a half-written
  number. Every worker, even one already waiting, reads it before sending.

### 3.6 Using it

```ts
// e2e/support/session.ts: an account created through the API
const created = await signUpRequest(
  () => page.request.post('/api/auth/signup', { data: { ...fields, password: PASSWORD } }),
  slot,
);
expect(created.status()).toBe(201);
```

```ts
// e2e/tests/auth.spec.ts: before clicking "Sign in" on the form
await logInSlot();
await page.getByRole('button', { name: 'Sign in' }).click();
```

### 3.7 The API side: pinning the number (#172)

```ts
  it('sends server.rateLimited on the twenty-first signup in a minute from one address', async () => {
    expect(RATE_LIMITS.signup, 'the default: run with SIGNUP_LIMIT_PER_MINUTE unset').toBe(20);
    const address = fromNewAddress();
    // ... 20 signups from this address get 201, the 21st gets 429
    expect(response.body.message).toBe('server.rateLimited');
  });
```

The test sends signups with a made-up `X-Forwarded-For` address, so it has a budget of its own.
I wrote it with 10 and 11 in #172; VictorBro changed it to 20 and 21 with #198. Its first comment in
#172 said why it exists: "Nothing else fails when the decorator changes, which is how #31 once
raised it to 30 unnoticed."

### 3.8 A bug in the library (#192)

While testing the lesson player, signups sometimes got a 429 **even though the budget was
respected**. The cause was in `@nestjs/throttler` 6.5.0: when one route (for example a lesson
request) left its block, the library cancelled the expiry timers of **every** counter with the same
throttler name, so the signup hits never expired. I first patched the library, then upgraded to
6.7.1, which fixed it upstream, and kept the test:

```ts
  it('expires signup hits after another route finishes a rate-limit block', async () => {
    // ...
    await hit('lesson', 1);
    expect((await hit('lesson', 1)).isBlocked).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    for (let i = 0; i < 10; i += 1) await hit('signup', 10);
    // The lesson unblocks before the signup hits expire. Its reset must not
    // cancel signup's expiry timers, or the next signup burst gets a false 429.
    await vi.advanceTimersByTimeAsync(50_001);
    // ...
  });
```

`vi.useFakeTimers()` lets the test move time forward instantly instead of waiting a real minute.

---

## 4. Diagrams

### 4.1 Sequence: two workers, one budget

```mermaid
sequenceDiagram
  participant W1 as Worker 1
  participant W2 as Worker 2
  participant F as Shared log (temp file + lock folder)
  participant A as API POST /auth/signup
  W1->>F: mkdir lock (wins)
  W2->>F: mkdir lock (EEXIST, wait 20 ms)
  W1->>F: read log, 19 bookings in 65 s, slot = now, write, rmdir
  W2->>F: mkdir lock (wins)
  W2->>F: read log, 20 bookings, slot = oldest + 65 s, write, rmdir
  W1->>A: signup (201)
  Note over W2: waits until its slot, test timeout extended
  W2->>A: signup (201)
```

### 4.2 Flowchart: `requestWithBudget`

```mermaid
flowchart TD
  S["requestWithBudget"] --> B["book a slot under the lock"]
  B --> W{"slot in the future?"}
  W -->|"yes"| SL["sleep until the slot, extend the test timeout"]
  W -->|"no"| CD
  SL --> CD{"a cooldown still running?"}
  CD -->|"yes"| B
  CD -->|"no"| SEND["send the request"]
  SEND --> R{"status 429?"}
  R -->|"no"| RET["return the response, even a 500"]
  R -->|"yes"| DEF["write the cooldown from Retry-After"]
  DEF --> N{"third attempt?"}
  N -->|"no"| B
  N -->|"yes"| RET429["return the 429"]
```

---

## 5. A concrete example, step by step

The limit is 20, the window 65 s. Two workers have already booked 20 signups, the oldest at
`t = 0 s`, the newest at `t = 30 s`. At `t = 40 s`, worker 1 needs a new account.

1. `signUpRequest()` → `waitForBudget()` → `book()` takes the lock folder.
2. Bookings newer than `40 − 65 = −25 s`: all 20 stay.
3. `blocking = booked.at(-20)` = the booking at `0 s`. So `blocking + 65 = 65 s`.
4. `slot = max(40, no cooldown, 30, 65) = 65 s`. Written to the log. Lock released.
5. `wait = 65 − 40 = 25 s`. The test's timeout goes from 30 s to 55 s. The worker sleeps 25 s.
6. No cooldown was written meanwhile, so it sends the signup at `t = 65 s`. The booking at `0 s` is now
   out of the API's 60 s window, so it counts at most 19 signups from this address: it answers 201.

If the API had answered 429 with `Retry-After: 12`, `deferBudget` would write `now + 12 s + 1 s`
to the cooldown file, and every worker would wait until then before its next signup.

---

## 6. The tests

| File | What it checks |
|---|---|
| [e2e/tests/signup-budget.spec.ts](../../../../e2e/tests/signup-budget.spec.ts) | A new cooldown also delays workers that booked earlier; a 429 is waited out, then the request succeeds; three 429s stop the retries; a 500 is not retried. Each test uses its own temporary log, never the real one. |
| [apps/api/test/error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | The real limit: 20 signups pass, the 21st gets 429. |
| [apps/api/src/throttler/throttler-storage.spec.ts](../../../../apps/api/src/throttler/throttler-storage.spec.ts) | The throttler bug stays fixed. |

```bash
pnpm --filter @ft/e2e exec playwright test tests/signup-budget.spec.ts --project=chromium
pnpm --filter @ft/api test
pnpm --filter @ft/api run test:e2e   # needs db and redis (make ci starts them)
```

---

## 7. The concepts I must be able to explain

1. **Rate limiting** per address, per route, with a sliding window, and why signup is the route that
   needs it most (argon2 + a row = expensive).
2. **Why the test adapts to the limit**, not the other way round (the #31 → #172 story).
3. **Locks between processes**: `mkdir` is atomic, stale lock after 5 s, `finally`.
4. **Atomic file writes**: write a temporary file, then `rename`.
5. **`Retry-After`** and backoff, and why only a 429 is retried.
6. **Fake timers** in tests.

---

## 8. Possible questions at the defence

**Q: Why not just raise the signup limit for tests?**
A: The limit protects the most expensive public route. Raising it for tests makes production weaker.
I did that once in #31 and undid it in #172: the tests now queue to fit the real limit.

**Q: Why not turn the rate limit off in the test stack?**
A: Then the tests would not test the stack that runs on the servers. The suite runs against the
production build with the default limits on purpose.

**Q: Why do all the browsers share one budget?**
A: The API counts per client address. All browsers of a run come from the same machine through the
same proxy, so the API sees one address.

**Q: How do separate worker processes share the log?**
A: A JSON file in the OS temp folder, and a lock made with `mkdir`, which only one process can
succeed at.

**Q: What if a worker dies while holding the lock?**
A: The lock folder is older than 5 seconds after that; the next worker removes it.

**Q: Why 65 seconds and not 60?**
A: The slot is booked when the request is due, but the API counts it when it arrives, which can be a
few seconds later on a loaded machine. 5 s of slack costs a run about 10 s.

**Q: Why retry a 429 but not a 500?**
A: A 429 means "come back later", which is what the budget is for. A 500 is an application error, and
the test must fail on it.

**Q: How do you prove the limit is still 20?**
A: An API e2e test sends 20 signups from one address and expects the 21st to get 429
`server.rateLimited`. It also checks `RATE_LIMITS.signup` is 20.

**Q: What was the throttler bug?**
A: In `@nestjs/throttler` 6.5.0, the end of one route's block cancelled the expiry timers of other
counters, so signup hits never expired and gave false 429s. Version 6.7.1 fixed it; my test keeps it
fixed.
